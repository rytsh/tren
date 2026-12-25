import { CURVE_DEG, RADIUS, STRAIGHT } from "./params";
import { LIFT_MAX, LIFT_MIN, LIFT_STEP, LONG_BRIDGE, closing, connect, decode, encode, endOf, flip, isCurve, isTurnout, legsOf, overlaps, portsOf, type Piece, type PieceKind, type Pose } from "./track";
import { network, readBranches } from "./turnouts";

/** Serbest hat: parçalar yerleriyle durur, uçları üst üste gelenler bağlıdır. */
export const MAX_PIECES = 3000;
export interface Port { piece: number; end: number; pose: Pose }
export type Link = { piece: number; end: number } | null;

export interface Graph {
  byId: Map<number, Piece>;
  /** Her ucun bağlı olduğu uç. */
  links: Map<number, Link[]>;
  open: Port[];
  groups: number;
}

export function graphOf(pieces: Piece[]): Graph {
  const byId = new Map(pieces.map((p) => [p.id, p])), links = new Map<number, Link[]>(), cells = new Map<string, Port[]>();
  const ports = pieces.flatMap((p) => portsOf(p).map((pose, end) => ({ piece: p.id, end, pose })));
  for (const p of pieces) links.set(p.id, portsOf(p).map(() => null));
  for (const port of ports) {
    const cx = Math.round(port.pose.x / 10), cy = Math.round(port.pose.y / 10);
    let mate: Port | undefined;
    for (let x = cx - 1; x <= cx + 1 && !mate; x++) for (let y = cy - 1; y <= cy + 1 && !mate; y++) {
      mate = cells.get(`${x},${y}`)?.find((o) => o.piece !== port.piece && !links.get(o.piece)![o.end] && Math.hypot(o.pose.x - port.pose.x, o.pose.y - port.pose.y) < 1.5
        && Math.cos(o.pose.heading - port.pose.heading) < -0.9995);
    }
    if (mate) {
      links.get(port.piece)![port.end] = { piece: mate.piece, end: mate.end };
      links.get(mate.piece)![mate.end] = { piece: port.piece, end: port.end };
    }
    const key = `${cx},${cy}`;
    cells.set(key, [...(cells.get(key) ?? []), port]);
  }
  const seen = new Set<number>();
  let groups = 0;
  for (const p of pieces) {
    if (seen.has(p.id)) continue;
    groups++;
    const queue = [p.id];
    seen.add(p.id);
    while (queue.length) for (const link of links.get(queue.pop()!)!) if (link && !seen.has(link.piece)) { seen.add(link.piece); queue.push(link.piece); }
  }
  return { byId, links, groups, open: ports.filter((port) => !links.get(port.piece)![port.end]) };
}

/** Bir parçaya `end` ucundan girince izlenen yol; makasta giriş ucundan girilirse konum belirler. */
export interface Step { piece: number; leg: Piece; reverse: boolean; exit: number }
export function enter(graph: Graph, piece: number, end: number, diverge: Set<number>): Step {
  const p = graph.byId.get(piece)!, legs = legsOf(p);
  if (!isTurnout(p.kind)) return { piece, leg: legs[0], reverse: end === 1, exit: end === 1 ? 0 : 1 };
  const way = end === 0 ? (diverge.has(piece) ? 1 : 0) : end - 1;
  return { piece, leg: legs[way], reverse: end !== 0, exit: end === 0 ? way + 1 : 0 };
}

let last = 0;
export const newId = () => ++last;
export const keepIds = (pieces: Piece[]) => { for (const p of pieces) last = Math.max(last, p.id); return pieces; };
export const chain = (kinds: { kind: PieceKind; size?: number }[], start: Pose): Piece[] => {
  let pose = start;
  return kinds.map(({ kind, size }) => {
    const piece: Piece = { id: newId(), kind, start: pose, ...(size === undefined ? {} : { size }) };
    pose = endOf(kind, pose, size);
    return piece;
  });
};
export const chainOf = (kinds: PieceKind[], start: Pose) => chain(kinds.map((kind) => ({ kind })), start);

