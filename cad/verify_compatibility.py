#!/usr/bin/env python3
"""Read-only 45 mm interoperability audit + optional exact coupler-adapter CAD check.

python3 cad/verify_compatibility.py           # current dimensions vs cited NEM row
python3 cad/verify_compatibility.py --cad     # saved optional assembly, heights 26/32/38

An expected standards mismatch is information, NOT a test failure. No manufacturer
fit is asserted. Missing measurements remain explicitly unverified.
"""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile

import build

V = build.V
NEM310 = 'https://www.morop.org/images/NEM_register/NEM_E/nem310_en_2009_20111116.pdf'
NEM110 = 'https://www.morop.org/images/NEM_register/NEM_E/nem110_en_2009_20111116.pdf'
NEM310G = 'https://www.morop.eu/downloads/nem/de/nem310g_d.pdf'


def comparison():
    """Primary-source 45 mm row, edition 2009/revision 2011; not an LGB profile spec."""
    def row(symbol, label, actual, low, high):
        return {'symbol': symbol, 'label': label, 'current_mm': actual, 'reference_mm': [low, high],
                'within_reference': low <= actual <= high}
    rows = [row('G', 'Nominal track gauge', V['track_gauge'], 45, 45.3),
            row('B', 'Wheel back-to-back', V['back_to_back'], 41.8, 42.0),
            row('N', 'Wheel total width', V['wheel_w'], 4.4, 4.6),
            row('D', 'Nominal flange height', V['flange_h'], 1.0, 1.6),
            row('T_nominal', 'Nominal flange parameter, not a measured guide-datum thickness',
                V['flange_t'], 1.1, 1.3)]
    return {
        'status': 'not_certified', 'wheel_profile_changed': False,
        'reference': {'nem310': NEM310, 'nem110': NEM110, 'edition': '2009 (2011-11-16)',
                      'scope': '45 mm table comparison only; NOT a manufacturer-specific LGB/PIKO fit test'},
        'scope_warning': 'NEM 310G starts at 89 mm gauge; its letter G does not make it the 45 mm G-gauge standard.',
        'scope_source': NEM310G,
        'dimensions': rows,
        'unverified': ['K controlling dimension at its profile datum', 'flange/root profile shape and P datum',
                       'turnout check rails and frog depth', 'actual printed gauge/tolerances',
                       'named commercial coupler head and its height/attachment', 'R600 and S-curves',
                       'pulling a commercial wagon under load'],
        'electrical': {'direct_connection': False,
                       'note': 'TrenBus is 6–8.4 V battery + CAN, not rail DC/DCC. No automatic interoperability.'},
        'adapter': {'mount': '250 car FRONT hook mount only, not tender rear or loco front',
                    'height_range_above_rail_mm': [V['ka_height_min'], V['ka_height_max']],
                    'reference_height_mm': V['ka_height'],
                    'internal_bolt_pitch_mm': V['ka_bolt_pitch'],
                    'manufacturer_head': None,
                    'note': 'Optional replaceable reference hook, NOT an OEM socket or an LGB compatibility claim.'},
    }


def base_expected_volume():
    """Independent union-of-rectangles accounting, minus complete capsule slots and mount hole."""
    w, x1 = V['cpl_hook_w'], V['ka_stand_x']+V['ka_stand_t']
    z0, zt, zj = V['cpl_z']-V['cpl_shank_t'], V['car_beam_bot']-V['cpl_fit'], V['cpl_collar_top']
    foot = (V['cpl_hook_in']+x1)*w*(zt-z0)
    lip = V['cpl_lip_t']*w*(zj-zt)
    jaw = (x1-V['cpl_fit'])*w*(zj-zt)
    stand = V['ka_stand_t']*((V['ka_stand_w']-w)*(V['ka_stand_h']-z0)+w*(V['ka_stand_h']-zj))
    lower = (z0-(V['ka_slot_z0']-V['m3_clear']/2-2))*V['ka_stand_w']*V['ka_stand_t']
    hole = math.pi*(V['m3_clear']/2)**2*(zt-z0)
    slots = 2*V['ka_stand_t']*(V['m3_clear']*(V['ka_slot_z1']-V['ka_slot_z0'])+math.pi*(V['m3_clear']/2)**2)
    return foot+lip+jaw+stand+lower-hole-slots


