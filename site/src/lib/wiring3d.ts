import * as T from 'three';
import { param } from './params';
import { Kit, WIRE, type Point } from './electronics';

// CAD eksenleri: +X ön, +Z yukarı, aks z = 0. Görüntüleyici mm ve Y yukarı kullanır.
const origin = param('axle_h') + param('rail_h') + param('tie_t');
const socketZ = param('bus_conn_z');
const deck = param('fp_z') + param('fp_t');
const colours = [WIRE.bat, WIRE.canh, WIRE.canl, WIRE.gnd];
const xyz = ([x, y, z]: Point) => new T.Vector3(x, z + origin, -y);

export interface Part { name: string; note: string; at: Point; size?: number }
export interface Harness {
  group: T.Group; ports: T.Group; parts: { name: string; note: string; at: T.Vector3; size: number }[];
  portAt: (sign: number) => T.Vector3; note: string; dispose: () => void;
}
const upright = (kit: Kit) => { kit.root.rotation.x = -Math.PI / 2; kit.root.position.y = origin; return kit; };

/** Tender arka yüzü ile ilk vagon arasındaki elle takılan ara kablo. */
export function jumper(carX: number) {
  const kit = upright(new Kit());
  const a = param('t_tank_x0'), b = carX + param('car_body_l') / 2;
  for (const [x, sign] of [[a, -1], [b, 1]]) kit.box(kit.root, [x + sign * 5, 0, socketZ], [8, 13, 7], kit.mat(0xf5ecd2));
  colours.forEach((color, i) => {
    const d = (i - 1.5) * 2.5;
    kit.wire(Array.from({ length: 21 }, (_, j): Point => {
      const t = j / 20, angle = Math.PI * t;
      return [a - 9 + (b - a + 18) * t, d * Math.cos(angle), socketZ + (20 + d) * Math.sin(angle)];
    }), color, .75);
  });
  return { group: kit.root, dispose: () => kit.dispose() };
}

/** Tutucudan inip tabandaki kapalı kanalda ilerleyen damar; `s` ön (1) veya arka (-1) uç. */
const ductEnd = (s: number, d: number): Point[] => [[s * 107.4, s * d * 1.3, socketZ], [s * 105.4, d, socketZ - 2], [s * 105.4, d, deck + 5], [s * 103, d, deck + 1.7], [s * 92, d, deck + 1.7], [s * 80, d - 13, deck + 1.7]];

