# Tren ortak standardı

Bütün lokomotif ve vagonların uyması gereken ölçü, bağlantı ve hat (bus) standardı. **Durum: tasarım önerisi.** Hiçbir parça basılmadı; kanca ve halka, konnektör, akım ve veri hattı fiziksel olarak denenmedi. Varsayımlar `cad/params.json` içinde parametredir ve test sonrası değişebilir.

**Bu belge proje içi standarttır, ticari 45 mm sistemlere uygunluk beyanı değildir.** Hazır vagon/kuplör adaptörü ve NEM 310 ölçü karşılaştırmasının sınırları: [uyumluluk.md](uyumluluk.md).

## 1. Ölçü

| | Değer | Not |
|---|---|---|
| Ray açıklığı | 45 mm | değişmez |
| Standart vagon şasisi | **250 × 90 mm** | eski 220 mm yolcu vagonunun yerine; 256 mm tablaya düz sığar |
| Gövde | ≤ 236 × 86 mm | çatı ayrı baskı |
| Vagon aks merkezleri | ±75 mm (150 mm aralık) | Her uçta tek akslı döner taşıyıcı; toplam 4 tekerlek, 2 aks, 4 rulman. Eski iki akslı bojiler artık 250 ailesinde kullanılmaz |
| Kirişler arası | **40 mm** (250–250 ve tender–250); araç adımı 290 mm | R750'de iç tampon başları arası ≈ 8 mm (`coupling_calc.py`) |
| Gövde yüksekliği | ≤ 135 mm ray üstü (çatı dahil), donanım (radar vb.) ≤ 160 mm | lokomotif bacası kısaltıldı: yaklaşık 142 mm; kabin çatısı yaklaşık 150 mm |
| Bağlantı | lokomotif–tender: 44 mm çeki kolu; tender–250 ve 250–250: kanca + düşen halka | `db_pitch`, `cpl_*` |

R750'de 150 mm aks aralığı: gövde ortası yaklaşık 3,8 mm içe kayar; iki tek akslı uç taşıyıcı gövdeye göre yaklaşık ±5,7° yönlenir. Nominal sınır ±10°; süspansiyon değildir. İki 250 vagon arasındaki açı ≈ 22°; halka 30 mm geniş olduğu için kanca halkanın içinde yana kayar (en az ≈ 2 mm pay, tender–250'de). Yan tamponlar yalnız görseldir ve virajda birbirine değmeyecek kadar geride durur.

## 2. Bağlantı: kanca + düşen halka, ara kablo

Mekanik bağlantı ile elektrik ayrıdır. Önceki öneri (T45: koni–huni, mıknatıs, 8 pogo temas tek kafada) bu ölçekte fazla parça, ince duvar ve ±0,5 mm hizalama istediği için bırakıldı.

- **Kanca (önde).** Her 250 vagonun **ön** kirişinin altında kısa, sabit bir kanca vardır (37 × 8 mm, kirişten 22 mm dışarı). Kirişi önden yaka, arkadan dudakla kavrar; alttan tek M3×12 vida ile platform göbeğine tutturulur. Ucu rampalıdır, rampanın sonunda 4 mm yüksek bir diş vardır.
- **Düşen halka (arkada).** Her 250 vagonun ve tenderin **arka** kirişinin altında, iki kulak arasında Ø2 pimde dönen düz bir halka vardır (iç 30 mm geniş). Kendi ağırlığıyla yatay durur; kuyruğu kulaklar arasındaki tavana dayandığı için daha aşağı sarkmaz.
- **Bağlama.** Arkadaki aracı öndekine doğru it: halka kancanın rampasına biner, kalkar ve dişin arkasına düşer. **Ayırma:** halkayı parmakla kaldır, araçları ayır. Araçlar hep kanca öne bakacak yönde dizilir.
- **Lokomotif–tender.** Eski Faz 3 çeki çatalları ve 44 mm kol kalır.
- **Kuvvet.** Çekmede halka dişin arka yüzüne, itmede kancanın yakasına dayanır (boşluk ≈ 4 mm düz yolda). Tamponlar görseldir.
- **Elektrik.** Tender ve vagonlarda dört kutuplu yuva hedefi: ray üstünden ≈ 63 mm, cep 12,4 × 6,2 × 8 mm, tel çıkışı 6 × 3 mm. JST-XH 4P sınıfı varsayımdır; önce [yuva numunesini](../cad/out/klasik/trenbus_yuva_numune.stl) bas. Gövde baskısından önce gerçek fişin kilidini, temasını ve kablo çıkışını dene. Radar kabininde yalnız arka yuva var; ön uç için [ayrı tutucu](../cad/out/klasik/radar_on_yuva.stl) kullan. Lokomotifte kablo kabin arka açıklığından geçer.
- **Kablo boyu.** Düz hatta iki 250 yuva yüzü arasında 40 + 9 + 9 = 58 mm var. 80 mm başlangıç boyudur. Gözlem’in balkonundan sonra 22 mm daha gerekir; kalan pay sıfır olur. R750, S dönüşü ve fiş büküm payını iple ölç. Döngüyü yukarı al, kabloyu içeride sabitle. Güç kesikken önce mekanik bağlantıyı, sonra fişleri tak. Sökerken gücü kes ve önce fişleri çıkar.

