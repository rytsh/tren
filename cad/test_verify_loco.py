"""Fast 2-4-0 kinematic regression tests (no SolidCraft process required)."""
import math
import unittest

import build
from verify_loco import analytical, curve_pose


class ArticulationTests(unittest.TestCase):
    def test_two_driver_axles_and_two_side_rod_eyes(self):
        self.assertEqual(len(build.LOCO_AXLES), 2)
        rod = build.side_rod()
        holes = [c for c in rod if 'Hole' in c['params'].get('name', '')]
        self.assertEqual(len(holes), 2)

    def test_left_right_are_mirrored(self):
        left, right = curve_pose(750), curve_pose(-750)
        self.assertAlmostEqual(left['drive_yaw_deg'], -right['drive_yaw_deg'])
        self.assertAlmostEqual(left['pilot_yaw_deg'], -right['pilot_yaw_deg'])
        self.assertLess(abs(left['drive_yaw_deg']), build.V['lb_stop_deg'])
        self.assertLess(abs(left['pilot_yaw_deg']), build.V['lt_stop_deg'])

    def test_wide_curve_approaches_straight(self):
        pose = curve_pose(100000)
        self.assertLess(abs(pose['drive_yaw_deg']), 0.1)
        self.assertLess(abs(pose['pilot_yaw_deg']), 0.1)

    def test_front_crank_and_crosshead_stay_one_rod_length_apart(self):
        for phase in range(360):
            pins, xh, angle = build.rod_kinematics(phase)
            self.assertEqual(len(pins), 2)
            front = pins[1]
            self.assertAlmostEqual(math.hypot(xh-front[0], build.V['cyl_z']-front[1]), build.V['mrod_len'])
            self.assertTrue(math.isfinite(angle))

    def test_piston_and_slide_limits(self):
        report = analytical()  # asserts block and rod remain within the slide and cylinder bore
        self.assertGreater(report['drive_wheel_gap_mm'], 4)
        self.assertLess(report['crosshead_block_x_mm'][1], build.V['cyl_x0'])


if __name__ == '__main__':
    unittest.main()
