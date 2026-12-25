import * as T from 'three';
import { param } from './params';

/** Bacadan çıkan su buharı: hafif, yükselen ve dağılan yuvarlak bulutlar. */
export class Steam {
  readonly group = new T.Group();
  private texture: T.CanvasTexture;
  private puffs: { sprite: T.Sprite; age: number; drift: T.Vector3 }[] = [];
  private wait = 0;
  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const pen = canvas.getContext('2d')!, fade = pen.createRadialGradient(32, 32, 2, 32, 32, 31);
    fade.addColorStop(0, 'rgba(255,255,255,.95)'); fade.addColorStop(.5, 'rgba(255,255,255,.45)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = fade; pen.fillRect(0, 0, 64, 64);
    this.texture = new T.CanvasTexture(canvas);
    for (let i = 0; i < 18; i++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff }));
      sprite.visible = false;
      this.group.add(sprite);
      this.puffs.push({ sprite, age: 9, drift: new T.Vector3() });
    }
  }
  update(dt: number, from: T.Vector3 | null) {
    this.wait -= dt;
    if (from && this.wait <= 0) {
      const p = this.puffs.reduce((a, b) => (a.age > b.age ? a : b));
      p.age = 0; p.sprite.position.copy(from); p.drift.set((Math.random() - .5) * 26, 70 + Math.random() * 30, (Math.random() - .5) * 26);
      this.wait = .1;
    }
    for (const p of this.puffs) {
      p.age += dt;
      const t = p.age / 1.7;
      p.sprite.visible = t < 1;
      if (t >= 1) continue;
      p.sprite.position.addScaledVector(p.drift, dt * (1 - t * .5));
      p.sprite.scale.setScalar(12 + t * 62);
      (p.sprite.material as T.SpriteMaterial).opacity = .8 * Math.min(1, t * 8) * (1 - t);
    }
  }
  dispose() { this.texture.dispose(); this.puffs.forEach((p) => (p.sprite.material as T.SpriteMaterial).dispose()); }
}

/** Şişe vagonuna örnek yük: çapa göre kola şişesi, ince uzun şişe veya ince kutu. */
export function bottles(diameter: number) {
  const group = new T.Group(), r = diameter / 2, base = param('axle_h') + param('rail_h') + param('tie_t') + param('fp_z') + param('fp_t') + (diameter > 60 ? 5.8 : 8);
  const tall = diameter > 60 ? 225 : diameter > 55 ? 190 : 134, can = diameter < 55;
  const outline = can ? [[0, 0], [r - 4, 0], [r, 5], [r, tall - 9], [r - 4, tall], [0, tall]] : [[0, 0], [r - 3, 0], [r, 5], [r, tall * .5], [r * .93, tall * .58], [r * .62, tall * .76], [13, tall * .9], [12.5, tall], [0, tall]];
  const drink = new T.MeshStandardMaterial({ color: can ? 0xb3262a : 0x4d2317, roughness: .25 }), red = new T.MeshStandardMaterial({ color: 0xb3262a, roughness: .5 });
  for (const x of [-49, 49]) {
    const body = new T.Mesh(new T.LatheGeometry(outline.map(([a, b]) => new T.Vector2(a, b)), 48), drink); body.position.set(x, base, 0); group.add(body);
    if (can) continue;
    const cap = new T.Mesh(new T.CylinderGeometry(15, 15, 13, 32), red); cap.position.set(x, base + tall + 3, 0); group.add(cap);
    const label = new T.Mesh(new T.CylinderGeometry(r + .3, r + .3, tall * .2, 48, 1, true), red); label.position.set(x, base + tall * .4, 0); group.add(label);
  }
  group.traverse((o) => { if (o instanceof T.Mesh) o.castShadow = true; });
  return { group, dispose: () => { group.traverse((o) => { if (o instanceof T.Mesh) o.geometry.dispose(); }); drink.dispose(); red.dispose(); } };
}

/** Radarın dönen üst takımı, servo mili çevresinde tek gruba alınır. */
export function radarHead(body: T.Object3D) {
  const head = new T.Group(), x = param('rd_x');
  head.position.x = x;
  for (const mesh of [...body.children]) if (/^Rd(Table|Mast|Dish)|^RadarSensor/.test(mesh.name)) { mesh.position.x -= x; head.add(mesh); }
  body.add(head);
  return head;
}

/** Damper: kasa ve dişliler kendi milleri çevresinde döner. Açı kasanın açısıdır (radyan). */
export function tipper(body: T.Object3D) {
  const axis = param('axle_h') + param('rail_h') + param('tie_t') + param('fp_z') + param('fp_t') + 55;
  const turn = (names: RegExp, y: number) => {
    const group = new T.Group(); group.position.y = y;
    for (const mesh of [...body.children]) if (names.test(mesh.name)) { mesh.position.y -= y; group.add(mesh); }
    body.add(group); return group;
  };
  const tub = turn(/^OyKasa/, axis), gear = turn(/^OyServoDisli/, axis - 25.65);
  return (angle: number) => { tub.rotation.x = angle; gear.rotation.x = -angle * 21 / 30; };
}

/** Bekle, sağa dök, düzel, bekle, sola dök, düzel. Saniyeden kasa açısı. */
export function tipCycle(t: number) {
  const at = t % 14, side = at < 7 ? 1 : -1, s = at % 7, ease = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
  return side * (Math.PI * 2 / 3) * (ease((s - 1.5) / 2) - ease((s - 4.5) / 2));
}
