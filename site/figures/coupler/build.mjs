// Fig 4 · Vagon bağlantısı: the facing ends of two 250 cars. The left car carries a drop ring hinged under its rear
// beam, the right car a short fixed hook under its front beam. The right car rolls in: the ring rides up the hook's
// ramp and drops behind the tooth; then the four-core TrenBus jumper is plugged into the end-wall sockets. Uncoupling:
// the ring is lifted by hand and the cars part. The near half of each deck by the beam is cut away so the parts show.
// Units are millimetres (docs/standart.md §2, cad/params.json); x along the track, y across (+y toward the viewer),
// z up from the rail top. The left car's beam face is x = −20, the right car's x = +20 when coupled (40 mm apart).
import * as k from "../../anatomy/kit/iso-kit.mjs";
import * as G from "../../anatomy/kit/lathe.mjs";
import * as A from "../../anatomy/kit/audit.mjs";
import { scene, writePages } from "../common.mjs";
import { rtSpokes, rtPrism } from "../runtime.mjs";

const W = 640;
const H = 420;

const GAP = 40; // beam faces apart when coupled (cpl_gap)
const REF_IN = 38; // where the deck cut and the bogie sit, inside the beam face
const DMAX = 34; // how far the right car starts out
const DMIN = -4; // pushed in: the ring bar rests on the hook collar (cpl_collar_u)
const AXLE = 21; // axle centre above rail top
const Z = (a) => a + AXLE; // a height from params (axle frame) on the rail-top frame
const DECK = { z0: Z(26), z1: Z(29) };
const BEAM = { t: 4, z0: Z(15), z1: DECK.z1 };
// hook (cad coupler_hook): u outward from the right car's beam face, z from params (axle frame)
const HOOK = { w: 8, zb: 7, z: 11, toothU: 12, toothH: 4, toothTop: 2, tip: 22, tipDrop: 2.5, collarU: 5, collarTop: 20, in: 15, screwIn: 11 };
const HOOK_PROFILE = [[-HOOK.in, HOOK.zb], [HOOK.tip, HOOK.zb], [HOOK.tip, HOOK.z - HOOK.tipDrop], [HOOK.toothU + HOOK.toothTop, HOOK.z + HOOK.toothH], [HOOK.toothU, HOOK.z + HOOK.toothH], [HOOK.toothU, HOOK.z], [HOOK.collarU, HOOK.z], [HOOK.collarU, HOOK.collarTop], [0, HOOK.collarTop], [0, 15], [-HOOK.in, 15]];
// ring (cad coupler_ring): u outward from the left car's beam face; hinge pin at u = -8, z = 14
const RING = { t: 3, z: 11, yi: 15, ro: 18, inner: GAP - HOOK.toothU, bar: 3, ch: 4, tongue: 3.5, neck: 10, tail: 14, pinU: -8, pinZ: 14, blockH: 6 };
const EAR = { yi: 4, yo: 7, in: 14.8, out: 3.5, z0: Z(9) };
const BODY = { half: 40, z0: DECK.z1, z1: Z(70) };
const SOCK = { half: 6.2, z: Z(42), h: 3.1 };
const BUF = { y: 38, z: Z(20), stock: 4, head: 6, len: 8, headT: 2 };
const WHEEL = { x: 75 - 24, r: 21, flange: 23.5, back: 20, width: 7.5 };
const NOTCH = 4; // rear beam notch half width round the ring tongue
const NOTCH_TOP = Z(21);
const FADE = 118;

const LEFT = { beam: -GAP / 2, ref: -GAP / 2 - REF_IN };
const RIGHT = { beam: GAP / 2, ref: GAP / 2 + REF_IN };

