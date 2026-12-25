// Şekil 8 · Radar taraması: cad/oyun.py servolu kaide, tabla ve çanak. Menzil çizimi ölçekli değildir.
import { mechanism } from "../mech.mjs";
import * as k from "../../anatomy/kit/iso-kit.mjs";

const D = { reach: 150, things: [{ a: 38, r: 98, w: 9, mm: 850 }, { a: -46, r: 122, w: 11, mm: 1060 }] };

function step(D, s, dt) {
  s.a = (s.v - 0.5) * 180;
  const near = Math.round((s.a + 90) / 10), dir = near * 10 - 90;
  if (Math.abs(s.a - dir) < 4) {
    const hit = D.things.find((o) => Math.abs(o.a - dir) <= 6);
    s.echo[near] = hit ? hit.r - hit.w : 0; s.mm = hit ? hit.mm : 0;
  }
}
function paint(D, h, s) {
  const out = [], rad = Math.PI / 180, polar = (a, r, z = 0.2) => [r * Math.cos(a * rad), r * Math.sin(a * rad), z];
  out.push(h.box(-45, 168, -162, 162, -8, 0, { tone: "lo" }));
  for (const r of [50, 100, 150]) out.push(`<path class="iso-line" data-tone="lo" d="${h.line(Array.from({ length: 37 }, (_, i) => polar(i * 5 - 90, r)), "x").match(/ d="([^"]*)"/)[1]}"/>`);
  for (let i = 0; i < 19; i++) out.push(h.dot(polar(i * 10 - 90, D.reach), 1.3, "iso-dot"), s.echo[i] ? h.dot(polar(i * 10 - 90, s.echo[i]), 4, "m-hit") : "");
  const far = D.things[1], close = D.things[0];
  const thing = (o) => { const [x, y] = polar(o.a, o.r); return h.up(h.ngon(o.w, 28, x, y), 0, 78, { className: "m-gold" }); };
  out.push(thing(far));
  // Kaide: yakın iki yüz açık, servo içeride.
  out.push(h.box(-30, 30, -30, -27.6, 0, 32), h.box(-30, -27.6, -27.6, 30, 0, 32));
  out.push(h.box(-5.5, 17.3, -6.1, 6.1, 10, 32, { className: "m-blue" }), h.box(-10.3, 22.1, -6.1, 6.1, 25, 27.5, { className: "m-blue" }));
  out.push(h.box(27.6, 30, 26, 30, 0, 32), h.box(-30, 30, -30, 30, 32, 34.4));
  out.push(h.up(h.ngon(5, 20), 34.4, 37), h.up(h.ngon(29.9, 44), 37, 42, { className: "rt-red" }), h.up(h.ngon(4, 20), 42, 62));
  // Çanak s.a yönüne bakar.
  const c = Math.cos(s.a * rad), n = Math.sin(s.a * rad), F = { o: [0, 0, 76], a: [c, n, 0], u: [-n, c, 0], v: [0, 0, 1] }, face = c * h.V[0] + n * h.V[1] > 0;
  const dish = [h.prism(F, h.ngon(13, 30), 0, 5), h.prism(F, h.ngon(22, 40), 5, 9, { className: "m-gold" }), h.prism(F, [[-7, -9], [7, -9], [7, 9], [-7, 9]], 9, 11, { className: "m-blue" }), h.prism(F, [[-2.6, -1.5], [2.6, -1.5], [2.6, 1.5], [-2.6, 1.5]], 11, 12.4)];
  out.push(...(face ? dish : dish.reverse()));
  const hit = D.things.find((o) => Math.abs(o.a - s.a) <= 6), end = hit ? hit.r - hit.w : D.reach;
  out.push(h.line([[12 * c, 12 * n, 76], [end * c, end * n, hit ? 60 : 40]], "m-beam"));
  if (hit) out.push(h.dot([end * c, end * n, 60], 3.4, "m-hit"));
  out.push(thing(close));
  return out.join("");
}
const read = (D, s) => "yön " + Math.round(s.a / 10) * 10 + "° · " + (s.mm ? (s.mm / 10).toFixed(0) + " cm" : "engel yok");
mechanism("radar-sweep", {
  fig: "Şekil 8", title: "Radar taraması", hint: "Sağa sola gezdir · ← →",
  aria: "Radar çanağı. Sağ ve sol ok çanağı çevirir.",
  label: "Açık kaidenin içindeki mavi servo, kırmızı tablayı ve sarı çanağı 180 derece çevirir. Çanağın ortasındaki sensör iki direği görür ve yerlerini işaretler.",
  corners: [...k.boxCorners({ x: -45, y: -162, w: 213, d: 324 }, -8, 0), [0, 0, 100]], view: { azimuth: 28, elevation: 36 },
  D, start: { a: 0, mm: 0, echo: Array(19).fill(0) }, tour: [[0, 2.4], [0.25, 1.2], [0.5, 1.2], [0.72, 1.4], [1, 2], [0.72, 1.2], [0.5, 1], [0.25, 1.4]], still: 0.711, step, paint, read,
  keys: [{ mark: "raised", label: "9 g servo kaidenin içinde" }, { mark: "red", label: "Dönen tabla, 180°" }, { mark: "lit", label: "Çanak ve ortasında VL53L1X lazer sensör" }],
  caption: "Çanak 10° aralıkla 19 yöne bakar. Sensör her yönde göze zararsız bir lazer darbesinin gidip gelme süresini ölçer, en çok 1,3 metre. Kırmızı noktalar telefondaki radar ekranına gider. Mesafeler örnektir, direkler ölçekli değildir. Radar treni durdurmaz.",
});
