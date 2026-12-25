"""BD 2-4-0 için N20 tahrik: enine redüktörlü motor, iki aksı da süren 1:1 dişli dizisi.

Motor ön aksı doğrudan, arka aksı iki 12 dişli avare üzerinden çevirir; iki avare yönü korur.

Koordinatlar boji STL'siyle aynı: X boyuna, Y yukarı (aks -12), Z yanal (0..38).
"""
from math import acos, cos, pi, radians, sin, tan

import numpy as np
from manifold3d import Manifold as M, Mesh

from klasik import CS, OUT, V, checked, record, remesh
from klasik_ek import as_mesh

TEETH, FACE = 20, 3.2
AXLE_X, AXLE_Y = V['loco_ax_p'], -12.0
MOTOR_X = AXLE_X - TEETH*V['gear_m'] - V['mesh_backlash']
MOTOR_W, MOTOR_H, MOTOR_L = V['n20_w'], V['n20_h'], V['n20_len']
FRONT = 27.8          # redüktör ön yüzü; arka uç Z=2,3, tekerlek iç yüzü Z=-1
GEAR_Z = 28.4
FIT = .15             # her yanda
IDLE = 12
_reach = (TEETH+IDLE)/2*V['gear_m']+.1
_half = (MOTOR_X+AXLE_X-(IDLE*V['gear_m']+.1))/2
IDLE_Y = AXLE_Y+(_reach**2-_half**2)**.5
IDLERS = (MOTOR_X-_half, -AXLE_X+_half)   # motor tarafı, arka aks tarafı


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1-x0, y1-y0, z1-z0]).translate([x0, y0, z0])


def rod(d, x, y, z0, z1):
    return M.cylinder(z1-z0, d/2, quality=48).translate([x, y, z0])


def gear(z=TEETH, m=V['gear_m'], backlash=.1):
    """20° evolvent; diş dibi bölüm dairesinin 1,2 m altında."""
    rp, a = z*m/2, radians(20)
    rb, ra, rf = rp*cos(a), rp+m, rp-1.2*m
    inv = lambda t: tan(t)-t
    half = pi/(2*z) - backlash/(2*rp) + inv(a)
    flank = [(r, half-inv(acos(min(1, rb/r)))) for r in np.linspace(max(rb, rf), ra, 9)]
    points = []
    for i in range(z):
        c = 2*pi*i/z
        side = [(rf, flank[0][1])] + flank
        points += [(r*cos(c-t), r*sin(c-t)) for r, t in side]
        points += [(r*cos(c+t), r*sin(c+t)) for r, t in reversed(side)]
    return CS([points])


def pinion():
    # Ø3 D mil, düz yüz 2,5; delikte 0,1 mm pay.
    shaft = CS.circle(1.55, 40) - CS.square((4, 4)).translate((1.05, -2))
    return (gear() - shaft).extrude(FACE)


def idler():
    # M3 x 10 vidanın üstünde serbest döner.
    return gear(IDLE).extrude(FACE) - M.cylinder(9, 1.65, quality=48).translate([0, 0, -1])


def axle_gear():
    body = gear().extrude(FACE) + M.cylinder(FACE+7, 5, quality=64)
    body -= M.cylinder(30, V['gear_bore']/2, quality=48).translate([0, 0, -1])
    # M3 setskur, göbeğin ortasından.
    return body - M.cylinder(8, 1.25, quality=32).rotate([0, 90, 0]).translate([0, 0, FACE+3.5])


