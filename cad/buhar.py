"""BD 2-4-0 buhar takımı: 20 mm ultrasonik disk, fitil, su deposu ve kum domundan dolum.

Araç koordinatları: X ön, Z yukarı, aks z = 0. Depo platforma oturur, kazan üstüne iner.
"""
import numpy as np
from manifold3d import CrossSection as C, Manifold as M, Mesh

from klasik import OUT, V, checked, record, remesh
from klasik_ek import as_mesh

STACK, FILL = (V['sb_x0']+V['sb_x1'])/2, V['sand_x']
AXIS = V['boil_z']
X0, X1, HALF, Z0, Z1 = 50, 124, 22, 40, 64
DISC_Z = 86
NARROW, NECK = 13, 77


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1-x0, y1-y0, z1-z0]).translate([x0, y0, z0])


def rod(d, x, z0, z1, d2=None):
    return M.cylinder(z1-z0, d/2, (d2 or d)/2, quality=72).translate([x, 0, z0])


def turn(profile, x):
    return C([profile]).revolve(96).translate([x, 0, 0])


def saddle(d):
    return M.cylinder(300, d/2, quality=160).rotate([0, 90, 0]).translate([-100, 0, AXIS])


def boiler():
    mesh = remesh('lok_kazan')
    solid = M(Mesh(np.asarray(mesh.vertices, np.float32), np.asarray(mesh.faces, np.uint32)))
    assert solid.volume() > 100000
    solid = solid.transform(np.array([[0, 0, 1, V['boil_x0']], [0, 1, 0, 0], [-1, 0, 0, 63.5]], float))
    # Baca geçişi büyür; kum domu deliği dolum boynuna yeter.
    # Alttan depo yuvası: iç perdeye deponun geçeceği pencere açılır.
    return solid-rod(14.4, STACK, 80, 110)-plan(-.8).extrude(Z1+3.2-20).translate([0, 0, 20])


def stack():
    outer = turn([(0, 88), (13.5, 88), (13.5, 99), (8.2, 104.5), (8.2, 112), (10.8, 118), (10.8, 121), (0, 121)], STACK)
    return (outer-saddle(V['sb_d']+.2)+rod(14, STACK, 92.5, 100))-rod(11, STACK, 80, 106)-rod(11, STACK, 105.9, 130, 14)


def filler_cap():
    dome = turn([(0, 86), (11, 86), (11, 100), (7, 104), (0, 104)], FILL)-saddle(V['boil_d']+.2)
    return dome-rod(10.9, FILL, 80, 99.4)


def plan(inset=0):
    # Arka bölüm dar: kazanın X=70'teki iki vida yuvasının arasından geçer.
    r = lambda x0, x1, h: C([(x0+inset, -h+inset), (x1-inset, -h+inset), (x1-inset, h-inset), (x0+inset, h-inset)])
    return r(X0, X1, NARROW)+r(NECK, X1, HALF)


def tank():
    body = plan().extrude(Z1-Z0).translate([0, 0, Z0])-plan(2.4).extrude(Z1-Z0).translate([0, 0, Z0+2.4])
    for x in (X0+4, X1-4):
        for y in ((-NARROW+4, NARROW-4) if x < NECK else (-HALF+4, HALF-4)):
            body += box(x-4, x+4, y-4, y+4, 29.1, Z0+1)
    # Fitilin ayağı: su her yandan girer.
    ring = (rod(12, STACK, Z0+2, Z0+8)-rod(8.6, STACK, Z0, Z0+9))-box(STACK-8, STACK+8, -1.5, 1.5, Z0+2.4, Z0+9)
    return body+ring


def lid():
    plate = plan().extrude(2.4).translate([0, 0, Z1])
    plate += plan(2.6).extrude(2.1).translate([0, 0, Z1-2])-plan(4.6).extrude(3).translate([0, 0, Z1-3])
    tower = rod(25, STACK, Z1+1, DISC_Z+3)-rod(20.6, STACK, Z1-3, DISC_Z-6)-rod(20.6, STACK, DISC_Z-6.01, DISC_Z-1.5, 15)-rod(15, STACK, DISC_Z-2, DISC_Z+4)
    tower -= rod(20.4, STACK, DISC_Z, DISC_Z+4)+box(STACK-16, STACK, -1.6, 1.6, DISC_Z, DISC_Z+4)
    neck = rod(10.6, FILL, Z1+1, 98.6)
    guide = rod(12, STACK, Z1-2, Z1+2.4)-rod(8.6, STACK, Z1-4, Z1+4)
    spokes = box(STACK-11, STACK+11, -1.5, 1.5, Z1, Z1+2.4)-rod(8.6, STACK, Z1-4, Z1+4)
    out = (plate-rod(20.6, STACK, Z1-4, Z1+4))+tower+guide+spokes+neck
    out -= rod(6, FILL, Z1-4, 100)
    groove = rod(20, FILL, 94.5, 96.2)-rod(8.4, FILL, 94, 97)
    return out-groove


def clamp():
    ring = rod(25, STACK, DISC_Z+3.05, DISC_Z+5)+rod(20, STACK, DISC_Z+1.6, DISC_Z+3.1)
    return ring-rod(13, STACK, 80, 100)


def placed():
    return {'Boiler': boiler(), 'Chimney': stack(), 'SandDome': filler_cap(), 'BuharDepo': tank(), 'BuharKapak': lid(), 'BuharHalka': clamp()}


if __name__ == '__main__':
    p = placed()
    flip = lambda m: m.rotate([180, 0, 0])
    printed = {'lok_kazan_buhar': p['Boiler'].rotate([0, -90, 0]), 'lok_baca_buhar': flip(p['Chimney']), 'lok_su_kapagi': flip(p['SandDome']),
               'buhar_depo': p['BuharDepo'], 'buhar_kapak': p['BuharKapak'], 'buhar_halka': flip(p['BuharHalka'])}
    for name, shape in printed.items():
        mesh = as_mesh(shape)
        x, y, _ = mesh.bounds.mean(0)
        mesh.apply_translation([-x, -y, -mesh.bounds[0, 2]])
        (OUT/f'{name}.stl').write_bytes(checked(mesh))
        record(name, mesh)
        print(name, mesh.extents.round(1), f'{mesh.volume*1.27e-3:.1f} g')
