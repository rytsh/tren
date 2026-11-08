import { PARTS, type PrintedPart } from "./bom";

export type ModelId = "bd-040" | "tender-160" | "yolcu-250" | "enerji-250" | "radar-250" | "sarj-250" | "ses-250" | "gozlem-250";
export type Family = "Lokomotif" | "Tender" | "Vagon";
/** TrenBus rolü: hatta güç verir mi, alır mı (docs/standart.md §3). */
export type BusRole = "besler" | "tüketir" | "ayrı devre";

export interface Model {
  id: ModelId;
  name: string;
  family: Family;
  kind: string;
  image: string;
  length: number;
  width: number;
  /** cad/out/3mf altındaki inceleme montajı; yoksa 3D sekmesi kapalıdır. */
  assembly?: string;
  /** Gövdesi de modellendi mi; yoksa yalnız ortak 250 şasinin CAD'i vardır. */
  body?: boolean;
  /** Eski adet alanı (qty_per_*) — yeni modellerde parts.json qty_by_model kullanılır. */
  quantity?: "qty_per_loco" | "qty_per_tender" | "qty_per_coach";
  description: string;
  notes: string[];
  featured: string[];
  bus: BusRole;
  /** Vagonun TrenBus üzerinden yaptığı işler. */
  functions: { name: string; detail: string }[];
  /** Işık açılınca çizimde yanan şeyler. */
  lights: string;
  anatomy?: string;
}

const COMMON_CAR = ["tekerlek_test_d42", "vagon_tek_aks_boji", "kanca_250", "halka_250", "vagon_platform_250"];
const SARJ_CAR = ["tekerlek_test_d42", "vagon_tek_aks_boji", "kanca_250", "halka_250", "sarj_platform"];

