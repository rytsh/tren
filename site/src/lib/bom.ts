import partsJson from "./generated/parts.json";
import field from './generated/saha.json';
import { PLAY_PARTS } from './playParts';
import { bridgeRuns, graphOf } from './layout';
import klasik from './generated/klasik.json';
import { LONG_BRIDGE, counts, encode, type Piece, type PieceKind } from "./track";

export interface PrintedPart {
  id: string;
  name_tr: string;
  phase?: number | string;
  file?: { stl?: string; "3mf"?: string; step?: string };
  bbox_mm?: [number, number, number];
  volume_mm3?: number;
  mass_g_petg?: number;
  qty_per_loco?: number;
  qty_per_tender?: number;
  qty_per_coach?: number;
  qty_per_straight_track?: number;
  qty_by_model?: Record<string, number>;
  qty_per_curve_track?: number;
  /** İstasyon rayı başına (şarj istasyonu tutucusu). */
  qty_per_station?: number;
  notes_tr?: string;
}

export interface Hardware {
  id: string;
  name_tr: string;
  qty_per_loco?: number;
  qty_per_tender?: number;
  qty_per_coach?: number;
  qty_per_track_piece?: number;
  qty_by_model?: Record<string, number>;
  qty_per_station?: number;
  spec?: string;
}

const data = partsJson as unknown as { parts?: PrintedPart[]; hardware?: Hardware[] };
export const PARTS: PrintedPart[] = data.parts ?? [];
export const HARDWARE: Hardware[] = data.hardware ?? [];

/** Trendeki araç adetleri, model id'sine göre (catalog.ts). */
export type Consist = Record<string, number>;

/** Eski qty_per_* alanlarının hangi modele karşılık geldiği; yeni parçalar qty_by_model taşır. */
const LEGACY: Record<string, "qty_per_loco" | "qty_per_tender" | "qty_per_coach"> = { "bd-040": "qty_per_loco", "tender-160": "qty_per_tender", "yolcu-250": "qty_per_coach" };
type Counted = { qty_by_model?: Record<string, number>; qty_per_loco?: number; qty_per_tender?: number; qty_per_coach?: number };
export function vehicleQty(item: Counted, consist: Consist) {
  let total = 0;
  for (const [model, count] of Object.entries(consist)) {
    if (!count) continue;
    const per = item.qty_by_model && model in item.qty_by_model ? item.qty_by_model[model] : LEGACY[model] ? (item[LEGACY[model]] ?? 0) : 0;
    total += (per ?? 0) * count;
  }
  return total;
}

export interface Line {
  key: string;
  name: string;
  qty: number;
  massG: number;
  note?: string;
  file?: string;
  group: "ray" | "araç" | "satın alma";
}

const TRACK_PART: Partial<Record<PieceKind, string>> = {
  straight: "ray_duz_200",
  station: "ray_duz_200",
  curveLeft: "ray_viraj_r750_15",
  curveRight: "ray_viraj_r750_15",
  signal:'ray_duz_200', bridge:'ray_duz_200', crossing:'ray_duz_200', shed:'ray_duz_200',
};

const FALLBACK_MASS: Record<string, number> = { ray_duz_200: 69, ray_viraj_r750_15: 71 };

export const FILAMENT_PRICE_PER_KG = 600;
export const SPOOL_G = 1000;

/** Klasik seri ve oyun vagonu parçaları: PETG, %100 dolu. */
export const classicMass = (file: string) => ((klasik as Record<string, { volume: number }>)[file]?.volume ?? 0) * 0.00127;

