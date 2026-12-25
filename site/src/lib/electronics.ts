import * as T from 'three';

/** Elektronik parçaların görsel modelleri. Yerel eksen CAD ile aynı: mm, Z yukarı. */
export type Point = [number, number, number];
export const WIRE = { bat: 0xe33327, canh: 0xffbb00, canl: 0x0878ee, gnd: 0x25212b, v5: 0xec7929, v33: 0x8b5cc7, sig: 0x27916a, motor: 0x9a6b45 };
const GOLD = 0xd9a93a, STEEL = 0xc3c7ca, BLACK = 0x1f2124, IVORY = 0xf5ecd2, COPPER = 0xb86a35;

export class Kit {
  readonly root = new T.Group();
  private mats = new Map<string, T.MeshStandardMaterial>();
  private textures: T.Texture[] = [];

  mat(color: number, metal = 0, rough = .6, glow = 0) {
    const key = [color, metal, rough, glow].join();
    if (!this.mats.has(key)) this.mats.set(key, new T.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: glow ? color : 0, emissiveIntensity: glow }));
    return this.mats.get(key)!;
  }
  metal(color = STEEL) { return this.mat(color, .75, .32); }
  mesh(parent: T.Object3D, shape: T.BufferGeometry, at: Point, material: T.Material) {
    const mesh = new T.Mesh(shape, material);
    mesh.position.set(...at); mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  box(parent: T.Object3D, at: Point, size: Point, material: T.Material) { return this.mesh(parent, new T.BoxGeometry(...size), at, material); }
  cyl(parent: T.Object3D, at: Point, r: number, h: number, material: T.Material, axis: 'x' | 'y' | 'z' = 'z', r2 = r) {
    const shape = new T.CylinderGeometry(r2, r, h, 28);
    if (axis === 'z') shape.rotateX(Math.PI / 2);
    if (axis === 'x') shape.rotateZ(-Math.PI / 2);
    return this.mesh(parent, shape, at, material);
  }
  /** Kart üstü baskı; üstten okunur. */
  text(parent: T.Object3D, at: Point, width: number, height: number, value: string, color = '#fff8e6', turn = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = Math.max(16, Math.round(256 * height / width));
    const pen = canvas.getContext('2d')!;
    pen.font = `600 ${canvas.height * .8}px "JetBrains Mono Variable", monospace`;
    pen.fillStyle = color; pen.textAlign = 'center'; pen.textBaseline = 'middle';
    pen.fillText(value, 128, canvas.height / 2, 250);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace; texture.anisotropy = 4;
    this.textures.push(texture);
    const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    mesh.position.set(...at); mesh.rotation.z = turn;
    parent.add(mesh);
    return mesh;
  }
  wire(points: Point[], color: number, r = .65) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'centripetal');
    this.mesh(this.root, new T.TubeGeometry(curve, points.length * 9, r, 8, false), [0, 0, 0], this.mat(color, 0, .45));
  }
  /** İki uç arasında yukarıdan dolaşan kablo; her iki uca dik iner. */
  link(a: Point, b: Point, color: number, lift = 9, r = .55) {
    const top = Math.max(a[2], b[2]) + lift;
    const m = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, top];
    this.wire([a, [a[0], a[1], a[2] + 3], m(.22), m(.78), [b[0], b[1], b[2] + 3], b], color, r);
  }
  dispose() {
    this.root.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); } });
    this.textures.forEach((t) => t.dispose());
  }

  private board([x, y, z]: Point, w: number, d: number, color: number, holes: [number, number][] = [], posts = 0) {
    const group = new T.Group();
    group.position.set(x, y, z);
    this.root.add(group);
    this.box(group, [0, 0, .8], [w, d, 1.6], this.mat(color, .05, .42));
    for (const [hx, hy] of holes) {
      this.cyl(group, [hx, hy, 1.65], 2.6, .12, this.metal(GOLD));
      this.cyl(group, [hx, hy, 1.9], 1.9, 1, this.metal());
      if (posts) this.cyl(group, [hx, hy, -posts / 2], 2.6, posts, this.mat(0xdccb9b));
    }
    return group;
  }
  private pins(group: T.Group, x: number, y: number, count: number, stepX: number, stepY = 0) {
    const alongX = stepX !== 0, len = (count - 1) * Math.abs(stepX || stepY) + 2.5;
    this.box(group, [x + stepX * (count - 1) / 2, y + stepY * (count - 1) / 2, 2.9], alongX ? [len, 2.5, 2.5] : [2.5, len, 2.5], this.mat(BLACK));
    const shape = new T.BoxGeometry(.64, .64, 8);
    const pins = new T.InstancedMesh(shape, this.metal(GOLD), count);
    for (let i = 0; i < count; i++) pins.setMatrixAt(i, new T.Matrix4().makeTranslation(x + stepX * i, y + stepY * i, 4.6));
    group.add(pins);
  }
  private chip(group: T.Group, x: number, y: number, w: number, d: number, name = '', legs = 0) {
    this.box(group, [x, y, 2.4], [w, d, 1.5], this.mat(BLACK, 0, .5));
    for (let i = 0; i < legs; i++) for (const s of [-1, 1]) this.box(group, [x + (i - (legs - 1) / 2) * 1.27, y + s * (d / 2 + .5), 1.8], [.45, 1.2, .3], this.metal());
    if (name) this.text(group, [x, y, 3.17], w * .92, Math.min(1.6, d * .5), name, '#c9c9c4');
  }
  private smd(group: T.Group, x: number, y: number, w = 2, d = 1.2, color = 0xb08e62, h = .9) {
    this.box(group, [x, y, 1.6 + h / 2], [w * .6, d, h], this.mat(color));
    for (const s of [-1, 1]) this.box(group, [x + s * w * .4, y, 1.6 + h / 2], [w * .22, d * 1.02, h * 1.02], this.metal());
  }
  private xh(group: T.Group, x: number, y: number, count: number, turn = false) {
    const len = count * 2.5 + 2.4;
    const size = (a: number, b: number, h: number): Point => turn ? [b, a, h] : [a, b, h];
    this.box(group, [x, y, 2.2], size(len, 5.8, 1.2), this.mat(IVORY));
    for (const s of [-1, 1]) this.box(group, turn ? [x + s * 2.5, y, 5] : [x, y + s * 2.5, 5], size(len, .8, 6.8), this.mat(IVORY));
    for (const s of [-1, 1]) this.box(group, turn ? [x, y + s * (len / 2 - .4), 5] : [x + s * (len / 2 - .4), y, 5], size(.8, 5.8, 6.8), this.mat(IVORY));
    // Takılı dişi fiş
    this.box(group, [x, y, 6.6], size(len - 2, 4, 7), this.mat(0xe7dcbb));
  }

  /** Espressif DevKitM-1: 39 × 25,4 mm, ekranlı MINI-1 modülü ve iki 15'lik sıra. */
  devkit(at: Point) {
    const g = this.board(at, 39, 25.4, 0x20242a);
    this.box(g, [11.5, 0, 2.1], [16.6, 13.2, .8], this.mat(0x23272d));
    this.box(g, [9.2, 0, 3.6], [11, 12, 2.2], this.metal());
    this.text(g, [9.2, 1.4, 4.75], 9.5, 2, 'ESP32-C3', '#4a4e52');
    this.text(g, [9.2, -1.8, 4.75], 8, 1.4, 'MINI-1', '#4a4e52');
    for (let i = 0; i < 5; i++) this.box(g, [17.3, -4.8 + i * 2.4, 2.55], [3.6, .5, .1], this.metal(GOLD));
    for (let i = 0; i < 4; i++) this.box(g, [i % 2 ? 19 : 15.6, -3.6 + i * 2.4, 2.55], [.5, 2.4, .1], this.metal(GOLD));
    this.box(g, [-17, 0, 3], [6, 7.6, 2.8], this.metal());
    this.box(g, [-20.1, 0, 3], [.3, 6, 1.6], this.mat(BLACK));
    for (const s of [-1, 1]) {
      this.pins(g, -17.8, s * 11.4, 15, 2.54);
      this.box(g, [-10, s * 6.6, 2.4], [3.6, 3, 1.6], this.metal()); this.cyl(g, [-10, s * 6.6, 3.5], .9, .8, this.mat(BLACK));
    }
    this.chip(g, -7.5, 0, 4, 4); this.smd(g, -2.5, 4); this.smd(g, -2.5, 1.8); this.smd(g, -2.5, -4, 2.2, 2.2, 0xf3f1e6, 1.3);
    const pin = (side: number, i: number): Point => [at[0] - 17.8 + i * 2.54, at[1] + side * 11.4, at[2] + 8.6];
    return { v5: pin(1, 1), gnd: pin(1, 2), v33: pin(1, 4), tx: pin(-1, 5), rx: pin(-1, 6), io6: pin(-1, 7), io7: pin(-1, 8), io0: pin(1, 8), io1: pin(1, 9), io3: pin(1, 7), io10: pin(-1, 10), gnd2: pin(-1, 3), gnd3: pin(-1, 12) };
  }

  /** Ortak kart R3: parçalar Ket yerleşimindeki yerlerinde. */
  r2(at: Point) {
    const g = this.board(at, 64, 42, 0x1c6b4f, [-28, 28].flatMap((x) => [-17, 17].map((y): [number, number] => [x, y])), 6);
    this.xh(g, -27, 0, 4, true); this.xh(g, 27, 0, 4, true); this.xh(g, -12, -9.5, 3); this.xh(g, -17, 13.5, 2);
    this.pins(g, -8.89, 17, 8, 2.54); this.pins(g, -8.89, -17, 8, 2.54);
    this.pins(g, 15.73, 6, 2, 2.54); this.pins(g, 15.73, -10, 2, 2.54);
    this.box(g, [17, 6, 6.5], [5, 2.4, 5], this.mat(0x2d62b0)); this.box(g, [17, -10, 6.5], [5, 2.4, 5], this.mat(0x2d62b0));
    this.chip(g, 3, 5, 4.9, 3.9, 'HVD230', 4);
    this.box(g, [-18, 4.3, 2.3], [4.6, 3.2, 1.4], this.mat(0x3c8a55));
    for (const [x, y, w, d] of [[-17, 8.1, 4.4, 2.8], [-9.5, -3.5, 4.4, 2.6], [-18, -1, 1.5, 2.9]]) this.box(g, [x, y, 2.6], [w, d, 2], this.mat(BLACK));
    for (const [x, y] of [[17, 2], [-4, 8], [17, -5], [17, -2.5], [-12.5, 1.5], [-8.8, 10.6]]) this.smd(g, x, y, 1.6, .8, BLACK, .5);
    for (const [x, y] of [[-1, -10], [9, 1.5], [3, -1], [11, -3]]) this.smd(g, x, y, 2, 1.25);
    this.text(g, [0, -13.6, 1.66], 18, 2, 'TRENBUS 45 R3'); this.text(g, [0, 13.4, 1.66], 20, 1.5, '5V G 3V3 TX RX A B C');
    this.text(g, [-17, 18, 1.66], 7, 1.6, '− PİL +'); this.text(g, [17, 8.9, 1.66], 5, 1.6, '120R');
    const p = (x: number, y: number, z = 11): Point => [at[0] + x, at[1] + y, at[2] + z];
    const row = (y: number) => Array.from({ length: 8 }, (_, i) => p(-8.89 + i * 2.54, y, 8.6));
    const side = (x: number) => [3.75, 1.25, -1.25, -3.75].map((y) => p(x, y));
    return { j1: side(-27), j2: side(27), vf: p(-14.5, -9.5), jgnd: p(-12, -9.5), v5: p(-9.5, -9.5), j4: row(17), j5: row(-17), bat: p(-15.75, 13.5), batGnd: p(-18.25, 13.5) };
  }

  /** Küçük ayarlanabilir düşürücü modül. */
  buck(at: Point) {
    const g = this.board(at, 22, 17, 0x23508f);
    this.box(g, [1, 1, 3.9], [7, 7, 4.4], this.mat(0x55585a, .3, .6)); this.cyl(g, [1, 1, 6.15], 2.6, .2, this.metal(COPPER));
    this.chip(g, -6, 3.5, 4, 3, '', 3); this.box(g, [-5.5, -4, 3.5], [4.4, 4.4, 3.8], this.mat(0x2d62b0)); this.cyl(g, [-5.5, -4, 5.5], 1.3, .5, this.metal(GOLD));
    this.smd(g, 8, 4, 3, 2.4); this.smd(g, 8, -4, 3, 2.4);
    this.text(g, [2, -6.4, 1.66], 9, 1.8, '5 V');
    const p = (x: number, y: number): Point => [at[0] + x, at[1] + y, at[2] + 1.8];
    for (const x of [-9.8, 9.8]) for (const y of [-7, 7]) this.cyl(g, [x, y, 1.75], 1.1, .4, this.metal());
    return { in: p(-9.8, 7), gndIn: p(-9.8, -7), out: p(9.8, 7), gnd: p(9.8, -7) };
  }
  canModule(at: Point) {
    const g = this.board(at, 24, 16, 0x2a4fa0);
    this.chip(g, 0, 0, 4.9, 3.9, 'VP230', 4); this.pins(g, -10, -3.81, 4, 0, 2.54); this.smd(g, 5, 5); this.smd(g, 5, -5, 2, 1.2, BLACK, .5);
    this.box(g, [9, 0, 4.2], [5.4, 7.6, 5.2], this.mat(0x2f7a49)); for (const y of [-1.9, 1.9]) this.cyl(g, [9, y, 6.9], 1.2, .3, this.metal());
    this.text(g, [-1, 6, 1.66], 8, 1.7, 'CAN');
    const p = (x: number, y: number, z: number): Point => [at[0] + x, at[1] + y, at[2] + z];
    return { v33: p(-10, -3.81, 8), gnd: p(-10, -1.27, 8), d: p(-10, 1.27, 8), r: p(-10, 3.81, 8), h: p(11.8, 1.9, 4), l: p(11.8, -1.9, 4) };
  }
  driver(at: Point) {
    const g = this.board(at, 18.5, 16, 0x8e2a36);
    this.chip(g, 0, 0, 5, 4.4, 'DRV8833', 4); this.pins(g, -7.62, 6.6, 6, 2.54); this.pins(g, -7.62, -6.6, 6, 2.54); this.smd(g, 6, 1, 2.6, 1.6);
    const p = (i: number, s: number): Point => [at[0] - 7.62 + i * 2.54, at[1] + s * 6.6, at[2] + 8.6];
    return { vm: p(0, 1), gnd: p(1, 1), out1: p(3, 1), out2: p(4, 1), in1: p(1, -1), in2: p(2, -1), gnd2: p(4, -1) };
  }
  dfplayer(at: Point) {
    const g = this.board(at, 20.7, 20.7, 0x1e4c95);
    this.box(g, [3, 2, 2.6], [14.5, 14, 1.9], this.metal()); this.box(g, [9.6, 2, 2.4], [5, 11, .8], this.mat(BLACK)); this.text(g, [2, 2, 3.6], 10, 2.2, 'microSD', '#55595c');
    this.pins(g, -8.89, 9, 8, 2.54); this.pins(g, -8.89, -9, 8, 2.54); this.chip(g, -7.4, -2, 3.4, 5);
    const p = (i: number, s: number): Point => [at[0] - 8.89 + i * 2.54, at[1] + s * 9, at[2] + 8.6];
    return { v5: p(0, 1), rx: p(1, 1), gnd: p(6, 1), spk1: p(5, -1), spk2: p(7, -1) };
  }
  mosfet(at: Point) {
    const g = this.board(at, 17, 14, 0x9c2f2f);
    this.box(g, [0, 2.4, 3.2], [6.4, 6, 2.2], this.mat(BLACK)); this.box(g, [0, 6, 2.2], [6, 2, .8], this.metal()); this.pins(g, -2.54, -4.6, 3, 2.54); this.smd(g, 6, -2, 1.6, .8, BLACK, .5);
    const p = (x: number, y: number, z = 8.6): Point => [at[0] + x, at[1] + y, at[2] + z];
    return { gate: p(-2.54, -4.6), v5: p(0, -4.6), gnd: p(2.54, -4.6), plus: p(-7, 5, 2), minus: p(7, 5, 2) };
  }
  /** Kubbedeki kart dik durur; mercek arkaya bakar. */
  camera([x, y, z]: Point) {
    const g = new T.Group(); g.position.set(x, y, z); this.root.add(g);
    this.box(g, [0, 0, 0], [1.2, 17.8, 21], this.mat(0x20242a)); this.box(g, [1.6, 0, 1], [2, 11, 11], this.metal());
    this.box(g, [-1.4, 0, -2], [1.6, 14, 14], this.mat(0x2b3036)); this.box(g, [-3.5, 0, 3], [2.6, 8.5, 8.5], this.mat(BLACK));
    this.cyl(g, [-6, 0, 3], 3.4, 2.6, this.mat(BLACK), 'x'); this.cyl(g, [-7.4, 0, 3], 2.2, .4, this.mat(0x26476c, .2, .08), 'x');
    this.box(g, [0, 0, 10.8], [3, 9, 3], this.metal());
    return Array.from({ length: 5 }, (_, i): Point => [x + 1, y - 5 + i * 2.5, z - 10.5]);
  }

  /** Shrinkli 2 × 18650 paket, nikel bant ve BMS. Taban merkezi verilir. */
  battery([x, y, z]: Point) {
    const g = new T.Group(); g.position.set(x, y, z); this.root.add(g);
    const wrap = this.mat(0x2e6fa8, .05, .35);
    for (const s of [-1, 1]) {
      this.cyl(g, [0, s * 9.4, 9.8], 9.3, 64, wrap, 'x');
      this.cyl(g, [-32.6, s * 9.4, 9.8], 8.6, 1.2, this.metal(), 'x'); this.cyl(g, [32.6, s * 9.4, 9.8], s > 0 ? 8.6 : 3.4, 1.2, this.metal(), 'x');
    }
    this.box(g, [-33.6, 0, 9.8], [.4, 24, 7], this.metal(0xd4d2c8));
    for (const e of [-14, 14]) for (const s of [-1, 1]) this.cyl(g, [e, s * 9.4, 9.8], 9.42, 3.4, this.mat(0xd8b45c, 0, .5), 'x');
    this.box(g, [0, 0, 19.2], [30, 11, .5], this.mat(IVORY)); this.text(g, [0, 1.8, 19.5], 27, 4, '2S Li-ion 7,4 V', '#2b2616'); this.text(g, [0, -2.8, 19.5], 20, 2.6, '2 × 18650', '#b3262a');
    this.box(g, [35.6, 0, 10], [1.4, 36, 8], this.mat(0x1c6b4f)); this.box(g, [36.7, -6, 10], [.9, 5, 4], this.mat(BLACK)); this.box(g, [36.7, 3, 10], [.9, 5, 4], this.mat(BLACK));
    for (const s of [-1, 1]) this.box(g, [36.6, s * 14.5, 10], [.6, 4, 5], this.metal());
    return { plus: [x + 37, y - 14.5, z + 10] as Point, minus: [x + 37, y + 14.5, z + 10] as Point };
  }
  fuse([x, y, z]: Point, amps: string) {
    this.cyl(this.root, [x, y, z], 3.4, 17, this.mat(BLACK, 0, .4), 'x'); this.cyl(this.root, [x, y, z], 3.6, 5, this.mat(0xa82b2b, 0, .4), 'x');
    this.text(this.root, [x, y, z + 3.75], 5, 2.2, amps);
    return { a: [x - 8.5, y, z] as Point, b: [x + 8.5, y, z] as Point };
  }
  toggle([x, y, z]: Point) {
    this.box(this.root, [x, y, z], [13, 8, 9], this.mat(0xa82b2b, 0, .4)); this.cyl(this.root, [x, y, z + 6.5], 2.9, 4.5, this.metal());
    const lever = this.cyl(this.root, [x + 1.6, y, z + 11.5], 1.1, 8, this.metal()); lever.rotation.y = .32;
    return { a: [x - 4, y, z - 4.5] as Point, b: [x + 4, y, z - 4.5] as Point };
  }
  terminal([x, y, z]: Point) {
    this.box(this.root, [x, y, z + 3], [10, 20, 6], this.mat(0xe2d8b8));
    for (const s of [-1.5, -.5, .5, 1.5]) for (const e of [-2.8, 2.8]) this.cyl(this.root, [x + e, y + s * 4.8, z + 6.1], 1.5, .5, this.metal());
    return (row: number, side: number): Point => [x + side * 5, y + (row - 1.5) * 4.8, z + 3];
  }
  ledStrip([x, y, z]: Point, length: number) {
    this.box(this.root, [x, y, z], [length, 10, .5], this.mat(0xf4efdf));
    const count = Math.floor(length / 16.6);
    for (let i = 0; i < count; i++) {
      const lx = x - length / 2 + 8.3 + i * 16.6;
      this.box(this.root, [lx, y, z - .9], [5, 5, 1.4], this.mat(0xffdf8c, 0, .3, .9)); this.box(this.root, [lx + 5.5, y, z - .5], [2, 1.2, .6], this.mat(BLACK));
      for (const s of [-1, 1]) this.box(this.root, [lx + 8.3, y + s * 3, z - .3], [2, 2, .2], this.metal(COPPER));
    }
  }
  speaker([x, y, z]: Point) {
    this.cyl(this.root, [x, y, z], 20, 2, this.metal(0x777c80), 'y'); this.cyl(this.root, [x, y - 5, z], 10, 9, this.metal(0x777c80), 'y', 18);
    this.cyl(this.root, [x, y - 12, z], 11, 5, this.mat(0x33363a, .3, .5), 'y'); this.cyl(this.root, [x, y - 14.7, z], 9, .6, this.metal(), 'y');
    this.cyl(this.root, [x, y + 1.2, z], 16.5, .5, this.mat(BLACK, 0, .9), 'y');
    for (const s of [-1, 1]) this.box(this.root, [x + s * 3, y - 6, z + 15], [2, 5, 2], this.metal(GOLD));
    return [-1, 1].map((s): Point => [x + s * 3, y - 8.5, z + 15]);
  }
  led([x, y, z]: Point) {
    const warm = this.mat(0xffe6a0, 0, .2, .8);
    this.cyl(this.root, [x, y, z], 2.5, 5, warm, 'x'); this.mesh(this.root, new T.SphereGeometry(2.5, 20, 12), [x + 2.5, y, z], warm);
    return [-1.27, 1.27].map((s): Point => [x - 2.5, y + s, z]);
  }
}

