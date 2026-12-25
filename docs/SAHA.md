# Tren 45 | Telefonla saha kumandası

Bu, tek bir model tren için masaüstü prototipidir. Fiziksel baskı, motor akımı, RF kapsama alanı, gerçek durma mesafesi ve mekanik kilitleme denenmedi. Gerçek demiryolunda veya insan taşıyan bir düzende kullanılmaz. İlk denemede motor ve servo beslemelerini sök. Erişilebilir, kilitlemeli bir fiziksel güç kesici kullan. Telefon düğmesi acil durdurma donanımı yerine geçmez.

## Mimari ve seçim

- **Lokomotif = ana kart.** BD 2-4-0 içindeki ESP32-C3-DevKitM-1 kendi 2,4 GHz ağını açar, telefon sayfasını sunar, motoru harici H-köprüsü üzerinden sürer ve vagonları CAN ile tanır. Telefon, sabit saha kartı ve varsa kamera lokomotife bağlanır. İnternet, ev yönlendiricisi, uygulama ve bulut hesabı gerekmez.
- **Vagon = modül.** Her etkin vagon kendi işini yapar, CAN üzerinden türünü ve durumunu bildirir. Sadece güç veren pasif tender de kullanılabilir; düğüm yoksa panelde gerilimi görünmez. Kablo takıp çıkarırken gücü kes. Kamera, ses, ışık ve pil izleme birbirinden bağımsızdır.
- **Saha = bağlı çevre birimi.** Sabit C3, makas, bariyer, iki LED ve üç konum anahtarını kablolu yönetir. Hareket izni için saha kartının çevrimiçi olması gerekir. Mevcut kod tek makas içindir; ikinci makas ve otomatik istasyon şarjı henüz donanım komutu almaz. Radar çevreyi ölçer ve gösterir, treni durdurmaz.
- **Neden Wi-Fi?** Telefon standart IP ile bağlanır. ESP-NOW saha düğümleri için ileride değerlendirilebilir; telefon için yine ağ geçidi gerekir, ayrıca aynı radyo kanalını planlamak gerekir. MQTT ile birden fazla merkez yönetilebilir; şimdilik aracı sunucu ihtiyacını kaldırdık. Saha ile araç arasında hareketli kablo yoktur. ESP32-C3'ün TWAI birimi klasik CAN içindir; CAN-H/L doğrudan GPIO'ya bağlanmaz.

## Malzemeler ve güç

Başlangıç: 3 × ESP32-C3-DevKitM-1, 2 × SN65HVD230 modülü, iki uçta 120 Ω, kırmızı/yeşil iki düşük akımlı LED ve ayrı 680 Ω dirençler, üç normalde açık konum anahtarı, iki servo, uygun motor sürücüsü, 5 V regülatörler, fiziksel kesici ve sigortalar. Manuel makasta yalnız bariyer servosu gerekir. Servo ile makas denenecekse önce kızağın hareket kuvvetini ölç.

1. Saha kartını USB'den, servoları **ayrı**, üreticinin gerilim aralığına uygun regüle kaynaktan besle. Servo kaynağı eksi ucu ve saha GND ortak olmalı. Tepe akımı iki servonun birlikte sıkışma akımını kaldırmalı. Yakına uygun kondansatör ve sigorta yerleştir. Servoyu kartın 3V3 pininden besleme. Kartın USB ve 5 V girişlerini aynı anda besleme.
2. Tender: hazır korumalı, dengeli şarj çözümü olan 2S paket → pakete yakın sigorta → fiziksel DC kesici → ayrı korumalı motor ve aksesuar dalları. Motor için ayrı çift; kontrol için regüle besleme. Şarj kollarına enerji verme. Ek paketi bağlama. Kablo kesitini ve sigortayı akım ölçümünden önce kesinleştirme.
3. Motor: N20 redüktörlü, 6 V, 100:1 sınıfı, çıkışta yaklaşık 150–330 dev/dk. DRV8833 modülünün tek kanalı kullanılır (2,7–10,8 V, kanal başına 1,5 A RMS). Örnek yüksek güçlü 6 V N20'lerde sıkışma akımı 1,5–1,6 A'dır; kendi motorunu ölç. Yazılım %70 sınırıyla 8,4 V'ta ortalama 5,9 V verir ve yaklaşık 20 ms'de %1 artarak kalkar. 3 V motor kullanma. nSLEEP etkin olmalı; girişleri 10 kΩ ile aşağı çek. Her iki giriş sıfırda serbest dönme varsayılır; frenleme ve yokuşta tutma garanti edilmez.
4. **Tek GND yolu:** Lokomotif gücü ve GND'yi yalnız çekiş çiftinden alır. Kabindeki TrenBus ucunda 1 (BAT+) ve 4 (GND) yalıtılır, yalnız 2 ve 3 bağlanır. Başlangıç sigortaları: ana 3 A, çekiş 2 A, aksesuar 2 A (gecikmeli), lokomotif regülatörü 1 A (buhar dahil); çekiş kablosu 0,5 mm². Akımı ölçünce kesinleştir.

