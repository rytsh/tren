"""Klasik seri: kollu tekerlekler, lokomotif ayrıntıları ve servis vagonları."""
import numpy as np
import trimesh
from manifold3d import Manifold, OpType

import build
from klasik import CS, OUT, V, checked, disc, rect, remesh, ring, save_plate, trim


def as_mesh(solid):
    data = solid.to_mesh()
    return trimesh.Trimesh(data.vert_properties[:, :3], data.tri_verts)


def wheel(kind):
    # Aynı döndürme kesiti: flanş, koniklik, göbek ve delikler standartla ortak.
    pilot = kind == 'on'
    drive = kind == 'lok'
    profile = (build.pilot_wheel() if pilot else build.wheel())[1]['params']['points']
    points = [[eval(v.replace(' mm', ''), {'__builtins__': {}}, V) for v in p] for p in profile]
    blank = CS(points).revolve(192)
    radius = V['lt_wheel_d' if pilot else 'wheel_d']/2
    rim = radius - V['rim_t']
    hub = V['boss_d']/2
    depth = V['wheel_w']
    slots = CS.circle(rim-.4, 144) - CS.circle(hub+.4, 96)
    count = 8 if pilot else 10
    for i in range(count//2):
        slots -= rect(2*radius, 2.4 if pilot else 3.2).rotate(i*360/count)
    if drive:
        x = V['crank_r']
        boss = V['crank_boss_d']/2
        slots -= disc(boss+1.2, x)
        blank += disc(boss, x).extrude(depth)
        blank -= disc(V['crank_tap']/2, x).extrude(depth).translate((0, 0, depth-V['crank_tap_depth']))
        # 38 x 2 mm O-ring kanalı: lastik, yuvarlanma yüzeyinden 0,3 mm taşar.
        blank -= (CS.circle(30, 192)-CS.circle(19.2, 192)).extrude(2.1).translate((0, 0, 3.4))
    slots = slots.offset(-.8).offset(.8, quality=24)
    assert len(slots.decompose()) == count
    solid = blank - slots.extrude(depth+2).translate((0, 0, -1))
    assert np.allclose(solid.bounding_box(), [-radius-V['flange_h']]*2+[0]+[radius+V['flange_h']]*2+[depth])
    assert len(solid.slice(1).to_polygons()) == count+2
    return as_mesh(solid)


def pipe(length):
    # Düz yapıştırma sırtı, yarım yuvarlak boru ve üç bilezik.
    section = disc(1.6) ^ rect(4, 4, y=2)
    body = section.extrude(length)
    for z in (2, length/2, length-2):
        collar = disc(2.2) ^ rect(5, 5, y=2.5)
        body += collar.extrude(2.4).translate((0, 0, z-1.2))
    return as_mesh(body.rotate((0, 90, 0)).rotate((90, 0, 0)).translate((-length/2, 0, 0)))


def coal():
    # Sabit tohumla her çalıştırmada aynı kırıklı yüzler; kapak tepesine düz oturur.
    rng = np.random.default_rng(240)
    stones = [rect(47, 55, r=2).extrude(1.6)]
    for x in np.linspace(-20, 20, 9):
        for y in np.linspace(-24, 24, 11):
            xy = [x, y] + rng.uniform(-1, 1, 2)
            height = rng.uniform(2.5, 5) + 4*(1-(x/30)**2-(y/36)**2)
            points = rng.uniform(-1, 1, (15, 3))
            points[:, 2] = (points[:, 2]+1)/2
            points *= [3.3, 3.3, height]
            points[:4] = [[-3,-3,0], [3,-3,0], [-3,3,0], [3,3,0]]
            stones.append(Manifold.hull_points(points).translate((*xy, .6)))
    return as_mesh(Manifold.batch_boolean(stones, OpType.Add))


def ladder():
    base, art = CS(), CS()
    for x in (-5, 5):
        base += rect(2.4, 39, x, r=1)
        for y in (-17, 0, 17):
            art += disc(.85, x, y)
    for y in (-15, -7.5, 0, 7.5, 15):
        base += rect(10, 2.4, y=y)
        art += rect(7, 1.4, y=y)
    return base, art


def controls():
    base = rect(36, 27, r=2)
    art = ring(base.offset(-1))
    for x, angle in [(-8, 55), (8, 125)]:
        art += ring(disc(6, x, 4)) + disc(1.2, x, 4)
        art += rect(4, 1.2, 1.5).rotate(angle).translate((x, 4))
        for dx in (-3, 0, 3):
            art += rect(1.4, 5, x+dx, -6.5)
            art += disc(1.2, x+dx, -5 if dx else -8)
    return base, art


def lightning():
    return CS([[(-1, 9), (-7, -1), (-1, -1), (-4, -10), (7, 2), (1, 2), (5, 9)]])


def energy():
    base = rect(174, 54, r=3)
    art = ring(base.offset(-1.5))
    for x in (-60, 60):
        base -= rect(29, 27.2, x, -.9)
        art += ring(rect(33, 31.2, x, -.9, 1.8))
    base -= rect(25, 9)
    art += ring(rect(29, 13, r=1.8))
    for x in (-29, 29):
        art += lightning().translate((x, 0)) + ring(disc(12, x))
    for y in (-18, 18):
        art += rect(70, 1.6, y=y)
    return base, art


def radar():
    base = rect(62, 26, r=2)
    art = ring(base.offset(-1)) + ring(disc(10)) + disc(2)
    art += rect(10, 1.4, 4).rotate(40)
    for sign in (-1, 1):
        for i in range(3):
            art += rect(14-3*i, 1.6, sign*20, 4-4*i)
    return base, art


def radar_cab():
    # Son pencere kesimi ön duvara kadar uzanıyor. 18 mm kapıyı açık tut.
    cab = remesh('radar_kabin')
    half = (V['car_body_l']/2+V['rd_cab_x1'])/2
    blocks = [trimesh.creation.box([V['wall_t'], 31, 23]).apply_translation(
        [half-V['wall_t']/2, side*24.5, 38]) for side in (-1, 1)]
    result = trimesh.boolean.union([cab, *blocks])
    assert np.isclose(result.volume-cab.volume, 62*22*V['wall_t'], atol=1)
    # Arka Ø8 platform deliğinin üstünü yuva omzu örtüyor. Arkadan gelen
    # hat için omuz altında ayrı çıkış aç, fişin oturduğu üst duvarı koru.
    opening = trimesh.creation.box([6, 6, 10]).apply_translation([-half+11.5, 0, 4])
    routed = trimesh.boolean.difference([result, opening])
    assert 200 < result.volume-routed.volume < 220
    # Ön duvarın dibinde kablo kapağının (oyun.radar_covers) girdiği çentik.
    notch = trimesh.creation.box([6, 20.6, 9.3]).apply_translation([half, -16, 2.65])
    return trimesh.boolean.difference([routed, notch])


def socket_sample():
    # bus_socket() kesiti: iç omuz tablaya oturur, fiş yüzü yukarı bakar.
    w, h = V['bus_conn_w'], V['bus_conn_h']
    t, key = V['hold_wall'], V['conn_key_h']
    depth = V['wall_t'] + V['hold_d']
    shoulder = depth - V['bus_conn_d']
    blank = rect(w+2*t, h+2*t+key, y=key/2).extrude(depth)
    pocket = rect(w, h) + rect(V['conn_key_w'], key+.5, y=h/2+key/2-.25)
    exit_hole = rect(V['conn_wire_w'], V['conn_wire_h']).extrude(depth+2)
    sample = blank - pocket.extrude(depth).translate((0,0,shoulder)) - exit_hole.translate((0,0,-1))
    assert np.isclose(sample.slice(shoulder/2).area()-sample.slice(depth-.5).area(),
                      pocket.area()-V['conn_wire_w']*V['conn_wire_h'])
    return as_mesh(sample)


def radar_socket():
    # +X ön yüz. Ayaklar platformun Ø8 geçişini iki yandan sarar.
    depth = V['wall_t'] + V['hold_d']
    half = V['bus_conn_w']/2 + V['hold_wall']
    z = V['bus_conn_z']-V['fp_z']-V['fp_t']
    bottom = z - V['bus_conn_h']/2 - V['hold_wall']
    # Numune koordinatları: X en, Y yükseklik, Z fiş yönü.
    shell = socket_sample()
    u,v,w = shell.vertices.T.copy()
    shell.vertices = np.column_stack((w-depth,u,v+z))
    pad = []
    for sign in (-1, 1):
        pad.append(trimesh.creation.box([depth,half-5,bottom+.5]).apply_translation(
            [-depth/2,sign*(half+5)/2,(bottom+.5)/2]))
        pad.append(trimesh.creation.box([depth,10,2.4]).apply_translation([-depth/2,sign*10,1.2]))
    # Ön köprü, arka açıklık Ø8 deliğe hizalı. Üstte 10 mm köprü kalır.
    pad.append(trimesh.creation.box([4,12,bottom+.5]).apply_translation([-2,0,(bottom+.5)/2]))
    result = trimesh.boolean.union([shell,*pad])
    # Teller fişin arkasından doğruca ayakların arasına iner, tabandaki kanala girer.
    drop = V['wall_t']+V['hold_d']-V['bus_conn_d']
    result = trimesh.boolean.difference([result, trimesh.creation.box([drop+1, V['conn_wire_w'], z-bottom+1]).apply_translation(
        [-depth+drop/2-.5, 0, (z+bottom-1)/2])])
    assert V['car_body_l']/2 - depth > V['rd_x'] + V['rd_k_x']
    return result


def observation():
    base = rect(184, 46, r=2)
    art = rect(180, 1.4, y=21) + rect(180, 1.4, y=-9)
    for i in range(-2, 3):
        x = i * V['gz_win_pitch']
        base -= rect(V['gz_win_w']+.8, V['gz_win_z1']-V['gz_win_z0']+.8, x, 6)
        art += ring(rect(32, 30, x, 6, 1.8)) + ring(rect(32, 9, x, -16, 3))
        art += disc(1.6, x, -16) + rect(16, 1.2, x, -16)
    return base, art


def sound_door():
    base = rect(43, 58, r=2)
    art = ring(base.offset(-1)) + ring(rect(34, 24, y=-12, r=2))
    for i, h in enumerate((5, 9, 14, 8, 17, 11, 6)):
        art += rect(2, h, (i-3)*4, 13, .8)
    art += rect(2, 10, 12, -12)
    return base, art


def speaker():
    base = ring(disc(25), 3.5)
    art = ring(disc(23.9), 1.3)
    for i in range(8):
        art += disc(1.2, 23.25).rotate(45*i)
    return base, art


def charge():
    base = rect(148, 29, r=3)
    art = ring(base.offset(-1.5)) + lightning() + ring(disc(11.5))
    for sign in (-1, 1):
        for i in range(3):
            art += rect(49-6*i, 1.8, sign*(40-3*i), 4-4*i, .7)
    return base, art


def main():
    OUT.mkdir(exist_ok=True)
    parts = {'lok_merdiven': ladder(), 'lok_kumanda': controls(), 'enerji_pano': energy(),
             'gozlem_pano': observation(), 'ses_kapi': sound_door(), 'ses_cerceve': speaker(),
             'sarj_pano': charge(), 'radar_pano': radar()}
    meshes = {name: trim(*pair) for name, pair in parts.items()}
    meshes.update({f'tekerlek_{kind}': wheel(kind) for kind in ('lok', 'on', 'vagon')})
    meshes['tender_komur'] = coal()
    for length in (32, 66, 56):
        meshes[f'lok_boru_{length}'] = pipe(length)
    meshes['gozlem_govde'] = remesh('gozlem_govde')
    meshes['enerji_govde'] = remesh('enerji_govde')
    meshes['radar_kabin'] = radar_cab()
    meshes['trenbus_yuva_numune'] = socket_sample()
    meshes['radar_on_yuva'] = radar_socket()
    meshes['ses_govde'], meshes['ses_kizak'] = sorted(remesh('ses_govde').split(), key=lambda p: -p.volume)
    for name, mesh in meshes.items():
        (OUT / f'{name}.stl').write_bytes(checked(mesh))
    save_plate('tabla_lok_ek', meshes, [('lok_merdiven', x, 0) for x in (-30, 30)] + [('lok_kumanda', 0, 0)])
    save_plate('tabla_boru', meshes, [(f'lok_boru_{length}', 0, 10*i) for i, length in enumerate((32,32,66,66,56,56))])
    save_plate('tabla_gozlem_enerji', meshes, [('gozlem_pano', 0, y) for y in (-85, -33)] +
               [('enerji_pano', 0, y) for y in (23, 83)])
    save_plate('tabla_ses_sarj_radar', meshes,
               [('ses_cerceve', x, -80) for x in (-84, -28, 28, 84)] +
               [('ses_kapi', x, -20) for x in (-75, -25, 25, 75)] +
               [('sarj_pano', 0, 32)] + [('radar_pano', x, 70) for x in (-35, 35)])


if __name__ == '__main__':
    main()