/** Birleşen makas: hat düz çıkış ucuna bağlanır, giriş ucu ileride kalır. */
export function joining(kind: "turnoutLeft" | "turnoutRight", at: Pose): Piece {
  return { id: newId(), kind, start: flip(endOf("straight", at, 2 * STRAIGHT)) };
}

type Bit = { kind: PieceKind; size?: number };
const MIN_STRAIGHT = 40, MIN_TURN = 3;
function straights(length: number): Bit[] | null {
  if (length < 0.4) return [];
  if (length < MIN_STRAIGHT) return null;
  const n = Math.floor((length + 0.4) / STRAIGHT), rest = length - n * STRAIGHT;
  if (Math.abs(rest) < 0.4) return Array(n).fill({ kind: "straight" });
  if (rest >= MIN_STRAIGHT) return [...Array(n).fill({ kind: "straight" }), { kind: "straight", size: rest }];
  return [...Array(n - 1).fill({ kind: "straight" }), { kind: "straight", size: STRAIGHT + rest }];
}
function turns(angle: number, kind: PieceKind): Bit[] | null {
  const deg = (angle * 180) / Math.PI;
  if (deg < 0.03 || deg > 359.97) return [];
  if (deg < MIN_TURN) return null;
  const n = Math.floor((deg + 0.03) / CURVE_DEG), rest = deg - n * CURVE_DEG;
  if (Math.abs(rest) < 0.03) return Array(n).fill({ kind });
  if (rest >= MIN_TURN) return [...Array(n).fill({ kind }), { kind, size: rest }];
  return [...Array(n - 1).fill({ kind }), { kind, size: CURVE_DEG + rest }];
}
/** R750 yay – düz – yay yolları; arada ölçüye göre ray kullanabilir. */
function bends(from: Pose, to: Pose): Bit[][] {
  const mod = (a: number) => { const v = a % (2 * Math.PI); return v < -1e-9 ? v + 2 * Math.PI : Math.max(0, v); };
  const out: Bit[][] = [];
  for (const a of [1, -1]) for (const b of [1, -1]) {
    const ca = { x: from.x - Math.sin(from.heading) * RADIUS * a, y: from.y + Math.cos(from.heading) * RADIUS * a };
    const cb = { x: to.x - Math.sin(to.heading) * RADIUS * b, y: to.y + Math.cos(to.heading) * RADIUS * b };
    const d = Math.hypot(cb.x - ca.x, cb.y - ca.y), line = Math.atan2(cb.y - ca.y, cb.x - ca.x);
    let heading = line, length = d;
    if (a !== b) {
      if (d < 2 * RADIUS) continue;
      length = Math.sqrt(d * d - 4 * RADIUS * RADIUS);
      heading = line + a * Math.atan2(2 * RADIUS, length);
    } else if (d < 0.01) heading = from.heading;
    const first = turns(mod(a * (heading - from.heading)), a > 0 ? "curveLeft" : "curveRight");
    const middle = straights(length), final = turns(mod(b * (to.heading - heading)), b > 0 ? "curveLeft" : "curveRight");
    if (first && middle && final) out.push([...first, ...middle, ...final]);
    // Yay – ters yay – yay: birkaç milimetrelik kaymaları da kapatır.
    if (a === b && d > 1 && d < 4 * RADIUS) for (const side of [1, -1]) {
      const reach = Math.sqrt(4 * RADIUS * RADIUS - d * d / 4), mx = (ca.x + cb.x) / 2 - Math.sin(line) * reach * side, my = (ca.y + cb.y) / 2 + Math.cos(line) * reach * side;
      const h1 = Math.atan2(my - ca.y, mx - ca.x) + a * Math.PI / 2, h2 = Math.atan2(my - cb.y, mx - cb.x) + a * Math.PI / 2;
      const one = turns(mod(a * (h1 - from.heading)), a > 0 ? "curveLeft" : "curveRight"), two = turns(mod(-a * (h2 - h1)), a > 0 ? "curveRight" : "curveLeft"), three = turns(mod(a * (to.heading - h2)), a > 0 ? "curveLeft" : "curveRight");
      if (one && two && three) out.push([...one, ...two, ...three]);
    }
  }
  return out;
}

const spread = (bits: Bit[]) => bits.reduce((s, b) => s + (b.kind === "straight" ? (b.size ?? STRAIGHT) : ((b.size ?? CURVE_DEG) * Math.PI * RADIUS) / 180) + (b.size ? 40 : 0), 0);

