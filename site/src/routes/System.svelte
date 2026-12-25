<script lang="ts">
  import { link, replace, router } from 'svelte-spa-router';
  import Topbar from '../lib/components/Topbar.svelte';
  import Footer from '../lib/components/Footer.svelte';
  import WireDiagram from '../lib/components/WireDiagram.svelte';
  import { KINDS, NODES, OPEN, TRAIN, type Kind, type NodeId } from '../lib/system';

  const asked = $derived(new URLSearchParams(router.querystring ?? '').get('arac'));
  const node = $derived(NODES.find((n) => n.id === asked) ?? NODES.find((n) => n.id === 'bd-040')!);
  const pick = (id: NodeId) => replace(`/sistem?arac=${id}`);
  const key = (event: KeyboardEvent, id: NodeId) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(id); } };

  const STEP = 168, LEFT = 8, WIDTH = LEFT * 2 + STEP * TRAIN.length;
  const mid = (i: number) => LEFT + STEP * (i + .5);
  const at = (id: NodeId) => mid(TRAIN.findIndex((n) => n.id === id));
  const loco = at('bd-040'), tender = at('tender-160'), camera = at('gozlem-250');
  const damar: Kind[] = ['bat', 'canh', 'canl', 'gnd'];
  // Lokomotif sağda; dar ekranda harita onunla açılır.
  const toLoco = (el: HTMLElement) => { el.scrollLeft = el.scrollWidth; };
</script>

