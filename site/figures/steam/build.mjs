// Şekil 9 · Bacadan buhar: cad/buhar.py ölçüleri, y = 0 düzleminde kesit. X öne, z aks üstünden.
import { mechanism } from "../mech.mjs";

const D = { stack: 111.5, fill: 60, x0: 50, x1: 124 };

function step(D, s, dt) {
  s.fill = Math.min(1, s.v / 0.4);
  const on = s.v > 0.55;
  s.on = on; s.wait -= dt;
  if (on && s.wait <= 0) { s.wait = 0.09; s.seed = (s.seed * 16807) % 2147483647; s.puffs.push({ t: 0, w: (s.seed % 100) / 50 - 1 }); }
  s.puffs.forEach((p) => { p.t += dt / 2.4; });
  s.puffs = s.puffs.filter((p) => p.t < 1);
  s.drop = (s.drop + dt * 1.6) % 1;
}
function paint(D, h, s) {
  const out = [], { stack: S, fill: L, x0, x1 } = D, shell = { tone: "lo" };
  const ring = (r) => Array.from({ length: 25 }, (_, i) => { const a = Math.PI / 2 + (i / 24) * Math.PI; return [r * Math.cos(a), r * Math.sin(a)]; });
  out.push(h.prism(h.alongX(0, 66), [...ring(28), ...ring(25.6).reverse()], 36, 146, shell));
  // Depo: arka duvar, taban, su, yan duvarlar.
  const level = 42.4 + 19 * s.fill;
  out.push(h.box(x0, x1, -22, -19.6, 40, 64), h.box(x0, x1, -19.6, 0, 40, 42.4), h.box(x0, x0 + 2.4, -19.6, 0, 42.4, 64));
  if (s.fill > 0.02) out.push(h.box(x0 + 2.4, x1 - 2.4, -19.6, -0.2, 42.4, level, { className: "m-water" }));
  out.push(h.box(x1 - 2.4, x1, -19.6, 0, 42.4, 64));
  out.push(h.box(x0, L - 3, -22, 0, 64, 66.4), h.box(L + 3, S - 4.3, -22, 0, 64, 66.4), h.box(S + 4.3, x1, -22, 0, 64, 66.4));
  out.push(h.up(h.ngon(4, 20, S, 0), 42.6, 85.6, { tone: "hi" }));
  out.push(h.half(L, 5.3, 3, 66.4, 98.6), h.half(S, 12.5, 10.3, 66.4, 86), h.half(S, 12.5, 10.2, 86, 89));
  out.push(h.up(h.ngon(10, 32, S, 0), 86, 87.4, { className: "m-gold" }));
  out.push(h.half(S, 13.5, 6, 89.5, 97), h.half(S, 10.5, 5.5, 97, 104), h.half(S, 8.2, 5.5, 104, 112), h.half(S, 10.8, 6.6, 112, 121));
  const lift = 26 * (1 - Math.min(1, Math.max(0, (s.v - 0.4) / 0.12)));
  out.push(h.half(L, 11, 5.5, 88 + lift, 99.4 + lift, { className: "rt-red" }), h.half(L, 7.6, 0, 99.4 + lift, 104 + lift, { className: "rt-red" }));
  if (lift > 24 && s.v > 0.02 && s.v < 0.4) out.push(h.dot([L, -1, 108 - s.drop * 50], 3, "m-hit").replace("m-hit", "m-drop"));
  for (const p of s.puffs) {
    const z = 89 + p.t * 82, free = Math.max(0, (z - 121) / 50);
    out.push(h.dot([S + p.w * (2 + free * 15) - free * 14, 0, z], 4 + p.t * 5 + free * 13, "m-puff", 0.85 * (1 - p.t)));
  }
  return out.join("");
}
const read = (D, s) => s.on ? "disk çalışıyor · su sis oluyor" : s.v > 0.4 ? "kapak kapalı · hazır" : "su " + Math.round(35 * s.fill) + " ml";
mechanism("steam", {
  fig: "Şekil 9", title: "Bacadan buhar", hint: "Sola: su doldur · sağa: çalıştır",
  aria: "Buhar takımı. Sağ ok su doldurur, kapağı kapatır ve diski çalıştırır.",
  label: "Kazanın içinden kesit. Su kum domundan depoya dolar, fitil suyu altın renkli diske taşır, disk titreşince bacadan sis çıkar.",
  corners: [[36, -28, 36], [146, 0, 36], [36, -28, 160], [146, 0, 160]], view: { azimuth: 66, elevation: 20 },
  D, start: { fill: 0, on: false, wait: 0, seed: 7, puffs: [], drop: 0 }, tour: [[0, 1.2], [0.38, 2.6], [0.5, 1.4], [1, 6]], still: 1, step, paint, read,
  keys: [{ mark: "red", label: "Kum domu: su kapağı" }, { mark: "lit", label: "20 mm titreşimli disk" }, { mark: "raised", label: "Su deposu, fitil ve baca" }],
  caption: "Kapağı çek, şırıngayla en çok 35 ml damıtılmış su koy. Fitil suyu diske taşır. Disk saniyede yaklaşık 108 bin kez titreşir ve suyu ısıtmadan ince sise çevirir. Yazılım iki dakikada keser ama suyun bittiğini anlamaz. Contalar çizilmedi. Önce masada, elektronik takmadan sızdırmazlığını dene.",
});
