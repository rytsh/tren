# Klasik seri · Bambu Lab X2D, 0,4 mm

![BD 2-4-0](renders/klasik_lokomotif.webp)

Önce [BD 240 plakasını](out/klasik/lok_plaka.stl) tek başına dene. 56 × 20 mm’lik bu parçayla hem harfleri hem de renk geçişini kontrol edebilirsin. Görseller CAD montajı üzerine yerleştirilen STL’lerin renk önerisidir. Henüz fiziksel baskı yapılmadı.

## Bambu Studio

1. X2D, ana nozul 0,4 mm ve kullandığın filamenti seç. STL’leri mm olarak %100 ölçekte aç. Aşağıdaki tablalar **yalnızca dekor parçalarını** içerir. Her dosyayı kendi tablasına, düz yüzü aşağıda, ortalanmış halde koy. Parçaları otomatik düzenleme.
2. Kaplamalar için başlangıç ayarı: aynı tür iki PLA, ilk katman dahil sabit 0,20 mm, 3 duvar, %100 dolgu, desteksiz. İlk katman taşmasını ve küçük perçinleri önizlemede kontrol et.
3. İki renkli süslerde altı katman boyunca tabanı bas. **7. katmanda** (Z=1,40 mm; taban 1,20 mm’de biter) renk değişimi veya duraklama ekle. Kalan üç katman kabartmadır. Tek renk de basılabilir. Borularda bu renk geçişini kullanma. Görseldeki siyah plaka ve kilit, kahverengi kapılar için bu parçaları aşağıdaki tekil dosyalardan ayrı bas. Diğer parçaları tekrar basmamak için toplu STL’yi nesnelere ayırıp ilgili kopyaları sil.
4. Soğuduktan sonra çıkar, yapıştırmadan önce konumunu dene. Uygun plastik yapıştırıcısını arka yüze az miktarda sür. Şeffaf şeridi ve LED’i sonradan yerleştir. Kabartmalar dekoratiftir; tutamak olarak kullanma.

| Toplu STL | İçerik | Tabla üzerindeki boyut |
|---|---|---|
| [Lokomotif + tender](out/klasik/tabla_lok_tender.stl) | 2 yan depo, 2 plaka, 1 kilit, 2 tender panosu | 143,2 × 220 mm |
| [Yolcu 250](out/klasik/tabla_yolcu.stl) | 2 pencere panosu, 4 kapı | 217,2 × 119 mm |
| [Kabin](out/klasik/tabla_lok_ek.stl) | 2 merdiven, 1 gösterge paneli | 72,4 × 39 mm |
| [Kazan boruları](out/klasik/tabla_boru.stl) | 3 çift, tek renk | 66 × 54,4 mm |
| [Gözlem + Enerji](out/klasik/tabla_gozlem_enerji.stl) | İkişer yan pano | 184 × 218 mm |
| [Ses + Şarj + Radar](out/klasik/tabla_ses_sarj_radar.stl) | 4 kapı, 4 çerçeve, 3 pano | 218 × 188 mm |

## Kollu tekerlekler

Standart tekerleklerin yerine basılır. Ø42 ve Ø28 yuvarlanma çapıdır; flanşlarla dış çaplar 47 ve 33 mm. Üçünde de aks deliği nominal 4 mm, kalınlık 7,5 mm. Flanşın düz yüzü tabla üzerinde olmalı. İlk denemede 0,16 mm katman, 4 duvar ve %100 dolgu kullan. Sürüşten önce aks geçmesini, yalpalamayı ve çatlakları kontrol et. Boşaltılmış gövdenin dayanımı ve çekişi fiziksel olarak doğrulanmadı.

