<script lang="ts">
  import Topbar from '../lib/components/Topbar.svelte';
  import Footer from '../lib/components/Footer.svelte';
  import field from '../lib/generated/saha.json';
  import {link} from 'svelte-spa-router';
  const files = ['platformio.ini','main.cpp','control.h','panel.h','module.h'];
</script>
<Topbar title="Lokomotif kumandası" />
<main class="wrap">
  <h1 class="page-title">Lokomotif kumandası</h1>
  <div class="layout">
    <iframe title="Telefon kumandası simülasyonu" sandbox="allow-scripts" src="models/saha/demo.html"></iframe>
    <div class="notes">
      <h2>İlk sürüşü dene</h2>
      <p>Bu çevrimdışı panelde lokomotif ana karttır. Modüller ve gerilimler örnektir. Kamera düğmesi temsili çizimi gösterir, ses düğmesi yalnız isteği gösterir. Fiziksel trene komut gönderilmez.</p>
      <ol>
        <li><b>Kilidi aç.</b> Hat boşken ana hattı veya yan hattı seç.</li>
        <li>Bariyeri indir. Konum doğrulanınca yeşil sinyali seç.</li>
        <li>Yönü ve motor yüzdesini ayarla. Sürmek için basılı tut, durmak için bırak.</li>
        <li>Yeni rota için kırmızıya geç. İşin bitince <b>Dur ve kilitle</b> düğmesine bas.</li>
      </ol>
      <h2>Gerçek trene bağlantı</h2>
      <p>Lokomotif, saha ve kamera kartlarına aynı özel ağ parolasını tanımla. Telefonu lokomotifin <b>Tren-45</b> ağına bağla. Tarayıcıda <code>http://192.168.4.1</code> adresini aç. İlk testi motor gücü kesikken yap.</p>
      <p>Lokomotif vagonları TrenBus üzerinden tanır. Gözlem görüntüyü Wi-Fi ile yollar. Ses kendi kartındaki dosyayı çalar. Tender ve Enerji gerilim bildirir. Şarj, USB-C modülünün durumunu okur. Radar gördüğü engelleri çizer; radar düdüğü açıkken elini yaklaştırınca Ses vagonu çalar. Damper düğmeleri yalnız tren dururken çalışır. Buhar düğmesi bacadaki diski iki dakika çalıştırır.</p>
      <p>Sabit saha kartı bir makas, bir geçit ve sinyali yönetir. Konum bilgisi kesilirse motor komutu sıfırlanır. Gerçek durma mesafesini ayrıca ölç.</p>
      <a class="arrow-link" href="/sistem" use:link>Bütün sistemin bağlantı haritası</a>
      <a class="arrow-link" href="/kilavuz?bolum=elektrik" use:link>TrenBus kablolarını incele</a>
      <a class="arrow-link" href="/tasarla?hat=twin" use:link>Çift makaslı hat tasarımını aç</a>
    </div>
  </div>
  <div class="layout files">
    <section><h2>ESP32-C3 ve S3 yazılımı</h2>
      <p>PlatformIO projesinde <code>main.cpp</code> dosyasını <code>src/</code>, üç başlık dosyasını <code>include/</code> klasörüne koy. Özel parolayı yerelde <code>include/secrets.h</code> içinde tanımla. Parolasız derlemede ağ açılmaz.</p>
      <a class="link" href="models/saha/SAHA.md" download>Kurulum, pin tablosu ve güvenlik notları ↓</a>
      {#each files as file}<a class="row" href={`models/saha/${file}`} download>{file}<span>↓</span></a>{/each}
      <a class="row" href="models/saha/lok_ana_kart.ket" download>Lokomotif ana kart taşıyıcısı · Ket<span>↓</span></a>
      <a class="row" href="models/saha/trenbus_kart.ket" download>TrenBus ortak vagon kartı R2 · PCB · Ket<span>↓</span></a>
      <a class="row" href="models/saha/saha_merkezi.ket" download>Saha modülü tablası · Ket<span>↓</span></a>
    </section>
    <section><h2>Saha parçaları</h2><p>X2D için baskı prototipleri. Fiziksel ölçü, yük ve hareket testleri bekleniyor.</p>
      {#each Object.entries(field) as [key,item]}
        <a class="row" href={`models/saha/${key}.stl`} download>{key.replaceAll('_',' ')}<span>{item.size.map(n=>Math.ceil(n)).join(' × ')} mm · STL ↓</span></a>
      {/each}
    </section>
  </div>
</main>
<Footer />
<style>
  main {padding-block:26px 52px}
  .layout{display:grid;grid-template-columns:minmax(320px,470px) 1fr;gap:clamp(24px,5vw,76px);margin-top:24px}
  iframe{width:100%;height:1060px;border:1px solid var(--hair-strong)}
  h2{font-size:21px}p,li{max-width:65ch;color:var(--muted);font-size:15px;line-height:1.55;margin-block:12px}
  ol{list-style:decimal;padding-left:22px;margin-bottom:32px}b{color:var(--ink)}
  .arrow-link{display:block;width:fit-content;margin-top:16px}
  .files{border-top:1px solid var(--hair);padding-top:26px}.row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 0;border-bottom:1px solid var(--hair);font-size:14px}.row span{font:11px var(--mono);text-align:right}.row:hover{background:var(--plate)}
  @media(max-width:780px){.layout{grid-template-columns:1fr}iframe{height:1120px}}
</style>
