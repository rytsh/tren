"""Tren 45 saha prototipleri. Koordinatlar mm; tabla Z=0, ray üstü 13."""
import json
from math import cos, sin, radians
import numpy as np
import trimesh
from manifold3d import CrossSection as C, Manifold as M, OpType
import kopru
import makas
import sarj
from build import ROOT, V
from klasik import checked, rect
from klasik_ek import as_mesh

OUT = ROOT / 'out' / 'saha'
R = V['curve_radius']
SHIFT = 78
GAUGE = V['track_gauge']
HALF = (GAUGE + V['rail_head_w']) / 2
HEIGHT = V['tie_t'] + V['rail_h']
assert (GAUGE, R, HEIGHT, HALF) == (45, 750, 13, 25)


def box(x,y,z,w,d,h):
    return M.cube([w,d,h]).translate([x-w/2,y-d/2,z])


def hole(x,y,d,h=20):
    return M.cylinder(h,d/2,quality=40).translate([x,y,-1])


def combine(items):
    return M.batch_boolean(items,OpType.Add)


def save(name, shape):
    mesh=as_mesh(shape)
    x,y,_=mesh.bounds.mean(0)
    mesh.apply_translation([-x,-y,-mesh.bounds[0,2]])
    (OUT/f'{name}.stl').write_bytes(checked(mesh))
    return {'size':mesh.extents.round(2).tolist(),'volume':round(mesh.volume,1)}


def ket_tray(name,volume):
    # Replay the box/cylinder subset of this project's Ket batch, without eval.
    import ast,operator
    symbols={}
    def value(v):
        if isinstance(v,(int,float)): return v
        def solve(node):
            if isinstance(node,ast.Constant): return node.value
            if isinstance(node,ast.Name): return symbols[node.id]
            if isinstance(node,ast.UnaryOp) and isinstance(node.op,ast.USub): return -solve(node.operand)
            ops={ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,ast.Div:operator.truediv}
            return ops[type(node.op)](solve(node.left),solve(node.right))
        return solve(ast.parse(v,mode='eval').body)
    doc=json.loads((ROOT/'designs'/f'{name}.ket').read_text())
    bodies={}
    for step in doc['ops'][0]['args']['steps']:
        a=step['args'];cmd=step['cmd']
        if cmd=='set_parameters':
            for p in a['parameters']: symbols[p['name']]=value(p['expr'])
        elif cmd=='set_checks': continue
        else:
            origin=list(map(value,a.get('translate',[0,0,0])))
            if cmd=='box': out=box(*origin,*map(value,a['size']))
            elif cmd=='cylinder': out=M.cylinder(value(a['h']),value(a['r']),quality=48).translate(origin)
            elif cmd=='boolean':
                tool=combine([bodies[n] for n in a['tools']])
                out=bodies[a['target']]+tool if a['op']=='union' else bodies[a['target']]-tool
            else: raise ValueError(cmd)
            bodies[a['name']]=out
    assert abs(bodies['hub_tray'].volume()-volume)<1
    return bodies['hub_tray']


def arc_strip(y,width):
    # Common centre at (0,R+y). Extend beyond the cut planes, trim at both ends.
    pts=[]
    angles=np.linspace(0,radians(32),161)
    for radius,seq in [(R+width/2,angles),(R-width/2,angles[::-1])]:
        pts.extend((radius*sin(a),R+y-radius*cos(a)) for a in seq)
    return C(pts)


def rails(curved=False, offset=0):
    parts=[]
    for s in (-1,1):
        if curved:
            points=[]
            angles=np.linspace(0,radians(32),161)
            for r,seq in [(R-s*HALF+2.5,angles),(R-s*HALF-2.5,angles[::-1])]:
                points.extend((r*sin(a),R+offset-r*cos(a)) for a in seq)
            parts.append(C(points).extrude(8.3).translate([0,0,4.7]))
        else: parts.append(box(200,offset+s*HALF,4.7,402,5,8.3))
    return combine(parts)


def add_sleepers(size,curved=False):
    # Uçlarda 12 mm, arada 8 mm travers; altta raylara kadar ince bağ.
    n=max(2,round((size if not curved else radians(size)*R)/20))
    parts=[]
    for i in range(n+1):
        t=i/n;w=12 if i in (0,n) else 8
        shift=6 if i==0 else -6 if i==n else 0
        tie=box(shift,0,0,w,66,5)
        a=radians(size*t) if curved else 0
        at=(R*sin(a),R*(1-cos(a)),0) if curved else (size*t,0,0)
        parts.append(tie.rotate([0,0,np.degrees(a)]).translate(at))
    return combine(parts)