## Kablolama · GPIO numaraları

| Kart | GPIO | Bağlantı |
|---|---|---|
| Saha | 4 / 5 | Makas (1320–1680 µs) / bariyer servo sinyali, 50 Hz. 3,3 V lojik kabul etmiyorsa uygun tampon kullan. |
| Saha | 6 / 7 | Kırmızı / yeşil LED anodu, her birine ayrı 680 Ω seri direnç. Katot GND. |
| Saha | 0 / 1 | Ana hat / yan hat konum anahtarı; ilgili konumda GND'ye kapanır. |
| Saha | 3 | Bariyer tamamen inince GND'ye kapanır. Üç girişte dahili pull-up var. |
| Lokomotif | 6 / 7 | H-köprü IN1 / IN2, 18 kHz PWM. Motor yalnız sürücü çıkışlarına. |
| Lokomotif | 1 | Buhar: 3,3 V ile açılan MOSFET modülü, sürücünün 5 V'unu keser. 10 kΩ ile GND'ye çek. |
| Radar | 6 / 0 / 1 | Servo sinyali (50 Hz) / VL53L1X SDA / SCL. R3'te J5 A, B, C; JP2 takılmaz. |
| Lokomotif | 10 | Ön fener: 100 Ω → LED anodu, katot GND. Kilit açılınca yanar. |
| Lokomotif ve C3 vagon | 4 / 5 | TWAI TX → transceiver D; TWAI RX ← R. SN65HVD230 VCC 3,3 V, GND ortak, RS yüksek hızlı kip için GND. |
| Yolcu | 6 | Aydınlatma MOSFET kapısı üzerinden aç/kapa. 100 Ω seri, 10 kΩ aşağı çekme; 3,3 V'ta iletimi belirtilen N-MOSFET. Kaynak GND, drain şerit eksi; şerit artı uygun regülatöre. |

GPIO2, 8 ve 9 açılış pinleridir. 4–7 harici JTAG ile ortak olabilir; bu prototipte harici JTAG bağlama. Farklı C3 kartlarının baskı üzerindeki pin numaralarını ayrıca doğrula. GPIO'lara 5 V veya BAT+ uygulama.

TrenBus sırası: **1 BAT+, 2 CAN-H, 3 CAN-L, 4 GND**. 2 ve 3 bükümlü. Lokomotif ve son vagonda H–L arasına birer 120 Ω; modüllerde takılı dirençleri kontrol et. Enerji kesikken H–L yaklaşık 60 Ω olmalı. 125 kbit/s, standart 0x241 kimliği, üç bayt komut, 100 ms aralık. Çalışan bir CAN ağı için karşı düğüm gerekir. CAN çevrimdışı kalırsa vagon 600 ms sonra ışığı kapatır. Bus-off halinde arızayı giderip yeniden başlat. Motor kumandası CAN'a bağlı değildir.

## Ortak vagon kartı R3

`cad/designs/trenbus_kart.ket`: 64 × 42 × 1,6 mm, iki katman, dört Ø3,2 delik (56 × 34 mm aralık). Üzerinde SN65HVD230, 1,1 A tutma akımlı PTC (1812L110), seçilebilir 120 Ω, pil girişi, geri akım diyodu, ters kutup MOSFET'i, ani gerilim diyodu ve gerilim bölücü var. İşlemci kartı üzerine **doğrudan takılmaz**; J4'ten kısa kablolarla bağlanır, böylece C3 ve S3 aynı kartı kullanır. Kart üretilmedi ve denenmedi.

