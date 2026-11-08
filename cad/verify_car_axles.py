#!/usr/bin/env python3
"""Single-axle car truck checks: one axle at each end, four wheels total.

Default: fast numerical/dimension checks. --cad: exact saved underframe + yaw check.
Straight rails are excluded from rotated poses; no real-world running claim is made.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile

import build

V = build.V


def analytic():
    p, r = V['car_bogie_x'], V['curve_radius']
    yaw = math.degrees(math.asin(p/r))
    stop_estimate = V['car_axle_swing'] + 12 - math.degrees(math.asin(1.5/V['car_axle_stop_r']))
    assert yaw < V['car_axle_swing']
    assert V['car_axle_frame_l'] > V['bearing_od'] + 8
    assert V['car_axle_stop_r'] + 1.5 < V['car_axle_frame_l']/2
    return {'axles': 2, 'wheels': 4, 'bearings': 4, 'axle_centres_mm': [-p,p],
            'wheelbase_mm': 2*p, 'radius_mm': r, 'truck_yaw_deg': [-yaw,yaw],
            'limit_deg': V['car_axle_swing'],
            'estimated_geometric_stop_deg':stop_estimate,
            'note': 'Yaw clearance only. No independent suspension, no physical R750/S-curve test.'}


def rotate(names, x, angle):
    return [build.c('solid.move', bodies=names, translate=[-x,0,0]),
            build.c('solid.move', bodies=names, axis=[0,0,1], angle=f'{angle:.8f} deg'),
            build.c('solid.move', bodies=names, translate=[x,0,0])]


def cad():
    d = json.loads((build.ROOT/'out/sasi250_montaj.measure.json').read_text())
    names = [b['name'] for b in d['bodies']]
    assert len([n for n in names if n.startswith('Wheel')]) == 4
    assert len([n for n in names if n in ('Axle0','Axle1')]) == 2
    groups = [['Bogie','Wheel','Wheel (2)','Axle0','AxlePivotScrew0'],
              ['Bogie (2)','Wheel (3)','Wheel (4)','Axle1','AxlePivotScrew1']]
    fixed = [n for n in names if n not in groups[0]+groups[1] and not n.startswith('Track')]
    centres = [V['track_len']+V['car_bogie_x'],V['track_len']-V['car_bogie_x']]
    yaw = analytic()['truck_yaw_deg'][1]
    limit = V['car_axle_swing']
    poses = [('straight',0,0),('R750',yaw,-yaw),('R-750',-yaw,yaw),
             ('left_limits',limit,limit),('right_limits',-limit,-limit),
             ('left_reserve',12,12),('right_reserve',-12,-12)]
    commands, slices, prev = [], [], [0.,0.]
    for label,a,b in poses:
        for i,angle in enumerate((a,b)):
            commands += rotate(groups[i],centres[i],angle-prev[i])
            prev[i] = angle
        start = len(commands)
        commands += [build.c('inspect.clearance', bodies=groups[0]+groups[1], against=fixed),
                     build.c('inspect.clearance', bodies=groups[0], against=groups[1]),
                     build.c('inspect.clearance', bodies=['Bogie','Bogie (2)'],
                             against=['Wheel','Wheel (2)','Wheel (3)','Wheel (4)']),
                     build.c('inspect.clearance', bodies=['AxlePivotScrew0','AxlePivotScrew1'],
                             against=['Axle0','Axle1','Wheel','Wheel (2)','Wheel (3)','Wheel (4)'])]
        slices.append((label,start))
    with tempfile.TemporaryDirectory(prefix='car-axles-',dir=build.ROOT/'scripts') as tmp:
        script, out = Path(tmp)/'poses.json',Path(tmp)/'result.json'
        script.write_text(json.dumps({'commands':commands}))
        subprocess.run([build.CLI,'run',str(script),'--in',str(build.ROOT/'designs/sasi250_montaj.sc'),
                        '--quiet','--results','--json-out',str(out)],check=True,capture_output=True,text=True)
        results=json.loads(out.read_text())
    reports=[]
    for label,start in slices:
        rs=results[start:start+4]
        report={'pose':label,'overlaps':[o for r in rs for o in r['overlaps']],
                'unchecked':[o for r in rs for o in r.get('unchecked',[])],
                'pairs_checked':sum(r['pairs_checked'] for r in rs)}
        reports.append(report)
        print(label,[(o['a'],o['b'],round(o['volume_mm3'],3)) for o in report['overlaps']],flush=True)
    return reports


if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--cad',action='store_true'); args=p.parse_args()
    report=analytic()
    if args.cad:
        report['cad']=cad()
        (build.ROOT/'out/car_single_axle.check.json').write_text(json.dumps(report,indent=2)+'\n')
        if any(r['overlaps'] or r['unchecked'] for r in report['cad']):
            raise SystemExit('Single-axle truck CAD clearance failed.')
    else:
        print(json.dumps(report,indent=2))