def head_expected_volume():
    z, root = V['ka_z'], V['ka_face_x']-.5
    pts = [(root,z-V['cpl_shank_t']), (V['ka_tip_x'],z-V['cpl_shank_t']),
           (V['ka_tip_x'],z-V['cpl_tip_drop']), (V['ka_tooth_x']+V['cpl_tooth_top'],z+V['cpl_tooth_h']),
           (V['ka_tooth_x'],z+V['cpl_tooth_h']), (V['ka_tooth_x'],z), (V['ka_stop_x'],z),
           (V['ka_stop_x'],z+V['cpl_tooth_h']), (root,z+V['cpl_tooth_h'])]
    area = abs(sum(x*pts[(i+1)%len(pts)][1]-pts[(i+1)%len(pts)][0]*y for i,(x,y) in enumerate(pts)))/2
    overlap = .5*(V['cpl_shank_t']+V['cpl_tooth_h'])
    return (V['ka_plate_t']*V['ka_stand_w']*V['ka_plate_h'] +
            (area-overlap)*V['cpl_hook_w'] - 2*math.pi*(V['m3_clear']/2)**2*V['ka_plate_t'])


def gauge_expected_properties(reading=None):
    """Exact box-cell integration of the three joined gauge blocks and their rectangular cuts.
    Independent of SolidCraft's boolean kernel; sizes are the drafted dimensions in build.py.
    """
    a,b,t,h = V['kg_base_l']/2,V['kg_base_w']/2,V['kg_base_t'],V['kg_mast_h']
    q = V['kg_reading'] if reading is None else reading
    solids = [(-a,a,-b,b,0,t), (-3,1,-10,10,t-.5,h), (0,12,-7,7,q-3,q)]
    cuts = []
    for z in range(int(V['kg_min']), int(V['kg_max'])+1):
        n = 5 if z%5 == 0 else 3
        cuts += [(.5,2,10-n,11,z-.2,z+.2), (.5,2,-11,-10+n,z-.2,z+.2)]
    for sign in (1,-1):
        y = sign*V['track_gauge']/2
        cuts.append((-a-1,-a+2,y-.4,y+.4,t-.5,t+1))
    cells = [sorted({box[axis+i] for box in solids+cuts for i in (0,1)}) for axis in (0,2,4)]
    def inside(p, box):
        return all(box[2*i] < p[i] < box[2*i+1] for i in range(3))
    volume, moments = 0, [0.0, 0.0, 0.0]
    for x0,x1 in zip(cells[0],cells[0][1:]):
        for y0,y1 in zip(cells[1],cells[1][1:]):
            for z0,z1 in zip(cells[2],cells[2][1:]):
                p = ((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
                if any(inside(p, s) for s in solids) and not any(inside(p,c) for c in cuts):
                    dv = (x1-x0)*(y1-y0)*(z1-z0)
                    volume += dv
                    for axis in range(3):
                        moments[axis] += p[axis]*dv
    return {'volume_mm3': volume, 'center_of_mass': [m/volume for m in moments]}


def gauge_expected_volume(reading=None):
    return gauge_expected_properties(reading)['volume_mm3']


def cad_check():
    """Checks adapter + M3 hardware against the platform/buffers at three adjustment heights.
    Rail height is inferred from the existing *axle_h*, never from a manufacturer assumption.
    No mating OEM coupler is modeled, so this cannot certify that connection.
    """
    moving = ['AdapterHead'] + [f'Adapter{p}{s}' for s in ('L','R')
                               for p in ('Screw','WasherBack','WasherFront','Nut')]
    fixed = ['KDeck','AdapterBase'] + [f'KBuffer{k}' for k in range(4)]
    commands, picks = [], []
    for height in (V['ka_height_min'], V['ka_height'], V['ka_height_max']):
        # Recompute expressions, not just rigidly translate the shape: verifies that height
        # changes carry the plate, hook, bolt holes and every fastener together.
        commands.append(build.c('parameters.change', name='ka_height', expression=f'{height} mm'))
        index = len(commands)
        commands += [build.c('inspect.clearance', bodies=moving, against=fixed),
                     build.c('inspect.clearance', bodies=moving),
                     build.c('inspect.measure')]
        picks.append((height,index))
    commands.append(build.c('inspect.clearance', bodies=['AdapterBase'],
                            against=['KDeck']+[f'KBuffer{k}' for k in range(4)]))
    with tempfile.TemporaryDirectory(prefix='adapter-check-', dir=build.ROOT/'scripts') as tmp:
        script, out = Path(tmp)/'poses.json', Path(tmp)/'result.json'
        script.write_text(json.dumps({'commands': commands}))
        subprocess.run([build.CLI,'run',str(script),'--in',str(build.ROOT/'designs/kuplor_adapter_montaj.sc'),
                        '--quiet','--results','--json-out',str(out)], check=True,capture_output=True,text=True)
        results = json.loads(out.read_text())
    reports=[]
    for height,index in picks:
        overlaps=[o for r in results[index:index+2] for o in r['overlaps']]
        unchecked=[o for r in results[index:index+2] for o in r.get('unchecked',[])]
        measurement=results[index+2]
        body=next(b for b in measurement['bodies'] if b['name']=='AdapterHead')
        expected_z=height-V['axle_h']
        assert math.isclose(body['bbox']['min'][2], expected_z-V['ka_plate_h']/2, abs_tol=.05)
        assert math.isclose(body['bbox']['max'][2], expected_z+V['ka_plate_h']/2, abs_tol=.05)
        reports.append({'height_mm':height,'overlaps':overlaps,'unchecked':unchecked,
                        'head_bbox':body['bbox'],
                        'pairs_checked':sum(r['pairs_checked'] for r in results[index:index+2])})
        print(f'Adapter {height:g} mm: {len(overlaps)} overlaps, {len(unchecked)} unchecked',flush=True)
    base=results[-1]
    reports.append({'part':'base_mount','overlaps':base['overlaps'],'unchecked':base.get('unchecked',[])})
    expectations={'kuplor_ayar_ayagi':base_expected_volume(), 'kuplor_referans_kartus':head_expected_volume(),
                  'kuplor_yukseklik_mastari':gauge_expected_volume()}
    for part,expected in expectations.items():
        d=json.loads((build.ROOT/f'out/{part}.measure.json').read_text())
        assert len(d['bodies'])==1 and d['bodies'][0]['closed'],part
        actual=d['bodies'][0]['volume_mm3']
        assert math.isclose(actual,expected,rel_tol=.002), (part,actual,expected)
    return reports


def gauge_parameter_check():
    """Rebuild the saved gauge too: kg_reading follows ka_height, shelf top is the datum."""
    commands, heights = [], (V['ka_height_min'], V['ka_height'], V['ka_height_max'])
    for height in heights:
        commands += [build.c('parameters.change', name='ka_height', expression=f'{height} mm'),
                     build.c('inspect.measure')]
    with tempfile.TemporaryDirectory(prefix='gauge-check-', dir=build.ROOT/'scripts') as tmp:
        script, out = Path(tmp)/'gauge.json', Path(tmp)/'result.json'
        script.write_text(json.dumps({'commands': commands}))
        subprocess.run([build.CLI,'run',str(script),'--in',str(build.ROOT/'designs/kuplor_yukseklik_mastari.sc'),
                        '--quiet','--results','--json-out',str(out)], check=True,capture_output=True,text=True)
        results = json.loads(out.read_text())
    reports = []
    for i,height in enumerate(heights):
        change, measured = results[2*i:2*i+2]
        assert not change.get('errors'), change
        assert len(measured['bodies']) == 1 and measured['bodies'][0]['closed']
        actual = measured['bodies'][0]['volume_mm3']
        properties = gauge_expected_properties(height)
        expected = properties['volume_mm3']
        assert math.isclose(actual, expected, rel_tol=.002), (height,actual,expected)
        com = measured['bodies'][0]['center_of_mass']
        assert all(math.isclose(a,b,abs_tol=.02) for a,b in zip(com,properties['center_of_mass']))
        reports.append({'reading_mm':height,'volume_mm3':actual,'expected_volume_mm3':expected,
                        'center_of_mass':com,'expected_center_of_mass':properties['center_of_mass']})
    return reports


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cad',action='store_true')
    args=parser.parse_args()
    report=comparison()
    print(json.dumps(report,indent=2,ensure_ascii=False),flush=True)
    if args.cad:
        report['adapter_cad']=cad_check()
        report['gauge_parameters']=gauge_parameter_check()
    (build.ROOT/'out/compatibility.check.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    if args.cad and any(r['overlaps'] or r['unchecked'] for r in report['adapter_cad']):
        raise SystemExit('Adapter CAD check failed; no compatibility claim is allowed.')
