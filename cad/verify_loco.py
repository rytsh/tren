#!/usr/bin/env python3
"""2-4-0 articulation checks. Analytical placement + exact SolidCraft clearance checks.

python3 cad/verify_loco.py           # dimensions and R750 kinematics only
python3 cad/verify_loco.py --cad     # also check the saved assembly in several poses

Does not modify/save the assembly. Straight rails are excluded from yawed-pose checks:
rotating a bogie above straight rails cannot verify wheel/rail contact on a curve.
"""
import argparse
import json
import math
import subprocess
import tempfile
from pathlib import Path

import build

V = build.V


def curve_pose(radius):
    """Both driver axles and the pilot axle lie on one circular track centreline.

    Driver chord is horizontal. Its midpoint is inside the circular centreline; the
    rear kingpin is offset from that midpoint. The pilot pin lies behind its axle
    along the pilot tangent. Solve the *kingpin distance*, not axle-midpoint distance.
    """
    r, p = abs(radius), V['loco_ax_p']
    sign = 1 if radius > 0 else -1
    sag = r - math.sqrt(r*r - p*p)
    rear = (V['lb_pin_x'], sag)
    arm = V['lt_axle_x'] - V['lt_pin_x']
    span = V['lt_pin_x'] - V['lb_pivot_world']
    lo, hi = 0.0, 2*(span + arm + abs(V['lb_pin_x']))/r
    for _ in range(100):
        t = (lo + hi)/2
        axle = (r*math.sin(t), r*(1-math.cos(t)))
        front = (axle[0] - arm*math.cos(t), axle[1] - arm*math.sin(t))
        if math.dist(rear, front) < span:
            lo = t
        else:
            hi = t
    h = math.atan2(front[1] - rear[1], front[0] - rear[0])
    return {'radius_mm': radius, 'drive_yaw_deg': -sign*math.degrees(h),
            'pilot_yaw_deg': sign*math.degrees(t-h), 'driver_chord_sag_mm': sag,
            'pin_span_mm': math.dist(rear, front)}


def analytical():
    poses = [curve_pose(V['curve_radius']), curve_pose(-V['curve_radius'])]
    assert all(abs(p['drive_yaw_deg']) < V['lb_stop_deg'] for p in poses)
    assert all(abs(p['pilot_yaw_deg']) < V['lt_stop_deg'] for p in poses)
    assert math.isclose(poses[0]['pin_span_mm'], V['lt_pin_x'] - V['lb_pivot_world'], abs_tol=1e-6)
    xs = [build.rod_kinematics(a)[1] for a in range(360)]
    # Crosshead block: pin at -xh_len/4 from its centre.
    rear = min(xs) - V['xh_len']/4
    front = max(xs) + 3*V['xh_len']/4
    assert rear > V['slide_x0'] and front < V['cyl_x0']
    assert min(xs) + 3*V['xh_len']/4 + V['prod_len'] > V['cyl_x0']
    assert front + V['prod_len'] < V['cyl_x0'] + V['prod_bore_depth']
    return {'curve_poses': poses, 'drive_wheel_gap_mm': 2*V['loco_ax_p'] - V['wheel_d'] - 2*V['flange_h'],
            'crosshead_block_x_mm': [rear, front],
            'note': 'CAD poses are geometric clearance checks, not a physical running test.'}


def rotate_group(names, xp, angle):
    x = V['track_len']/2 + xp
    return [build.c('solid.move', bodies=names, translate=[-x, 0, 0]),
            build.c('solid.move', bodies=names, axis=[0, 0, 1], angle=f'{angle:.8f} deg'),
            build.c('solid.move', bodies=names, translate=[x, 0, 0])]


