<p align="center"><img src="docs/logo.svg" alt="Tren" width="300"></p>

# Tren

**[BD 2-4-0 ana kart ve modüller](docs/SAHA.md)** · Telefon lokomotifin açtığı `Tren-45` ağına bağlanır. Saha kartı, kamera, ses, aydınlatma, batarya ölçümü ve şarj durumu için [PlatformIO kaynakları](firmware/) bulunur. Sitedeki **Kumanda** sekmesi donanımdan bağımsız demodur. Bacada su buharı, çalışan radar, motorlu makas ve beş oyun vagonu da dijital prototiptir. [Ket taşıyıcıları](cad/designs/) ve [X2D saha parçaları](cad/out/saha/) dijital prototiplerdir. Kod kartlara yüklenmedi.

45 mm plastik ray üzerinde çalışan, 3D baskıyla üretilebilir, bataryalı model demiryolu. Lokomotif, tender, ortak 250 mm şasili vagon ailesi, ray ve ortak parçalar SolidCraft ile parametrik modellenir; vagonlar kısa bir **kanca ve düşen halkayla** (LGB tarzı, itince kendiliğinden) bağlanır; güç ve CAN verisi (**TrenBus**) vagonlar arasında elle takılan 4 pinli kısa bir ara kabloyla geçer.

**Durum:** dijital prototip. CAD dosyaları üretilmiştir; hiçbir parça fiziksel olarak basılıp denenmemiştir. TrenBus konnektörü, elektronik kontrol ve otomatik şarj henüz uygulanmış donanım değildir.

CAD'i hazır olanlar: BD 2-4-0 (arkada motor bojisi, önde tek akslı döner araba), Tender 160, ortak 250 vagon şasisi (platform, boji, tampon, kanca, halka) ve altı 250 vagonun hepsi (Yolcu, Enerji, Radar, Şarj, Ses, Gözlem), kızaklı şarj istasyonu.

**[Klasik seri · X2D baskı ve montaj rehberi](cad/KLASIK.md)** — Sekiz araç için kollu tekerlekler, iki renkli kabartmalar ve altı toplu baskı tablası. Web atölyesinde **3D model** sekmesinden döndürülebilir modeli, **Parçalar → Klasik seri** bölümünden [baskı dosyalarını](cad/out/klasik/) açabilirsin.

<img src="cad/renders/klasik_lokomotif.webp" width="49%" alt="Klasik BD 2-4-0"><img src="cad/renders/klasik_yolcu250.webp" width="49%" alt="Klasik Yolcu 250">

Güncel görünüm, paylaşılan tank lokomotifli yolcu treni fotoğrafından esinlenir: lokomotifte sökülebilir yan depolar, kısa baca ve çerçeveli kabin; bütün 250 vagonlarda her uçta bir aks, **toplam dört tekerlek**. Fotoğrafın birebir PIKO/BR80 kopyası değildir; daha önce seçilen döner motor bojisi korunur. Yan depolar dekoratiftir; ana pil hâlâ tenderdedir.

**Hazır 45 mm modellerle birlikte kullanım:** Sökülebilir kuplör ayar ayağı (26–38 mm), referans kartuş ve ray üstüne oturan yükseklik mastarı da var. Bunlar opsiyonel ölçüm/uyarlama parçalarıdır; **LGB/PIKO uyumu henüz doğrulanmadı**. Tekerlek/makas ölçü farkları ve deneme sırası: [docs/uyumluluk.md](docs/uyumluluk.md).

## Araç ailesi

| Model | Görev | TrenBus |
|---|---|---|
| BD 2-4-0 | iki döner alt takımlı lokomotif, çekiş, CAN yöneticisi | yönetir |
| Tender 160 | ana 2S pil | besler |
| Yolcu 250 | iç aydınlatma | tüketir |
| Enerji 250 | ek pil + gösterge | besler |
| Radar 250 | dönen anten, mesafe sensörü | tüketir |
| Şarj 250 | alt kontak kızağı, şarj durumu | ayrı devre |
| Ses 250 | hoparlör, düdük | tüketir |
| Gözlem 250 | kamera kubbesi, balkon | tüketir |

Ölçü, bağlantı ve hat standardı: [docs/standart.md](docs/standart.md). Sitede **Montaj → Vagon elektriği** bölümünde pinleri iki uçta izle, araç seçerek kablo güzergâhını incele. Önce [yuva numunesini](cad/out/klasik/trenbus_yuva_numune.stl) dene.

## Web atölyesi

```sh
cd site
pnpm install --frozen-lockfile
pnpm assets
pnpm figures
pnpm dev
```

Düz Svelte 5, TypeScript, Tailwind, Three.js ve `svelte-spa-router`. Anatomy ile etkileşimli teknik çizimler ve model kataloğu (ışık aç/kapa dahil); STL/3MF/STEP indirme, gerçek CAD montajlarıyla 3D inceleme, hat düzenleme, yerel kayıt ve CAD kaynaklı parça listesi.

Üretim derlemesi: `pnpm --dir site build`. Testler: `pnpm --dir site check` ve `pnpm --dir site test`.

GitHub Pages iş akışı `.github/workflows/pages.yml` içinde. Henüz yayına alındığı doğrulanmamıştır. Ayrıntılar: [site/README.md](site/README.md).

## CAD

- Parametreler: [`cad/params.json`](cad/params.json)
- Üreteç: [`cad/build.py`](cad/build.py)
- Parça manifestosu: [`cad/parts.json`](cad/parts.json)
- Baskı dosyaları: `cad/out/stl/`, `cad/out/3mf/`, `cad/out/step/`
- Düzenlenebilir tasarımlar: `cad/designs/`
- Ölçümler ve baskı/test notları: [`cad/README.md`](cad/README.md)

```sh
python3 cad/build.py ray_duz_200
python3 cad/build.py sarj250_montaj
python3 cad/parts_manifest.py
```

SolidCraft CLI `PATH`'te aranır (`solidcraft-cli`); `SOLIDCRAFT_CLI` ile değiştirilebilir, WSL'den Windows `.exe` de olur. Site derlemesi CLI çalıştırmaz, mevcut CAD çıktılarından beslenir.

## Ortak standart ve açık işler

200 mm düz ray, R750 / 15° viraj, 45 mm ray açıklığı, 4 mm aks, 250 × 90 mm vagon şasisi. Elektrik raylardan alınmaz. TrenBus pinleri: BAT+, CAN-H, CAN-L, GND (alın duvarındaki 4 pinli yuva + ara kablo). Şarj kontakları bu hattan ayrıdır: Şarj 250, altındaki kızakla istasyonda rayların arasındaki üç yaya değer; yalnız 5 V geçer (`docs/standart.md` §5).

Öncelikli fiziksel doğrulamalar: tolerans kuponu, ray ekleri, N20 yuvası ve dişli kavraması, kanca–halka bağlanması ve çözülmesi, TrenBus konnektörü, R750'de kancanın halka içindeki payı ve boji hareketi. N20 redüktörü park freni kabul edilmez.

Logo: [Lucide `train-track`](https://lucide.dev/icons/train-track) (ISC). Anatomy kiti MIT lisanslıdır; kaynak ve lisans `site/anatomy/` altında korunur. Projenin kendi lisansı [`LICENSE`](LICENSE) dosyasındadır.
