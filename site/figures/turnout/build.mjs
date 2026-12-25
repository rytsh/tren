// Şekil 7 · Motorlu makas: plan.json, cad/makas.py kesitlerinden alınmıştır (sağ makas).
import { readFileSync } from "node:fs";
import { mechanism } from "../mech.mjs";

const D = JSON.parse(readFileSync(new URL("./plan.json", import.meta.url), "utf8"));
const mid = (p) => p.reduce((sum, q) => sum + q[1], 0) / p.length;
D.rails.sort((a, b) => mid(a) - mid(b));

function step(D, s, dt) {
  s.t = s.v;
  s.run = (s.run + dt * 0.2) % 1;
  // Tren yalnız dil yerine oturmuşken makasa girer.
  if (s.run < 0.02) s.way = s.t > 0.5 ? 1 : 0;
  if (Math.abs(s.t - s.way) > 0.04) { s.run = 0; s.way = s.t > 0.5 ? 1 : 0; }
}
function paint(D, h, s) {
  const out = [], rad = Math.PI / 180, t = s.t;
  D.deck.forEach((p) => out.push(h.up(p, 0, 2.6, { tone: "lo" })));
  D.ties.forEach((p) => out.push(h.up(p, 2.6, 5, { tone: "lo" })));
  D.bar.forEach((p) => out.push(h.up(p.map(([x, y]) => [x, y + D.stroke * t]), 5, 6.4, { className: "m-gold" })));
  D.frog.forEach((p) => out.push(h.up(p, 5, 10.4)));
  const turned = [h.spin(D.tongues[0], D.pivots[0], -D.swing * t * rad), h.spin(D.tongues[1], D.pivots[1], D.swing * (1 - t) * rad)];
  const y = (p) => p.reduce((sum, q) => sum + q[1], 0) / p.length;
  [...D.rails.map((p) => ({ p })), ...turned.map((p) => ({ p, red: 1 }))].sort((a, b) => y(a.p) - y(b.p)).forEach(({ p, red }) => out.push(h.up(p, 5, 13, red ? { className: "rt-red" } : {})));
  D.pivots.forEach(([x, py]) => out.push(h.up(h.ngon(2.4, 14, x, py), 13, 14)));
  // Servo ve kolu; gerçekte servo ters durur, burada kol görünsün diye gövde yukarı kaldırıldı.
  const [sx, sy] = D.servo, a = Math.asin((D.stroke * (t - 0.5)) / 9);
  out.push(h.up(h.spin([[-3, -3], [11, -2.2], [11, 2.2], [-3, 3]], [0, 0], a).map(([x, v]) => [x + sx, v + sy]), 6.4, 9, { className: "rt-red" }));
  out.push(h.box(sx - 6, sx + 6, sy - 11, sy + 21.6, 25, 27.4, { className: "m-blue" }), h.box(sx - 6, sx + 6, sy - 6, sy + 16.6, 20, 43, { className: "m-blue" }));
  // Yol ve küçük araç.
  const pose = (u) => { if (!s.way) return [u * 400, 0, 0]; const g = (u * 30 * Math.PI) / 180; return [750 * Math.sin(g), -750 * (1 - Math.cos(g)), -g]; };
  out.push(h.line(Array.from({ length: 25 }, (_, i) => { const [x, py] = pose(i / 24); return [x, py, 14]; }), "m-route"));
  const [cx, cy, g] = pose(0.06 + s.run * 0.88), body = (l, w) => [[-l, -w], [l, -w], [l, w], [-l, w]].map(([x, v]) => [cx + x * Math.cos(g) - v * Math.sin(g), cy + x * Math.sin(g) + v * Math.cos(g)]);
  out.push(h.up(body(22, 27), 13, 18, { className: "rt-red" }), h.up(body(17, 19), 18, 32, { className: "m-gold" }));
  return out.join("");
}
const read = (D, s) => (s.t < 0.04 ? "düz yol" : s.t > 0.96 ? "yan yol" : "dil hareket ediyor") + " · dil açıklığı " + (6 * Math.max(s.t, 1 - s.t)).toFixed(1).replace(".", ",") + " mm";
mechanism("turnout", {
  fig: "Şekil 7", title: "Motorlu makas", hint: "Sola: düz · sağa: yan yol",
  aria: "Makas. Sol ok düz yolu, sağ ok yan yolu seçer.",
  label: "Sağ makas. Servo sarı çubuğu iter; çubuk iki kırmızı dili birlikte kaydırır ve küçük araç seçilen yola gider.",
  corners: [[0, -145, 0], [400, -145, 0], [0, 108, 0], [400, 33, 0], [95, 108, 43]], view: { azimuth: 72, elevation: 48 }, width: 720,
  D, start: { t: 0, run: 0, way: 0 }, tour: [[0, 6], [1, 6]], still: 1, step, paint, read,
  keys: [{ mark: "red", label: "İki oynar dil, uçları 6 mm açılır" }, { mark: "lit", label: "Çekme çubuğu: iki dili birlikte iter" }, { mark: "raised", label: "9 g servo ve sabit göbek" }],
  caption: "Dillerden biri her zaman dış raya yaslanır ve tekerleği o yola yöneltir. Göbekteki oluklardan tekerleğin flanşı geçer; karşıdaki kılavuz ray tekerleği yanlış oluğa girmekten korur. Sağ makas çizildi, sol makas bunun aynasıdır. Servo gövdesi, kol görünsün diye yukarı kaldırıldı. Tren makasın üstündeyken dili oynatma. Gerçek tekerlekle denenmedi.",
});