def joint(body,x,y,angle,sign=1):
    # Same dovetail as track B; face angle is the outward direction.
    def key(clear):
        slope=(V['dt_tip']-V['dt_neck'])/V['dt_len']
        a=(V['dt_neck']-slope)/2+clear
        b=(V['dt_tip']+clear*slope)/2+clear
        l=V['dt_len']+clear
        return C([(-1,-a),(l,-b),(l,b),(-1,a)]).extrude(5+2*bool(clear))
    tongue=key(0).translate([0,sign*12,0])
    pocket=key(.2).mirror([1,0,0]).translate([0,-sign*12,-1])
    move=lambda m:m.rotate([0,0,angle]).translate([x,y,0])
    return body+move(tongue)-move(pocket)


def turnout(right=False):
    mirror=lambda m:m.mirror([0,1,0]) if right else m
    if not right:return makas.parts(joint)
    # Ayna, ek dillerinin yönünü değiştirir; sağ takımın ekleri baştan kurulur.
    def mirrored(body,x,y,angle,sign=1):return joint(body,x,y,angle,-sign)
    return {name:mirror(shape) for name,shape in makas.parts(mirrored).items()}


def truss():
    # Bridge side, printed flat. Keep the existing rail on a continuous solid base.
    panel=rect(200,54,r=2)
    for i in range(4):
        x=-96+i*48
        panel-=C([(x,-21),(x+18,-21),(x,13)])
        panel-=C([(x+26,-21),(x+44,-21),(x+44,13)])
        panel-=C([(x+5,21),(x+22,-13),(x+39,21)])
    return panel.extrude(5)


def servo_mount():
    # SG90-sized upright cradle, servo shaft normal to face. Mount on a wood base.
    face=rect(46,27,r=2)-rect(23.8,13.2)
    for x in (-14,14):face-=C.circle(1.2,32).translate([x,0])
    plate=face.extrude(3)
    for x in (-20,20):
        plate+=box(x,0,2.7,6,27,25.3)
        plate+=box(x*1.25,0,25,11,27,3)
        for y in (-8,8):plate-=hole(26.5*np.sign(x),y,3.4,32)
    return plate


def accessories():
    # Upright signal tube accepts a 6 mm OD hollow mast. LED panel faces upward in print.
    base=box(0,0,0,38,28,4)+M.cylinder(16,6,quality=48)-hole(0,0,6.6)
    for x in (-13,13):base-=hole(x,0,3.4)
    head=rect(19,40,r=4).extrude(4)
    for y in (-9,9):
        head+=M.cylinder(7,5,quality=48).translate([0,y,0])
        head-=hole(0,y,5.3)
    arm=rect(136,10,r=2).extrude(3)-hole(-57,0,6)
    for x in (-65,-49): arm-=hole(x,0,2.2)
    for x in range(-39,64,16):arm+=box(x,0,2.8,7,10,.8)
    # Removable crossing: keep wheel-flange channels unobstructed.
    middle=box(0,0,0,84,34,7.5)
    ramp=C([(0,0),(81,0),(81,12.5),(62,12.5)]).extrude(84).rotate([90,0,0])
    ramp-=box(79,-42,-1,30,90,7)
    # Two portal walls in X2D orientation, roof halves rest on the sloping gables.
    portal=C([(-91,0),(91,0),(91,178),(0,208),(-91,178)]).extrude(6)
    portal-=box(0,86,-1,142,176,8)
    side=rect(200,178).extrude(4)
    for x in (-60,0,60):
        for dx in (-11,11): side-=rect(19,48,x+dx,25,2).extrude(8)
    roof=box(0,0,0,225,105,3)
    for x in range(-104,105,16):roof+=box(x,0,2.8,2,105,2)
    # Ortak kart ayağı: 64 x 42 PCB, delikler ±28 / ±17. Altta lehim uçlarına 6 mm boşluk.
    carrier=box(0,0,0,70,48,2.4)-box(0,0,-1,40,22,6)
    for x in (-28,28):
        for y in (-17,17):carrier=carrier+M.cylinder(8.4,3.4,quality=48).translate([x,y,0])-hole(x,y,2.5)
        for y in (-7,7):carrier-=box(x,y,-1,3.4,6,6)
    return {'saha_merkezi':ket_tray('saha_merkezi',24516.946),
            'trenbus_kart_ayak':carrier,'lok_ana_kart':ket_tray('lok_ana_kart',9010.56),'sinyal_ayak':base,'sinyal_kafa':head,
            'bariyer_kol':arm,'servo_sehpa':servo_mount(),'gecit_orta':middle,'gecit_rampa':ramp,
            'kopru_kafes':truss(),**kopru.parts(),**sarj.station(),'depo_portal':portal,'depo_yan':side,'depo_cati':roof}


