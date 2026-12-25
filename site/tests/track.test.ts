import { describe, expect, it } from "vitest";
import { PRESETS, closing, layToward, overlaps, partner, rebuild, closure, endOf, bounds, totalLength, encode, decode, counts } from "../src/lib/track";
import { fromLegacy } from "../src/lib/layout";
import { billOf, PARTS, filament } from "../src/lib/bom";
import { network, readBranches, writeBranches, type Turnout } from '../src/lib/turnouts';

describe('Makaslar',()=>{
  it('saha modülleri düz hat uzunluğunu korur ve makası iki ray olarak saymaz',()=>{
    const kinds=decode('SSKIGD');
    const map=network(kinds,[{side:'left',at:0,tail:['signal']}],-1);
    expect(encode(kinds)).toBe('SSKIGD');
    expect(totalLength(map.route)).toBe(1200);
    const {pieces}=fromLegacy(kinds,'0AI');
    const lines=billOf(pieces,{});
    expect(lines.find(l=>l.key==='ray_duz_200')?.qty).toBe(5);
    expect(lines.find(l=>l.key==='saha/sinyal_kafa')?.qty).toBe(2);
    expect(lines.find(l=>l.key==='saha/makas_sol_on')?.massG).toBeGreaterThan(100);
    expect(lines.find(l=>l.key==='points_servo')?.qty).toBe(1);
  });
  const main=PRESETS[2].kinds;
  const forks:Turnout[]=[{at:0,side:'left',tail:['station']},{at:6,side:'right',tail:['straight','curveLeft']}];
  it('ana hat kapalı kalır, her kolun rotası ve stokları ayrıdır',()=>{
    const map=network(main,forks,-1);
    expect(closure(map.route).closed).toBe(true);
    expect(map.legs[0][2].start.y).toBeCloseTo(100.48,2);
    expect(map.legs[1][2].start.y).toBeCloseTo(-100.48,2);
    expect(network(main,forks,1).route).toEqual([...map.main.slice(0,6),...map.legs[1]].map(p=>p.turnout===false?{...p,turnout:true}:p));
    expect(map.stock.length).toBe(main.length-4+3);
    expect(counts(map.stock).station).toBe(2);
    expect(new Set(map.all.map(p=>p.id)).size).toBe(map.all.length);
  });
  it('kayıt iki kolu ve aktif rotayı korur, çakışan veya geçersiz konumları reddeder',()=>{
    expect(readBranches(main,writeBranches(forks,1))).toEqual({branches:forks,active:1});
    expect(readBranches(main,'0A.1B.999B.5A').branches).toHaveLength(1);
  });
});

describe("45 mm hat geometrisi", () => {
  it("düz modül 200 mm ve aynı yönde biter", () => {
    expect(endOf("straight",{x:0,y:0,heading:0})).toEqual({x:200,y:0,heading:0});
  });
  it("sağ ve sol viraj birbirinin aynasıdır", () => {
    const left=endOf("curveLeft",{x:0,y:0,heading:0});
    const right=endOf("curveRight",{x:0,y:0,heading:0});
    expect(left.x).toBeCloseTo(right.x); expect(left.y).toBeCloseTo(-right.y); expect(left.heading).toBeCloseTo(-right.heading);
  });
  for(const preset of PRESETS) it(`${preset.name} gerçek konum ve açıyla kapanır`, () => {
    const pieces=rebuild(preset.kinds), c=closure(pieces);
    expect(c.closed).toBe(true); expect(c.gap).toBeLessThan(.00001); expect(c.angle).toBeLessThan(.00001);
  });
  it("24 viraj 1500 mm çap ve 2πR uzunluk verir", () => {
    const pieces=rebuild(Array(24).fill("curveLeft")); const b=bounds(pieces);
    expect(b.width).toBeCloseTo(1500); expect(b.depth).toBeCloseTo(1500); expect(totalLength(pieces)).toBeCloseTo(1500*Math.PI);
  });
  it("tek açık düz hat kapalı sayılmaz", () => expect(closure(rebuild(["straight"])).closed).toBe(false));
  it("paylaşım kodu geri açılır ve aşırı büyük veri sınırlandırılır", () => {
    const kinds=PRESETS[3].kinds;
    expect(decode(encode(kinds))).toEqual(kinds); expect(decode("slrt?!")).toEqual(["straight","curveLeft","curveRight","station"]); expect(decode("S".repeat(9999))).toHaveLength(500);
  });
});