- BD 2-4-0: 4 × [Ø42 kranklı](out/klasik/tekerlek_lok.stl), 2 × [Ø28 ön](out/klasik/tekerlek_on.stl). Krank deliği merkezden 9 mm uzakta, Ø1,6 × 6 mm pilot deliktir. Aynı yandaki iki krankı aynı açıya, sağ ve solu birbirinden 90° faz farkıyla tak. Güç vermeden önce kol takımını elle tam tur kontrol et.
- Tender ve her 250 vagon: araç başına 4 × [Ø42 kranksız](out/klasik/tekerlek_vagon.stl). İlk olarak bir aks üzerinde dene.

## N20 motor bojisi

RS-370 ve sonsuz vida yerine geçer. Motor iki tahrik aksının arasında enine durur, 1:1 düz dişliyle ön aksı, iki 12 dişli ara dişliyle arka aksı sürer. Yan kollar da iki aksı bağlar; dişliler yükü onlardan alır. `python cad/n20.py` üretir. Fiziksel olarak denenmedi.

- Bas: 1 × [boji](out/klasik/lok_boji_n20.stl), 1 × [motor kapağı](out/klasik/n20_kapak.stl), 1 × [motor dişlisi](out/klasik/n20_pinyon.stl), 2 × [aks dişlisi](out/klasik/n20_aks_disli.stl), 2 × [ara dişli](out/klasik/n20_ara_disli.stl). Boji yan yatar, iç traversler için destek önizlemesini kontrol et. Dişlileri 0,12 mm katman ve %100 dolguyla bas.
- Yuva 10 × 12 × 25,5 mm motor içindir. Motorunu kumpasla ölç; enkoderli veya uzun motor sığmaz.
- Lehim uçlarını yana yatır, kabloları yan levhadaki kanaldan yukarı çıkar. Tekerleğe değmemeli.
- Motoru üstten indir, kapağı iki M2,5 × 8 vidayla hafifçe sık. Motor dişlisini D mile, aks dişlisini Ø4 aksa tak ve M3 × 4 setskurla sabitle. Tam turda sürtünmeden dönmeli.
- Ara dişlileri iç yandan M3 × 10 vidayla tak; vida karşı levhadaki delikten sıkılır. Dişli boşta dönmeli.
- Krank açılarını iki aksta aynı yaptıktan **sonra** arka aks dişlisinin setskurunu sık. Dişli ve yan kol farklı açı isterse mekanizma kilitlenir.
- Dört tahrik tekerleğinin kanalına 38 × 2 mm (iç çap × kalınlık) O-ring geçir. Halka yüzeyden yaklaşık 0,3 mm taşar.
- N20'yi tekerlekten elle zorla çevirme, redüktör zarar görebilir.

## Buhar, radar ve oyun vagonları

Hiçbiri henüz basılıp denenmedi. `python cad/buhar.py`, `python cad/oyun.py` üretir.

