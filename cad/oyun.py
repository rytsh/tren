"""Oyun vagonları ve radar tarama takımı. Araç koordinatları: X ön, Z yukarı, aks z = 0, platform üstü 29.

Hepsi ortak 250 platformuna alttan dört M3 x 8 ile bağlanır; TrenBus iki uçtaki tutucudan girer,
tabanın altındaki kapalı kanaldan geçer; platformun altına inmez.
"""
from manifold3d import CrossSection as C, Manifold as M, OpType

import n20
from klasik import OUT, V, checked, record, rect
from klasik_ek import as_mesh

Z = V['fp_z']+V['fp_t']
PIVOT, HX, HY = V['car_bogie_x'], V['car_hole_x'], V['car_hole_y']


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1-x0, y1-y0, z1-z0]).translate([x0, y0, z0])


def rod(x, y, d, z0, z1):
    return M.cylinder(z1-z0, d/2, quality=72).translate([x, y, z0])


def add(items):
    return M.batch_boolean(items, OpType.Add)


def slab(w, h, r, z0, z1, x=0, y=0):
    return rect(w, h, x, y, r).extrude(z1-z0).translate([0, 0, z0])


def base(t=2.4):
    """Dört vida kulağı ve üstteki pim başlarına yer bırakan taban."""
    out = slab(200, 84, 3, Z, Z+t)
    for sx in (-1, 1):
        if t < 5:
            out += rod(sx*PIVOT, 0, 12, Z, Z+6.4)
        for sy in (-1, 1):
            out += slab(20, 9, 2, Z, Z+8, sx*106, sy*HY)
    for sx in (-1, 1):
        out -= rod(sx*PIVOT, 0, 8, Z-1, Z+4.6)
        for sy in (-1, 1):
            out -= rod(sx*HX, sy*HY, V['m3_tap'], Z-1, Z+6.8)
    return out


# --- TrenBus kanalı: tabanın altından açık, platform kapatır. Boji pimlerinin yanından dolaşır. ---
DUCT_W, DUCT_H, DUCT_Y = 8, 3.4, -13
DUCT = ((104, 0), (92, 0), (80, DUCT_Y), (-80, DUCT_Y), (-92, 0), (-104, 0))


def path(points, width):
    dots = [C.circle(width/2, 32).translate(p) for p in points]
    return C.batch_boolean([C.batch_hull([a, b]) for a, b in zip(dots, dots[1:])], OpType.Add)


def duct(shape, points=DUCT, ends=(1, -1)):
    """Kanalı açar; uçtaki dil tutucuya kadar uzanıp kabloyu örter."""
    for s in ends:
        shape += box(min(s*99, s*103.4), max(s*99, s*103.4), -7, 7, Z, Z+5.6)
    return shape-path(points, DUCT_W).extrude(DUCT_H+1).translate([0, 0, Z-1])


STUD, STUD_H, PITCH = 4.8, 1.7, 8    # LEGO uyumlu düğme; çapı numuneyle ayarla


def studs(nx, ny, z, d=STUD, x=0, y=0):
    one = C.circle(d/2, 32)
    # Kök tabana 0,4 mm gömülür; üst kenarda 0,2 mm pah.
    stud = one.extrude(STUD_H+.2).translate([0, 0, z-.4])+M.cylinder(.2, d/2, d/2-.2, 32).translate([0, 0, z+STUD_H-.2])
    return add([stud.translate([x+(a-(nx-1)/2)*PITCH, y+(b-(ny-1)/2)*PITCH, 0]) for a in range(nx) for b in range(ny)])


def grid():
    """Boş 250: 24 x 10 düğmeli, LEGO uyumlu kesintisiz taban."""
    out = duct(base(5.6)+studs(24, 10, Z+5.6))
    out = outlet(out)
    assert len(out.slice(Z+6.6).decompose()) == 24*10+5, 'Düğme eksik veya bitişik'
    return out


OUTLET = (107.3, 22.1)


def outlet_shape(gap=0):
    w, h, key = V['bus_conn_w']-gap, V['bus_conn_h']-gap, V['conn_key_h']
    return rect(w, h)+rect(V['conn_key_w']-gap, key+.5, y=h/2+key/2-.25)