export interface Join { pieces: Piece[]; clean: boolean; custom: number }
/** `from` ucunu `to` ucuna bağlar. Önce standart raylar, olmazsa ölçüye göre ara raylarla. */
export function join(pieces: Piece[], from: Pose, to: Pose, most = Infinity, tries = Infinity): Join | null {
  const target = flip(to), base = overlaps(pieces);
  const options: Bit[][] = [];
  const turned = ((to.heading - from.heading) * 12) / Math.PI;
  if (Math.abs(turned - Math.round(turned)) < 0.01) options.push(...connect(from, target).filter((k) => k.length).slice(0, 40).map((k) => k.map((kind) => ({ kind }))));
  const custom: Bit[][] = [];
  for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) {
    const lead: Bit[] = Array(n).fill({ kind: "straight" }), tail: Bit[] = Array(m).fill({ kind: "straight" });
    const a = n ? endOf("straight", from, n * STRAIGHT) : from, b = m ? flip(endOf("straight", to, m * STRAIGHT)) : target;
    custom.push(...bends(a, b).map((mid) => [...lead, ...mid, ...tail]));
  }
  options.push(...custom.filter((o) => o.length).sort((a, b) => spread(a) - spread(b)));
  let fallback: Join | null = null;
  for (const bits of options.filter((o) => o.length <= most).slice(0, tries)) {
    if (pieces.length + bits.length > MAX_PIECES) continue;
    const added = chain(bits, from), sizes = added.filter((p) => p.size !== undefined).length;
    const fresh = [...overlaps([...pieces, ...added])].some((id) => !base.has(id));
    if (!fresh) return { pieces: added, clean: true, custom: sizes };
    fallback ??= { pieces: added, clean: false, custom: sizes };
  }
  return fallback;
}

/** Tek parça, makassız hat ise 180° eşiyle kapanır; diğer durumda en yakın uca bağlanır. */
export function closeFrom(pieces: Piece[], port: Port): Join | null {
  const graph = graphOf(pieces);
  const others = graph.open.filter((o) => o.piece !== port.piece || o.end !== port.end).sort((a, b) => Math.hypot(a.pose.x - port.pose.x, a.pose.y - port.pose.y) - Math.hypot(b.pose.x - port.pose.x, b.pose.y - port.pose.y));
  let messy: Join | null = null;
  const simple = graph.groups === 1 && !pieces.some((p) => isTurnout(p.kind) || p.size !== undefined) && port.end === 1 && pieces.at(-1)?.id === port.piece;
  if (simple) {
    const found = closing(pieces.map((p) => p.kind));
    if (found?.clean) return { pieces: chainOf(found.add, port.pose), clean: true, custom: 0 };
  }
  for (const other of others.slice(0, 6)) {
    const found = join(pieces, port.pose, other.pose);
    if (found?.clean) return found;
    messy ??= found;
  }
  return messy;
}

/** Birbirine bağlı köprü parçaları, baştan sona sıralı. */
export function bridgeRuns(graph: Graph): Piece[][] {
  const seen = new Set<number>(), out: Piece[][] = [];
  const next = (id: number, end: number) => { const link = graph.links.get(id)![end], p = link && graph.byId.get(link.piece)!; return p?.kind === "bridge" && p.lift ? link : null; };
  for (const p of graph.byId.values()) {
    if (p.kind !== "bridge" || !p.lift || seen.has(p.id)) continue;
    let id = p.id, end = 0;
    for (let link = next(id, end), n = 0; link && link.piece !== p.id && n < MAX_PIECES; link = next(id, end), n++) { id = link.piece; end = 1 - link.end; }
    const run: Piece[] = [];
    for (let at: number | null = id, out_ = 1 - end; at !== null && !seen.has(at);) {
      seen.add(at); run.push(graph.byId.get(at)!);
      const link: Link = next(at, out_);
      at = link ? link.piece : null; out_ = link ? 1 - link.end : 1;
    }
    out.push(run);
  }
  return out;
}