describe("Ray döşeme", () => {
  it("hazır hatlarda üst üste binen parça yoktur, çakışan hat bulunur", () => {
    for (const p of PRESETS) expect([...overlaps(rebuild(p.kinds))]).toEqual([]);
    expect(overlaps(rebuild(decode("L".repeat(26)))).size).toBeGreaterThan(0);
  });
  it("yarım kalan oval en kısa yoldan, düzensiz hat ise mutlaka kapanır", () => {
    for (const code of ["S", "SSLL", "SSSLLLLLLLLLLLL", "SSLLLLRRSLLSL", "RSRSSRLLRR", "LSLSLSRRSSL"]) {
      const kinds = decode(code), found = closing(kinds)!;
      expect(closure(rebuild([...kinds, ...found.add])).closed, code).toBe(true);
    }
    expect(closing(decode("SSSLLLLLLLLLLLL"))!.add).toHaveLength(15);
    expect(closing(PRESETS[0].kinds)).toBeNull();
  });
  it("kapalı hatta eklenen düz rayın eşi hattı kapalı tutar", () => {
    for (const p of PRESETS) for (const at of [0, 3, 9, p.kinds.length]) {
      const other = partner(p.kinds, at)!;
      const kinds = [...p.kinds];
      for (const i of [at, other].sort((a, b) => b - a)) kinds.splice(i, 0, "straight");
      expect(closure(rebuild(kinds)).closed).toBe(true);
    }
  });
  it("imleç ilerleyince döşer, geri gelince toplar", () => {
    const start = { x: 0, y: 0, heading: 0 };
    const far = layToward([], 0, start, { x: 1000, y: 0 });
    expect(encode(far)).toBe("SSSSS");
    expect(encode(layToward(far, 0, start, { x: 390, y: 10 }))).toBe("SS");
    expect(encode(layToward([], 0, start, { x: 700, y: 500 }))).toContain("L");
  });
});