| Bağlantı | Uçlar (1'den başlayarak) |
|---|---|
| J1, J2 · TrenBus | BAT+, CAN-H, CAN-L, GND. İkisi arasında doğrudan geçiş. |
| J3 · harici regülatör | VF (sigortalı 2S), GND, 5 V. Regülatörün çıkışını takmadan önce 5 V'a ayarla ve ölç. |
| J6 · pil girişi | PİL+, GND. Yalnız Tender ve Enerji. SS54 diyot üzerinden BAT+ hattına geçer; vagon sigortasından önce gelir, bu yüzden kendi 2 A gecikmeli sigortası şarttır. |
| JP2 · ölçüm | Yalnız Tender ve Enerji'de takılı. J6 gerilimini 33 kΩ / 10 kΩ bölücüden B ucuna (GPIO0) verir. Harici bölücü takma. |
| J4 · işlemci | 5V, GND, 3V3, TX, RX, A, B, C |
| J5 · modül | 5V, 3V3, GND, GND, A, B, C, VF |

| J4 ucu | ESP32-C3-DevKitM-1 | XIAO ESP32S3 Sense |
|---|---|---|
| TX / RX | GPIO4 / GPIO5 | GPIO5 / GPIO6 |
| A | GPIO6: ışık MOSFET'i veya DFPlayer RX (1 kΩ ile) | boş |
| B / C | GPIO0 / GPIO1: gerilim bölücü veya şarj kontakları | boş |

- 3V3 işlemci kartının çıkışından gelir; J5'teki 3V3 yalnız küçük sensörler içindir. J5'teki VF ham pil gerilimidir (8,4 V'a kadar), GPIO'ya bağlama.
- J3'ten besliyorken işlemci kartına USB takma.
- JP1'i yalnız hattın iki ucundaki kartlarda kapat.
- BAT+ yolu 2 A ve 10 °C ısınma varsayımıyla 0,79 mm çizildi. Motor akımını bu karttan geçirme. PTC 25 °C'de 1,1 A taşır, yaklaşık 2 A'da atar; sıcakta sınır düşer. Vagon regülatörü en az 1,5 A sürekli olmalı; 5 V tarafında elektronik dahil yaklaşık 1,3 A kalır. Aksesuar hattının **toplamı** 2 A'dır: iki vagon aynı anda tam yük çekemez. TrenBus güç damarları en az 0,35 mm² (AWG22) olmalı. PTC ile 2 A sigortanın sınırları yakın olduğundan sert bir kısa devrede tender sigortası da atabilir. PTC yalnız o vagonun kolunu korur; paket sigortası ayrıca gerekir.
- Q1 (AO3401A) o kartın kendi devresini ters kutuptan, D2 pil girişini ters bağlantıdan korur. D1 (SMAJ10A) ani gerilimi sınırlar. J1–J2 arasındaki hat ters takılan bir kabloyu diğer araçlara geçirir; yine ölç. İlk enerjiyi akım sınırlı kaynaktan ver.
- D2 yaklaşık 0,3–0,5 V düşürür ve 2 A'da 1 W'a kadar ısınabilir. Sıcaklığını ölç.
- J1 ve J2'nin 1 numaralı ucu ikisinde de kartın üst kenarına yakındır. Fiş yönünü takmadan önce süreklilikle doğrula.
- `cad/out/saha/trenbus_kart_ayak.stl` kartı 6 mm yükseltir; dört M3 × 6 vida plastiğe girer. Lokomotif kabini bu karta göre ölçülmedi; orada mevcut taşıyıcı ve ayrı CAN modülü kullanılır.

## Modül adresleri ve gerçek işlevler

| PlatformIO hedefi | Varsayılan ID | Bağlantı ve davranış |
|---|---|---|
| `lokomotif` | yönetici | GPIO3 dahili pull-up, fiziksel çekiş izin kontağı kapalıyken GND. Bakım ve şarjda açılmalı. Ayrı güç kesicinin yardımcı kontağını kullan; GPIO üzerinden motor akımı geçirme. |
| `saha` | Wi-Fi | Yukarıdaki konum girişlerini 100 ms'de bir lokomotife iletir. Kesintide kırmızıya geçer, servo hedeflerini korur. |
| `vagon` | 1 | Yolcu aydınlatması. Birden çok vagon için farklı NODE_ID ile yeniden derle. Işık komutu ortaktır. |
| `ses` | 2 | C3 GPIO6 (TX) → 1 kΩ → DFPlayer Mini RX. GND ortak, besleme regüle 5 V. Bir uyumlu hoparlör SPK1–SPK2 arasına. FAT32 microSD'de kendi `/mp3/0001.mp3` dosyanı kullan. Komut gönderimi sesin çalındığını doğrulamaz. |
| `tender`, `enerji` | 3, 4 | 2S paket gerilimi: R3 kartında J6 ve takılı JP2. Kartsız kurulumda: korumalı, anahtarlı paket artı → 33 kΩ → GPIO0 → 10 kΩ → ortak GND. GPIO0–GND arasına 100 nF. 8,4 V'ta yaklaşık 1,95 V. Kart kapalıyken girişte gerilim bırakma. Multimetreyle kalibre et; voltajdan doluluk veya hücre dengesi çıkarılmaz. |
| `sarj` | 5 | IP2326 USB-C 2S modülü, iki PC817 ile izole okunur. Şarj LED'i → 1 kΩ → optokuplör → GPIO0; USB 5 V → 1 kΩ → optokuplör → GPIO1. Çıkışlar GND'ye çeker. LED yanık: şarj; sönük: dolu; yanıp sönüyor: hata. |
| `radar` | 7 | 9 g servo + VL53L1X (Pololu kütüphanesi 1.3.1). 19 yön, 10° adım, 1,3 m. Her ölçüm `0x340 + NODE_ID` üzerinde `[yön, mm alt, mm üst]`. 25 cm altı ve radar düdüğü açıkken yönetici Ses vagonunu çaldırır, en sık 4 saniyede bir. |
| `damper` | 8 | MG90S servo, R3 J5 A (GPIO6), 5 V ve GND; servoya yakın 470 µF. Düz 1500 µs, iki uç ±930 µs. Servoyu dişliler takılı değilken orta konuma getir, yönü ve uç açıyı kasa boşken doğrula; servo ucuna dayanıyorsa `tubTravel` değerini küçült. 600 ms komut gelmezse kasa yaklaşık 2 saniyede düzelir. Konum ölçülmez. |
| `gozlem` | 6 | XIAO ESP32S3 Sense, PSRAM, kamera ve anten. TWAI TX=GPIO5 (D4), RX=GPIO6 (D5), SN65HVD230. Kamera etkinleşince yerel ağda 320×240 JPEG `/frame.jpg`; panel yaklaşık 2 kare/s ister. Kamera açıkken aynı özel ağdaki diğer istemciler de kare okuyabilir. |

**Enerji akışı:** İlk denemede yalnız korumalı Tender paketi kullan. Enerji vagonu ek kaynak olarak kullanılacaksa paket başına sigorta, ters akım önleme ve akım sınırlama gerekir. BAT+ aksesuar hattıdır; motor akımını buradan geçirme. R3'ün J6 girişindeki diyotlar iki paketi vagon hattı için ayırır; iki araçta da R3 gerekir ve henüz denenmedi. Motor yalnız Tender'den beslenir. En basit çalışma düzeni tek aktif paket ve elle seçilen yedektir.

**Şarj modülü:** IP2326, 5 V girişten 2S paketi yükselterek doldurur; veri sayfasına göre 2S'te 8,4 V sabit gerilim, yaklaşık 1 A ve en çok 40 mA denge akımı. **2S sürümünü** ve B+, BM, B− uçları olan kartı al; kartın gerçek ayarını pilsiz ölçerek doğrula. Çekişi kes, tek paketi trenden ayır, B+/BM/B− ucunu paketin şarj ve denge fişine bağla. BMS şarj cihazı değildir. Isınan veya şişen paketi şarj etme, başından ayrılma. TrenBus'tan şarj yok. **İstasyon:** vagonun altındaki kızak rayların arasındaki üç yaya değer, mıknatıs 5 V'u açar (`cad/sarj.py`, `docs/standart.md` §5). İlk denemede paketi trenden ayır. Daha pahalı ve I2C ile ölçüm veren seçenek BQ25887'dir.

**Buhar:** 20 mm, yaklaşık 108 kHz, 5 V 300 mA ultrasonik disk kiti. Disk, buhar kapağının üst yuvasına kendi lastiğiyle girer; `buhar_halka` dört yandan bastırır ve sıcak silikonla değil ince silikon mastikle sızdırmaz edilir. Ø8 mm fitil depodan diskin altına değmeli. Kum domunu (`lok_su_kapagi`) çek, şırıngayla en çok 35 ml damıtılmış su koy. Yazılım 120 saniyede keser, su seviyesini ölçmez; susuz çalıştırma. Disk uçlarında onlarca volt vardır, yalıt. Önce masada, elektronik takılı değilken 30 dakika sızdırmazlık dene. Kullanımdan sonra suyu boşalt.

**CAN protokolü:** Standart 11 bit, 125 kbit/s. Yönetici 100 ms'de bir `0x241` üzerinde üç bayt gönderir: ışık, yerel dosya çalma sayacı (0 dur), kamera izni. `0x242` damper hedefini taşır: 0 düz, 1 sol, 2 sağ. Her modül 500 ms'de bir `0x300 + NODE_ID` üzerinde `[tür, değer alt bayt, değer üst bayt]` yollar. Tür 1 ışık, 2 ses isteği, 3 mV, 4 durum bitleri, 5 kamera IP son sekizlisi, 6 radarın en yakın mesafesi (mm), 7 damper komutu (3 hareket). ID aralığı 1–31. Her adrese tek cihaz; fiziksel vagon sırasını mesajlar göstermez. 1,6 saniye sessiz kalan modül listeden düşer. 600 ms komut kesintisinde ışık, ses ve kamera kapanır. Bu prototip bir kamera ve bir ses kanalı içindir.

## Yazılımı yükleme

`firmware/` içinde `platformio.ini`, `src/main.cpp`, `include/control.h`, `include/panel.h`, `include/module.h` bulunur. PlatformIO Core 6 ve espressif32 6.10.0 kullanıldı. Kartları **tek tek** bağla. `include/secrets.h` dosyasına kendi rastgele 16–63 karakterlik ASCII parolanı `#define TRAIN_PASS "..."` biçiminde yaz. Gerçek parolayı paylaşma. Saha, Gözlem ve lokomotif aynı parolayla derlenmeli. Bu dosya Git'e girmez. Parola yoksa lokomotif ağ açmaz.

```sh
cd firmware
pio run -e saha -t upload
# USB'de kartı değiştir
pio run -e lokomotif -t upload
# USB'de kartı değiştir
pio run -e vagon -t upload
```

`Tren-45` ağına bağlan, internetsiz ağda kal, `http://192.168.4.1` aç. Sitenin **Kumanda** sayfası yalnız benzetimdir. Gerçek panel C3'ün adresindedir. Özel ağa yalnız kendi telefonunu ve lokomotifi al. Yerel HTTP ve UDP/4551 kullanılır. Ağdaki diğer cihazlar güvenilir varsayılır; web oturum anahtarı ve sıra numarası vardır, UDP ayrıca kimlik doğrulamaz. İnternete açma. İkinci tarayıcı paneli açarsa önceki oturum geçersizleşir ve sistem kilitlenir.

## İlk çalıştırma

1. Motor çıkışını ayır, servo kollarını sök. Kırmızı LED'i ve fiziksel güç kesiciyi kontrol et. Lokomotif, saha sorgularını görünce bağlı gösterir; bu bilgi motorun gerçekten döndüğünü veya durduğunu kanıtlamaz.
2. Servo komutları başlangıçta ana hat ve bariyer aşağıdır. İlk kilit açılışında servo hareket edebilir. `main.cpp` içinde makas ve bariyer değerlerini önce mekanizmadan bağımsız, kademeli kalibre et. Servonun tam açı aralığı modele bağlıdır. Manuel makasta GPIO4 boş kalır; kolu elle seçip ekranda aynı rotayı iste.
3. Kilidi aç, kırmızıdayken rota seç. Yalnız **bir** makas anahtarı ve bariyer alt anahtarı kapanmış olmalı. Son değişiklikten en az 1,5 s sonra yeşili seç. Sürüş komutu basılı tuttuğun sürece gönderilir. Bırak, kırmızıya geç, fiziksel duruşu ve hat boşluğunu görmeden makasa dokunma. Son motor komutundan en az 1,5 s boyunca konum değişimi reddedilir.
4. Tekerlekler havadayken düşük güçte dene. Ekranı kilitle, Wi-Fi'yi kes, sınır anahtarını aç, bir seferde yalnız bir arızayı dene. Telefon komutları 650 ms kesilirse ana kart kilitlenir. Lokomotif 400 ms saha bilgisi alamazsa PWM sıfırlanır; yeniden hareket için kilidi elle açmak gerekir. Mekanikler son konumda tutulur. Süreler yazılım hedefidir. Donanım arızası, servo sıkışması veya gerçek araç işgali algılanmaz.

Diğer kartları da aynı şekilde `pio run -e ses -t upload`, `pio run -e tender -t upload`, `pio run -e enerji -t upload`, `pio run -e sarj -t upload`, `pio run -e radar -t upload`, `pio run -e damper -t upload` veya `pio run -e gozlem -t upload` ile yükle. C3 hedefini S3'e yükleme.

## Ket, baskı ve mekanik montaj

`cad/designs/lok_ana_kart.ket`: kabin içi 54 × 64 × 6,1 mm taşıyıcı. Platformda kabin merkezine, anten ve USB erişimine göre yönlendir. Raylar arasında 26,6 mm net en vardır. Kartı izole yükselticiyle yerleştir, bağları komponentlere bastırma. Vida başları, güç sürücüsü soğutması ve kablo büküm payını gerçek kartla ölç. Taşıyıcı bir PCB değildir.

`cad/designs/saha_merkezi.ket` düzenlenebilir açık tabladır. 110 × 74 × 7,5 mm; 39 × 25,4 mm nominal kart, iki yanda 0,6 mm pay. USB ve anten uçları açık. Anteni tabla kenarına getir. İzole yükseltici ve ince plastik bağlarla sabitle; pinleri sıkıştırma. Sağ taraf dağıtım modülüne ayrıldı. Tablayı köşe deliklerinden yükselterek bağla; altta bağlara yer bırak. Bu bir PCB veya yağmur korumalı kutu değildir.

`cad/saha.py` aynı Ket komutlarını ve ray ölçülerini kullanır. `cad/KLASIK.md` Python ortamında `python cad/saha.py` çalıştır. STL'ler `cad/out/saha/` içinde. X2D ana nozul 0,4 mm, başlangıç katmanı 0,20 mm; PETG için üretici profili, 4 duvar. Dilimleyicide servo sehpası çıkıntılarını ve rampa altını kontrol et. Mekanik aksamı önce motorsuz, yüksüz dene.

- **Makas:** Eski kayan tabla kalktı. Yeni makas gerçek demiryolu gibi çalışır: sabit göbek, iki oynar dil, çekme çubuğu ve yan kutuda ters duran 9 g servo. Tasarlayıcıdaki iki düz rayın yerine geçer (400 mm; ayrım R750, 30°). Her takım: `on`, `arka`, `dil_duz`, `dil_yay`, `cubuk`, `kutu`. Dil uçları 6 mm açılır. `on` ve `arka` parçayı iki geçmeden birleştir. Dilleri alttan M3 × 14 ile pimlerine tak, sıkma; serbest dönmeli. Çubuğu kanala yatır, M2 × 8 ile iki dile bağla. Uçlarda çapak kalırsa zımparala.
- **Makas servosu:** Servoyu mili aşağı bakacak şekilde iki direğe M2 ile bağla. Tek kollu horn'un 9 mm uzağına Ø1,9 pim tak; pim çubuktaki yarığa girer. Orta konum 1500 µs, düz 1680, ayrım 1320 µs. Sağ makasta `turnoutStraight` ve `turnoutBranch` değerlerini yer değiştir. Önce pimi takmadan yönü ve açıyı dene. İki mini anahtarı kutunun içine, çubuğun tırnağı iki uçta basacak şekilde tak. CAD taramasında ortalanmış aks çifti iki yolda da çakışmadan geçti. Tekerlek 0,6 mm yana kayınca kılavuz ray sırtından tutar; bu beklenen temastır. Gerçek tekerlekle göbek geçişi denenmedi. Tren makasın üstündeyken dilleri oynatma.
- **Ölçülü ara ray:** Tasarlayıcı iki ucu standart parçayla bağlayamazsa `S137.5` veya `L7.2` gibi kodlar verir. `python cad/ara_ray.py S137.5 L7.2` STL'leri üretir.
- **Geçit:** Bir 200 mm düz ray, bir orta kaplama ve iki rampa. Orta parçayı traverslere ortala. Rampaların düz üst uçlarını hat ekseninden 29 mm uzağa getir; kısa alt oyuk traverslere bakar. Tekerlekleri elle geçir. Ray dışında bir servo sehpası ve bir bariyer kolu kullan. Servo gövdesi 23,8 × 13,2 mm açıklık, kulak merkezleri 28 mm varsayımı. Sehpayı mil yatay olacak şekilde bir dik desteğe bağla. Kolun 16 mm aralıklı deliklerini kendi servo hornuyla karşılaştır. Kapanınca fiziksel alt anahtara basmalı. Kol trenin üstüne değil, yol yaklaşımına inmelidir.
- **Sinyal:** 6 mm dış çaplı içi boş boru, 1 ayak, 1 kafa, iki Ø5 LED. Kabloları borudan geçir, üst kırmızı alt yeşil. Kafayı boruya arkadan sabitle. Ray ekseninden yaklaşık 80 mm yanda konumlandır. 3D çizimde renkler yerleşimi gösterir.
- **Köprü:** 200 mm düz rayı `kopru_taban` üstüne ortala. **Ayaklı:** iki `kopru_kafes`, her 200 mm'de bir `kopru_ayak_60`–`240` (20 mm adım), üstte `kopru_baslik`, altta iki `kopru_pabuc`. Uçtaki ayak tablanın ucundan 34 mm içeride, ek yerindeki ayak tam ortadadır. Başlığı tablaya M3 × 16 ile bağla; tabladaki delikler iki ayak yerine de uyar. Ayak yüksekliği zeminden tablanın altınadır. **Uzun, ayaksız:** iki `kopru_kafes_uzun`; her ekte iç ve dış yüze dört `kopru_ek`, altta ve üstte M3 × 16. İki uç kıyıya en az 25 mm oturmalı. Dayanım hesaplanmadı ve denenmedi: önce masada, trenin iki katı ağırlıkla sehim ölç.
- **Depo:** İki alın, iki yan, iki çatı yarısı ve bir düz ray. Yanları alınların arasına yapıştır, çatıyı sökülebilir bırak. Açıklık 142 × 174 mm, tek bölüm iç uzunluğu 200 mm. 300 mm lokomotif için iki bölüm kullan, ortadaki alınları çıkar. Önizlemede komşu 200 mm bölümlerin çatı payları örtüşebilir; fiziksel birleştirmede ara saçakları kısalt.

## Üretici kaynakları

- [Espressif DevKitM-1 pinleri ve boyut çizimi](https://docs.espressif.com/projects/esp-idf/en/v5.2/esp32c3/hw-reference/esp32c3/user-guide-devkitm-1.html)
- [Espressif SoftAP](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/wifi.html) ve [ESP-NOW kanal koşulları](https://docs.espressif.com/projects/esp-idf/en/v5.0.4/esp32c3/api-reference/network/esp_now.html)
- [ESP32-C3 TWAI](https://docs.espressif.com/projects/esp-idf/en/release-v5.1/esp32c3/api-reference/peripherals/twai.html), [TI SN65HVD230](https://www.ti.com/product/SN65HVD230), [TI DRV8833 sınırları](https://www.ti.com/product/DRV8833)

- [Espressif kamera sürücüsü ve desteklenen işlemciler](https://github.com/espressif/esp32-camera), [Seeed XIAO ESP32S3 Sense kamera uçları](https://wiki.seeedstudio.com/xiao_esp32s3_camera_usage)
- [DFRobot DFPlayer Mini](https://wiki.dfrobot.com/DFPlayer_Mini_SKU_DFR0299). I2S alternatifi [MAX98357A](https://www.analog.com/en/products/max98357a.html) PCM akışı gerektirir; ilk sürümde ses dosyası vagonda yerel tutulur.