/** 6 V N20: pirinç dişli kutusu, yassı çelik gövde, D mil. Mil −Y yönünde, ön yüz y = 0. */
export function n20(kit: Kit) {
  const g = new T.Group();
  const brass = kit.metal(0xc9a04a), steel = kit.metal(0xb9bec2);
  for (const y of [.5, 4.4, 8.4]) kit.box(g, [0, y, 0], [12, .9, 10], brass);
  for (const [x, z] of [[-4.6, -3.8], [4.6, -3.8], [-4.6, 3.8], [4.6, 3.8]]) kit.cyl(g, [x, 4.4, z], .7, 8, steel, 'y');
  [[-2, 1.5, 3.2, 2], [2.2, -1, 2.8, 3], [0, 0, 3.6, 6.2], [-2.4, -1.4, 2.4, 7]].forEach(([x, z, r, y]) => kit.cyl(g, [x, y, z], r, 1, brass, 'y'));
  const can = kit.cyl(g, [0, 16.4, 0], 6, 15, steel, 'y'); can.scale.z = 5 / 6;
  kit.cyl(g, [0, 24.4, 0], 4.6, 1.2, kit.mat(0xf0ead8), 'y');
  for (const s of [-1, 1]) kit.box(g, [s * 2.6, 25.6, 0], [1.6, 2, .4], kit.metal(GOLD));
  kit.cyl(g, [0, -4.5, 0], 1.5, 9, steel, 'y');
  return g;
}