- **Buhar:** [kazan](out/klasik/lok_kazan_buhar.stl), [baca](out/klasik/lok_baca_buhar.stl), [su kapağı](out/klasik/lok_su_kapagi.stl), [depo](out/klasik/buhar_depo.stl), [depo kapağı](out/klasik/buhar_kapak.stl), [disk halkası](out/klasik/buhar_halka.stl). Depoyu PETG, 5 duvar ve %100 dolguyla bas. Montaj ve su uyarıları `docs/SAHA.md` içinde.
- **Radar:** [servo kaidesi](out/klasik/radar_servo_kaide.stl), [tabla](out/klasik/radar_servo_tabla.stl), [çanak](out/klasik/radar_sensor_canak.stl). Eski N20'li kaide, tabla ve çanağın yerine geçer; direk aynı kalır.
- **Oyun vagonları:** ortak 250 platformuna alttan dört M3 × 8 ile takılır. [Boş](out/klasik/oyun_lego_taban.stl), [Şişe](out/klasik/oyun_sise.stl), [Damper şasisi](out/klasik/oyun_damper_ayak.stl), [kasası](out/klasik/oyun_damper_kasa.stl), [servo dişlisi](out/klasik/oyun_damper_servo_disli.stl), [kasa dişlisi](out/klasik/oyun_damper_kasa_disli.stl), [rafı](out/klasik/oyun_damper_raf.stl) ve [çatısı](out/klasik/oyun_damper_cati.stl), [İkram tepsisi](out/klasik/oyun_tepsi.stl) ve [kasesi](out/klasik/oyun_kase.stl), [Telefon](out/klasik/oyun_telefon.stl). İki uca birer [TrenBus tutucusu](out/klasik/radar_on_yuva.stl) gerekir.
- **Kablo kanalı:** Oyun vagonlarında dört damar tabanın altındaki 8 × 3,4 mm kanaldan geçer. Tabanı ters çevir, kabloyu yatır, sonra platforma vidala. Platformun altından kablo geçmez.
- **Aksesuar prizi (Boş 250):** Köşedeki yukarı bakan yuva TrenBus ile aynı fişi alır; kablo kesmek gerekmez. İç kabloyu bir kez üç fişli hazırla ve priz kolunun BAT+ damarına 0,5 A sigorta koy. Prizde 6,0–8,4 V vardır, 5 V parçalar regülatör ister. Kullanmıyorsan [kapağı](out/klasik/oyun_priz_kapak.stl) tak.
- **LEGO uyumlu taban:** 24 × 10 düğme, 8 mm aralık. Önce [numuneyi](out/klasik/oyun_lego_numune.stl) aynı filament ve ayarla bas; kenardaki 1, 2, 3 çentik 4,7, 4,8 ve 4,9 mm çaptır. Parça ne düşmeli ne zorlanmalı. Gerekirse `cad/oyun.py` içindeki `STUD` değerini değiştirip yeniden üret. Düğmeler yukarı, 0,12 mm katman, ütüleme kapalı. LEGO®, LEGO Group'un markasıdır; bu proje onunla bağlantılı değildir.
- **Damper montajı:** Arkada M4 × 16 vida, önde kasa dişlisinin mili ve M3 × 25 çekme vidası. Servonun çift kolunu 25 mm'ye kısaltıp servo dişlisinin yuvasına vidala. Dişlileri 0,12 mm katman ve %100 dolguyla bas. İlk yük en çok 200 g.
- **İnce şişe:** [Ø58](out/klasik/oyun_sise_ince_58.stl) veya [Ø53](out/klasik/oyun_sise_ince_53.stl) halkayı yuvaya indir. Altı esnek yaprak şişeyi ortalar. Şişen farklıysa `cad/oyun.py` içindeki `slim(çap)` değerini değiştir.
- Dolu 500 ml şişe yaklaşık 0,55 kg'dır. İki şişe, N20 lokomotifin çekişini ve virajdaki dengeyi zorlar. Önce boş şişeyle, sonra tek 330 ml kutuyla dene.

## Yerleştirme

Ölçüleri **gövdenin oturduğu platformun üstünden** al. İki yanda da süslü yüz dışarı bakar.

- [Depo panosu](out/klasik/lok_depo.stl): deponun iki ucundan 5’er mm, platformdan 6 mm boşluk bırak. Tutamağın altında kalır.
- [Kabin plakası](out/klasik/lok_plaka.stl): yan duvarı ortala, alt kenarı 12 mm yukarıda olsun.
- [Merdivenler](out/klasik/lok_merdiven.stl): her yanda, arka kenardan 8 mm öne ve platformdan 58 mm yukarıya ortala. [Kumanda paneli](out/klasik/lok_kumanda.stl) kabinin ön duvarının **içinde**, ortada, platformdan 68 mm yüksekte durur. Çatıyı kapatmadan tak.
- [Bakır renkli borular](out/klasik/tabla_boru.stl): her yanda kazan tepesinden 45° yana inerek düz sırtı kazana yapıştır. Kabinden öne doğru 32, 66, 56 mm sırasıyla yerleştir. İki kuşak aradaki boşluklarda kalır. Düz sırtla silindir kenarları arasındaki yaklaşık 0,09 mm açıklık için boşluk dolduran yapıştırıcı kullan.
- [Ön kapak kilidi](out/klasik/lok_kilit.stl): dairesel kenarı kazan kapağına eş merkezli yerleştir. Üst çentik feneri çevreler; dış kenarda 1 mm pay kalır.
- [Tender panosu](out/klasik/tender_pano.stl): her uçtan 5 mm ve alttan 8 mm pay bırak.
- [Kömür](out/klasik/tender_komur.stl): tek parça halinde mat siyahla bas; 55 mm’lik yönü raylara dik tutup kapağın yükseltilmiş düz yüzüne ortala. Kapak sökülebilir kalmalı.

