import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { param } from './params';
import { Kit, n20 } from './electronics';

/** Çatı ve kapaklar: iç görünümde tümüyle kaldırılır. */
export const isLid = (name: string) => /^(Roof250|SjRoof|CabRoof|TLid|Coal|GzDome|SteamPipe|Chimney|SteamDome|SandDome|SafetyValve|MotorCap|BuharHalka|OyDamperCati)/.test(name);
/** İç görünümde de tam görünen mekanik parçalar. */
const isDrive = (name: string) => /^(Motor(?!Cap)|SjServo)/.test(name);

const colourOf = (name: string, source?: number) =>
  /^(Pilot)?Wheel/.test(name) ? 0xc52c32 :
  /^(KRing|KHook|SjSerit|RdTable|SafetyValve|MotorPinion|MotorGear|MotorIdler)/.test(name) ? 0xe9b824 :
  /^Oy(Servo|Kasa)Disli/.test(name) ? 0xb3262a : /^OyKase|^OyKasa|^OyIzgara|^OyInce/.test(name) ? 0xe9b824 : /^Buhar/.test(name) ? 0x9fc1d6 : /^RdDish/.test(name) ? 0xf6ebcc :
  /^Coal/.test(name) ? 0x544d3d : /^GzDome/.test(name) ? 0x3c5465 :
  /^MotorCap/.test(name) ? 0xb3262a : /^(Axle|SideRod|MainRod|CrankPin|Crosshead)/.test(name) ? 0xc4c3bb :
  /^(Frame|Bogie|PilotFrame|TFrame|KBuffer|RingPin)/.test(name) ? 0xb9a981 :
  source === 0xedb754 && /^[a-z]/.test(name) ? 0xa68845 :
  /Roof|TLid|SteamPipe/.test(name) ? 0xe2d2a7 : 0xf6ebcc;

export interface ClassicModel { group: T.Group; dispose: () => void }

/** Klasik seri GLB'si: mm, Y yukarı, araç merkezi X = 0. Sitedeki bütün 3D görünümler bunu kullanır. */
export async function loadClassic(file: string): Promise<ClassicModel> {
  const { scene } = await new GLTFLoader().loadAsync(`models/klasik/${file}.glb`);
  scene.updateMatrixWorld(true);
  const group = new T.Group(), kit = new Kit(), palette = new Map<number, T.MeshStandardMaterial>();
  const ink = new T.LineBasicMaterial({ color: 0x382f1a, transparent: true, opacity: .6 });
  const paint = (color: number) => {
    if (!palette.has(color)) palette.set(color, new T.MeshStandardMaterial({ color, roughness: color === 0xc4c3bb ? .4 : .82, metalness: color === 0xc4c3bb ? .5 : 0, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    return palette.get(color)!;
  };
  const shapes: T.BufferGeometry[] = [];
  const sources: T.Mesh[] = [];
  scene.traverse((o) => { if (o instanceof T.Mesh) sources.push(o); });
  for (const source of sources) {
    const name = source.name.replace(/_part\d+$/, '').replace(/_\(/, ' (');
    const old = source.material as T.MeshStandardMaterial;
    const shape = source.geometry.clone().applyMatrix4(source.matrixWorld).scale(1000, 1000, 1000);
    shape.computeBoundingBox();
    if (name === 'MotorN20') {
      const box = shape.boundingBox!, motor = n20(kit), holder = new T.Group();
      // Mil −Y (sahnede +Z) yönünde; ön yüz milin 9 mm gerisinde.
      holder.name = name; holder.userData.drive = true;
      holder.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.max.z - 9);
      motor.rotation.x = -Math.PI / 2; holder.add(motor); group.add(holder);
      shape.dispose(); source.geometry.dispose(); old.dispose();
      continue;
    }
    const mesh = new T.Mesh(shape, paint(colourOf(name, old.color?.getHex())));
    if (/^OyInce/.test(name)) mesh.visible = false;    // isteğe bağlı ince şişe halkası
    mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData[isDrive(name) ? 'drive' : 'body'] = true;
    if (/^(Pilot)?Wheel|^Motor(Gear|Pinion|Idler)/.test(name)) {
      const c = shape.boundingBox!.getCenter(new T.Vector3());
      shape.translate(-c.x, -c.y, -c.z); mesh.position.copy(c);
      mesh.userData.turn = name === 'MotorPinion' ? -1 : name === 'MotorIdlerA' ? 20 / 12 : name === 'MotorIdlerB' ? -20 / 12 : /^Pilot/.test(name) ? param('wheel_d') / param('lt_wheel_d') : 1;
    }
    const edges = new T.EdgesGeometry(shape, 38);
    mesh.add(new T.LineSegments(edges, ink));
    shapes.push(shape, edges);
    source.geometry.dispose(); old.dispose();
    group.add(mesh);
  }
  const base = param('axle_h') + param('rail_h') + param('tie_t');
  const pane = (x: number, z: number, width: number, height: number, y: number) => {
    for (const sign of [-1, 1]) {
      const shape = new T.BoxGeometry(width, height, .5), glass = new T.Mesh(shape, paint(0x3c5465));
      glass.name = 'Glass'; glass.userData.body = true; glass.position.set(x, z + base, sign * y);
      shapes.push(shape); group.add(glass);
    }
  };
  if (file === 'lokomotif') pane(-108, 88, 33, 33, 40);
  if (file === 'yolcu250') {
    for (let i = 0; i < 8; i++) pane((i - 3.5) * param('y5_win_pitch'), 71, 19, 27, 38);
    for (const s of [-1, 1]) pane(s * param('y5_door_x'), 73, 11, 19, 37);
  }
  if (file === 'gozlem250') for (let i = -2; i <= 2; i++) pane(param('gz_win_xc') + i * param('gz_win_pitch'), 65, 29, 27, 38);
  if (file === 'radar250') for (const x of [-92, -70, -49.2]) pane(x, 67, x === -49.2 ? 13.6 : 17, 23, 37);
  return { group, dispose: () => { shapes.forEach((s) => s.dispose()); palette.forEach((m) => m.dispose()); ink.dispose(); group.traverse((o) => { if (o instanceof T.Mesh && !o.userData.body) o.geometry.dispose(); }); kit.dispose(); } };
}
