import { CURVE_ARC, CURVE_DEG, RADIUS, STRAIGHT } from "./params";

export type PieceKind = "straight" | "curveLeft" | "curveRight" | "station" | 'bridge' | 'signal' | 'crossing' | 'shed' | 'turnoutLeft' | 'turnoutRight';

export interface Pose {
  x: number;
  y: number;
  heading: number;
}

export interface Piece {
  id: number;
  kind: PieceKind;
  start: Pose;
  /** Ölçüye göre ara ray: düzde mm, virajda derece. */
  size?: number;
  /** Köprü: ayak yüksekliği (mm). LONG_BRIDGE ayaksız uzun kafes, boşsa düz zeminde. */
  lift?: number;
  /** Selected or unused path of a turnout; undefined on ordinary rail. */
  turnout?: boolean;
  slide?: string;
  sidingEnd?: boolean;
}

export const LONG_BRIDGE = 1, LIFT_MIN = 60, LIFT_MAX = 240, LIFT_STEP = 20;
export interface Layout {
  name: string;
  pieces: Piece[];
}

export const KIND_LABEL: Record<PieceKind, string> = {
  straight: "Düz ray 200 mm",
  curveLeft: "Viraj R750 15° sol",
  curveRight: "Viraj R750 15° sağ",
  station: "İstasyon rayı 200 mm",
  bridge:'Köprü', signal:'Sinyal', crossing:'Hemzemin geçit', shed:'Lokomotif deposu', turnoutLeft:'Sol makas', turnoutRight:'Sağ makas',
};

const TURN = (CURVE_DEG * Math.PI) / 180;

export const isCurve = (kind: PieceKind) => kind === "curveLeft" || kind === "curveRight";
export const isTurnout = (kind: PieceKind) => kind === "turnoutLeft" || kind === "turnoutRight";

/** Makasta düz yolun boyu. */
export function lengthOf(kind: PieceKind, size?: number): number {
  if (isTurnout(kind)) return 2 * STRAIGHT;
  return isCurve(kind) ? ((size ?? CURVE_DEG) * Math.PI * RADIUS) / 180 : size ?? STRAIGHT;
}

export function endOf(kind: PieceKind, start: Pose, size?: number): Pose {
  const { x, y, heading } = start;
  if (!isCurve(kind)) {
    const length = lengthOf(kind, size);
    return { x: x + Math.cos(heading) * length, y: y + Math.sin(heading) * length, heading };
  }
  const side = kind === "curveLeft" ? 1 : -1;
  const cx = x - Math.sin(heading) * RADIUS * side;
  const cy = y + Math.cos(heading) * RADIUS * side;
  const next = heading + (size === undefined ? TURN : (size * Math.PI) / 180) * side;
  return {
    x: cx + Math.sin(next) * RADIUS * side,
    y: cy - Math.cos(next) * RADIUS * side,
    heading: next,
  };
}

export function pointAlong(piece: Piece, t: number): Pose {
  const { kind, start } = piece;
  if (!isCurve(kind)) {
    const length = lengthOf(kind, piece.size) * t;
    return {
      x: start.x + Math.cos(start.heading) * length,
      y: start.y + Math.sin(start.heading) * length,
      heading: start.heading,
    };
  }
  const side = kind === "curveLeft" ? 1 : -1;
  const cx = start.x - Math.sin(start.heading) * RADIUS * side;
  const cy = start.y + Math.cos(start.heading) * RADIUS * side;
  const h = start.heading + (piece.size === undefined ? TURN : (piece.size * Math.PI) / 180) * side * t;
  return { x: cx + Math.sin(h) * RADIUS * side, y: cy - Math.cos(h) * RADIUS * side, heading: h };
}

export function rebuild(kinds: PieceKind[], origin: Pose = { x: 0, y: 0, heading: 0 }): Piece[] {
  const pieces: Piece[] = [];
  let pose = origin;
  kinds.forEach((kind, id) => {
    pieces.push({ id, kind, start: pose });
    pose = endOf(kind, pose);
  });
  return pieces;
}

