import { param } from "./params";

/**
 * Araçların hat önizlemesindeki ölçüleri: hepsi cad/params.json'dan. Yerel eksen: x araç boyu
 * (araç merkezi 0). `pivots`, aracın ray eksenine oturduğu noktalardır:
 * 2-4-0 lokomotifte iki döner pim, tenderde iki dingil, 250 vagonda iki tek akslı taşıyıcı pimi. `front`/`rear` bağlantı noktalarıdır:
 * lokomotif/tender çeki çatalı pimi ya da kanca/halka bağlantısında kiriş dış yüzü. Araçlar arası
 * mesafe linkGap'ten gelir (çeki kolu pim aralığı veya kanca–halka kiriş aralığı).
 */
export interface VehicleGeometry {
  /** CAD montaj 3MF'i (cad/out/3mf). */
  file: string;
  /** 3MF dünya koordinatındaki araç merkezi X (montaj ray modülü üstünde kurulur). */
  cadCentreX: number;
  pivots: [number, number];
  front: number;
  rear: number;
  /** Bağlantı türü: lokomotif/tender çeki çatalı (çeki kolu) veya kanca/halka (kiriş yüzü). */
  link: "fork" | "hook";
  /** Arka uç bağlantısı farklıysa (tender: önde çatal, arkada halka). */
  rearLink?: "fork" | "hook";
  /** Montajda açık modellenen şarj kolu: önizlemede kapatılır. */
  arm?: { mesh: string; x: number; y: number; swing: number };
  /** 2-4-0: motor ve ön araba ayrı gruplar olarak Z/yukarı ekseni çevresinde döner. */
  articulated?: { drivePin: number; driveCentre: number; pilotPin: number; pilotAxle: number; limit: number };
  singleAxleTrucks?: { centres: [number, number]; limit: number };
}

const DB = param("fork_pin_in");
const LOCO_REAR_PIN = param("cab_x0") + DB;
const TENDER_PIN = param("t_len") / 2 - DB;
const CAR_FACE = param("car_len") / 2;
const CAR_PIV = param("car_bogie_x");

const car250 = (file: string, more: Partial<VehicleGeometry> = {}): VehicleGeometry => ({
  file,
  cadCentreX: param("track_len"),
  pivots: [-CAR_PIV, CAR_PIV],
  front: CAR_FACE,
  rear: -CAR_FACE,
  link: "hook",
  singleAxleTrucks: { centres: [CAR_PIV, -CAR_PIV], limit: param("car_axle_swing") },
  ...more,
});

export const VEHICLES: Record<string, VehicleGeometry> = {
  // Model id eski kayıtlı hatları bozmamak için korunuyor; görünen isim BD 2-4-0.
  "bd-040": { file: "lokomotif_montaj", cadCentreX: param("track_len") / 2,
    pivots: [param("lb_pivot_world"), param("lt_pin_x")],
    front: param("loco_len") / 2, rear: LOCO_REAR_PIN, link: "fork",
    articulated: { drivePin: param("lb_pivot_world"), driveCentre: param("lb_x"),
      pilotPin: param("lt_pin_x"), pilotAxle: param("lt_axle_x"), limit: param("lb_stop_deg") } },
  "tender-160": { file: "tender_montaj", cadCentreX: param("track_len") / 2, pivots: [-param("wheelbase") / 2, param("wheelbase") / 2], front: TENDER_PIN, rear: -param("t_len") / 2, link: "fork", rearLink: "hook" },
  "yolcu-250": car250("yolcu250_montaj"),
  "sarj-250": car250("sarj250_montaj", { arm: { mesh: "SjArm", x: param("sj_px"), y: param("sj_py"), swing: param("sj_swing") } }),
  "enerji-250": car250("enerji250_montaj"),
  "ses-250": car250("ses250_montaj"),
  "gozlem-250": car250("gozlem250_montaj"),
  "radar-250": car250("radar250_montaj"),
  "bos-250": car250("bos250_montaj"),
  "sise-250": car250("sise250_montaj"),
  "damper-250": car250("damper250_montaj"),
  "ikram-250": car250("ikram250_montaj"),
  "telefon-250": car250("telefon250_montaj"),
};

export const vehicleOf = (id: string) => VEHICLES[id] ?? VEHICLES["yolcu-250"];

/** Öndekinin `rear` noktası → arkadakinin `front` noktası: çatallar arasında çeki kolu pim aralığı,
 * kanca–halka bağlantısında kiriş yüzleri arası. */
export function linkGap(ahead: VehicleGeometry, behind: VehicleGeometry) {
  if ((ahead.rearLink ?? ahead.link) === "hook" && behind.link === "hook") return param("cpl_gap");
  return param("db_pitch");
}
