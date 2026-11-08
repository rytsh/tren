"""Fast, offline regression tests for the optional adapter and honest standards audit."""
import json
import math
import unittest
from unittest.mock import patch

import build
import verify_compatibility as compatibility


class CompatibilityTests(unittest.TestCase):
    def test_nominal_gauge_is_not_a_certificate(self):
        report = compatibility.comparison()
        self.assertEqual(report['status'], 'not_certified')
        rows = {r['symbol']: r for r in report['dimensions']}
        self.assertTrue(rows['G']['within_reference'])
        for symbol in ('B', 'N', 'D', 'T_nominal'):
            self.assertFalse(rows[symbol]['within_reference'])
        self.assertIn('K controlling dimension at its profile datum', report['unverified'])
        self.assertIsNone(report['adapter']['manufacturer_head'])
        self.assertFalse(report['electrical']['direct_connection'])

    def test_original_coupling_is_preserved(self):
        original = build.coupler_hook()
        self.assertNotIn('AdapterBase', json.dumps(original))
        self.assertEqual(build.V['cpl_hook_w'], 8)
        self.assertIn('only', compatibility.comparison()['adapter']['mount'])

    def test_height_reference_follows_wheel_radius(self):
        v = build.V
        self.assertAlmostEqual(v['ka_z']+v['axle_h'], v['ka_height'])
        self.assertAlmostEqual(v['ka_slot_z0']+v['axle_h'], v['ka_height_min'])
        self.assertAlmostEqual(v['ka_slot_z1']+v['axle_h'], v['ka_height_max'])
        self.assertEqual(v['kg_reading'], v['ka_height'])

    def test_rejects_bad_hardware_clearances_and_height(self):
        build.validate_adapter()
        for change in ({'ka_height':100}, {'ka_bolt_pitch':10}, {'ka_stand_x':1}, {'ka_stand_h':10}, {'ka_bolt_l':8}):
            with self.subTest(change=change), patch.dict(build.V, change):
                with self.assertRaises(ValueError):
                    build.validate_adapter()

    def test_adapter_foot_keeps_existing_mount(self):
        commands = build.adapter_base()
        screw = next(c['params'] for c in commands if c['params'].get('name') == 'AdapterBaseMountHole')
        self.assertEqual(screw['base'][0], '-cpl_screw_in')
        self.assertEqual(screw['diameter'], 'm3_clear')
        # No new platform cut: the bracket reuses the same mount as coupler_hook.
        self.assertTrue(all(c['params'].get('targets', ['AdapterBase']) == ['AdapterBase'] for c in commands))

    def test_saved_parts_match_independent_volume_calculations(self):
        for part, calc in (
            ('kuplor_ayar_ayagi', compatibility.base_expected_volume),
            ('kuplor_referans_kartus', compatibility.head_expected_volume),
            ('kuplor_yukseklik_mastari', compatibility.gauge_expected_volume),
        ):
            path = build.ROOT/f'out/{part}.measure.json'
            self.assertTrue(path.exists(), f'Build {part} first')
            d = json.loads(path.read_text())
            self.assertEqual(len(d['bodies']), 1)
            self.assertTrue(d['bodies'][0]['closed'])
            self.assertTrue(math.isclose(d['bodies'][0]['volume_mm3'], calc(), rel_tol=.002), part)

    def test_optional_parts_do_not_add_to_train_bom(self):
        # Import source, not stale generated JSON, so zero quantities are tested before asset generation too.
        import parts_manifest
        for part in ('kuplor_ayar_ayagi', 'kuplor_referans_kartus', 'kuplor_yukseklik_mastari'):
            self.assertTrue(all(n == 0 for n in parts_manifest.PRINTED[part][2:6]))
            self.assertNotIn(part, parts_manifest.BY_MODEL)


if __name__ == '__main__':
    unittest.main()
