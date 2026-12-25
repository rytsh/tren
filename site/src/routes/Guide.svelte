<script lang="ts">
  import { router, link } from "svelte-spa-router";
  import Topbar from "../lib/components/Topbar.svelte";
  import Footer from "../lib/components/Footer.svelte";
  import AnatomyFigure from "../lib/components/AnatomyFigure.svelte";
  import Wiring from '../lib/components/Wiring.svelte';
  import { modelById } from '../lib/catalog';
  const vehicle = new URLSearchParams(router.querystring ?? '').get('model');
  const tabs = [{ id: "mekanik", name: "İlk montaj" }, { id: "ray", name: "Ray bağlantısı" }, { id: "makas", name: "Makas" }, { id: "buhar", name: "Buhar" }, { id: "kuplor", name: "Bağlantı ve TrenBus" }, { id: "elektrik", name: "Vagon elektriği" }, { id: "sarj", name: "Otomatik şarj" }];
  const asked = new URLSearchParams(router.querystring ?? "").get("bolum");
  let section = $state(tabs.some((t) => t.id === asked) ? asked! : "mekanik");
  const pins = [
    { n: 1, name: "BAT+", detail: "tren besleme hattı, 2S pil 6,0–8,4 V, sigortalı", tone: "bat" },
    { n: 2, name: "CAN-H", detail: "veri hattı, öneri 125 kbit/s", tone: "can" },
    { n: 3, name: "CAN-L", detail: "CAN-H ile bükümlü veri çifti", tone: "low" },
    { n: 4, name: "GND", detail: "ortak toprak", tone: "gnd" },
  ];
  const roles = [
    ["Yönetir", "BD 2-4-0", "Çekiş gücü tenderden ayrı kabloyla gelir."],
    ["Besler", "Tender 160, isteğe bağlı Enerji 250", "Pil paketi ideal diyot ve akım sınırıyla (öneri 2 A) BAT+ hattına bağlanır."],
    ["Tüketir", "Yolcu, Radar, Ses, Gözlem, Damper 250", "Her araç girişinde kendini sıfırlayan 1,1 A sigorta ve kendi 5 V / 3,3 V regülatörü."],
    ["Ayrı devre", "Şarj 250", "İstasyon şarjı vagonun altındaki kızaktan; şarj akımı TrenBus'tan geçmez."],
  ];
  const steps = [
    ["Tolerans kuponunu bas", "4 mm çelik aksı Ø3,8–4,2 deliklerde; 684ZZ rulmanı Ø9,0–9,3 yuvalarda dene. Sıkı geçme tekerlekte, rahat dönme rulmanda olmalı."],
    ["Rayları ölç ve birleştir", "İç yüzler arası 45,0 mm hedef; başlangıç kontrolü ±0,2 mm. Üç düz modülün ek yerinde takılma ve basamak olmamalı."],
    ["Aksları ve tekerlekleri tak", "Arka yüzler arası 40 mm, vagonda iki aks arası 150 mm, motor bojisinde 52 mm. Rulmanları şasiye yerleştir, pulları unutma."],
    ["Motor ve aktarmayı dene", "Önce güç vermeden elde kontrol et. N20 motoru lok_boji_n20 yuvasına üstten indir, kapağı iki M2,5 × 8 vidayla hafifçe sık. Ara dişlileri M3 × 10 vidalarla tak ama sıkma. Dişlilerin tam turda takılmadan döndüğünü kontrol et. Ölçüler gerçek motorla doğrulanmadı."],
    ["Gövdeyi sökülebilir tut", "Platform şasiye M3 vidalarla, kazan ve kabin platforma takılır. İç parçalara ulaşmak için kalıcı yapıştırma yapma."],
  ];
  const charge = [
    ["klasik/sarj_kizak", "vagonun altına, dört M3 × 10 ile"],
    ["klasik/sarj_platform_kizak", "ortası delikli 250 platformu"],
    ["klasik/sarj_govde_duz", "yan USB-C ağızlı kasa"],
    ["saha/sarj_yay_yatagi", "rayların arasındaki yay yatağı"],
    ["saha/sarj_kutu", "ray kenarındaki elektronik kutusu"],
    ["saha/sarj_kutu_kapak", "kutunun kapağı"],
  ];
  const print = [["Nozul / katman", "0,4 / 0,2 mm"], ["Nozul", "Üretici profili · örn. 250 °C"], ["Tabla", "70–80 °C · Textured PEI"], ["Raylar", "3 duvar · %20 gyroid"], ["Tekerlekler", "4 duvar · %40"], ["Şasi", "4 duvar · %30"]];
