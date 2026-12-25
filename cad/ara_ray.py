"""Hat tasarlayıcının istediği ölçülü ara raylar: python cad/ara_ray.py S137.5 L7.2 R22"""
import re
import sys
from math import cos, radians, sin

from manifold3d import Manifold as M

from build import V
from klasik import checked
from klasik_ek import as_mesh
from saha import OUT, R, add_sleepers, arc_strip, box, joint, rails


def rail(code):
    kind, size = re.fullmatch(r'([SLR])(\d+(?:\.\d+)?)', code).groups()
    size = float(size)
    if kind == 'S':
        assert 40 <= size <= 240, 'Düz ara ray 40-240 mm'
        clip = box(size/2, 0, -1, size-V['rail_gap'], 80, 30)
        body, end, turn = (add_sleepers(size)+rails()) ^ clip, (size, 0), 0
    else:
        assert 3 <= size <= 18, 'Viraj ara ray 3-18 derece'
        a = radians(size)
        end, turn = (R*sin(a), R*(1-cos(a))), size
        cut = M.cube([900, 400, 60]).translate([-900-V['rail_gap']/2, -200, -20]).rotate([0, 0, size]).translate([*end, 0])
        body = ((add_sleepers(size, True)+rails(True)) ^ cut) ^ box(450.25, 0, -1, 900, 900, 30)
    body = joint(joint(body, 0, 0, 180), *end, turn)
    return body.mirror([0, 1, 0]) if kind == 'R' else body


if __name__ == '__main__':
    for code in sys.argv[1:]:
        mesh = as_mesh(rail(code))
        x, y, _ = mesh.bounds.mean(0)
        mesh.apply_translation([-x, -y, -mesh.bounds[0, 2]])
        path = OUT/f'ara_ray_{code}.stl'
        path.write_bytes(checked(mesh))
        print(path, mesh.extents.round(1))
