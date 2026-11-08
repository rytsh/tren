import json
import math
import unittest

import build
from verify_car_axles import analytic


class ReferenceStyleTests(unittest.TestCase):
    def test_two_single_axles_not_four(self):
        report=analytic()
        self.assertEqual(report['wheels'],4)
        self.assertEqual(report['axles'],2)
        self.assertLess(abs(report['truck_yaw_deg'][0]),report['limit_deg'])

    def test_reference_bom(self):
        import parts_manifest as m
        for car in m.CARS_250:
            self.assertEqual(m.BY_MODEL['tekerlek_test_d42'][car],4)
            self.assertEqual(m.BY_MODEL['vagon_tek_aks_boji'][car],2)
            self.assertEqual(m.BY_MODEL['vagon_boji'][car],0)
        for tank in ('lok_yan_depo_sol','lok_yan_depo_sag'):
            self.assertEqual(m.PRINTED[tank][2],1)

    def test_tanks_clear_boiler_and_cab(self):
        v=build.V
        self.assertGreater(v['tank_y0'],v['boil_d']/2+1)
        self.assertGreater(v['tank_x0'],v['cab_x1'])
        self.assertLess(v['tank_x1'],v['sb_x0'])
        self.assertLess(v['tank_top'],v['boil_z']+v['boil_d']/2)
        self.assertLess(v['tank_y1']+2.6,v['loco_w']/2)

    def test_short_chimney_still_above_saddle(self):
        v=build.V
        top=v['loco_h']-v['axle_h']-v['chimney_shortening']
        self.assertGreater(top-15,v['chim_seat_top'])
        self.assertEqual(v['chimney_shortening'],13)

    def test_top_inserted_pivot_clears_the_axle(self):
        v=build.V
        tip=v['fp_z']+v['fp_t']+.5-25
        self.assertGreater(tip,v['axle_d']/2+1)
        self.assertLess(tip,v['plate_above']-3)
        truck=build.single_axle_truck()
        hole=next(c['params'] for c in truck if c['params'].get('name')=='DeckHoleC')
        self.assertEqual(hole['diameter'],'m3_tap')

    def test_parts_are_closed_and_tanks_are_mirrored(self):
        measures={}
        for name in ('vagon_tek_aks_boji','lok_yan_depo_sol','lok_yan_depo_sag'):
            d=json.loads((build.ROOT/f'out/{name}.measure.json').read_text())
            self.assertEqual(len(d['bodies']),1)
            self.assertTrue(d['bodies'][0]['closed'])
            measures[name]=d['bodies'][0]
        left,right=measures['lok_yan_depo_sol'],measures['lok_yan_depo_sag']
        self.assertTrue(math.isclose(left['volume_mm3'],right['volume_mm3'],rel_tol=.001))
        self.assertAlmostEqual(left['bbox']['min'][1],-right['bbox']['max'][1],places=2)


if __name__=='__main__': unittest.main()
