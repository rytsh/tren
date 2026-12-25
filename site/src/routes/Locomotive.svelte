<script lang="ts">
  import { router, link } from "svelte-spa-router";
  import { MODELS, modelById, modelParts, partCount, qtyOf, hasCad, hasBody } from "../lib/catalog";
  import Topbar from "../lib/components/Topbar.svelte";
  import AnatomyFigure from "../lib/components/AnatomyFigure.svelte";
  import ModelViewer from "../lib/components/ModelViewer.svelte";
  import { classicName } from '../lib/classic';
  import ClassicParts from '../lib/components/ClassicParts.svelte';
  import Footer from "../lib/components/Footer.svelte";
  const model = $derived(modelById(new URLSearchParams(router.querystring ?? "").get("model") ?? undefined));
  const parts = $derived(modelParts(model.id));
  let view = $state("Çizim");
  let lit = $state(false);
  $effect(() => { if ((!model.anatomy && view === "Anatomy") || (!model.assembly && view === "3D model")) view = "Çizim"; });
  let trailer = $state('');
  const attached = $derived(model.id === 'tender-160' && trailer ? modelById(trailer) : null);
  const consistQuery = $derived(`tren=${attached ? `bd-040:1,tender-160:1,${attached.id}:1` : model.family === "Vagon" || model.family === "Oyun" ? `bd-040:1,tender-160:1,${model.id}:2` : `${model.id}:1`}`);
</script>

