import type { ModelId } from './catalog';

export type NodeId = ModelId | 'saha';
export type Kind = 'bat' | 'canh' | 'canl' | 'gnd' | 'v5' | 'v33' | 'sig' | 'motor';
export interface Block { id: string; title: string; sub: string; col: number; left?: string[]; right?: string[] }
/** Uçlar "blok:pin" biçiminde. İlk uç bloğun sağında, ikincisi bir sonraki sütunun solunda durur. */
export type Wire = [from: string, to: string, kind: Kind, note?: string];
export interface Diagram { title: string; blocks: Block[]; wires: Wire[] }
export interface SystemNode {
  id: NodeId; name: string; image?: string; role: string; bus: string; target?: string;
  state: 'kod hazır' | 'planlandı'; parts: string[]; diagrams: Diagram[]; notes: string[];
}

export const KINDS: Record<Kind, { label: string; color: string }> = {
  bat: { label: 'Pil gerilimi (2S)', color: '#e33327' },
  canh: { label: 'CAN-H', color: '#ffbb00' },
  canl: { label: 'CAN-L', color: '#0878ee' },
  gnd: { label: 'GND', color: '#25212b' },
  v5: { label: '5 V', color: '#ec7929' },
  v33: { label: '3,3 V', color: '#8b5cc7' },
  sig: { label: 'Sinyal', color: '#27916a' },
  motor: { label: 'Yük çıkışı', color: '#9a6b45' },
};

const BUS = ['1 BAT+', '2 CAN-H', '3 CAN-L', '4 GND'];
const BUS_KINDS: Kind[] = ['bat', 'canh', 'canl', 'gnd'];
const J4 = ['5V', 'GND', '3V3', 'TX', 'RX', 'A', 'B', 'C'].map((n, i) => `J4.${i + 1} ${n}`);
const J5 = ['5V', '3V3', 'GND', 'GND', 'A', 'B', 'C', 'VF'].map((n, i) => `J5.${i + 1} ${n}`);
const busPins = (plug: string) => BUS.map((pin) => `${plug}.${pin}`);

/** Ortak kart R3 kullanan bütün vagonlarda aynı olan bölüm. */
function r1(cpu: 'C3' | 'S3', blocks: Block[], wires: Wire[], used: ('A' | 'B' | 'C')[] = []): Diagram {
  const s3 = cpu === 'S3';
  const [tx, rx] = s3 ? ['GPIO5 (D4)', 'GPIO6 (D5)'] : ['GPIO4', 'GPIO5'];
  const io = { A: 'GPIO6', B: 'GPIO0', C: 'GPIO1' };
  return {
    title: 'Kontrol ve modül',
    blocks: [
      { id: 'front', title: 'TrenBus ön yuva', sub: 'JST-XH 4P', col: 0, right: BUS },
      { id: 'rear', title: 'TrenBus arka yuva', sub: 'JST-XH 4P', col: 0, right: BUS },
      { id: 'reg', title: '5 V regülatör', sub: 'Harici modül', col: 0, right: ['Giriş +', 'GND', 'Çıkış 5V'] },
      { id: 'r1', title: 'Ortak kart R3', sub: 'CAN, sigorta, korumalar', col: 1, left: [...busPins('J1'), ...busPins('J2'), 'J3.1 VF', 'J3.2 GND', 'J3.3 5V', 'J6.1 PİL+', 'J6.2 GND'], right: [...J4, ...J5] },
      { id: 'cpu', title: s3 ? 'XIAO ESP32S3 Sense' : 'ESP32-C3-DevKitM-1', sub: 'İşlemci', col: 2, left: ['5V', 'GND', '3V3', tx, rx, ...used.map((n) => io[n])], right: s3 ? ['Kamera şeridi'] : [] },
      ...blocks,
    ],
    wires: [
      ...BUS.map((pin, i): Wire => [`front:${pin}`, `r1:J1.${pin}`, BUS_KINDS[i]]),
      ...BUS.map((pin, i): Wire => [`rear:${pin}`, `r1:J2.${pin}`, BUS_KINDS[i]]),
      ['reg:Giriş +', 'r1:J3.1 VF', 'bat', 'Karttan regülatöre, sigortalı'],
      ['reg:GND', 'r1:J3.2 GND', 'gnd'],
      ['reg:Çıkış 5V', 'r1:J3.3 5V', 'v5', 'Takmadan önce 5 V ölç'],
      ['r1:J4.1 5V', 'cpu:5V', 'v5', 'USB takılıyken bu hattı besleme'],
      ['r1:J4.2 GND', 'cpu:GND', 'gnd'],
      ['r1:J4.3 3V3', 'cpu:3V3', 'v33', 'İşlemciden karta gelir'],
      ['r1:J4.4 TX', `cpu:${tx}`, 'sig', 'CAN gönderme'],
      ['r1:J4.5 RX', `cpu:${rx}`, 'sig', 'CAN alma'],
      ...used.map((n): Wire => [`r1:${J4[{ A: 5, B: 6, C: 7 }[n]]}`, `cpu:${io[n]}`, 'sig', `Kart üzerinde J5 ${n} ucuna gider`]),
      ...wires,
    ],
  };
}

