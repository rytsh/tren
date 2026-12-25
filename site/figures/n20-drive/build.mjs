// Fig 1 · N20 tahriki: cad/n20.py bojisi, dişli tarafından bakış (gerçek parçanın 180° dönmüş hali).
// World units are millimetres from cad/params.json; x along the track (forward +x), y across, z up, plate top z = 0.
import * as k from "../../anatomy/kit/iso-kit.mjs";
import * as G from "../../anatomy/kit/lathe.mjs";
import * as A from "../../anatomy/kit/audit.mjs";
import { scene, basePlate, writePages } from "../common.mjs";
import { rtPrism, rtGear, rtSpokes } from "../runtime.mjs";

const W = 640;
const H = 420;

// Track (cad: track)
const TIE = { len: 66, w: 8, t: 5, pitch: 20 };
const RAIL = { h: 8, head: 5, headH: 2.5, web: 3, foot: 9, gauge: 45 };
const RAIL_TOP = TIE.t + RAIL.h; // 13
const RAIL_Y = RAIL.gauge / 2 + RAIL.head / 2; // 25, rail centreline
const TRACK_X = 88;

// Wheels and axles (cad: wheel, axle)
const WHEEL_R = 21; // tread Ø42 at the flange root
const FLANGE_R = WHEEL_R + 2.5;
const BACK = 20; // back-to-back 40
const FLANGE_T = 1.8;
const WIDTH = 7.5;
const TAPER = 0.05; // 1:20
const AXLE_Z = RAIL_TOP + WHEEL_R; // 34
const AXLE_X = [-26, 26]; // wheelbase 52
const AXLE_R = 2;
const BEARING = { r: 4.5, rIn: 2 };

// Frame (cad: frame)
const PLATE = { len: 110, t: 6, above: 12, below: 10 };
const PLATE_IN = 13; // inner face, plates outer faces at ±19, 1 mm from the wheel backs
const PLATE_OUT = PLATE_IN + PLATE.t;
const PZ0 = AXLE_Z - PLATE.below; // 24
const PZ1 = AXLE_Z + PLATE.above; // 46
const XM = 49;

// Drive (cad/n20.py): transverse N20 between the axles, 20:20 spur pair on the near side
const TEETH = 20;
const GEAR = { tip: 11, root: 8.8, w: 3.2, y0: 9.4, y1: 12.6 };
const MOTOR_X = AXLE_X[0] + 20.15;
const FACE_Y = 8.8;

