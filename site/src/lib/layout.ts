import { CURVE_DEG, RADIUS, STRAIGHT } from "./params";
import { closing, connect, decode, encode, endOf, flip, isCurve, isTurnout, legsOf, overlaps, portsOf, type Piece, type PieceKind, type Pose } from "./track";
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
  }
  return out;
}

const spread = (bits: Bit[]) => bits.reduce((s, b) => s + (b.kind === "straight" ? (b.size ?? STRAIGHT) : ((b.size ?? CURVE_DEG) * Math.PI * RADIUS) / 180) + (b.size ? 40 : 0), 0);

export interface Join { pieces: Piece[]; clean: boolean; custom: number }
/** `from` ucunu `to` ucuna bağlar. Önce standart raylar, olmazsa ölçüye göre ara raylarla. */
export function join(pieces: Piece[], from: Pose, to: Pose): Join | null {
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
  for (const bits of options) {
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
      text += encode([p.kind]) + (p.size === undefined ? "" : num(p.size)) + (diverge.has(at) ? "!" : "");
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
      const value = size && !isTurnout(kind) ? Math.min(isCurve(kind) ? 30 : 400, Math.max(1, Number(size) || 1)) : undefined;
      const piece: Piece = { id: newId(), kind, start: pose, ...(value === undefined ? {} : { size: value }) };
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