const R1_PARTS = ['Ortak kart R3', 'ESP32-C3-DevKitM-1', '5 V regülatör, en az 1,5 A', '2 TrenBus yuvası'];
/** J6 yalnız pil taşıyan araçlarda kullanılır. Gerilim bölücü kartın üstünde, JP2 ile GPIO0'a bağlanır. */
const packIn = (title: string, sub: string): [Block, Wire[]] => [
  { id: 'pack', title, sub, col: 0, right: ['Artı', 'Eksi'] },
  [['pack:Artı', 'r1:J6.1 PİL+', 'bat', 'Karttaki diyot geri akımı engeller'], ['pack:Eksi', 'r1:J6.2 GND', 'gnd']],
];
const [spare, spareWires] = packIn('Yedek 2S paket', 'Sigorta ve anahtar sonrası');
const [branch, branchWires] = packIn('Aksesuar kolu', 'Dağıtımdan, 2 A sigortalı');

export const NODES: SystemNode[] = [
  {
    id: 'gozlem-250', name: 'Gözlem 250', image: 'car-gozlem', role: 'Kamera', bus: 'CAN 6', target: 'gozlem', state: 'kod hazır',
    parts: ['Ortak kart R3', 'XIAO ESP32S3 Sense', 'Kamera ve Wi-Fi anteni', '5 V regülatör', '2 TrenBus yuvası'],
    diagrams: [r1('S3', [{ id: 'cam', title: 'Kamera', sub: 'Sense kartının üstünde', col: 3, left: ['Şerit konnektör'] }], [['cpu:Kamera şeridi', 'cam:Şerit konnektör', 'sig', 'Kendi şerit kablosu, lehim yok']])],
    notes: ['Görüntü CAN hattından geçmez. Kamera, lokomotifin Wi-Fi ağına bağlanır.', 'Son araç buysa R3 üzerindeki JP1 takılı olmalı. Bu, hattın ikinci 120 Ω direncidir.'],
  },
  {
    id: 'radar-250', name: 'Radar 250', image: 'car-radar', role: 'Engel haritası', bus: 'CAN 7', target: 'radar', state: 'kod hazır',
    parts: [...R1_PARTS, 'VL53L1X mesafe sensörü', '9 g servo'],
    diagrams: [r1('C3', [
      { id: 'servo', title: '9 g servo', sub: 'Tablayı çevirir', col: 2, left: ['5V', 'GND', 'Sinyal'] },
      { id: 'tof', title: 'VL53L1X', sub: 'Çanağın ortasında, I2C', col: 2, left: ['VIN', 'GND', 'SDA', 'SCL'] },
    ], [['r1:J5.1 5V', 'servo:5V', 'v5'], ['r1:J5.3 GND', 'servo:GND', 'gnd'], ['r1:J5.5 A', 'servo:Sinyal', 'sig', '50 Hz'], ['r1:J5.2 3V3', 'tof:VIN', 'v33'], ['r1:J5.4 GND', 'tof:GND', 'gnd'], ['r1:J5.6 B', 'tof:SDA', 'sig'], ['r1:J5.7 C', 'tof:SCL', 'sig']], ['A', 'B', 'C'])],
    notes: ['180 derecede 19 yöne bakar. 1,3 metreye kadar gördüğü engeli telefondaki radar ekranına çizer.', 'Radar düdüğü açıkken 25 cm’den yakın bir el Ses vagonunu çaldırır.', 'JP2 takılmaz. GPIO0 sensör için kullanılır.', 'Treni durdurma görevi yoktur. Gösterge ve oyun içindir.'],
  },
  {
    id: 'damper-250', name: 'Damper 250', image: 'car-damper', role: 'Motorlu kasa', bus: 'CAN 8', target: 'damper', state: 'kod hazır',
    parts: [...R1_PARTS, 'MG90S metal dişli servo', '470 µF kondansatör'],
    diagrams: [r1('C3', [
      { id: 'servo', title: 'MG90S servo', sub: 'Kasayı 30:21 dişliyle çevirir', col: 2, left: ['5V', 'GND', 'Sinyal'] },
    ], [['r1:J5.1 5V', 'servo:5V', 'v5', 'Servoya yakın 470 µF kondansatör'], ['r1:J5.3 GND', 'servo:GND', 'gnd'], ['r1:J5.5 A', 'servo:Sinyal', 'sig', '50 Hz']], ['A'])],
    notes: ['Yalnız tren dururken çalışır. Kasa düzelmeden tren hareket etmez.', 'Kilitlenince veya komut kesilince kasa kendiliğinden düzelir.', 'Kasanın konumu ölçülmez; ekrandaki bilgi verilen komuttur.', 'İlk denemeyi boş kasayla, sonra en çok 200 g yükle yap. Vagon sigortası 1,1 A taşır; sıkışan servoda ısınıp atabilir, soğuyunca kendini sıfırlar.'],
  },
  {
    id: 'sarj-250', name: 'Şarj 250', image: 'car-sarj', role: 'Şarj durumu', bus: 'CAN 5', target: 'sarj', state: 'kod hazır',
    parts: [...R1_PARTS, 'IP2326 USB-C 2S şarj modülü', '2 × PC817 optokuplör', 'Alt kızak ve 3 pirinç şerit', 'SS54 diyot'],
    diagrams: [
      r1('C3', [{ id: 'chg', title: 'Optokuplörler', sub: 'Şarj modülünden durum', col: 2, left: ['Ortak uç', 'Şarj ışığı', 'USB var'] }], [
        ['r1:J5.3 GND', 'chg:Ortak uç', 'gnd'], ['r1:J5.6 B', 'chg:Şarj ışığı', 'sig', 'Yanıyorsa şarj, yanıp sönüyorsa hata'], ['r1:J5.7 C', 'chg:USB var', 'sig', 'USB 5 V takılı'],
      ], ['B', 'C']),
      { title: 'Şarj akımı, TrenBus’tan ayrı', blocks: [
        { id: 'skid', title: 'Alt kızak', sub: 'Üç pirinç şerit', col: 0, right: ['Orta şerit', 'Yan şeritler'] },
        { id: 'guard', title: 'SS54 diyot', sub: 'USB’den geri akımı keser', col: 1, left: ['Giriş +', 'Geçiş −'], right: ['Çıkış +', 'Geçiş −'] },
        { id: 'charger', title: 'IP2326 modülü', sub: 'USB-C girişi de burada', col: 2, left: ['VIN', 'GND'], right: ['B+', 'BM', 'B−'] },
        { id: 'pack', title: 'Tek 2S paket', sub: 'BMS’li, ayrı şarj fişi', col: 3, left: ['Artı', 'Orta uç', 'Eksi'] },
      ], wires: [['skid:Orta şerit', 'guard:Giriş +', 'v5'], ['skid:Yan şeritler', 'guard:Geçiş −', 'gnd', 'İki yan şerit birbirine bağlı'], ['guard:Çıkış +', 'charger:VIN', 'v5'], ['guard:Geçiş −', 'charger:GND', 'gnd'], ['charger:B+', 'pack:Artı', 'bat'], ['charger:BM', 'pack:Orta uç', 'sig', 'Denge ucu, hücrelerin birleştiği nokta'], ['charger:B−', 'pack:Eksi', 'gnd']] },
      { title: 'İstasyon kutusu', blocks: [
        { id: 'usb', title: 'USB adaptör', sub: '5 V, 3 A', col: 0, right: ['5V', 'GND'] },
        { id: 'fuse', title: '3 A sigorta', sub: 'Kutunun girişinde', col: 1, left: ['Giriş', 'Geçiş −'], right: ['Çıkış', 'Geçiş −'] },
        { id: 'fet', title: 'P-MOSFET anahtarı', sub: '5 V ile açılan, en az 5 A', col: 2, left: ['Source', 'GND'], right: ['Drain', 'GND a', 'Gate', 'GND b', 'Sensör 5V'] },
        { id: 'bed', title: 'Yaylı şeritler', sub: 'Rayların arasında', col: 3, left: ['Orta +', 'Yanlar −'] },
        { id: 'hall', title: 'A3144 hall sensörü', sub: 'Kızaktaki mıknatısı görür', col: 3, left: ['Çıkış', 'GND', 'VCC'] },
      ], wires: [['usb:5V', 'fuse:Giriş', 'v5'], ['usb:GND', 'fuse:Geçiş −', 'gnd'], ['fuse:Çıkış', 'fet:Source', 'v5'], ['fuse:Geçiş −', 'fet:GND', 'gnd'], ['fet:Drain', 'bed:Orta +', 'v5', 'Vagon yokken enerjisiz'], ['fet:Gate', 'hall:Çıkış', 'sig', '10 kΩ ile 5 V’a çek; mıknatıs gelince GND’ye iner'], ['fet:GND a', 'bed:Yanlar −', 'gnd'], ['fet:GND b', 'hall:GND', 'gnd'], ['fet:Sensör 5V', 'hall:VCC', 'v5']] },
    ],
notes: ['İstasyonda işlemci yok. Kızaktaki mıknatıs gelince anahtar açılır, vagon gidince şeritler enerjisiz kalır.', 'Şeritlerde yalnız 5 V bulunur. Pil gerilimi açığa çıkmaz.', 'İlk denemede paketi trenden ayır. Tren üstünde denerken çekiş anahtarını kapat.', 'USB-C takılıyken vagonu istasyona sokma.'],
  },
  {
    id: 'enerji-250', name: 'Enerji 250', image: 'car-enerji', role: 'Yedek pil', bus: 'CAN 4', target: 'enerji', state: 'kod hazır',
    parts: [...R1_PARTS, 'Korumalı 2S yedek paket', '2 A paket sigortası', 'Paket anahtarı'],
    diagrams: [r1('C3', [spare], spareWires, ['B'])],
    notes: ['R3’teki diyot sayesinde iki paket birbirini şarj etmez. Gerilimi yüksek olan paket vagonları besler.', 'Motoru beslemez, motor yalnız Tender’den güç alır.', 'JP2 takılı olmalı. Gerilim ölçümünü GPIO0’a bağlar.', 'Bu paket açıkken Tender kesicisi vagonları kapatmaz. İlk denemede yalnız Tender’i kullan.'],
  },
  {
    id: 'ses-250', name: 'Ses 250', image: 'car-ses', role: 'Ses çalma', bus: 'CAN 2', target: 'ses', state: 'kod hazır',
    parts: [...R1_PARTS, 'DFPlayer Mini', 'microSD kart', '40 mm hoparlör', '1 kΩ direnç'],
    diagrams: [r1('C3', [
      { id: 'df', title: 'DFPlayer Mini', sub: 'microSD: /mp3/0001.mp3', col: 2, left: ['VCC', 'GND', 'RX'], right: ['SPK1', 'SPK2'] },
      { id: 'spk', title: 'Hoparlör', sub: '40 mm, tek adet', col: 3, left: ['Uç 1', 'Uç 2'] },
    ], [['r1:J5.1 5V', 'df:VCC', 'v5'], ['r1:J5.3 GND', 'df:GND', 'gnd'], ['r1:J5.5 A', 'df:RX', 'sig', 'Araya 1 kΩ seri direnç'], ['df:SPK1', 'spk:Uç 1', 'motor'], ['df:SPK2', 'spk:Uç 2', 'motor', 'GND’ye bağlama']], ['A'])],
    notes: ['Hoparlörün iki ucu da DFPlayer’a gider. Hiçbiri GND değildir.'],
  },
  {
    id: 'yolcu-250', name: 'Yolcu 250', image: 'car-yolcu', role: 'İç aydınlatma', bus: 'CAN 1', target: 'vagon', state: 'kod hazır',
    parts: [...R1_PARTS, 'Lojik seviyeli N-MOSFET', '5 V LED şerit', '100 Ω ve 10 kΩ direnç'],
    diagrams: [r1('C3', [
      { id: 'fet', title: 'Işık anahtarı', sub: 'N-MOSFET', col: 2, left: ['5V geçişi', 'Source', 'Gate'], right: ['5V geçişi', 'Drain'] },
      { id: 'led', title: 'LED şerit', sub: '5 V, sabit gerilim', col: 3, left: ['Şerit +', 'Şerit −'] },
    ], [['r1:J5.1 5V', 'fet:5V geçişi', 'v5'], ['r1:J5.3 GND', 'fet:Source', 'gnd'], ['r1:J5.5 A', 'fet:Gate', 'sig', '100 Ω seri, gate’ten GND’ye 10 kΩ'], ['fet:5V geçişi', 'led:Şerit +', 'v5'], ['fet:Drain', 'led:Şerit −', 'motor']], ['A'])],
    notes: ['Birden çok Yolcu vagonu için her karta farklı CAN numarası ver.', 'Vagonun sigortası 1,1 A taşır. Şeridi ona göre kısa tut ve akımını ölç.'],
  },
  {
    id: 'tender-160', name: 'Tender 160', image: 'tender', role: 'Ana pil', bus: 'CAN 3', target: 'tender', state: 'kod hazır',
    parts: ['Korumalı 2S ana paket', '3 A ana sigorta ve DC kesici', '2 A çekiş kolu sigortası', '2 A gecikmeli aksesuar sigortası', ...R1_PARTS],
    diagrams: [
      { title: 'Güç dağıtımı', blocks: [
        { id: 'pack', title: '2S ana paket', sub: 'BMS dahil, 7,4 V', col: 0, right: ['Paket +', 'Paket −'] },
        { id: 'main', title: 'Sigorta ve DC kesici', sub: '3 A, pakete yakın', col: 1, left: ['Giriş +', 'Giriş −'], right: ['Çıkış +', 'Çıkış −'] },
        { id: 'dist', title: 'Dağıtım noktası', sub: 'Her kola ayrı sigorta', col: 2, left: ['Giriş +', 'Giriş −'], right: ['Çekiş +', 'Çekiş −', 'Aksesuar +', 'Aksesuar −'] },
        { id: 'trac', title: 'Çekiş fişi', sub: '2 A, lokomotife', col: 3, left: ['Güç +', 'Güç −'] },
        { id: 'acc', title: 'Ortak kart R3, J6', sub: '2 A, vagonlara', col: 3, left: ['J6.1 PİL+', 'J6.2 GND'] },
      ], wires: [
        ['pack:Paket +', 'main:Giriş +', 'bat'], ['pack:Paket −', 'main:Giriş −', 'gnd'],
        ['main:Çıkış +', 'dist:Giriş +', 'bat', 'Sigorta ve kesici artı hatta'], ['main:Çıkış −', 'dist:Giriş −', 'gnd'],
        ['dist:Çekiş +', 'trac:Güç +', 'bat', 'Lokomotifin bütün gücü, 0,5 mm²'], ['dist:Çekiş −', 'trac:Güç −', 'gnd', 'Lokomotifin tek GND yolu'],
        ['dist:Aksesuar +', 'acc:J6.1 PİL+', 'bat', 'Karttan TrenBus BAT+ hattına geçer'], ['dist:Aksesuar −', 'acc:J6.2 GND', 'gnd'],
      ] },
      r1('C3', [branch], branchWires, ['B']),
    ],
    notes: ['Tek paketli düzende trenin tek güç kaynağı burasıdır. Kesici kapanınca bütün tren enerjisiz kalır.', 'JP2 takılı olmalı. Gerilim ölçümünü GPIO0’a bağlar.', 'Sigorta değerleri N20 motor için başlangıç değeridir. Akımı ölçünce kesinleşir.'],
  },
  {
    id: 'bd-040', name: 'BD 2-4-0', image: 'locomotive', role: 'Ana kart ve motor', bus: 'yönetici', target: 'lokomotif', state: 'kod hazır',
    parts: ['ESP32-C3-DevKitM-1', 'SN65HVD230 CAN modülü', '5 V regülatör', 'DRV8833 motor sürücü', 'N20 motor, 6 V, 100:1 sınıfı', '4 × 38 × 2 mm O-ring', 'Yardımcı kontaklı çekiş anahtarı', '5 mm LED ve 100 Ω direnç', '20 mm buhar diski ve 5 V sürücüsü', 'MOSFET modülü', 'TrenBus yuvası ve çekiş fişi'],
    diagrams: [
      { title: 'Ana kart', blocks: [
        { id: 'plug', title: 'Çekiş fişi', sub: 'Tenderden, anahtardan önce', col: 0, right: ['Güç +', 'Güç −'] },
        { id: 'bus', title: 'TrenBus yuvası', sub: '1 ve 4 yalıtılır', col: 0, right: ['2 CAN-H', '3 CAN-L'] },
        { id: 'reg', title: '5 V regülatör', sub: 'Harici modül', col: 1, left: ['Giriş +', 'GND'], right: ['Çıkış 5V', 'GND'] },
        { id: 'can', title: 'CAN modülü', sub: 'SN65HVD230, 120 Ω', col: 1, left: ['CAN-H', 'CAN-L'], right: ['VCC', 'GND', 'D', 'R'] },
        { id: 'cpu', title: 'ESP32-C3-DevKitM-1', sub: 'Tren-45 Wi-Fi ağı', col: 2, left: ['5V', 'GND', '3V3', 'GND (CAN)', 'GPIO4', 'GPIO5'], right: ['GPIO6', 'GPIO7', 'GND', 'GPIO3', 'GND (izin)', 'GPIO10', 'GND (fener)'] },
        { id: 'drv', title: 'DRV8833 sürücü', sub: 'Lojik taraf', col: 3, left: ['IN1', 'IN2', 'GND'] },
        { id: 'en', title: 'Çekiş anahtarı', sub: 'Yardımcı kontak', col: 3, left: ['Kontak 1', 'Kontak 2'] },
        { id: 'lamp', title: 'Ön fener', sub: '5 mm LED', col: 3, left: ['Anot', 'Katot'] },
      ], wires: [
        ['plug:Güç +', 'reg:Giriş +', 'bat', 'Motor anahtarından önce ayrılır, 1 A sigorta'], ['plug:Güç −', 'reg:GND', 'gnd'],
        ['bus:2 CAN-H', 'can:CAN-H', 'canh'], ['bus:3 CAN-L', 'can:CAN-L', 'canl'],
        ['reg:Çıkış 5V', 'cpu:5V', 'v5', 'USB takılıyken besleme'], ['reg:GND', 'cpu:GND', 'gnd'],
        ['can:VCC', 'cpu:3V3', 'v33', 'İşlemciden modüle gelir'], ['can:GND', 'cpu:GND (CAN)', 'gnd'],
        ['can:D', 'cpu:GPIO4', 'sig', 'CAN gönderme'], ['can:R', 'cpu:GPIO5', 'sig', 'CAN alma'],
        ['cpu:GPIO6', 'drv:IN1', 'sig', '10 kΩ ile GND’ye çek'], ['cpu:GPIO7', 'drv:IN2', 'sig', '10 kΩ ile GND’ye çek'], ['cpu:GND', 'drv:GND', 'gnd'],
        ['cpu:GPIO3', 'en:Kontak 1', 'sig', 'Kontak kapalıyken sürüşe izin'], ['cpu:GND (izin)', 'en:Kontak 2', 'gnd'],
        ['cpu:GPIO10', 'lamp:Anot', 'sig', '100 Ω seri. Kilit açılınca yanar'], ['cpu:GND (fener)', 'lamp:Katot', 'gnd'],
      ] },
      { title: 'Buhar', blocks: [
        { id: 'reg', title: '5 V regülatör', sub: 'En az 1,5 A', col: 0, right: ['Çıkış 5V', 'GND'] },
        { id: 'cpu', title: 'ESP32-C3', sub: 'Kumandadaki Buhar düğmesi', col: 0, right: ['GPIO1'] },
        { id: 'fet', title: 'MOSFET modülü', sub: '3,3 V ile açılır', col: 1, left: ['VIN', 'GND', 'Sinyal'], right: ['Çıkış +', 'Çıkış −'] },
        { id: 'mist', title: 'Buhar sürücüsü', sub: '5 V, yaklaşık 300 mA', col: 2, left: ['5V', 'GND'], right: ['Disk 1', 'Disk 2'] },
        { id: 'disc', title: '20 mm disk', sub: 'Bacanın dibinde', col: 3, left: ['Uç 1', 'Uç 2'] },
      ], wires: [['reg:Çıkış 5V', 'fet:VIN', 'v5'], ['reg:GND', 'fet:GND', 'gnd'], ['cpu:GPIO1', 'fet:Sinyal', 'sig', '10 kΩ ile GND’ye çek'], ['fet:Çıkış +', 'mist:5V', 'v5'], ['fet:Çıkış −', 'mist:GND', 'motor'], ['mist:Disk 1', 'disc:Uç 1', 'motor', 'Yaklaşık 60 V tepe, uçları yalıt'], ['mist:Disk 2', 'disc:Uç 2', 'motor', 'Yaklaşık 60 V tepe, uçları yalıt']] },
      { title: 'Motor gücü', blocks: [
        { id: 'plug', title: 'Çekiş fişi', sub: 'Tenderden, 2 A sigortalı', col: 0, right: ['Güç +', 'Güç −'] },
        { id: 'sw', title: 'Çekiş anahtarı', sub: 'Ana kontak', col: 1, left: ['Giriş +', 'Geçiş −'], right: ['Çıkış +', 'Geçiş −'] },
        { id: 'drv', title: 'DRV8833 sürücü', sub: 'Güç tarafı, tek kanal', col: 2, left: ['VM', 'GND'], right: ['OUT1', 'OUT2'] },
        { id: 'mot', title: 'N20 motor', sub: 'Arka boji, 6 V', col: 3, left: ['Uç 1', 'Uç 2'] },
      ], wires: [
        ['plug:Güç +', 'sw:Giriş +', 'bat'], ['plug:Güç −', 'sw:Geçiş −', 'gnd'], ['sw:Çıkış +', 'drv:VM', 'bat'], ['sw:Geçiş −', 'drv:GND', 'gnd'],
        ['drv:OUT1', 'mot:Uç 1', 'motor', 'Dönen bojiye kablo payı bırak'], ['drv:OUT2', 'mot:Uç 2', 'motor', 'Yön tersse iki ucu değiştir'],
      ] },
    ],
    notes: ['Buhar için kum domunu çekip çıkar ve yaklaşık 35 ml su doldur. Yazılım iki dakikada bir durdurur; susuz çalıştırma.', 'Lokomotif bütün gücünü ve GND’yi tek kablodan, çekiş çiftinden alır. TrenBus’tan yalnız CAN-H ve CAN-L bağlanır. Böylece motor akımı ince GND damarına giremez.', 'Yazılım motor gücünü %70 ile sınırlar. Tam dolu pilde ortalama 5,9 V eder. 3 V motor kullanma.', 'DRV8833 modülünde nSLEEP (EEP veya SLP) etkin olmalı. Bazı modüllerde 3V3’e bağlanması gerekir.', 'Hattın ilk 120 Ω direnci CAN modülünün üzerindedir. Modülde takılı olduğunu ölç.'],
  },
  {
    id: 'saha', name: 'Saha kartı', role: 'Makas, sinyal, bariyer', bus: 'Wi-Fi', target: 'saha', state: 'kod hazır',
    parts: ['ESP32-C3-DevKitM-1', '2 servo', 'Ayrı servo kaynağı', '3 konum anahtarı', 'Kırmızı ve yeşil LED', '2 × 680 Ω direnç'],
    diagrams: [{ title: 'Hat kenarı', blocks: [
      { id: 'usb', title: 'USB kaynağı', sub: 'Yalnız işlemci için', col: 0, right: ['USB'] },
      { id: 's1', title: 'Ana hat anahtarı', sub: 'Makas düz konumda', col: 0, right: ['Uç 1', 'Uç 2'] },
      { id: 's2', title: 'Yan hat anahtarı', sub: 'Makas ayrım konumunda', col: 0, right: ['Uç 1', 'Uç 2'] },
      { id: 's3', title: 'Bariyer anahtarı', sub: 'Kol tamamen inince', col: 0, right: ['Uç 1', 'Uç 2'] },
      { id: 'cpu', title: 'ESP32-C3-DevKitM-1', sub: 'Lokomotife Wi-Fi', col: 1, left: ['USB', 'GPIO0', 'GND a', 'GPIO1', 'GND b', 'GPIO3', 'GND c'], right: ['GPIO4', 'GND d', 'GPIO5', 'GND e', 'GPIO6', 'GPIO7', 'GND f'] },
      { id: 'sv1', title: 'Makas servosu', sub: 'Elle kullanımda boş', col: 2, left: ['Sinyal', 'GND'], right: ['V+', 'GND'] },
      { id: 'sv2', title: 'Bariyer servosu', sub: '50 Hz', col: 2, left: ['Sinyal', 'GND'], right: ['V+', 'GND'] },
      { id: 'led', title: 'Sinyal LED’leri', sub: 'Her birine 680 Ω', col: 2, left: ['Kırmızı', 'Yeşil', 'Katotlar'] },
      { id: 'psu', title: 'Servo kaynağı', sub: 'Regüle, sigortalı', col: 3, left: ['V+ makas', 'GND makas', 'V+ bariyer', 'GND bariyer'] },
    ], wires: [
      ['usb:USB', 'cpu:USB', 'v5'],
      ['s1:Uç 1', 'cpu:GPIO0', 'sig'], ['s1:Uç 2', 'cpu:GND a', 'gnd'], ['s2:Uç 1', 'cpu:GPIO1', 'sig'], ['s2:Uç 2', 'cpu:GND b', 'gnd'], ['s3:Uç 1', 'cpu:GPIO3', 'sig'], ['s3:Uç 2', 'cpu:GND c', 'gnd'],
      ['cpu:GPIO4', 'sv1:Sinyal', 'sig'], ['cpu:GND d', 'sv1:GND', 'gnd'], ['cpu:GPIO5', 'sv2:Sinyal', 'sig'], ['cpu:GND e', 'sv2:GND', 'gnd'],
      ['cpu:GPIO6', 'led:Kırmızı', 'sig', '680 Ω seri'], ['cpu:GPIO7', 'led:Yeşil', 'sig', '680 Ω seri'], ['cpu:GND f', 'led:Katotlar', 'gnd'],
      ['sv1:V+', 'psu:V+ makas', 'v5', 'Servonun izin verdiği gerilim'], ['sv1:GND', 'psu:GND makas', 'gnd'], ['sv2:V+', 'psu:V+ bariyer', 'v5', 'Servonun izin verdiği gerilim'], ['sv2:GND', 'psu:GND bariyer', 'gnd'],
    ] }],
    notes: ['Trene kablosu yoktur. Yalnız lokomotifin Wi-Fi ağına bağlanır.', 'GND a–f çizimi okunur tutmak içindir. Hepsi kartın aynı GND hattıdır.', 'Şimdilik bir makas ve bir geçit yönetir.'],
  },
];