def previews(models):
    # Keep assembly coordinates independent of STL centring. Same orientation as the train GLBs.
    cream='ead9ae';dark='695f4a';red='b3262a';yellow='e9b824'
    def scene(name,parts):
        result=trimesh.Scene()
        for i,(shape,color) in enumerate(parts):
            mesh=as_mesh(shape)
            mesh.visual=trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
                baseColorFactor=list(bytes.fromhex(color))+[255],metallicFactor=.04,roughnessFactor=.88))
            result.add_geometry(mesh,geom_name=f'{name}_{i}')
        result.apply_transform(trimesh.transformations.rotation_matrix(-np.pi/2,[1,0,0]))
        result.apply_scale(.001)
        result.export(OUT/f'{name}.glb',include_normals=False)
    m=models
    scene('signal',[(m['sinyal_ayak'],dark),(M.cylinder(113,3,quality=24),cream),
                    (m['sinyal_kafa'].rotate([90,0,-90]).translate([-3,0,100]),dark)]+[
                    (M.cylinder(8,2.5,quality=20).rotate([0,-90,0]).translate([-3,0,z]),c)
                    for z,c in [(109,red),(91,'338355')]])
    scene('bridge',[(m['kopru_taban'].translate([0,0,-5]),dark)]+[
        (m['kopru_kafes'].rotate([90,0,0]).translate([0,s*65+2.5,27]),yellow) for s in (-1,1)])
    scene('bridge_long',[(m['kopru_taban'].translate([0,0,-5]),dark)]+[
        (m['kopru_kafes_uzun'].rotate([90,0,0]).translate([0,s*65+2.5,48]),yellow) for s in (-1,1)])
    for h in kopru.HEIGHTS:
        frame,*rest=kopru.pier(h)
        scene(f'kopru_ayak_{h}',[(frame.translate([0,0,-5]),'8a6a45')]+[(r.translate([0,0,-5]),dark) for r in rest])
    scene('sarj_ray',[(sarj.bed(),dark)]+[(s,'d9a93a') for s in sarj.springs()]+[(sarj.case().translate([0,-80,0]),cream),(sarj.lid().rotate([180,0,0]).translate([0,-80,24]),red)])
    scene('shed',[(m['depo_portal'].rotate([90,0,90]).translate([x,0,0]),cream) for x in (-106,100)]+
        [(m['depo_yan'].rotate([90,0,0]).translate([0,s*89+2,89]),cream) for s in (-1,1)]+
        [(m['depo_cati'].rotate([-s*18.25,0,0]).translate([0,s*50,191.6]),dark) for s in (-1,1)])
    scene('crossing',[(m['gecit_orta'].translate([0,0,5]),dark)]+[
        (m['gecit_rampa'].rotate([0,0,s*90]).translate([-s*42,-s*110,0]),dark) for s in (-1,1)]+[
        (box(-55,-81,0,20,20,42),cream),(m['bariyer_kol'].rotate([90,0,0]).translate([2,-81,42]),red)])
    colours={'Govde':dark,'Ray':'8d8c86','Dil0':'c9ccd0','Dil1':'c9ccd0','Cubuk':yellow,'Krank':cream,'Servo':'2f6fb5','Kutu':cream}
    for side in ('sol','sag'):
        whole=makas.body();steel=makas.box(-5,420,-31,200,5.01,20)
        shapes={'Govde':whole-steel,'Ray':whole^steel,**makas.state(0),'Servo':makas.servo(),'Kutu':makas.hood()}
        result=trimesh.Scene()
        for name,shape in shapes.items():
            mesh=as_mesh(shape.mirror([0,1,0]) if side=='sag' else shape)
            mesh.visual=trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
                baseColorFactor=list(bytes.fromhex(colours[name]))+[255],metallicFactor=.04,roughnessFactor=.8))
            result.add_geometry(mesh,geom_name=name,node_name=name)
        result.apply_transform(trimesh.transformations.rotation_matrix(-np.pi/2,[1,0,0]))
        result.apply_scale(.001)
        result.export(OUT/f'makas_{side}.glb',include_normals=False)
    (OUT/'makas.json').write_text(json.dumps({'pivots':makas.pivots(),'swing':makas.SWING,'stroke':makas.STROKE,'servo':makas.SERVO})+'\n')


if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    kopru.check()
    models=accessories()
    for right in (False,True):
        for part,shape in turnout(right).items():
            models[f'makas_{"sag" if right else "sol"}_{part}']=shape
    sizes={name:save(name,shape) for name,shape in models.items()}
    previews(models)
    (OUT/'olculer.json').write_text(json.dumps(sizes,indent=2)+'\n')
