import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { param, RAIL_CENTRE, STRAIGHT } from "./params";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { isLid, loadClassic } from "./classicModel";
import { harness } from "./wiring3d";
import { Steam, radarHead } from "./motion3d";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import points from "./generated/makas.json";
import { bridgeRuns, enter, graphOf, type Graph, type Port, type Step } from "./layout";
import { LONG_BRIDGE, isCurve, isTurnout, legsOf, lengthOf, pointAlong, type Piece, type Pose } from "./track";
import { linkGap, vehicleOf, type VehicleGeometry } from "./vehicles";

const TIE_W = param("tie_w");
const TIE_T = param("tie_t");
const TIE_LEN = param("tie_len");
const TIE_PITCH = param("tie_pitch");
const RAIL_H = param("rail_h");
const HEAD_W = param("rail_head_w");
const HEAD_H = param("rail_head_h");
const WEB_W = param("rail_web_w");
const FOOT_W = param("rail_foot_w");

const COLOURS = {
  ground: 0xd9d3bd,
  gravel: 0xb9ad96,
  tie: 0x7d6446,
  rail: 0x8d8c86,
  station: 0xe9b824,
  ghost: 0xc98a0b,
  select: 0xe9b824,
  loco: 0x3a3320,
};

function railShape(): THREE.Shape {
  const top = TIE_T + RAIL_H;
  const hb = top - HEAD_H;
  const wt = hb - (HEAD_W - WEB_W) / 2;
  const ft = TIE_T + 1.5;
  const pts: [number, number][] = [
    [-FOOT_W / 2, TIE_T],
    [FOOT_W / 2, TIE_T],
    [FOOT_W / 2, ft],
    [WEB_W / 2, ft],
    [WEB_W / 2, wt],
    [HEAD_W / 2, hb],
    [HEAD_W / 2, top],
    [-HEAD_W / 2, top],
    [-HEAD_W / 2, hb],
    [-WEB_W / 2, wt],
    [-WEB_W / 2, ft],
    [-FOOT_W / 2, ft],
  ];
  return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
}

const RAIL_SHAPE = railShape();
const BED_SHAPE = new THREE.Shape([[-54, -.3], [54, -.3], [43, 3.4], [-43, 3.4]].map(([x, y]) => new THREE.Vector2(x, y)));
const MARK_SHAPE = new THREE.Shape([[-30, 13.2], [30, 13.2], [30, 14.2], [-30, 14.2]].map(([x, y]) => new THREE.Vector2(x, y)));
const PEBBLE = new THREE.IcosahedronGeometry(2.1, 0);
/** Tekrarlanabilir sayı: aynı parça her çizimde aynı taşları alır. */
const scatter = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const SHARED = new Set<THREE.BufferGeometry>([PEBBLE]);

function railMesh(piece: Piece, side: number, material: THREE.Material) {
  const steps = piece.kind === "curveLeft" || piece.kind === "curveRight" ? 24 : 1;
  return new THREE.Mesh(sweep(RAIL_SHAPE, piece, side * RAIL_CENTRE, steps), material);
}