export const MODELS: Model[] = [
  { id: "bd-040", name: "BD 2-4-0", family: "Lokomotif", kind: "Lokomotif", image: "locomotive", length: 300, width: 95, assembly: "lokomotif_montaj", body: true, quantity: "qty_per_loco", description: "Yan depolu tank lokomotifi görünümü, kısa baca ve çerçeveli kabin. Arkada motor bojisi, önde küçük döner araba; motor, yan kol ve silindirler birlikte döner.", notes: ["45 mm hat açıklığı", "Sökülebilir yan depolar ve tutamaklar", "İki bağımsız Z dönme pimi", "30:1 sonsuz vida"], featured: ["lok_yan_depo_sol", "lok_yan_depo_sag", "tekerlek_lok_d42", "tekerlek_on_d28", "lok_on_boji", "lok_silindir_tasiyici", "lok_yan_kol", "sasi_motorlu_040"], bus: "besler", functions: [{ name: "Çekiş", detail: "Motor bojisinde RS-370, 30:1 sonsuz vida" }, { name: "Yönetici", detail: "hız, yön ve komutları CAN'e yayınlar" }, { name: "Fener", detail: "5 mm LED, Ø10 lens" }], lights: "ön fener", anatomy: "worm-drive" },
  { id: "tender-160", name: "Tender 160", family: "Tender", kind: "Tender", image: "tender", length: 160, width: 90, assembly: "tender_montaj", body: true, quantity: "qty_per_tender", description: "Kömürlük görünümünün altında ana 2S pil paketi. Kaldırılabilir kapak; önde lokomotife çeki çatalı, arkada vagon kancasına düşen halka.", notes: ["160 mm gövde", "2S pil için hacim", "Sökülebilir üst kapak"], featured: ["tekerlek_test_d42", "tender_sasi", "tender_platform", "tender_depo", "tender_kapak"], bus: "besler", functions: [{ name: "Ana pil", detail: "2S Li-ion, 7,4 V nominal" }, { name: "BAT+ besleme", detail: "ideal diyot + akım sınırı ile hatta" }], lights: "—" },
  { id: "yolcu-250", anatomy: "coupler", name: "Yolcu 250", family: "Vagon", kind: "Yolcu vagonu", image: "car-yolcu", length: 250, width: 90, assembly: "yolcu250_montaj", body: true, description: "Sekiz pencere, iki kapı, çatı altında sıcak beyaz LED şerit. Standart 250 mm şasinin temel vagonu.", notes: ["250 × 90 mm şasi", "8 pencere, şeffaf pencere bandı", "Çatı altı LED şerit"], featured: [...COMMON_CAR, "yolcu_govde", "yolcu_cati"], bus: "tüketir", functions: [{ name: "İç aydınlatma", detail: "LED şerit, CAN ile aç/kapa ve parlaklık" }, { name: "Kuyruk lambaları", detail: "son araçsa kırmızı" }], lights: "pencereler ve kuyruk lambaları" },
  { id: "enerji-250", anatomy: "coupler", name: "Enerji 250", family: "Vagon", kind: "Enerji vagonu", image: "car-enerji", length: 250, width: 90, assembly: "enerji250_montaj", body: true, description: "Kapalı yük vagonu görünümünde ek 2S paket ve BMS. Yan kapakta beş kademeli gerilim göstergesi.", notes: ["Ek 2S paket + BMS bölmesi", "Panjur ızgaraları", "Çatıda servis kapağı"], featured: [...COMMON_CAR, "enerji_govde", "enerji_cati"], bus: "besler", functions: [{ name: "Ek pil", detail: "hatta ikinci besleyici, ideal diyot ile" }, { name: "Gösterge", detail: "pil seviyesi, CAN'e telemetri" }], lights: "gerilim göstergesi" },
  { id: "radar-250", anatomy: "coupler", name: "Radar 250", family: "Vagon", kind: "Radar vagonu", image: "car-radar", length: 250, width: 90, assembly: "radar250_montaj", body: true, description: "Kısa kabin ve açık platform. Dönen tabla üstünde çanak anten; kabin çatısında uyarı lambası.", notes: ["Ø60 dönen tabla, N20 dişli motor", "Ayrı basılan çanak anten", "Toplam yükseklik ≤ 160 mm"], featured: [...COMMON_CAR, "radar_kabin", "radar_tabla", "radar_anten"], bus: "tüketir", functions: [{ name: "Dönen anten", detail: "N20 motor, sınırlı ya da sürekli dönüş" }, { name: "Mesafe sensörü", detail: "önündeki engeli CAN'e bildirir (öneri)" }, { name: "Uyarı lambası", detail: "dönerken yanıp söner" }], lights: "uyarı lambası ve kabin" },
  { id: "sarj-250", anatomy: "charging-station", name: "Şarj 250", family: "Vagon", kind: "Şarj vagonu", image: "car-sarj", length: 250, width: 90, assembly: "sarj250_montaj", body: true, description: "Alçak kasa; yan cebinden kapı gibi açılan üst (+) ve alt (−) şarj kolu, yanında şarj durumu ışık çubuğu.", notes: ["İki döner şarj kolu, tek mikro servo", "Kapalıyken yan cepte, dışarı taşmaz", "10 kademeli ışık çubuğu"], featured: [...SARJ_CAR, "sarj_govde", "sarj_kol", "sarj_istasyon"], bus: "ayrı devre", functions: [{ name: "İstasyon şarjı", detail: "kollar istasyondaki iki pirinç raya basar; şarj akımı TrenBus'tan geçmez" }, { name: "Durum çubuğu", detail: "şarj seviyesini gösterir, CAN'e telemetri" }], lights: "şarj durumu çubuğu" },
  { id: "ses-250", anatomy: "coupler", name: "Ses 250", family: "Vagon", kind: "Ses vagonu", image: "car-ses", length: 250, width: 90, assembly: "ses250_montaj", body: true, description: "Posta/bagaj vagonu görünümü; iki yanda 40 mm hoparlör, çatıda düdük borusu.", notes: ["2 × 40 mm hoparlör yuvası", "İçte amfi kartı cebi", "Kayar kapılar"], featured: [...COMMON_CAR, "ses_govde", "ses_cati"], bus: "tüketir", functions: [{ name: "Düdük ve buhar sesi", detail: "hıza bağlı, lokomotif komutuyla" }, { name: "Anons", detail: "istasyona yaklaşınca (öneri)" }], lights: "hoparlör halkaları ve posta penceresi" },
  { id: "gozlem-250", anatomy: "coupler", name: "Gözlem 250", family: "Vagon", kind: "Gözlem vagonu", image: "car-gozlem", length: 250, width: 90, assembly: "gozlem250_montaj", body: true, description: "Geniş pencereler, çatıda camlı kubbe ve kamera; arkada korkuluklu balkon. Trenin son vagonu.", notes: ["Camlı gözlem kubbesi", "Kamera yuvası", "Balkon ve fener"], featured: [...COMMON_CAR, "gozlem_govde", "gozlem_kubbe"], bus: "tüketir", functions: [{ name: "Kamera", detail: "hat görüntüsü (öneri, Wi-Fi ayrı)" }, { name: "Kuyruk feneri", detail: "son araç işareti" }, { name: "İç ışık", detail: "kubbe ve pencereler" }], lights: "kubbe, pencereler ve balkon feneri" },
];

const ALIAS: Record<string, ModelId> = { "coach-220": "yolcu-250" };

export function modelById(id?: string): Model {
  const key = (id && ALIAS[id]) || id;
  return MODELS.find((m) => m.id === key) ?? MODELS[0];
}

type WithModelQty = PrintedPart & { qty_by_model?: Record<string, number> };
export function qtyOf(part: PrintedPart, id: string) {
  const m = modelById(id);
  const byModel = (part as WithModelQty).qty_by_model;
  if (byModel && m.id in byModel) return byModel[m.id] ?? 0;
  return m.quantity ? (part[m.quantity] ?? 0) : 0;
}
export function modelParts(id: string) { return PARTS.filter((p) => qtyOf(p, id) > 0); }
export function partCount(id: string) { return modelParts(id).reduce((s, p) => s + qtyOf(p, id), 0); }
/** CAD dosyaları üretilmiş mi: parça listesinde en az bir parça varsa evet (gövdesiz vagonda yalnız şasi). */
export function hasCad(id: string) { return modelParts(id).length > 0; }
/** Aracın gövdesi dahil bütün parçaları modellendi mi. */
export function hasBody(id: string) { return Boolean(modelById(id).body) && hasCad(id); }

export function partImage(id: string) {
  if (id.includes("tekerlek")) return "part-wheel";
  if (id.startsWith("ray")) return "part-track";
  if (id.includes("kazan") || id.includes("baca") || id.includes("dom")) return "part-boiler";
  if (id.includes("boji") || id.includes("sasi")) return "part-bogie";
  return null;
}