def outlet(out):
    """Yukarı bakan aksesuar yuvası; altında ek odası, tabanda sigorta cebi. Hat kesilmeden fiş takılır."""
    x, y = OUTLET
    out += box(99, x+8.2, y-5.1, y+6.3, Z, Z+16)
    out -= outlet_shape().extrude(9).translate([x, y, Z+8])
    out -= box(x-3, x+3, y-1.5, y+1.5, Z+5, Z+9)
    out -= box(x-6.2, x+6.2, y-3.1, y+4.3, Z-1, Z+6)
    return out-box(84, x, y-3.1, y+6, Z-1, Z+DUCT_H)-box(86, 94, 0, y, Z-1, Z+DUCT_H)


def outlet_cap():
    """Boş yuvanın kapağı, takılı konumda: z = 0 yuvanın ağzı, dil aşağıda."""
    w, h, t = V['bus_conn_w']+4, V['bus_conn_h']+4, V['conn_key_h']
    return rect(w, h+t, y=t/2, r=1).extrude(2)+outlet_shape(.3).extrude(6).translate([0, 0, -5.9])


def stud_sample():
    """Üç çapta 2 x 2 düğme; kenardaki çentik sayısı: 1 = 4,7, 2 = 4,8, 3 = 4,9 mm."""
    out = slab(56, 18, 2, 0, 3.2)
    for i, d in enumerate((4.7, 4.8, 4.9)):
        out += studs(2, 2, 3.2, d, (i-1)*18)
        for n in range(i+1):
            out -= box((i-1)*18+(n-i/2)*3-.6, (i-1)*18+(n-i/2)*3+.6, -10, -8, -1, 5)
    return out


def bottle():
    out = base(5.6)
    out += slab(196, 84, 4, Z+5, Z+78)-slab(191.2, 79.2, 2, Z+5, Z+80)
    for x in (-49, 49):
        tube = rod(x, 0, 74.4, Z+5, Z+70)
        for s in (-1, 1):
            tube += box(x-6, x+6, min(s*34, s*41), max(s*34, s*41), Z+5, Z+70)
        out = (out+tube)-rod(x, 0, 70, Z+5.6, Z+80)
        window = C.circle(20, 64).translate([x, Z+44])+C.square((40, 20)).translate([x-20, Z+24])
        out -= window.extrude(120).rotate([90, 0, 0]).translate([0, 60, 0])
    return duct(out)


def slim(inner, x=0):
    """Ø70 yuvaya inen halka; altı esnek yaprak, üst kenarda çekme dudağı."""
    out = rod(x, 0, 69.2, Z+5.8, Z+76)+rod(x, 0, 73.6, Z+78.2, Z+80.2)
    out += M.cylinder(2.21, 34.6, 36.8, 72).translate([x, 0, Z+75.995])
    out -= rod(x, 0, inner, Z+7.8, Z+90)
    for a in range(0, 180, 45):
        out -= box(-40, 40, -1.5, 1.5, Z+7.8, Z+58).rotate([0, 0, a+22.5]).translate([x, 0, 0])
    return out


# --- Motorlu damper: arkada elektronik kulübesi, ortada kasa, önde servo ve 30:21 dişli ---
AXIS = Z+55                       # kasanın dönme ekseni; dolu kasa bunun altında asılıdır
TUB = (-42.5, 57.5)
POSTS = ((-51, -44), (59, 66))
GEAR_X, GEAR_W = 67.4, 4
SERVO_Z = AXIS-(30+21)/2-.15
SERVO_TOP = 73.5                  # servo gövdesinin mil tarafındaki yüzü
HUT = (-103, -53)


def alongx(shape, x0, x1):
    """XY kesiti (araç Y, Z) boyuna uzatır."""
    return shape.extrude(x1-x0).rotate([90, 0, 90]).translate([x0, 0, 0])


def xrod(d, x0, x1, z, y=0):
    return alongx(C.circle(d/2, 72).translate([y, z]), x0, x1)


