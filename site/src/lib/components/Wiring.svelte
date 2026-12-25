<script lang="ts">
  import { MODELS, type ModelId } from '../catalog';
  import { param } from '../params';
  import AnatomyFigure from './AnatomyFigure.svelte';

  let { initial = 'yolcu-250' }: { initial?: ModelId } = $props();
  let id = $state<ModelId>();
  const selected = $derived(id ?? initial);
  const mm = (v:number) => v.toLocaleString('tr', {maximumFractionDigits:2});
  const ends = $derived(param('cpl_gap') + param('car_len') - param('car_body_l'));
  const wiring: Partial<Record<ModelId, [string,string,string]>> = {
    'bd-040': ['Kabin arka açıklığı', 'Tenderden gelen çekiş çifti lokomotifin bütün gücünü taşır. Artı uçtan önce 5 V regülatör kolunu ayır, sonra çekiş anahtarından DRV8833 sürücüsüne git. N20 motoru sürücünün iki çıkışına bağla. Kabloları birlikte bük, döner bojiye pay bırak.', 'TrenBus kablosundan yalnız CAN-H ve CAN-L’yi bağla. 1 ve 4 numaralı uçları yalıt. GND çekiş çiftinden gelir; böylece motor akımı ince GND damarından geçmez. İlk 120 Ω CAN-H ile CAN-L arasına burada gelir.'],
    'tender-160': ['Ana pil ve iki çıkış', 'Korumalı 2S paketin çıkışında, pakete yakın 3 A ana sigorta ve DC kesici kullan. Dağıtım noktasında çekiş kolunu 2 A, aksesuar kolunu 2 A sigortayla koru. Çekiş çiftini öndeki Ø8 mm delikten, kenar koruyucuyla kabine götür.', 'Aksesuar kolunu ortak kart R3’ün J6 girişine bağla ve JP2’yi tak. Karttaki diyot geri akımı engeller. J1 ve J2’yi ön ve arka TrenBus yuvalarına aynı pin numaralarıyla götür.'],
    'yolcu-250': ['Çatı aydınlatması', 'Ön ve arka yuvayı 1→1, 2→2, 3→3, 4→4 bağla. BAT+ ve GND’den korumalı dal al. 5 V sabit gerilimli şerit için uygun 5 V regülatör kullan. Şeridi çatıdaki 12 mm yüzeye yerleştir.', 'Şerit artısını +5 V’a, eksisini uygun lojik seviyeli N-MOSFET’in drain ucuna, source ucunu GND’ye bağla. Gate için seri direnç ve GND’ye çekme direnci kullan. Çatı sökülebilsin diye iki pinli ara fiş bırak.'],
    'enerji-250': ['Ek pilin bağlanması', 'İlk prototipte ek paketi sökük tut. Kullanırken paketi kendi BMS’i, 2 A sigortası ve anahtarı üzerinden ortak kart R3’ün J6 girişine bağla. JP2’yi tak.', 'Tender’de de R3 kullan. İki karttaki diyotlar paketleri birbirinden ayırır. Paketleri başka bir noktada paralel bağlama. Bu paket açıkken Tender kesicisi vagonları kapatmaz.'],
    'radar-250': ['Radar kablosu', 'Servo sinyali J5 A (GPIO6), sensör SDA J5 B (GPIO0), SCL J5 C (GPIO1). Servo 5 V, sensör 3,3 V alır. Sensör kablosunu tablanın yanındaki Ø5 delikten geçir ve 180 derecelik dönüşe yetecek halka bırak.', 'Ön TrenBus tutucusunu uçtan 9 mm içeri hizala, dört damarı iki kablo kapağının altından, platformun üstünden kabindeki R3 kartına götür. JP2’yi takma; GPIO0 sensör için kullanılır.'],
    'sarj-250': ['İstasyon ve USB-C', 'Kızağın orta şeridi SS54 diyot üzerinden IP2326 modülünün VIN ucuna, iki yan şerit GND’ye gider. Modülün B+, BM ve B− uçlarını tek 2S paketin ayrı şarj ve denge fişine bağla. 3S ayarlı kartı kullanma. İlk şarjda paketi trenden ayır ve multimetreyle izle; toplam 8,4 V’u, her hücre 4,2 V’u geçmemeli.', 'İki optokuplörle durumu oku: şarj LED’i GPIO0, USB 5 V GPIO1. Çıkışlar GND’ye çeker. Paket trenden ayrıysa kartı ayrı besle.'],
    'ses-250': ['DFPlayer Mini ve hoparlör', 'C3 GPIO6’dan 1 kΩ üzerinden DFPlayer RX girişine git. Regüle 5 V ve ortak GND kullan. Hoparlör kablolarını CAN çiftinden uzak tut.', 'Tek hoparlörü SPK1 ve SPK2 arasına bağla. Eksi çıkışı GND’ye bağlama. Kendi ses dosyanı microSD kartına /mp3/0001.mp3 adıyla koy.'],
    'bos-250': ['Kanal ve aksesuar prizi', 'İç kabloyu bir kez üç fişli hazırla: ön, arka ve priz. Tabanı ters çevir, kabloyu kanala yatır, prizi köşedeki yuvaya alttan geçir. Sonra tabanı platforma vidala. Kanalı platform kapatır.', 'Priz kolunun BAT+ damarına 0,5 A sigorta koy. Prizde 6,0–8,4 V pil gerilimi vardır; LED veya 5 V modülü doğrudan takma, araya 5 V regülatör koy. CAN uçlarını kullanmıyorsan boş bırak. Kullanmadığın prizi kapağıyla kapat.'],
    'gozlem-250': ['Kamera ve sonlandırma', 'Kamera beslemesini regüle et. Kabloyu kubbe altında sabitle, kapağın sökülmesi için fiş bırak. Arka yuva balkonun 22 mm içinde. Bu aracı en sona koymak kablolamayı kolaylaştırır.', 'Son araçsa CAN-H ile CAN-L arasına 120 Ω tak. Arkaya bir araç daha bağlarsan direnci yeni son araca taşı.']
  };
  const row = $derived(wiring[selected] ?? ['Kablo geçişi', 'Bu vagonda elektronik yok. Dört damarı tabanın altındaki kanala yatır, iki uçtaki tutuculara tak, sonra tabanı platforma vidala.', 'Ön ve arka yuvayı 1→1, 2→2, 3→3, 4→4 bağla. Kablo platformun üstünde kalır, tekerleklere değmez.']);
