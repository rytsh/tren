"""Kolsuz istasyon şarjı: vagonun altındaki kızak, rayların arasındaki üç yaylı şeride basar.

Orta şerit artı, iki yan şerit eksi: vagon ters dönse de kutuplar değişmez.
Vagon koordinatı: aks z = 0; ray üstü -21,015. İstasyon koordinatı: zemin z = 0, ray üstü 13.
"""
import numpy as np
import trimesh
from manifold3d import CrossSection as C, Manifold as M, Mesh

from build import ROOT

GROUND = 34.015
SKID = -18.5                      # kızağın alt yüzü, ray üstünden 2,5 mm yukarıda
LANES = (-11, 0, 11)
SPRING = 16.2                     # serbest yayın tepesi (istasyon koordinatı)
STRIP = .3
MAGNET = 5.5


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1-x0, y1-y0, z1-z0]).translate([x0, y0, z0])


def rod(x, y, d, z0, z1):
    return M.cylinder(z1-z0, d/2, quality=40).translate([x, y, z0])


def side(points, y0, y1):
    """XZ kesiti, Y boyunca."""
    return C([(x, z) for x, z in points]).extrude(y1-y0).rotate([90, 0, 0]).translate([0, y1, 0])


def part(assembly, name):
    mesh = trimesh.load(ROOT/'out/3mf'/f'{assembly}_montaj.3mf').geometry[name].copy()
    mesh.apply_translation([-200, 0, -GROUND])
    return M(Mesh(np.asarray(mesh.vertices, np.float32), np.asarray(mesh.faces, np.uint32)))


def body():
    out = part('sarj250', 'SjBody')
    assert out.volume() > 50000
    # Eski kol cebi kalkar, yan duvar düz devam eder.
    out = out-box(-23, 22, 25, 37.6, 28, 65)+box(-23, 22, 37.6, 40, 29, 65)
    # Yan USB-C ağzı.
    return max((out-box(84.5, 95.5, -45, -35, 38, 44.5)).decompose(), key=lambda p: p.volume())


HOLES = [(sx*18, sy*9) for sx in (-1, 1) for sy in (-1, 1)]


def deck():
    out = part('yolcu250', 'KDeck')-box(-7, 7, -8, 8, 20, 40)
    for x, y in HOLES:
        out -= rod(x, y, 3.4, 20, 40)
    return out


def skid():
    s = SKID
    out = side([(-58, s+6.5), (-48, s), (48, s), (58, s+6.5), (58, s+9), (47, s+3), (-47, s+3), (-58, s+9)], -16, 16)
    out += box(-11, 11, -12, 12, s+1, 26)+box(-24, 24, -14, 14, 22, 26)
    for x in (-10, 10):
        out += side([(x-1.5, s+2), (x+1.5, s+2), (x*2.2, 23), (x, 23)], -1.5, 1.5)
    out -= box(-8, 8, -9.2, 9.2, s+3, 27)
    for x, y in HOLES:
        out -= rod(x, y, 2.6, 18, 27)
    for y in LANES:
        for x in (-44, 44):
            out -= box(x-.5, x+.5, y-3.1, y+3.1, s-1, s+4)
        # Tel, orta gövdeye şeridin ucundan girer.
    for y in (-MAGNET, MAGNET):
        out -= rod(0, y, 6.2, s+.8, s+5)
    return out


def strips():
    return [box(-44.4, 44.4, y-3, y+3, SKID-STRIP, SKID) for y in LANES]


def bed():
    """Rayların arasına, traverslerin üstüne oturan yay yatağı."""
    out = box(-60, 60, -19, 19, 5, 8)
    for s in (-1, 1):
        out += box(min(s*46, s*60), max(s*46, s*60), -19, 19, 7, 11.5)
        for y in (-5.5, 5.5):
            out -= rod(s*53, y, 3.4, 0, 20)
        for y in LANES:
            out -= rod(s*53, y, 1.7, 6, 20)
    # Hall sensörü iki yayın arasında durur.
    out += box(-3.4, 3.4, MAGNET-1.8, MAGNET+1.8, 7, 12.3)
    out -= box(-2.2, 2.2, MAGNET-.9, MAGNET+.9, 8.5, 13)+box(-2.2, 2.2, MAGNET-.9, 20, 4, 8.6)
    return out


def springs(rise=SPRING):
    out = []
    xs = np.linspace(-46, 46, 25)
    z = 11.5+(rise-STRIP-11.5)*(1+np.cos(np.pi*xs/46))/2
    line = [(-57, 11.5), *zip(xs, z), (57, 11.5)]
    for y in LANES:
        out.append(side([*line, *[(x, h+STRIP) for x, h in reversed(line)]], y-2.5, y+2.5))
    return out


def case():
    out = box(-32, 32, -21, 21, 0, 22)-box(-30, 30, -19, 19, 2, 30)
    return out-box(-33, -28, -4, 4, 10, 17)-box(28, 33, -4, 4, 10, 17)


def lid():
    return box(-32, 32, -21, 21, 0, 2)+box(-29.7, 29.7, -18.7, 18.7, 1.9, 5)-box(-28, 28, -17, 17, 2, 6)


def wagon():
    return {'SjBody': body(), 'SjDeck': deck(), 'SjKizak': skid(), **{f'SjSerit{i}': s for i, s in enumerate(strips())}}


def printed():
    return {'sarj_govde_duz': body(), 'sarj_platform_kizak': deck().rotate([180, 0, 90]), 'sarj_kizak': skid().rotate([180, 0, 0])}


def station():
    return {'sarj_yay_yatagi': bed(), 'sarj_kutu': case(), 'sarj_kutu_kapak': lid()}


def check():
    w = wagon()
    for a, b in (('SjBody', 'SjDeck'), ('SjBody', 'SjKizak'), ('SjDeck', 'SjKizak')):
        assert (w[a] ^ w[b]).volume() < 2, (a, b, (w[a] ^ w[b]).volume())
    for shape in (w['SjBody'], w['SjDeck'], w['SjKizak'], bed()):
        print(len(shape.decompose()), [round(v, 1) for v in shape.bounding_box()])
    # Diğer bütün araçların altı serbest yayın üstünde kalmalı.
    for file in ('lokomotif', 'tender', 'yolcu250', 'radar250'):
        for name, mesh in trimesh.load(ROOT/'out/3mf'/f'{file}_montaj.3mf').geometry.items():
            v = mesh.vertices
            if name.startswith('Track') or name == 'SjStation':
                continue
            low = v[np.abs(v[:, 1]) < 14][:, 2]
            if len(low) and low.min() < SPRING+3:
                print('  en alçak', file, name, low.min().round(2))
                assert low.min() > SPRING


if __name__ == '__main__':
    from klasik import OUT, checked, record
    from klasik_ek import as_mesh
    check()
    for name, shape in printed().items():
        mesh = as_mesh(shape)
        x, y, _ = mesh.bounds.mean(0)
        mesh.apply_translation([-x, -y, -mesh.bounds[0, 2]])
        (OUT/f'{name}.stl').write_bytes(checked(mesh))
        record(name, mesh)
        print(name, mesh.extents.round(1), f'{mesh.volume*1.27e-3:.0f} g')
