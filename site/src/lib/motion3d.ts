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