</script>

<Topbar title="Montaj ve standartlar" />
<div class="wrap guide">
  <div class="section-head">
    <div><span class="label">Kılavuz</span><h1 class="page-title">Birlikte nasıl çalışırlar?</h1><p class="page-lead">İlk baskıdan vagonlar arası bağlantıya. Uygulanan tasarım ile planlanan sistem ayrı tutulur.</p></div>
  </div>
  <div class="seg tabs" role="group" aria-label="Kılavuz konusu">{#each tabs as t}<button class:active={section === t.id} onclick={() => (section = t.id)} aria-pressed={section === t.id}>{t.name}</button>{/each}</div>

  {#if section === "mekanik"}
    <div class="grid">
      <div>
        <h2>Önce yürüyen şasi</h2>
        <p class="lead">Elektronik ve gövdeyi takmadan düz rayda elle hareketi doğrula. Parçalar henüz basılmadı; aşağıdaki sıra bir montaj ve test önerisidir.</p>
        <ol class="plate steps">
          {#each steps as [title, text], i}<li><span class="mono n">{String(i + 1).padStart(2, "0")}</span><div><h3>{title}</h3><p>{text}</p></div></li>{/each}
        </ol>
        <a href="/parcalar" use:link class="btn">Baskı dosyaları</a>
      </div>
      <aside class="plate print">
        <span class="corner" data-at="tl">PETG başlangıç ayarı</span>
        <img src="figures/part-bogie.svg" alt="Şasi mekanizmasının açıklayıcı çizimi" width="240" height="200" />
        <dl>{#each print as [k, v]}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>
        <p>Kesin reçete değil; filament üreticisinin aralığı ve yazıcı kalibrasyonu öncelikli. Dış mekân için ASA düşünülüyor, UV ve ısı testi henüz yok.</p>
      </aside>
    </div>
  {:else if section === "ray"}
    <div class="diagram"><AnatomyFigure id="track-joint" title="Geçmeli rayın montajı" /></div>
    <div class="text-row"><h2>Bir dil, bir yuva</h2><p>200 mm modüller iki yönde takılabilir. Dil boynu 6 mm, ucu 9 mm; her yüzde 0,2 mm boşluk. Dil yukarıdan oturur; yandan zorlayarak geçirme. Ek yerinde raylar arasında 0,5 mm genleşme aralığı bırakılır.</p></div>
  {:else if section === "makas"}
    <div class="diagram"><AnatomyFigure id="turnout" title="Motorlu makas" /></div>
    <div class="text-row"><h2>Dil yolu seçer.</h2><p>Telefonda Ana hat veya Yan hat düğmesine basınca servo çubuğu 5 mm kadar iter ve iki dil birlikte kayar. Makas 400 mm uzunluğundadır ve iki düz rayın yerine geçer. İki küçük anahtar dilin yerine oturduğunu saha kartına bildirir; doğrulama gelmeden yeşil yanmaz.</p></div>
    <p class="safety"><span class="label">Durum</span>Tekerleğin göbekten takılmadan geçişi yalnız çizimde denendi. İlk baskı için sol makası öneririz. <a class="link" href="models/saha/SAHA.md">Montaj ayrıntıları</a></p>
  {:else if section === "buhar"}
    <div class="diagram"><AnatomyFigure id="steam" title="Bacadan buhar" /></div>
    <div class="text-row"><h2>Isıtmadan sis.</h2><p>Kum domunu çekip çıkar, şırıngayla en çok 35 ml damıtılmış su koy ve kapağı bastır. Telefondaki Buhar düğmesi diski iki dakika çalıştırır. Kullanımdan sonra suyu boşalt.</p></div>
    <p class="safety"><span class="label">Uyarı</span>Yazılım suyun bittiğini anlamaz, susuz çalıştırma. Disk uçlarında onlarca volt vardır, yalıt. İlk denemeyi elektronik takmadan, masada yap.</p>
  {:else if section === "kuplor"}
    <div class="diagram"><AnatomyFigure id="coupler" title="Vagon bağlantısı: kanca, halka ve ara kablo" /></div>
    <div class="text-row"><h2>Kanca çeker, kablo konuşur.</h2><p>Bağlantı iki ayrı iş: çekmeyi kısa bir kanca ile düşen halka, güç ve veriyi elle takılan kısa bir kablo yapar. Her 250 vagonun önünde kirişin altında sabit bir kanca, arkasında menteşeli bir halka vardır; tenderin arkasında da halka. Arkadaki aracı öndekine doğru it: halka kancanın rampasına biner ve dişin arkasına kendiliğinden düşer. Ayırmak için halkayı parmakla kaldır. Vagonlar kanca öne bakacak yönde dizilir. Lokomotif ile tender arasında 44 mm'lik eski çeki kolu kalır. Güç ve CAN, alın duvarlarındaki 4 pinli yuvalara takılan boyu virajda ölçülen ara kabloyla geçer; kablo kuvvet taşımaz, yuvanın arkasında kablo bağıyla tutulur.</p></div>
    <div class="pins">
      <div class="plate pin-table">
        <span class="corner" data-at="tl">Yuvaya dıştan bak · kanal üstte · soldan sağa</span>
        <ol>{#each pins as p}<li data-tone={p.tone}><span class="mono">{p.n}</span><b>{p.name}</b><span>{p.detail}</span></li>{/each}</ol>
      </div>
      <div class="plate pin-table">
        <span class="corner" data-at="tl">TrenBus rolleri</span>
        <ol>{#each roles as [r, who, how]}<li><b>{r}</b><span><em>{who}</em> — {how}</span></li>{/each}</ol>
      </div>
    </div>
    <div class="notes">
      <article><h3>Bağlama ve ayırma sırası</h3><ul><li>Tüm beslemeleri kes. Önce kancayı halkaya kilitle, sonra iki fişi elle tak.</li><li>Ayırırken gücü kes, kabloyu fiş gövdesinden tutarak çıkar, ardından halkayı kaldır.</li><li>120 Ω dirençleri yalnızca lokomotife ve son araca tak. Vagon sırasını elle kaydet.</li></ul><button class="arrow-link" onclick={()=>section='elektrik'}>Pinleri ve iç bağlantıları incele →</button></article>
      <article><h3>Henüz doğrulanmadı</h3><ul><li>Konnektör tipi (JST-XH 4P varsayıldı), kablo kesiti ve akım değeri.</li><li>Halkanın sarsıntıda dişten kalkmaması; R750 ve S-virajda kancanın halka içindeki payı (hesap tender–250'de ≈ 2 mm) ve tampon payı (≈ 8 mm).</li><li>Ara kablonun virajda gerilmeden ve raya sarkmadan kalması.</li><li>CAN hattının uzun trende ve motor gürültüsünde davranışı.</li></ul></article>
    </div>
    <p class="safety"><span class="label">Durum</span>Önceki T45 otomatik kuplörü (koni-huni, mıknatıs, pogo) bu ölçekte fazla parça ve hassas hizalama istediği için bırakıldı. Bağlantı bir tasarım önerisidir. Ölçüler <a class="link" href="https://github.com/rytsh/tren/blob/main/docs/standart.md">docs/standart.md</a> ve <code>cad/params.json</code> içinde; hiçbir parça basılıp denenmedi.</p>
  {:else if section === "elektrik"}
    <span class="pill proto">Tasarım önerisi · fiziksel test yok</span>
    <Wiring initial={vehicle ? modelById(vehicle).id : 'yolcu-250'} />
    <div class="notes">
      <article><h3>Seçilenler (öneri)</h3><ul><li>Hat gerilimi: doğrudan 2S pil, 6,0–8,4 V; her araç kendi regülatörüyle düşürür.</li><li>Besleyici başına akım sınırı 2 A, vagon girişinde 1,1 A PTC.</li><li>Veri: CAN 2.0, 125 kbit/s, araç başına bir düğüm.</li><li>Rayda elektrik yok; şarj akımı TrenBus'tan geçmez.</li></ul></article>
      <article><h3>Henüz doğrulanmayanlar</h3><ul><li>Konnektör seçimi, temas direnci ve su koruması.</li><li>Uzun trende BAT+ gerilim düşümü ve toplam ışık yükü.</li><li>Lokomotif kabininde TrenBus yuvası yok; tenderden gelen kablo kabin arka açıklığından girer.</li><li>R750 ve S-virajda gerçek kol ve kablo testi.</li></ul></article>
    </div>
    <p class="safety"><span class="label">Uyarı</span>1,1 A bir vagonun, 2 A bütün vagonların toplam sınırıdır; ikisi de henüz ölçülmedi. Kablo kesitini ve sigortayı aynı anda çalışan yüklerin toplamına, en zayıf kontağa, gidiş-dönüş gerilim düşümüne ve motor kalkış akımına göre doğrula.</p>
    <p class="safety"><span class="label">Uyarı</span>2S Li-ion paket tam doluyken 8,4 V olur. Gerilim doğrulanmadan LED şerit veya 5 V modül doğrudan bağlanmamalı.</p>
  {:else}
    <div class="diagram"><AnatomyFigure id="charging-station" title="Kızaklı şarj istasyonu" /></div>
    <div class="text-row"><h2>Üstünde dur, şarj başlasın.</h2><p>Eski döner kollar kalktı. Vagonun altındaki kızak, istasyonda rayların arasındaki üç yaylı pirinç şeride değer. Orta şerit artı, iki yan şerit eksidir; vagon ters dönse de kutuplar karışmaz. Kızaktaki mıknatıs gelmeden şeritlerde elektrik yoktur. Gelen yalnız 5 V’tur, pili vagondaki IP2326 modülü doldurur. İstasyon yoksa yandaki USB-C ağzına telefon adaptörü tak.</p></div>
    <div class="notes">
      <article><h3>Basılacaklar</h3><ul>{#each charge as [file, note]}<li><a class="link" href={`models/${file}.stl`} download><code>{file.split("/")[1]}</code></a> {note}</li>{/each}</ul></article>
      <article><h3>Montaj sırası</h3><ol class="charge-steps"><li>Üç pirinç şeridi (6 × 0,3 × 100 mm) kızağın altına yatır, uçlarını yarıklara bük, tellerini lehimle.</li><li>İki 6 × 3 mm mıknatısı aynı kutup aşağı bakacak şekilde kızağa yapıştır. A3144 yalnız bir kutbu görür; hangisi olduğunu önce elinde dene.</li><li>Kızağı platformun altına vidala, telleri ortadaki delikten yukarı geçir.</li><li>Üç fosfor bronz yayı (5 × 0,3 mm) yatağa M2 vidalarla tak. Ortaları 16 mm yüksekliğe gelmeli.</li><li>Yatağı istasyon rayının traverslerine M3 ile bağla, vagonu elle üstünden geçir. Yaylar yaklaşık 1 mm ezilmeli.</li><li>Adaptörü tak, vagon yokken şeritlerde 0 V ölç. Sonra vagonu üstüne getirip orta şeritte +5 V’u doğrula.</li></ol></article>
    </div>
    <p class="safety"><span class="label">Uyarı</span>Hiçbir parça denenmedi. İlk denemelerde paketi trenden ayır ve başında dur. Tren üstünde denerken çekiş anahtarını kapat. USB-C takılıyken vagonu istasyona sokma. Yalnız 2S ayarlı, denge uçlu modül ve kendi koruma devresi olan paket kullan. Isınan veya şişen pili şarj etme.</p>
  {/if}
</div>
<Footer />

<style>
  .guide { padding-top: 22px; }
  .tabs { margin: 4px 0 26px; flex-wrap: wrap; }
  h2 { font-size: 20px; margin-bottom: 8px; }
  h3 { font-size: 14px; }
  .lead { color: var(--muted); font-size: 14px; max-width: 64ch; }
  .grid { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(260px, 1fr); gap: 32px; align-items: start; }
  .steps { margin: 18px 0 18px; }
  .steps li { display: grid; grid-template-columns: 34px 1fr; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--line-soft); }
  .steps li:last-child { border-bottom: 0; }
  .n { font-size: 11px; color: var(--red); padding-top: 2px; }
  .steps p { font-size: 13px; color: var(--muted); margin-top: 3px; }
  .print { padding: 36px 18px 18px; }
  .print img { display: block; margin: 0 auto 10px; width: 160px; }
  .print dl { border-top: 1px solid var(--hair); }
  .print dl > div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px; }
  dt { color: var(--muted); }
  dd { font-family: var(--mono); font-size: 11.5px; text-align: right; }
  .print p { font-size: 12.5px; color: var(--muted); margin-top: 12px; }
  .diagram { max-width: 980px; margin: 0 auto; }
  .text-row { display: grid; grid-template-columns: 1fr 1.8fr; gap: 30px; margin-top: 26px; }
  .text-row p { color: var(--muted); font-size: 14px; max-width: 68ch; }
  .pin-table li[data-tone="low"] b::before { background:#3685ba; }
  .notes { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
  .notes ul { margin-top: 8px; display: grid; gap: 6px; font-size: 13px; color: var(--muted); }
  .notes li { position: relative; padding-left: 14px; }
  .notes li::before { content: ""; position: absolute; left: 0; top: .65em; width: 6px; height: 1px; background: var(--red); }
  .charge-steps { margin-top: 8px; display: grid; gap: 6px; font-size: 13px; color: var(--muted); counter-reset: s; }
  .charge-steps li { counter-increment: s; padding-left: 22px; }
  .charge-steps li::before { content: counter(s, decimal-leading-zero); left: 0; top: 0; width: auto; height: auto; background: none; font-family: var(--mono); font-size: 10.5px; color: #998d6a; }
  .notes code { font-family: var(--mono); font-size: 12px; }
  .safety { display: flex; align-items: baseline; gap: 12px; margin-top: 14px; padding: 10px 14px; border-left: 2px solid #c79a3d; background: #fbf5e8; font-size: 13px; color: #5e4419; }
  .safety .label { color: #7a5420; flex: none; }
  .pins { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 24px 0; }
  .pin-table { padding-top: 32px; }
  .pin-table li { display: grid; grid-template-columns: 22px 64px 1fr; gap: 10px; align-items: baseline; padding: 9px 14px; border-top: 1px solid var(--line-soft); font-size: 13px; }
  .pin-table li:has(> b:first-child) { grid-template-columns: 90px 1fr; }
  .pin-table span { color: var(--muted); }
  .pin-table em { color: var(--ink); font-style: normal; font-weight: 550; }
  .pin-table li[data-tone] b::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 7px; box-shadow: 0 0 0 1px var(--ink); }
  .pin-table li[data-tone="bat"] b::before { background: var(--red); }
  .pin-table li[data-tone="can"] b::before { background: var(--signal); }
  .pin-table li[data-tone="gnd"] b::before { background: var(--ink); }
  code { font-family: var(--mono); font-size: 12px; }
  @media (max-width: 760px) {
    .pins { grid-template-columns: 1fr; }
    .grid, .notes, .text-row { grid-template-columns: 1fr; gap: 22px; }
  }
</style>