def cad_checks():
    measure = json.loads((build.ROOT/'out/lokomotif_montaj.measure.json').read_text())
    names = [b['name'] for b in measure['bodies']]
    fixed = [nm for nm, _ in build.LOCO_BODY]
    pilot = [n for n in names if n.startswith('Pilot')]
    drive = [n for n in names if n not in fixed+pilot and not n.startswith('Track')]
    rods = [n for n in drive if n.startswith(('SideRod', 'MainRod', 'Crosshead', 'CrankPin'))]
    rest = [n for n in drive if n not in rods]
    poses = [('straight', 0, 0)]
    for p in analytical()['curve_poses']:
        poses.append((f"R{p['radius_mm']:.0f}", p['drive_yaw_deg'], p['pilot_yaw_deg']))
    poses += [('drive_left_limit', V['lb_stop_deg'], 0),
              ('drive_right_limit', -V['lb_stop_deg'], 0),
              ('pilot_left_limit', 0, V['lt_stop_deg']),
              ('pilot_right_limit', 0, -V['lt_stop_deg'])]
    reports, commands, selections = [], [], []
    previous_drive, previous_pilot = 0.0, 0.0
    # Open/rebuild the saved document once. Repeated CLI opens rebuild the worm helix
    # every time, whereas rigid placement and clearance checks are inexpensive.
    for label, dy, py in poses:
        commands += rotate_group(drive, V['lb_pivot_world'], dy-previous_drive)
        commands += rotate_group(pilot, V['lt_pin_x'], py-previous_pilot)
        start = len(commands)
        commands += [build.c('inspect.clearance', bodies=drive+pilot, against=fixed, clearance=0.05),
                     build.c('inspect.clearance', bodies=drive, against=pilot),
                     build.c('inspect.clearance', bodies=rods, against=rest),
                     build.c('inspect.clearance', bodies=rods)]
        selections.append((label, dy, py, start))
        previous_drive, previous_pilot = dy, py
    core_index = len(commands)
    commands.append(build.c('inspect.clearance', bodies=['Motor', 'MotorShaft', 'WormWheel', 'Worm', 'WormThread'],
                            against=['Frame', 'Cylinders']))
    tanks_index = len(commands)
    commands.append(build.c('inspect.clearance', bodies=['TankL','TankR'],
                            against=[n for n in fixed if n not in ('TankL','TankR')]))
    with tempfile.TemporaryDirectory(prefix='loco-check-', dir=build.ROOT/'scripts') as tmp:
        script, out = Path(tmp)/'poses.json', Path(tmp)/'result.json'
        script.write_text(json.dumps({'commands': commands}))
        subprocess.run([build.CLI, 'run', str(script), '--in', str(build.ROOT/'designs/lokomotif_montaj.sc'),
                        '--results', '--quiet', '--json-out', str(out)], check=True, capture_output=True, text=True)
        all_results = json.loads(out.read_text())
        for label, dy, py, start in selections:
            results = all_results[start:start+4]
            overlaps = [o for r in results for o in r['overlaps']]
            unchecked = [o for r in results for o in r.get('unchecked', [])]
            report = {'pose': label, 'drive_yaw_deg': dy, 'pilot_yaw_deg': py,
                      'overlaps': overlaps, 'unchecked': unchecked,
                      'pairs_checked': sum(r['pairs_checked'] for r in results)}
            reports.append(report)
            print(label, 'overlaps:', [(o['a'], o['b'], round(o['volume_mm3'], 3)) for o in overlaps], flush=True)
        core = all_results[core_index]
        reports.append({'pose': 'motor_fit', 'overlaps': core['overlaps'], 'unchecked': core.get('unchecked', []),
                        'pairs_checked': core['pairs_checked']})
        tanks = all_results[tanks_index]
        reports.append({'pose': 'side_tank_mounts', 'overlaps': tanks['overlaps'],
                        'unchecked': tanks.get('unchecked', []), 'pairs_checked': tanks['pairs_checked']})
    return reports


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cad', action='store_true')
    args = parser.parse_args()
    result = analytical()
    print(json.dumps(result, indent=2), flush=True)
    if args.cad:
        result['cad'] = cad_checks()
        (build.ROOT/'out/lokomotif_articulation.check.json').write_text(json.dumps(result, indent=2)+'\n')
        if any(r['overlaps'] or r['unchecked'] for r in result['cad']):
            raise SystemExit('Articulation check has overlaps or unchecked pairs.')