const PLAN = { x: -100, y: -48, w: 200, d: 96, r: 9 };
const P = k.fitProjection(
  [...k.boxCorners(PLAN, -15, 0), [-55, -19, AXLE_Z + 26], [65, 27.5, AXLE_Z + FLANGE_R], [-65, 27.5, AXLE_Z + FLANGE_R]],
  W,
  H,
  { pad: 22, azimuth: Number(process.env.AZ ?? 55), elevation: Number(process.env.EL ?? 58) },
);
const Sc = scene(P);
const { R, at, S, Ln, Dots, box, prism, turned, disc, cable, put, record } = Sc;
const path3 = (points, closed = false) => k.pathOf(points.map(at), closed);
const circleOnX = (x, cy, cz, r, n = 40) => path3(Array.from({ length: n }, (_, i) => [x, cy + r * Math.cos((i / n) * 2 * Math.PI), cz + r * Math.sin((i / n) * 2 * Math.PI)]), true);
const circleOnY = (y, cx, cz, r, n = 48) => path3(Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), y, cz + r * Math.sin((i / n) * 2 * Math.PI)]), true);
const alongX = (o) => G.frameOf(o, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
const alongY = (o, sign = 1) => G.frameOf(o, [0, sign, 0], [1, 0, 0], [0, 0, 1]);

// ── base and track (static, below everything) ──
const back = [];
const RULER = { x: -84, y: 35, w: 100, d: 6, r: 1 };
const LABEL = { x: 44, y: 29, w: 38, d: 12, r: 1.2 };
back.push(basePlate(P, PLAN, { ruler: RULER, label: LABEL }));
record(A.slab(PLAN, -10, 10, { name: "stand.plate", ground: true }, 8));

const tieSvg = [];
for (let x = -TRACK_X - 20; x <= TRACK_X + 20; x += TIE.pitch) {
  const plan = { x: x - TIE.w / 2, y: -TIE.len / 2, w: TIE.w, d: TIE.len, r: 0.8 };
  tieSvg.push(S(k.slabOf(plan, 0, TIE.t, P, 3, 0.5), { tone: "lo" }));
  if (Math.abs(x) <= TRACK_X) record(A.slab(plan, 0, TIE.t, { name: "stand.tie" }, 3));
}
const fadeA = at([-TRACK_X + 2, 0, 0]);
const fadeB = at([TRACK_X - 2, 0, 0]);
back.push(
  `<defs><linearGradient id="nd-fade" gradientUnits="userSpaceOnUse" x1="${fadeA[0].toFixed(1)}" y1="${fadeA[1].toFixed(1)}" x2="${fadeB[0].toFixed(1)}" y2="${fadeB[1].toFixed(1)}">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".1" stop-color="#fff" stop-opacity="1"/><stop offset=".9" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="nd-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect x="0" y="0" width="${W}" height="${H}" fill="url(#nd-fade)"/></mask></defs>`,
  `<g mask="url(#nd-mask)"><g data-part="ties">${tieSvg.join("")}</g></g>`,
);

function railPoly(yc) {
  const f = RAIL.foot / 2, wb = RAIL.web / 2, h = RAIL.head / 2, c = 0.6;
  const z0 = TIE.t, zf = z0 + 1.6, zh = RAIL_TOP - RAIL.headH;
  return [[yc - f, z0], [yc + f, z0], [yc + f, zf], [yc + wb, zf + 1.2], [yc + wb, zh], [yc + h, zh], [yc + h, RAIL_TOP - c], [yc + h - c, RAIL_TOP], [yc - h + c, RAIL_TOP], [yc - h, RAIL_TOP - c], [yc - h, zh], [yc - wb, zh], [yc - wb, zf + 1.2], [yc - f, zf]];
}
const XF = alongX([0, 0, 0]);
for (const sign of [-1, 1]) prism(`rail${sign > 0 ? ".near" : ".far"}`, XF, railPoly(sign * RAIL_Y), -TRACK_X, TRACK_X, { tone: "mid" }, { meta: { ground: true } });

// ── frame ──
const YF = G.frameOf([0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
const roundRect = (x0, x1, z0, z1, r, n = 4) => {
  const pts = [];
  const corner = (cx, cz, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
  corner(x1 - r, z0 + r, -Math.PI / 2); corner(x1 - r, z1 - r, 0); corner(x0 + r, z1 - r, Math.PI / 2); corner(x0 + r, z0 + r, Math.PI);
  return pts;
};
const farPlate = prism("frame.far", YF, roundRect(-PLATE.len / 2, PLATE.len / 2, PZ0, PZ1, 2), -PLATE_OUT, -PLATE_IN, { tone: "mid" }, {
  inner: Ln(AXLE_X.map((x) => circleOnY(-PLATE_IN, x, AXLE_Z, BEARING.r) + circleOnY(-PLATE_IN, x, AXLE_Z, 3.3)).join(""), { tone: "lo" }),
});

// The near plate is cut away above the axle bosses, so the drive shows; a post under the bulkhead stays.
function nearOutline() {
  const half = PLATE.len / 2, pts = [[-half, PZ0], [half, PZ0], [half, 31]];
  for (const x of [AXLE_X[1], AXLE_X[0]]) pts.push([x + 12, 31], [x + 12, 27], [x - 12, 27], [x - 12, 31]);
  pts.push([-half, 31]);
  return pts;
}
const nearPlate = prism("frame.near", YF, nearOutline(), PLATE_IN, PLATE_OUT, { tone: "mid" });

const xms = [-XM, XM].map((x, i) => box(`frame.xm${i}`, [x - 5, -PLATE_IN, PZ0], [x + 5, PLATE_IN, PZ0 + 10], { tone: "mid" }, {
  bevel: 0.4,
  extra: i ? Ln([-6, 6].map((y) => k.ring(x, y, 1.9, PZ0 + 10, P, 16)).join(""), { tone: "lo" }) + Dots([-6, 6].map((y) => at([x, y, PZ0 + 10])), { size: 0.5, tone: "mid" }) : "",
}));
for (const x of [-XM, XM]) {
  disc("frame.m3", alongY([x, 0, PZ0 + 4.5]), PLATE_OUT, PLATE_OUT + 1.4, 2.7, { tone: "mid" }, { extra: Ln(circleOnY(PLATE_OUT + 1.4, x, PZ0 + 4.5, 1.2, 16), { tone: "lo" }) });
}
box("frame.cradle", [MOTOR_X - 12, -PLATE_IN, PZ0], [MOTOR_X + 12, 8, AXLE_Z - 5.2], { tone: "mid" }, { bevel: 0.3 });

// ── wheelsets ──
const flangeProfile = [[BACK, FLANGE_R - 0.7], [BACK + 0.5, FLANGE_R], [BACK + 1.2, FLANGE_R], [BACK + FLANGE_T, WHEEL_R + 0.3]];
const treadProfile = [[BACK + FLANGE_T, WHEEL_R], [BACK + WIDTH, WHEEL_R - (WIDTH - FLANGE_T) * TAPER]];
const OUTER = BACK + WIDTH;
const wheelSlots = [];
for (const x of AXLE_X) {
  for (const sign of [-1, 1]) {
    if (sign > 0) continue; // dişliler görünsün diye çıkarıldı
    const F = alongY([x, 0, AXLE_Z], sign);
    const name = `wheel.${x > 0 ? "front" : "rear"}.${sign > 0 ? "near" : "far"}`;
    turned(`${name}.flange`, F, flangeProfile, { tone: "mid", className: "rt-red" });
    const part = sign > 0 ? `spokes-${x > 0 ? "f" : "r"}` : null;
    const face = sign > 0
      ? Ln(circleOnY(OUTER, x, AXLE_Z, WHEEL_R - 4.3) + circleOnY(OUTER, x, AXLE_Z, 6), { tone: "lo" }) + Ln(circleOnY(OUTER, x, AXLE_Z, AXLE_R, 16), { tone: "mid" }) + `<g data-part="${part}"></g>` + Dots([at([x, OUTER, AXLE_Z])], { size: 0.5, tone: "hi" })
      : "";
    turned(`${name}.tread`, F, treadProfile, { tone: "mid", className: "rt-red" }, { extra: face });
    if (part) wheelSlots.push({ part, x });
  }
}
// The axle shows between the wheel backs and the plates and between the plates; inside the bearings and the gear it is hidden.
for (const x of AXLE_X) {
  const F = alongY([x, 0, AXLE_Z]);
  const spans = [[-BACK, -PLATE_OUT], [-PLATE_IN, 2], [GEAR.y1, BACK]];
  for (const [s0, s1] of spans) disc("axle", F, s0, s1, AXLE_R, { tone: "hi" });
}

// ── motor: gearbox, flat can, shaft (cad: 10 × 12 × 25.5, D3) ──
box("motor.can", [MOTOR_X - 6, -15.5, AXLE_Z - 5], [MOTOR_X + 6, -0.4, AXLE_Z + 5], { tone: "hi" }, { r: 2.6, steps: 5, bevel: 0.6 });
box("motor.gearbox", [MOTOR_X - 6, -0.2, AXLE_Z - 5], [MOTOR_X + 6, FACE_Y, AXLE_Z + 5], { tone: "mid", className: "rt-brass" }, { bevel: 0.2, extra: Ln([2, 4.4, 6.8].map((y) => k.segment([MOTOR_X - 6, y, AXLE_Z + 5], [MOTOR_X + 6, y, AXLE_Z + 5], P)).join(""), { tone: "mid" }) });

// ── gear train: pinion, front axle, two idlers, rear axle (rebuilt live) ──
const IDLE_Z = AXLE_Z + 12.716;
const gears = [["gear", AXLE_X[0], AXLE_Z, 20, 1], ["pinion", MOTOR_X, AXLE_Z, 20, -1], ["idler-a", 4.025, IDLE_Z, 12, 1], ["idler-b", 16.125, IDLE_Z, 12, -1], ["gear-rear", AXLE_X[1], AXLE_Z, 20, 1]]
  .map(([name, x, z, teeth, way]) => ({ name, x, z, teeth, way, tip: teeth / 2 + 1, root: teeth / 2 - 1.2, F: G.frameOf([x, 0, z], [0, 1, 0], [1, 0, 0], [0, 0, 1]) }));
// Mesh the train from the pinion outwards: a tooth of one gear faces a gap of the next.
gears[1].phase = Math.PI / 20;
gears[0].phase = 0;
for (let i = 2; i < gears.length; i++) {
  const a = gears[i - 1], b = gears[i], line = Math.atan2(b.z - a.z, b.x - a.x);
  b.phase = line + Math.PI + Math.PI / b.teeth - ((a.phase - line) * a.teeth) / b.teeth;
}
for (const [i, g] of gears.entries()) {
  const outline = rtGear(g.teeth, g.tip - 0.9, g.root, g.phase);
  const shape = record(A.prism(g.F, outline.map(([a, b]) => [a * 0.9, b * 0.9]), GEAR.y0, GEAR.y1, { name: g.name }));
  put(g.name, [g.x, GEAR.y1, g.z], `<g data-part="${g.name}" class="rt-brass"></g>`, [shape], { bias: i * 0.05 });
}

const items = Sc.finish();

const svg = k.figureSvg({
  width: W,
  height: H,
  label: "Yakın yan levhası kesilmiş motor bojisi: iki aks arasında enine duran N20 motor, milindeki dişli ön aksı doğrudan, arka aksı iki küçük ara dişliyle çevirir; öndeki iki tekerlek çıkarılmış.",
  body: [...back, items],
});

// ── live ──
const DATA = { P, GEAR, TEETH, WHEEL_R, OUTER, AXLE_Z, wheels: wheelSlots, pitch: TIE.pitch, spokeIn: 6, spokeOut: WHEEL_R - 4.3, gears, slow: 6 };
const live = `
const D = ${JSON.stringify(DATA)};
const P = D.P;
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const sr = document.querySelector("[data-status]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const part = (name) => svg.querySelector('[data-part="' + name + '"]');
const gearG = D.gears.map((g) => part(g.name)), tiesG = part("ties");
const spokes = D.wheels.map((w) => ({ el: part(w.part), x: w.x }));
const tread = Math.PI * 2 * D.WHEEL_R;
const fmt = (v, d) => v.toFixed(d).replace(".", ",");
const circleOn = (x, y, r, z) => pathOf(Array.from({ length: 40 }, (_, i) => iso([x + r * Math.cos(i / 40 * Math.PI * 2), y, z + r * Math.sin(i / 40 * Math.PI * 2)], P)), true);
let rpm = 0, target = 0, worm = 0, travelled = 0;
let frame = 0, last = 0, clock = 0, touring = !still.matches, visible = false, idle = 0, said = "";
const TOUR = [[0, 1.2], [100, 3.2], [230, 3.6], [160, 3.6], [0, 2.6]];
const tourAt = (t) => { const total = TOUR.reduce((s, [, d]) => s + d, 0); let at = t % total; for (const [v, d] of TOUR) { if (at < d) return v; at -= d; } return 0; };
function draw() {
  const angle = -worm * Math.PI * 2;
  D.gears.forEach((g, i) => {
    const turn = g.phase + g.way * angle * D.TEETH / g.teeth, y = D.GEAR.y1;
    gearG[i].innerHTML = solidSvg(rtPrism(g.F, rtGear(g.teeth, g.tip, g.root, turn), D.GEAR.y0, y, P), { tone: "mid", crease: "faint", inner: lineSvg(circleOn(g.x, y, g.teeth / 4, g.z) + circleOn(g.x, y, 1.8, g.z) + pathOf([iso([g.x, y, g.z], P), iso([g.x + g.teeth * .35 * Math.cos(turn), y, g.z + g.teeth * .35 * Math.sin(turn)], P)]), { tone: "lo" }) });
  });
  for (const s of spokes) s.el.innerHTML = lineSvg(rtSpokes([s.x, 0, D.AXLE_Z], D.OUTER, D.spokeIn, D.spokeOut, 10, angle, P), { tone: "lo" });
  tiesG.setAttribute("transform", translateAlong(P, [-(travelled % D.pitch), 0, 0]));
  const axle = rpm;
  const speed = axle / 60 * tread / 1000;
  const text = "motor mili " + Math.round(rpm) + " rpm · aks " + Math.round(axle) + " rpm · " + fmt(speed, 2) + " m/s";
  if (readout.textContent !== text) readout.textContent = text;
}
function describe() {
  const axle = Math.round(target);
  stage.setAttribute("aria-valuenow", String(Math.round(target)));
  stage.setAttribute("aria-valuetext", "Motor " + Math.round(target) + " devir/dakika, aks " + axle + " devir/dakika");
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) { clock += dt; target = tourAt(clock); }
  rpm = calm ? target : rpm + (target - rpm) * (1 - Math.exp(-dt / 0.6));
  if (Math.abs(target - rpm) < .3) rpm = target;
  if (!calm) {
    const turns = rpm / 60 * dt / D.slow;
    worm += turns;
    travelled += turns * tread;
  }
  draw();
  const settled = !touring && rpm === target && (calm || rpm === 0);
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const steer = (value) => {
  touring = false;
  target = Math.max(0, Math.min(230, value));
  describe();
  clearTimeout(idle);
  idle = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 3600);
  run();
};
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  const share = Math.max(0, Math.min(1, ((event.clientX - box.left) / box.width - 0.12) / 0.76));
  steer(Math.round(share * 23) * 10);
});
stage.addEventListener("pointerdown", (event) => { const box = svg.getBoundingClientRect(); steer(Math.round(Math.max(0, Math.min(1, ((event.clientX - box.left) / box.width - 0.12) / 0.76)) * 23) * 10); });
stage.addEventListener("keydown", (event) => {
  const from = touring ? Math.round(rpm) : target;
  const step = event.shiftKey ? 50 : 10;
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") to = from + step;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = from - step;
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = 230;
  if (to === null) return;
  event.preventDefault();
  steer(to);
});
stage.addEventListener("focus", () => { if (sr) sr.textContent = stage.getAttribute("aria-valuetext"); });
if (still.matches) { touring = false; target = 160; rpm = 160; }
describe();
draw();
`;

const body = k.plateHtml({
  fig: "Şekil 1",
  title: "N20 tahriki",
  hint: "Sağa sola gezdir · ← →",
  readout: "motor mili 0 rpm · aks 0 rpm · 0,00 m/s",
  keys: [
    { mark: "raised", label: "N20 motor: kendi metal redüktörüyle, iki aks arasında" },
    { mark: "lit", label: "Üç 20 dişli, iki 12 dişli ara dişli: iki aks aynı yöne döner" },
    { mark: "red", label: "Tekerlekler: Ø42 yuvarlanma dairesi" },
    { mark: "dim", label: "Devir: 6 V 330 rpm motor varsayımı, ölçüm değil" },
  ],
  caption:
    "Redüktör N20 motorun içinde olduğu için dışarıda 1:1 düz dişliler yeter. Ön aks doğrudan, arka aks iki ara dişliyle döner; tek ara dişli olsaydı arka aks ters dönerdi. Tahrik tekerleklerine tutuş için lastik halka takılır. Mil bir tur döndüğünde tekerlek de bir tur döner ve tren 132 mm ilerler. Yazılım motoru en çok %70 güçte sürer; 330 rpm motorla bu yaklaşık 230 rpm ve 0,5 m/s eder. Dişliler görünsün diye öndeki iki tekerlek çıkarıldı. Hareket gerçek hızın altıda biriyle çizilir. Ölçüler gerçek motorla doğrulanmadı.",
  body: `<style>.rt-brass>.iso-fill,.rt-brass .iso-fill{fill:#e3b53a}.rt-brass .iso-shade[data-shade="0"]{fill:#a87a14}.rt-brass .iso-shade[data-shade="1"]{fill:#bf8f1f}.rt-brass .iso-shade[data-shade="2"]{fill:#d5a52c}.rt-brass .iso-shade[data-shade="3"],.rt-brass .iso-top{fill:#ecc24f}</style><div class="iso-stage" tabindex="0" role="slider" aria-label="N20 tahriki. Sağ ve sol ok tuşları devri 10 rpm adımlarla değiştirir, Shift ile 50; Home durdurur, End tam devir." aria-valuemin="0" aria-valuemax="230" aria-valuenow="0">${svg}<span class="iso-sr" role="status" aria-live="polite" data-status></span></div>`,
});

writePages("n20-drive", { title: "N20 tahriki", body, live });
console.log(`${R.items.length} items · ${R.solids.length} solids · ${R.tubes.length} tubes`);
A.auditOrExit(R, P, {});
