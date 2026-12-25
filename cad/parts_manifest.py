#!/usr/bin/env python3
"""parts.json üreteci: build.py'nin ürettiği tüm basılabilir parçaları ve satın alınacak
malzemeleri listeler. Ölçü ve hacimler out/<parça>.measure.json dosyalarından okunur
(baskı yönündeki değil, tasarım yönündeki kutu ölçüsü).

Kullanım:  python3 cad/parts_manifest.py      (önce build.py ile parçaları derleyin)
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PETG_DENSITY = 1.27   # g/cm3

# id: (Türkçe ad, faz, loko, tender, vagon, düz ray, not)
PRINTED = {
    "ray_duz_200": ("Düz ray modülü 200 mm", 1, 0, 0, 0, 1, "Kırlangıç bağlantılı, 2× M3 bahçe montaj deliği"),
    "ray_viraj_r750_15": ("Viraj ray modülü R750 15°", 1, 0, 0, 0, 0, "24 adet tam daire"),
    "tekerlek_test_d42": ("Tekerlek Ø42 (flanş Ø47)", 1, 0, 4, 8, 0, "Arka yüz yatakta basılır; aksa sıkı geçme"),
    "tekerlek_lok_d42": ("Lokomotif tekerleği Ø42 (krank göbekli)", 3, 4, 0, 0, 0,
                         "Ön ve arka aks. Arka yüz yatakta basılır; dış yüzde krank_r = 9 mm'de krank göbeği ve M2 kılavuzu. Aksa takarken iki taraf 90° kaydırılır"),
    "tekerlek_on_d28": ("Ön araba tekerleği Ø28 (flanş Ø33)", 4, 2, 0, 0, 0,
                        "Tek akslı dönen ön arabada; standart Ø4 aks, arka yüz yatakta. Tahrik tekerleğinden 7 mm küçük yarıçap"),
    "pul_aks_4mm": ("Aks pulu 4 mm", 1, 6, 4, 8, 0, "Tekerlek-rulman arası; hazır M4 pul da olur"),
    "sasi_test_040": ("Test şasisi 0-4-0 (motorsuz)", 1, 0, 0, 0, 0, "Yalnız test; lokomotifte sasi_motorlu_040 kullanılır"),
    "tolerans_kuponu": ("Tolerans kuponu", 1, 0, 0, 0, 0, "Bir kez basılır (aks/rulman toleransı)"),
    "sasi_motorlu_040": ("2-4-0 arka motor bojisi", 4, 0, 0, 0, 0,
                         "RS-370 seçeneği. N20 motor için bunun yerine klasik serideki lok_boji_n20 basılır. Eski dosya adı korunur; iki aks arası 52 mm, 4× 684ZZ, Z pimi ve salınım sınırlayıcı, ayrı silindir taşıyıcısı dört M3 ile"),
    "lok_on_boji": ("Tek akslı ön döner araba", 4, 1, 0, 0, 0,
                    "2× 684ZZ; Ø28 tekerlekler, gövdeye ayrı M3 dönme pimi. Üstte 0.5 mm pul boşluğu; vida sıkılmaz, kontra somunla tutulur"),
    "lok_silindir_tasiyici": ("Boji silindir ve kızak taşıyıcısı", 4, 1, 0, 0, 0,
                             "İki Ø16 silindir ve kızaklar motor bojisine bağlıdır; gövdeye bağlanmaz. Dört M3×10 ile boji pedlerine; ters basılır, deliklerde yerel destek gerekebilir"),
    "sonsuz_vida_m1": ("Sonsuz vida m1", 2, 0, 0, 0, 0, "Yalnız RS-370 seçeneği. İki gövde (göbek+helis), dilimleyicide birleşir"),
    "karsi_disli_m1_z30": ("Karşı dişli m1 z30", 2, 0, 0, 0, 0, "Yalnız RS-370 seçeneği. Ön aksa sıkı geçme + M3 set vidası"),
    "lok_platform_on": ("Lokomotif ön platform (iki boji yuvası)", 4, 1, 0, 0, 0,
                        "Motor bojisi ve ön araba için iki bağımsız Z pim deliği ve kavisli sınırlayıcı yuvaları; silindir hizasında etek açıklıkları. Silindirler bu parçada değil"),
    "lok_yan_kol": ("Motor bojisi yan kolu", 4, 2, 0, 0, 0, "Düz basılır; iki göz, 52 mm pim aralığı. Ön tahrik aksından arka aksa kuvvet aktarır; fiziksel dayanım testi yapılmadı"),
    "lok_biyel": ("Biyel (ön krank → kroshed)", 4, 2, 0, 0, 0, "Düz basılır; 44 mm. Motor, silindir ve bu kol aynı bojiyle döner. Taraf başına 1"),
    "lok_kroshed": ("Kroshed + piston kolu", 3, 2, 0, 0, 0, "Yan yatırılıp basılır; Ø2 pim biyeli tutar, piston kolu silindirdeki yuvada kayar. Taraf başına 1"),
    "lok_platform_arka": ("Lokomotif arka platform (kabin tabanı, çeki çatalı)", 3, 1, 0, 0, 0, "Ters basılır; ön platforma 2× M3 cıvata+somun"),
    "lok_kazan": ("Kazan + duman kutusu + fener", 3, 0, 0, 0, 0, "Alt yüzü yatakta, içi boş (2.4 mm et)"),
    "lok_kabin": ("Kabin", 3, 1, 0, 0, 0, "Alt yüzü yatakta, çatısız"),
    "lok_kabin_cati": ("Kabin çatısı", 3, 1, 0, 0, 0, "Ön/arka ucu yatakta (yay kesit dik)"),
    "lok_baca": ("Baca", 3, 0, 0, 0, 0, "Tepesi yatakta"),
    "lok_yan_depo_sol": ("Sol dekoratif su deposu", 4, 1, 0, 0, 0,
                         "Tank lokomotifi görünümü; alttan açık 2.4 mm kabuk, dolum kapağı ve iki M3 yuvası. Gerçek sıvı deposu değil; üstü yatakta"),
    "lok_yan_depo_sag": ("Sağ dekoratif su deposu", 4, 1, 0, 0, 0,
                         "Solun ayna eşi; iki M3×8 ile sabit platforma, motor bojisine değil. Tanklar kazan ve kabinden ayrı sökülür"),
    "lok_buhar_domu": ("Buhar domu", 3, 1, 0, 0, 0, "Tepesi yatakta; pirinç renk"),
    "lok_kum_domu": ("Kum domu", 3, 0, 0, 0, 0, "Tepesi yatakta; ön şasi vidasının üstünde"),
    "lok_emniyet_ventili": ("Emniyet ventili", 3, 1, 0, 0, 0, "Tepesi yatakta; pirinç renk"),
    "ceki_kolu": ("Çeki kolu 44 mm (lokomotif–tender)", 3, 1, 0, 0, 0, "Lokomotif arka çatalından tender ön çatalına; trende 1. Tender arkasında 250 vagon kancasına düşen halka_250 var"),
    "tender_sasi": ("Tender şasisi (motorsuz 0-4-0)", 3, 0, 1, 0, 0, "Yan levha yatakta, 4× 684ZZ"),
    "tender_platform": ("Tender platformu", 3, 0, 1, 0, 0, "Ters basılır; önde çeki çatalı (lokomotife), arkada halka kulakları (ilk 250 vagonun kancasına)"),
    "tender_depo": ("Tender su deposu (pil bölmesi)", 3, 0, 1, 0, 0, "Ters (üstü yatakta) basılır; ön/arka 4 pinli TrenBus yuvası (250 vagonlarla aynı, VARSAYIM), 3 iç kablo kelepçesi, Ø8 ana güç deliği"),
    "tender_kapak": ("Tender kömür kapağı", 3, 0, 1, 0, 0, "Alt yüzü yatakta; pil erişimi"),
    "vagon_boji": ("Vagon bojisi", 3, 0, 0, 2, 0, "Yan levha yatakta, 4× 684ZZ"),
    "vagon_tek_aks_boji": ("Vagon tek akslı döner taşıyıcı", 4, 0, 0, 0, 0,
                          "250 vagonun her ucunda 1; vagon başına toplam 4 tekerlek, 2 aks ve 4×684ZZ. Kavisli durdurucu yuva yaklaşık ±10° izin verir. Eski iki akslı bojiyle karıştırma"),
    "vagon_platform": ("Yolcu 220 platformu (Faz 3 prototipi)", 3, 0, 0, 1, 0, "Ters basılır; iki uçta çeki çatalı. 250 vagon ailesinden önceki prototip"),
    "vagon_govde": ("Yolcu 220 kasası (Faz 3 prototipi)", 3, 0, 0, 1, 0, "Alt yüzü yatakta, çatısız; ön/arka 2-pin aksesuar konnektörü yuvası (VARSAYIM), 3 iç kablo kelepçesi, alın kapısı 68'e alçaltıldı"),
    "vagon_cati": ("Yolcu 220 çatısı (Faz 3 prototipi)", 3, 0, 0, 1, 0, "Ucu yatakta (200 mm yükseklik < 260); iç tepede 12 mm düz LED şerit yüzeyi, +y dilinde kablo çentiği"),
}

# Faz 4: 250 vagon ailesi ve Şarj 250. Adetler site catalog.ts model id'lerine göre (qty_by_model).
# Bütün 250 vagonlar ortak 250 şasiyi kullanır; gövdesi henüz modellenmemiş vagonlar yalnız şasi
# parçalarını alır. Faz 3'ün 220 mm yolcu vagonu (vagon_platform/govde/cati, çeki kolu) hiçbir
# katalog modeline sayılmaz: eski prototip olarak listede kalır.
PLAY_250 = ("bos-250", "sise-250", "damper-250", "ikram-250", "telefon-250")
CARS_250 = ("yolcu-250", "enerji-250", "radar-250", "sarj-250", "ses-250", "gozlem-250") + PLAY_250
LEGACY_220 = {m: 0 for m in CARS_250}
PLAIN_250 = tuple(m for m in CARS_250 if m != "sarj-250")
BY_MODEL = {
    "tekerlek_test_d42": {m: 4 for m in CARS_250},
    "pul_aks_4mm": {m: 4 for m in CARS_250},
    "vagon_boji": {m: 0 for m in CARS_250},
    "vagon_tek_aks_boji": {m: 2 for m in CARS_250},
    "vagon_platform_250": {m: 1 for m in PLAIN_250},
    "tampon_250": {m: 4 for m in CARS_250},
    # Her 250 vagon önünde bir kanca, arkasında bir düşen halka taşır. Tenderin arka halkası
    # tender_platform'un parçası değildir: tender başına 1 halka_250 (qty_by_model).
    "kanca_250": {m: 1 for m in CARS_250},
    "halka_250": {**{m: 1 for m in CARS_250}, "tender-160": 1},
    "sarj_platform": {"sarj-250": 0},
    "sarj_govde": {"sarj-250": 0},
    "sarj_cati": {"sarj-250": 1},
    "sarj_kol": {"sarj-250": 0},
    "yolcu_govde": {"yolcu-250": 1}, "yolcu_cati": {"yolcu-250": 1},
    "enerji_govde": {"enerji-250": 1}, "enerji_cati": {"enerji-250": 1},
    "ses_govde": {"ses-250": 1}, "ses_cati": {"ses-250": 1},
    "gozlem_govde": {"gozlem-250": 1}, "gozlem_cati": {"gozlem-250": 1}, "gozlem_kubbe": {"gozlem-250": 1},
    "radar_kabin": {"radar-250": 1}, "radar_cati": {"radar-250": 1}, "radar_kaide": {"radar-250": 0},
    "radar_tabla": {"radar-250": 0}, "radar_direk": {"radar-250": 1}, "radar_anten": {"radar-250": 0},
    "vagon_platform": LEGACY_220,
    "vagon_govde": LEGACY_220,
    "vagon_cati": LEGACY_220,
    "ceki_kolu": {m: 0 for m in CARS_250},
}
PRINTED.update({
    "vagon_platform_250": ("250 vagon platformu (ortak şasi)", 4, 0, 0, 0, 0,
                           "Ters basılır; boji pivotları ±75, önde kanca vida göbeği (M3), arkada halka kulakları ve kiriş çentiği, TrenBus kablo geçişleri"),
    "tampon_250": ("250 vagon tamponu", 4, 0, 0, 0, 0, "Ucu yatakta; pimi kirişteki Ø5.3 deliğe yapıştırılır"),
    "kanca_250": ("Kanca (250 vagon önü)", 4, 0, 0, 0, 0,
                  "Yan yatırılıp basılır; kirişi önden yaka, arkadan dudakla kavrar, alttan M3×12 ile platform göbeğine. Diş rampası gelen halkayı kaldırır"),
    "halka_250": ("Düşen halka (250 vagon ve tender arkası)", 4, 0, 0, 0, 0,
                   "Düz basılır; kiriş altındaki iki kulak arasına Ø2 pimle (M2×16 vida da olur). Kendi ağırlığıyla kancanın dişine düşer, ayırmak için elle kaldırılır"),
    "kuplor_ayar_ayagi": ("Opsiyonel kuplör ayar ayağı", 4, 0, 0, 0, 0,
                         "250 vagonun ÖN kancası yerine mevcut M3 yuvaya. Ray üstünden 26–38 mm ayar; OEM/LGB yuvası değildir. Varsayılan trende gerekmez. Yan yatırıp bas, delik/dudakta yerel destek gerekebilir"),
    "kuplor_referans_kartus": ("Opsiyonel sökülebilir kuplör kartuşu", 4, 0, 0, 0, 0,
                              "Ayar ayağına iki M3×12 + dört pul + iki somunla. Mevcut kafa proje kancasıdır, hazır kuplör uyumu doğrulanmadı. Üreticiye özel kafa ölçülünce bu parça değişir; arka plaka dış yüzü yatakta"),
    "kuplor_yukseklik_mastari": ("Kuplör yükseklik mastarı (ray üstü referansı)", 4, 0, 0, 0, 0,
                               "Taban altı iki rayın ÜSTÜNE oturur, zemin/travers üzerine değil. Raf üstü varsayılan 32 mm (kg_reading); 24–42 mm çizgiler 1 mm aralıkla. Araçla gelmez; atölye aracı. Üstüne yük bindirme; raf altında yerel destek gerekebilir"),
    "sarj_platform": ("Şarj 250 platformu", 4, 0, 0, 0, 0,
                      "ESKİ kollu tasarım; yerine sarj_platform_kizak. Ters basılır; ortak 250 platformu + platform altında servo pedleri (2× M2) ve servo açıklığı"),
    "sarj_govde": ("Şarj 250 kasası", 4, 0, 0, 0, 0,
                   "ESKİ kollu tasarım; yerine sarj_govde_duz. Alt yüzü yatakta; +y yanında kol cebi (kol göbeği tavandaki yuvaya yandan girer), ışık çubuğu yarığı, iki alın duvarında 4 pinli TrenBus yuvası"),
    "sarj_cati": ("Şarj 250 çatısı", 4, 0, 0, 0, 0, "Ucu yatakta"),
    "sarj_kol": ("Şarj 250 döner kolu (üst + / alt −)", 4, 0, 0, 0, 0,
                 "ESKİ kollu tasarım, artık kullanılmaz. Yan yatırılır; göbek içinden iki tel iner, uçlarda yaprak yay şerit yuvası, altta servo kolu yuvası"),
    "yolcu_govde": ("Yolcu 250 kasası", 4, 0, 0, 0, 0,
                    "Alt yüzü yatakta; 8 pencere, iki yan kapı, şeffaf pencere bandı oluğu, iki alın kapısı ve TrenBus yuvası, 3 iç kelepçe"),
    "yolcu_cati": ("Yolcu 250 çatısı", 4, 0, 0, 0, 0, "Ucu yatakta; iç tepede 12 mm LED şerit yüzeyi"),
    "enerji_govde": ("Enerji 250 kasası", 4, 0, 0, 0, 0,
                     "Alt yüzü yatakta; iki yanda panjur yarıkları, gösterge yarığı, iç pil rafı (köprü: köşebentle veya köprüleme ayarıyla), TrenBus yuvaları"),
    "enerji_cati": ("Enerji 250 çatısı", 4, 0, 0, 0, 0, "Ucu yatakta"),
    "ses_govde": ("Ses 250 kasası", 4, 0, 0, 0, 0,
                  "Alt yüzü yatakta; iki yanda Ø40 hoparlör ızgarası ve iç halkası, kayar kapı izleri, amfi kartı kızağı, TrenBus yuvaları"),
    "ses_cati": ("Ses 250 çatısı", 4, 0, 0, 0, 0, "Ucu yatakta; LED yüzeyi"),
    "gozlem_govde": ("Gözlem 250 kasası + balkon", 4, 0, 0, 0, 0,
                     "Alt yüzü yatakta; 5 geniş pencere ve band oluğu, kubbe açıklığı, balkon tabanı ve korkuluk, TrenBus yuvaları"),
    "gozlem_cati": ("Gözlem 250 çatısı", 4, 0, 0, 0, 0, "Ucu yatakta; kubbe açıklığı, LED yüzeyi"),
    "gozlem_kubbe": ("Gözlem kubbesi", 4, 0, 0, 0, 0, "Tepesi yatakta; şeffaf PETG önerilir, tepede Ø10 kamera yuvası"),
    "radar_kabin": ("Radar 250 kabini", 4, 0, 0, 0, 0, "Alt yüzü yatakta; 3 pencere, ön kapı, arka TrenBus yuvası"),
    "radar_cati": ("Radar 250 kabin çatısı", 4, 0, 0, 0, 0, "Ucu yatakta"),
    "radar_kaide": ("Radar tabla kaidesi", 4, 0, 0, 0, 0, "Ters basılır; sabit göbek, N20 mil ve vida delikleri, 2 vida tırnağı (platformda delik montajda delinir)"),
    "radar_tabla": ("Radar tablası (m1 z56 dişli + Ø60 disk)", 4, 0, 0, 0, 0, "Dişli yüzü yatakta; N20 pinyonu (m1 z10) ile"),
    "radar_direk": ("Radar anten direği", 4, 0, 0, 0, 0, "Ayağı yatakta; tabla diskine yapıştırılır, içinden kablo geçer"),
    "radar_anten": ("Radar çanak anteni", 4, 0, 0, 0, 0, "Ağzı yatakta; Ø2 pimle direk çatalına"),
    "sarj_istasyon": ("Şarj istasyonu kontak tutucusu", 4, 0, 0, 0, 0,
                      "ESKİ kollu tasarım; yerine sarj_yay_yatagi. Arka yüzü yatakta; iki pirinç lama ön yüzdeki ceplere, uçları direk yarığına bükülür. İstasyon rayı başına 1"),
})

# id, ad, loko, tender, vagon, ray parçası, özellik
HARDWARE = [
    ("bearing_684zz", "684ZZ rulman", 6, 4, 8, 0, "4×9×4 mm"),
    ("axle_4mm", "Çelik aks Ø4 × 55 mm", 3, 2, 4, 0, "Gümüş çelik/paslanmaz, h6"),
    ("motor_n20_drive", "N20 redüktörlü motor, 6 V, 100:1 sınıfı", 1, 0, 0, 0, "Çıkışta yaklaşık 150–330 dev/dk. 10 × 12 mm gövde, Ø3 D mil. Hız, boy ve sıkışma akımını kendi motorunda ölç"),
    ("screw_m25x8", "M2.5×8 vida (plastiğe)", 2, 0, 0, 0, "N20 motor kapağı"),
    ("screw_m2_crank", "M2×10 vida + 1 pul (krank pimi)", 4, 0, 0, 0, "Yan kol ve biyel bunun üstünde döner; sıkılmaz, vida dişli kısmı tekerlekteki kılavuza girer"),
    ("loco_bogie_pivot", "M3×30 cıvata + 2 pul + kontra somun (boji pimi)", 2, 0, 0, 0,
     "Motor bojisi ve ön araba ayrı ayrı; üstteki 0.5 mm açıklığı pul doldurur, somun dönmeyi kilitlemeyecek ayarda tutulur"),
    ("loco_carrier_screw", "M3×10 vida (silindir taşıyıcısı)", 4, 0, 0, 0, "Taşıyıcı → motor bojisi pedleri, üstten"),
    ("pin_2mm_xh", "Ø2 × 8 mm çelik pim (kroshed)", 2, 0, 0, 0, "Kroshedde sıkı, biyelde serbest"),
    ("grub_m3x4", "M3×4 set vidası", 1, 0, 0, 0, "Karşı dişli göbeği"),
    ("screw_m3x25_body", "M3×25 vida (eski sabit şasi)", 0, 0, 0, 0, "2-4-0'da kullanılmaz; iki ayrı boji pimi kullanılır"),
    ("screw_m3x20", "M3×20 vida (plastiğe)", 0, 2, 2, 0, "Tender platform → şasi (alttan), vagon boji pivotu (alttan, gevşek)"),
    ("screw_m3x8", "M3×8 vida (plastiğe)", 12, 4, 4, 0, "Kazan 4, kabin 4, yan depolar 4 / tender depo 4 / kasa 4 (platform altından)"),
    ("screw_m3x10_nut", "M3×10 cıvata + M3 somun", 2, 0, 0, 0, "Ön-arka platform flanşı"),
    ("screw_m3x25", "M3×25 vida (çeki pimi)", 1, 1, 2, 0, "Çatal başına 1; çeki kolu bunun üstünde döner"),
    ("nut_m3_lock", "M3 kontra (nylon) somun", 0, 0, 2, 0, "Boji pivotu kilidi (isteğe bağlı; boji serbest dönmeli)"),
    ("screw_m3_track", "M3×16 vida + dübel", 0, 0, 0, 2, "Rayı bahçeye sabitleme (isteğe bağlı)"),
    ("led_5mm", "5 mm sıcak beyaz LED + 100 Ω direnç", 1, 0, 0, 0, "Ön fener; lokomotif GPIO10"),
    ("lens_10mm", "Ø10 × 2 mm şeffaf lens/disk", 1, 0, 0, 0, "Fener camı (isteğe bağlı, şeffaf PETG baskı da olur)"),
    ("battery_2s", "2S Li-ion paket (2× 18650) VARSAYIM", 0, 1, 0, 0, "~70×37×20 mm, 7.4 V nominal / 8.4 V tam dolu, 2500-3500 mAh; tender deposuna"),
    ("bms_2s", "2S BMS kartı", 0, 1, 0, 0, "Koruma; ~40×7 mm"),
    ("charger_2s", "Yedek: 2S dengeli masa şarj cihazı", 0, 0, 0, 0, "USB-C modül kullanılmayacaksa paketle uyumlu hazır cihaz"),
    ("esp32", "ESP32-C3-DevKitM-1 ana kart + SN65HVD230", 1, 0, 0, 0, "Kabinde; Wi-Fi erişim noktası, telefon paneli ve CAN yöneticisi"),
    ("motor_driver", "İki girişli motor sürücüsü (DRV8833 modülü)", 1, 0, 0, 0, "Tek kanal kullanılır. nSLEEP etkin olmalı; sıkışma akımı 1,5 A üstündeyse kullanma"),
    ("buck_logic", "DC-DC buck (lojik beslemesi)", 1, 0, 0, 0, "ESP32 için; çıkış gerilimi kartın girişine göre seçilecek (AÇIK KARAR). Giriş 8.4 V'a dayanmalı"),
    ("hall_a3144", "A3144 hall sensörü", 1, 0, 0, 0, "Konum/istasyon algılama"),
    ("magnet_6x3", "Neodim mıknatıs 6×3 mm", 0, 0, 0, 1, "Ray üstü işaret (istasyon/sayaç başına, varsayım)"),
    ("switch", "Mini anahtar (açma/kapama)", 0, 1, 0, 0, "Tender"),
    ("wire_main", "Ana güç kablosu + konnektörü (pil → lokomotif)", 1, 1, 0, 0, "Tender Ø8 deliğinden; 0,5 mm² silikon çift, kutuplu 2 pin fiş. Kol sigortası 2 A (N20 için başlangıç değeri)"),
    ("acc_conn", "Aksesuar hattı 2-pin kutuplu konnektör çifti (VARSAYIM: JST-XH 2P sınıfı)", 0, 0, 2, 0, "Yalnız Faz 3 220 mm vagon prototipi; yuva 10.4×6.2×8 mm VARSAYIM"),
    ("acc_jumper", "Aksesuar ara kablosu 70 mm (2×0.35 mm² silikon, VARSAYIM)", 0, 0, 1, 0, "Yalnız Faz 3 220 mm vagon prototipi"),
    ("acc_fuse", "Aksesuar hattı sigortası / akım sınırlayıcı", 0, 1, 0, 0, "2 A gecikmeli; tender dağıtımından ortak kart J6 girişine"),
    ("cable_tie_25", "Kablo bağı 2.5 mm", 0, 3, 3, 0, "İç kelepçe tünellerinden; çekme yükünü konnektörden alır"),
    ("led_strip", "LED şerit (vagon iç aydınlatması)", 0, 0, 1, 0, "Genişlik ≤ 12 mm VARSAYIM; gerilimi aksesuar hattı kararına bağlı (AÇIK KARAR)"),
]

# Faz 4 donanımı: model id'sine göre adet (qty_by_model) ve istasyon rayı başına adet.
# id, ad, {model: adet}, istasyon rayı başına, özellik
HARDWARE_BY_MODEL = [
    ("bearing_684zz", "684ZZ rulman", {m: 4 for m in CARS_250}, 0, "4×9×4 mm; tek akslı uç taşıyıcı başına 2"),
    ("axle_4mm", "Çelik aks Ø4 × 55 mm", {m: 2 for m in CARS_250}, 0, "Her uçta bir aks; toplam 4 tekerlek"),
    ("screw_m3x20", "M3×20 vida (plastiğe)", {m: 0 for m in CARS_250}, 0, "250 tek akslı taşıyıcıda kullanılmaz"),
    ("car_axle_pivot", "M3×25 vida + 0.5 mm pul (üstten aks taşıyıcı pimi)", {m: 2 for m in CARS_250}, 0,
     "ÜSTTEN, platformdaki Ø3.4 geçişten taşıyıcıdaki M3 kılavuza. Ucu z≈4.5'te biter, Ø4 aksa girmez. Serbest dönmeye izin verecek şekilde ayarla; alttan vida takma"),
    ("screw_m3x8", "M3×8 vida (plastiğe)", {m: 4 for m in CARS_250}, 0, "Kasa → platform (platform altından)"),
    ("nut_m3_lock", "M3 kontra (nylon) somun", {m: 0 for m in CARS_250}, 0, "Eski iki akslı boji içindi; yeni pivot taşıyıcıdaki kılavuza vidalanır"),
    ("screw_m3x12", "M3×12 vida (plastiğe)", {m: 1 for m in CARS_250}, 0, "Kanca → platform göbeği (alttan)"),
    ("ring_pin_2mm", "Ø2 × 16 mm çelik pim (veya M2×16 vida + somun)", {**{m: 1 for m in CARS_250}, "tender-160": 1}, 0,
     "Halka mafsalı; halka pimde serbest dönmeli"),
    ("bus_conn", "TrenBus 4 pinli kutuplu konnektör (JST-XH 4P sınıfı, VARSAYIM)", {**{m: 2 for m in CARS_250}, "tender-160": 2, "bos-250": 3}, 0,
     "Boş 250'de üçüncüsü aksesuar prizi. Gövde/depo alın duvarlarındaki yuvalara (her uçta 1); pin sırası BAT+, CAN-H, CAN-L, GND"),
    ("bus_jumper", "TrenBus ara kablosu, 4 damar, iki ucu fişli", {m: 1 for m in CARS_250}, 0,
     "80 mm başlangıç ölçüsü; CAN çifti bükümlü. Kesiti toplam yük ve gerilim düşümüne göre doğrula."),
    ("bus_cab", "Tender ön yuvasından kabine TrenBus kablosu", {"tender-160": 1}, 0,
     "Kabin arka açıklığından kontrol kartına. Boyu virajda ölç; lokomotifte yalnız CAN-H ve CAN-L bağlanır, 1 ve 4 yalıtılır. Güç ayrı çiftte."),
    ("trenbus_cable", "TrenBus iç kablosu, 4 damar", {**{m: 1 for m in CARS_250}, "tender-160": 1}, 0,
     "İki yuva arasındaki gerçek güzergâhta ölç. Radar ön yuvası için ayrı platform tutucusu gerekir."),
    ("outlet_fuse", "0,5 A kendini sıfırlayan sigorta (PTC, en az 16 V)", {"bos-250": 1}, 0, "Priz kolunun BAT+ damarına, tabandaki cebe. Isıyla daralan makaronla yalıt"),
    ("node_esp32c3", "Araç düğümü: ESP32-C3-DevKitM-1 + SN65HVD230", {m: 1 for m in ('tender-160','enerji-250','ses-250','sarj-250','yolcu-250','radar-250','damper-250')}, 0,
     "Her düğüme farklı numara ver. Ortak kart kullanılırsa ayrı CAN modülü gerekmez."),
    ("bus_board", "TrenBus ortak vagon kartı R3 (isteğe bağlı)", {m: 1 for m in ('tender-160','enerji-250','ses-250','sarj-250','yolcu-250','gozlem-250','radar-250','damper-250')}, 0,
     "64 × 42 mm, vagon başına 1,1 A; cad/designs/trenbus_kart.ket. Üretilmedi, denenmedi."),
    ("pack_sense", "Gerilim bölücü: 33 kΩ, 10 kΩ, 100 nF", {'tender-160':1,'enerji-250':1}, 0,"Korumalı paket çıkışı; ölçümü multimetreyle kalibre et"),
    ("sj_strip", "Pirinç şerit 6 × 0,3 mm, 100 mm", {"sarj-250": 3}, 0, "Kızağın altına; uçları yarıklara bükülür. Orta +, yanlar −"),
    ("sj_magnet", "Neodim mıknatıs 6 × 3 mm", {"sarj-250": 2}, 0, "Kızakta, ikisi de aynı kutup aşağı"),
    ("sj_screw", "M3 × 10 vida (plastiğe)", {"sarj-250": 4}, 0, "Kızak, platformun üstünden"),
    ("sj_diode", "SS54 Schottky diyot", {"sarj-250": 1}, 0, "Orta şerit ile modülün VIN ucu arasına"),
    ("sj_status", "2 × PC817 optokuplör + 2 × 1 kΩ", {"sarj-250": 1}, 0, "Şarj LED çıkışı GPIO0, USB 5 V GPIO1"),
    ("sj_charger", "IP2326 USB-C 2S şarj modülü, denge uçlu (B+, BM, B−)", {"sarj-250": 1}, 0, "5 V giriş, en çok 1 A. 2S sürümünü al; 3S ayarlı kart 2S pile takılmaz"),
    ("sj_lightpipe", "Işık borusu Ø4 / LED çubuğu (10 kademe)", {"sarj-250": 1}, 0, "Kasa yanındaki yarığa"),
    ("radar_servo", "9 g mikro servo (SG90 ölçüsü)", {"radar-250": 1}, 0,
     "Kaide altından girer, 2× M2 × 8; düz çift kol tabladaki yuvaya oturur"),
    ("radar_tof", "VL53L1X mesafe sensörü kartı (13 × 18 mm)", {"radar-250": 1}, 0, "I2C 0x29, 3,3 V. Çanağın ortasına iki M2 ile. Kart boyunu ölç"),
    ("mist_disc", "5 V ultrasonik buhar kiti, 20 mm disk + sürücü kartı", {"bd-040": 1}, 0, "Yaklaşık 108 kHz, 300 mA, 2 W. Diskin halkalı contası dahil Ø20 mm"),
    ("mist_wick", "Nemlendirici fitili Ø8 mm, 50 mm", {"bd-040": 1}, 0, "Depodan diske su taşır; ayda bir değiştir"),
    ("mist_switch", "3,3 V ile açılan MOSFET modülü", {"bd-040": 1}, 0, "Buhar sürücüsünün 5 V beslemesini keser; GPIO1"),
    ("mist_ring", "O-ring 8 × 1,5 mm + 4 × M2 × 8 vida", {"bd-040": 1}, 0, "Su kapağı contası"),
    ("damper_axle", "M4 × 16 vida", {"damper-250": 1}, 0, "Kasanın arka mili; ayakta serbest döner, kasaya vidalanır"),
    ("damper_pull", "M3 × 25 vida + pul", {"damper-250": 1}, 0, "Kasa dişlisini kasadaki kare yuvaya çeker"),
    ("damper_servo", "MG90S metal dişli 9 g servo + çift kol", {"damper-250": 1}, 0, "Sehpaya 2 × M2 × 8 ile. Kablosu yaklaşık 10 cm uzatılır"),
    ("damper_cap", "470 µF 10 V kondansatör", {"damper-250": 1}, 0, "Servo 5 V ve GND arasına, servoya yakın"),
    ("idler_screw", "M3 × 10 vida", {"bd-040": 2}, 0, "Ara dişli milleri; dişliyi sıkma"),
    ("rear_grub", "M3 × 4 set vidası", {"bd-040": 1}, 0, "Arka aks dişlisi"),
    ("tyre", "O-ring 38 × 2 mm (iç çap × kalınlık)", {"bd-040": 4}, 0, "Tahrik tekerleklerindeki kanala; tutuşu artırır"),
    ("radar_pin", "Ø2 × 12 mm çelik pim", {"radar-250": 1}, 0, "Çanak eğim pimi"),
    ("speaker_40", "40 mm hoparlör (4–8 Ω)", {"ses-250": 1}, 0, "DFPlayer SPK1–SPK2 arasına; iki ızgaradan birini kullan"),
    ("amp_card", "DFPlayer Mini + microSD", {"ses-250": 1}, 0, "UART 9600; tek hoparlör, kendi /mp3/0001.mp3 dosyan"),
    ("band_clear", "Şeffaf PETG pencere bandı (baskı) veya 1 mm şeffaf PET levha", {"yolcu-250": 2, "gozlem-250": 2}, 0,
     "Yan duvar oluğuna üstten indirilir; çatı tutar"),
    ("camera_esp32", "XIAO ESP32S3 Sense + SN65HVD230", {"gozlem-250": 1}, 0, "Kamera görüşünü kubbe açıklığında kontrol et. JPEG Wi-Fi, komut CAN."),
    ("battery_2s_en", "2S Li-ion paket + BMS + ideal diyot (enerji vagonu)", {"enerji-250": 1}, 0, "Pil rafına; kendi anahtarı ve 2 A sigortasıyla ortak kart R3 J6 girişine"),
    ("st_strip", "Fosfor bronz şerit 5 × 0,3 mm, 125 mm", {}, 3, "İstasyon yayları; ortası 16 mm yüksekliğe bükülür"),
    ("st_screw", "M2 × 6 vida + M3 × 12 vida", {}, 6, "Yay başına iki M2; yatak başına dört M3"),
    ("st_hall", "A3144 hall sensörü + 10 kΩ", {}, 1, "Yay yatağının ortasında; kızaktaki mıknatısı görür"),
    ("st_switch", "Lojik seviyeli P-MOSFET, en az 5 A + 3 A sigorta", {}, 1, "Vagon yokken yayları enerjisiz tutar"),
    ("screw_m3x25", "M3×25 vida (çeki pimi)", LEGACY_220, 0, "Faz 3 vagon çatalı başına 1; 250 vagonlar kanca + halka kullanır"),
    ("acc_conn", "Aksesuar hattı 2-pin kutuplu konnektör çifti (VARSAYIM: JST-XH 2P sınıfı)", LEGACY_220, 0,
     "Faz 3 aksesuar hattı; 250 vagonlarda 4 pinli TrenBus yuvası"),
    ("acc_jumper", "Aksesuar ara kablosu 70 mm (2×0.35 mm² silikon, VARSAYIM)", LEGACY_220, 0, "Faz 3 aksesuar hattı"),
    ("cable_tie_25", "Kablo bağı 2.5 mm", {m: 2 for m in CARS_250}, 0, "Yuva arkasında TrenBus kablosu gerilim alıcısı"),
    ("led_strip", "LED şerit (vagon iç aydınlatması)", {"yolcu-250": 1, "gozlem-250": 1}, 0,
     "Genişlik ≤ 12 mm VARSAYIM; 5 V, araç düğümünden"),
    ("st_supply", "İstasyon beslemesi: 5 V 3 A USB adaptör", {}, 1, "Yaylara yalnız 5 V gider, pili vagondaki modül doldurur"),
]


def bbox(part):
    f = ROOT / "out" / f"{part}.measure.json"
    if not f.exists():
        return None, None, 0
    d = json.loads(f.read_text())
    lo = [min(b["bbox"]["min"][i] for b in d["bodies"]) for i in range(3)]
    hi = [max(b["bbox"]["max"][i] for b in d["bodies"]) for i in range(3)]
    vol = sum(b["volume_mm3"] for b in d["bodies"])
    return [round(hi[i] - lo[i], 1) for i in range(3)], round(vol, 1), len(d["bodies"])


def main():
    parts = []
    for pid, (name, phase, ql, qt, qc, qtr, note) in PRINTED.items():
        bb, vol, nb = bbox(pid)
        parts.append({
            "id": pid, "name_tr": name, "phase": phase,
            "file": {"stl": f"out/stl/{pid}.stl", "3mf": f"out/3mf/{pid}.3mf",
                     "step": f"out/step/{pid}.step", "design": f"designs/{pid}.sc"},
            "bbox_mm": bb, "volume_mm3": vol,
            "mass_g_petg": round(vol * PETG_DENSITY / 1000, 1) if vol else None,
            "bodies": nb,
            "fits_x2d": bool(bb and sorted(bb)[2] <= 260 and sorted(bb)[1] <= 256),
            "qty_per_loco": ql, "qty_per_tender": qt, "qty_per_coach": qc,
            "qty_per_straight_track": qtr, "notes_tr": note,
            **({"qty_by_model": BY_MODEL[pid]} if pid in BY_MODEL else {}),
        })
    hw = [{"id": i, "name_tr": n, "qty_per_loco": ql, "qty_per_tender": qt, "qty_per_coach": qc,
           "qty_per_track_piece": qtr, "spec": s} for i, n, ql, qt, qc, qtr, s in HARDWARE]
    by_id = {h["id"]: h for h in hw}
    for i, n, by_model, per_station, s in HARDWARE_BY_MODEL:
        h = by_id.get(i)
        if h is None:
            h = by_id[i] = {"id": i, "name_tr": n, "spec": s}
            hw.append(h)
        if by_model:
            h["qty_by_model"] = by_model
        if per_station:
            h["qty_per_station"] = per_station
    out = {
        "_note": "build.py + parts_manifest.py ile üretilir. bbox tasarım yönündedir (mm); "
                 "kütle PETG 1.27 g/cm3 ile %100 dolu hacimden hesaplanır (gerçek baskı daha hafif). "
                 "Montaj parçaları (montaj_*, *_montaj) yalnız kontrol amaçlıdır, listede yok; "
                 "lokomotif/tender/vagon_montaj için out/3mf'de inceleme amaçlı renkli 3MF vardır (review_assemblies).",
        "units": "mm",
        "printer": {"model": "Bambu Lab X2D", "build_volume_mm": [256, 256, 260]},
        "parts": parts,
        "review_assemblies": [
            {"id": a, "file_3mf": f"out/3mf/{a}.3mf", "print": False,
             "notes_tr": "İnceleme amaçlı (BASILMAZ): dünya koordinatında renkli montaj, ray hariç"}
            for a in ("lokomotif_montaj", "tender_montaj", "vagon_montaj", "sarj250_montaj", "sasi250_montaj", "yolcu250_montaj", "enerji250_montaj", "ses250_montaj", "gozlem250_montaj", "radar250_montaj", "kuplor_adapter_montaj")
            if (ROOT / "out" / "3mf" / f"{a}.3mf").exists()],
        "hardware": hw,
    }
    (ROOT / "parts.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    missing = [p["id"] for p in parts if p["bbox_mm"] is None]
    print(f"parts.json: {len(parts)} parça, {len(hw)} donanım kalemi; eksik ölçü: {missing or 'yok'}")


if __name__ == "__main__":
    main()