export const TRAIN = NODES.filter((node) => node.id !== 'saha');

export const OPEN: [string, string][] = [
  ['N20 motorunun etiketi', 'Gerilimini ve devrini öğrenmemiz gerekiyor. 6 V ve 150–330 dev/dk uygundur.'],
  ['Çekiş ağırlığı', 'Lokomotif hafif kalırsa tekerlekler patinaj yapar. Dört tekerlekte lastik halka var. Önce iki vagonla deneyip gerekirse kazana ağırlık koyacağız.'],
  ['İkinci pil', 'R3 kartı iki paketi diyotla ayırıyor. Isınma ve iki kaynaklı kapatma gerçek kartta denenecek.'],
  ['Buhar', 'Disk contası, fitil ve su kapağının sızdırmadığı önce masada, elektroniksiz denenecek.'],
  ['Çok makas', 'Bir saha kartı tek makas yönetiyor. Büyük hat için her makasa numara veren yazılım gerekiyor.'],
];

const W = 176, GAP = 150, PITCH = 20, HEAD = 48;
export interface Laid { width: number; height: number; blocks: (Block & { x: number; y: number; w: number; h: number })[]; wires: { d: string; kind: Kind; index: number }[] }

export const pinOf = (ref: string) => { const at = ref.indexOf(':'); return [ref.slice(0, at), ref.slice(at + 1)] as const; };
export const pinY = (index: number) => HEAD + 12 + index * PITCH;