/** Uçtan geriye sökülebilen sıradan raylar: [0] hiç sökülmemiş hâli. */
function tail(graph: Graph, port: Port, most: number): { gone: number[]; pose: Pose }[] {
  const out = [{ gone: [] as number[], pose: port.pose }];
  let { piece, end } = port;
  while (out.length <= most) {
    const p = graph.byId.get(piece)!;
    if (!(p.kind === "straight" || isCurve(p.kind))) break;
    const link = graph.links.get(piece)![1 - end];
    if (!link || out.at(-1)!.gone.includes(link.piece)) break;
    const pose = portsOf(graph.byId.get(link.piece)!)[link.end];
    out.push({ gone: [...out.at(-1)!.gone, piece], pose });
    piece = link.piece; end = link.end;
  }
  return out;
}

export interface Weld { pieces: Piece[]; added: number; removed: number; custom: number; turnout: boolean }
const gap = (a: Pose, b: Pose) => Math.hypot(a.x - b.x, a.y - b.y);
/** Hesap yalnız çevredeki raylarla yapılır; büyük hatlarda da hızlı kalır. */
const around = (pieces: Piece[], a: Pose, b: Pose) => pieces.filter((p) => gap(p.start, a) < 1300 || gap(p.start, b) < 1300);

/** Birbirine yakın ama oturmayan iki ucu, gerekirse iki yandan birkaç ray söküp birleştirir. */
export function weld(pieces: Piece[], from: Port, to: Port, most = 5): Weld | null {
  const graph = graphOf(pieces), a = tail(graph, from, most), b = tail(graph, to, most), local = around(pieces, from.pose, to.pose);
  const tries = a.flatMap((x) => b.map((y) => ({ x, y, n: x.gone.length + y.gone.length }))).filter(({ x, y }) => !x.gone.some((id) => y.gone.includes(id) || id === to.piece) && !y.gone.includes(from.piece)).sort((p, q) => p.n - q.n);
  const stop = performance.now() + 900;
  let best: (Weld & { cost: number }) | null = null;
  for (const { x, y, n } of tries) {
    if ((best && n * .5 + 1 >= best.cost) || performance.now() > stop) break;
    const gone = new Set([...x.gone, ...y.gone]), found = join(local.filter((p) => !gone.has(p.id)), x.pose, y.pose, n + 8, 8);
    if (!found?.clean || found.pieces.length > n + 8) continue;
    const cost = found.custom * 6 + found.pieces.length + n * .5;
    if (!best || cost < best.cost) best = { pieces: [...pieces.filter((p) => !gone.has(p.id)), ...found.pieces], added: found.pieces.length, removed: n, custom: found.custom, turnout: false, cost };
  }
  return best;
}

/** Ucun yakınından geçen hatta makas açıp ucu ona bağlar; iki düz rayın yerine geçer. */
export function weldToLine(pieces: Piece[], from: Port, near = 700): Weld | null {
  const graph = graphOf(pieces), own = new Set(tail(graph, from, 8).flatMap((t) => t.gone)).add(from.piece);
  const plain = (p?: Piece) => !!p && p.kind === "straight" && p.size === undefined && !own.has(p.id);
  const spots = pieces.flatMap((a) => {
    const link = graph.links.get(a.id)![1], b = link?.end === 0 ? graph.byId.get(link.piece) : undefined;
    return plain(a) && plain(b) ? [{ a, b: b!, d: gap(b!.start, from.pose) }] : [];
  }).filter((s) => s.d < near).sort((p, q) => p.d - q.d).slice(0, 8);
  const stop = performance.now() + 1500;
  let best: (Weld & { cost: number }) | null = null;
  for (const { a, b, d } of spots) for (const start of [a.start, flip(endOf("straight", b.start))]) for (const kind of ["turnoutLeft", "turnoutRight"] as const) {
    if (performance.now() > stop) break;
    const points: Piece = { id: newId(), kind, start }, exit = portsOf(points)[2];
    // Ayrım ucu gelen hatta bakmalı.
    if (Math.cos(exit.heading - from.pose.heading) > 0.2) continue;
    const base = [...pieces.filter((p) => p !== a && p !== b), points];
    const found = weld(base, from, { piece: points.id, end: 2, pose: exit }, 4);
    if (!found) continue;
    const cost = found.custom * 6 + found.added + found.removed * .5 + d / 200;
    if (!best || cost < best.cost) best = { ...found, turnout: true, cost };
  }
  return best;
}