const fitPoints = [];
for (const x of [-FADE + 12, FADE + DMAX - 12]) for (const y of [-45, 45]) for (const z of [0, BODY.z1]) fitPoints.push([x, y, z]);
const P = k.fitProjection(fitPoints, W, H, { pad: 14, azimuth: Number(process.env.AZ ?? 66), elevation: Number(process.env.EL ?? 12) });
const Sc = scene(P);
const { R, at, S, Ln, Dots } = Sc;
const path3 = (points, closed = false) => k.pathOf(points.map(at), closed);
const rectOnX = (x, y0, y1, z0, z1, r) => path3(k.roundedPlan({ x: y0, y: z0, w: y1 - y0, d: z1 - z0, r }, 4).map(([y, z]) => [x, y, z]), true);
const circleOnY = (y, cx, cz, r, n = 48) => path3(Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), y, cz + r * Math.sin((i / n) * 2 * Math.PI)]), true);
const alongY = (o, s = 1) => G.frameOf(o, [0, s, 0], [1, 0, 0], [0, 0, 1]);
const alongX = (o, s = 1) => G.frameOf(o, [s, 0, 0], [0, s, 0], [0, 0, 1]);
const alongZ = (o) => G.frameOf(o, [0, 0, 1], [1, 0, 0], [0, 1, 0]);

let piece = "left";
const move = () => (piece === "right" ? [DMAX, 0, 0] : [0, 0, 0]);
function put(name, ref, svg, shapes, bias = 0) {
  R.put({ name: R.nameFor(name), at: ref, bias, svg, shapes, piece, move: move() });
}
function box(name, [x0, y0, z0], [x1, y1, z1], style = {}, { r = 0.6, steps = 3, bevel = 0, extra = "", inner = "", bias = 0, meta = {}, wrap = (s) => s } = {}) {
  const plan = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), d: Math.abs(y1 - y0), r };
  const shape = R.solid(A.slab(plan, z0, z1 - z0, { name, ...meta }, steps));
  put(name, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], wrap(S(k.slabOf(plan, z0, z1 - z0, P, steps, bevel), { tone: "mid", ...style, inner }) + extra), [shape], bias);
  return shape;
}
function turned(name, F, profile, style = {}, { extra = "", bias = 0, bevel = 0, meta = {}, wrap = (s) => s } = {}) {
  const paths = G.solidOf(profile, F, P, { bevel });
  const mid = (profile[0][0] + profile[profile.length - 1][0]) / 2;
  const shape = R.solid(A.solid(F, profile, { name, ...meta }));
  put(name, G.add3(F.o, G.mul3(F.a, mid)), wrap(S(paths, { tone: "mid", ...style }) + extra), [shape], bias);
}
const disc = (name, F, s0, s1, r, style = {}, opts = {}) => turned(name, F, [[s0, r], [s1, r]], style, opts);

// fades: decks and bodies run out to the far ends
const defs = [];
function fade(id, x0, x1) {
  const a = at([x0, 0, 40]);
  const b = at([x1, 0, 40]);
  defs.push(
    `<linearGradient id="${id}-g" gradientUnits="userSpaceOnUse" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="${W + 400}" height="${H + 400}"><rect x="-200" y="-200" width="${W + 400}" height="${H + 400}" fill="url(#${id}-g)"/></mask>`,
  );
}
fade("vb-fade-l", -FADE + 34, -FADE);
fade("vb-fade-r", FADE - 34, FADE);
const masked = (id) => (svg) => `<g mask="url(#${id})">${svg}</g>`;

