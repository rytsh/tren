// Mekanizma figürleri: parçalar tek listede, her karede arkadan öne yeniden çizilir.
// `paint` ve `step` sayfaya metin olarak gömülür; yalnız D, h ve durum nesnesini kullanabilir.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as k from "../anatomy/kit/iso-kit.mjs";
import { writePages } from "./common.mjs";
import * as rt from "./runtime.mjs";
import { helpers } from "./mech-runtime.mjs";

const COLOURS = {
  "m-gold": ["#a87a14", "#bf8f1f", "#d5a52c", "#ecc24f", "#f3d272"],
  "m-blue": ["#28527a", "#32648f", "#3d76a6", "#4f8abb", "#669dca"],
  "m-water": ["#6fa3bd", "#80b2ca", "#93c1d6", "#a6cfe0", "#b9dcea"],
};
const css = Object.entries(COLOURS).map(([name, c]) => `.${name}>.iso-fill{fill:${c[2]}}` + c.slice(0, 4).map((v, i) => `.${name}>.iso-shade[data-shade="${i}"]{fill:${v}}`).join("") + `.${name}>.iso-top{fill:${c[4]}}`).join("") +
  ".m-puff{fill:#fff;stroke:#998d6a;stroke-width:.6}.m-beam{stroke:#b3262a;stroke-width:1.6;fill:none;stroke-dasharray:4 3}.m-route{stroke:#b3262a;stroke-width:3;fill:none;stroke-linecap:round;opacity:.75}.m-wire{stroke:#53545b;stroke-width:2.4;fill:none}.m-live{fill:#3f9a2e}.m-off{fill:#b9ae8c}.m-drop{fill:#4f8abb}.m-hit{fill:#b3262a}.m-bead{fill:#ecc24f;stroke:#6b4d0b;stroke-width:.6}";
const source = readFileSync(fileURLToPath(new URL("./mech-runtime.mjs", import.meta.url)), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");

export function mechanism(id, { fig, title, hint, aria, label, keys, caption, corners, view, D, start, tour, still, paint, step, read, width = 640, height = 420 }) {
  const P = k.fitProjection(corners, width, height, { pad: 14, ...view });
  const h = helpers(P, { ...k, ...rt });
  const first = { ...start, v: still };
  step(D, first, 1 / 60, h);
  const svg = k.figureSvg({ width, height, label, body: [`<g data-part="all">${paint(D, h, first)}</g>`] });
  const body = `<style>${css}</style>` + k.plateHtml({
    fig, title, hint, readout: read(D, first), keys, caption,
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="${aria}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">${svg}</div>`,
  });
  const live = `${source}
const D = ${JSON.stringify(D)}, P = ${JSON.stringify(P)}, TOUR = ${JSON.stringify(tour)}, STILL = ${still};
const h = helpers(P, { iso, pathOf, solidSvg, rtPrism, rtGear, rtView });
const paint = ${paint}, step = ${step}, read = ${read};
const s = ${JSON.stringify({ ...start, v: tour[0][0] })};
const stage = document.querySelector(".iso-stage"), svg = stage.querySelector("svg"), all = svg.querySelector('[data-part="all"]');
const readout = document.querySelector("[data-readout]"), calm = matchMedia("(prefers-reduced-motion: reduce)");
const total = TOUR.reduce((sum, [, d]) => sum + d, 0);
const tourAt = (t) => { let at = t % total; for (const [v, d] of TOUR) { if (at < d) return v; at -= d; } return 0; };
let target = TOUR[0][0], touring = !calm.matches, clock = 0, idle = 0, frame = 0, last = 0, visible = false;
function draw() {
  all.innerHTML = paint(D, h, s);
  const text = read(D, s);
  if (readout.textContent !== text) readout.textContent = text;
  const now = String(Math.round(target * 100));
  if (stage.getAttribute("aria-valuenow") !== now) { stage.setAttribute("aria-valuenow", now); stage.setAttribute("aria-valuetext", text); }
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
  last = now;
  if (touring) { clock += dt; target = tourAt(clock); }
  s.v = calm.matches ? target : s.v + (target - s.v) * (1 - Math.exp(-dt / 0.45));
  step(D, s, dt, h);
  draw();
  frame = visible && !calm.matches ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function steer(value) {
  touring = false; target = Math.max(0, Math.min(1, value));
  clearTimeout(idle); idle = setTimeout(() => { touring = !calm.matches; clock = 0; run(); }, 4200);
  run();
}
new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "80px" }).observe(stage);
const point = (e) => { const b = svg.getBoundingClientRect(); steer(((e.clientX - b.left) / b.width - 0.15) / 0.7); };
stage.addEventListener("pointermove", point); stage.addEventListener("pointerdown", point);
stage.addEventListener("keydown", (e) => {
  const to = { ArrowRight: target + 0.1, ArrowUp: target + 0.1, ArrowLeft: target - 0.1, ArrowDown: target - 0.1, Home: 0, End: 1 }[e.key];
  if (to !== undefined) { e.preventDefault(); steer(to); }
});
if (calm.matches) { target = s.v = STILL; step(D, s, 1 / 60, h); }
draw();
`;
  writePages(id, { title, body, live });
}