</script>

<section class="wiring">
  <h2>TrenBus kablosunu nasıl bağlarım?</h2>
  <p>Önce pili ve şarj cihazını ayır. İki ucu da sökülmüş kabloyu multimetrenin süreklilik modunda ölç. Aşağıda bir pin seçerek diğer uçtaki karşılığını gör.</p>
  <div class="bench"><AnatomyFigure id="trenbus" title="TrenBus: dört damarın süreklilik kontrolü" /></div>
  <div class="columns">
    <article><h3>1. Yuvanın yönünü bul</h3>
      <p>Aracın dışından yuva içine bak, anahtar kanalı üstte olsun. Taslak sıra soldan sağa: <strong>1 BAT+ · 2 CAN-H · 3 CAN-L · 4 GND</strong>. Kablo tarafından bakınca sağ ve sol yer değiştirir. Gerçek fişteki pin 1 işaretini ve veri sayfasını kontrol et.</p>
      <p>CAD cebi {mm(param('bus_conn_w'))} × {mm(param('bus_conn_h'))} × {mm(param('bus_conn_d'))} mm. Arka tel çıkışı {param('conn_wire_w')} × {param('conn_wire_h')} mm. JST-XH 4P bir boyut varsayımı. Önce fiş, kilit ve tel çıkışını dene.</p>
      <a class="arrow-link" href="models/klasik/trenbus_yuva_numune.stl" download>Yuva deneme parçası · STL ↓</a>
    </article>
    <article><h3>2. Kablo boyunu ölç</h3>
      <p>Standart iki 250 gövdesinde düz hatta yuva yüzleri {ends} mm aralıklı. {param('bus_jumper_len')} mm örnek kablo, fişler dahil yaklaşık {param('bus_jumper_len')-ends} mm fazlalık verir. Gözlem’in balkonundan sonra mesafe {ends+param('gz_x0')+param('car_body_l')/2} mm olur; daha uzun kablo gerekir.</p>
      <p>İp ile düz hat, R750 ve S dönüşünde en uzun yolu ölç. Fiş çıkıntısını ve bükülme yarıçapını hesaba kat. Döngüyü yukarı yönlendir; tel kanca, halka ve tekerleğe değmesin. İçerideki bağı dış kılıfa tak.</p>
    </article>
  </div>
  <div class="plate vehicle">
    <label>3. Aracın iç bağlantısı <select value={selected} onchange={event => id = event.currentTarget.value as ModelId}>{#each MODELS as m}<option value={m.id}>{m.name}</option>{/each}</select></label>
    <div aria-live="polite"><h3>{row[0]}</h3><div class="columns"><p>{row[1]}</p><p>{row[2]}</p></div></div>
    {#if selected === 'radar-250'}
      <a class="arrow-link" href="models/klasik/radar_on_yuva.stl" download>Radar ön tutucusu · STL ↓</a>
      <a class="arrow-link" href="models/klasik/radar_kabin.stl" download>Kanallı kabin · STL ↓</a>
    {/if}
  </div>
  <div class="columns">
    <article><h3>4. CAN düğümünü bağla</h3>
      <p>CAN-H ve CAN-L’yi birlikte bük. Düz bir ana hat kur, her araçtaki alıcı-vericiye kısa dal ver. Örnek: ESP32-C3 TWAI TX → SN65HVD230 D, R → TWAI RX. Ortak GND ve regüle 3,3 V kullan. RS ve besleme kondansatörleri için kartın şemasına bak. Önerilen hız 125 kbit/s.</p>
    </article>
    <article><h3>5. Güç vermeden kontrol et</h3>
      <p>Yalnız kabloda her pin kendi eşine iletmeli, diğer üçüne iletmemeli. Takılı ve enerjisiz hatta iki uçta birer 120 Ω varsa pin 2–3 arasında yaklaşık 60 Ω beklenir. 120 Ω tek, 40 Ω üç sonlandırmaya işaret edebilir. Modüllerdeki dahili dirençleri say.</p>
      <p>BAT+ ile GND arasında kısa devre olmadığını doğrula. Pili ayırarak akım sınırlı laboratuvar kaynağıyla önce tek düğümün gerilimlerini, ardından iki düğüm arasında mesaj alışverişini dene. Motoru en son bağla.</p>
    </article>
  </div>
</section>

<style>
  .wiring { margin-block:28px; font-size:14px; }
  h2 { font-size:21px; } h3,label { font-size:16px; font-weight:600; }
  p { color:var(--muted); line-height:1.6; margin:8px 0; max-width:72ch; }
  .bench { max-width:820px; margin:22px auto; }
  .columns { display:grid; grid-template-columns:1fr 1fr; gap:28px; }
  .vehicle { padding:20px; margin:20px 0; }
  label { display:flex; flex-wrap:wrap; gap:12px; align-items:center; border-bottom:1px solid var(--hair); padding-bottom:14px; margin-bottom:14px; }
  select { padding:8px 12px; background:var(--plate); border:1px solid var(--ink); font-size:14px; }
  @media(max-width:760px){.columns{grid-template-columns:1fr;gap:12px}.vehicle{padding:14px}}
</style>