Pin sırası (dışarıdan yuvaya bakarken kanal üstte, soldan sağa; kablo tarafından ters görünür). İki uçta 1→1, 2→2, 3→3, 4→4. Fişin üretici numarasını kontrol et. İki uç da sökülüyken her damarın yalnız kendi karşılığına ilettiğini ölç.

| Pin | Hat | Açıklama |
|---|---|---|
| 1 | **BAT+** | tren besleme hattı, 2S pil gerilimi 6,0–8,4 V, sigortalı |
| 2 | **CAN-H** | veri hattı |
| 3 | **CAN-L** | veri hattı |
| 4 | **GND** | ortak toprak |

## 3. TrenBus: güç + veri

- **Güç.** Tenderde korumalı 2S paket → pakete yakın ana sigorta → DC anahtar → iki ayrı korumalı dal. Motor gücü Ø8 geçişten ayrı çiftle kabindeki sürücüye gider. Aksesuar dalı ters akım koruması ve akım sınırlamasıyla BAT+ hattını besler. İkinci pili doğrudan paralel bağlama. İlk denemede yalnız tender beslesin. Araç girişindeki yerel dalda PTC/eFuse ve 5 V / 3,3 V regülatör kullan. Besleyici için 2 A, tüketici için 1 A yalnız öneri; toplam yük, kontak kapasitesi, gerilim düşümü ve kablo kesiti doğrulanmalı.
- **Veri.** CAN 2.0, öneri 125 kbit/s. CAN-H/L bükümlü çift, ana hattan kısa dallarla 3,3 V alıcı-vericiye (ör. SN65HVD230) ve oradan denetleyiciye (ör. ESP32-C3 TWAI). Yalnız lokomotifte ve son araçta H–L arasına 120 Ω tak. Modüllerdeki mevcut dirençleri say. Enerjisiz hatta 2–3 arasında yaklaşık 60 Ω beklenir. İlk denemede sonlandırmayı elle taşı.
- **Mesajlar (öneri).** Lokomotif periyodik durum ve komut yayınlar. Kalp atışı hangi düğümün çevrimiçi olduğunu bildirir; fiziksel sıralamayı elle kaydet.
- **Şarj ayrı.** Şarj modülü, çekişten ayrılmış tek bir Tender veya Enerji paketine ait harici şarj cihazının durumunu izler. Paket üreticisinin özel şarj bağlantısını kullan. TrenBus üzerinden şarj yok. §5 gelecek mekanizma taslağıdır. [Uygulanan modül protokolü](SAHA.md).

## 4. Araç ailesi (ilk set)

