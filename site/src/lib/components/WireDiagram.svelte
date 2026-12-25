<script lang="ts">
  import { KINDS, layout, pinOf, pinY, type Diagram } from '../system';
  let { diagram }: { diagram: Diagram } = $props();
  const laid = $derived(layout(diagram));
  let picked = $state<number>();
  let hovered = $state<number>();
  $effect(() => { void diagram; picked = undefined; hovered = undefined; });
  const active = $derived(hovered ?? picked);
  const titleOf = (ref: string) => diagram.blocks.find((b) => b.id === pinOf(ref)[0])!.title;
  const toggle = (i: number) => (picked = picked === i ? undefined : i);
</script>

<section>
  <h3>{diagram.title}</h3>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroll plate" role="region" aria-label={`${diagram.title} çizimi`} tabindex="0">
    <svg viewBox={`0 0 ${laid.width} ${laid.height}`} style={`width:${laid.width}px`} role="img" aria-label={`${diagram.title}: bütün bağlantılar aşağıdaki tabloda`}>
      {#each laid.wires as wire (wire.index)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <g class="wire" class:dim={active !== undefined && active !== wire.index} class:on={active === wire.index}
          onclick={() => toggle(wire.index)} onpointerenter={() => hovered = wire.index} onpointerleave={() => hovered = undefined}>
          <path d={wire.d} class="hit" /><path d={wire.d} class="edge" /><path d={wire.d} class="core" stroke={KINDS[wire.kind].color} />
        </g>
      {/each}
      {#each laid.blocks as block (block.id)}
        <g transform={`translate(${block.x} ${block.y})`}>
          <rect width={block.w} height={block.h} class="box" />
          <rect width={block.w} height="42" class="head" />
          <text x="10" y="18" class="title">{block.title}</text><text x="10" y="33" class="sub">{block.sub}</text>
          {#each block.left ?? [] as pin, i}<circle cx="0" cy={pinY(i)} r="3.2" class="pin" /><text x="9" y={pinY(i) + 3.8} class="name">{pin}</text>{/each}
          {#each block.right ?? [] as pin, i}<circle cx={block.w} cy={pinY(i)} r="3.2" class="pin" /><text x={block.w - 9} y={pinY(i) + 3.8} class="name" text-anchor="end">{pin}</text>{/each}
        </g>
      {/each}
    </svg>
  </div>
  <details open={diagram.wires.length < 10}>
    <summary>{diagram.wires.length} bağlantının listesi</summary>
    <ul>
      {#each diagram.wires as [from, to, kind, note], i}
        <li><button aria-pressed={picked === i} onclick={() => toggle(i)} onpointerenter={() => hovered = i} onpointerleave={() => hovered = undefined}>
          <i style={`background:${KINDS[kind].color}`}></i>
          <span><b>{titleOf(from)}</b> <code>{pinOf(from)[1]}</code></span>
          <span><b>{titleOf(to)}</b> <code>{pinOf(to)[1]}</code></span>
          <small>{KINDS[kind].label}{note ? `. ${note}` : ''}</small>
        </button></li>
      {/each}
    </ul>
  </details>
</section>

<style>
  section { margin-top: 26px; min-width: 0; }
  h3 { font-size: 16px; margin-bottom: 10px; }
  .scroll { overflow-x: auto; padding: 18px; }
  svg { display: block; max-width: none; height: auto; margin-inline: auto; }
  .wire { cursor: pointer; transition: opacity var(--t-hover); }
  .wire path { fill: none; stroke-linejoin: round; }
  .hit { stroke: transparent; stroke-width: 9; }
  .edge { stroke: var(--ink); stroke-width: 4; }
  .core { stroke-width: 2.4; }
  .on .edge { stroke-width: 6.5; } .on .core { stroke-width: 4.5; }
  .dim { opacity: .16; }
  .box { fill: #fffdf4; stroke: var(--ink); }
  .head { fill: #f3dc8c; stroke: var(--ink); }
  .title { font-size: 13px; font-weight: 650; fill: var(--ink); }
  .sub { font-size: 11px; fill: var(--muted); }
  .name { font: 11px var(--mono); fill: var(--ink); }
  .pin { fill: var(--signal); stroke: var(--ink); }
  summary { padding: 12px 0; font-size: 13px; font-weight: 550; }
  li { border-top: 1px solid var(--hair); }
  li button { display: grid; grid-template-columns: 14px minmax(0,1fr) minmax(0,1fr) minmax(0,1.1fr); gap: 14px; align-items: center; width: 100%; padding: 9px 8px; text-align: left; font-size: 13px; }
  li button:hover, li button[aria-pressed="true"] { background: var(--plate); }
  li button[aria-pressed="true"] { box-shadow: 0 0 0 1px var(--ink); }
  li i { width: 14px; height: 14px; border: 1px solid var(--ink); }
  li b { font-weight: 550; } code { font: 12px var(--mono); color: var(--blue); white-space: nowrap; }
  small { font-size: 12px; color: var(--muted); }
  @media (max-width: 680px) {
    .scroll { padding: 12px; }
    li button { grid-template-columns: 14px 1fr; gap: 4px 12px; }
    li button > :not(i) { grid-column: 2; }
  }
</style>