// ── track (static) ──
const RAIL = { h: 8, head: 5, headH: 2.5, web: 3, foot: 9 };
const TIE = { t: 5, len: 66, w: 8, pitch: 20 };
const ties = [];
for (let x = -FADE; x <= FADE + DMAX; x += TIE.pitch) ties.push(S(k.slabOf({ x: x - TIE.w / 2, y: -TIE.len / 2, w: TIE.w, d: TIE.len, r: 0.6 }, -RAIL.h - TIE.t, TIE.t, P, 3, 0.4), { tone: "lo" }));
const railY = 22.5 + RAIL.head / 2;
function railPoly(yc) {
  const f = RAIL.foot / 2, wb = RAIL.web / 2, h = RAIL.head / 2, z0 = -RAIL.h, zh = -RAIL.headH;
  return [[yc - f, z0], [yc + f, z0], [yc + f, z0 + 1.6], [yc + wb, z0 + 2.8], [yc + wb, zh], [yc + h, zh], [yc + h, -0.6], [yc + h - 0.6, 0], [yc - h + 0.6, 0], [yc - h, -0.6], [yc - h, zh], [yc - wb, zh], [yc - wb, z0 + 2.8], [yc - f, z0 + 1.6]];
}
const St = scene(P);
for (const s of [-1, 1]) St.prism("rail", G.frameOf([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), railPoly(s * railY), -FADE, FADE + DMAX, { tone: "mid" });
const track = `<g mask="url(#vb-track)">${ties.join("")}${St.finish()}</g>`;
{
  const a = at([-FADE, 0, 0]);
  const b = at([FADE + DMAX, 0, 0]);
  defs.push(
    `<linearGradient id="vb-track-g" gradientUnits="userSpaceOnUse" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".1" stop-color="#fff" stop-opacity="1"/><stop offset=".9" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<mask id="vb-track" maskUnits="userSpaceOnUse" x="-200" y="-200" width="${W + 400}" height="${H + 400}"><rect x="-200" y="-200" width="${W + 400}" height="${H + 400}" fill="url(#vb-track-g)"/></mask>`,
  );
}
for (const s of [-1, 1]) R.solid(A.prism(G.frameOf([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), railPoly(s * railY), -FADE, FADE + DMAX, { name: "stand.rail", ground: true }));

// ── one car end: σ = +1 left car (body on −x), −1 right car (body on +x, built coupled, moved by DMAX) ──
const wheelSlots = [];
function carEnd(σ) {
  piece = σ > 0 ? "left" : "right";
  const tag = σ > 0 ? "L" : "R";
  const face = σ > 0 ? LEFT.beam : RIGHT.beam;
  const pivot = σ > 0 ? LEFT.ref : RIGHT.ref;
  const far = -σ * FADE;
  const x = (a, b) => [Math.min(a, b), Math.max(a, b)];
  const wrap = masked(σ > 0 ? "vb-fade-l" : "vb-fade-r");
  const inner = face - σ * BEAM.t; // beam back face

  // deck: far half runs to the fade, near half stops short of the beam so the hook and the ring show
  const [dx0, dx1] = x(far, inner);
  box(`deck${tag}.far`, [dx0, -45, DECK.z0], [dx1, 0, DECK.z1], {}, { r: 0.8, bevel: 0.4, wrap, extra: Dots(Array.from({ length: 9 }, (_, i) => at([inner - σ * (6 + i * 10), -42, DECK.z1])), { size: 0.4, tone: "mid" }) });
  const cut = pivot - σ * 12;
  const [nx0, nx1] = x(far, cut);
  box(`deck${tag}.near`, [nx0, 0, DECK.z0], [nx1, 45, DECK.z1], {}, { r: 0.8, bevel: 0.4, wrap, extra: Dots(Array.from({ length: 6 }, (_, i) => at([cut - σ * (6 + i * 10), 42, DECK.z1])), { size: 0.4, tone: "mid" }) });
  const [vx0, vx1] = x(far, cut);
  box(`valance${tag}`, [vx0, 43, DECK.z0 - 6], [vx1, 45, DECK.z0], {}, { r: 0.3, steps: 2, wrap });

  // end beam; the left (rear) beam has a notch for the ring tongue
  const [bx0, bx1] = x(face, inner);
  if (σ > 0) {
    for (const [y0, y1] of [[-45, -NOTCH], [NOTCH, 45]]) box(`beam${tag}`, [bx0, y0, BEAM.z0], [bx1, y1, BEAM.z1], { className: "rt-red" }, { r: 0.5, bevel: 0.3 });
    box(`beam${tag}.top`, [bx0, -NOTCH, NOTCH_TOP], [bx1, NOTCH, BEAM.z1], { className: "rt-red" }, { r: 0.3, steps: 2 });
  } else box(`beam${tag}`, [bx0, -45, BEAM.z0], [bx1, 45, BEAM.z1], { className: "rt-red" }, { r: 0.5, bevel: 0.3 });
  for (const y of [-BUF.y, BUF.y]) {
    const F = alongX([face, y, BUF.z], -σ);
    disc(`buffer${tag}.stock`, F, 0, BUF.len - BUF.headT, BUF.stock, {}, {});
    disc(`buffer${tag}.head`, F, BUF.len - BUF.headT, BUF.len, BUF.head, {}, { bevel: 0.3 });
  }

  // body end wall with the TrenBus socket
  const bodyEnd = face - σ * 9;
  const [ex0, ex1] = x(far, bodyEnd);
  const socket = `<path class="rt-hole" d="${rectOnX(bodyEnd, -SOCK.half, SOCK.half, SOCK.z - SOCK.h, SOCK.z + SOCK.h, 0.8)}"/>` +
    `<g data-part="sock-${tag}">${Dots([-4.5, -1.5, 1.5, 4.5].map((y) => at([bodyEnd, y, SOCK.z])), { size: 0.5, tone: "lo" })}</g>` +
    Ln(rectOnX(bodyEnd, -SOCK.half - 1.6, SOCK.half + 1.6, SOCK.z - SOCK.h - 1.6, SOCK.z + SOCK.h + 1.6, 1.2), { tone: "mid" });
  box(`body${tag}`, [ex0, -BODY.half, BODY.z0], [ex1, BODY.half, BODY.z1], {}, {
    r: 1.6,
    bevel: 0.5,
    wrap,
    inner: Ln(k.sideSeam({ x: ex0, y: -BODY.half, w: ex1 - ex0, d: BODY.half * 2, r: 1.6 }, BODY.z0 + 4, P, 3), { tone: "faint" }),
    extra: (σ > 0 ? socket : "") + Dots(Array.from({ length: 8 }, (_, i) => at([bodyEnd - σ * (4 + i * 9), BODY.half, BODY.z1 - 4])), { size: 0.4, tone: "mid" }),
  });
  if (σ < 0) {
    // the right car's socket faces −x, away from the viewer: drawn as an outline on the near side via a small plate
    box(`sockR.plate`, [bodyEnd - 0.6, -SOCK.half - 1.6, SOCK.z - SOCK.h - 1.6], [bodyEnd, SOCK.half + 1.6, SOCK.z + SOCK.h + 1.6], { tone: "lo" }, { r: 0.6, steps: 2 });
  }

  // bogie under the end (one axle shown) with its wheel on the near side
  const wx = pivot - σ * 13;
  box(`bogie${tag}`, [Math.min(wx - 26, wx + 26), 13, Z(-9)], [Math.max(wx - 26, wx + 26), 19, Z(11)], {}, { r: 2, bevel: 0.4, wrap });
  const flange = [[WHEEL.back, WHEEL.flange - 0.7], [WHEEL.back + 0.5, WHEEL.flange], [WHEEL.back + 1.2, WHEEL.flange], [WHEEL.back + 1.8, WHEEL.r + 0.3]];
  const tread = [[WHEEL.back + 1.8, WHEEL.r], [WHEEL.back + WHEEL.width, WHEEL.r - 0.3]];
  const F = alongY([wx, 0, AXLE], 1);
  const slot = `spokes-${tag}`;
  turned(`wheel${tag}.flange`, F, flange, { className: "rt-red" }, { wrap });
  turned(`wheel${tag}.tread`, F, tread, { className: "rt-red" }, { wrap, extra: Ln(circleOnY(WHEEL.back + WHEEL.width, wx, AXLE, WHEEL.r - 3.6) + circleOnY(WHEEL.back + WHEEL.width, wx, AXLE, 6), { tone: "lo" }) + `<g data-part="${slot}"></g>` + Dots([at([wx, WHEEL.back + WHEEL.width, AXLE])], { size: 0.5, tone: "hi" }) });
  wheelSlots.push({ part: slot, x: wx, moving: σ < 0 });

  if (σ > 0) {
    // ring hinge: two ears down from the deck, the pin across them
    for (const s of [-1, 1]) box(`ear${tag}`, [face - EAR.in, s > 0 ? EAR.yi : -EAR.yo, EAR.z0], [face - EAR.out, s > 0 ? EAR.yo : -EAR.yi, DECK.z0 + 0.5], {}, { r: 0.3, steps: 2, bevel: 0.2 });
    disc(`ringPin${tag}`, alongY([face + RING.pinU, -EAR.yo - 0.8, Z(RING.pinZ)], 1), 0, 2 * EAR.yo + 1.6, 1, { tone: "hi" });
  } else {
    // hook: side profile extruded across, screwed up into the boss under the deck
    const F = G.frameOf([face, -HOOK.w / 2, AXLE], [0, 1, 0], [-1, 0, 0], [0, 0, 1]);
    const hookShape = R.solid(A.prism(F, HOOK_PROFILE, 0, HOOK.w, { name: "hook" }));
    put("hook", [face - 10, 0, Z(11)], S(rtPrism(F, HOOK_PROFILE, 0, HOOK.w, P), { tone: "hi", lit: true, className: "cs-brass" }) +
      Ln(k.segment([face - HOOK.toothU, HOOK.w / 2, Z(HOOK.z)], [face - HOOK.toothU, HOOK.w / 2, Z(HOOK.z + HOOK.toothH)], P), { tone: "lo" }), [hookShape], 0.1);
    disc(`hookBoss${tag}`, alongZ([face + HOOK.screwIn, 0, 0]), Z(15), DECK.z0 + 0.5, 3.5, {}, { bevel: 0.3 });
  }
}
carEnd(1);
carEnd(-1);

// ── the left car's drop ring: drawn live (it rides up the hook's ramp and drops behind the tooth) ──
const RING_PIECES = [
  { poly: [[-RING.tail, -RING.tongue], [RING.neck, -RING.tongue], [RING.neck, RING.tongue], [-RING.tail, RING.tongue]], s0: -RING.t, s1: 0 },
  { poly: [[-RING.tail, -RING.tongue], [-4.5, -RING.tongue], [-4.5, RING.tongue], [-RING.tail, RING.tongue]], s0: -RING.t, s1: RING.blockH - RING.t },
  { poly: [[RING.neck, -RING.ro], [RING.neck + 3, -RING.ro], [RING.neck + 3, RING.ro], [RING.neck, RING.ro]], s0: -RING.t, s1: 0 },
  ...[-1, 1].map((s) => ({ poly: [[RING.neck + 3, s * RING.yi], [RING.inner + RING.bar - RING.ch, s * RING.yi], [RING.inner + RING.bar - RING.ch, s * RING.ro], [RING.neck + 3, s * RING.ro]], s0: -RING.t, s1: 0 })),
  { poly: [[RING.inner, -RING.yi], [RING.inner + RING.bar, -(RING.ro - RING.ch)], [RING.inner + RING.bar, RING.ro - RING.ch], [RING.inner, RING.yi], [RING.inner + RING.bar - RING.ch, RING.ro], [RING.inner + RING.bar - RING.ch, -RING.ro]].filter((_, i) => i !== 4 && i !== 5).concat([]), s0: -RING.t, s1: 0 },
];
// the cross bar with its chamfered corners as one convex outline
RING_PIECES[RING_PIECES.length - 1].poly = [[RING.inner, -RING.yi], [RING.inner + RING.bar - RING.ch, -RING.ro], [RING.inner + RING.bar - RING.ch + 1, -RING.ro], [RING.inner + RING.bar, -(RING.ro - RING.ch)], [RING.inner + RING.bar, RING.ro - RING.ch], [RING.inner + RING.bar - RING.ch + 1, RING.ro], [RING.inner + RING.bar - RING.ch, RING.ro], [RING.inner, RING.yi]];
const ringPin = [LEFT.beam + RING.pinU, 0, Z(RING.pinZ)];
const ringFrame = (φ) => ({ o: ringPin, a: [-Math.sin(φ), 0, Math.cos(φ)], u: [Math.cos(φ), 0, Math.sin(φ)], v: [0, 1, 0] });
const ringShapes = RING_PIECES.map((p, i) => R.solid(A.prism(G.frameOf(ringPin, [0, 0, 1], [1, 0, 0], [0, 1, 0]), p.poly.map(([u, y]) => [u - RING.pinU, y]), p.s0, p.s1, { name: `ring${i}` })));
R.put({ name: "ring", at: [LEFT.beam + 14, 0, Z(12.5)], bias: 0.2, svg: `<g data-part="ring"></g>`, shapes: ringShapes, piece: "left", move: [0, 0, 0] });
A.settle(R, P);
R.items.sort((a, b) => a.key - b.key);
const items = R.items.map((item) => `<g class="it" data-name="${item.name}"${item.piece === "right" ? " data-right" : ""}>${item.svg}</g>`).join("");
const DATA = { P, DMAX, DMIN, RING, HOOK, pieces: RING_PIECES.map((p) => ({ poly: p.poly.map(([u, y]) => [u - RING.pinU, y]), s0: p.s0, s1: p.s1 })), pin: ringPin, AXLE, leftBeam: LEFT.beam, rightBeam: RIGHT.beam, wheels: wheelSlots, OUT: WHEEL.back + WHEEL.width, WR: WHEEL.r, SOCK, plugL: LEFT.beam - 9, plugR: RIGHT.beam + 9 };

const svg = k.figureSvg({
  width: W,
  height: H,
  label: "İki 250 vagonun birbirine bakan uçları. Soldaki vagonun arka kirişinin altında menteşeli bir halka, sağdakinin ön kirişinin altında kısa bir kanca var. Sağdaki vagon itilince halka kancanın rampasına biner ve dişin arkasına düşer; sonra iki alın duvarındaki 4 pinli yuvalara ara kablo takılır ve hat açılır. Ayırmak için halka kaldırılır.",
  body: [`<defs>${defs.join("")}</defs>`, track, `<g data-part="items">${items}</g>`, `<g data-part="jumper"></g>`],
});

const live = `
const D = ${JSON.stringify(DATA)};
const P = D.P;
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const sr = document.querySelector("[data-status]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const part = (name) => svg.querySelector('[data-part="' + name + '"]');
const moving = [...svg.querySelectorAll('[data-part="items"] > [data-right]')];
const ringEl = part("ring"), jumper = part("jumper");
const spokes = D.wheels.map((w) => ({ el: part(w.part), x: w.x, moving: w.moving }));
const fmt = (v, d = 1) => v.toFixed(d).replace(".", ",");
// gap: how far the right car is from coupled (0 = ring bar against the tooth back, negative = pushed onto the collar)
// lift: hand lift of the ring (0..1); coupled: the ring has dropped behind the tooth
let gap = D.DMAX, target = D.DMAX, lift = 0, liftTarget = 0, coupled = false, plug = 0, auto = !still.matches, since = 0, frame = 0, last = 0, visible = false, said = "";
const R0 = D.RING, H = D.HOOK;
const barU = R0.inner, pinU = R0.pinU, pinZ = R0.pinZ;
// hook top (axle frame z) at a distance w outward from the right car's beam face
function hookTop(w) {
  if (w < H.collarU) return H.collarTop;
  if (w < H.toothU) return H.z;
  if (w <= H.toothU + H.toothTop) return H.z + H.toothH;
  if (w <= H.tip) return H.z + H.toothH - (H.toothH + H.tipDrop) * (w - H.toothU - H.toothTop) / (H.tip - H.toothU - H.toothTop);
  return -99;
}
// smallest ring angle (up, radians) so the ring's underside clears the hook under its cross bar
function rampAngle(g) {
  const off = 40 + g; // left beam face → right beam face
  let need = 0;
  for (let u = barU - 0.5; u <= barU + R0.bar + 0.01; u += 0.25) {
    const w = off - u; // hook coordinate below this ring point (ring lying flat)
    const top = hookTop(w);
    if (top < -50) continue;
    const r = u - pinU; // distance from the pin
    const dz = top - (pinZ - 3); // ring underside sits 3 below the pin axis
    if (dz > 0) need = Math.max(need, Math.asin(Math.min(1, dz / r)));
  }
  return need;
}
const hold = () => Math.asin((H.z + H.toothH + 0.6 - (pinZ - 3)) / (barU - pinU)); // over the tooth
function phase() {
  if (lift > 0.5) return "halka kalkık";
  if (coupled && plug > 0.98) return "bağlı · hat açık";
  if (coupled) return "bağlı";
  if (gap < 12) return "halka rampada";
  return "ayrık";
}
function ringSvg(φ) {
  const F = { o: D.pin, a: [-Math.sin(φ), 0, Math.cos(φ)], u: [Math.cos(φ), 0, Math.sin(φ)], v: [0, 1, 0] };
  return D.pieces.map((p) => solidSvg(rtPrism(F, p.poly, p.s0, p.s1, P), { tone: "hi", lit: true })).join("");
}
function jumperSvg() {
  if (plug < 0.01) return "";
  const xL = D.plugL - 3, xR = D.plugR + 3 + gap, z = D.SOCK.z, sag = 14 + 6 * (1 - plug);
  const pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([xL + (xR - xL) * t, 3, z - sag * Math.sin(Math.PI * t)]); }
  const line = '<path class="vb-jumper" d="' + pathOf(pts.map((p) => iso(p, P))) + '" style="opacity:' + plug.toFixed(2) + '"/>';
  const plugs = solidSvg(slabOf({ x: D.plugL - 6, y: -6, w: 6, d: 12, r: 1 }, z - 3.5, 7, P, 2, 0.3), { tone: "hi" }) +
    solidSvg(slabOf({ x: D.plugR + gap, y: -6, w: 6, d: 12, r: 1 }, z - 3.5, 7, P, 2, 0.3), { tone: "hi" });
  return '<g style="opacity:' + plug.toFixed(2) + '">' + plugs + line + '</g>';
}
function ringAngle() {
  const ramp = rampAngle(gap);
  const hand = lift * (hold() + 0.12);
  return Math.max(ramp, hand);
}
function draw() {
  const t = translateAlong(P, [gap, 0, 0]);
  for (const el of moving) el.setAttribute("transform", t);
  ringEl.innerHTML = ringSvg(ringAngle());
  jumper.innerHTML = jumperSvg();
  for (const s of spokes) s.el.innerHTML = lineSvg(rtSpokes([s.x, 0, D.AXLE], D.OUT, 6, D.WR - 3.6, 6, (s.moving ? -gap : 0) / D.WR, P), { tone: "lo" });
  part("sock-L").setAttribute("data-on", plug > 0.98 ? "" : null);
  const ph = phase();
  const text = fmt(Math.max(0, gap)) + " mm · " + ph + (plug > 0.98 ? " · BAT+ CAN-H CAN-L GND" : "");
  if (readout.textContent !== text) readout.textContent = text;
  if (ph !== said) { said = ph; stage.setAttribute("aria-valuetext", ph); if (sr && document.activeElement === stage) sr.textContent = ph; }
  stage.setAttribute("aria-valuenow", Math.round(D.DMAX - Math.max(0, gap)));
}
function step(dt) {
  since += dt;
  if (auto) {
    // push in, couple, plug; then lift the ring, pull apart, lower it
    const cycle = since % 11;
    target = cycle < 3.4 ? D.DMIN : cycle < 7.6 ? 0 : D.DMAX;
    liftTarget = cycle > 7.2 && cycle < 9.4 ? 1 : 0;
    const wantPlug = cycle > 4.4 && cycle < 7.0 ? 1 : 0;
    plug += (wantPlug - plug) * (1 - Math.exp(-dt / 0.22));
  } else {
    const wantPlug = coupled && lift < 0.1 ? 1 : 0;
    plug += (wantPlug - plug) * (1 - Math.exp(-dt / 0.25));
  }
  lift += (liftTarget - lift) * (1 - Math.exp(-dt / 0.2));
  // coupled: the ring sits behind the tooth and the car can't be pulled away until the ring is lifted
  let want = target;
  if (coupled && lift < 0.5) want = Math.min(want, 0);
  gap += (want - gap) * (1 - Math.exp(-dt / 0.35));
  if (Math.abs(gap - want) < 0.02) gap = want;
  gap = Math.max(D.DMIN, gap);
  if (!coupled && gap < 0.3 && rampAngle(gap) < 0.01 && lift < 0.5) coupled = true;
  if (coupled && (lift > 0.5 && gap > 1)) coupled = false;
  if (coupled && lift > 0.5 && target > 0.5) coupled = false;
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  step(dt);
  draw();
  const settled = !auto && Math.abs(gap - (coupled && lift < 0.5 ? Math.min(target, 0) : target)) < 0.02 && Math.abs(lift - liftTarget) < 0.002 && (plug < 0.002 || plug > 0.998);
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
let idle = 0;
const take = () => { auto = false; clearTimeout(idle); idle = setTimeout(() => { auto = !still.matches; since = 0; run(); }, 6000); };
const steer = (v) => { take(); if (coupled && v > 0.5) liftTarget = 1; else if (v <= 0.5) liftTarget = 0; target = Math.max(D.DMIN, Math.min(D.DMAX, v)); run(); };
const fromPointer = (e) => { const r = stage.getBoundingClientRect(); return D.DMIN + (D.DMAX - D.DMIN) * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width * 1.4 - 0.2)); };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType !== "mouse") steer(fromPointer(e)); });
stage.addEventListener("pointerdown", (e) => steer(fromPointer(e)));
stage.addEventListener("keydown", (e) => {
  const big = e.shiftKey ? 10 : 2;
  if (e.key === "ArrowLeft") steer(target - big);
  else if (e.key === "ArrowRight") steer(target + big);
  else if (e.key === "End" || e.key === "Enter") steer(D.DMIN);
  else if (e.key === "Home") steer(D.DMAX);
  else if (e.key === " ") steer(target > 0 ? D.DMIN : D.DMAX);
  else return;
  e.preventDefault();
});
stage.addEventListener("focus", () => { if (sr) sr.textContent = said; });
if (still.matches) { auto = false; gap = 0; target = 0; coupled = true; plug = 1; }
{
  // ?state=apart|ramp|lift|coupled freezes one moment (for review shots)
  const st = new URLSearchParams(location.search).get("state");
  if (st) {
    auto = false;
    if (st === "apart") { gap = target = D.DMAX; coupled = false; plug = 0; }
    if (st === "ramp") { gap = target = 6; coupled = false; plug = 0; }
    if (st === "lift") { gap = target = 0; coupled = true; lift = liftTarget = 1; plug = 0; }
    if (st === "coupled") { gap = target = 0; coupled = true; plug = 1; }
  }
}
draw();
`;

const style = `<style>
.vb-jumper{fill:none;stroke:var(--vb-cable);stroke-width:2.2px;stroke-linecap:round;vector-effect:non-scaling-stroke}
.iso{--vb-cable:#e9b824}.iso[data-theme="light"]{--vb-cable:#b07c10}
[data-part="sock-L"][data-on] circle{fill:var(--vb-cable);opacity:1}
</style>`;

const body =
  style +
  k.plateHtml({
    fig: "Şekil 4",
    title: "Vagon bağlantısı · kanca, halka + ara kablo",
    hint: "Sürükle ya da ← → : vagonu yaklaştır",
    readout: `${DMAX},0 mm · ayrık`,
    keys: [
      { mark: "lit", label: "Önde kanca (kirişten 22 mm), arkada Ø2 pimde dönen düşen halka (iç 30 mm)" },
      { mark: "raised", label: "Halka rampaya biner, 4 mm dişin arkasına düşer; ayırmak için elle kaldırılır" },
      { mark: "edge", label: "Alın duvarında 4 pinli TrenBus yuvası; ara kablo BAT+, CAN-H, CAN-L, GND taşır" },
      { mark: "red", label: "Tampon kirişi ve boji tekerleği, Ø42" },
    ],
    caption:
      "Tasarım önerisi, basılmış ya da denenmiş bir parça değil. Her 250 vagonun önünde kirişin altında sabit bir kanca, arkasında iki kulak arasında Ø2 pimde dönen bir halka vardır (tenderin arkasında da). Arkadaki vagon itilince öndekinin halkası kancanın rampasına biner ve dişin arkasına kendi ağırlığıyla düşer; çekmede halka dişe, itmede kancanın yakasına dayanır. Ayırmak için halka parmakla kaldırılır. Güç ve veri ayrı: iki alın duvarındaki 4 pinli yuvaya 80 mm'lik ara kablo elle takılır. R750 virajında araçlar arası açı ≈ 22°; halka geniş olduğu için kanca içinde yana kayar, tampon başları arasında ≈ 8 mm kalır (düzlemsel hesap). Vagonların yakın yarısı kiriş arkasında kesik çizildi.",
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Vagon bağlantısı. Sol ok sağdaki vagonu yaklaştırır, sağ ok uzaklaştırır; Shift ile 10 mm. End ya da Enter iterek bağlar, Home halkayı kaldırıp ayırır." aria-valuemin="0" aria-valuemax="${DMAX}" aria-valuenow="0">${svg}<span class="iso-sr" role="status" aria-live="polite" data-status></span></div>`,
  });

writePages("coupler", { title: "Vagon bağlantısı", body, live });
console.log(`${R.items.length} items · ${R.solids.length} solids`);
A.auditOrExit(R, P, { apart: true });
