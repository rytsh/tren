// mech.mjs ile sayfa arasında ortak çizim yardımcıları.
export function helpers(P, kit) {
  const V = kit.rtView(P), at = (p) => kit.iso(p, P);
  const h = { P, V, at, TAU: Math.PI * 2 };
  h.ngon = (r, n = 28, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * h.TAU), cy + r * Math.sin((i / n) * h.TAU)]);
  /** Dik eksenli katı: çokgen (x, y), z0..z1. */
  h.up = (poly, z0, z1, style) => kit.solidSvg(kit.rtPrism({ o: [0, 0, 0], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, poly, z0, z1, P), { tone: "mid", ...style });
  h.box = (x0, x1, y0, y1, z0, z1, style) => h.up([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, style);
  h.prism = (F, poly, s0, s1, style) => kit.solidSvg(kit.rtPrism(F, poly, s0, s1, P), { tone: "mid", ...style });
  /** X eksenli çerçeve, a kadar dönük. */
  h.alongX = (y, z, a = 0) => ({ o: [0, y, z], a: [1, 0, 0], u: [0, Math.cos(a), Math.sin(a)], v: [0, -Math.sin(a), Math.cos(a)] });
  h.gear = (teeth, phase) => kit.rtGear(teeth, teeth / 2 + 0.9, teeth / 2 - 1.2, phase);
  h.line = (points, cls) => `<path class="${cls}" d="${kit.pathOf(points.map(at))}"/>`;
  h.dot = (p, r, cls, opacity = 1) => { const [x, y] = at(p); return `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" opacity="${opacity.toFixed(2)}"/>`; };
  h.spin = (poly, [cx, cy], a) => poly.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
  /** Arka yarısı kalan boru: kesik yüz izleyiciye (+y) bakar. */
  h.half = (x, r1, r0, z0, z1, style) => {
    const arc = (r) => Array.from({ length: 19 }, (_, i) => [x + r * Math.cos(Math.PI + (i / 18) * Math.PI), r * Math.sin(Math.PI + (i / 18) * Math.PI)]);
    return h.up([...arc(r1), ...arc(r0).reverse()], z0, z1, style);
  };
  return h;
}
