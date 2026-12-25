#!/usr/bin/env python3
"""X2D / 0,4 mm: çift katmanlı klasik seri kaplamaları ve STEP baskı kopyaları."""
from io import BytesIO
from math import cos, sin, tau
from tempfile import TemporaryDirectory
from pathlib import Path

import numpy as np
import trimesh
from manifold3d import CrossSection as CS
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.StlAPI import StlAPI_Writer

from build import ROOT, V

OUT = ROOT / 'out' / 'klasik'
BASE, RELIEF = 1.2, 0.6


def rect(w, h, x=0, y=0, r=0):
    shape = CS.square((w-2*r, h-2*r), center=True)
    if r:
        shape = shape.offset(r, quality=24)
    return shape.translate((x, y))


def ring(shape, width=1.2):
    return shape - shape.offset(-width)


def disc(r, x=0, y=0):
    return CS.circle(r, 48 if r > 3 else 16).translate((x, y))


def wings(span):
    """Kanatlı teker: kademeli kanatlar, jant ve sekiz kol."""
    art = ring(disc(10), 1.6) + disc(3)
    for angle in range(0, 180, 45):
        art += rect(18, 1.2).rotate(angle)
    for i in range(3):
        length = span/2 - 10 - i*4
        for side in (-1, 1):
            art += rect(length, 1.8, side*(11+length/2), 3.6-i*3.6, .7)
    return art


def panel(w, h):
    base = rect(w, h, r=3)
    art = ring(rect(w-7, h-7, r=2)) + wings(w-18)
    for side in (-1, 1):
        for x in np.linspace(-w/2+3, w/2-3, round(w/9)):
            art += disc(.85, x, side*(h/2-1.6))
        for y in np.linspace(-h/2+8, h/2-8, round(h/9)):
            art += disc(.85, side*(w/2-1.6), y)
    return base, art


def plate():
    # BD 240: 1,4 mm çizgili, baskıda yazı tipine bağımlı olmayan harfler.
    b = rect(1.4, 10, -2.3)
    for y in (-2.15, 2.15):
        b += ring(rect(6, 5.7, y=y, r=2.4) + rect(3, 5.7, -1.5, y), 1.4)
    d = ring(rect(6.6, 10, r=3.2) + rect(3.3, 10, -1.65), 1.4)
    two = rect(6, 1.4, y=4.3) + rect(6, 1.4) + rect(6, 1.4, y=-4.3)
    two += rect(1.4, 5, 2.3, 2.5) + rect(1.4, 5, -2.3, -2.5)
    four = rect(1.4, 10, 1.4) + rect(6.6, 1.4, y=-1) + rect(1.4, 6, -2.6, 2)
    art = ring(rect(54, 18, r=2)) + disc(1, -24) + disc(1, 24)
    for x, glyph in zip((-17, -9, 1, 9, 17), (b, d, two, four, ring(rect(6, 10, r=2.8), 1.4))):
        art += glyph.translate((x, 0))
    return rect(56, 20, r=3), art


def hatch():
    # Duman kutusu: üstteki fener için oyuk; altta altı kollu kilit.
    base = disc(V['door_d']/2-1) - disc(V['lamp_d']/2+1, 0, V['lamp_z']-V['boil_z'])
    art = ring(base.offset(-1)) + ring(disc(8, 0, -5), 1.6) + disc(2.6, 0, -5)
    for angle in range(0, 180, 60):
        art += rect(14, 1.4).rotate(angle).translate((0, -5))
    for i in range(16):
        a = i*tau/16
        if sin(a) < .75:
            art += disc(1, 15*cos(a), 15*sin(a))
    return base, art


def coach():
    pitch = V['y5_win_pitch']
    w, h = V['y5_win_w'], V['y5_win_z1']-V['y5_win_z0']
    width = 8*pitch
    base = rect(width, h+28, y=-9, r=1.8)
    art = rect(width-3, 1.4, y=h/2+3.5) + rect(width-3, 1.6, y=-h/2-3.5)
    for i in range(8):
        x = (i-3.5)*pitch
        base -= rect(w+.6, h+.6, x)
        art += ring(rect(w+3.6, h+3.6, x, r=1.5))
        art += ring(rect(pitch-2, 15, x, -h/2-13, 2.5))
        for j in (-1, 1):
            art += disc(.9, x+j*6, -h/2-13)
    return base, art


def door():
    w = V['y5_door_w']-.8
    base = rect(w, 56, r=1) - rect(w-2.6, 18.6, y=13.5)
    art = ring(rect(w-1.4, 25, y=-12, r=1.5)) + rect(5, 1.6, 2.8, 2, .7)
    art += rect(w-1.4, 1.4, y=25.5)
    return base, art


def checked(mesh, count=1):
    data = mesh.export(file_type='stl')
    saved = trimesh.load(BytesIO(data), file_type='stl')
    assert saved.is_volume and saved.body_count == count
    assert np.all(saved.extents <= [235.5, 256, 256])
    assert abs(saved.bounds[0, 2]) < .001
    return data


def record(name, mesh):
    """Sitedeki malzeme listesi için ölçü ve hacim."""
    import json
    path = OUT / 'olculer.json'
    data = json.loads(path.read_text()) if path.exists() else {}
    data[name] = {'size': mesh.extents.round(1).tolist(), 'volume': round(float(mesh.volume), 1)}
    path.write_text(json.dumps(data, indent=2, sort_keys=True)+'\n')


def trim(base, art):
    assert (art-base).area() < 1e-5, 'Desteksiz kabartma'
    solid = base.extrude(BASE) + art.extrude(RELIEF).translate((0, 0, BASE))
    mesh = solid.to_mesh()
    return trimesh.Trimesh(mesh.vert_properties[:, :3], mesh.tri_verts)


