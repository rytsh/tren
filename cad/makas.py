"""Motorlu makas: sabit göbek, iki oynar dil, çekme çubuğu ve yan kutuda ters duran 9 g servo.

Koordinatlar mm: X ana hat boyunca (0..400), Y sola, Z yukarı; ray üstü 13. Sol makas çizilir, sağ aynasıdır.
"""
from math import cos, degrees, radians, sin, sqrt

import numpy as np
from manifold3d import CrossSection as C, Manifold as M, OpType

from build import V

R, HALF, TOP = V['curve_radius'], 25, 13
FACE = V['track_gauge']/2               # ray iç yüzü
TIP, HEEL, BAR = 40, 165, 62            # dil ucu, dil pimi, çekme çubuğu (X)
SWING = degrees(6/(HEEL-TIP))           # uçta 6 mm açılma
STROKE = 6*(HEEL-BAR)/(HEEL-TIP)
FLOOR = TOP-V['flange_h']-.1            # göbekte flanş bu tabanda yürür
WAY, CHECK = 3.4, 2.9                   # göbek ve kılavuz ray olukları
SERVO = (BAR-9, -79)                    # servo mili; krank +X yönünde 9 mm


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1-x0, y1-y0, z1-z0]).translate([x0, y0, z0])


def rod(x, y, d, z0, z1):
    return M.cylinder(z1-z0, d/2, quality=40).translate([x, y, z0])


def add(items):
    return M.batch_boolean(items, OpType.Add)