const num = (v: number) => (Math.round(v * 100) / 100).toString();
/** Adreste taşınan biçim: "x,y,açı:KOD" dizileri. Ölçülü ray "S137.5", "L7.2" yazılır. */
export function writeLayout(pieces: Piece[], diverge: Set<number>): string {
  const graph = graphOf(pieces), left = new Set(pieces.map((p) => p.id)), out: string[] = [];
  const walk = (id: number) => {
    const p0 = graph.byId.get(id)!;
    let text = `${num(p0.start.x)},${num(p0.start.y)},${num((p0.start.heading * 180) / Math.PI)}:`;
    for (let at: number | null = id; at !== null && left.has(at);) {
      const p: Piece = graph.byId.get(at)!;
      left.delete(at);
      text += encode([p.kind]) + (p.size === undefined ? (p.lift ?? "") : num(p.size)) + (diverge.has(at) ? "!" : "");
      const next: Link = graph.links.get(at)![1];
      at = next && next.end === 0 ? next.piece : null;
    }
    out.push(text);
  };
  for (const p of pieces) if (left.has(p.id)) {
    const before = graph.links.get(p.id)![0];
    if (!before || before.end !== 1 || !left.has(before.piece)) walk(p.id);
  }
  for (const id of [...left]) if (left.has(id)) walk(id);
  return out.join("_");
}
export function readLayout(text: string): { pieces: Piece[]; diverge: Set<number> } {
  const pieces: Piece[] = [], diverge = new Set<number>();
  for (const run of text.slice(0, 60000).split("_")) {
    const match = /^(-?[\d.]+),(-?[\d.]+),(-?[\d.]+):([A-Z\d.!]+)$/.exec(run);
    if (!match) continue;
    const [x, y, deg] = match.slice(1, 4).map(Number);
    if (![x, y, deg].every((v) => Number.isFinite(v) && Math.abs(v) < 1e6)) continue;
    let pose: Pose = { x, y, heading: (deg * Math.PI) / 180 };
    for (const [, code, size, mark] of match[4].matchAll(/([A-Z])([\d.]*)(!?)/g)) {
      const kind = decode(code)[0];
      if (!kind || pieces.length >= MAX_PIECES) continue;
      const height = kind === "bridge" && size ? Number(size) : 0;
      const lift = height ? (height < LIFT_MIN ? LONG_BRIDGE : Math.min(LIFT_MAX, Math.round(height / LIFT_STEP) * LIFT_STEP)) : undefined;
      const value = size && !height && !isTurnout(kind) ? Math.min(isCurve(kind) ? 30 : 400, Math.max(1, Number(size) || 1)) : undefined;
      const piece: Piece = { id: newId(), kind, start: pose, ...(value === undefined ? {} : { size: value }), ...(lift === undefined ? {} : { lift }) };
      if (mark && isTurnout(kind)) diverge.add(piece.id);
      pieces.push(piece);
      pose = endOf(kind, pose, value);
    }
  }
  return { pieces, diverge };
}

/** Eski bağlantılar ve kayıtlar: ana hat + yan hatlar. */
export function fromLegacy(kinds: PieceKind[], makas = ""): { pieces: Piece[]; diverge: Set<number> } {
  const { branches, active } = readBranches(kinds, makas), net = network(kinds, branches, active);
  const pieces: Piece[] = [], diverge = new Set<number>(), used = new Set<number>();
  net.main.forEach((p, i) => {
    const b = branches.findIndex((branch) => branch.at === i || branch.at + 1 === i);
    if (b < 0) { pieces.push({ id: newId(), kind: p.kind, start: p.start }); return; }
    if (used.has(b)) return;
    used.add(b);
    const id = newId();
    pieces.push({ id, kind: branches[b].side === "left" ? "turnoutLeft" : "turnoutRight", start: net.main[branches[b].at].start });
    if (active === b) diverge.add(id);
  });
  for (const leg of net.legs) for (const p of leg.slice(2)) pieces.push({ id: newId(), kind: p.kind, start: p.start });
  return { pieces, diverge };
}
