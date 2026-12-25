"""Gerçek montaj 3MF'leri ve klasik STL parçalarıyla renk önerisi."""
from tempfile import TemporaryDirectory
from pathlib import Path

import mitsuba as mi
import numpy as np
import trimesh
from PIL import Image

import buhar
import n20
import oyun
import sarj
from klasik import ROOT, OUT, BASE
from klasik_ek import as_mesh

mi.set_variant('llvm_ad_rgb')
T = mi.ScalarTransform4f
dark, green, red, gold = '262c32', '16483f', 'aa3029', 'edb754'
colours = {'Cab':green, 'TankR':green, 'TankL':green, 'TTank':green,
           'Y5Body':green, 'Roof250':'99958b', 'FootplateF':red, 'FootplateR':red,
           'SafetyValve':gold, 'SteamDome':gold, 'SandDome':gold, 'RdDish':gold,
           'RdTable':gold, 'SjArm':gold, 'SjRoof':'99958b', 'GzDome':'8baab1',
           'KRingT':gold, 'KRing':gold, 'KHook':'da7729'}


def render(vehicle, width, tmp):
    model = trimesh.Scene()
    scene = {'type':'scene', 'integrator':{'type':'path', 'max_depth':4},
             'sky':{'type':'constant', 'radiance':{'type':'rgb', 'value':.68}},
             'key':{'type':'directional', 'direction':[-.35,.55,-1],
                    'irradiance':{'type':'rgb','value':2.8}},
             'sensor':{'type':'orthographic', 'to_world':T.look_at(
                 origin=[380,-850,300], target=[0,0,85], up=[0,0,1]) @ T.scale(width/2),
                 'film':{'type':'hdrfilm','width':1600,'height':920}}}

    def add(mesh, colour, label='Detail'):
        key = f'part{len(scene)}'
        mesh.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
            baseColorFactor=list(bytes.fromhex(colour))+[255], metallicFactor=.15, roughnessFactor=.64))
        model.add_geometry(mesh, geom_name=f'{label}_{key}')
        path = Path(tmp)/f'{key}.ply'
        mesh.face_attributes.clear()
        mesh.export(path)
        rgb = [(v/255)**2.2 for v in bytes.fromhex(colour)]
        scene[key] = {'type':'ply', 'filename':str(path), 'face_normals':True,
                      'bsdf':{'type':'roughplastic','alpha':.28,
                              'diffuse_reflectance':{'type':'rgb','value':rgb}}}

    play = vehicle in oyun.KINDS
    swap = {'lokomotif': {'Boiler', 'Chimney', 'SandDome'}, 'radar250': {'RdBase', 'RdTable', 'RdDish'}, 'sarj250': {'SjBody', 'SjDeck', 'SjArm', 'SjServo'}}.get(vehicle, set())
    if play:
        swap = {'Y5Body', 'Roof250'}
    assembly = trimesh.load(ROOT / 'out/3mf' / f'{"yolcu250" if play else vehicle}_montaj.3mf')
    for name, mesh in assembly.geometry.items():
        if name in swap:
            continue
        if name.startswith('Track') or name == 'SjStation':
            continue
        if vehicle == 'lokomotif' and name in ('Frame','Motor','MotorShaft','Worm','WormThread','WormWheel'):
            continue
        colour = green if name.endswith('Body') else 'a2a19b' if 'Rod' in name else dark
        if name == 'RdBody':
            mesh = trimesh.load(OUT/'radar_kabin.stl').apply_translation([122,0,63.015])
        if name.startswith(('Wheel','PilotWheel')):
            pilot = name.startswith('Pilot')
            drive = vehicle == 'lokomotif' and not pilot
            kind = 'on' if pilot else 'lok' if drive else 'vagon'
            center = mesh.bounds.mean(0)
            side = np.sign(center[1])
            mesh = trimesh.load(OUT / f'tekerlek_{kind}.stl')
            if drive:
                # Sağ krank −150°, sol −60°; pim eksenini montajdan oku.
                pin = ('L' if side > 0 else 'R') + ('1' if name.startswith('WheelF') else '0')
                delta = assembly.geometry['CrankPin'+pin].bounds.mean(0)-center
                angle = np.arctan2(-side*delta[2], delta[0])
                mesh.apply_transform(trimesh.transformations.rotation_matrix(angle,[0,0,1]))
            mesh.apply_transform(trimesh.transformations.rotation_matrix(-side*np.pi/2,[1,0,0]))
            mesh.apply_translation(center-[0,side*3.75,0])
            colour = red
        add(mesh.apply_translation([-200 if vehicle.endswith('250') else -100,0,0]), colours.get(name,colour),name)

    def detail(name, x, y, z, colour=dark, front=0, single=False):
        for side in ([1] if front or single else [1,-1]):
            mesh = trimesh.load(OUT / f'{name}.stl')
            top = mesh.triangles_center[:,2] > BASE+.001
            u,v,w = mesh.vertices.T.copy()
            mesh.vertices = np.column_stack((front*w,front*u,v) if front else (side*u,-side*w,v))
            mesh.apply_translation([x,-side*y,z+34.015])
            for mask, material in [(top,gold),(~top,colour)]:
                add(mesh.submesh([mask],append=True,repair=False), material,name)

    extras = []
    if swap:
        made = buhar.placed() if vehicle == 'lokomotif' else sarj.wagon() if vehicle == 'sarj250' else oyun.placed(vehicle)
        for name, shape in made.items():
            if name.startswith('OyInce'):
                extras.append((name, shape))
                continue
            add(as_mesh(shape).apply_translation([0, 0, 34.015]), 'edb754' if name.startswith('SjSerit') else green if name == 'SjBody' else 'edb754' if name in ('SandDome', 'RdTable', 'OyKasa', 'OyIzgara', 'OyServoDisli', 'OyKasaDisli') else dark, name)
    if play:
        for side in (1, -1):
            holder = trimesh.load(OUT/'radar_on_yuva.stl')
            holder.apply_transform(trimesh.transformations.rotation_matrix(0 if side > 0 else np.pi, [0, 0, 1]))
            add(holder.apply_translation([side*116, 0, 63.015]), green, 'TrenBus')
    if vehicle == 'lokomotif':
        for name, shape in n20.placed().items():
            mesh = n20.world(as_mesh(shape))
            add(mesh.apply_translation([-100,0,0]), gold if name in ('MotorPinion','MotorGear','MotorGearRear','MotorIdlerA','MotorIdlerB') else 'a2a19b' if name=='MotorN20' else dark, name)
        detail('lok_depo',5.4,43,49,green)
        detail('lok_plaka',-107,43,51)
        detail('lok_kilit',140.5,0,66,front=1)
        detail('lok_kumanda',-74.4,0,97,front=-1)
        detail('lok_merdiven',-134,43,87)
        for side in (-1, 1):
            for length, center in [(32,-53.5),(66,0),(56,65.5)]:
                pipe = trimesh.load(OUT / f'lok_boru_{length}.stl')
                pipe.apply_translation([center,0,28])
                pipe.apply_transform(trimesh.transformations.rotation_matrix(side*np.pi/4,[1,0,0]))
                add(pipe.apply_translation([0,0,100.015]),'c37d40','SteamPipe')
    elif vehicle == 'yolcu250':
        detail('yolcu_pano',0,40,71,green)
        for x in (-99,99):
            detail('yolcu_kapi',x,39.4,59.5,'863e29')
    elif vehicle == 'tender':
        detail('tender_pano',0,43,60,green)
        pin = trimesh.creation.cylinder(radius=1, height=16, sections=32)
        pin.apply_transform(trimesh.transformations.rotation_matrix(np.pi/2,[1,0,0]))
        add(pin.apply_translation([-64,0,48.015]),'c1c6c8','RingPin')
        add(trimesh.load(OUT/'tender_komur.stl').apply_translation([24,0,136.515]),'212328','Coal')
    elif vehicle == 'enerji250':
        detail('enerji_pano',0,40,55,green)
    elif vehicle == 'gozlem250':
        detail('gozlem_pano',11,40,59,green)
    elif vehicle == 'radar250':
        detail('radar_pano',50,38,45,green)
        add(trimesh.load(OUT/'radar_on_yuva.stl').apply_translation([116,0,63.015]),green,'TrenBus')
    elif vehicle == 'sarj250':
        detail('sarj_pano',0,40,48,green,single=True)
    elif vehicle == 'ses250':
        for sign in (-1, 1):
            detail('ses_kapi',30*sign,39.5,60.5,'863e29')
            detail('ses_cerceve',80*sign,40,62)
    for name, shape in extras:    # stüdyo görselinde yok, sitede seçilince görünür
        mesh = as_mesh(shape).apply_translation([0, 0, 34.015])
        mesh.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(baseColorFactor=[237, 183, 84, 255]))
        model.add_geometry(mesh, geom_name=f'{name}_part{len(model.geometry)}')
    # glTF: metre ve Y yukarı. Zemin yalnızca stüdyo görselinde.
    model.apply_transform(trimesh.transformations.rotation_matrix(-np.pi/2,[1,0,0]))
    model.apply_scale(.001)
    model.export(OUT / f'{vehicle}.glb', include_normals=False)
    add(trimesh.creation.box([2000,2000,1]).apply_translation([0,0,10]), 'efe6cc')
    pixels = mi.render(mi.load_dict(scene),spp=32)
    return Image.fromarray(np.array(mi.Bitmap(pixels).convert(mi.Bitmap.PixelFormat.RGB,mi.Struct.Type.UInt8,True)))


if __name__ == '__main__':
    import sys
    with TemporaryDirectory() as tmp:
        for vehicle,width in [('lokomotif',350),('yolcu250',315),('tender',295),('enerji250',315),
                              ('ses250',315),('gozlem250',315),('sarj250',315),('radar250',315),*((k,315) for k in oyun.KINDS)]:
            if sys.argv[1:] and vehicle not in sys.argv[1:]:
                continue
            render(vehicle,width,tmp).save(ROOT / 'renders' / f'klasik_{vehicle}.webp', quality=93)