<Topbar title="Bağlantı haritası" />
<main class="wrap">
  <h1 class="page-title">Bağlantı haritası</h1>
  <p class="page-lead">Bir araca veya saha kartına dokun. İçindeki parçaları ve her ucun nereye bağlandığını gör.</p>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="map plate" role="region" aria-label="Trenin genel bağlantısı" tabindex="0" use:toLoco>
    <svg viewBox={`0 0 ${WIDTH} 404`}>
      <path class="wifi" d={`M${camera} 126V10H${loco}V24`} />
      <path class="wifi" d={`M${loco - 170} 56H${loco - 74}`} />
      <path class="wifi" d={`M${loco} 88V126`} />
      <text x={camera + 12} y="28" class="tag">Kamera görüntüsü, Wi-Fi</text>

      <g role="button" tabindex="0" aria-pressed={node.id === 'saha'} aria-label="Saha kartı" class="node" onclick={() => pick('saha')} onkeydown={(e) => key(e, 'saha')}>
        <rect x={loco - 330} y="24" width="160" height="64" class="card" />
        <text x={loco - 318} y="49" class="name">Saha kartı</text><text x={loco - 318} y="68" class="role">Makas, sinyal, bariyer</text>
      </g>
      <rect x={loco - 74} y="24" width="148" height="64" class="card hub" />
      <text x={loco} y="49" class="name" text-anchor="middle">Tren-45 Wi-Fi</text><text x={loco} y="68" class="role" text-anchor="middle">Telefon: 192.168.4.1</text>

      {#each TRAIN as car, i (car.id)}
        <g role="button" tabindex="0" aria-pressed={node.id === car.id} aria-label={car.name} class="node" onclick={() => pick(car.id)} onkeydown={(e) => key(e, car.id)}>
          <rect x={mid(i) - 78} y="126" width="156" height="162" class="card" />
          <image href={`figures/${car.image}.svg`} x={mid(i) - 72} y="130" width="144" height="92" />
          <text x={mid(i)} y="246" class="name" text-anchor="middle">{car.name}</text>
          <text x={mid(i)} y="264" class="role" text-anchor="middle">{car.role}</text>
          <text x={mid(i)} y="280" class="tag" text-anchor="middle">{car.state === 'planlandı' ? 'planlandı' : car.bus}</text>
        </g>
      {/each}

      {#each damar as kind, k}
        {@const y = 312 + k * 9}{@const end = kind === 'bat' || kind === 'gnd' ? tender : loco}
        <path class="edge" d={`M${camera} ${y}H${end}`} /><path class="core" stroke={KINDS[kind].color} d={`M${camera} ${y}H${end}`} />
      {/each}
      {#each TRAIN as car, i (car.id)}
        <path class="drop" d={`M${mid(i)} 288V304`} /><rect x={mid(i) - 25} y="304" width="50" height="43" class="plug" />
        <text x={mid(i)} y="330" class="tag" text-anchor="middle">{car.id === 'bd-040' || car.id === 'gozlem-250' ? '120 Ω' : 'R3'}</text>
      {/each}
      <text x={camera + 34} y="362" class="tag">TrenBus: vagonlarda dört damar, lokomotife yalnız CAN</text>

      {#each [['bat', 374], ['gnd', 386]] as [kind, y]}
        <path class="edge thick" d={`M${tender} ${y}H${loco}`} /><path class="core thick" stroke={KINDS[kind as Kind].color} d={`M${tender} ${y}H${loco}`} />
      {/each}
      {#each [tender, loco] as x}<rect x={x - 25} y="366" width="50" height="28" class="plug" /><text {x} y="384" class="tag" text-anchor="middle">çekiş</text>{/each}
    </svg>
  </div>
  <ul class="legend">
    {#each Object.values(KINDS) as kind}<li><i style={`background:${kind.color}`}></i>{kind.label}</li>{/each}
    <li><i class="air"></i>Wi-Fi</li>
  </ul>

  <section class="detail" aria-live="polite">
    <div class="intro">
      <div>
        <h2>{node.name}</h2>
        <p>{node.role}. {node.bus.startsWith('CAN') ? `${node.bus} numarasıyla` : node.bus === 'yönetici' ? 'CAN hattının yöneticisi olarak' : node.bus === 'geçiş' ? 'Hattı yalnız geçirerek' : 'Wi-Fi ile'} trene bağlanır.</p>
        <ul class="notes">{#each node.notes as note}<li>{note}</li>{/each}</ul>
        {#if node.target}<p>Yazılımı: <code>pio run -e {node.target} -t upload</code></p>{/if}
      </div>
      <div><h3>İçine takılanlar</h3><ul class="parts">{#each node.parts as part}<li>{part}</li>{/each}</ul></div>
    </div>
    {#each node.diagrams as diagram (node.id + diagram.title)}<WireDiagram {diagram} />{/each}
  </section>

  <section class="open">
    <h2>Birlikte karar vereceklerimiz</h2>
    <p>Bu harita kağıt üzerindeki tasarımdır. Hiçbir bağlantı gerçek donanımda denenmedi.</p>
    <dl>{#each OPEN as [name, text]}<div><dt>{name}</dt><dd>{text}</dd></div>{/each}</dl>
    <a class="arrow-link" href="/kilavuz?bolum=elektrik" use:link>Kablo yapımı ve ölçüm adımları</a>
  </section>
</main>
<Footer />

<style>
  main { padding-block: 26px 52px; }
  .map { overflow-x: auto; margin-top: 22px; padding: 10px; }
  .map svg { display: block; width: 100%; min-width: 1120px; height: auto; }
  .card { fill: #fffdf4; stroke: var(--hair-strong); }
  .hub { fill: #f3dc8c; stroke: var(--ink); }
  .node { cursor: pointer; outline: none; }
  .node:hover .card { stroke: var(--ink); }
  .node[aria-pressed="true"] .card { fill: #f8e7ab; stroke: var(--ink); stroke-width: 2.5; }
  .node:focus-visible .card { stroke: var(--blue); stroke-width: 3; }
  .name { font-size: 14px; font-weight: 650; fill: var(--ink); }
  .role { font-size: 12px; fill: var(--muted); }
  .tag { font: 11px var(--mono); fill: var(--muted); }
  .wifi { fill: none; stroke: var(--blue); stroke-width: 2; stroke-dasharray: 3 6; stroke-linecap: round; }
  .edge { stroke: var(--ink); stroke-width: 5; } .core { stroke-width: 3.2; }
  .edge.thick { stroke-width: 8; } .core.thick { stroke-width: 5.6; }
  .drop { stroke: var(--ink); stroke-width: 2; }
  .plug { fill: #fffdf4; stroke: var(--ink); }
  .legend { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 14px; font-size: 12px; color: var(--muted); }
  .legend li { display: flex; align-items: center; gap: 7px; }
  .legend i { width: 18px; height: 6px; border: 1px solid var(--ink); }
  .legend .air { height: 0; border: 0; border-top: 2px dashed var(--blue); }
  .detail { margin-top: 34px; padding-top: 26px; border-top: 1px solid var(--hair); }
  .intro { display: grid; grid-template-columns: minmax(0,1.5fr) minmax(0,1fr); gap: 20px 48px; }
  h2 { font-size: 21px; } h3 { font-size: 16px; }
  p, .notes, dd { color: var(--muted); font-size: 14px; line-height: 1.6; max-width: 68ch; }
  p { margin-block: 8px; }
  .notes { list-style: disc; padding-left: 18px; }
  .parts { margin-top: 8px; font-size: 14px; } .parts li { padding: 6px 0; border-bottom: 1px solid var(--hair); }
  code { font: 12.5px var(--mono); color: var(--ink); overflow-wrap: anywhere; }
  .open { margin-top: 44px; padding-top: 26px; border-top: 1px solid var(--hair); }
  dl { margin-block: 14px 20px; } dl div { display: grid; grid-template-columns: 200px 1fr; gap: 4px 24px; padding: 11px 0; border-bottom: 1px solid var(--hair); }
  dt { font-size: 14px; font-weight: 600; }
  @media (max-width: 760px) { .intro, dl div { grid-template-columns: minmax(0,1fr); } }
</style>