def tipper_frame():
    out = base(3)
    for i, (x0, x1) in enumerate(POSTS):
        out += alongx(C([(-26, Z), (26, Z), (9, AXIS), (-9, AXIS)])+C.circle(9, 72).translate([0, AXIS]), x0, x1)
        out -= xrod(10.4 if i else 4.2, x0-1, x1+1, AXIS)
        out -= box(x0-1, x1+1, -6, 6, Z+3, Z+10)    # servo kablosu
    # Servo sehpası: servo önden girer, kulakları levhaya iki M2 x 8 ile bağlanır.
    plate = SERVO_TOP+V['sv_h']-V['sv_tab_z']-V['sv_tab_t']
    mid = -V['sv_shaft_off']
    out += box(plate-3, plate, mid-20, mid+20, Z, SERVO_Z+10)
    for y in (mid-20, mid+17):
        out += C([(plate-.5, Z), (plate+17, Z), (plate-.5, Z+22)]).extrude(3).rotate([90, 0, 0]).translate([0, y+3, 0])
    out -= box(plate-4, plate+1, mid-11.7, mid+11.7, SERVO_Z-6.4, SERVO_Z+6.4)
    for s in (-1, 1):
        out -= xrod(1.7, plate-4, plate+1, SERVO_Z, mid+s*V['sv_hole_s']/2)
    # Kulübe: altta ortak kart, üstte işlemci rafı.
    x0, x1 = HUT
    out += box(x0, x1, -42, 42, Z, Z+48)-box(x0+2.4, x1-2.4, -39.6, 39.6, Z+3, Z+50)
    for sy in (-1, 1):
        for sx in (-1, 1):
            cx = (x0+x1)/2+sx*17
            out += rod(cx, sy*28, 6.8, Z+2, Z+9)-rod(cx, sy*28, 2.5, Z+3, Z+10)
        for sx in (-1, 1):
            cx = (x0+x1)/2+sx*19
            out += box(cx-3.8, cx+3.8, sy*37-3.5, sy*37+3.5, Z+22, Z+28)
        out -= box(x0-1, x0+4, sy*22-9, sy*22+9, Z+30, Z+42)
        out -= box(x0+16, x1-16, sy*41-3, sy*41+3, Z+30, Z+42)
    out -= box(x0-1, x0+4, -8, 8, Z+8, Z+20)+box(x1-4, x1+1, -8, 8, Z+3.6, Z+12)
    # Ön tutucudan kulübeye kapalı tünel; kulübenin içinde tabandan yukarı açılır.
    way = (*DUCT[:3], (-62, DUCT_Y))
    out += path(way, DUCT_W+4).extrude(5.6).translate([0, 0, Z]) ^ box(-54, 99.5, -50, 50, Z, Z+6)
    return pockets(duct(out, way, (1,)))


def tipper_shelf():
    """İşlemci ve regülatör rafı; kulübenin dört köşe takozuna oturur."""
    x0, x1 = HUT
    out = box(x0+2.8, x1-2.8, -39.2, 39.2, Z+28.1, Z+30.1)
    for y in (-28, 0, 28):
        out -= box((x0+x1)/2-15, (x0+x1)/2-11, y-7, y+7, Z+27, Z+31)
    return out


def tipper_roof():
    x0, x1 = HUT
    out = box(x0-1.5, x1+.6, -44, 44, Z+48, Z+50.4)
    return out+box(x0+2.7, x1-2.7, -39.3, 39.3, Z+45, Z+48.1)-box(x0+4.7, x1-4.7, -37.3, 37.3, Z+44, Z+48)


def bucket():
    outer = C([(-22, Z+16), (22, Z+16), (40, Z+68), (-40, Z+68)])
    a, b = TUB
    solid = alongx(outer, a, b)
    out = solid-alongx(outer.offset(-2.4)+C([(-36.2, Z+64), (36.2, Z+64), (38.4, Z+70), (-38.4, Z+70)]), a+4, b-4)
    out += (xrod(16, a, a+9, AXIS)+xrod(16, b-12, b, AXIS)) ^ solid
    out -= xrod(3.6, a-1, a+10, AXIS)
    # Dişli milinin 7 mm karesi ve M3 x 20 çekme vidası.
    out -= alongx(C.square((7.3, 7.3), center=True).translate([0, AXIS]), b-5.2, b+1)
    out -= xrod(V['m3_tap'], b-13, b, AXIS)
    assert (out ^ box(-30, 40, -10, 10, Z+30, Z+80)).is_empty(), 'Kasa ağzı kapalı'
    return out


def drive_gear():
    """Servo dişlisi; servoya bakan yüzünde 25 mm'ye kısaltılmış çift kol yuvası."""
    out = n20.gear(30).extrude(GEAR_W)-M.cylinder(9, 2.5, quality=48).translate([0, 0, -1])
    return out-box(-12.8, 12.8, -3.1, 3.1, GEAR_W-1.9, GEAR_W+1)-M.cylinder(3, 3.8, quality=48).translate([0, 0, GEAR_W-1.9])