export function endPose(pieces: Piece[]): Pose {
  if (!pieces.length) return { x: 0, y: 0, heading: 0 };
  const last = pieces[pieces.length - 1];
  return endOf(last.kind, last.start, last.size);
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface Closure {
  closed: boolean;
  gap: number;
  angle: number;
}

export function closure(pieces: Piece[]): Closure {
  if (pieces.length < 3) return { closed: false, gap: Infinity, angle: Infinity };
  const end = endPose(pieces);
  const start = pieces[0].start;
  const gap = Math.hypot(end.x - start.x, end.y - start.y);
  const angle = Math.abs(wrapAngle(end.heading - start.heading));
  return { closed: gap < 1 && angle < 0.002, gap, angle: (angle * 180) / Math.PI };
}

export function totalLength(pieces: Piece[]): number {
  return pieces.reduce((sum, p) => sum + lengthOf(p.kind, p.size), 0);
}

export function counts(pieces: Piece[]): Record<PieceKind, number> {
  const out = Object.fromEntries(Object.keys(KIND_LABEL).map(k=>[k,0])) as Record<PieceKind,number>;
  for (const p of pieces) out[p.kind]++;
  return out;
}

export function bounds(pieces: Piece[]) {
  if (!pieces.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, depth: 0 };
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of pieces) {
    for (let i = 0; i <= 8; i++) {
      const q = pointAlong(p, i / 8);
      minX = Math.min(minX, q.x);
      maxX = Math.max(maxX, q.x);
      minY = Math.min(minY, q.y);
      maxY = Math.max(maxY, q.y);
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
}

const steps = (from: number, to: number) => ((Math.round((to - from) / TURN) % 24) + 24) % 24;

/** Traversleri birbirine giren parçalar. Uç uca bağlı olanlar sayılmaz. */
export function overlaps(pieces: Piece[]): Set<number> {
  const hit = new Set<number>(), cells = new Map<string, number[]>();
  const list = pieces.filter((p) => p.turnout === undefined).map((p) => {
    const legs = legsOf(p).flatMap((leg) => Array.from({ length: isTurnout(p.kind) ? 13 : 7 }, (_, i) => pointAlong(leg, i / (isTurnout(p.kind) ? 12 : 6))));
    return { id: p.id, dots: legs, ends: portsOf(p) };
  });
  const near = (a: Pose, b: Pose, d: number) => Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d && Math.hypot(a.x - b.x, a.y - b.y) < d;
  const joined = new Map<string, boolean>();
  list.forEach((a, i) => a.dots.forEach((p) => {
    const cx = Math.floor(p.x / 70), cy = Math.floor(p.y / 70);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const j of cells.get(`${x},${y}`) ?? []) {
      const b = list[j];
      if (j === i || (hit.has(a.id) && hit.has(b.id)) || !b.dots.some((q) => near(p, q, 62))) continue;
      const key = `${j}-${i}`;
      if (!joined.has(key)) joined.set(key, a.ends.some((e) => b.ends.some((f) => near(e, f, 3) && facing(e, f))));
      if (!joined.get(key)) { hit.add(a.id); hit.add(b.id); }
    }
    const key = `${cx},${cy}`, cell = cells.get(key);
    if (!cell) cells.set(key, [i]); else if (cell.at(-1) !== i) cell.push(i);
  }));
  return hit;
}

const run = (kind: PieceKind, n: number): PieceKind[] => Array(n).fill(kind);
const turn = (n: number) => run(n < 0 ? "curveRight" : "curveLeft", Math.abs(n));

/** İki uç arasında düz–viraj–düz–viraj–düz–viraj–düz dizilerini arar; en kısası önce. */
export function connect(from: Pose, to: Pose): PieceKind[][] {
  const cos = Math.cos(-from.heading), sin = Math.sin(-from.heading);
  const dx = to.x - from.x, dy = to.y - from.y;
  const X = dx * cos - dy * sin, Y = dx * sin + dy * cos;
  const goal = steps(from.heading, to.heading);
  const unit = Array.from({ length: 24 }, (_, i) => [Math.cos(i * TURN), Math.sin(i * TURN)]);
  const at = (h: number) => unit[((h % 24) + 24) % 24];
  const arc = (h: number, n: number) => {
    const a = at(h), b = at(h + n), r = RADIUS * Math.sign(n);
    return [r * (b[1] - a[1]), -r * (b[0] - a[0])];
  };
  const found = new Map<string, PieceKind[]>();
  for (let a = -12; a <= 12; a++) for (let b = -12; b <= 12; b++) for (let c = goal - a - b - 48; c <= 12; c += 24) {
    if (c < -12) continue;
    const p = arc(0, a), q = arc(a, b), r = arc(a + b, c);
    const u = at(a), v = at(a + b), w = at(goal);
    const det = (u[0] * v[1] - u[1] * v[0]) * STRAIGHT;
    for (let n0 = 0; n0 <= 12; n0++) for (let n3 = 0; n3 <= 12; n3++) {
      const x = X - p[0] - q[0] - r[0] - (n0 + n3 * w[0]) * STRAIGHT;
      const y = Y - p[1] - q[1] - r[1] - n3 * w[1] * STRAIGHT;
      let n1 = 0, n2 = 0;
      if (Math.abs(det) > 1) {
        n1 = Math.round((x * v[1] - y * v[0]) / det);
        n2 = Math.round((u[0] * y - u[1] * x) / det);
        if (n1 < 0 || n2 < 0 || n1 > 20 || n2 > 20) continue;
      }
      if (Math.hypot(x - (n1 * u[0] + n2 * v[0]) * STRAIGHT, y - (n1 * u[1] + n2 * v[1]) * STRAIGHT) > 0.5) continue;
      const path = [...run("straight", n0), ...turn(a), ...run("straight", n1), ...turn(b), ...run("straight", n2), ...turn(c), ...run("straight", n3)];
      found.set(encode(path), path);
    }
  }
  return [...found.values()].sort((a, b) => a.length - b.length);
}

/** Açık hattı kapatan ek parçalar. Doğrudan yol yoksa hattın 180° dönmüş eşi eklenir; bu her zaman kapanır. */
export function closing(kinds: PieceKind[]): { add: PieceKind[]; clean: boolean } | null {
  const pieces = rebuild(kinds);
  if (!kinds.length || closure(pieces).closed) return null;
  const end = endPose(pieces);
  const turned = steps(0, end.heading);
  const options = connect(end, pieces[0].start).slice(0, 120);
  for (const rest of [12 - turned, 12 - turned - 24, 12 - turned + 24].filter((n) => Math.abs(n) <= 18)) {
    options.push([...turn(rest), ...kinds.map((k) => (isCurve(k) ? k : "straight" as const)), ...turn(rest)]);
  }
  const fits = options.filter((add) => add.length && kinds.length + add.length <= 500);
  const best = fits.find((add) => !overlaps(rebuild([...kinds, ...add])).size) ?? fits[0];
  return best ? { add: best, clean: !overlaps(rebuild([...kinds, ...best])).size } : null;
}

/** Kapalı hatta `at` konumuna düz ray girince, hattı kapalı tutacak eş düz rayın konumu. */
export function partner(kinds: PieceKind[], at: number): number | null {
  const pieces = rebuild(kinds), n = kinds.length;
  const heading = (i: number) => (i < n ? pieces[i].start.heading : endPose(pieces).heading);
  const away = (i: number) => Math.abs(((i - at + n) % n) - n / 2);
  let best: number | null = null;
  for (let i = 0; i <= n; i++) if (steps(heading(at), heading(i)) === 12 && (best === null || away(i) < away(best))) best = i;
  return best;
}

/** İmleci izleyen döşeme: imlece yaklaştıran parçayı ekler, geri gelince döşediklerini toplar. */
export function layToward(kinds: PieceKind[], floor: number, start: Pose, target: { x: number; y: number }): PieceKind[] {
  const next = [...kinds];
  const gap = (p: Pose) => Math.hypot(p.x - target.x, p.y - target.y);
  let poses = [start];
  for (const kind of next.slice(floor)) poses.push(endOf(kind, poses.at(-1)!));
  while (poses.length > 1 && gap(poses.at(-2)!) < gap(poses.at(-1)!)) { poses.pop(); next.pop(); }
  for (let i = 0; i < 40; i++) {
    const here = poses.at(-1)!;
    const best = (["straight", "curveLeft", "curveRight"] as const).map((kind) => ({ kind, pose: endOf(kind, here) })).sort((a, b) => gap(a.pose) - gap(b.pose))[0];
    if (gap(best.pose) >= gap(here) - 60) break;
    next.push(best.kind);
    poses.push(best.pose);
  }
  return next;
}

const angleGap = (a: number, b: number) => Math.abs(wrapAngle(a - b));
/** İki uç birbirine bakıyor mu (dışa dönük yönler ters). */
const facing = (a: Pose, b: Pose) => angleGap(a.heading, b.heading + Math.PI) < 0.03;
export const flip = (p: Pose): Pose => ({ ...p, heading: p.heading + Math.PI });

/** Sıradan ray tek yoldur; makasın yolları [düz, ayrım]. */
export function legsOf(p: Piece): Piece[] {
  if (!isTurnout(p.kind)) return [p];
  return [{ id: p.id, kind: "straight", start: p.start, size: 2 * STRAIGHT }, { id: p.id, kind: p.kind === "turnoutLeft" ? "curveLeft" : "curveRight", start: p.start, size: 2 * CURVE_DEG }];
}
/** Dışa bakan uçlar: 0 giriş, 1 düz çıkış, 2 ayrım çıkışı. */
export function portsOf(p: Piece): Pose[] {
  return [flip(p.start), ...legsOf(p).map((leg) => endOf(leg.kind, leg.start, leg.size))];
}

const oval = (straights: number): PieceKind[] => {
  const half: PieceKind[] = Array(12).fill("curveLeft");
  const run: PieceKind[] = Array(straights).fill("straight");
  return [...run, ...half, ...run, ...half];
};

const lap = (...parts: string[]): PieceKind[] => parts.flatMap(decode);

export const PRESETS: { id: string; name: string; note: string; kinds: PieceKind[] }[] = [
  { id: "circle", name: "Daire", note: "24 viraj, Ø1,5 m. En küçük kapalı hat.", kinds: Array(24).fill("curveLeft") },
  {
    id: "oval",
    name: "Oval",
    note: "24 viraj, 8 düz, 1 istasyon. Balkon veya teras için.",
    kinds: (() => {
      const k = oval(4);
      k.splice(2, 1, "station");
      return k;
    })(),
  },
  {
    id: "long",
    name: "Uzun oval",
    note: "24 viraj, 20 düz. Çimin kenarı boyunca uzun bir tur.",
    kinds: (() => {
      const k = oval(10);
      k.splice(5, 1, "station");
      return k;
    })(),
  },
  {
    id: "bean",
    name: "Fasulye",
    note: "Ters virajlı S geçişleri olan uzun tur. Yön değişimlerini dener.",
    kinds: (() => {
      const half: PieceKind[] = [
        ...Array(3).fill("straight"),
        ...Array(8).fill("curveLeft"),
        ...Array(4).fill("curveRight"),
        ...Array(8).fill("curveLeft"),
      ];
      const k = [...half, ...half];
      k.splice(1, 1, "station");
      return k;
    })(),
  },
  { id: "wave", name: "Dalgalı oval", note: "Uzun kenarları S çizen oval, 3,8 × 1,9 m.", kinds: lap("TSRRLLLLRRSSLLLLLLLLLLLL", "SSRRLLLLRRSSLLLLLLLLLLLL") },
  { id: "square", name: "Yuvarlak kare", note: "Dört eş kenar, 2,1 × 2,1 m. Ortası oyun alanı kalır.", kinds: lap("STSLLLLLL", ...Array(3).fill("SSSLLLLLL")) },
  { id: "bone", name: "Kemik", note: "İki ucu geniş, ortası dar uzun tur. 4,4 × 1,5 m.", kinds: lap("STSSRRR" + "L".repeat(18) + "RRR", "SSSSRRR" + "L".repeat(18) + "RRR") },
  { id: "trefoil", name: "Üç yaprak", note: "Üç büyük kol, arada ters virajlar. 3,1 × 3,3 m.", kinds: lap("T" + "L".repeat(12) + "SRRRR", ...Array(2).fill("S" + "L".repeat(12) + "SRRRR")) },
  { id: "clover", name: "Dört yapraklı yonca", note: "Dört yuvarlak kol, 4 × 4 m. Yaprakların içine ev veya ağaç koy.", kinds: lap("T" + "L".repeat(10) + "SRRRR", ...Array(3).fill("S" + "L".repeat(10) + "SRRRR")) },
  { id: "star", name: "Altı kollu yıldız", note: "84 parça, 16,5 m. Bahçe için en kıvrımlı tur, 4,7 × 5,2 m.", kinds: lap("TLLLLLLLLSRRRR", ...Array(5).fill("SLLLLLLLLSRRRR")) },
];

/** Makaslı hazır hatlar, adres biçiminde (layout.ts · readLayout). */
export const YARDS: { id: string; name: string; note: string; text: string }[] = [
  { id: "balloon", name: "İki ucu halkalı", note: "Tren uçtaki halkada döner, aynı yoldan geri gelir. Halkadan çıkarken makası çevir. 5,2 × 2,2 m. 6 kısa viraj ölçüye göre basılır.", text: "0,0,0:STSSARRR13.91LLLLLLLLLLLLLLLLLLLL12.67RRR13.77_0,0,180:ARRR13.91LLLLLLLLLLLLLLLLLLLL12.67RRR13.77" },
  { id: "passing", name: "Karşılaşma yolu", note: "Ovalin dışında ikinci yol. Bir tren beklerken öbürü geçer. 3,9 × 1,7 m, bir ara ray ölçüye göre basılır.", text: "2200,0,180:A_2200,0,0:SLLLLLLLLLLLLSSSSSTSSSSSSLLLLLLLLLLLLSBSSSSSS_575,-100.48,-30:LLSTS100LL" },
];

export function encode(kinds: PieceKind[]): string {
  const code: Record<PieceKind, string> = { straight: "S", curveLeft: "L", curveRight: "R", station: "T", bridge:'K',signal:'I',crossing:'G',shed:'D', turnoutLeft:'A', turnoutRight:'B' };
  return kinds.map((k) => code[k]).join("");
}

export function decode(text: string): PieceKind[] {
  const map: Record<string, PieceKind> = { S: "straight", L: "curveLeft", R: "curveRight", T: "station", K:'bridge',I:'signal',G:'crossing',D:'shed', A:'turnoutLeft', B:'turnoutRight' };
  return [...text.toUpperCase()].slice(0,500).map((c) => map[c]).filter(Boolean);
}