export function harness(assembly: string): Harness {
  const kit = upright(new Kit()), port = upright(new Kit());
  const parts: Part[] = [];
  const part = (name: string, note: string, at: Point, size = 40) => parts.push({ name, note, at, size });
  const done = (portAt: (sign: number) => Point, note: string): Harness => ({
    group: kit.root, ports: port.root, note, portAt: (sign) => xyz(portAt(sign)),
    parts: parts.map((p) => ({ name: p.name, note: p.note, at: xyz(p.at), size: p.size ?? 40 })),
    dispose: () => { kit.dispose(); port.dispose(); },
  });
  const ivory = port.mat(0xf5ecd2), dark = port.mat(0x262330);

  if (assembly === 'lokomotif') {
    kit.box(kit.root, [-107, 0, deck + 1.3], [54, 64, 2.6], kit.mat(0xdbc89a));
    const z = deck + 4.6;
    for (const [x, y] of [[-107, -18], [-120, 4], [-93, 4], [-120, 23]]) kit.box(kit.root, [x, y, deck + 3.6], [12, 8, 2], kit.mat(0xcdb884));
    const cpu = kit.devkit([-107, -18, z]), can = kit.canModule([-121, 4, z]), drv = kit.driver([-92, 4, z]), reg = kit.buck([-121, 23, z]);
    const sw = kit.toggle([-90, 24, deck + 7.2]);
    port.box(port.root, [-146, -10, 56], [12, 14, 7], ivory); port.box(port.root, [-146, 12, 56], [12, 10, 8], dark);
    for (const s of [-1, 1]) port.box(port.root, [-152.1, 12 + s * 2.4, 56], [.4, 2.6, 3], port.metal(0xd9a93a));
    // CAN çifti: 1 ve 4 numaralı uçlar kabinde yalıtılır.
    kit.wire([[-140, -11.2, 56], [-132, -10, 56], [-126, -2, 54], [-106, 2, 50], can.h], WIRE.canh); kit.wire([[-140, -8.8, 56], [-132, -7, 56], [-126, 0, 52], [-105, -1, 48], can.l], WIRE.canl);
    // Çekiş çifti: anahtardan önce regülatöre ayrılır.
    kit.wire([[-140, 14.4, 56], [-128, 22, 58], [-108, 28, 52], [-98, 28, 38], sw.a], WIRE.bat, 1.1); kit.wire([[-140, 9.6, 56], [-124, 13, 57], [-106, 14, 54], drv.gnd], WIRE.gnd, 1.1);
    kit.wire([[-128, 22, 58], [-131, 31, 50], reg.in], WIRE.bat); kit.wire([[-124, 13, 57], [-133, 15, 48], reg.gndIn], WIRE.gnd);
    kit.wire([sw.b, [-82, 24, 36], [-82, 16, 50], [-96, 13, 52], drv.vm], WIRE.bat, 1);
    kit.link(reg.out, cpu.v5, WIRE.v5, 14); kit.link(reg.gnd, cpu.gnd, WIRE.gnd, 16);
    kit.link(cpu.v33, can.v33, WIRE.v33, 7); kit.link(cpu.gnd2, can.gnd, WIRE.gnd, 11); kit.link(cpu.tx, can.d, WIRE.sig, 9); kit.link(cpu.rx, can.r, WIRE.sig, 12);
    kit.link(cpu.io6, drv.in1, WIRE.sig, 8); kit.link(cpu.io7, drv.in2, WIRE.sig, 10); kit.link(cpu.gnd3, drv.gnd2, WIRE.gnd, 6);
    for (const [s, from, color] of [[-1, drv.out1, WIRE.motor], [1, drv.out2, 0x6554af]] as [number, Point, number][])
      kit.wire([from, [from[0] + 2, from[1], from[2] + 7], [-76, 8 + s, 48], [-62, s * 2, 43], [-48, 4 + s * 2, 32], [-32, 14 + s, 20], [-26 + s * 2.6, 19.5, 10], [-26 + s * 2.6, 17.6, 0]], color, .8);
    // Buhar: MOSFET modülü 5 V'u keser, sürücü kartı kazanın altında, disk bacanın dibinde.
    const fet = kit.mosfet([18, 0, 36]), chim = param('chim_x');
    kit.box(kit.root, [40, 0, 34], [16, 20, 1.6], kit.mat(0x1f3a78)); kit.box(kit.root, [40, 3, 37], [7, 7, 4.4], kit.mat(0x55585a, .3)); kit.box(kit.root, [37, -5, 36], [5, 4, 1.6], kit.mat(0x1f2124));
    kit.cyl(kit.root, [chim, 0, 65], 4, 40, kit.mat(0xfbf8ee, 0, 1)); kit.cyl(kit.root, [chim, 0, 87], 10, 1.4, kit.mat(0xe9e6da)); kit.cyl(kit.root, [chim, 0, 87.9], 7.8, .5, kit.metal(0xd9a93a)); kit.cyl(kit.root, [chim, 0, 88.3], 3.6, .4, kit.metal());
    kit.wire([reg.out, [-108, 32, 56], [-76, 26, 58], [-20, 14, 60], [8, 10, 52], fet.v5], WIRE.v5, .7); kit.wire([reg.gnd, [-108, 14, 58], [-74, 20, 60], [-20, 10, 62], [10, 8, 54], fet.gnd], WIRE.gnd, .7);
    kit.wire([cpu.io1, [-86, -10, 58], [-70, -6, 62], [-20, -4, 62], [6, -6, 54], fet.gate], WIRE.sig, .55);
    kit.wire([fet.plus, [20, 12, 44], [32, 9, 37]], WIRE.v5, .7); kit.wire([fet.minus, [28, 8, 44], [34, -9, 37]], WIRE.gnd, .7);
    for (const s of [-1, 1]) kit.wire([[47, s * 4, 36], [60, s * 24, 52], [84, s * 25, 76], [chim - 14, s * 3, 88], [chim - 8, s * 2, 88]], s > 0 ? 0xb3262a : WIRE.gnd, .55);
    part('Buhar diski', '20 mm ultrasonik disk. Suyu ısıtmadan çok ince damlalara ayırır, sis bacadan çıkar.', [chim, 0, 87], 40);
    part('Su deposu', 'Yaklaşık 35 ml. Kum domunu çekip çıkar, şırıngayla su doldur. Fitil suyu diske taşır.', [86, 0, 52], 60);
    part('Buhar sürücüsü', 'Diski çalıştıran 5 V kart. Yanındaki MOSFET ile telefondan açılır.', [30, 0, 38], 40);
    const lamp = kit.led([146, 0, param('lamp_z')]);
    kit.wire([cpu.io10, [-88, -29, 60], [-78, -14, 80], [-40, -8, 84], [100, -4, 82], [136, -1.5, 78], lamp[0]], WIRE.sig, .5); kit.wire([cpu.gnd3, [-84, -27, 58], [-76, -11, 78], [-40, -5, 81], [100, -1, 79], [136, 1.5, 76], lamp[1]], WIRE.gnd, .5);
    part('N20 motor', '6 V redüktörlü motor. İki aks arasında enine durur, sarı dişlilerle iki aksı da çevirir.', [-26, 4, 0], 55);
    part('ESP32-C3', 'Trenin ana bilgisayarı. Telefonun bağlandığı Wi-Fi ağını açar.', [-107, -18, 42]);
    part('Motor sürücü', 'DRV8833. İşlemcinin komutuyla motorun yönünü ve hızını ayarlar.', [-92, 4, 42], 30);
    part('CAN modülü', 'Vagonlarla konuşur. Hattın ilk 120 Ω direnci bu karttadır.', [-121, 4, 42], 30);
    part('5 V regülatör', 'Pil gerilimini işlemci için 5 V’a düşürür.', [-121, 23, 42], 30);
    part('Çekiş anahtarı', 'Motorun gücünü elle keser. Yardımcı kontağı işlemciye haber verir.', [-90, 24, 44], 30);
    part('Kabin girişi', 'Açık fişte yalnız CAN çifti kullanılır. Koyu fiş lokomotifin bütün gücünü taşır.', [-146, 0, 56], 34);
    part('Ön fener', '5 mm LED. Kumandada kilit açılınca yanar.', [146, 0, param('lamp_z')], 34);
    return done(() => [-146, 0, 56], 'Güç tenderden koyu fişle gelir, sürücüden geçip N20 motora iner. Bir parçaya dokun.');
  }

  const tender = assembly === 'tender', radar = assembly === 'radar250';
  const half = param('car_body_l') / 2;
  const front = tender ? param('t_tank_x1') : half;
  const rear = tender ? param('t_tank_x0') : assembly === 'gozlem250' ? param('gz_x0') : -half;
  for (const [x, sign] of [[front, 1], [rear, -1]]) {
    // Dışarıdan bakış, kanal üstte. Karşı yuvada Y sırası ters.
    const depth = param('bus_conn_d');
    port.box(port.root, [x - sign * depth / 2, 0, socketZ], [depth, 12, 5.8], ivory); port.box(port.root, [x - sign * 3, 0, socketZ + 3.45], [5, 2.6, 1.1], ivory);
    colours.forEach((c, i) => {
      const y = sign * (i - 1.5) * 2.5;
      port.box(port.root, [x + sign * .1, y, socketZ], [.4, 1.9, 3.8], dark); port.box(port.root, [x + sign * .5, y, socketZ], [.75, .95, 1.25], port.metal(0xd9a93a));
      kit.box(kit.root, [x + sign * 1.2, y, socketZ], [1, 1.7, 2], kit.mat(c));
    });
  }
  const at = (sign: number): Point => [sign > 0 ? front : rear, 0, socketZ];
  part('Ön yuva', 'Dışarıdan bakış, kanal üstte: 1 BAT+, 2 CAN-H, 3 CAN-L, 4 GND. Kablo tarafında sıra aynalanır.', at(1), 26);
  part('Arka yuva', 'Bir sonraki aracın ara kablosu buraya takılır. Pin 1’i gerçek konnektör çiziminden doğrula.', at(-1), 26);

  if (assembly === 'damper250') {
    // Kulübedeki kartlar 90° dönük: yerel x araç enine, yerel y arkaya bakar.
    const hut = new Kit(), cx = -78;
    hut.root.position.set(cx, 0, 0); hut.root.rotation.z = Math.PI / 2; kit.root.add(hut.root);
    const out = ([x, y, z]: Point): Point => [cx - y, x, z];
    const board = hut.r2([0, 0, deck + 9]), cpu = hut.devkit([-16, 0, deck + 30.5]), reg = hut.buck([20, -4, deck + 30.5]);
    ([[cpu.v5, WIRE.v5], [cpu.gnd, WIRE.gnd], [cpu.v33, WIRE.v33], [cpu.tx, WIRE.sig], [cpu.rx, WIRE.sig], [cpu.io6, WIRE.sig]] as [Point, number][]).forEach(([pin, color], i) => {
      const [x, y, z] = board.j4[i];
      hut.wire([[x, y, z], [x, y - 1, deck + 24], [x * .6, 13, deck + 29], [x * .6, 14, deck + 36], [pin[0], pin[1], pin[2] + 4], pin], color, .5);
    });
    ([[board.vf, reg.in, WIRE.bat], [board.jgnd, reg.gndIn, WIRE.gnd], [board.v5, reg.out, WIRE.v5]] as [Point, Point, number][]).forEach(([a, b, color], i) =>
      hut.wire([a, [a[0], 0, deck + 23], [26 + i * 1.5, 13, deck + 29], [b[0] + 1, b[1] + 3, deck + 37], b], color, .55));
    colours.forEach((color, i) => {
      const d = (i - 1.5) * 1.3, a = out(board.j1[i]), b = out(board.j2[i]);
      kit.wire([...ductEnd(1, d), [-58, d - 13, deck + 1.7], [-68, d - 17, deck + 3.5], [-76 + d, -27, deck + 5], [-76 + d, -36, deck + 8], [-76 + d, -36.5, deck + 17], [a[0], a[1] - 3, a[2] + 5], a], color, .6);
      kit.wire([[-107.4, -d * 1.3, socketZ], [-102, 3 + d * .6, deck + 16], [-97, 12 + d, deck + 21], [b[0], b[1], b[2] + 4], b], color, .6);
    });
    const blue = kit.mat(0x2f6fb5), shaft = deck + 55 - 25.65, y = -param('sv_shaft_off');
    kit.box(kit.root, [84.75, y, shaft], [22.5, 22.8, 12.2], blue); kit.box(kit.root, [78.85, y, shaft], [2.5, 32.4, 12.2], blue); kit.cyl(kit.root, [71.6, 0, shaft], 2.4, 4, kit.metal(0xd9a93a), 'x');
    ([[0, WIRE.v5], [2, WIRE.gnd], [4, WIRE.sig]] as [number, number][]).forEach(([pin, color], i) => {
      const a = out(board.j5[pin]), d = (i - 1) * 1.6;
      kit.wire([a, [a[0] + 3, a[1], a[2] - 2], [-57, d, deck + 9], [-40, d, deck + 4.4], [56, d, deck + 4.4], [68, 4 + d, deck + 4.4], [80, 18 + d, deck + 5], [98, 12 + d, deck + 10], [100, -4 + d, shaft - 4], [96, -10 + d, shaft - 4]], color, .6);
    });
    kit.cyl(kit.root, [92, 19, deck + 7], 4, 9, kit.mat(0x25384f)); kit.cyl(kit.root, [92, 19, deck + 11.6], 3.6, .3, kit.metal());
    part('Ortak kart R3', 'Diğer vagonlardakiyle aynı kart. Komutu CAN hattından alır.', [cx, 0, deck + 12], 50);
    part('ESP32-C3', 'Servoyu yavaşça çevirir. Lokomotiften haber gelmezse kasayı düzeltir.', [cx, -16, deck + 36], 40);
    part('5 V regülatör', 'Servo ve işlemciyi besler.', [cx + 4, 20, deck + 34], 28);
    part('MG90S servo', 'Metal dişli 9 g servo. Yaklaşık 84 derece döner, dişliler bunu kasada 120 dereceye çıkarır.', [86, y, shaft + 7], 44);
    part('Dişliler', 'Altta 30, üstte 21 diş. Üstteki dişlinin kare ucu kasanın içine girer.', [70, 0, deck + 47], 44);
    const base = done(at, 'Komut CAN’dan gelir, C3 servoyu çevirir, dişliler kasayı devirir. Servo kablosu kasanın altından geçer.');
    return { ...base, dispose: () => { base.dispose(); hut.dispose(); } };
  }
  if (/^(bos|sise|ikram|telefon)/.test(assembly)) {
    const open = assembly === 'bos250';
    colours.forEach((color, i) => {
      const d = (i - 1.5) * 1.3;
      kit.wire([...ductEnd(1, d), ...ductEnd(-1, d).reverse()], color, .6);
      // Prize giden kol, ana hattan yumuşak bir dönüşle ayrılır.
      if (open) kit.wire([[91, d, deck + 1.7], [90 + d, 8, deck + 1.7], [92 + d, 19, deck + 1.7], [99, 22 + d, deck + 1.7], [104, 22.1 + d * .5, deck + 2.5], [107.3 + d * 1.4, 22.1, deck + 5], [107.3 + d * 1.4, 22.1, deck + 9]], color, .5);
    });
    if (!open) return done(at, 'Bu vagonda elektronik yok. Dört damar tabanın altındaki kapalı kanaldan geçip arkadaki araca devam eder.');
    kit.box(kit.root, [90, 13, deck + 1.8], [3.4, 5, 2.4], kit.mat(0xe0a526));
    colours.forEach((c, i) => port.box(port.root, [107.3 + (i - 1.5) * 2.5, 22.1, deck + 11], [.7, .7, 6], port.metal(0xd9a93a)));
    part('Aksesuar prizi', 'Işık veya motor eklemek istersen fişini buraya tak. Kablo kesilmez. Kullanmıyorsan kapağını kapat.', [107.3, 22.1, deck + 16], 34);
    part('Priz sigortası', 'BAT+ damarında 0,5 A sigorta. Prizdeki bir kısa devre bütün treni kapatmaz.', [90, 13, deck + 3], 30);
    return done(at, 'Dört damar tabanın altındaki kapalı kanaldan geçer. Bir kol yukarı bakan prize çıkar.');
  }
  if (radar) {
    const z = deck + 6, board = kit.r2([-78, -14, z]), cpu = kit.devkit([-78, 22, z]), reg = kit.buck([32, 22, deck + 2]);
    kit.box(kit.root, [-78, 22, deck + 3], [24, 14, 6], kit.mat(0xcdb884));
    colours.forEach((color, i) => {
      const d = (i - 1.5) * 1.3;
      kit.wire([...ductEnd(1, d).slice(0, 4), [98.5, d - 3, deck + 1.7], [94, d - 14, deck + 1.7], [86, d - 16, deck + 1.7], [-37, d - 16, deck + 1.7], [-42.5, d - 16, deck + 4], [-43.5, d - 15, z + 13], [board.j2[i][0] + 3, board.j2[i][1], z + 17], board.j2[i]], color, .6);
      kit.wire([[-108, -d * 1.8, socketZ], [-112, -d, socketZ + 8], [board.j1[i][0] - 2, board.j1[i][1], z + 18], board.j1[i]], color, .6);
    });
    const servo = [50 + param('sv_shaft_off'), 0, 0] as Point, blue = kit.mat(0x2f6fb5);
    kit.box(kit.root, [servo[0], 0, 49.2], [22.8, 12.2, 15.9], blue); kit.box(kit.root, [servo[0], 0, 58.35], [32.4, 12.2, 2.5], blue); kit.box(kit.root, [servo[0], 0, 61.6], [22.8, 12.2, 4], blue); kit.cyl(kit.root, [50, 0, 65.2], 2.4, 3.4, kit.mat(0xf5ecd2));
    kit.link(board.vf, reg.in, WIRE.bat, 7); kit.link(board.jgnd, reg.gndIn, WIRE.gnd, 5); kit.link(board.v5, reg.out, WIRE.v5, 9);
    ([[cpu.v5, WIRE.v5], [cpu.gnd, WIRE.gnd], [cpu.v33, WIRE.v33], [cpu.tx, WIRE.sig], [cpu.rx, WIRE.sig], [cpu.io6, WIRE.sig], [cpu.io0, WIRE.sig], [cpu.io1, WIRE.sig]] as [Point, number][]).forEach(([pin, color], i) => kit.link(board.j4[i], pin, color, 4 + i, .5));
    ([[0, WIRE.v5], [2, WIRE.gnd], [4, WIRE.sig]] as [number, number][]).forEach(([pin, color], i) => kit.wire([board.j5[pin], [board.j5[pin][0], -31, z + 16 + i], [-34, -26 - i, 44], [16, -20 + i, 42], [38, -4 + i * 2, 44], [44.6, -2 + i * 2, 46]], color, .6));
    ([[1, WIRE.v33], [3, WIRE.gnd], [5, WIRE.sig], [6, 0xd9a93a]] as [number, number][]).forEach(([pin, color], i) => kit.wire([board.j5[pin], [board.j5[pin][0], -32, z + 20 + i], [-34, -30 - i, 50], [18, -32, 48 + i], [20 + i, -32, 60], [28 + i, -14, 66], [30 + i, -12, 74], [44, -5 + i, 84], [55, -3 + i * 2, 98]], color, .5));
    part('Ortak kart R3', 'CAN alıcısı ve korumalar. Diğer vagonlardakiyle aynı kart.', [-78, -14, z + 4], 48);
    part('ESP32-C3', 'Servoyu çevirir, her 10 derecede bir mesafe ölçer ve lokomotife yollar.', [-78, 22, z + 5]);
    part('9 g servo', 'Tablayı 180 derece sağa sola döndürür. Mili tablanın tam ortasındadır.', [servo[0], 0, 52], 36);
    part('Mesafe sensörü', 'VL53L1X. Göze zararsız lazerle 1,3 metreye kadar ölçer.', [64, 0, 103.5], 34);
    part('5 V regülatör', 'Servo ve işlemciyi besler.', [32, 22, deck + 6], 28);
    return done(at, 'Servo çanağı çevirir, ortasındaki sensör ölçer. Harita telefondaki Kumanda panelinde görünür.');
  }

  const z = deck + 6;
  const [bx, by] = tender ? [-28, 20] : [-42, 12], [cx, cy] = tender ? [25.5, 21] : [12, 9], [rx, ry] = tender ? [58, 22] : [46, 12];
  const board = kit.r2([bx, by, z]), camera = assembly === 'gozlem250';
  const reg = kit.buck([rx, ry, deck + 3]);
  kit.box(kit.root, [rx, ry, deck + 1.5], [14, 10, 3], kit.mat(0xcdb884));
  const cpu = camera ? null : kit.devkit([cx, cy, z]);
  if (cpu) kit.box(kit.root, [cx, cy, deck + 3], [24, 14, 6], kit.mat(0xcdb884));
  colours.forEach((color, i) => {
    const d = (i - 1.5) * 2.2, run = -by * .3 - 14;
    kit.wire([[rear + 8, -d * 1.1, socketZ], [rear + 14, -d, socketZ + 2], [board.j1[i][0] - 5, board.j1[i][1], z + 17], [board.j1[i][0], board.j1[i][1], z + 15], board.j1[i]], color, .6);
    const y = tender ? 1 + d * .7 : run + d;
    kit.wire([[front - 8, d * 1.1, socketZ], [front - 15, d, socketZ + 1], [front - 24, y, socketZ + (tender ? 6 : -4)], [board.j2[i][0] + 16, y, socketZ + (tender ? 6 : -4)], [board.j2[i][0] + 5, board.j2[i][1], z + 17], [board.j2[i][0], board.j2[i][1], z + 15], board.j2[i]], color, .6);
  });
  kit.link(board.vf, reg.in, WIRE.bat, 11); kit.link(board.jgnd, reg.gndIn, WIRE.gnd, 9); kit.link(board.v5, reg.out, WIRE.v5, 13);
  if (cpu) {
    const pins: [Point, number][] = [[cpu.v5, WIRE.v5], [cpu.gnd, WIRE.gnd], [cpu.v33, WIRE.v33], [cpu.tx, WIRE.sig], [cpu.rx, WIRE.sig]];
    if (assembly === 'yolcu250' || assembly === 'ses250') pins.push([cpu.io6, WIRE.sig]); else pins[6] = [cpu.io0, WIRE.sig];
    if (assembly === 'sarj250') pins[7] = [cpu.io1, WIRE.sig];
    pins.forEach((pin, i) => { if (pin) kit.link(board.j4[i], pin[0], pin[1], 4 + i * 1.2, .5); });
  }
  part('Ortak kart R3', 'Bütün vagonlarda aynı kart. CAN alıcısı, vagon sigortası ve korumalar üstündedir.', [bx, by, z + 4], 52);
  if (cpu) part('ESP32-C3', 'Vagonun küçük bilgisayarı. Ortak karta kısa kablolarla bağlanır.', [cx, cy, z + 5]);
  part('5 V regülatör', 'Vagonun elektroniği için pil gerilimini 5 V’a düşürür.', [rx, ry, deck + 8], 30);

  if (tender) {
    const pack = kit.battery([-14, -21, deck + 1]), fuse = kit.fuse([40, -33, deck + 8], '3A'), sw = kit.toggle([55, -31, deck + 13]), block = kit.terminal([42, -14, deck]);
    kit.wire([pack.plus, [27, -36, 42], fuse.a], WIRE.bat, 1.1); kit.wire([fuse.b, [50.5, -34, 36], sw.a], WIRE.bat, 1.1); kit.wire([sw.b, [62, -26, 36], [54, -20, 40], block(0, 1)], WIRE.bat, 1.1); kit.wire([pack.minus, [28, -8, 44], [32, -6, 38], block(3, -1)], WIRE.gnd, 1.1);
    kit.wire([block(1, 1), [54, -12, 44], [59, 6, 52], [62, 18.4, 44], [78, 18.4, 41]], WIRE.bat, 1.1); kit.wire([block(2, 1), [56, -8, 44], [62, 8, 52], [65, 21.6, 44], [78, 21.6, 41]], WIRE.gnd, 1.1);
    kit.wire([block(1, -1), [30, -14, 54], [0, 10, 60], [-40, 32, 56], board.bat], WIRE.bat, .8); kit.wire([block(2, -1), [28, -10, 53], [-2, 13, 58], [-42, 35, 54], board.batGnd], WIRE.gnd, .8);
    part('2S pil', 'İki 18650 hücre, 7,4 V. Trenin ana enerji kaynağı. Koruma kartı uçtadır.', [-14, -21, deck + 14], 56);
    part('Sigorta ve kesici', '3 A ana sigorta ve bütün treni kapatan anahtar. Pile en yakın parçalar.', [48, -32, deck + 12], 34);
    part('Güç dağıtımı', 'Burada güç ikiye ayrılır: kalın çift lokomotife, ince çift vagonlara gider.', [42, -14, deck + 6], 34);
    return done(at, 'Pil → sigorta → kesici → dağıtım. Kalın çift lokomotifi, R3 kartı vagonları besler.');
  }
  if (assembly === 'enerji250') {
    kit.box(kit.root, [0, 0, 56.6], [84, 42, 1.6], kit.mat(0xdccb9b));
    const pack = kit.battery([-6, 0, 57.5]), fuse = kit.fuse([52, -14, 62], '2A'), sw = kit.toggle([70, -8, 62]);
    kit.wire([pack.plus, [37, -15, 66], fuse.a], WIRE.bat, .9); kit.wire([fuse.b, [64, -12, 56], sw.a], WIRE.bat, .9);
    kit.wire([sw.b, [74, 8, 52], [50, 33, 50], [-40, 33, 52], board.bat], WIRE.bat, .8); kit.wire([pack.minus, [40, 26, 62], [30, 35, 52], [-42, 35, 53], board.batGnd], WIRE.gnd, .8);
    part('Yedek pil', '2 × 18650. Ortak karttaki diyot, ana pille birbirlerini şarj etmelerini engeller.', [-6, 0, 72], 56);
    part('Sigorta ve anahtar', 'Yedek paketin kendi 2 A sigortası ve kapatma anahtarı.', [61, -11, 64], 34);
    return done(at, 'Yedek pil üst rafta. Sigorta ve anahtardan geçip ortak kartın pil girişine bağlanır.');
  }
  if (assembly === 'yolcu250') {
    const fet = kit.mosfet([74, 16, deck + 8]);
    kit.box(kit.root, [74, 16, deck + 4], [10, 8, 8], kit.mat(0xcdb884)); kit.ledStrip([0, 0, 101], 166);
    kit.link(board.j5[0], fet.v5, WIRE.v5, 6); kit.link(board.j5[2], fet.gnd, WIRE.gnd, 8); kit.link(board.j5[4], fet.gate, WIRE.sig, 10);
    kit.wire([fet.plus, [68, 32, 48], [80, 35, 80], [84, 20, 99], [82, 3, 100.6]], WIRE.v5, .6); kit.wire([fet.minus, [84, 32, 48], [85, 35, 80], [88, 18, 99], [82, -3, 100.6]], WIRE.motor, .6);
    part('LED şerit', '5 V sıcak beyaz aydınlatma, çatının altında.', [0, 0, 100], 90);
    part('Işık anahtarı', 'MOSFET. İşlemciden gelen küçük sinyalle LED şeridi açıp kapatır.', [74, 16, 42], 30);
    return done(at, 'Telefondan gelen ışık komutu C3’e ulaşır, MOSFET çatıdaki şeridi yakar.');
  }
  if (assembly === 'ses250') {
    const player = kit.dfplayer([78, 8, deck + 8]), cone = kit.speaker([80, 36, param('ss_spk_z')]);
    kit.box(kit.root, [78, 8, deck + 4], [12, 12, 8], kit.mat(0xcdb884));
    kit.link(board.j5[0], player.v5, WIRE.v5, 6); kit.link(board.j5[2], player.gnd, WIRE.gnd, 8); kit.link(board.j5[4], player.rx, WIRE.sig, 10);
    kit.wire([player.spk1, [94, -4, 54], [98, 14, 74], [84, 24, 82], cone[0]], WIRE.motor, .6); kit.wire([player.spk2, [97, -4, 54], [101, 14, 75], [88, 24, 84], cone[1]], 0x6554af, .6);
    part('Hoparlör', '40 mm, tek adet. İki ucu da DFPlayer’a gider.', [80, 26, 62], 50);
    part('DFPlayer Mini', 'Sesleri kendi microSD kartından çalar.', [78, 8, 44], 34);
    return done(at, 'C3 çal komutunu verir, DFPlayer microSD’deki sesi hoparlöre gönderir.');
  }
  if (camera) {
    const pins = kit.camera([12, 0, 97]);
    [WIRE.v5, WIRE.gnd, WIRE.v33, WIRE.sig, WIRE.sig].forEach((color, i) => kit.wire([board.j4[i], [board.j4[i][0], 29, z + 14 + i], [0, 30 - i, 62], [14, 14, 76], [pins[i][0] + 2, pins[i][1], 82], pins[i]], color, .55));
    part('Kameralı ESP32-S3', 'XIAO ESP32S3 Sense. Görüntüyü telefona Wi-Fi ile yollar, mercek arkaya bakar.', [12, 0, 98], 40);
    return done(at, 'Kamera kubbede. Komutları CAN’den alır, görüntüyü Wi-Fi’den gönderir.');
  }
  const contacts = kit.terminal([84, 14, deck + 5]);
  kit.link(board.j5[2], contacts(0, -1), WIRE.gnd, 8); kit.link(board.j5[5], contacts(1, -1), WIRE.sig, 10); kit.link(board.j5[6], contacts(2, -1), WIRE.sig, 12);
  // IP2326: USB-C ağzı sağ yan duvardaki açıklığa bakar.
  const cx2 = 90, cy2 = -19, base = deck + 10;
  kit.box(kit.root, [cx2, cy2 + 4, base - 5.4], [14, 18, 9], kit.mat(0xcdb884));
  kit.box(kit.root, [cx2, cy2, base], [20, 34, 1.6], kit.mat(0x1f3a78)); kit.box(kit.root, [cx2, cy2 - 15.5, base + 2.4], [9, 7.4, 3.2], kit.metal()); kit.box(kit.root, [cx2 - 2, cy2 - 1, base + 3], [8, 8, 4.4], kit.mat(0x55585a, .3)); kit.box(kit.root, [cx2 + 5, cy2 + 7, base + 1.6], [4.5, 4.5, 1.2], kit.mat(0x1f2124)); kit.box(kit.root, [cx2, cy2 + 14, base + 3.6], [10, 5, 6], kit.mat(0xf5ecd2));
  [WIRE.bat, WIRE.canh, WIRE.gnd].forEach((color, i) => kit.wire([[cx2 - 3 + i * 3, cy2 + 16, base + 6], [cx2 + i * 3, 4, 58], [100 + i * 2, 20, 60], [102 + i * 2, 30, 52]], color, .8));
  kit.box(kit.root, [104, 32, 49], [10, 6, 8], kit.mat(0x262330));
  kit.wire([[cx2 - 9, cy2 + 8, base + 1], [76, 0, 46], contacts(1, 1)], WIRE.sig, .55); kit.wire([[cx2 - 9, cy2 + 2, base + 1], [72, 4, 49], contacts(2, 1)], WIRE.v5, .55);
  // Kızaktaki üç şeritten platform deliğine çıkan iki tel.
  ([[0, WIRE.v5, -4], [11, WIRE.gnd, 4], [-11, WIRE.gnd, 4]] as [number, number, number][]).forEach(([y, color, x]) => kit.wire([[x, y * .7, -15], [x, y * .3, -8], [x, 0, 10], [x, 0, 30], [30, -26, 34], [66, -30, 40], [cx2 - 9, cy2 - 11 + (x > 0 ? 3 : 0), base + 1.4]], color, .8));
  part('USB-C şarj modülü', 'IP2326. İstasyondan veya USB-C’den gelen 5 V ile iki hücreyi dengeleyerek 8,4 V’a kadar doldurur.', [cx2, cy2, base + 3], 44);
  part('Alt kızak', 'Üç pirinç şerit istasyondaki yaylara değer. Orta artı, yanlar eksi. Mıknatıs istasyonun anahtarını açar.', [0, 0, -16], 110);
  part('Pil şarj fişi', 'Pilin üç uçlu ayrı şarj kablosu buraya takılır. TrenBus kullanılmaz.', [104, 32, 50], 34);
  part('Durum girişi', 'İki optokuplör: şarj ışığı ve USB var mı bilgisi. Pil akımı buradan geçmez.', [84, 14, 40], 30);
  return done(at, 'İstasyonda durunca kızak yaylara değer, mıknatıs 5 V’u açar ve modül pili doldurur. Durum telefona gider.');
}