def tub_gear():
    """Kasa dişlisi, yatak mili ve kare ucu tek parça. Dişli yüzü tablada basılır."""
    reach = GEAR_X+GEAR_W-TUB[1]
    out = n20.gear(21).rotate(180/21).extrude(GEAR_W)+M.cylinder(reach, 5, quality=72)
    out += M.cube([7, 7, reach+4.8]).translate([-3.5, -3.5, 0])
    return out-M.cylinder(40, 1.7, quality=48).translate([0, 0, -1])-M.cylinder(4, 3.1, quality=48).translate([0, 0, -1])


def tipper_gears():
    turn = lambda g: g.rotate([90, 0, 90])
    return {'OyServoDisli': turn(drive_gear().rotate([0, 0, 90])).translate([GEAR_X, 0, SERVO_Z]),
            'OyKasaDisli': turn(tub_gear().rotate([0, 180, 0]).rotate([0, 0, 90])).translate([GEAR_X+GEAR_W, 0, AXIS])}


def pockets(shape):
    # Boji pimlerinin vida başları için alttan yuva.
    return shape-rod(PIVOT, 0, 8, Z-1, Z+4.6)-rod(-PIVOT, 0, 8, Z-1, Z+4.6)


def snack_frame():
    return pockets(duct(base(3)+slab(200, 84, 4, Z+2, Z+16)-slab(195.2, 79.2, 3, Z+7, Z+20)))


def bowl(x=0):
    return slab(64, 78, 8, Z+7.2, Z+42, x)-slab(59.2, 73.2, 6, Z+9.6, Z+45, x)


def phone():
    block = base(3)+slab(180, 80, 5, Z+2, Z+30)
    block -= box(-86, 86, -6.5, 6.5, Z+6.5, Z+40).rotate([0, 0, 0])
    # Çapraz yuva 8 derece geriye yatar: telefon öne veya arkaya bakar.
    block -= box(-6.5, 6.5, -41, 41, 0, 60).rotate([0, -8, 0]).translate([48, 0, Z+7])
    for x in (-60, -20):
        block -= box(x-13, x+13, 14, 34, Z+6, Z+40)+box(x-13, x+13, -34, -14, Z+6, Z+40)
    return pockets(duct(block))


# --- Radar 250 tarama takımı: servo doğrudan tablanın altında, mesafe sensörü çanağın ortasında ---
RX = V['rd_x']
TOP = V['rd_plate_top']


COVER_Y, COVER_W, COVER_H = -16, 20, 7     # vida kulaklarının yanından geçer


def radar_covers():
    """Kaide–kabin ve ön tutucu–kaide arasındaki kablo kapakları; uçları duvar çentiklerine girer."""
    y0, y1 = COVER_Y-COVER_W/2, COVER_Y+COVER_W/2
    rear = box(-42.2, 16.2, y0, y1, Z, Z+COVER_H)-box(-50, 20, y0+2, y1-2, Z-1, Z+COVER_H-2)
    front = box(83.8, 103.4, y0, y1, Z, Z+COVER_H)+box(95, 103.4, y0, 7, Z, Z+COVER_H)
    front -= box(80, 101.4, y0+2, y1-2, Z-1, Z+COVER_H-2)+box(97, 101.4, y0+2, 5, Z-1, Z+COVER_H-2)
    return {'RdKanalArka': rear, 'RdKanalOn': front-box(100, 110, -5, 5, Z-1, Z+COVER_H-2)}


def radar_base():
    x0, x1 = RX-V['rd_k_x'], RX+V['rd_k_x']
    out = box(x0, x1, -38, 38, Z, TOP)-box(x0+2.4, x1-2.4, -35.6, 35.6, Z-1, TOP-2.4)
    for s in (-1, 1):
        out += box(RX+s*40-4.2, RX+s*40+4.2, -5, 5, Z, Z+3)-rod(RX+s*40, 0, V['m3_tap'], Z-1, Z+4)
    # Servo alttan girer; mil tabla ekseninde. Kulaklar üst plakanın altına iki M2 ile bağlanır.
    cx = RX+V['sv_shaft_off']
    out -= box(cx-11.7, cx+11.7, -6.4, 6.4, TOP-4, TOP+1)
    for s in (-1, 1):
        x = cx+s*V['sv_hole_s']/2
        out += rod(x, 0, 6, TOP-2.4, TOP+1.4)-rod(x, 0, 1.7, TOP-4, TOP+2)
    out -= box(cx-11.7, cx+11.7, -6.4, 6.4, TOP-4, TOP+2)
    out -= box(x0-1, x1+1, COVER_Y-COVER_W/2-.3, COVER_Y+COVER_W/2+.3, Z-1, Z+COVER_H+.3)
    return out-rod(20, -32, 7, TOP-4, TOP+1)