def check_openings(parts):
    # Montajdaki yükseklikler aks merkezinden ölçülür. Her açıklıkta en az 0,25 mm pay.
    lo, hi = V['y5_win_z0'], V['y5_win_z1']
    for i in range(8):
        opening = rect(V['y5_win_w']+.5, hi-lo+.5, (i-3.5)*V['y5_win_pitch'], (hi+lo)/2-71)
        assert (parts['yolcu_pano'][0] ^ opening).area() < 1e-5
    glass = rect(V['y5_door_w']-4+.5, hi-lo-8+.5, y=(hi+lo+4)/2-59.5)
    assert (parts['yolcu_kapi'][0] ^ glass).area() < 1e-5
    light = disc(V['lamp_d']/2+.25, 0, V['lamp_z']-V['boil_z'])
    assert (parts['lok_kilit'][0] ^ light).area() < 1e-5


def support_lips(mesh, observation=False):
    # STEP'te iç dudaklar ayrı katılar. Kanal tabanının altından duvara bağla.
    z = V['gz_groove_z' if observation else 'y5_groove_z']-V['fp_z']-V['fp_t']
    wall = V['car_body_w']/2-V['wall_t']
    inner = V['car_body_w']/2-V['band_ledge']-V['band_t']-2*V['band_gap']-1.2
    ends = (V['gz_band_x0'], V['gz_band_x1']) if observation else (-V['y5_band_xh'], V['y5_band_xh'])
    supports = []
    for sign in (-1, 1):
        profile = [(wall+.5, z-2.6), (inner, z-.4), (inner, z), (wall+.5, z)]
        if observation:
            # STEP yuvarlama payını dudağın içinden yakala; cam yoluna taşma.
            overlap = trimesh.creation.box([ends[1]-ends[0]-.4, .8, .4])
            supports.append(overlap.apply_translation([sum(ends)/2, sign*(inner+.5), z]))
        vertices = [[x, sign*y, h] for x in ends for y, h in profile]
        supports.append(trimesh.convex.convex_hull(np.array(vertices)))
    result = trimesh.boolean.union([mesh, *supports])
    assert 0 < result.volume-mesh.volume <= sum(s.volume for s in supports)
    return result


def remesh(name):
    reader = STEPControl_Reader()
    reader.ReadFile(str(ROOT / 'out/step' / f'{name}.step'))
    reader.TransferRoots()
    shape = reader.OneShape()
    boiler = name == 'lok_kazan'
    BRepMesh_IncrementalMesh(shape, .035 if boiler else .025, False, .30 if boiler else .15, False)
    with TemporaryDirectory() as tmp:
        file = Path(tmp) / 'mesh.stl'
        writer = StlAPI_Writer()
        writer.ASCIIMode = False
        writer.Write(shape, str(file))
        mesh = trimesh.load(file)
    # Arka vida deliğinin teğet noktasında aynı köşenin birkaç mikron aralıklı kopyaları.
    mesh.merge_vertices(digits_vertex=5)
    mesh.update_faces(mesh.nondegenerate_faces())
    if boiler:
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-tau/4, [0, 1, 0]))
    elif name == 'sasi_motorlu_040':  # STL'de yan yatıyor
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-tau/4, [1, 0, 0]))
    x, y, _ = mesh.bounds.mean(axis=0)
    mesh.apply_translation([-x, -y, -mesh.bounds[0, 2]])
    original = trimesh.load(ROOT / 'out/stl' / f'{name}.stl')
    assert np.allclose(mesh.extents, original.extents, atol=.05)
    assert abs(mesh.volume/original.volume-1) < .001
    if name in ('yolcu_govde', 'gozlem_govde'):
        return support_lips(mesh, name == 'gozlem_govde')
    return mesh


def save_plate(name, meshes, layout):
    copies = [meshes[key].copy().apply_translation([x, y, 0]) for key, x, y in layout]
    for i, part in enumerate(copies):
        for other in copies[:i]:
            assert (abs(part.bounds.mean(0)-other.bounds.mean(0)) - (part.extents+other.extents)/2).max() >= 4
    (OUT / f'{name}.stl').write_bytes(checked(trimesh.util.concatenate(copies), len(layout)))


def main():
    OUT.mkdir(exist_ok=True)
    parts = {'lok_depo': panel(V['tank_x1']-V['tank_x0']-10, 28),
             'tender_pano': panel(V['t_tank_x1']-V['t_tank_x0']-10, 46),
             'lok_plaka': plate(), 'lok_kilit': hatch(),
             'yolcu_pano': coach(), 'yolcu_kapi': door()}
    check_openings(parts)
    meshes = {name: trim(*pair) for name, pair in parts.items()}
    for name, mesh in meshes.items():
        (OUT / f'{name}.stl').write_bytes(checked(mesh))
    for name in ('lok_kabin', 'lok_kazan', 'yolcu_govde'):
        (OUT / f'{name}.stl').write_bytes(checked(remesh(name)))
    for name, layout in {
        'tabla_lok_tender': [('tender_pano', 0, -87), ('tender_pano', 0, -36),
                             ('lok_depo', 0, 6), ('lok_depo', 0, 39),
                             ('lok_plaka', -35, 75), ('lok_plaka', -35, 100), ('lok_kilit', 26, 87)],
        'tabla_yolcu': [('yolcu_pano', 0, y) for y in (-25, 35)] +
                       [('yolcu_kapi', x, y) for x in (-102, 102) for y in (-30, 30)]
    }.items():
        save_plate(name, meshes, layout)


if __name__ == '__main__':
    main()
