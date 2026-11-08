# Hazır 45 mm modellerle birlikte kullanım

**Durum: hazırlık ve ölçüm prototipi — LGB/PIKO uyumluluk sertifikası değil.**
Mevcut trenin tekerlek profili, rayı, güç hattı ve varsayılan kanca/halka düzeni değiştirilmedi.
Hazır vagon/kuplör numunesi veya ticari makas üzerinde fiziksel deneme yapılmadı.

## 1. Ortak ray açıklığı tek başına yetmiyor

MOROP'un **NEM 310, 2009 / 16.11.2011** belgesindeki 45 mm satırıyla yapılan karşılaştırma:

| Ölçü | Bizim tasarım | Belgedeki referans | Sonuç |
|---|---:|---:|---|
| Ray açıklığı G | 45 mm nominal | 45…45.3 mm (NEM 110) | Nominal değer aynı; baskı toleransı ölçülmedi |
| Tekerlek arka yüz aralığı B | 40 mm | 41.8…42 mm | Aynı değil |
| Tekerlek toplam genişliği N | 7.5 mm | 4.4…4.6 mm | Aynı değil |
| Nominal flanş yüksekliği D | 2.5 mm | 1…1.6 mm | Aynı değil |
| Flanş kalınlığı parametresi | 1.8 mm | T = 1.1…1.3 mm | Sayısal fark var; doğru profil datumunda ölçüm ayrıca gerekir |

**Bu tablo bir LGB fabrika ölçü tablosu değildir.** Aynı 45 mm rayda farklı ölçek/profil aileleri kullanılır.
Tablodaki farkları görüp bütün tekerlekleri NEM değerlerine çevirmek mevcut şasi ve basılı rayı bozabilir.
Özellikle **K kılavuz ölçüsü**, P datumu, flanş kökü ve makasın karşı rayları birlikte incelenmelidir.
`B + flange_t` hesaplayıp makas uyumu onaylanmaz.

Adında “Gartenbahnen” geçtiği için karışabilen **NEM 310G** ise 89, 127, 184 ve 260 mm
açıklıkları listeler; 45 mm G-gauge için hazır parça standardı olarak kullanılamaz.