![Tender 160](renders/klasik_tender.webp)

- [Yolcu panosu](out/klasik/yolcu_pano.stl): sekiz pencereyi aynı anda hizala. Alttan 6 mm, gövde uçlarından 26’şar mm boşluk kalır. Her pencere çevresinde nominal 0,3 mm pay var.
- [Kapı](out/klasik/yolcu_kapi.stl): mevcut 0,6 mm derinliğindeki yuvaya ortala. Sağ ve solda 0,4 mm, üst ve altta 0,5 mm pay kalır.

![Yolcu 250](renders/klasik_yolcu250.webp)

## Diğer beş vagon

<img src="renders/klasik_gozlem250.webp" width="48%" alt="Gözlem"><img src="renders/klasik_enerji250.webp" width="48%" alt="Enerji">

- **Gözlem:** [Panoları](out/klasik/gozlem_pano.stl) beş pencereye hizala, alt kenar platformdan 7 mm yukarıda. [Gövde](out/klasik/gozlem_govde.stl) cam çıtası alt desteklerini içerir.
- **Enerji:** [Panoları](out/klasik/enerji_pano.stl) iki yan duvara ortala. Alt kenarı platformdan 1 mm yukarıda tut. Tüm panjur yarıkları açık kalmalı. [Gövde](out/klasik/enerji_govde.stl) STEP’ten yeniden üçgenlendi. İç pil rafı için destekleri kontrol et.

<img src="renders/klasik_ses250.webp" width="48%" alt="Ses"><img src="renders/klasik_sarj250.webp" width="48%" alt="Şarj">

- **Ses:** [Kapıları](out/klasik/ses_kapi.stl) dört yuvaya ve [halkaları](out/klasik/ses_cerceve.stl) ızgaralara ortala. [Gövde](out/klasik/ses_govde.stl) ve [amfi kızağı](out/klasik/ses_kizak.stl) ayrı basılır. Kızağı kanal yukarı bakacak ve uzun yönü raylara paralel olacak şekilde platformun merkezine sabitle.
- **Şarj:** [Düz kasa](out/klasik/sarj_govde_duz.stl), [delikli platform](out/klasik/sarj_platform_kizak.stl) ve [kızak](out/klasik/sarj_kizak.stl) eski kollu parçaların yerine geçer. [Panoyu](out/klasik/sarj_pano.stl) USB-C ağzı olmayan yandaki düz yüze, platformdan 19 mm yukarıya ortala.

<img src="renders/klasik_radar250.webp" width="48%" alt="Radar">

- **Radar:** [İki panoyu](out/klasik/radar_pano.stl) sabit kaidenin sağ ve sol yan yüzlerinde, platformdan 16 mm yükseğe ortala. [Kabin](out/klasik/radar_kabin.stl) son yan pencerenin ön duvarda açtığı boşluğu kapatır; kapı açıklığı 18 mm kalır.

## Ana parçalar