describe("CAD kaynaklı parça listesi", () => {
  it("manifesto basılabilir parçaları içerir", () => {
    expect(PARTS.length).toBeGreaterThanOrEqual(27);
    expect(PARTS.every(p => p.file?.stl && p.file?.step && p.volume_mm3! > 0)).toBe(true);
  });
  it("uyarlama kartuşu ve mastar indirilebilir ama varsayılan tren BOM'una eklenmez", () => {
    const result=billOf(counts([]),{"bd-040":1,"tender-160":1,"yolcu-250":2});
    for (const id of ["kuplor_ayar_ayagi","kuplor_referans_kartus","kuplor_yukseklik_mastari"]) {
      expect(PARTS.find(p=>p.id===id)?.file?.stl).toBeTruthy();
      expect(result.find(l=>l.key===id)).toBeUndefined();
    }
  });
  it("2-4-0, tender ve iki tek akslı uç taşıyıcılı vagon: 4 kranklı + 2 küçük + 12 standart tekerlek", () => {
    const result=billOf(counts([]),{"bd-040":1,"tender-160":1,"yolcu-250":2});
    expect(result.find(l=>l.key==="tekerlek_test_d42")?.qty).toBe(12);
    expect(result.find(l=>l.key==="vagon_tek_aks_boji")?.qty).toBe(4);
    expect(result.find(l=>l.key==="vagon_boji")).toBeUndefined();
    expect(result.find(l=>l.key==="lok_yan_depo_sol")?.qty).toBe(1);
    expect(result.find(l=>l.key==="lok_yan_depo_sag")?.qty).toBe(1);
    expect(result.find(l=>l.key==="tekerlek_lok_d42")?.qty).toBe(4); expect(result.find(l=>l.key==="tekerlek_on_d28")?.qty).toBe(2);
    expect(result.find(l=>l.key==="tekerlek_lok_orta_d42")).toBeUndefined();
    expect(result.find(l=>l.key==="lok_on_boji")?.qty).toBe(1); expect(result.find(l=>l.key==="lok_silindir_tasiyici")?.qty).toBe(1);
    expect(result.find(l=>l.key==="lok_yan_kol")?.qty).toBe(2); expect(result.find(l=>l.key==="screw_m2_crank")?.qty).toBe(4);
    expect(result.find(l=>l.key==="loco_bogie_pivot")?.qty).toBe(2);
  });
  it("istasyon rayı düz ray ve şarj kontak tutucusu sayar, araç parçası eklemez", () => {
    const result=billOf({straight:3,station:2,curveLeft:12,curveRight:12},{});
    expect(result.find(l=>l.key==="ray_duz_200")?.qty).toBe(5); expect(result.find(l=>l.key==="ray_viraj_r750_15")?.qty).toBe(24);
    expect(result.find(l=>l.key==="saha/sarj_yay_yatagi")?.qty).toBe(2); expect(result.find(l=>l.key==="st_strip")?.qty).toBe(6);
    expect(result.filter(l=>l.group==="araç")).toHaveLength(0);
  });
  it("250 vagonlar kanca, halka ve ortak şasi alır, eski 220 vagon parçası almaz", () => {
    const result=billOf(counts([]),{"sarj-250":1,"radar-250":1});
    expect(result.find(l=>l.key==="kanca_250")?.qty).toBe(2); expect(result.find(l=>l.key==="halka_250")?.qty).toBe(2);
    expect(result.find(l=>l.key==="bus_jumper")?.qty).toBe(2); expect(result.find(l=>l.key==="tekerlek_test_d42")?.qty).toBe(8);
    expect(result.find(l=>l.key==="bearing_684zz")?.qty).toBe(8); expect(result.find(l=>l.key==="axle_4mm")?.qty).toBe(4);
    expect(result.find(l=>l.key==="vagon_platform_250")?.qty).toBe(1); expect(result.find(l=>l.key==="klasik/sarj_platform_kizak")?.qty).toBe(1);
    expect(result.find(l=>l.key==="sarj_kol")).toBeUndefined(); expect(result.find(l=>l.key==="klasik/sarj_kizak")?.qty).toBe(1);
    expect(result.find(l=>l.key==="vagon_govde")).toBeUndefined(); expect(result.find(l=>l.key==="ceki_kolu")).toBeUndefined();
    expect(result.find(l=>l.key==="klasik/radar_servo_tabla")?.qty).toBe(1); expect(result.find(l=>l.key==="radar_tof")?.qty).toBe(1); expect(result.find(l=>l.key==="radar_tabla")).toBeUndefined();
  });
  it("tam trende lokomotif–tender çeki koluyla, tender ve vagonlar kanca–halkayla bağlanır", () => {
    const result=billOf(counts([]),{"bd-040":1,"tender-160":1,"yolcu-250":2,"sarj-250":1});
    expect(result.find(l=>l.key==="ceki_kolu")?.qty).toBe(1);
    expect(result.find(l=>l.key==="kanca_250")?.qty).toBe(3);
    expect(result.find(l=>l.key==="halka_250")?.qty).toBe(4);
    expect(result.find(l=>l.key==="ring_pin_2mm")?.qty).toBe(4);
  });
  it("boş vagon üç fiş, priz kapağı ve priz sigortası alır", () => {
    const result=billOf(counts([]),{"bos-250":1}), qty=(key:string)=>result.find(l=>l.key===key)?.qty;
    expect([qty("bus_conn"),qty("outlet_fuse"),qty("klasik/oyun_priz_kapak")]).toEqual([3,1,1]);
  });
  it("boş hatta satın alma veya kütle eklemez", () => {
    const result=billOf(counts([]),{}); expect(result).toHaveLength(0); expect(filament(result).grams).toBe(0);
  });
});