Kaynaklar:
- [NEM 310 — Wheel Sets](https://www.morop.org/images/NEM_register/NEM_E/nem310_en_2009_20111116.pdf)
- [NEM 110 — Tracks and Turnouts](https://www.morop.org/images/NEM_register/NEM_E/nem110_en_2009_20111116.pdf)
- [NEM 310G — kapsam tablosu](https://www.morop.eu/downloads/nem/de/nem310g_d.pdf)

Karşılaştırma tekrarlanabilir: `python3 cad/verify_compatibility.py`.
Çıktı `cad/out/compatibility.check.json`; mevcut farklar beklenen bilgilerdir, “hata yok” diye gizlenmez.

## 2. Sökülebilir ve yüksekliği ayarlanabilir kuplör

İlk hedef, seçilecek bir hazır vagonla **mekanik bağlantı denemesi** yapabilmek. Normal kanca/halka
takımı korunur; adaptör opsiyoneldir ve varsayılan trenin malzeme listesine otomatik eklenmez.

| Yeni parça | Görevi |
|---|---|
| `kuplor_ayar_ayagi` | 250 vagonun **ön kancası yerine**, aynı M3 göbeğine takılır; kirişi önden/arkadan kavrar |
| `kuplor_referans_kartus` | İki yatay M3 vidayla ayağa bağlanır ve 26–38 mm ray üstü yüksekliğe kaydırılır |
| `kuplor_yukseklik_mastari` | Hazır vagonun temas yüzeyi yüksekliğini ve adaptör ayarını aynı ray üstü datumuyla karşılaştırır |
| `kuplor_adapter_montaj` | Platform, tamponlar, ayak, kartuş, iki M3×12, pul ve somun zarfları; **inceleme, baskı değil** |

![Ayar ayağı](../cad/renders/kuplor_ayar_ayagi.png)
![Sökülebilir kartuş](../cad/renders/kuplor_referans_kartus.png)

### Sınırlar — özellikle önemli

- Kartuş şu an **bizim referans kancamızdır**, satın alınan bir kuplör kafası değildir.
- Kartuşun iki M3 deliğinin **16 mm aralığı proje içi arayüzdür**, LGB/PIKO/NEM yuvası olduğu iddia edilmez.
- **32 mm varsayılan referans yüksekliği de bir marka standardı değildir.** Ölçü numuneden alınır.
- Ayak yalnız **250 vagonun ön kanca bağlantısına** oturur. Tender arka halka kulağına veya lokomotif önüne
  doğrudan uyduğu söylenmez. Bu, araya bir geçiş vagonu koyarak da deneme yapılabileceği anlamına gelir.
- Adaptör kafası mevcut kancadan yaklaşık 6 mm daha fazla dışarı uzanır. Normal tren aralığı hesabı
  bu seçeneği içermez; hazır vagonla mesafe/tampon ve çekme-itme testi yeniden yapılmalı.
- Kafa burada sabittir; üreticinin kuplörü kendi salınımını gerektiriyorsa ölçülmüş OEM kartuşta o hareket
  korunmalı. Çakışmayan ayak tek başına otomatik bağlanma, R750 veya yük taşıma garantisi değildir.

## 3. Montaj

1. 250 vagonun önündeki kancayı alttaki M3 vidayı sökerek çıkar. **Platformu yeniden basmaya gerek yok.**
2. Ayar ayağının yaka/dudağını aynı kirişe geçir. Eski **M3×12** vidayı aynı göbekte kullan; PETG'yi ezme.
3. Kartuşu **2× M3×12, 4× M3 pul ve 2× M3 somunla** bağla. Arka plaka ile dikme düz yüzlerde temas eder;
   arada modellenmemiş bir ara parça gerekmez. Vida başları kirişe, pullar kancaya değmeyecek şekilde yer var.
4. İki vidayı gevşetip kartuşu ölçülen yüksekliğe kaydır. Sonra ikisini eşit sık; tek vida ile kullanma.
5. Düşük yükte elle çekme/itme yap; kartuş uzun delikte kaymamalı. Boya/işaretle konumu izle.

OEM kafa seçilince sadece `adapter_head()` içindeki kafa/yuva geometrisi ölçülen parçaya göre değiştirilir.
Arka plaka, iki delik ve ayak bağlantısı aynı kalır. Vida tipi/gerçek ölçü farklıysa tahmini delik açılmaz.

**Baskı:** ayak yan yatırılmış, kartuş arka plakasının dış yüzü yatakta, mastar tabanı yatakta dışa aktarılır.
Kanca/mastar rafında köprü veya yerel destek gerekebilir. 0.2 mm katman başlangıçtır; ölçü aleti olduğu için
fil ayağı ve tabla çarpılması temizlenmeden yükseklik doğru kabul edilmez. İlk ölçü kumpasla doğrulanmalı.

## 4. Mastar nasıl okunur?

![Ray üstü mastarı](../cad/renders/kuplor_yukseklik_mastari.png)

- 24×68 mm tabanın **alt yüzü iki rayın üstüne** oturur. Zemine veya traverslere koyma; referans değişir.
- Ortadaki rafın **üst yüzü**, varsayılan dosyada ray üstünden **32 mm** yüksektir (`kg_reading`).
- Direğin iki kenarında 24…42 mm arasında 1 mm aralıklı çizgi vardır. 25/30/35/40 çizgileri uzundur.
  Sayılar kazınmadı; en alttaki çizgi 24 mm'dir. Alt kenar/raf altı, kuplör yüksekliği değildir.
- Mastarı hazır vagonun karşısına koyup karşı kuplörün **aynı iş yapan yüzeyini** (örneğin halkanın oturduğu
  kanca omzu) ölç. Kuplörün en üst noktasıyla diğerinin alt yüzünü karşılaştırma.
- Raf ayarlı değildir: başka sabit yüksekliğe ihtiyaç olursa `kg_reading` değiştirilip mastar yeniden basılır.
  26/32/38 için parametreli yeniden derleme CAD doğrulamasında ayrıca denenebilir.
- Mıknatıs, elektrik kontağı veya elektronik ölçer içermez. Üstüne vagon bindirilmez, çizgiler kalibrasyon
  sertifikası değildir. Metal bir cetvel/kumpasla raf yüksekliğini kontrol et.

## 5. Doğrulama ve neyi kanıtlamadığı

```bash
python3 cad/build.py kuplor_ayar_ayagi kuplor_referans_kartus \
  kuplor_yukseklik_mastari kuplor_adapter_montaj
python3 cad/verify_compatibility.py --cad
python3 -m unittest discover -s cad -p 'test_*.py'
python3 cad/parts_manifest.py
```

Ayak, kartuş ve mastar tek kapalı gövde olarak üretilir. Hacimleri CAD çekirdeğinden bağımsız
hesaplarla karşılaştırılır. Ayaktaki montaj deliği X=−11, uzun delikler Y=±8 ve alt/üst merkezleri
ray üstünden 26/38 mm'ye denk gelir; silindirik yüzey eksenleri de kontrol edilmiştir.

`--cad`, `ka_height` parametresini gerçekten değiştirerek 26, 32 ve 38 mm ayarlarında **kartuş + vida/pul/somunlar** ile platform,
tamponlar ve ayak arasındaki çakışmayı kontrol eder. Hiçbir model ölçülmüş hazır kuplörün karşılığını
içermediğinden iki farklı markanın gerçekten bağlandığı sonucunu çıkaramaz. Vida dişleri modellenmez;
kontrol donanımın dış zarfı ve geçiş delikleri içindir.

## 6. Hazır parça geldiğinde deneme sırası

1. **Referans parça:** marka, ürün kodu ve fotoğraf; kuplör temas yüksekliği, salınımı, montaj delikleri,
   karşı kancanın/halka açıklığının ölçüsü ve komşu tampon konumu kaydedilir.
2. **Ray:** önce enerjisiz hazır düz rayda elle yuvarlama; sonra viraj. Takılma varsa motorla zorlama.
3. **Makas:** iki yönden, düz/sapan yol; özellikle kılavuz rayı ve kurbağa ucu. Bu deneme yapılmadan
   “45 mm uyumlu” etiketi verilmez. 750 mm yerine 600 mm viraj ayrıca test edilir.
4. **Bağlantı:** ölçülen başa uygun kartuşla yüksüz çek/it, sağ/sol viraj, S-viraj ve eğim geçişi.
5. **Yük:** hazır vagonun ağırlığı ve yuvarlanma direnci artabilir; plastik yan kollar, aks tutuşu ve
   kuplörün uzun delikte kayması izlenir. Çekiş kapasitesi henüz ölçülmedi.

## 7. Elektrik ayrı kalıyor

Bizim hat **6–8.4 V pil + CAN**. Hazır rayın DC/DCC gerilimini TrenBus'a veya pil paketine bağlama.
Adaptör elektrik temasını içermez. Hazır rayda pilimizle ilerlemek, hazır lokomotifin plastik rayımızdan
elektrik alabileceği anlamına gelmez. Işık/ses beslemesi veya DCC dönüşümü ayrı bir elektrik tasarımıdır.
