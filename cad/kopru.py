"""Köprü: ahşap iskele görünümlü ayaklar, ayaksız uzun açıklık kafesi ve ek plakaları.

Yükseklik H, vadi tabanından köprü tablasının altına kadardır. Çerçeve düz basılır.
"""
from math import atan2, degrees, hypot

from manifold3d import CrossSection as C, Manifold as M, OpType

from klasik import rect

HEIGHTS = range(60, 241, 20)
THICK, FIT = 12, .2
END = 34              # uçtaki ayağın ekseni, tablanın ucundan içeride
JOINT_HOLES = (56, 76, 90)


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1-x0, y1-y0, z1-z0]).translate([x0, y0, z0])


def bore(x, y, d=3.4):
    return M.cylinder(60, d/2, quality=32).translate([x, y, -20])


def beam(a, b, w):
    dx, dy = b[0]-a[0], b[1]-a[1]
    return rect(hypot(dx, dy)+w*.6, w).rotate(degrees(atan2(dy, dx))).translate([(a[0]+b[0])/2, (a[1]+b[1])/2])


def spread(h):
    return 52+.17*h


def frame(height):
    """Dört bacaklı iskele: dış bacaklar açılır, kuşaklar ve çapraz bağlar arada."""
    h = height-6
    out = C.square((150, 10)).translate([-75, h-10])+C.square((2*spread(h)+24, 10)).translate([-spread(h)-12, 0])
    at = lambda top, slope, y: top+slope*(h-y)
    for s in (-1, 1):
        out += beam((s*52, h-4), (s*spread(h), 4), 9)+beam((s*18, h-4), (s*(18+.05*h), 4), 8)
    panels = max(1, round(h/75))
    for i in range(panels):
        y0, y1 = 6+i*(h-12)/panels, 6+(i+1)*(h-12)/panels
        for s in (-1, 1):
            out += beam((s*at(52, .17, y0), y0), (-s*at(52, .17, y1), y1), 5)
        if i:
            out += beam((-at(58, .17, y0), y0), (at(58, .17, y0), y0), 7)
    return out.extrude(THICK)


def cap():
    out = box(-22, 22, -76, 76, 0, 8)-box(-THICK/2-FIT, THICK/2+FIT, -75-FIT, 75+FIT, -1, 5)
    for x in (-10, 10):
        for y in (-45, 45):
            out -= bore(x, y)
    return out


def shoe():
    out = box(-32, 32, -18, 18, 0, 10)-box(-THICK/2-FIT, THICK/2+FIT, -20, 20, 3, 11)
    for x in (-24, 24):
        out -= bore(x, 0)
    return out


def pier(height):
    """Yerinde ayak; z = 0 tablanın alt yüzü."""
    # Çerçevenin (x, y) düzlemi köprüde (Y, Z) olur.
    body = frame(height).translate([0, 0, -THICK/2]).rotate([90, 0, 90]).translate([0, 0, 3-height])
    y = spread(height-6)-4
    return [body, cap().translate([0, 0, -8]), *(shoe().translate([0, s*y, -height]) for s in (-1, 1))]


def long_truss():
    """Ayaksız köprü yanı: 10 mm başlıklar, uçlarda ek plakası delikleri."""
    out = rect(200, 96, r=2)
    for i in range(4):
        x = -96+i*48
        out -= C([(x+4, -38), (x+20, -38), (x+4, 22)])+C([(x+28, -38), (x+44, -38), (x+44, 22)])+C([(x+8, 38), (x+24, -22), (x+40, 38)])
    out = out.extrude(5)
    for x in (-92, -78, 78, 92):
        for y in (-43, 43):
            out -= bore(x, y)
    return out


def splice():
    out = rect(60, 10, r=2).extrude(4)
    for x in (-22, -8, 8, 22):
        out -= bore(x, 0)
    return out


def deck():
    out = box(-100, 100, -73, 73, 0, 5)
    for s in (-1, 1):
        for y in (61, 69):
            out += box(-100, 100, s*y-1.2, s*y+1.2, 4.8, 10)
        # Ek plakasına yer.
        for e in (-1, 1):
            out -= box(min(e*67, e*101), max(e*67, e*101), min(s*67.8, s*71), max(s*67.8, s*71), 5, 12)
            for x in JOINT_HOLES:
                out -= bore(e*x, s*45)
    return out


def parts():
    return {'kopru_taban': deck(), 'kopru_kafes_uzun': long_truss(), 'kopru_ek': splice(), 'kopru_baslik': cap().rotate([180, 0, 0]).translate([0, 0, 8]), 'kopru_pabuc': shoe(),
            **{f'kopru_ayak_{h}': frame(h) for h in HEIGHTS}}


def check():
    for h in HEIGHTS:
        items = pier(h)
        assert len(items[0].decompose()) == 1
        for i, a in enumerate(items):
            for b in items[i+1:]:
                assert (a ^ b).volume() < .01, f'Ayak {h} çakışıyor'
        whole = M.batch_boolean(items, OpType.Add).bounding_box()
        assert abs(whole[2]+h) < .01 and abs(whole[5]) < .01
