import { PARTS, type PrintedPart } from "./bom";

export type ModelId = "bd-040" | "tender-160" | "yolcu-250" | "enerji-250" | "radar-250" | "sarj-250" | "ses-250" | "gozlem-250" | "bos-250" | "sise-250" | "damper-250" | "ikram-250" | "telefon-250";
export type Family = "Lokomotif" | "Tender" | "Vagon" | "Oyun";
/** TrenBus rolü: hatta güç verir mi, alır mı (docs/standart.md §3). */
export type BusRole = "yönetir" | "besler" | "tüketir" | "ayrı devre" | "geçirir";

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

export const MODELS: Model[] = [
  { id: "bd-040", name: "BD 2-4-0", family: "Lokomotif", kind: "Lokomotif", image: "locomotive", length: 300, width: 95, assembly: "lokomotif_montaj", body: true, quantity: "qty_per_loco", description: "Yan depolu tank lokomotifi görünümü, kısa baca ve çerçeveli kabin. Arkada motor bojisi, önde küçük döner araba; motor, yan kol ve silindirler birlikte döner.", notes: ["45 mm hat açıklığı", "Sökülebilir yan depolar ve tutamaklar", "İki bağımsız Z dönme pimi", "N20 motor, dişliyle dört tekerlekten çekiş", "Bacadan gerçek su buharı"], featured: ["lok_yan_depo_sol", "lok_yan_depo_sag", "tekerlek_lok_d42", "tekerlek_on_d28", "lok_on_boji", "lok_silindir_tasiyici", "lok_yan_kol"], bus: "yönetir", functions: [{ name: "Çekiş", detail: "N20 redüktörlü motor, dört dişliyle iki aksı da çevirir; tekerleklerde lastik halka" }, { name: "Yönetici", detail: "hız, yön ve komutları CAN'e yayınlar" }, { name: "Buhar", detail: "bacada ultrasonik disk, kum domundan su doldurulur" }, { name: "Fener", detail: "5 mm LED, Ø10 lens" }], lights: "ön fener", anatomy: "n20-drive" },
  { id: "tender-160", anatomy: "trenbus", name: "Tender 160", family: "Tender", kind: "Tender", image: "tender", length: 160, width: 90, assembly: "tender_montaj", body: true, quantity: "qty_per_tender", description: "Kömürlük görünümünün altında ana 2S pil paketi. Kaldırılabilir kapak; önde lokomotife çeki çatalı, arkada vagon kancasına düşen halka.", notes: ["160 mm gövde", "2S pil için hacim", "Sökülebilir üst kapak"], featured: ["tekerlek_test_d42", "tender_sasi", "tender_platform", "tender_depo", "tender_kapak"], bus: "besler", functions: [{ name: "Ana pil", detail: "2S Li-ion, 7,4 V nominal" }, { name: "BAT+ besleme", detail: "ideal diyot + akım sınırı ile hatta" }], lights: "—" },
  { id: "yolcu-250", anatomy: "coupler", name: "Yolcu 250", family: "Vagon", kind: "Yolcu vagonu", image: "car-yolcu", length: 250, width: 90, assembly: "yolcu250_montaj", body: true, description: "Sekiz pencere, iki kapı, çatı altında sıcak beyaz LED şerit. Standart 250 mm şasinin temel vagonu.", notes: ["250 × 90 mm şasi", "8 pencere, şeffaf pencere bandı", "Çatı altı LED şerit"], featured: [...COMMON_CAR, "yolcu_govde", "yolcu_cati"], bus: "tüketir", functions: [{ name: "İç aydınlatma", detail: "LED şerit, CAN ile aç/kapa ve parlaklık" }, { name: "Kuyruk lambaları", detail: "son araçsa kırmızı" }], lights: "pencereler ve kuyruk lambaları" },
  { id: "enerji-250", anatomy: "coupler", name: "Enerji 250", family: "Vagon", kind: "Enerji vagonu", image: "car-enerji", length: 250, width: 90, assembly: "enerji250_montaj", body: true, description: "Kapalı yük vagonu görünümünde ek 2S paket ve BMS. Yan kapakta beş kademeli gerilim göstergesi.", notes: ["Ek 2S paket + BMS bölmesi", "Panjur ızgaraları", "Çatıda servis kapağı"], featured: [...COMMON_CAR, "enerji_govde", "enerji_cati"], bus: "besler", functions: [{ name: "Ek pil", detail: "hatta ikinci besleyici, ideal diyot ile" }, { name: "Gösterge", detail: "pil seviyesi, CAN'e telemetri" }], lights: "gerilim göstergesi" },
  { id: "radar-250", anatomy: "radar-sweep", name: "Radar 250", family: "Vagon", kind: "Radar vagonu", image: "car-radar", length: 250, width: 90, assembly: "radar250_montaj", body: true, description: "Çanak 180 derece döner, ortasındaki lazer sensör 1,3 metreye kadar engelleri ölçer. Telefonda gerçek radar ekranı görünür; elini yaklaştırınca tren düdük çalabilir.", notes: ["VL53L1X mesafe sensörü", "9 g servo, 19 yön", "Düdük için Ses vagonu gerekir"], featured: [...COMMON_CAR, "radar_kabin", "radar_direk", "radar_cati"], bus: "tüketir", functions: [{ name: "Çevre taraması", detail: "10 derecede bir ölçer, telefona çizer" }, { name: "Radar düdüğü", detail: "25 cm’den yakın elde düdük çalar" }], lights: "uyarı lambası ve kabin" },
  { id: "sarj-250", anatomy: "charging-station", name: "Şarj 250", family: "Vagon", kind: "Şarj vagonu", image: "car-sarj", length: 250, width: 90, assembly: "sarj250_montaj", body: true, description: "Altındaki kızak istasyonda rayların arasındaki üç yaylı şeride değer ve şarj başlar. Kol, servo veya fiş takma yok. Evde yan taraftaki USB-C ağzı da kullanılır.", notes: ["Oynar parça yalnız istasyondaki yaylar", "Artı ortada, eksi iki yanda", "10 kademeli ışık çubuğu"], featured: ["tekerlek_test_d42", "vagon_tek_aks_boji", "kanca_250", "halka_250", "sarj_cati"], bus: "ayrı devre", functions: [{ name: "İstasyon şarjı", detail: "vagon durunca mıknatısla açılan 5 V, üç şeritten" }, { name: "USB-C şarj", detail: "IP2326 modülü 5 V’tan 2S paketi dengeleyerek doldurur" }, { name: "Durum çubuğu", detail: "şarj seviyesini gösterir, CAN'e telemetri" }], lights: "şarj durumu çubuğu" },
  { id: "ses-250", anatomy: "coupler", name: "Ses 250", family: "Vagon", kind: "Ses vagonu", image: "car-ses", length: 250, width: 90, assembly: "ses250_montaj", body: true, description: "Posta/bagaj vagonu görünümü; iki yanda 40 mm hoparlör, çatıda düdük borusu.", notes: ["2 × 40 mm hoparlör yuvası", "İçte amfi kartı cebi", "Kayar kapılar"], featured: [...COMMON_CAR, "ses_govde", "ses_cati"], bus: "tüketir", functions: [{ name: "Düdük ve buhar sesi", detail: "hıza bağlı, lokomotif komutuyla" }, { name: "Anons", detail: "istasyona yaklaşınca (öneri)" }], lights: "hoparlör halkaları ve posta penceresi" },
  { id: "gozlem-250", anatomy: "coupler", name: "Gözlem 250", family: "Vagon", kind: "Gözlem vagonu", image: "car-gozlem", length: 250, width: 90, assembly: "gozlem250_montaj", body: true, description: "Geniş pencereler, çatıda camlı kubbe ve kamera; arkada korkuluklu balkon. Trenin son vagonu.", notes: ["Camlı gözlem kubbesi", "Kamera yuvası", "Balkon ve fener"], featured: [...COMMON_CAR, "gozlem_govde", "gozlem_kubbe"], bus: "tüketir", functions: [{ name: "Kamera", detail: "hat görüntüsü (öneri, Wi-Fi ayrı)" }, { name: "Kuyruk feneri", detail: "son araç işareti" }, { name: "İç ışık", detail: "kubbe ve pencereler" }], lights: "kubbe, pencereler ve balkon feneri" },
  { id: "bos-250", anatomy: "coupler", name: "Boş 250", family: "Oyun", kind: "LEGO uyumlu açık vagon", image: "car-bos", length: 250, width: 90, assembly: "bos250_montaj", body: true, description: "Tabanı baştan başa LEGO uyumlu düğmelerle kaplı. Üstüne ev, vinç, figür veya istediğin yükü tak.", notes: ["24 × 10, toplam 240 düğme", "Köşede kapaklı aksesuar prizi", "8 mm aralık, Ø4,8 mm düğme", "Önce numuneyle geçmeyi dene"], featured: ["tekerlek_test_d42", "vagon_tek_aks_boji", "vagon_platform_250"], bus: "geçirir", functions: [{ name: "Kendi yükün", detail: "LEGO parçalarını doğrudan tak" }], lights: "yok" },
  { id: "sise-250", anatomy: "coupler", name: "Şişe 250", family: "Oyun", kind: "İçecek vagonu", image: "car-sise", length: 250, width: 90, assembly: "sise250_montaj", body: true, description: "İki dik yuva. 330 ml kutu veya 500 ml kola şişesi taşır. Takılan ara halkalarla ince uzun şişe ve ince kutular da sallanmadan durur.", notes: ["İki yuva, Ø70 mm", "Yan pencereler", "İnce şişe için Ø58 ve Ø53 halka"], featured: ["tekerlek_test_d42", "vagon_tek_aks_boji", "vagon_platform_250"], bus: "geçirir", functions: [{ name: "İki şişe", detail: "Ø68, halkayla Ø58 veya Ø53 mm" }], lights: "yok" },
  { id: "damper-250", anatomy: "damper-drive", name: "Damper 250", family: "Oyun", kind: "Motorlu devrilen vagon", image: "car-damper", length: 250, width: 90, assembly: "damper250_montaj", body: true, description: "Kasası telefondan verilen komutla sağa veya sola 120 derece devrilir. Boncuk, leblebi veya lego gibi hafif yükleri boşaltır, sonra kendini düzeltir.", notes: ["MG90S servo, 30:21 dişli", "Tren dururken çalışır", "Hafif yük: ilk denemede 200 g"], featured: ["tekerlek_test_d42", "vagon_tek_aks_boji", "vagon_platform_250"], bus: "tüketir", functions: [{ name: "Uzaktan boşaltma", detail: "iki yana 120 derece, komut kesilince düzelir" }], lights: "yok" },
  { id: "ikram-250", anatomy: "coupler", name: "İkram 250", family: "Oyun", kind: "Atıştırmalık vagonu", image: "car-ikram", length: 250, width: 90, assembly: "ikram250_montaj", body: true, description: "Yan yana üç çıkarılabilir kase. Çerez, zeytin veya küçük parçalar için; kaseler ayrı yıkanır.", notes: ["Üç kase", "Kaseler elle çıkar", "Alçak tepsi"], featured: ["tekerlek_test_d42", "vagon_tek_aks_boji", "vagon_platform_250"], bus: "geçirir", functions: [{ name: "Üç kase", detail: "64 × 78 × 35 mm, elle çıkar" }], lights: "yok" },
  { id: "telefon-250", anatomy: "coupler", name: "Telefon 250", family: "Oyun", kind: "Telefon ve kalem vagonu", image: "car-telefon", length: 250, width: 90, assembly: "telefon250_montaj", body: true, description: "Telefonu dik tutan yarık ve dört kalem gözü. Telefon kamerasıyla trenin gözünden video çekebilirsin.", notes: ["13 mm telefon yarığı", "Boyuna ve enine duruş", "Dört kalem gözü"], featured: ["tekerlek_test_d42", "vagon_tek_aks_boji", "vagon_platform_250"], bus: "geçirir", functions: [{ name: "Telefon standı", detail: "13 mm’ye kadar, kılıfla birlikte" }], lights: "yok" },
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