def frame():
    mesh = remesh('sasi_motorlu_040')
    body = M(Mesh(np.asarray(mesh.vertices, np.float32), np.asarray(mesh.faces, np.uint32)))
    assert body.volume() > 40000
    # RS-370 perdesi ve yatağı: yan levhalar arasındaki her şey (döner pim yatağı X<-23 kalır).
    body -= box(-22.5, 20, -23, 23, 6, 32)
    body -= box(8, 14, 0, 23, -1, 39) + box(-22.5, 14, 14, 23, -1, 39)
    x0, x1 = MOTOR_X-MOTOR_W/2-FIT, MOTOR_X+MOTOR_W/2+FIT
    y0, y1 = AXLE_Y-MOTOR_H/2-FIT, AXLE_Y+MOTOR_H/2
    body += box(x0-6.5, x1+6.5, y0-2.6, y1-.3, 5.9, 25)
    # Motor üstten iner. Yan levhanın 2,1 mm'lik dış kabuğu geriye kaymayı durdurur;
    # ortadaki 8 mm kanal lehim uçları ve kablolar içindir.
    body -= box(x0, x1, y0, 23, 2.1, 26)
    body -= box(MOTOR_X-4, MOTOR_X+4, y0+1, 23, -1, 3)
    for x in screws():
        body -= M.cylinder(9, 1.05, quality=32).rotate([90, 0, 0]).translate([x, y1+.5, 15.5])
    body -= rod(5, MOTOR_X, AXLE_Y, 31, 39)
    # Arka aks dişlisinin yuvası; kesilen bağın üstü kalınlaşır.
    body += box(-39, -23.6, .5, 4, 25, 33.5)
    body -= rod(2*TEETH/2+3.4, -AXLE_X, AXLE_Y, 24, 32.2)
    for x in IDLERS:
        body -= rod(IDLE+3.4, x, IDLE_Y, 27.6, 32.2)
        body += rod(6, x, IDLE_Y, GEAR_Z+FACE+.3, 33.5)
        body -= rod(V['m3_tap'], x, IDLE_Y, 30, 39)
        body -= rod(6.6, x, IDLE_Y, -1, 27)    # vida ve tornavida karşı levhadan girer
    return body


def screws():
    return [MOTOR_X+s*(MOTOR_W/2+FIT+3.3) for s in (-1, 1)]


def cap():
    """Düz basılır; M2,5 x 8 iki vida motoru 0,3 mm payla sıkıştırır."""
    plate = box(-12.4, 12.4, -6, 6, 0, 3)
    for x in screws():
        plate -= rod(2.8, x-MOTOR_X, 0, -1, 4)
    return plate


def motor():
    y0 = AXLE_Y-MOTOR_H/2
    body = box(MOTOR_X-MOTOR_W/2, MOTOR_X+MOTOR_W/2, y0, y0+MOTOR_H, FRONT-MOTOR_L, FRONT)
    return body + rod(3, MOTOR_X, AXLE_Y, FRONT, FRONT+9)


def phases():
    """Diş açıları: her çiftte bir diş, karşısındakinin boşluğuna bakar."""
    points = [(MOTOR_X, TEETH), (IDLERS[0], IDLE), (IDLERS[1], IDLE), (-AXLE_X, TEETH)]
    ys, out = [AXLE_Y, IDLE_Y, IDLE_Y, AXLE_Y], [180/TEETH]
    for i in range(3):
        (x0, z0), (x1, z1) = points[i], points[i+1]
        line = np.degrees(np.arctan2(ys[i+1]-ys[i], x1-x0))
        out.append(line+180-180/z1-(out[-1]-line)*-z0/z1*-1)
    return out


def placed():
    """Montaj yerleri; görsel ve çakışma kontrolü aynı parçaları kullanır."""
    phase, first, second, rear = phases()
    return {
        'Frame': frame(), 'MotorN20': motor(),
        'MotorCap': cap().rotate([-90, 0, 0]).translate([MOTOR_X, AXLE_Y+MOTOR_H/2, 15.5]),
        'MotorPinion': pinion().rotate([0, 0, phase]).translate([MOTOR_X, AXLE_Y, GEAR_Z]),
        'MotorIdlerA': idler().rotate([0, 0, first]).translate([IDLERS[0], IDLE_Y, GEAR_Z]),
        'MotorIdlerB': idler().rotate([0, 0, second]).translate([IDLERS[1], IDLE_Y, GEAR_Z]),
        'MotorGearRear': axle_gear().rotate([180, 0, 0]).rotate([0, 0, rear]).translate([-AXLE_X, AXLE_Y, GEAR_Z+FACE]),
        'MotorGear': axle_gear().rotate([180, 0, 0]).translate([AXLE_X, AXLE_Y, GEAR_Z+FACE]),
    }


def world(mesh):
    """Boji STL'sinden lokomotif montajının koordinatlarına."""
    v = mesh.vertices.copy()
    mesh.vertices = np.column_stack((v[:, 0]+68, 19-v[:, 2], v[:, 1]+46))
    return mesh


if __name__ == '__main__':
    for name, shape in {'lok_boji_n20': frame(), 'n20_kapak': cap(),
                        'n20_pinyon': pinion(), 'n20_aks_disli': axle_gear(), 'n20_ara_disli': idler()}.items():
        mesh = as_mesh(shape)
        mesh.apply_translation([0, 0, -mesh.bounds[0, 2]])
        (OUT/f'{name}.stl').write_bytes(checked(mesh))
        record(name, mesh)
        print(name, mesh.extents.round(1), f'{mesh.volume*1.27e-3:.1f} g')