def line(y0, y1, x0=0, x1=400):
    return C([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def arc(r0, r1, a0=0., a1=30.):
    """Merkezi (0, R) olan yay şeridi; açılar derece."""
    a = np.radians(np.linspace(a0, a1, 121))
    at = lambda r, t: (r*sin(t), R-r*cos(t))
    return C([at(r1, t) for t in a]+[at(r0, t) for t in a[::-1]])


def pivots():
    return (HEEL, HALF), (HEEL, R-sqrt((R+HALF)**2-HEEL**2))


def tongues():
    """Kapalı konumda: [düz yolun sol rayı, ayrımın sağ rayı]."""
    window = line(-60, 60, TIP, HEEL)
    routes = [(line(FACE, FACE+5), arc(R-HALF-2.65, R-FACE+.15)), (arc(R+FACE, R+FACE+5), line(-FACE-5.15, -FACE+.15))]
    out = []
    for (route, stock), (px, py), inward in zip(routes, pivots(), (-1, 1)):
        plan = (route ^ window) - stock
        blade = plan.extrude(TOP-5.2).translate([0, 0, 5.2])
        # Uç 1 mm alçaktan başlar; tekerlek basamak görmez.
        blade -= M.cube([60, 200, 4]).translate([-60, -100, 0]).rotate([0, -2.6, 0]).translate([TIP+22, 0, TOP])
        blade += rod(px, py, 10, 5.2, 10)
        y = HALF if inward < 0 else R-sqrt((R+HALF)**2-BAR**2)
        edge = y+inward*2.5
        blade += box(BAR-5, BAR+5, min(edge-inward*1.2, edge+inward*8), max(edge-inward*1.2, edge+inward*8), 5.2, 9.6)
        blade -= rod(BAR, edge+inward*4, 1.7, 5, 9)
        out.append(blade-rod(px, py, 2.5, 5, 11.5))
    return out


def links():
    """Dillerin çubuğa bağlandığı M2 vidaların Y konumu, düz yolda."""
    curve = R-sqrt((R+HALF)**2-BAR**2)
    return HALF-2.5-4, curve+2.5+4+STROKE


def bar():
    a, b = links()
    body = box(BAR-5.5, BAR+5.5, SERVO[1]-20, a+6, 1.3, 4.3)+box(BAR, BAR+13, SERVO[1]-9, SERVO[1]-5, 1.3, 4.3)
    body += box(BAR+9, BAR+13, SERVO[1]-9, SERVO[1]-5, 4.2, 9)
    for y in (a, b):
        body -= box(BAR-1.7, BAR+1.7, y-1.15, y+1.15, 0, 5)+rod(BAR, y, 4.6, 0, 3)
    return body-box(BAR-2.6, BAR+2.6, SERVO[1]+STROKE/2-1.1, SERVO[1]+STROKE/2+1.1, 0, 5)


def body():
    straight, curve = line(-33, 33), arc(R-33, R+33)
    plan = straight+curve
    clip = box(0, 400, -120, 200, -1, 30)
    deck = plan.extrude(2.6)
    ties = add([box(x-4, x+4, -60, 200, 0, 5) for x in range(8, 400, 16)])+box(TIP-8, HEEL+12, -60, 200, 0, 5)
    deck += ties ^ plan.extrude(6)
    stocks = line(-FACE-5, -FACE)+arc(R-HALF-2.5, R-FACE)
    closures = (line(FACE, FACE+5, HEEL+5.6)+(arc(R+FACE, R+FACE+5) ^ line(-60, 200, HEEL+5.6)))
    # Göbek: raylar ve kanat rayları, iki yolun flanş olukları kadar kesilir.
    wings = line(FACE-WAY-4, FACE-WAY, 226, 296)+arc(R+FACE-WAY-4, R+FACE-WAY, 16.9, 22.2)
    ways = line(FACE-WAY, FACE)+arc(R+FACE-WAY, R+FACE)
    frog = ((closures+wings) ^ line(-60, 200, 200)).extrude(TOP)-ways.extrude(9).translate([0, 0, FLOOR])
    frog += ((line(FACE-12, FACE+12, 226, 300)+arc(R+FACE-12, R+FACE+9, 16.9, 22.6)) ^ plan).extrude(FLOOR)
    lead = (closures ^ line(-60, 200, 0, 200)).extrude(TOP)
    guards = C([(222, -FACE+CHECK+2), (232, -FACE+CHECK), (288, -FACE+CHECK), (298, -FACE+CHECK+2), (298, -FACE+CHECK+6), (222, -FACE+CHECK+6)])
    guards += arc(R-FACE+CHECK, R-FACE+CHECK+4, 17.4, 21.8)
    out = deck+stocks.extrude(TOP)+lead+frog+guards.extrude(TOP)
    # Motor tablası ve çubuk kanalı.
    sx, sy = SERVO
    out += box(38, 94, -108, -30, 0, 5)
    out -= box(BAR-6, BAR+6, -110, 30, 1, 5.05)+box(BAR+5, BAR+14, sy-14.6, sy+3, 1, 5.05)
    # Servo ters durur: kulakları iki direğe oturur, krank çubuğun üstünde döner.
    for y, y0, y1 in ((sy+8.6, sy+6.4, sy+12), (sy-19.2, sy-23, sy-17)):
        out += box(sx-6, sx+2.6, y0, y1, 4.9, 16)-rod(sx, y, 1.7, 7, 17)
    out -= box(BAR-6, BAR+6, -110, -60, 5, 17)
    for y in (-71, -102):
        for x in (BAR+12, BAR+21.5):
            out -= rod(x, y, 1.7, 1, 6)
    for x, y in ((42, -66), (90, -66), (42, -104), (90, -104)):
        out -= rod(x, y, 2.5, 1, 6)
    for px, py in pivots():
        out -= rod(px, py, 3.4, -1, 6)+rod(px, py, 6.6, -1, 2.4)
    for x, y in ((9, 0), (190, -12), (212, -8), (390, -8), (345, 85)):
        out -= rod(x, y, 3.4, -1, 6)
    return (out ^ clip) ^ trim()


def trim():
    """Komşu raylara 0,25 mm pay; ayrım ucu 30° kesilir."""
    end = M.cube([600, 900, 60]).translate([-600.25, -450, -20]).rotate([0, 0, 30]).translate([R*.5, R*(1-cos(radians(30))), 0])
    return box(.25, 399.75, -120, 48, -5, 40)+(box(.25, 420, 20, 200, -5, 40) ^ end)


def hood():
    shell = box(38, 94, -108, -62, 5, 45)-box(40, 92, -106, -64, 4, 43)
    shell -= box(BAR-6.5, BAR+6.5, -64.5, -60, 4, 11)+box(70, 80, -109, -105, 4, 10)
    for x, y in ((42, -66), (90, -66), (42, -104), (90, -104)):
        shell += box(x-3, x+3, y-3, y+3, 5, 43.5)-rod(x, y, 3.4, 4, 50)-rod(x, y, 6.2, 14, 50)
    # Panjur çizgileri
    for z in (20, 25, 30):
        shell -= box(50, 82, -109, -107.4, z, z+2)
    return shell


def crank(angle):
    """Servo krankı ve pimi; yalnız çakışma kontrolü ve görsel için."""
    arm = rod(0, 0, 7, 5.4, 8)+box(0, 11, -2.2, 2.2, 5.4, 7.4)+rod(9, 0, 1.9, 1.6, 6)
    return arm.rotate([0, 0, angle]).translate([*SERVO, 0])


def servo():
    x, y = SERVO
    return box(x-6, x+6, y-16.6, y+6, 11.5, 34.5)+box(x-6, x+6, y-21.6, y+11, 16, 18.4)+rod(x, y, 11.6, 8, 12)


def state(t):
    """t = 0 düz, 1 ayrım; dillerin, çubuğun ve krankın yeri."""
    (ax, ay), (bx, by) = pivots()
    a, b = tongues()
    turn = lambda m, x, y, d: m.translate([-x, -y, 0]).rotate([0, 0, d]).translate([x, y, 0])
    return {'Dil0': turn(a, ax, ay, SWING*t), 'Dil1': turn(b, bx, by, -SWING*(1-t)),
            'Cubuk': bar().translate([0, -STROKE*t, 0]),
            'Krank': crank(degrees(np.arcsin((STROKE/2-STROKE*t)/9)))}


def parts(joint):
    whole = body()
    lug = add([C([(-1, -5), (7, -7), (7, 7), (-1, 5)]).extrude(5).translate([200, y, 0]) for y in (-16, 14)])
    slot = add([C([(-1, -5.2), (7.2, -7.2), (7.2, 7.2), (-1, 5.2)]).extrude(8).translate([200, y, -1]) for y in (-16, 14)])
    front = (whole ^ box(-1, 199.9, -120, 200, -1, 30))+lug
    back = (whole ^ box(200.1, 420, -120, 200, -1, 30))-slot
    end = [R*.5, R*(1-cos(radians(30)))]
    front = joint(front, 0, 0, 180)
    back = joint(joint(back, 400, 0, 0), *end, 30)
    a, b = tongues()
    return {'on': front, 'arka': back, 'dil_duz': a, 'dil_yay': b, 'cubuk': bar(), 'kutu': hood()}


def wheel(x, y, heading):
    """Aks çifti: iki tekerlek, arkadan arkaya 40 mm. Merkez ray üstünden 21 mm yukarıda."""
    out = []
    for s in (-1, 1):
        w = M.cylinder(1.8, 23.5, quality=96)+M.cylinder(7.5, 21, 20.7, quality=96)
        out.append(w.rotate([-90 if s > 0 else 90, 0, 0]).translate([0, s*20, TOP+21.02]))
    return add(out).rotate([0, 0, heading]).translate([x, y, 0])