function sweep(shape: THREE.Shape, piece: Piece, offset: number, steps: number) {
  const outline = shape.getPoints();
  const positions: number[] = [];
  const index: number[] = [];
  const n = outline.length;
  for (let i = 0; i <= steps; i++) {
    const p = pointAlong(piece, 0.0012 + (i / steps) * 0.9976);
    const nx = -Math.sin(p.heading);
    const ny = Math.cos(p.heading);
    for (const v of outline) {
      const lateral = offset + v.x;
      positions.push(p.x + nx * lateral, v.y, -(p.y + ny * lateral));
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      const c = (i + 1) * n + j;
      const d = (i + 1) * n + ((j + 1) % n);
      index.push(a, c, b, b, c, d);
    }
  }
  const capTris = THREE.ShapeUtils.triangulateShape(outline, []);
  for (const end of [0, steps]) {
    for (const [a, b, c] of capTris) {
      const base = end * n;
      if (end === 0) index.push(base + a, base + b, base + c);
      else index.push(base + a, base + c, base + b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const TIE_GEOMETRY = new THREE.BoxGeometry(TIE_W, TIE_T, TIE_LEN);
const END_TIE_GEOMETRY = new THREE.BoxGeometry(param("end_tie_w"), TIE_T, TIE_LEN);
SHARED.add(TIE_GEOMETRY).add(END_TIE_GEOMETRY);

/** Geometry is already in vehicle coordinates. Reparent without changing its straight pose. */
function groupLocoBogies(body: THREE.Object3D, geo: VehicleGeometry) {
  if (!geo.articulated) return null;
  const drive = new THREE.Group(), pilot = new THREE.Group();
  drive.position.x = geo.articulated.drivePin;
  pilot.position.x = geo.articulated.pilotPin;
  const fixed = /^(Footplate|Boiler|Cab|Chimney|SteamDome|SandDome|SafetyValve|Tank|SteamPipe|Glass|Buhar|lok_)/;
  for (const mesh of [...body.children]) {
    if (fixed.test(mesh.name)) continue;
    const group = mesh.name.startsWith("Pilot") ? pilot : drive;
    mesh.position.x -= group.position.x;
    group.add(mesh);
  }
  body.add(drive, pilot);
  return { drive, pilot };
}

type Rig = (angle: number) => void;
/** Krank, yan kol, biyel ve kroshed: kollar tekerlekle birlikte gerçek boylarıyla çalışır. */
function rigRods(drive: THREE.Object3D): Rig {
  const moves: Rig[] = [];
  const centre = (o: THREE.Object3D) => { const g = (o as THREE.Mesh).geometry; g.computeBoundingBox(); return g.boundingBox!.getCenter(new THREE.Vector3()).add(o.position); };
  const rod = param("mrod_len");
  for (const side of ["L", "R"]) {
    const get = (name: string) => drive.getObjectByName(name + side) ?? null;
    const front = drive.getObjectByName(`CrankPin${side}1`), rear = drive.getObjectByName(`CrankPin${side}0`);
    const wheel = drive.getObjectByName(side === "L" ? "WheelF" : "WheelF (2)");
    const bar = get("SideRod"), main = get("MainRod"), head = get("Crosshead");
    if (!front || !rear || !wheel || !bar || !main || !head) continue;
    const pin = centre(front), hub = wheel.position.clone(), level = centre(head).y;
    const r = Math.hypot(pin.x - hub.x, pin.y - hub.y), start = Math.atan2(pin.y - hub.y, pin.x - hub.x);
    const reach = (y: number) => Math.sqrt(Math.max(0, rod * rod - (level - y) ** 2));
    const tilt = Math.atan2(level - pin.y, reach(pin.y)), headX = pin.x + reach(pin.y);
    const pivot = new THREE.Group();
    pivot.position.set(pin.x, pin.y, 0);
    main.parent!.add(pivot);
    main.position.x -= pin.x; main.position.y -= pin.y;
    pivot.add(main);
    const rest = [front, rear, bar].map((o) => ({ o, x: o.position.x, y: o.position.y })), home = head.position.x;
    moves.push((angle) => {
      const x = hub.x + r * Math.cos(start + angle), y = hub.y + r * Math.sin(start + angle);
      for (const p of rest) p.o.position.set(p.x + x - pin.x, p.y + y - pin.y, p.o.position.z);
      pivot.position.set(x, y, 0);
      pivot.rotation.z = Math.atan2(level - y, reach(y)) - tilt;
      head.position.x = home + x + reach(y) - headX;
    });
  }
  return (angle) => moves.forEach((move) => move(angle));
}

/** Two independent single-axle trucks, each centred directly on its axle. */
function groupCarAxles(body: THREE.Object3D, geo: VehicleGeometry) {
  if (!geo.singleAxleTrucks) return null;
  return geo.singleAxleTrucks.centres.map((x, i) => {
    const group = new THREE.Group();
    group.position.x = x;
    const names = i === 0 ? ["Bogie", "Wheel", "Wheel (2)", "Axle0", "AxlePivotScrew0"] : ["Bogie (2)", "Wheel (3)", "Wheel (4)", "Axle1", "AxlePivotScrew1"];
    for (const name of names) {
      const mesh = body.getObjectByName(name);
      if (!mesh) continue;
      mesh.position.x -= x;
      group.add(mesh);
    }
    body.add(group);
    return group;
  });
}

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  onPick?: (id: number | null) => void;
  /** Uç tutamağı sürüklenirken imlecin zemindeki yeri (mm, hat koordinatı). */
  onLay?: (phase: "start" | "move" | "end", at: { x: number; y: number }, port: Port) => void;
  onPort?: (port: Port) => void;
  /** Boş zemine tıklama (mm). */
  onGround?: (at: { x: number; y: number }) => void;
  /** Tren makasa çıkış tarafından girince makas ona göre döner. */
  onTrail?: (piece: number, diverge: boolean) => void;
}

export class TrackScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  private trackGroup = new THREE.Group();
  private ghost = new THREE.Group();
  private train = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private graph: Graph = graphOf([]);
  private diverge = new Set<number>();
  private selected: number | null = null;
  private pieceMeshes = new Map<number, { key: string; group: THREE.Group }>();
  private frame = 0;
  private last = 0;
  private visible = true;
  private observer: IntersectionObserver;
  private resizer: ResizeObserver;
  speed = 0.35;
  private consistKey = "";
  running = true;
  private mats = {
    tie: new THREE.MeshStandardMaterial({ color: COLOURS.tie, roughness: 0.9 }),
    rail: new THREE.MeshStandardMaterial({ color: COLOURS.rail, roughness: 0.34, metalness: 0.7 }),
    station: new THREE.MeshStandardMaterial({ color: COLOURS.station, roughness: 0.8 }),
    platform: new THREE.MeshStandardMaterial({ color: 0xcfc6ae, roughness: 0.95 }),
    bed: new THREE.MeshStandardMaterial({ color: COLOURS.gravel, roughness: 1 }),
    pebble: new THREE.MeshStandardMaterial({ color: 0x9d927d, roughness: 1, flatShading: true }),
    clash: new THREE.MeshStandardMaterial({ color: 0xc52c32, roughness: 0.8 }),
    selectTie: new THREE.MeshStandardMaterial({ color: COLOURS.select, roughness: 0.8 }),
    bank: new THREE.MeshStandardMaterial({ color: 0xb9a981, roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x8fb9cc, roughness: .25 }),
    opening: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }),
    port: new THREE.MeshStandardMaterial({ color: 0xf6ebcc, roughness: 0.6 }),
    ghost: new THREE.MeshBasicMaterial({ color: COLOURS.ghost, transparent: true, opacity: 0.45 }),
    loco: new THREE.MeshStandardMaterial({ color: COLOURS.loco, roughness: 0.45, metalness: 0.15 }),
  };

  constructor(private options: SceneOptions) {
    const { canvas } = options;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(0xece5cf);
    this.camera = new THREE.PerspectiveCamera(40, 1, 5, 40000);
    this.camera.position.set(1800, 1700, 2400);
    // Uç tutamağı kamera kontrolünden önce yakalanmalı.
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onCancel);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 150;
    this.controls.maxDistance = 14000;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xa8996f, .95);
    const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(this.renderer);
    this.light = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.light.texture;
    this.scene.environmentIntensity = 0.35;
    room.dispose(); pmrem.dispose();
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff6e2, 1.45);
    sun.position.set(2500, 4000, 1500);
    sun.castShadow = true;
    sun.shadow.normalBias = 3;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera as THREE.OrthographicCamera;
    s.left = s.bottom = -4000;
    s.right = s.top = 4000;
    s.far = 12000;
    this.scene.add(sun);
    this.sun = sun;

    const ground = new THREE.Mesh(new THREE.CircleGeometry(20000, 64), new THREE.MeshStandardMaterial({ color: COLOURS.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    ground.renderOrder = -1;
    this.scene.add(ground);
    const grid = new THREE.GridHelper(20000, 100, 0xd3c59c, 0xddd1ad);
    (grid.material as THREE.Material).opacity = 0.35;
    (grid.material as THREE.Material).transparent = true;
    for (const m of [ground.material, grid.material as THREE.Material]) Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
    this.scene.add(grid);

    this.scene.add(this.trackGroup, this.valleys, this.ghost, this.marks, this.train, this.steam.group);

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.observer = new IntersectionObserver((e) => {
      this.visible = e[e.length - 1].isIntersecting;
      if (this.visible) this.loop();
    });
    this.observer.observe(canvas);
    this.resize();
    this.loop();
  }

  private sun!: THREE.DirectionalLight;
  private light!: THREE.WebGLRenderTarget;
  private downAt = { x: 0, y: 0 };
  private onDown = (e: PointerEvent) => {
    this.downAt = { x: e.clientX, y: e.clientY };
    if (!e.isPrimary || !this.options.onLay) return;
    const rect = this.options.canvas.getBoundingClientRect();
    let near = e.pointerType === "touch" ? 38 : 24, port: Port | null = null;
    for (const h of this.handles) {
      const p = h.at.clone().project(this.camera);
      const d = Math.hypot(rect.left + (p.x + 1) / 2 * rect.width - e.clientX, rect.top + (1 - p.y) / 2 * rect.height - e.clientY) - (h.active ? 6 : 0);
      if (p.z <= 1 && d < near) { near = d; port = h.port; }
    }
    if (!port) return;
    this.grip = port;
    e.stopImmediatePropagation();
    this.laying = e.pointerId;
    this.options.canvas.setPointerCapture(e.pointerId);
    const at = this.ground(e);
    if (at) this.options.onLay("start", (this.lastGround = at), port);
  };
  private handles: { at: THREE.Vector3; port: Port; active: boolean }[] = [];
  private grip!: Port;
  private laying: number | null = null;
  private ground(e: PointerEvent) {
    const rect = this.options.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return hit && hit.length() < 15000 ? { x: hit.x, y: -hit.z } : null;
  }
  private lastGround = { x: 0, y: 0 };
  private onMove = (e: PointerEvent) => {
    if (this.laying !== e.pointerId) return;
    e.stopImmediatePropagation();
    const at = this.ground(e);
    if (at && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 5) this.options.onLay?.("move", (this.lastGround = at), this.grip);
  };
  private onCancel = (e: PointerEvent) => {
    if (this.laying !== e.pointerId) return;
    this.laying = null;
    this.options.onLay?.("end", this.lastGround, this.grip);
  };
  private onUp = (e: PointerEvent) => {
    if (this.laying === e.pointerId) {
      e.stopImmediatePropagation();
      this.laying = null;
      this.options.onLay?.("end", this.lastGround, this.grip);
      if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) <= 5) this.options.onPort?.(this.grip);
      return;
    }
    if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 5) return;
    const rect = this.options.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.trackGroup.children, true)[0];
    let node: THREE.Object3D | null = hit?.object ?? null;
    while (node && node.userData.pieceId === undefined) node = node.parent;
    this.options.onPick?.(node ? (node.userData.pieceId as number) : null);
    if (!node) { const at = this.ground(e); if (at) this.options.onGround?.(at); }
  };

  private templates = new Map<string, THREE.Group>();
  private loading = new Set<string>();
  private loaded: { dispose: () => void }[] = [];
  private order: string[] = [];
  private fieldModels = new Map<string,Promise<THREE.Group>>();

  private field(group:THREE.Group,file:string,pose:Pose) {
    let task=this.fieldModels.get(file);
    if (!task) {
      task=import('three/examples/jsm/loaders/GLTFLoader.js').then(async ({GLTFLoader})=>{
        const {scene}=await new GLTFLoader().loadAsync(`models/saha/${file}.glb`);
        scene.scale.setScalar(1000);
        scene.traverse(o=>{o.userData.shared=true;if(o instanceof THREE.Mesh)o.castShadow=true;});
        return scene;
      });
      this.fieldModels.set(file,task);
    }
    task.then(template=>{
      if(this.disposed || !group.parent) return;
      const object=template.clone(true);
      object.position.set(pose.x,0,-pose.y);
      object.rotation.y=pose.heading;
      if(file==='signal') object.translateZ(-80);
      group.add(object);
      if(file.startsWith('makas')) this.rigPoints(object,file==='makas_sag',group.userData.pieceId as number);
    }).catch(()=>this.fieldModels.delete(file));
  }
  onTrainLoad?: (ok: boolean) => void;

  /**
   * Araçlar model sayfasındaki klasik seri modelleridir; elektronik ikinci çocukta durur.
   */
  private async ensure(file: string) {
    if (this.templates.has(file) || this.loading.has(file)) return;
    this.loading.add(file);
    try {
      const name = file.replace(/_montaj$/, "");
      const model = await loadClassic(name);
      if (this.disposed) { model.dispose(); return; }
      const wires = harness(name), template = new THREE.Group();
      wires.group.add(wires.ports);
      wires.ports.position.y = 0; wires.ports.rotation.x = 0;
      template.add(model.group, wires.group);
      this.templates.set(file, template);
      this.loaded.push(model, wires);
      this.consistKey = "";
      this.setConsist(this.order);
      this.onTrainLoad?.(true);
    } catch {
      this.onTrainLoad?.(false);
    } finally {
      this.loading.delete(file);
    }
  }

  /** Araç sırası, model id'leriyle: ["bd-040", "tender-160", "yolcu-250", ...]. */
  setConsist(order: string[]) {
    this.order = [...order];
    const key = order.join(",");
    if (key === this.consistKey) return;
    const vehicles: THREE.Object3D[] = [];
    const pending = new Set<string>();
    const parts: [THREE.Group, string][] = [];
    for (const id of order) {
      const geo = vehicleOf(id);
      const template = this.templates.get(geo.file);
      if (!template) pending.add(geo.file);
      else parts.push([template, id]);
    }
    pending.forEach((f) => this.ensure(f));
    this.consistKey = pending.size ? "" : key;
    this.train.clear();
    this.stale = true;
    for (const [template, id] of parts) {
      const geo = vehicleOf(id);
      const car = new THREE.Group();
      const whole = template.clone(true), [body, wires] = whole.children;
      car.add(body, wires);
      car.userData.electronics = wires;
      car.userData.lids = body.children.filter((o) => isLid(o.name));
      car.userData.bogies = groupLocoBogies(body, geo);
      car.userData.axleTrucks = groupCarAxles(body, geo);
      car.userData.geo = geo;
      if (id === "radar-250") car.userData.radar = radarHead(body);
      const turning: THREE.Object3D[] = [];
      car.traverse((o) => { if (o.userData.turn) turning.push(o); });
      car.userData.turning = turning;
      if (car.userData.bogies) car.userData.rods = rigRods(car.userData.bogies.drive);
      this.train.add(car);
      vehicles.push(car);
    }
    this.train.userData.vehicles = vehicles;
    // Uzaktan seçilmeyen ayrıntılar gölge ve kontur çizdirmez.
    const lines: THREE.Object3D[] = [];
    this.train.traverse((o) => {
      if (o instanceof THREE.LineSegments) lines.push(o);
      if (o instanceof THREE.Mesh) o.castShadow = /^(Boiler|Cab|Tank|Footplate|Foot|Chimney|T?Tank|TLid|TDeck|KDeck|SjDeck|SjBody|Roof|SjRoof|Y5Body|EnBody|SsBody|GzBody|GzDome|Rd|Oy|Coal)/.test(o.name);
    });
    this.train.userData.lines = lines;
    this.train.userData.loco = vehicles[0] ?? null;
    this.showInside(this.inside);
  }
  private inside = false;
  /** Çatıları kaldırıp içteki kartları gösterir. */
  showInside(on: boolean) {
    this.inside = on;
    for (const car of (this.train.userData.vehicles ?? []) as THREE.Object3D[]) {
      car.userData.electronics.visible = on;
      for (const lid of car.userData.lids as THREE.Object3D[]) lid.visible = !on;
    }
  }

  private points = new Map<number, { at: number; pose: (t: number) => void }>();
  /** Diller kendi pimleri çevresinde, çubuk ve servo krankı birlikte hareket eder. */
  private rigPoints(object: THREE.Object3D, right: boolean, id: number) {
    const sign = right ? -1 : 1, swing = THREE.MathUtils.degToRad(points.swing);
    const pivot = (name: string, [x, y]: number[]) => {
      const mesh = object.getObjectByName(name), group = new THREE.Group();
      if (!mesh?.parent) return group;
      const k = 1 / 1000;
      group.position.set(x * k, 0, -sign * y * k);
      mesh.parent.add(group);
      mesh.position.x -= x * k; mesh.position.z += sign * y * k;
      group.add(mesh);
      return group;
    };
    const blades = [pivot("Dil0", points.pivots[0]), pivot("Dil1", points.pivots[1])], crank = pivot("Krank", points.servo), bar = object.getObjectByName("Cubuk");
    const full = 2 * Math.asin(points.stroke / 18);
    const pose = (t: number) => {
      for (const blade of blades) blade.rotation.y = sign * swing * t;
      crank.rotation.y = -sign * full * t;
      if (bar) bar.position.z = (sign * points.stroke * t) / 1000;
    };
    const at = this.diverge.has(id) ? 1 : 0;
    pose(at);
    this.points.set(id, { at, pose });
  }
  setPoints(diverge: Set<number>) { this.diverge = diverge; this.trim(); }

  /** Yalnız değişen parçalar yeniden çizilir; büyük hatlar düzenlerken takılmaz. */
  setPieces(pieces: Piece[], selected: number | null, graph: Graph, clash: Set<number>) {
    const before = this.graph;
    this.graph = graph;
    this.selected = selected;
    const keep = new Set<number>();
    for (const piece of pieces) {
      keep.add(piece.id);
      const { x, y, heading } = piece.start;
      const piers = this.piersOf(piece, graph);
      const look = isTurnout(piece.kind) ? "" : piece.id === selected ? "s" : clash.has(piece.id) ? "c" : "";
      const key = [piece.kind, x.toFixed(2), y.toFixed(2), heading.toFixed(4), piece.size ?? "", piece.lift ?? "", piers.join("/"), look].join();
      const old = this.pieceMeshes.get(piece.id);
      if (old?.key !== key) {
        if (old) this.dropPiece(piece.id);
        const group = this.buildPiece(piece, look === "s" ? this.mats.selectTie : look === "c" ? this.mats.clash : this.mats.tie, piers);
        this.trackGroup.add(group);
        this.pieceMeshes.set(piece.id, { key, group });
        this.stale = true;
      }
    }
    for (const id of [...this.pieceMeshes.keys()]) if (!keep.has(id)) this.dropPiece(id);
    for (const m of [...this.marks.children]) { this.marks.remove(m); (m as THREE.Mesh).geometry.dispose(); }
    for (const piece of pieces) if (isTurnout(piece.kind) && (piece.id === selected || clash.has(piece.id))) for (const leg of legsOf(piece)) {
      const strip = new THREE.Mesh(sweep(MARK_SHAPE, leg, 0, isCurve(leg.kind) ? 20 : 1), piece.id === selected ? this.mats.station : this.mats.clash);
      this.marks.add(strip);
    }
    this.digValleys(graph);
    // Trenin altındaki raylar değişmediyse yolculuk sürer.
    const same = this.path.length && this.path.every((step) => {
      const a = before.byId.get(step.piece), b = graph.byId.get(step.piece);
      return a && b && a.kind === b.kind && a.size === b.size && Math.hypot(a.start.x - b.start.x, a.start.y - b.start.y) < 0.1;
    });
    if (same) this.trim(); else this.restart();
  }
  private marks = new THREE.Group();

  /** Ek yerinde iki köprü tek ayağı paylaşır; uçlarda ayak 34 mm içeridedir. */
  private piersOf(piece: Piece, graph: Graph): number[] {
    if (piece.kind !== "bridge" || !piece.lift || piece.lift === LONG_BRIDGE) return [];
    return [0, 1].flatMap((end) => {
      const link = graph.links.get(piece.id)![end], mate = link && graph.byId.get(link.piece)!;
      if (mate?.kind === "bridge" && mate.lift === piece.lift) return mate.id > piece.id ? [end] : [];
      return [end ? 1 - 34 / STRAIGHT : 34 / STRAIGHT];
    });
  }
  private valleys = new THREE.Group();
  private valleyKey = "";
  /** Köprünün altındaki dere yatağı. Zemin, açıklığın olduğu yerde şablonla çizilmez. */
  private digValleys(graph: Graph) {
    const runs = bridgeRuns(graph);
    const key = runs.map((r) => [r[0].start.x.toFixed(1), r[0].start.y.toFixed(1), r[0].start.heading.toFixed(3), r.length, r.at(-1)!.start.x.toFixed(1), r[0].lift].join()).join(";") + (runs.length ? [...graph.byId.values()].reduce((sum, p) => sum + p.start.x * 3 + p.start.y * 7, graph.byId.size).toFixed(0) : "");
    if (key === this.valleyKey) return;
    this.valleyKey = key;
    this.stale = true;
    for (const g of [...this.valleys.children]) { this.valleys.remove(g); g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
    for (const run of runs) {
      const long = run[0].lift === LONG_BRIDGE, depth = 5 + (long ? 140 : run[0].lift!), first = pointAlong(run[0], .5), last = pointAlong(run.at(-1)!, .5);
      const length = run.length * STRAIGHT - (long ? 50 : 0), half = long ? 120 : 92 + .17 * run[0].lift!;
      // Yatak iki yana genişler ki ayaklar görünsün; komşu rayın altına girmez.
      const cos = Math.cos(run[0].start.heading), sin = Math.sin(run[0].start.heading), ox = (first.x + last.x) / 2, oy = (first.y + last.y) / 2, mine = new Set(run.map((p) => p.id));
      const wide = [half + depth * 2.2, half + depth * 2.2];
      for (const p of graph.byId.values()) if (!mine.has(p.id)) for (const leg of legsOf(p)) for (let i = 0; i <= 6; i++) {
        const q = pointAlong(leg, i / 6), dx = q.x - ox, dy = q.y - oy, along = dx * cos + dy * sin, side = dy * cos - dx * sin;
        if (Math.abs(along) < length / 2 + 60 && Math.abs(side) > 60) { const s = side > 0 ? 1 : 0; wide[s] = Math.max(half, Math.min(wide[s], Math.abs(side) - 75)); }
      }
      const [near, far] = wide, mid = (near - far) / 2, broad = near + far;
      const g = new THREE.Group();
      g.position.set((first.x + last.x) / 2, 0, -(first.y + last.y) / 2); g.rotation.y = run[0].start.heading;
      const flat = (w: number, d: number, y: number, m: THREE.Material) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); mesh.position.set(0, y, mid); mesh.receiveShadow = true; g.add(mesh); return mesh; };
      flat(length, broad, -.4, this.mats.opening).renderOrder = -2;
      flat(length, broad, -depth, this.mats.bank);
      flat(Math.max(40, Math.min(length - 150, 260)), broad, -depth + 1, this.mats.water);
      const wall = (w: number, x: number, z: number, turn: number) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, depth), this.mats.bank); mesh.position.set(x, -depth / 2, z); mesh.rotation.y = turn; g.add(mesh); };
      wall(length, 0, -far, 0); wall(length, 0, near, Math.PI); wall(broad, -length / 2, mid, Math.PI / 2); wall(broad, length / 2, mid, -Math.PI / 2);
      this.valleys.add(g);
    }
  }

  private dropPiece(id: number) {
    const group = this.pieceMeshes.get(id)?.group;
    if (!group) return;
    this.trackGroup.remove(group);
    group.traverse((o) => {
      if (o.userData.shared) return;
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if ((o as THREE.Mesh).geometry && !SHARED.has((o as THREE.Mesh).geometry)) (o as THREE.Mesh).geometry.dispose();
    });
    this.pieceMeshes.delete(id);
    this.points.delete(id);
  }

  private buildPiece(piece: Piece, tieMat: THREE.Material, piers: number[] = []) {
    const g = new THREE.Group();
    g.userData.pieceId = piece.id;
    const lay = (shape: THREE.BufferGeometry, material: THREE.Material) => { const mesh = new THREE.Mesh(shape, material); mesh.receiveShadow = true; g.add(mesh); return mesh; };
    if (!piece.lift) for (const leg of legsOf(piece)) {
      lay(sweep(BED_SHAPE, leg, 0, isCurve(leg.kind) ? (isTurnout(piece.kind) ? 24 : 12) : 1), this.mats.bed);
      const count = isTurnout(piece.kind) ? 120 : 90;
      const stones = new THREE.InstancedMesh(PEBBLE, this.mats.pebble, count), spot = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        const seed = piece.id * 97 + i * 3, p = pointAlong(leg, scatter(seed)), off = (scatter(seed + 1) - .5) * 100, size = .5 + scatter(seed + 2) * .8;
        spot.makeRotationY(seed).scale(new THREE.Vector3(size, size, size));
        spot.setPosition(p.x - Math.sin(p.heading) * off, Math.abs(off) > 43 ? 1.4 : 3.2, -(p.y + Math.cos(p.heading) * off));
        stones.setMatrixAt(i, spot);
      }
      stones.userData.fine = true;
      g.add(stones);
    }
    if (isTurnout(piece.kind)) { this.field(g, piece.kind === "turnoutLeft" ? "makas_sol" : "makas_sag", piece.start); return g; }
    if (["signal", "shed", "crossing"].includes(piece.kind)) this.field(g, piece.kind, pointAlong(piece, .5));
    if (piece.kind === "bridge") {
      this.field(g, piece.lift === LONG_BRIDGE ? "bridge_long" : "bridge", pointAlong(piece, .5));
      for (const t of piers) this.field(g, `kopru_ayak_${piece.lift}`, pointAlong(piece, t));
    }
    const len = lengthOf(piece.kind, piece.size), n = Math.max(2, Math.round(len / TIE_PITCH));
    const ties: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= n; i++) {
      const end = i === 0 || i === n;
      const s = end ? (i === 0 ? 6 / len : 1 - 6 / len) : i / n;
      const p = pointAlong(piece, Math.min(1, Math.max(0, s)));
      ties.push((end ? END_TIE_GEOMETRY : TIE_GEOMETRY).clone().applyMatrix4(new THREE.Matrix4().makeRotationY(p.heading).setPosition(p.x, TIE_T / 2, -p.y)));
    }
    lay(mergeGeometries(ties), tieMat);
    ties.forEach((t) => t.dispose());
    const rails = [-1, 1].map((side) => railMesh(piece, side, this.mats.rail).geometry);
    lay(mergeGeometries(rails), this.mats.rail);
    rails.forEach((r) => r.dispose());
    if (piece.kind === "station") {
      const p = pointAlong(piece, 0.5), nx = -Math.sin(p.heading), ny = Math.cos(p.heading);
      // Şarj yayları rayların arasında, peron yanda.
      const platform = new THREE.Mesh(new THREE.BoxGeometry(STRAIGHT * 0.9, 40, 64), this.mats.platform);
      platform.position.set(p.x + nx * 112, 20, -(p.y + ny * 112));
      platform.rotation.y = p.heading;
      platform.castShadow = platform.receiveShadow = true;
      const line = new THREE.Mesh(new THREE.BoxGeometry(STRAIGHT * 0.9, 1, 5), this.mats.station);
      line.position.set(0, 20.3, 25);
      platform.add(line);
      g.add(platform);
      this.field(g, 'sarj_ray', p);
    }
    return g;
  }

  /** Bütün açık uçlar tutamaktır; seçili olan büyük görünür ve sıradaki rayı gösterir. */
  setPorts(open: Port[], active: Port | null, kind: Piece["kind"]) {
    this.handles = [];
    for (const c of [...this.ghost.children]) {
      this.ghost.remove(c);
      c.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    for (const port of open) {
      const on = active?.piece === port.piece && active.end === port.end, r = on ? 28 : 18, at = new THREE.Vector3(port.pose.x, 34, -port.pose.y);
      this.handles.push({ at, port, active: on });
      const grip = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), on ? this.mats.station : this.mats.port);
      grip.position.copy(at);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(r * .7, r * 1.5, 20).rotateZ(-Math.PI / 2).translate(r * 1.9, 0, 0), grip.material);
      arrow.rotation.y = port.pose.heading;
      grip.add(arrow);
      this.ghost.add(grip);
      if (on) for (const leg of legsOf({ id: -1, kind, start: port.pose })) for (const side of [-1, 1]) this.ghost.add(railMesh(leg, side, this.mats.ghost));
    }
  }

  /** Ucu ekranın dışına taşan hattı yeniden kadraja alır. */
  reveal(pose: Pose) {
    const p = new THREE.Vector3(pose.x, 0, -pose.y).project(this.camera);
    if (Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.85 || p.z > 1) this.frameAll();
  }

  private top = false;
  setTop(on: boolean) { this.top = on; this.frameAll(); }

  frameAll() {
    const box = new THREE.Box3().setFromObject(this.trackGroup);
    if (box.isEmpty()) box.set(new THREE.Vector3(-400, 0, -400), new THREE.Vector3(800, 0, 400));
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const vertical = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    const distance = (Math.max(sphere.radius,300)+90) / Math.sin(Math.min(vertical,horizontal)/2);
    const direction = (this.top ? new THREE.Vector3(0,1,.001) : new THREE.Vector3(.55,.75,.9)).normalize();
    this.controls.target.copy(centre);
    this.camera.position.copy(centre).addScaledVector(direction,distance);
    this.controls.update();
  }

  focusTrain() {
    const loco = this.train.userData.loco as THREE.Object3D | null;
    if (!loco) return;
    const p = loco.getWorldPosition(new THREE.Vector3());
    this.controls.target.copy(p);
    if (this.inside) this.camera.position.set(p.x + 60, 560, p.z + 330);
    else this.camera.position.set(p.x + 420, 260, p.z + 520);
  }

  private resize() {
    const canvas = this.options.canvas;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Trenin altındaki ve çevresindeki yol. `offset`, ilk adımın başladığı mesafedir. */
  private path: (Step & { length: number })[] = [];
  private offset = 0;
  private head = 0;
  private way = 1;

  restart(piece?: number) {
    this.path = [];
    const first = piece !== undefined && this.graph.byId.has(piece) ? piece : this.graph.byId.keys().next().value;
    if (first === undefined) return;
    this.path = [this.measure(enter(this.graph, first, 0, this.diverge))];
    this.offset = 0; this.way = 1;
    this.head = 0;
  }
  private measure(step: Step) { return { ...step, length: lengthOf(step.leg.kind, step.leg.size) }; }
  private get finish() { return this.offset + this.path.reduce((sum, p) => sum + p.length, 0); }

  private pass(link: { piece: number; end: number }) {
    const p = this.graph.byId.get(link.piece);
    if (p && isTurnout(p.kind) && link.end !== 0 && this.diverge.has(link.piece) !== (link.end === 2)) this.options.onTrail?.(link.piece, link.end === 2);
    return this.measure(enter(this.graph, link.piece, link.end, this.diverge));
  }
  /** Yolu istenen aralığa kadar uzatır; uzayamayan taraf hattın sonudur. */
  private reach(from: number, to: number) {
    let end = this.finish;
    for (let i = 0; i < 60 && end < to; i++) {
      const tip = this.path.at(-1)!, link = this.graph.links.get(tip.piece)?.[tip.exit];
      if (!link) break;
      const step = this.pass(link);
      this.path.push(step); end += step.length;
    }
    for (let i = 0; i < 60 && this.offset > from; i++) {
      const tail = this.path[0], entry = tail.reverse ? tail.exit === 0 ? (isTurnout(this.graph.byId.get(tail.piece)!.kind) ? (isCurve(tail.leg.kind) ? 2 : 1) : 1) : 0 : 0;
      const link = this.graph.links.get(tail.piece)?.[entry];
      if (!link) break;
      const back = this.pass(link);
      // Geriye giden adımın çıkışı, ileri yönde giriştir.
      this.path.unshift({ ...back, reverse: !back.reverse, exit: link.end });
      this.offset -= back.length;
    }
    return { start: this.offset, end };
  }
  /** Henüz geçilmemiş adımları bırakır; makas değişince yol yeniden seçilir. */
  private trim() {
    const [low, high] = this.span;
    while (this.path.length > 1 && this.finish - this.path.at(-1)!.length > high) this.path.pop();
    while (this.path.length > 1 && this.offset + this.path[0].length < low) this.offset += this.path.shift()!.length;
  }
  private span = [0, 0];

  private placeTrain(dt: number) {
    const vehicles = (this.train.userData.vehicles ?? []) as THREE.Object3D[];
    this.train.visible = this.path.length > 0 && vehicles.length > 0;
    if (!this.train.visible) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const geos = vehicles.map((v) => v.userData.geo as VehicleGeometry);
    let back = 0;
    geos.forEach((geo, i) => { if (i) back += geos[i - 1].rear - linkGap(geos[i - 1], geo) - geo.front; });
    const nose = geos[0].front, tail = back + geos.at(-1)!.rear;
    let moved = this.running && !still ? this.way * this.speed * 1000 * dt : 0;
    const room = this.reach(this.head + tail - 30, this.head + nose + 30);
    if (room.end - room.start < nose - tail) { moved = 0; this.head = room.end - nose; }
    else if (this.head + moved + nose > room.end) { moved = room.end - nose - this.head; this.way = -1; }
    else if (this.head + moved + tail < room.start) { moved = room.start - tail - this.head; this.way = 1; }
    this.head += moved;
    this.span = [this.head + tail, this.head + nose];
    this.reach(this.span[0], this.span[1]);
    this.trim();
    if (Math.abs(this.head) > 1e6) { this.offset -= this.head; this.head = 0; }
    const at = (dist: number): Pose => {
      let r = dist - this.offset;
      const along = (step: Step, t: number): Pose => { const p = pointAlong(step.leg, step.reverse ? 1 - t : t); return step.reverse ? { ...p, heading: p.heading + Math.PI } : p; };
      const beyond = (p: Pose, extra: number) => ({ x: p.x + Math.cos(p.heading) * extra, y: p.y + Math.sin(p.heading) * extra, heading: p.heading });
      if (r < 0) return beyond(along(this.path[0], 0), r);
      for (const step of this.path) { if (r <= step.length) return along(step, r / step.length); r -= step.length; }
      return beyond(along(this.path.at(-1)!, 1), r);
    };
    const put = (obj: THREE.Object3D, s0: number, s1: number, localMid = 0) => {
      const a = at(s0);
      const b = at(s1);
      obj.position.set((a.x + b.x) / 2, 0, -(a.y + b.y) / 2);
      obj.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
      // Pimler gövde orijinine göre simetrik değilse gövdeyi pimlerin ortasına yanlış taşımama.
      obj.position.x -= localMid * Math.cos(obj.rotation.y);
      obj.position.z += localMid * Math.sin(obj.rotation.y);
    };
    // Önde giden aracın merkezi `head`'te; her araç iki pivotunun (dingil ya da boji) ray
    // eksenindeki noktalarına oturur, arkadaki araç bağlantı ölçüsü kadar geride başlar.
    let centre = this.head;
    let ahead: VehicleGeometry | null = null;
    const spin = moved / 21;
    for (const car of vehicles) {
      const geo = car.userData.geo as VehicleGeometry;
      if (ahead) centre += ahead.rear - linkGap(ahead, geo) - geo.front;
      put(car, centre + geo.pivots[0], centre + geo.pivots[1], (geo.pivots[0] + geo.pivots[1]) / 2);
      const bogies = car.userData.bogies as { drive: THREE.Group; pilot: THREE.Group } | null;
      if (geo.articulated && bogies) {
        // Hat önizlemesi: alt takımlar kendi ray teğetine yönelir, silindir/kollar aynı grupta kalır.
        // Bu çizimsel yerleşim fiziksel ray-boji doğrulaması değildir; CAD kontrolü verify_loco.py'dedir.
        const limit = THREE.MathUtils.degToRad(geo.articulated.limit);
        const relative = (heading: number) => THREE.MathUtils.clamp(Math.atan2(Math.sin(heading - car.rotation.y), Math.cos(heading - car.rotation.y)), -limit, limit);
        bogies.drive.rotation.y = relative(at(centre + geo.articulated.driveCentre).heading);
        bogies.pilot.rotation.y = relative(at(centre + geo.articulated.pilotAxle).heading);
      } else {
        const trucks = car.userData.axleTrucks as THREE.Group[] | null;
        if (geo.singleAxleTrucks && trucks) {
          const limit = THREE.MathUtils.degToRad(geo.singleAxleTrucks.limit);
          trucks.forEach((truck, i) => {
            const heading = at(centre + geo.singleAxleTrucks!.centres[i]).heading;
            const delta = Math.atan2(Math.sin(heading-car.rotation.y), Math.cos(heading-car.rotation.y));
            truck.rotation.y = THREE.MathUtils.clamp(delta, -limit, limit);
          });
        }
      }
      if (moved) {
        const turned = (car.userData.turned = ((car.userData.turned as number) ?? 0) - spin);
        for (const o of car.userData.turning as THREE.Object3D[]) o.rotation.z = turned * o.userData.turn;
        (car.userData.rods as Rig | undefined)?.(turned);
      }
      const sweepers = car.userData.radar as THREE.Group | undefined;
      if (sweepers && this.running && !still) sweepers.rotation.y = Math.sin(performance.now() / 900) * Math.PI / 2;
      ahead = geo;
    }
    this.steam.update(dt, this.running && !still && this.puffing && vehicles[0].userData.rods ? vehicles[0].localToWorld(new THREE.Vector3(param("chim_x"), 156, 0)) : null);
  }
  private steam = new Steam();
  puffing = true;

  private movePoints(dt: number) {
    for (const [id, p] of this.points) {
      const goal = this.diverge.has(id) ? 1 : 0;
      if (p.at === goal) continue;
      p.at = goal > p.at ? Math.min(goal, p.at + dt * 2.5) : Math.max(goal, p.at - dt * 2.5);
      p.pose(p.at);
    }
  }

  private near: boolean | null = null;
  private slow = 0;
  private lite = false;
  /** Yakında taş ve konturlar açılır; yavaş ekran kartında gölge ve çözünürlük düşer. */
  private detail(now: number) {
    const near = this.camera.position.distanceTo(this.controls.target) < 1900;
    if (near !== this.near || this.stale) {
      this.near = near; this.stale = false;
      for (const line of (this.train.userData.lines ?? []) as THREE.Object3D[]) line.visible = near;
      this.trackGroup.traverse((o) => { if (o.userData.fine) o.visible = near && !this.lite; });
    }
    if (this.lite || !this.last) return;
    const gap = now - this.shown;
    this.shown = now;
    this.slow = gap > 70 && gap < 3000 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow < 8) return;
    this.lite = this.stale = true;
    this.sun.castShadow = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1) * .75);
    this.resize();
  }
  private shown = 0;
  private stale = true;

  private loop = () => {
    if (this.frame || !this.visible) return;
    const tick = (now: number) => {
      const dt = this.last ? Math.min((now - this.last) / 1000, 1 / 20) : 1 / 60;
      this.last = now;
      this.controls.update();
      this.placeTrain(dt);
      this.movePoints(dt);
      this.detail(now);
      this.renderer.render(this.scene, this.camera);
      this.frame = this.visible ? requestAnimationFrame(tick) : 0;
      if (!this.frame) this.last = 0;
    };
    this.frame = requestAnimationFrame(tick);
  };

  private disposed = false;

  dispose() {
    this.disposed = true;
    this.loaded.forEach((a) => a.dispose());
    for (const promise of this.fieldModels.values()) promise.then(model=>model.traverse(o=>{
      if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of [o.material].flat())m.dispose();}
    })).catch(()=>{});
    this.train.clear();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.resizer.disconnect();
    this.options.canvas.removeEventListener("pointerdown", this.onDown);
    this.options.canvas.removeEventListener("pointermove", this.onMove);
    this.options.canvas.removeEventListener("pointerup", this.onUp);
    this.options.canvas.removeEventListener("pointercancel", this.onCancel);
    this.light.dispose();
    this.steam.dispose();
    this.controls.dispose();
    const geometries=new Set<THREE.BufferGeometry>(), materials=new Set<THREE.Material>();
    this.scene.traverse(o => { if(o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { geometries.add(o.geometry); for(const m of Array.isArray(o.material)?o.material:[o.material]) materials.add(m); } });
    SHARED.forEach(g => geometries.delete(g));
    geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose());
    this.renderer.dispose();
  }
}
