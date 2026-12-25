// Şekil 3 · Kızaklı şarj istasyonu: cad/sarj.py ölçüleri. Zemin z = 0, ray üstü 13; X hat boyunca.
import { mechanism } from "../mech.mjs";
import * as k from "../../anatomy/kit/iso-kit.mjs";

const D = { lanes: [-11, 0, 11], free: 16.2, pressed: 15.2, wheel: 21, axle: 34 };

function step(D, s, dt) {
  s.x = -210 * (1 - s.v);
  s.press = Math.max(0, Math.min(1, (62 - Math.abs(s.x)) / 12));
  s.on = Math.abs(s.x) < 5;
  s.charge = s.on ? Math.min(1, s.charge + dt * 0.12) : s.v < 0.3 ? 0.35 : s.charge;
  s.flow = (s.flow + dt * 0.9) % 1;
}
function paint(D, h, s) {
  const out = [], X = s.x, G = "m-gold";
  const across = (points, y0, y1, style) => h.prism({ o: [0, 0, 0], a: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] }, points, y0, y1, style);
  const wheel = (x, y0, y1) => { const F = { o: [x, 0, D.axle], a: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] }; return h.prism(F, h.ngon(y1 > 0 && y0 < 24 && y1 < 23 ? 23.5 : D.wheel, 40), y0, y1, { className: "rt-red" }) };
  const fade = Math.max(0, Math.min(1, (s.v - 0.02) / 0.12));
  for (let x = -152; x <= 152; x += 19) out.push(h.box(x - 4, x + 4, -33, 33, 0, 5, { tone: "lo" }));
  out.push(h.box(-156, 156, -29.5, -20.5, 5, 7, { tone: "lo" }), h.box(-156, 156, -27.5, -22.5, 7, 13));
  // Yay yatağı ve üç yay.
  out.push(h.box(-60, 60, -19, 19, 5, 8));
  for (const e of [-1, 1]) out.push(h.box(Math.min(e * 46, e * 60), Math.max(e * 46, e * 60), -19, 19, 8, 11.5));
  const top = D.free + (D.pressed - D.free) * s.press;
  for (const y of D.lanes) {
    const line = Array.from({ length: 19 }, (_, i) => { const x = -46 + (i * 92) / 18; return [x, 11.5 + (top - 11.8) * (1 + Math.cos((Math.PI * x) / 46)) / 2]; });
    const all = [[-57, 11.5], ...line, [57, 11.5]];
    out.push(across([...all, ...all.slice().reverse().map(([x, z]) => [x, z + 0.8])], y - 2.5, y + 2.5, { className: y ? undefined : G, tone: "hi" }));
  }
  out.push(h.box(-3.4, 3.4, 3.7, 7.3, 8, 12.3, { className: "m-blue" }));
  // Vagon: kızak, tekerlekler ve kesilmiş kasa.
  const car = [];
  for (const x of [-75, 75]) car.push(wheel(X + x, -27.5, -20));
  car.push(h.box(X - 58, X + 58, -16, 16, 16, 19.5), h.box(X - 11, X + 11, -12, 12, 19.5, 60));
  for (const y of D.lanes) car.push(h.box(X - 45, X + 45, y - 3, y + 3, 15.2, 16, { className: y ? undefined : G, tone: "hi" }));
  car.push(h.box(X - 7, X + 7, 9, 16.2, 16.2, 19, { className: "rt-red" }));
  for (const x of [-75, 75]) car.push(h.box(X + x - 14, X + x + 14, -19, 19, 28, 44, { tone: "lo" }));
  for (const x of [-75, 75]) car.push(wheel(X + x, 20, 27.5));
  car.push(h.box(X - 125, X + 125, -45, 45, 60, 63), h.box(X - 116, X + 116, -40, 40, 63, 104), h.box(X - 118, X + 118, -42, 42, 104, 107, { className: "rt-red" }));
  for (let i = 0; i < 10; i++) car.push(h.box(X + 28 + i * 7.6, X + 33.6 + i * 7.6, 40, 40.6, 78, 83, { className: i < Math.round(s.charge * 10) ? G : undefined, tone: "lo" }));
  out.push(`<g opacity="${fade.toFixed(2)}">${car.join("")}</g>`);
  // İstasyon kutusu ve kablosu.
  out.push(h.line([[-60, 14, 6], [-84, 34, 3], [-84, 62, 6]], "m-wire"));
  out.push(h.box(-116, -52, 62, 104, 0, 24), h.box(-116, -52, 62, 104, 24, 26, { className: "rt-red" }), h.dot([-60, 104, 17], 3.4, s.on ? "m-live" : "m-off"));
  if (s.on) for (let i = 0; i < 4; i++) { const t = (s.flow + i / 4) % 1; out.push(h.dot([X, 13, 20 + t * 42], 2.8, "m-bead")); }
  return out.join("");
}
const read = (D, s) => s.on ? "mıknatıs görüldü · 5 V açık · %" + Math.round(s.charge * 100) : s.press > 0 ? "yaylar değiyor · hâlâ enerjisiz" : "vagon geliyor · şeritler enerjisiz";
mechanism("charging-station", {
  fig: "Şekil 3", title: "Kızaklı şarj istasyonu", hint: "Sağa sola gezdir · ← →",
  aria: "Şarj vagonu. Sağ ok vagonu istasyona sokar, sol ok uzaklaştırır.",
  label: "Rayların arasında üç yaylı şerit. Vagonun altındaki kızak bunlara değer; ortalanınca mıknatıs elektriği açar ve ışık çubuğu dolar.",
  corners: [...k.boxCorners({ x: -150, y: -40, w: 300, d: 144 }, 0, 0), [-130, -42, 107], [126, 42, 107]], view: { azimuth: 68, elevation: 15 }, width: 720,
  D, start: { x: -210, press: 0, on: false, charge: 0.35, flow: 0 }, tour: [[0, 1], [1, 7], [0, 1.6]], still: 1, step, paint, read,
  keys: [{ mark: "lit", label: "Orta şerit artı, iki yan şerit eksi" }, { mark: "red", label: "Kızaktaki mıknatıs" }, { mark: "raised", label: "İstasyon kutusu: sigorta ve anahtar" }],
  caption: "Kol, servo ve hassas durma yok. Kızak yayların üstünden kayar, yaylar yaklaşık 1 mm ezilir. Mıknatıs sensörün üstüne gelince 5 V açılır, vagon ayrılınca kapanır. Öndeki ray, yaylar görünsün diye çizilmedi. Pili vagondaki IP2326 modülü doldurur. Doluluk ve süre temsilidir, temas direnci ölçülmedi.",
});