def radar_table():
    out = slab(60, 60, 29.9, TOP+3.2, TOP+8.5, RX)
    out -= rod(RX, 0, 7.6, TOP+3, TOP+6.2)+box(RX-17, RX+17, -3.1, 3.1, TOP+3, TOP+5.2)
    return out-rod(RX, 0, 5, TOP, TOP+10)-rod(RX-20, -12, 5, TOP, TOP+10)


def radar_dish():
    """Düz bakan çanak; 13 x 18 mm VL53L1X kartı önden iki M2 ile oturur."""
    body = C([(0, -2), (6, -2), (22, 6.2), (22, 8), (0, 1.8)]).revolve(96)
    pad = slab(20, 24, 2, -1, 5)-slab(13.6, 18.6, .5, 3, 7)-box(-4, 4, -8, 8, -4, 4)
    stem = rod(0, 0, 6, -12, 0)-rod(0, 0, 2.2, -8, 8).rotate([90, 0, 0]).translate([0, 0, -8])
    return (body+pad)-slab(13.6, 18.6, .5, 3, 9)-box(-4, 4, -8, 8, 0, 4)+stem


def placed(kind):
    if kind == 'bos250':
        x, y = OUTLET
        return {'OyIzgara': grid(), 'OyTapa': outlet_cap().translate([x, y, Z+16])}
    if kind == 'sise250':
        return {'OySise': bottle(), **{f'OyInce{d}_{i}': slim(d+1.5, x) for d in (58, 53) for i, x in enumerate((-49, 49))}}
    if kind == 'damper250':
        return {'OyDamperAyak': tipper_frame(), 'OyKasa': bucket(), 'OyDamperRaf': tipper_shelf(), 'OyDamperCati': tipper_roof(), **tipper_gears()}
    if kind == 'ikram250':
        return {'OyTepsi': snack_frame(), **{f'OyKase{i}': bowl(x) for i, x in enumerate((-65, 0, 65))}}
    if kind == 'telefon250':
        return {'OyTelefon': phone()}
    dish = radar_dish().rotate([0, 90, 0]).translate([RX+8, 0, V['rd_dish_pin_z']+2])
    return {'RdBase': radar_base(), 'RdTable': radar_table(), 'RdDish': dish, **radar_covers()}


KINDS = ('bos250', 'sise250', 'damper250', 'ikram250', 'telefon250')

if __name__ == '__main__':
    printed = {'oyun_lego_taban': grid(), 'oyun_lego_numune': stud_sample(), 'oyun_priz_kapak': outlet_cap().rotate([180, 0, 0]), 'oyun_sise': bottle(), 'oyun_sise_ince_58': slim(59.5), 'oyun_sise_ince_53': slim(54.5), 'oyun_damper_ayak': tipper_frame(), 'oyun_damper_kasa': bucket(),
               'oyun_damper_raf': tipper_shelf(), 'oyun_damper_cati': tipper_roof().rotate([180, 0, 0]), 'oyun_damper_servo_disli': drive_gear(), 'oyun_damper_kasa_disli': tub_gear(),
               'oyun_tepsi': snack_frame(), 'oyun_kase': bowl(), 'oyun_telefon': phone(),
               **{f"radar_kablo_{'on' if k.endswith('On') else 'arka'}": m.rotate([180, 0, 0]) for k, m in radar_covers().items()}, 'radar_servo_kaide': radar_base().rotate([180, 0, 0]), 'radar_servo_tabla': radar_table().rotate([180, 0, 0]), 'radar_sensor_canak': radar_dish().rotate([180, 0, 0])}
    for name, shape in printed.items():
        mesh = as_mesh(shape)
        x, y, _ = mesh.bounds.mean(0)
        mesh.apply_translation([-x, -y, -mesh.bounds[0, 2]])
        (OUT/f'{name}.stl').write_bytes(checked(mesh))
        record(name, mesh)
        print(name, mesh.extents.round(1), f'{mesh.volume*1.27e-3:.0f} g')