<Topbar title={model.name} />
<section class="wrap page">
  <div class="head">
    <div>
      <a href="/modeller" use:link class="label back">← Modeller</a>
      <h1>{model.name}</h1>
      <p>{model.kind} · 45 mm seri</p>
    </div>
    <span class="pill proto">Dijital prototip · baskı testi bekliyor</span>
  </div>

  <div class="work">
    <div class="plate drawing">
      <span class="corner" data-at="tl">Şekil — {model.name} · {view}</span>
      <div class="corner tabs" data-at="tr">
        <div class="seg" role="group" aria-label="Model görünümü">
          {#each ["Çizim", "3D model", "Anatomy"] as v}<button class:active={view === v} aria-pressed={view === v} onclick={() => (view = v)} disabled={(v === "Anatomy" && !model.anatomy) || (v === '3D model' && !model.assembly)}>{v}</button>{/each}
        </div>
        <div class="seg"><button class:active={lit && view === "Çizim"} aria-pressed={lit} disabled={view !== "Çizim" || model.lights === "yok"} title={model.lights === "yok" ? "Bu araçta ışık yok" : view !== "Çizim" ? "Işık yalnız Çizim görünümünde açılır" : "Işıkları aç/kapat"} onclick={() => (lit = !lit)}>Işık {lit ? "açık" : "kapalı"}</button></div>
      </div>
      <div class="view" class:viewer={view === '3D model'} class:anat={view === "Anatomy"}>
        {#if view === "Çizim"}<img src={`figures/${model.image}${lit ? "-lit" : ""}.svg`} alt={model.description} width="800" height="500" />
        {:else if view === "3D model" && model.assembly}{#key model.id + trailer}<ModelViewer assembly={classicName(model)} name={model.name} trailer={attached ? classicName(attached) : ''} />{/key}
        {:else if model.anatomy}{#key model.anatomy}<AnatomyFigure id={model.anatomy} title="{model.name}: mekanizma" stageOnly />{/key}{/if}
      </div>
      <span class="corner drawing-note" data-at="bl">{view === "Çizim" ? (lit ? `Işık: ${model.lights} · temsili` : "Açıklayıcı çizim · ölçüler CAD'de") : view === '3D model' ? "Sürükle / kaydır" : model.anatomy === 'trenbus' ? 'TrenBus · enerjisiz kablo testi' : "Temsili hareket · donanım testi yok"}</span>
    </div>

    <aside class="plate specs">
      <span class="corner" data-at="tl">Künye</span>
      <p class="desc">{model.description}</p>
      {#if model.id === 'tender-160'}
        <label class="couple">Arkaya vagon bağla
          <select value={trailer} onchange={event => {trailer=event.currentTarget.value; view='3D model';}}>
            <option value="">Yalnız tender</option>
            {#each MODELS.filter(m=>m.family==='Vagon'||m.family==='Oyun') as car}<option value={car.id}>{car.name}</option>{/each}
          </select>
        </label>
        <p class="desc">Tenderin arka kulaklarına <a class="link" href="models/halka_250.stl" download>halkayı</a> Ø2 × 16 mm pimle tak. Vagonun ön <a class="link" href="models/kanca_250.stl" download>kancasını</a> alttan M3 × 12 ile sabitle. İtince halka dişin arkasına düşmeli.</p>
        <a class="arrow-link" href="/kilavuz?bolum=kuplor" use:link>Bağlantının hareketini izle</a>
      {/if}
      {#if model.anatomy === "coupler"}<p class="desc">Anatomy sekmesi 250 vagonların ortak bağlantısını (kanca, halka ve TrenBus ara kablosu) gösterir; vagonun kendi ayrıştırması henüz yok.</p>{/if}
      {#if model.anatomy === "charging-station"}<p class="desc">Anatomy sekmesi vagonun istasyonda durup şarja başlamasını gösterir. Rayların arasındaki yaylar Hat tasarla sayfasında istasyon rayında görünür.</p>{/if}
      {#if model.id === 'bd-040'}<a class="arrow-link" href="/kilavuz?bolum=buhar" use:link>Buharın nasıl çıktığını izle</a>{/if}
      {#if !model.anatomy}<p class="desc">Bu modelin Anatomy ayrıştırması henüz yok.{model.assembly ? " Çizim ve 3D CAD montajı kullanılabilir." : ""}</p>{/if}
      {#if !hasBody(model.id)}<p class="desc pending"><span class="label">Gövde CAD'i sırada</span> 3D sekmesi ve parça dosyaları ortak 250 mm şasiyi (boji, platform, kanca, halka) gösterir; gövde henüz modellenmedi, çizim açıklayıcıdır.</p>{/if}
      <dl>
        <div><dt>Uzunluk</dt><dd>{model.length} mm</dd></div>
        <div><dt>Genişlik</dt><dd>{model.width} mm</dd></div>
        <div><dt>Ray açıklığı</dt><dd>45 mm</dd></div>
        <div><dt>Standart baskı parçası</dt><dd>{partCount(model.id)}</dd></div>
      </dl>
      <ul>{#each model.notes as n}<li>{n}</li>{/each}</ul>
      <div class="bus"><span class="label">TrenBus · <span class="role" data-role={model.bus}>{model.bus}</span></span>{#each model.functions as f}<p><b>{f.name}</b> — {f.detail}</p>{/each}</div>
      <div class="cta">
        <a href={`/kilavuz?bolum=elektrik&model=${model.id}`} use:link class="arrow-link">Kablolama ve pinler</a>
        {#if hasCad(model.id)}<a href={`/parcalar?model=${model.id}`} use:link class="btn">Parça dosyaları</a>{/if}
        <a href={`/tasarla?${consistQuery}`} use:link class="btn" data-tone="paper">Hatta yerleştir</a>
      </div>
    </aside>
  </div>

  <ClassicParts {model} />
  <div class="bottom">
    <section>
      <div class="section-head"><h2>Standart montaj</h2><span class="label">{parts.length} tür</span></div>
      <ol class="plate list">
        {#each parts as p, i}
          <li><a href={`models/${p.id}.stl`} download><span class="mono i">{String(i + 1).padStart(2, "0")}</span><span class="nm">{p.name_tr}</span><span class="mono q">{qtyOf(p, model.id)}×</span><span class="label dl">STL ↓</span></a></li>
        {/each}
      </ol>
    </section>
    <section class="notes">
      <div class="section-head"><div><span class="label">Not</span><h2>Üretmeden önce</h2></div></div>
      <p>Önce tolerans kuponunu bas. Aks ve rulman ölçüleri yazıcıya göre değişebilir. Hiçbir model fiziksel olarak denenmedi.</p>
      <h3>Vagonlar arası elektrik</h3>
      <p>Önerilen 2S TrenBus hattında BAT+, CAN-H, CAN-L ve GND bulunur. Enerjiyi kes, önce mekanik bağlantıyı kur, ardından fişleri tak. Kablo çekme kuvvetini taşımaz; kanca ve boji hareketinden ayrı yönlendirilir. Konektör tipi ve kablo kesiti henüz seçilmedi.</p>
      <a href="/kilavuz?bolum=kuplor" use:link class="arrow-link">Kanca ve halka montajı</a>
    </section>
  </div>
</section>
<Footer />

<style>
  .page { padding-top: 22px; }
  .head { display: flex; justify-content: space-between; align-items: end; gap: 20px; margin-bottom: 18px; }
  .back:hover { color: var(--ink); }
  .head h1 { font-size: var(--step-head); margin-top: 8px; }
  .head p { color: var(--muted); font-size: 13px; margin-top: 2px; }
  .work { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 16px; }
  .drawing { display: grid; }
  .tabs { padding: 6px; }
  .view { display: grid; place-items: center; min-height: 420px; padding: 44px 24px 36px; }
  .view.anat { place-items: stretch; min-height: 520px; padding: 44px 8px 30px; }
  .view > img { width: 100%; max-height: 480px; object-fit: contain; }
  .view > img { height:auto; }
  .tabs .seg { flex-wrap:wrap; }
  .tabs { flex-wrap: wrap; }
  @media (max-width: 1200px) { .drawing > .corner[data-at="tl"] { display:none; } }
  .view :global(.figure) { width: 100%; }
  .view.viewer { place-items: stretch; padding: 0; }
  .view :global(.mv) { min-height: 520px; }
  .specs { padding: 38px 18px 18px; display: flex; flex-direction: column; gap: 14px; }
  .desc { font-size: 13px; color: var(--muted); }
  .couple { display:grid; gap:6px; font-size:14px; font-weight:600; }
  .couple select { padding:9px; font:inherit; border:1px solid var(--hair-strong); background:var(--plate); }
  dl { display: grid; border-top: 1px solid var(--hair); }
  dl > div { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px; }
  dt { color: var(--muted); }
  dd { font-family: var(--mono); font-size: 12px; }
  ul { display: grid; gap: 6px; font-size: 13px; }
  li::marker { content: none; }
  ul li { padding-left: 14px; position: relative; }
  ul li::before { content: ""; position: absolute; left: 0; top: .6em; width: 6px; height: 1px; background: var(--red); }
  .cta { display: grid; gap: 8px; margin-top: auto; }
  .pending { background: #fbf5e8; padding: 8px 10px; box-shadow: 0 0 0 1px #dcc59b; }
  .bus { display: grid; gap: 4px; border-top: 1px solid var(--hair); padding-top: 10px; }
  .bus p { font-size: 12.5px; color: var(--muted); }
  .bus b { color: var(--ink); font-weight: 550; }
  .role { padding: 1px 5px; box-shadow: 0 0 0 1px var(--hair-strong); color: var(--ink); }
  .role[data-role="besler"] { background: var(--signal); }
  .tabs { display: flex; gap: 6px; }
  .bottom { display: grid; grid-template-columns: 1.3fr 1fr; gap: 40px; margin-top: 40px; }
  .list li a { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto auto; gap: 12px; align-items: center; min-height: 40px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); font-size: 13px; transition: background-color var(--t-hover); }
  .list li:last-child a { border-bottom: 0; }
  .list li a:hover { background: #fff; }
  .list li a:hover .dl { color: var(--blue); }
  .i { font-size: 10.5px; color: #998d6a; }
  .q { font-size: 12px; }
  .notes p { color: var(--muted); font-size: 13px; max-width: 62ch; }
  .notes h3 { margin: 20px 0 6px; font-size: 14px; }
  .notes .arrow-link { margin-top: 12px; }
  @media (max-width: 1000px) { .work { grid-template-columns: 1fr; } .cta { grid-template-columns: 1fr 1fr; } .bottom { grid-template-columns: 1fr; gap: 28px; } }
  @media (max-width: 680px) {
    .head { flex-direction: column; align-items: start; gap: 10px; }
    .tabs { position: static !important; padding: 34px 8px 0; }
    .drawing > .corner[data-at="tl"] { display: none; }
    .view { min-height: 240px; padding: 14px 6px 34px; }
    .view.viewer { padding: 0; }
    .view :global(.mv) { min-height: 340px; }
    .view.anat { min-height: 0; height: 300px; padding: 8px 4px 30px; }
    .cta { grid-template-columns: 1fr; }
  }
</style>