/** Tek sütunlar yarım adım kayar; böylece karşılıklı yatay kablolar hiçbir zaman üst üste binmez. */
export function layout(diagram: Diagram): Laid {
  const bottoms: number[] = [];
  const blocks = diagram.blocks.map((block) => {
    const y = bottoms[block.col] ?? 2 + (block.col % 2) * PITCH / 2;
    const h = HEAD + Math.max(block.left?.length ?? 0, block.right?.length ?? 0, 1) * PITCH + 4;
    bottoms[block.col] = y + Math.ceil((h + 16) / PITCH) * PITCH;
    return { ...block, x: 2 + block.col * (W + GAP), y, w: W, h };
  });
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const ends = diagram.wires.map(([from, to, kind], index) => {
    const [a, pinA] = pinOf(from), [b, pinB] = pinOf(to);
    const start = byId.get(a), end = byId.get(b);
    const i = start?.right?.indexOf(pinA) ?? -1, j = end?.left?.indexOf(pinB) ?? -1;
    if (!start || !end || i < 0 || j < 0 || end.col !== start.col + 1) throw new Error(`Geçersiz bağlantı: ${from} → ${to}`);
    return { index, kind, col: start.col, x1: start.x + W, y1: start.y + pinY(i), x2: end.x, y2: end.y + pinY(j) };
  });
  const wires = [...new Set(ends.map((end) => end.col))].flatMap((col) => {
    const group = ends.filter((end) => end.col === col);
    const up = group.filter((end) => end.y2 < end.y1).sort((a, b) => a.y1 - b.y1);
    const down = group.filter((end) => end.y2 >= end.y1).sort((a, b) => b.y1 - a.y1);
    return [...up, ...down].map((end, lane, all) => {
      const x = end.x1 + 12 + (lane + .5) * (GAP - 24) / all.length;
      return { index: end.index, kind: end.kind, d: `M${end.x1} ${end.y1}H${x.toFixed(1)}V${end.y2}H${end.x2}` };
    });
  }).sort((a, b) => a.index - b.index);
  return { blocks, wires, width: Math.max(...blocks.map((b) => b.x + b.w)) + 2, height: Math.max(...blocks.map((b) => b.y + b.h)) + 2 };
}
