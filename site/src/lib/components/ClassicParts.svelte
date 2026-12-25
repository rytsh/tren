<script lang="ts">
  import type { Model } from '../catalog';
  import { classic } from '../classic';
  let { model }: { model: Model } = $props();
  const kit = $derived(classic[model.id]);
</script>

<section class="kit">
  <div>
    <h2>Klasik seri · {model.name}</h2>
    <p>{kit.note}</p>
    <p>Kaplamaları standart gövdeye ekle. Klasik tekerlek ve gövde dosyaları standart karşılıklarının yerine geçer. Diğer parçaları standart listeden seç.</p>
    <p><strong>X2D · 0,4 mm nozul</strong> — İki renkli kaplamaları düz yatır. İlk katman dahil 0,20 mm ile bas, 7. katmanda renk değiştir.</p>
    <h3>Toplu baskı tablaları</h3>
    <p>Bu dosyalar tekil süslerin kopyalarını içerir. Aynı parçaları iki kez basma.</p>
    {#each kit.plates as [file, name]}<a class="arrow-link" href={`models/klasik/${file}.stl`} download>{name} · STL ↓</a>{/each}
  </div>
  <div>
    <h3>Tekil parçalar</h3>
    <ul class="plate">
      {#each kit.parts as [file,name,count]}
        <li><a href={`models/klasik/${file}.stl`} download><span>{name}</span><span class="mono">{count}×</span><strong>STL ↓</strong></a></li>
      {/each}
    </ul>
  </div>
</section>

<style>
  .kit { margin-top: 36px; display:grid; grid-template-columns: 1fr 1.15fr; gap:40px; border-bottom:1px solid var(--hair); padding-bottom:32px; }
  h3 { font-size:15px; margin-bottom:10px; }
  p { color:var(--muted); font-size:14px; max-width:60ch; margin:10px 0 16px; }
  .arrow-link { display:block; width:fit-content; padding:6px 0; }
  li { list-style:none; }
  li a { display:grid; grid-template-columns:1fr auto auto; align-items:center; gap:16px; padding:10px 14px; font-size:14px; }
  li + li { border-top:1px solid var(--hair); }
  li a:hover { background:white; }
  li strong { font: 12px var(--mono); }
  @media (max-width:800px) { .kit { grid-template-columns:1fr; gap:20px; } }
</style>