| id | Ad | Görev | Hat |
|---|---|---|---|
| `bd-040` | BD 2-4-0 lokomotif (eski model id korunur) | çekiş, CAN yöneticisi | CAN, çekiş gücü tenderden |
| `tender-160` | Tender 160 | kömürlük görünümünde ana pil | BAT+ besler |
| `yolcu-250` | Yolcu 250 | iç aydınlatma, pencere ışıkları | tüketir, CAN |
| `enerji-250` | Enerji vagonu | ek 2S paket + BMS, gerilim göstergesi | BAT+ besler, CAN |
| `radar-250` | Radar vagonu | dönen anten tablası, mesafe sensörü | tüketir, CAN |
| `sarj-250` | Şarj vagonu | alt kontak kızağı, şarj durumu ışık çubuğu | kendi devresi, CAN |
| `ses-250` | Ses vagonu | hoparlör, düdük ve anons | tüketir, CAN |
| `gozlem-250` | Gözlem vagonu | kamera kubbesi, gözlem pencereleri | tüketir, CAN |

Hepsi 250 mm şasi, iki **tek akslı döner taşıyıcı** (toplam dört tekerlek), bir kanca ve bir halka kullanır. Radar ön yuvası ayrı basılır. Gövde CAD parçaları (`cad/README.md` Faz 4c):

| id | Gövde parçaları | Üst yükseklik (ray üstü) |
|---|---|---|
| `yolcu-250` | `yolcu_govde`, `yolcu_cati` | ≈ 131 mm |
| `enerji-250` | `enerji_govde`, `enerji_cati` | ≈ 128 mm |
| `radar-250` | `radar_kabin`, `radar_cati`, `radar_kaide`, `radar_tabla`, `radar_direk`, `radar_anten` | çanak ≈ 147 mm |
| `sarj-250` | `sarj_platform_kizak`, `sarj_govde_duz`, `sarj_cati`, `sarj_kizak` | ≈ 100 mm |
| `ses-250` | `ses_govde`, `ses_cati` | ≈ 129 mm |
| `gozlem-250` | `gozlem_govde`, `gozlem_cati`, `gozlem_kubbe` | kubbe ≈ 134 mm |

## 5. İstasyon şarjı: alt kızak

**Durum: tasarım önerisi, CAD'i üretildi** (`cad/sarj.py`). Eski döner kollar (`sarj_kol`, `sarj_istasyon`) kullanılmaz. Temas direnci, yay ömrü ve ısınma denenmedi.

| | Değer |
|---|---|
| Kızak alt yüzü | ray üstünden 2,5 mm yukarıda, 116 × 32 mm |
| Şeritler | üç pirinç, 6 × 0,3 mm; eksenler -11 / 0 / +11 mm |
| Kutup | orta **+5 V**, iki yan **GND**; vagon ters dönse de aynı |
| Yaylar | fosfor bronz 5 × 0,3 mm, serbest tepe zeminden 16,2 mm; yaklaşık 1 mm ezilir |
| Anahtar | A3144, kızaktaki mıknatısı görünce P-MOSFET ile 5 V'u açar |
| Durma payı | mıknatısın sensörü gördüğü yaklaşık birkaç mm; ölçülecek |

- **Neden kızak:** Servo, dönen kablo ve hassas yanaşma yok. Tek oynayan parça istasyondaki yaydır.
- **Güvenlik:** Vagon yokken yaylar enerjisizdir. Yalnız 5 V taşınır, girişte 3 A sigorta vardır. Vagondaki SS54, USB-C takılıyken kızağa gerilim çıkmasını önler.
- **Boşluk:** CAD'de lokomotifin en alçak parçası (`lok_on_boji`) zeminden 17,0 mm, yay tepesi 16,2 mm. Pay 0,8 mm'dir; ilk baskıda ölç.
- **Yazılım:** Tren istasyonda kendiliğinden durmaz; vagonu telefondan mıknatısın üstüne getir.

## 6. Görsel dil

Site ve Anatomy figürleri aynı sıcak, sarıya çalan paleti kullanır: kum sarısı zemin, krem çizim kâğıdı, sıcak koyu mürekkep, kırmızı tekerlek, işaret sarısı vurgu. Logo: [Lucide `train-track`](https://lucide.dev/icons/train-track).

| Token | Renk |
|---|---|
| ground | `#efe6c8` |
| plate (kâğıt) | `#faf5e4` |
| ink | `#2b2616` |
| mid | `#6e6448` |
| hair | `#d6caa3` |
| signal (vurgu sarısı) | `#e9b824` |
| red (tekerlek) | `#b3262a` |
