// Şekil 6 · Damper tahriki: cad/oyun.py ölçüleri. Vagon platformunun üstü z = 0; X öne bakar.
import { mechanism } from "../mech.mjs";
import * as k from "../../anatomy/kit/iso-kit.mjs";

const D = { axis: 55, low: 29.35, tub: [-42.5, 57.5], outer: [[-22, -39], [22, -39], [40, 13], [-40, 13]], gear: [67.4, 71.4], floor: -26 };
const beads = Array.from({ length: 21 }, (_, i) => ({ x: -32 + (i % 7) * 13, y: ((i % 3) - 1) * 13, z: -31 + (i % 2) * 5, p: null, w: 0 }));

function step(D, s, dt) {
  s.a = (s.v - 0.5) * 2 * (Math.PI * 2 / 3);
  const c = Math.cos(s.a), n = Math.sin(s.a), limit = 0.95;
  s.beads.forEach((b, i) => {
    if (!b.p && Math.abs(s.a) > limit + (i % 7) * 0.09) {
      const side = s.a > 0 ? -1 : 1;
      b.p = [b.x, side * (44 + (i % 3) * 3), D.axis - 12 + (i % 5) * 2]; b.w = 0; b.side = side;
    }
    if (b.p) {
      b.w += 260 * dt; b.p[2] -= b.w * dt; b.p[1] += b.side * 26 * dt * (b.p[2] > D.floor + 3 ? 1 : 0);
      if (b.p[2] < D.floor + 3) b.p[2] = D.floor + 3;
      if (Math.abs(s.a) < 0.06) b.p = null;
    }
  });
  s.c = c; s.n = n;
}
function paint(D, h, s) {
  const out = [], F = h.alongX(0, D.axis, s.a), [x0, x1] = D.tub, O = D.outer;
  const bead = (b) => h.dot(b.p, 4.2, "m-bead");
  out.push(h.box(-128, 128, -84, 84, D.floor - 8, D.floor, { tone: "lo" }));
  s.beads.forEach((b) => { if (b.p && b.side < 0) out.push(bead(b)); });
  for (const x of [-75, 75]) out.push(h.box(x - 9, x + 9, -24, 24, D.floor, -4, { tone: "lo" }));
  out.push(h.box(-118, 118, -45, 45, -4, 0));
  out.push(h.box(-103, -53, -42, 42, 0, 48), h.box(-104.5, -52.4, -44, 44, 48, 50.4, { className: "rt-red" }));
  const post = [[-26, -55], [26, -55], [9, 0], [6.4, 6.4], [0, 9], [-6.4, 6.4], [-9, 0]];
  out.push(h.prism(h.alongX(0, D.axis), post, -51, -44));
  // Kasa: önce arkası dönük panolar, sonra yük, sonra izleyiciye bakan panolar.
  const inner = [[-19.4, -36], [19.4, -36], [36.6, 13], [-36.6, 13]], far = [], near = [];
  for (const [i, j] of [[0, 1], [1, 2], [3, 0]]) {
    const dy = O[j][1] - O[i][1], dx = O[j][0] - O[i][0], ny = dy, nz = -dx;
    const facing = (ny * s.c - nz * s.n) * h.V[1] + (ny * s.n + nz * s.c) * h.V[2] > 0;
    (facing ? near : far).push(h.prism(F, [O[i], O[j], inner[j], inner[i]], x0, x1, { className: "m-gold" }));
  }
  out.push(h.prism(F, O, x0, x0 + 4, { className: "m-gold" }), ...far);
  s.beads.forEach((b) => { if (!b.p) out.push(h.dot([b.x, b.y * s.c - b.z * s.n, D.axis + b.y * s.n + b.z * s.c], 4.2, "m-bead")); });
  out.push(...near, h.prism(F, O, x1 - 4, x1, { className: "m-gold" }));
  out.push(h.prism(h.alongX(0, D.axis), post, 59, 66));
  const top = s.a + Math.PI / 2, low = -(s.a * 21) / 30 + Math.PI / 2 + Math.PI / 30;
  out.push(h.prism(h.alongX(0, D.low), h.gear(30, low), D.gear[0], D.gear[1], { className: "rt-red" }));
  out.push(h.prism(h.alongX(0, D.axis), h.gear(21, top), D.gear[0], D.gear[1], { className: "m-gold" }));
  out.push(h.prism(h.alongX(0, D.axis), h.ngon(3, 16), D.gear[1], D.gear[1] + 2));
  out.push(h.box(73.5, 96, -17.3, 5.5, D.low - 6.1, D.low + 6.1, { className: "m-blue" }), h.box(77.6, 80.1, -22.1, 10.3, D.low - 6.1, D.low + 6.1, { className: "m-blue" }));
  s.beads.forEach((b) => { if (b.p && b.side > 0) out.push(bead(b)); });
  return out.join("");
}
function read(D, s) {
  const deg = Math.round((s.a * 180) / Math.PI);
  return "kasa " + Math.abs(deg) + "°" + (Math.abs(deg) < 3 ? " · düz" : deg > 0 ? " · sağa" : " · sola") + " · servo " + Math.round((Math.abs(deg) * 21) / 30) + "°";
}
mechanism("damper-drive", {
  fig: "Şekil 6", title: "Damper tahriki", hint: "Sağa sola gezdir · ← →",
  aria: "Damper kasası. Sağ ve sol ok kasayı devirir; Home sola, End sağa.",
  label: "Açık yük vagonu. Mavi servo kırmızı alt dişliyi, o da sarı üst dişliyi ve kasayı çevirir. Kasa yana devrilince boncuklar dökülür.",
  corners: [...k.boxCorners({ x: -128, y: -84, w: 256, d: 168 }, -34, 0), [0, 0, 104]], view: { azimuth: 36, elevation: 27 },
  D, start: { beads, a: 0 }, tour: [[0.5, 2.2], [0, 3], [0.5, 2.6], [1, 3], [0.5, 1]], still: 0.85, step, paint, read,
  keys: [{ mark: "raised", label: "MG90S servo, kart kulübesi arkada" }, { mark: "red", label: "Servo dişlisi: 30 diş" }, { mark: "lit", label: "Kasa dişlisi: 21 diş, kare ucu kasaya girer" }],
  caption: "Servo yaklaşık 84° döner, 30:21 dişli bunu kasada 120° yapar. Dönme ekseni yükün üstünde olduğu için dolu kasa kendiliğinden düz durmak ister. Komut yalnız tren dururken çalışır; bağlantı kesilirse kasa düzelir. Servo sehpası, dişliler görünsün diye çizilmedi. Gerçek yükle denenmedi; ilk denemede en çok 200 g kullan.",
});