type Counts = Record<'straight'|'curveLeft'|'curveRight'|'station',number> & Partial<Record<PieceKind,number>>;
export function billOf(track: Piece[] | Counts, consist: Consist): Line[] {
  const layout = Array.isArray(track) ? track : [];
  const trackCounts: Counts = Array.isArray(track) ? counts(track.filter((p) => p.size === undefined)) : track;
  const byId = new Map(PARTS.map((p) => [p.id, p]));
  const lines: Line[] = [];
  const add = (key: string, qty: number, group: Line["group"], note?: string) => {
    if (qty <= 0) return;
    const part = byId.get(key);
    const unit = part?.mass_g_petg ?? FALLBACK_MASS[key] ?? 0;
    const existing = lines.find((l) => l.key === key);
    if (existing) {
      existing.qty += qty;
      existing.massG += unit * qty;
      return;
    }
    lines.push({ key, name: part?.name_tr ?? key, qty, massG: unit * qty, note: note ?? part?.notes_tr, file: part?.file?.stl, group });
  };
  for (const kind of Object.keys(trackCounts) as PieceKind[]) if (TRACK_PART[kind]) add(TRACK_PART[kind]!, trackCounts[kind] ?? 0, "ray");
  const custom = new Map<string, number>();
  for (const p of layout) if (p.size !== undefined) { const code = encode([p.kind]) + Math.round(p.size * 100) / 100; custom.set(code, (custom.get(code) ?? 0) + 1); }
  for (const [code, qty] of [...custom].sort()) {
    const curve = code[0] !== "S", size = Number(code.slice(1));
    lines.push({ key: `ara_ray_${code}`, name: `Ölçülü ara ray ${code}`, qty, group: "ray", massG: qty * (curve ? (size / 15) * 71 : (size / 200) * 69), note: `${curve ? `Viraj, ${tr.format(size)}°` : `Düz, ${tr.format(size)} mm`} · python cad/ara_ray.py ${code}` });
  }
  const accessory = (key:keyof typeof field, qty:number) => {
    if (!qty) return;
    const name=key.replaceAll('_',' ');
    lines.push({key:`saha/${key}`,name,group:'ray',qty,file:`saha/${key}.stl`,massG:field[key].volume*qty*.00129,note:'Saha prototipi · montaj ve baskı testi gerekli'});
  };
  for(const [kind,parts] of Object.entries({signal:{sinyal_ayak:1,sinyal_kafa:1},station:{sarj_yay_yatagi:1,sarj_kutu:1,sarj_kutu_kapak:1},bridge:{kopru_taban:1},crossing:{gecit_rampa:2,gecit_orta:1,bariyer_kol:1,servo_sehpa:1},shed:{depo_portal:2,depo_yan:2,depo_cati:2}})) {
    for (const [file,n] of Object.entries(parts)) accessory(file as keyof typeof field,(trackCounts[kind as PieceKind]??0)*n);
  }
  const runs = layout.length ? bridgeRuns(graphOf(layout)) : [], long = runs.filter((r) => r[0].lift === LONG_BRIDGE);
  const spans = long.reduce((n, r) => n + r.length, 0), joints = long.reduce((n, r) => n + r.length - 1, 0);
  accessory('kopru_kafes_uzun', spans * 2);
  accessory('kopru_kafes', ((trackCounts.bridge ?? 0) - spans) * 2);
  accessory('kopru_ek', joints * 4);
  const piers = new Map<number, number>();
  for (const r of runs) if (r[0].lift !== LONG_BRIDGE) piers.set(r[0].lift!, (piers.get(r[0].lift!) ?? 0) + r.length + 1);
  for (const [h, n] of [...piers].sort((a, b) => a[0] - b[0])) accessory(`kopru_ayak_${h}` as keyof typeof field, n);
  const legs = [...piers.values()].reduce((a, b) => a + b, 0);
  accessory('kopru_baslik', legs); accessory('kopru_pabuc', legs * 2);
  let switches = 0;
  for (const [kind, side] of [["turnoutLeft", "sol"], ["turnoutRight", "sag"]] as const) {
    const count = trackCounts[kind] ?? 0;
    switches += count;
    for (const part of ["on", "arka", "dil_duz", "dil_yay", "cubuk", "kutu"]) accessory(`makas_${side}_${part}` as keyof typeof field, count);
  }
  const buy = (key: string, name: string, qty: number, note: string) => { if (qty) lines.push({ key, name, qty, massG: 0, note, group: "satın alma" }); };
  buy("bridge_screw", "M3 × 16 cıvata + somun", legs * 4 + joints * 16, "Köprü: ayak başına 4, uzun kafesin her ekinde 16");
  buy("points_servo", "9 g mikro servo (SG90 ölçüsü)", switches, "Makas motoru; metal dişli MG90S de sığar");
  buy("points_switch", "Mini limit anahtarı, 9,5 mm delik aralığı", switches * 2, "Dillerin iki son konumunu doğrular");
  buy("points_screw", "M2 × 8 vida", switches * 8, "Servo 2, dil bağlantısı 2, anahtarlar 4");
  buy("points_pivot", "M3 × 14 vida", switches * 2, "Dil pimleri, alttan");
  buy("points_hood", "M3 × 10 vida", switches * 4, "Motor kutusu kapağı");
  for (const part of PARTS) {
    if (part.id === "ray_duz_200" || part.id === "ray_viraj_r750_15") continue;
    add(part.id, (part.qty_per_station ?? 0) * trackCounts.station, "ray");
    add(part.id, vehicleQty(part, consist), "araç");
  }
  for (const [id, parts] of Object.entries(PLAY_PARTS)) for (const [file, name, n] of parts) {
    const qty = (consist[id] ?? 0) * n;
    if (qty) lines.push({ key: `klasik/${file}`, name, qty, massG: classicMass(file) * qty, file: `klasik/${file}.stl`, group: "araç", note: "Klasik seri" });
  }
  const pieces = layout.length || Object.values(trackCounts).reduce((a, b) => a + b, 0);
  for (const hw of HARDWARE) {
    const qty = vehicleQty(hw, consist) + (hw.qty_per_track_piece ?? 0) * pieces + (hw.qty_per_station ?? 0) * trackCounts.station;
    if (qty > 0) lines.push({ key: hw.id, name: hw.name_tr, qty, massG: 0, note: hw.spec, group: "satın alma" });
  }
  return lines;
}

export function filament(lines: Line[]) {
  const grams = lines.reduce((s, l) => s + l.massG, 0);
  const withWaste = grams * 1.08;
  return {
    grams,
    withWaste,
    spools: Math.ceil(withWaste / SPOOL_G),
    cost: (withWaste / 1000) * FILAMENT_PRICE_PER_KG,
  };
}

export const tr = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
export const tr0 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