**Bağlantı yerlerini görmek için:** Model sayfasında **3D model → Kabloları göster** seç. **Ön yuva**, **Arka yuva** veya lokomotifte **Kabin girişi** ile yakına git. Gövdeyi sürükleyerek kablo yolunu incele. Renkli teller, terminaller, kartlar ve pil önerilen yerleşimi gösterir; STL’ye basılmaz. Kabin fişleri için henüz sabit panel yuvası yoktur. Bu görünüm kablo boyu, kesiti, bağlantı kartı veya gerçek montaj açıklıklarını doğrulamaz. Elektrik bağlantılarını [hat standardından](../docs/standart.md) kontrol et.

- [TrenBus yuva numunesi](out/klasik/trenbus_yuva_numune.stl): bir adet, yuva ağzı yukarı, desteksiz, 0,20 mm katman. Cep 12,4 × 6,2 mm, derinlik 8 mm. Çıkışın 6 × 3 mm olduğunu, kablo pabucu ve kilit için yeterli alan kaldığını takıp çıkararak kontrol et. Bu yalnızca geçme deneyidir.
- [Radar ön tutucusu](out/klasik/radar_on_yuva.stl): bir adet. İki ayağı tablaya oturt, üst köprüyü dilimleyicide kontrol et. Ön yüzü platform ön kenarından 9 mm içeri al. Ayaklar Ø8 mm deliğin iki yanına oturur. Telleri fiş başlığını takmadan geçir. Kabloyu platformun üstünden [ön kapağın](out/klasik/radar_kablo_on.stl), kaidenin ve [arka kapağın](out/klasik/radar_kablo_arka.stl) altından geçirip [yeni kabinin](out/klasik/radar_kabin.stl) ön duvarındaki çentikten içeri al. Çentik standart kabinde yoktur. Kapakları ve ayakları platforma yapıştır. Açıkta kalan telleri izole et ve bağla.

Standart [parça listesindeki](parts.json) aynı işlevli parçaların yerine klasik kopyaları kullan. Kalan parçalar standart sürümden gelir. Web kataloğu çizimle açılır. 3D model sekmesi ayrıntılı GLB montajını gösterir. Standart 3MF, STEP, hat tasarımı ve standart parça adetleri değişmedi.

- [Kabin](out/klasik/lok_kabin.stl) ve [kazan](out/klasik/lok_kazan.stl): STEP’ten yeniden üçgenlendi. Kazan arka yüzü üzerinde 219,2 mm yükselir; devrilmeye karşı brim ve uygun destekleri kontrol et.
- [Yolcu gövdesi](out/klasik/yolcu_govde.stl): STEP’te yan duvarlardan 0,2 mm ayrı duran iki cam çıtası, kanalın altındaki eğimli desteklerle duvara bağlandı. Şeffaf şerit kanalı 1,4 mm kaldı. Yalnız bu kopyada uygulanır.

Ana parçalarda kaplamaların baskı ayarlarını kullanma. [CAD notlarına](README.md) göre destekleri, pencere köprülerini ve ilk katmanı dilimleyicide incele. [X2D ana nozul alanı](https://bambulab.com/en/x2d/specs) 256 × 256 × 260 mm. Standart 250 mm platformda ortalandığında uç başına yalnızca 3 mm kalır; geniş brim ekleme. Önce tolerans kuponunu bas.

## Yeniden üretim

Python 3.12 ile `cad` klasöründe, sanal ortamda:

```sh
pip install cadquery-ocp-novtk==8.0.1.1.0 manifold3d==4.0.0 trimesh==5.2.6 networkx numpy scipy
python klasik.py
python klasik_ek.py
# İsteğe bağlı: görseller
pip install mitsuba==3.10.0 pillow lxml
python klasik_render.py
```

Üreteç mevcut `out/step` ve `out/stl` parçalarını okur. Kesitleri, kapalı hacimleri, kopya sayılarını, tabla mesafelerini ve ana parçaların orijinal ölçülerini kontrol eder. Görseller `out/3mf` montajlarını kullanır. Bunlar dilimleme veya fiziksel uyum testi değildir.
