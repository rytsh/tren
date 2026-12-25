<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { router, replace } from "svelte-spa-router";
  import { TrackScene } from "../lib/scene";
  import { KIND_LABEL, LIFT_MAX, LIFT_MIN, LIFT_STEP, LONG_BRIDGE, PRESETS, YARDS, bounds, decode, encode, endOf, isCurve, isTurnout, layToward, overlaps, partner, portsOf, totalLength, type Piece, type PieceKind, type Pose } from "../lib/track";
  import { MAX_PIECES, bridgeRuns, chainOf, closeFrom, fromLegacy, graphOf, join, joining, newId, readLayout, weld, weldToLine, writeLayout, type Port, type Weld } from "../lib/layout";
  import { billOf, filament, tr, tr0, type Consist } from "../lib/bom";
  import { MODELS } from "../lib/catalog";
  import Topbar from "../lib/components/Topbar.svelte";
  import Footer from "../lib/components/Footer.svelte";

  type Plan = { pieces: Piece[]; diverge: Set<number> };
  const HOME: Pose = { x: 0, y: 0, heading: 0 };
  const AUTO = "tren-layout-auto", LONG = 6000;
  const yards: Record<string, string> = { depot: "6BSLLITSD", twin: "2ASRRSD.7BSLLIGTK" };
  const presetPlan = (id: string): Plan => {
    if (id === "yard") return yardPlan();
    const ready = YARDS.find((y) => y.id === id);
    if (ready) return readLayout(ready.text);
    const p = PRESETS.find((x) => x.id === (Object.hasOwn(yards, id) ? "long" : id)) ?? PRESETS[1];
    return fromLegacy(p.kinds, yards[id] ?? "");
  };
  /** Art arda makaslarla dört yollu park alanı; yollar 201 mm aralıklı. */
  function yardPlan(): Plan {
    const pieces = chainOf(["station", "straight"], HOME);
    let at = portsOf(pieces.at(-1)!)[1];
    for (let i = 0; i < 3; i++) {
      const [points] = chainOf(["turnoutLeft"], at), exits = portsOf(points);
      const siding = chainOf([...Array(8 - 3 * i).fill("straight"), i ? "signal" : "bridge", "straight"] as PieceKind[], exits[1]).map((p) => (p.kind === "bridge" ? { ...p, lift: 120 } : p));
      const climb = chainOf(["curveRight", "curveRight"], exits[2]);
      pieces.push(points, ...siding, ...climb);
      at = portsOf(climb[1])[1];
    }
    pieces.push(...chainOf(["straight", "straight", "shed"], at));
    return { pieces, diverge: new Set() };
  }
  const readAuto = () => { try { return localStorage.getItem(AUTO) ?? ""; } catch { return ""; } };
  const initialQuery = new URLSearchParams(router.querystring ?? "");
  const planOf = (q: URLSearchParams): Plan => {
    const h = q.get("h"), k = q.get("k");
    if (h !== null) return readLayout(h === "kayit" ? readAuto() : h);
    if (k !== null) return fromLegacy(decode(k), q.get("makas") ?? "");
    return presetPlan(q.get("hat") ?? "");
  };

  const first = planOf(initialQuery);
  let pieces = $state.raw<Piece[]>(first.pieces);
  let diverge = $state.raw(first.diverge);
  let selected = $state<number | null>(null);
  let chosen = $state.raw<{ piece: number; end: number } | null>(null);
  let placing = $state(false);
  let hover = $state<PieceKind | null>(null);
  let inside = $state(false);
  let top = $state(false);
  let puffing = $state(true);
  let past = $state.raw<Plan[]>([]);
  let future = $state.raw<Plan[]>([]);

  const MAX: Record<string, number> = { "bd-040": 4, "tender-160": 4 };
  const maxOf = (id: string) => MAX[id] ?? 8;
  const clamp = (id: string, v: unknown) => Math.min(maxOf(id), Math.max(0, Math.round(Number(v)) || 0));
  const decodeConsist = (q: URLSearchParams): Consist => {
    const tren = q.get("tren");
    if (tren) return Object.fromEntries(MODELS.map((m) => [m.id, clamp(m.id, tren.split(",").find((p) => p.startsWith(m.id + ":"))?.split(":")[1])]));
    // eski bağlantılar: l / t / c
    return Object.fromEntries(MODELS.map((m) => [m.id, m.id === "bd-040" ? clamp(m.id, q.get("l") ?? 1) : m.id === "tender-160" ? clamp(m.id, q.get("t") ?? 1) : m.id === "yolcu-250" ? clamp(m.id, q.get("c") ?? 2) : 0]));
  };
  const encodeConsist = (c: Consist) => MODELS.filter((m) => c[m.id]).map((m) => `${m.id}:${c[m.id]}`).join(",");
  let consist = $state<Consist>(decodeConsist(initialQuery));
  let speed = $state(0.35);
  let running = $state(true);
  let canvas: HTMLCanvasElement;
  let scene = $state.raw<TrackScene | null>(null);
  let webgl = $state(true);
  let copied = $state(false);
  let notice = $state("");

  const graph = $derived(graphOf(pieces));
  const clash = $derived(overlaps(pieces));
  const port = $derived(graph.open.find((o) => o.piece === chosen?.piece && o.end === chosen.end) ?? graph.open.filter((o) => o.end > 0).at(-1) ?? graph.open.at(-1) ?? null);
  const picked = $derived(selected === null ? null : graph.byId.get(selected) ?? null);
  const box = $derived(bounds(pieces));
  const length = $derived(totalLength(pieces));
  const turnouts = $derived(pieces.filter((p) => isTurnout(p.kind)).length);
  const bom = $derived(billOf(pieces, consist));
  const fil = $derived(filament(bom));
  const stations = $derived(pieces.filter((p) => p.kind === "station").length);

  onMount(() => {
    try {
      scene = new TrackScene({ canvas, onPick: pick, onLay: lay, onPort: (p) => { chosen = p; selected = null; notice = ""; }, onGround: place, onTrail: (id, on) => { if (diverge.has(id) !== on) diverge = flipped(id); } });
      scene.setPoints(diverge);
      scene.setPieces(pieces, selected, graph, clash);
      scene.frameAll();
    } catch {
      webgl = false;
    }
    return () => scene?.dispose();
  });

  $effect(() => { scene?.setPoints(diverge); });
  $effect(() => { scene?.setPieces(pieces, selected, graph, clash); });
  $effect(() => { scene?.setPorts(graph.open, selected === null ? port : null, hover ?? "straight"); });
  $effect(() => { if (scene) { scene.speed = speed; scene.running = running; scene.puffing = puffing; } });
  $effect(() => { scene?.setConsist(MODELS.flatMap((m) => Array(consist[m.id] ?? 0).fill(m.id))); });
  // Adres yalnız düzen değişince yazılır; sayfadan ayrılırken router değişimi tasarlayıcıya geri döndürmemeli.
  $effect(() => {
    const text = writeLayout(pieces, diverge), tren = encodeConsist(consist);
    const timer = setTimeout(() => untrack(() => {
      if (!location.hash.startsWith("#/tasarla")) return;
      try { localStorage.setItem(AUTO, text); } catch { /* özel pencere */ }
      const next = new URLSearchParams({ h: text.length > LONG ? "kayit" : text, tren }).toString();
      written = next;
      if (location.hash !== `#/tasarla?${next}`) replace(`/tasarla?${next}`);
    }), 120);
    return () => clearTimeout(timer);
  });

  let written = "";
  /** Sayfa açıkken başka bir hat bağlantısı açılırsa onu yükler. */
  function onHash() {
    const [path, query = ""] = location.hash.split("?");
    if (path !== "#/tasarla" || query === written || !/(^|&)(h|k|hat)=/.test(query)) return;
    const q = new URLSearchParams(query), plan = planOf(q);
    mark();
    pieces = plan.pieces; diverge = plan.diverge; selected = null; chosen = null;
    if (q.has("tren")) consist = decodeConsist(q);
    requestAnimationFrame(() => scene?.frameAll());
  }
  function mark(before: Plan = { pieces, diverge }) { past = [...past.slice(-99), before]; future = []; notice = ""; }
  function apply(plan: Plan) { selected = null; pieces = plan.pieces; diverge = plan.diverge; notice = ""; }
  function undo() { const last = past.at(-1); if (!last) return; future = [...future, { pieces, diverge }]; past = past.slice(0, -1); apply(last); }
  function redo() { const next = future.at(-1); if (!next) return; past = [...past, { pieces, diverge }]; future = future.slice(0, -1); apply(next); }
  const full = (extra: number) => { if (pieces.length + extra <= MAX_PIECES) return false; notice = `Tarayıcı en fazla ${tr0.format(MAX_PIECES)} parçayı çizebiliyor.`; return true; };

  const flipped = (id: number) => { const next = new Set(diverge); if (!next.delete(id)) next.add(id); return next; };
  function toggle(id: number) { diverge = flipped(id); }
  function pick(id: number | null) {
    selected = id; notice = "";
    if (id !== null) placing = false;
    if (id !== null && isTurnout(graph.byId.get(id)!.kind)) toggle(id);
  }
  function place(at: { x: number; y: number }) {
    if (!placing || full(1)) return;
    mark();
    const [piece] = chainOf(["straight"], { ...at, heading: 0 });
    pieces = [...pieces, piece];
    chosen = { piece: piece.id, end: 1 };
    placing = false;
  }

  const plain = (p: Piece | null | undefined) => !!p && !isCurve(p.kind) && !isTurnout(p.kind) && p.size === undefined;
  /** Seçili düz rayın yanında, ortak çizgide ikinci düz ray. */
  function pair(p: Piece): [Piece, Piece] | null {
    const [back, ahead] = graph.links.get(p.id)!;
    const next = ahead?.end === 0 ? graph.byId.get(ahead.piece) : null, prev = back?.end === 1 ? graph.byId.get(back.piece) : null;
    if (next?.kind === "straight" && plain(next)) return [p, next];
    if (prev?.kind === "straight" && plain(prev)) return [prev, p];
    return null;
  }
  function attach(added: Piece[]) {
    pieces = [...pieces, ...added];
    const last = added.at(-1)!;
    chosen = { piece: last.id, end: isTurnout(last.kind) && graphOf(pieces).links.get(last.id)![1] ? 0 : 1 };
    selected = null;
    requestAnimationFrame(() => scene?.reveal(portsOf(last)[chosen!.end]));
  }
  let lift = $state<number | undefined>(120);
  const fresh = (p: Piece): Piece => (p.kind === "bridge" ? { ...p, lift } : p);
  const span = $derived(picked?.kind === "bridge" ? (bridgeRuns(graph).find((r) => r.some((p) => p.id === picked.id)) ?? [picked]) : []);
  /** Bitişik köprüler birlikte değişir; yükseklikleri hep aynı kalır. */
  function setLift(value: number | undefined, first = true) {
    if (!span.length) return;
    const ids = new Set(span.map((p) => p.id));
    lift = value;
    if (first) mark();
    pieces = pieces.map((p) => (ids.has(p.id) ? { ...p, lift: value } : p));
  }
  function add(kind: PieceKind) {
    if (kind === "bridge" && port) { const near = graph.byId.get(port.piece)!; if (near.kind === "bridge") lift = near.lift; }
    if (full(1)) return;
    if (picked) {
      if (isTurnout(kind)) {
        const two = plain(picked) ? pair(picked) : null;
        if (two) { fork(two, kind); return; }
      } else if (plain(picked) && !isCurve(kind)) { swap(picked, kind); return; }
      notice = isTurnout(kind) ? "Makas iki düz rayın yerine geçer. Yan yana iki düz ray olan bir yer seç." : "Bu rayın yerine konamaz. Seçimi bırakıp açık bir uca ekle.";
      return;
    }
    if (port) { mark(); attach(chainOf([kind], port.pose).map(fresh)); hint(); return; }
    if (!pieces.length) { mark(); attach(chainOf([kind], HOME).map(fresh)); return; }
    // Açık uç yok: bütün hatlar kapalı.
    if (isTurnout(kind)) {
      const spot = pieces.find((p) => p.kind === "straight" && plain(p) && pair(p));
      if (spot) { fork(pair(spot)!, kind); return; }
      notice = "Makas için yan yana iki düz ray gerekiyor. Önce hatta düz ray ekle.";
    } else if (kind === "straight") stretch();
    else if (!isCurve(kind)) {
      const spot = pieces.find((p) => p.kind === "straight" && plain(p));
      if (spot) { swap(spot, kind); notice = `${KIND_LABEL[kind]}, bir düz rayın yerine kondu.`; }
      else notice = "Yerine konacak düz ray yok.";
    } else notice = "Açık uç yok. Bir rayı sil, makas ekle veya “Yeni hat” ile boş bir yerden başla.";
  }
  function swap(old: Piece, kind: PieceKind) {
    mark();
    pieces = pieces.map((p) => (p.id === old.id ? fresh({ ...p, kind, size: undefined, lift: undefined }) : p));
    selected = kind === "bridge" ? old.id : null;
  }
  function fork([a, b]: [Piece, Piece], kind: PieceKind) {
    mark();
    const points: Piece = { id: newId(), kind, start: a.start };
    pieces = pieces.filter((p) => p !== b).map((p) => (p === a ? points : p));
    diverge = new Set(diverge).add(points.id);
    chosen = { piece: points.id, end: 2 };
    selected = null;
    notice = "Makas eklendi. Ayrılan uçtan döşemeye devam et.";
  }
  function merge(kind: "turnoutLeft" | "turnoutRight") {
    if (!port || full(1)) return;
    mark();
    attach([joining(kind, port.pose)]);
  }
  /** Makassız tek halkada düz ray, karşı kenardaki eşiyle birlikte eklenir. */
  function stretch() {
    if (graph.groups > 1 || turnouts || pieces.some((p) => p.size !== undefined)) { notice = "Uzatmak istediğin yerde bir rayı silip iki ucu yeniden bağla."; return; }
    if (full(2)) return;
    const order = [pieces[0]];
    while (order.length < pieces.length) order.push(graph.byId.get(graph.links.get(order.at(-1)!.id)![1]!.piece)!);
    const kinds = order.map((p) => p.kind), twin = partner(kinds, kinds.length);
    if (twin === null) { notice = "Bu hat böyle uzatılamıyor."; return; }
    mark();
    kinds.push("straight");
    kinds.splice(twin, 0, "straight");
    pieces = chainOf(kinds, order[0].start);
    notice = "Karşı kenara da bir düz ray eklendi, hat kapalı kaldı.";
  }
  function remove() {
    const target = picked ?? (port ? graph.byId.get(port.piece)! : pieces.at(-1));
    if (!target) return;
    mark();
    const near = graph.links.get(target.id)!.find((l) => l);
    pieces = pieces.filter((p) => p.id !== target.id);
    if (diverge.has(target.id)) diverge = flipped(target.id);
    chosen = near ?? null;
    selected = null;
  }
  const mateOf = (p: Port) => graph.open.filter((o) => !(o.piece === p.piece && o.end === p.end)).map((o) => ({ o, d: Math.hypot(o.pose.x - p.pose.x, o.pose.y - p.pose.y) })).sort((a, b) => a.d - b.d)[0];
  /** Ucun yanından geçen, kendi hattının son rayları olmayan düz ray. */
  function lineNear(p: Port, reach: number) {
    const own = new Set([p.piece]);
    for (let link = graph.links.get(p.piece)![1 - p.end], n = 0; link && n < 3; link = graph.links.get(link.piece)![1 - link.end] ?? null, n++) own.add(link.piece);
    return pieces.some((q) => q.kind === "straight" && !own.has(q.id) && Math.hypot(q.start.x - p.pose.x, q.start.y - p.pose.y) < reach);
  }
  function hint() {
    requestAnimationFrame(() => { if (port && !notice && ((mateOf(port)?.d ?? 1e9) < 160 || lineNear(port, 180))) notice = "Bu uç başka bir hatta çok yakın. “Uçları bağla” aradaki farkı kapatır."; });
  }
  function useWeld(found: Weld) {
    pieces = found.pieces; selected = null; chosen = null;
    const kept = new Set(found.pieces.map((p) => p.id));
    diverge = new Set([...diverge].filter((id) => kept.has(id)));
    notice = `${found.turnout ? "Yanındaki hatta makas açıldı ve uç bağlandı." : "Uçlar birleşti."}${found.removed ? ` Farkı kapatmak için ${found.removed} ray değişti.` : ""}${found.custom ? ` ${found.custom} ray ölçüye göre basılacak.` : ""}`;
  }
  /** Yan yana duran ama oturmayan ilk uç çifti; seçili uç uzaktaysa önce bunlar kapanır. */
  function nearPair(): [Port, Port] | null {
    let best: { pair: [Port, Port]; d: number } | null = null;
    for (const a of graph.open) { const m = mateOf(a); if (m && m.d < 160 && Math.cos(m.o.pose.heading - a.pose.heading) < 0 && (!best || m.d < best.d)) best = { pair: [a, m.o], d: m.d }; }
    return best?.pair ?? null;
  }
  function closeLoop() {
    if (!port) return;
    const mate = mateOf(port), pair = graph.open.length < 400 && !(mate && mate.d < 160) ? nearPair() : null;
    if (pair) { const found = weld(pieces, ...pair); if (found) { mark(); useWeld(found); return; } }
    const beside = lineNear(port, 450);
    // Yakın uç varsa önce o; yoksa yanından geçen hatta makas aç.
    const patch = mate && mate.d < 700 ? weld(pieces, port, mate.o) : beside ? weldToLine(pieces, port) : null;
    if (patch) { mark(); useWeld(patch); requestAnimationFrame(() => scene?.frameAll()); return; }
    const found = closeFrom(pieces, port);
    if (!found) { const line = weldToLine(pieces, port, 1500); if (line) { mark(); useWeld(line); return; } }
    if (!found) { notice = graph.open.length < 2 ? "Bağlanacak ikinci bir açık uç yok." : "Bu iki uç arasında yol bulunamadı. Uçları biraz uzaklaştırıp yeniden dene."; return; }
    if (full(found.pieces.length)) return;
    mark();
    pieces = [...pieces, ...found.pieces];
    selected = null;
    notice = `${found.pieces.length} ray eklendi, uçlar birleşti.${found.custom ? ` ${found.custom} tanesi ölçüye göre basılacak.` : ""}${found.clean ? "" : " Kırmızı raylar üst üste geliyor."}`;
    requestAnimationFrame(() => scene?.frameAll());
  }

  let draft: { before: Plan; base: Piece[]; line: PieceKind[]; start: Pose; made: Piece[]; moved: boolean } | null = null;
  function lay(phase: "start" | "move" | "end", at: { x: number; y: number }, from: Port) {
    if (phase === "start") {
      chosen = from; selected = null; placing = false;
      // Uçtan geriye doğru sökülebilir standart raylar; geri çekince toplanır.
      const line: PieceKind[] = [], taken = new Set<number>();
      let end = from.end, id = from.piece, start = from.pose;
      for (;;) {
        const p = graph.byId.get(id)!;
        if (p.size !== undefined || !(p.kind === "straight" || isCurve(p.kind)) || taken.has(id) || taken.size >= pieces.length - 1) break;
        taken.add(id);
        line.unshift(end === 1 || p.kind === "straight" ? p.kind : p.kind === "curveLeft" ? "curveRight" : "curveLeft");
        const inner = portsOf(p)[1 - end];
        start = { ...inner, heading: inner.heading + Math.PI };
        const link = graph.links.get(id)![1 - end];
        if (!link) break;
        id = link.piece; end = link.end;
        if (isTurnout(graph.byId.get(id)!.kind)) break;
      }
      draft = { before: { pieces, diverge }, base: pieces.filter((p) => !taken.has(p.id)), line, start, made: [], moved: false };
      return;
    }
    if (!draft) return;
    if (phase === "move") {
      const line = layToward(draft.line, 0, draft.start, at).slice(0, MAX_PIECES - draft.base.length);
      if (!draft.moved && encode(line) === encode(draft.line)) return;
      if (!line.length) return;
      draft.moved = true;
      // Değişmeyen baştaki raylar kimliğini korur, yalnız uç yeniden çizilir.
      let same = 0;
      while (same < draft.made.length && same < line.length && draft.made[same].kind === line[same]) same++;
      const kept = draft.made.slice(0, same);
      draft.made = [...kept, ...chainOf(line.slice(same), same ? portsOf(kept.at(-1)!)[1] : draft.start)];
      draft.line = line;
      pieces = [...draft.base, ...draft.made];
      chosen = { piece: draft.made.at(-1)!.id, end: 1 };
      return;
    }
    const { before, base, made, moved, start } = draft;
    draft = null;
    if (!moved) return;
    mark(before);
    const mates = graphOf(pieces).open.filter((o) => !(o.piece === made.at(-1)!.id && o.end === 1)).map((o) => ({ o, d: Math.hypot(o.pose.x - at.x, o.pose.y - at.y) })).filter((m) => m.d < 150).sort((a, b) => a.d - b.d);
    if (made.length < 1) return;
    if (!mates.length) {
      const tip: Port = { piece: made.at(-1)!.id, end: 1, pose: portsOf(made.at(-1)!)[1] };
      const line = lineNear(tip, 170) ? weldToLine(pieces, tip, 450) : null;
      if (line) useWeld(line);
      return;
    }
    let best: { pieces: Piece[]; cost: number; custom: number } | null = null;
    for (let cut = 0; cut <= Math.min(9, made.length); cut++) {
      const kept = made.slice(0, made.length - cut), all = [...base, ...kept];
      if (!all.some((p) => p.id === mates[0].o.piece)) continue;
      const found = join(all, kept.length ? portsOf(kept.at(-1)!)[1] : start, mates[0].o.pose);
      if (!found?.clean || found.pieces.length > cut + 9) continue;
      const cost = found.custom * 6 + found.pieces.length + cut * .5;
      if (!best || cost < best.cost) best = { pieces: [...all, ...found.pieces], cost, custom: found.custom };
    }
    const other = best ? null : weld(pieces, { piece: made.at(-1)!.id, end: 1, pose: portsOf(made.at(-1)!)[1] }, mates[0].o);
    if (other) useWeld(other);
    else if (best) { pieces = best.pieces; notice = `Uçlar birleşti.${best.custom ? ` ${best.custom} ray ölçüye göre basılacak.` : ""}`; }
    else notice = "Buradan temiz bir birleşme çıkmadı. “Uçları bağla” daha geniş bir yol arar.";
  }

  function load(id: string) {
    mark();
    const plan = presetPlan(id);
    pieces = plan.pieces; diverge = plan.diverge; selected = null; chosen = null;
    scene?.restart();
    requestAnimationFrame(() => scene?.frameAll());
  }
  function clear() {
    mark();
    pieces = []; diverge = new Set(); selected = null; chosen = null;
    requestAnimationFrame(() => scene?.frameAll());
  }
  function onKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !(e.target as HTMLElement).closest("input, textarea") && ["z", "y"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      if (e.key.toLowerCase() === "y" || e.shiftKey) redo(); else undo();
      return;
    }
    if ((e.target as HTMLElement).closest("input, select, textarea, button, a") || e.ctrlKey || e.metaKey || e.altKey) return;
    const map: Record<string, PieceKind> = { s: "straight", d: "straight", l: "curveLeft", a: "curveLeft", r: "curveRight", e: "curveRight", t: "station", i: "station" };
    const k = map[e.key.toLowerCase()];
    if (k) { e.preventDefault(); add(k); }
    else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); remove(); }
    else if (e.key === "Escape") { selected = null; placing = false; }
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const n = graph.open.length, i = graph.open.findIndex((o) => o === port);
      if (n) { selected = null; chosen = graph.open[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n]; }
    }
  }
  async function share() {
    if (writeLayout(pieces, diverge).length > LONG) { notice = 'Bu hat bağlantıya sığmayacak kadar büyük. “Dosyaya kaydet” ile paylaş.'; return; }
    try {
      if (!navigator.clipboard) throw new Error();
      await navigator.clipboard.writeText(location.href);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch { notice = "Kopyalanamadı. Paylaşmak için adres çubuğundaki bağlantıyı kopyala."; }
  }
  const KEY = "tren-layout-v2";
  const record = () => JSON.stringify({ hat: writeLayout(pieces, diverge), tren: encodeConsist(consist) });
  function open(text: string) {
    const d = JSON.parse(text);
    const plan = typeof d.hat === "string" ? readLayout(d.hat) : Array.isArray(d.kinds) ? fromLegacy(d.kinds.filter((k: string) => Object.hasOwn(KIND_LABEL, k)).slice(0, MAX_PIECES), typeof d.makas === "string" ? d.makas : "") : null;
    if (!plan || (d.hat && !plan.pieces.length)) throw new Error();
    mark();
    pieces = plan.pieces; diverge = plan.diverge; selected = null; chosen = null;
    if (typeof d.tren === "string") consist = decodeConsist(new URLSearchParams({ tren: d.tren }));
    else for (const m of MODELS) consist[m.id] = clamp(m.id, d.consist?.[m.id]);
    requestAnimationFrame(() => scene?.frameAll());
  }
  function save() { try { localStorage.setItem(KEY, record()); notice = "Hat bu tarayıcıya kaydedildi."; } catch { notice = "Bu tarayıcıda kayıt kullanılamıyor. Dosyaya kaydedebilirsin."; } }
  function restore() {
    try {
      const stored = localStorage.getItem(KEY) ?? localStorage.getItem("tren-layout-v1");
      if (!stored) { notice = "Henüz kayıtlı hat yok."; return; }
      open(stored); notice = "Kayıtlı hat açıldı.";
    } catch { notice = "Kayıt açılamadı. Hazır bir hattan başlayabilirsin."; }
  }
  function saveFile() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([record()], { type: "application/json" })); a.download = "tren-hatti.json"; a.click();
    URL.revokeObjectURL(a.href);
  }
  async function openFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement, file = input.files?.[0];
    try { if (file) { open(await file.text()); notice = "Dosyadaki hat açıldı."; } } catch { notice = "Bu dosya bir hat kaydı değil."; }
    input.value = "";
  }
  function downloadCsv() {
    const rows = [["grup", "parça", "adet", "%100 dolu PETG g (dilimleme tahmini degil)", "not"], ...bom.map((l) => [l.group, l.name, String(l.qty), l.massG ? l.massG.toFixed(0) : "", l.note ?? ""])];
    const csv = rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "bahce-demiryolu-malzeme.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const status = $derived(!pieces.length ? "Boş alan" : !graph.open.length ? (graph.groups > 1 ? "Bütün hatlar kapalı" : "Hat kapandı") : `${graph.open.length} açık uç`);
  const groups = [["Lokomotif ve tender", MODELS.filter((m) => m.family === "Lokomotif" || m.family === "Tender")], ["Vagonlar", MODELS.filter((m) => m.family === "Vagon")], ["Oyun vagonları", MODELS.filter((m) => m.family === "Oyun")]] as const;
</script>

<svelte:window onkeydown={onKey} onhashchange={onHash} />

<Topbar title="Hat tasarlayıcı" search={false} />
<section class="designer">
  <div class="stage">
    <canvas bind:this={canvas} aria-label="Ray hattının 3D görünümü. Sürükleyerek çevir, tekerlekle yakınlaştır, bir parçaya tıklayarak seç."></canvas>
    {#if !webgl}
      <p class="nogl">Bu tarayıcı WebGL açamadı. Hat ve parça listesi yine de aşağıda hesaplanıyor.</p>
    {/if}
    <div class="readout" aria-live="polite">
      <strong class:ok={pieces.length > 0 && !graph.open.length}>{status}</strong>
      {#if clash.size}<b class="bad">{clash.size} ray üst üste geliyor, kırmızı</b>{/if}
      {#if turnouts}<b>{turnouts} makas</b>{/if}
      <span class="tabular">{pieces.length} parça · {tr.format(length / 1000)} m · {tr.format(box.width / 1000)} × {tr.format(box.depth / 1000)} m</span>
    </div>
    {#if placing || notice}<p class="notice" role="status">{placing ? "Yeni hattın başlayacağı yere tıkla." : notice}</p>{/if}
    <div class="view edit">
      <button onclick={undo} disabled={!past.length}>Geri al</button>
      <button onclick={redo} disabled={!future.length}>Yinele</button>
      <button aria-pressed={placing} onclick={() => { placing = !placing; selected = null; }}>Yeni hat</button>
      {#if port}<button class="close" onclick={closeLoop}>{graph.open.length > 2 || graph.groups > 1 ? "Uçları bağla" : "Hattı kapat"}</button>{/if}
    </div>
    <div class="view">
      <button aria-pressed={top} onclick={() => {top=!top;scene?.setTop(top);}}>Üstten bak</button>
      <button aria-pressed={inside} onclick={() => {inside=!inside;scene?.showInside(inside);if(inside)scene?.focusTrain();}}>Trenin içi</button>
      <button onclick={() => scene?.frameAll()}>Hepsini gör</button>
      <button onclick={() => scene?.focusTrain()}>Trene git</button>
      <button aria-pressed={puffing} onclick={() => (puffing = !puffing)}>Buhar</button>
      <button onclick={() => (running = !running)} aria-pressed={!running}>{running ? "Durdur" : "Sür"}</button>
    </div>
  </div>

  <aside class="panel">
    <span class="label">Hat tasarlayıcı</span>
    <h1>Hattını kur</h1>
    <p class="hint">Bir yuvarlak ucu sürükle, raylar imlecini izler. Geri çekersen toplanır. Başka bir uca bırakınca birleşir. İstediğin kadar hat ve makas ekle.</p>

    <div class="group">
      <h2>{picked ? `Seçili: ${KIND_LABEL[picked.kind]}` : port ? "Büyük sarı uca ekle" : pieces.length ? "Kapalı hatta ekle" : "İlk rayı koy"}</h2>
      <div class="pieces">
        {#each ["straight", "curveLeft", "curveRight", "station"] as const as k}
          <button class="piece" onclick={() => add(k)} title={KIND_LABEL[k]} onpointerenter={() => hover=k} onpointerleave={() => hover=null}>
            <svg viewBox="0 0 48 48" aria-hidden="true">
              {#if k === "straight" || k === "station"}
                <rect x="20" y="4" width="8" height="40" fill={k === "station" ? "#c98a0b" : "#3a3320"} />
              {:else}
                <path d={k === "curveLeft" ? "M28 44 C28 24 20 12 8 6 L4 12 C14 17 20 27 20 44 Z" : "M20 44 C20 24 28 12 40 6 L44 12 C34 17 28 27 28 44 Z"} fill="#3a3320" />
              {/if}
            </svg>
            <span>{KIND_LABEL[k]}</span>
          </button>
        {/each}
        {#each ['signal','crossing','bridge','shed'] as const as kind}
          <button class="piece" onclick={()=>add(kind)}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true">
              {#if kind==='signal'}<rect x="16" y="3" width="16" height="26" rx="6"/><circle cx="24" cy="11" r="3" fill="#b3262a"/><circle cx="24" cy="21" r="3"/><path d="M24 29V44M14 44H34"/>
              {:else if kind==='crossing'}<path d="M6 43V26H14V43M10 26L42 8M18 29L44 14"/><path stroke="#b3262a" stroke-width="6" d="M11 28L42 10" stroke-dasharray="6 5"/>
              {:else if kind==='bridge'}<path d="M3 38V12H45V38ZM3 12L14 38L24 12L34 38L45 12"/>
              {:else}<path d="M4 42V14L24 4L44 14V42H4M14 42V21H34V42"/>{/if}
            </svg>{KIND_LABEL[kind]}
          </button>
        {/each}
        {#each ['turnoutLeft','turnoutRight'] as const as kind}
          <button class="piece" onclick={() => add(kind)} onpointerenter={() => hover=kind} onpointerleave={() => hover=null}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><g transform={kind==='turnoutRight'?'translate(48) scale(-1 1)':undefined} fill="none" stroke-width="6"><path d="M32 44V4" stroke="#3a3320"/><path d="M32 39Q32 17 6 6" stroke="#b98105"/></g></svg>
            {KIND_LABEL[kind]}
          </button>
        {/each}
        {#each ['turnoutLeft','turnoutRight'] as const as kind}
          <button class="piece" onclick={() => merge(kind)} disabled={!port || selected !== null}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><g transform={kind==='turnoutRight'?'rotate(180 24 24)':'translate(0 48) scale(1 -1)'} fill="none" stroke-width="6"><path d="M32 44V4" stroke="#3a3320"/><path d="M32 39Q32 17 6 6" stroke="#b98105"/></g></svg>
            {kind === 'turnoutLeft' ? 'Sağdan katılan' : 'Soldan katılan'}
          </button>
        {/each}
      </div>
      {#if picked}
        {#if picked.kind === "bridge"}
          <div class="seg legs" role="group" aria-label="Köprü türü">
            <button class:active={(picked.lift ?? 0) > LONG_BRIDGE} aria-pressed={(picked.lift ?? 0) > LONG_BRIDGE} onclick={() => setLift(120)}>Ayaklı</button>
            <button class:active={picked.lift === LONG_BRIDGE} aria-pressed={picked.lift === LONG_BRIDGE} onclick={() => setLift(LONG_BRIDGE)}>Uzun, ayaksız</button>
            <button class:active={!picked.lift} aria-pressed={!picked.lift} onclick={() => setLift(undefined)}>Düz zemin</button>
          </div>
          {#if (picked.lift ?? 0) > LONG_BRIDGE}
            <label class="speed"><span>Ayak yüksekliği <output class="tabular">{picked.lift} mm</output></span><input type="range" min={LIFT_MIN} max={LIFT_MAX} step={LIFT_STEP} value={picked.lift} oninput={(e) => setLift(Number(e.currentTarget.value), false)} onpointerdown={() => mark()} /></label>
            <p class="fact">{span.length} köprü, {span.length + 1} ayak. Yükseklik, dere tabanından köprünün altınadır.</p>
          {:else if picked.lift === LONG_BRIDGE}
            <p class="fact">{span.length * 200} mm tek açıklık. {span.length > 5 ? "1 metreden uzun. Ayaklı köprü kullan veya araya destek koy." : "Yüksek yan kafes yükü iki kıyıya taşır. Önce boş vagonla, yavaşça dene."}</p>
          {/if}
        {/if}
        {#if isTurnout(picked.kind)}
          <div class="row"><button class="btn" onclick={() => toggle(picked.id)}>{diverge.has(picked.id) ? "Düz yola çevir" : "Ayrılan yola çevir"}</button></div>
        {/if}
        <div class="row"><button class="btn" data-tone="paper" onclick={() => scene?.restart(picked.id)}>Treni buraya al</button><button class="btn" data-tone="paper" onclick={() => (selected = null)}>Seçimi bırak</button></div>
      {:else if turnouts}<p class="fact">Makasa tıklayınca dilleri yön değiştirir. Tren giderken de değiştirebilirsin.</p>{/if}
      <div class="row">
        <button class="btn" data-tone="ink" onclick={remove} disabled={!pieces.length}>{picked ? "Seçiliyi sil" : "Son parçayı sil"}</button>
        <button class="btn" data-tone="paper" onclick={clear} disabled={!pieces.length}>Temizle</button>
      </div>
    </div>

    <div class="group">
      <h2>Hazır hatlar</h2>
      <ul class="presets">
        <li><button onclick={()=>load('yard')}><strong>Park alanı</strong><span>Art arda üç makas, dört yol. Açık uçlardan devam et.</span></button></li>
        <li><button onclick={()=>load('depot')}><strong>Depo çıkışı</strong><span>Kapalı oval, sağ makas ve istasyonlu yan hat.</span></button></li>
        <li><button onclick={()=>load('twin')}><strong>Çift makas</strong><span>İçte park hattı, dışta istasyonlu servis hattı.</span></button></li>
        {#each [...YARDS, ...PRESETS] as p}
          <li><button onclick={() => load(p.id)}><strong>{p.name}</strong><span>{p.note}</span></button></li>
        {/each}
      </ul>
    </div>

    <div class="group">
      <h2>Tren</h2>
      {#each groups as [title, models]}
        <h3>{title}</h3>
        <div class="consist">
          {#each models as m}
            <label>
              <span>{m.name}</span>
              <span class="stepper">
                <button aria-label="{m.name} azalt" onclick={() => (consist[m.id] = Math.max(0, (consist[m.id] ?? 0) - 1))}>−</button>
                <output class="tabular">{consist[m.id] ?? 0}</output>
                <button aria-label="{m.name} artır" onclick={() => (consist[m.id] = Math.min(maxOf(m.id), (consist[m.id] ?? 0) + 1))}>+</button>
              </span>
            </label>
          {/each}
        </div>
      {/each}
      <label class="speed">
        <span>Hız <output class="tabular">{tr.format(speed)} m/s</output></span>
        <input type="range" min="0.1" max="0.5" step="0.01" bind:value={speed} />
      </label>
      <p class="fact tabular">{stations ? `${stations} istasyon. ` : ""}Hattın sonuna gelince tren geri döner.</p>
    </div>

    <div class="actions">
      <button class="btn" onclick={share}>{copied ? "Bağlantı kopyalandı" : "Hattı paylaş"}</button>
      <button class="btn" data-tone="ink" onclick={() => document.getElementById("bom")?.scrollIntoView({ behavior:"smooth" })}>Malzeme listesi</button>
      <button class="btn" data-tone="paper" onclick={save}>Tarayıcıya kaydet</button>
      <button class="btn" data-tone="paper" onclick={restore}>Kaydı aç</button>
      <button class="btn" data-tone="paper" onclick={saveFile}>Dosyaya kaydet</button>
      <label class="btn file" data-tone="paper">Dosyadan aç<input type="file" accept="application/json,.json" onchange={openFile} /></label>
    </div>
  </aside>
</section>

<section class="bom" id="bom">
  <div class="wrap grid-12">
    <div class="sum">
      <span class="label">Malzeme listesi</span>
      <h2>Bu hat için</h2>
      <p class="big tabular">{tr0.format(fil.withWaste / 1000 < 1 ? fil.withWaste : fil.withWaste / 1000)}<small>{fil.withWaste / 1000 < 1 ? " g" : " kg"}</small></p>
      <p>%100 dolu PETG hacmi, %8 ek payla. Gerçek filament miktarı, maliyet ve süre değildir; duvar, dolgu ve desteklere göre dilimleyiciden alınmalı.</p>
      <p>Her istasyon rayı bir düz ray, bir yay yatağı, bir elektronik kutusu ve üç kontak yayı sayılır.</p>
      <p>Raylar tasarım bütün hatlarıyla sayılır. Ölçülü ara rayları <code>python cad/ara_ray.py</code> ve listedeki kodla üret. Makas ve saha parçaları prototiptir. Bir saha kartı şimdilik tek makas yönetir.</p>
      <button class="btn" data-tone="ink" onclick={downloadCsv}>CSV indir</button>
    </div>
    <div class="table">
      {#each [["ray", "Basılacak ray"], ["araç", "Basılacak araç parçaları"], ["satın alma", "Satın alınacaklar"]] as [g, title]}
        {@const rows = bom.filter((l) => l.group === g)}
        {#if rows.length}
          <h3>{title}</h3>
          <table>
            <thead><tr><th>Parça</th><th class="num">Adet</th><th class="num">Dolu PETG</th></tr></thead>
            <tbody>
              {#each rows as l}
                <tr>
                  <td>
                    {#if l.file}<a class="link" href={`models/${l.key}.stl`} download>{l.name}</a>{:else}{l.name}{/if}
                    {#if l.note}<span class="note">{l.note}</span>{/if}
                  </td>
                  <td class="num tabular">{l.qty}</td>
                  <td class="num tabular">{l.massG ? `${tr0.format(l.massG)} g` : ""}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      {/each}
      {#if !bom.some((l) => l.group !== "ray")}
        <p class="note">Araç parçaları ve satın alma listesi CAD manifestosu üretilince burada görünür.</p>
      {/if}
    </div>
  </div>
</section>
<Footer />

<style>
  .designer { display: grid; grid-template-columns: minmax(0, 1fr) 320px; height: calc(100svh - var(--header)); min-height: 520px; border-bottom: 1px solid var(--hair); }
  .stage { position: relative; min-width: 0; background: #ece2c0; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
  canvas:active { cursor: grabbing; }
  .nogl { position: absolute; inset: auto 20px 90px; max-width: 36ch; font-size: 13px; }
  .readout { position: absolute; left: 14px; bottom: 14px; display: grid; gap: 3px; background: var(--plate); padding: 9px 12px; box-shadow: 0 0 0 1px var(--hair); font-family: var(--mono); font-size: 11px; color: var(--mid); }
  .readout strong { font-family: var(--font-display); font-size: 14px; font-weight: 600; color: var(--ink); }
  .readout strong.ok { color: #1f6b33; }
  .view { position: absolute; right: 14px; top: 14px; display: flex; box-shadow: 0 0 0 1px var(--hair); background: var(--plate); }
  .view button { font-family: var(--mono); font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--mid); padding: 0 11px; min-height: 30px; border-right: 1px solid var(--hair); transition: color var(--t-hover), background-color var(--t-hover); }
  .view button:last-child { border-right: 0; }
  .view.edit { right: auto; left: 14px; }
  .view .close { background: var(--signal); color: var(--ink); }
  .notice { position: absolute; left: 14px; top: 54px; max-width: min(44ch, calc(100% - 28px)); padding: 8px 12px; background: var(--ink); color: #faf5e4; font-size: 13px; line-height: 1.45; pointer-events: none; }
  .readout .bad { color: var(--red); }
  .piece:disabled { background: var(--plate); }
  .view button:hover { color: var(--ink); background: #fff; }
  .view button[aria-pressed="true"] { background: var(--ink); color: #faf5e4; }

  .panel { background: var(--plate); padding: 18px 18px 22px; display: grid; align-content: start; gap: 20px; overflow-y: auto; border-left: 1px solid var(--hair); }
  .panel h1 { font-size: 20px; margin-top: 4px; }
  .hint { font-size: 12.5px; color: var(--muted); margin-top: -12px; }
  .group { border-top: 1px solid var(--hair); padding-top: 12px; }
  .group h2 { font-family: var(--mono); font-size: 10.5px; font-weight: 450; letter-spacing: .08em; text-transform: uppercase; color: var(--mid); margin-bottom: 10px; }
  .pieces { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; background: var(--hair); box-shadow: 0 0 0 1px var(--hair); }
  .piece { display: grid; grid-template-columns: 28px 1fr; align-items: center; gap: 8px; text-align: left; background: var(--plate); padding: 8px 10px; font-size: 12.5px; line-height: 1.2; transition: background-color var(--t-hover); }
  .piece:hover { background: #fff; }
  .piece:active { background: #eee5c8; }
  .piece svg { width: 28px; height: 28px; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: end; margin-top: 10px; }
  .btn:disabled { opacity: .45; pointer-events: none; }
  .legs { flex-wrap: wrap; margin-top: 10px; }
  .presets { display: grid; box-shadow: 0 0 0 1px var(--hair); }
  .presets li + li { border-top: 1px solid var(--line-soft); }
  .presets button { width: 100%; text-align: left; display: grid; gap: 1px; padding: 8px 10px; transition: background-color var(--t-hover); }
  .presets button:hover { background: #fff; }
  .presets strong { font-size: 13px; font-weight: 550; }
  .presets span { font-size: 12px; color: var(--muted); }
  .consist { display: grid; gap: 6px; }
  .consist label { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
  .stepper { display: flex; align-items: center; box-shadow: 0 0 0 1px var(--hair); }
  .stepper button { width: 30px; height: 28px; font-family: var(--mono); font-size: 14px; color: var(--mid); transition: background-color var(--t-hover), color var(--t-hover); }
  .stepper button:hover { background: #fff; color: var(--ink); }
  .stepper output { min-width: 28px; text-align: center; font-family: var(--mono); font-size: 12px; border-inline: 1px solid var(--hair); line-height: 28px; }
  .group h3 { font-size: 13px; margin: 14px 0 7px; }
  .file { position: relative; overflow: hidden; }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .file:focus-within { outline: 1.5px solid var(--blue); outline-offset: 3px; }
  .speed { display: grid; gap: 4px; margin-top: 12px; font-size: 13px; }
  .speed span { display: flex; justify-content: space-between; }
  .speed output { font-family: var(--mono); font-size: 12px; }
  input[type="range"] { accent-color: var(--ink); }
  .fact { margin-top: 8px; font-family: var(--mono); font-size: 11px; color: var(--mid); }
  .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; border-top: 1px solid var(--hair); padding-top: 14px; }

  .bom { padding-block: 32px 8px; }
  .sum { grid-column: 1 / span 4; position: sticky; top: calc(var(--header) + 16px); align-self: start; display: grid; gap: 10px; justify-items: start; }
  .sum h2 { font-size: 20px; margin-top: -4px; }
  .sum p { font-size: 13px; color: var(--muted); }
  .big { font-family: var(--mono); font-weight: 500; font-size: 34px; letter-spacing: -.02em; line-height: 1; color: var(--ink) !important; }
  .big small { font-size: .45em; color: var(--mid); }
  .table { grid-column: 6 / span 7; }
  .table h3 { font-family: var(--mono); font-size: 10.5px; font-weight: 450; letter-spacing: .08em; text-transform: uppercase; color: var(--mid); margin: 24px 0 8px; }
  .table h3:first-child { margin-top: 0; }
  table { width: 100%; border-collapse: collapse; background: var(--plate); box-shadow: 0 0 0 1px var(--hair); }
  th { text-align: left; font-family: var(--mono); font-size: 10.5px; font-weight: 450; letter-spacing: .06em; text-transform: uppercase; color: var(--mid); padding: 8px 12px; border-bottom: 1px solid var(--hair); }
  td { padding: 8px 12px; vertical-align: top; border-bottom: 1px solid var(--line-soft); font-size: 13px; }
  tbody tr:last-child td { border-bottom: 0; }
  .num { text-align: right; white-space: nowrap; font-family: var(--mono); font-size: 12px; }
  .note { display: block; color: var(--muted); font-size: 12px; }

  @media (max-width: 950px) {
    .designer { grid-template-columns: 1fr; height: auto; }
    .stage { height: 58svh; min-height: 340px; }
    .panel { border-left: 0; border-top: 1px solid var(--hair); }
    .readout { left: 10px; bottom: 10px; right: 10px; }
    .view { top: 10px; right: 10px; max-width:calc(100% - 20px); flex-wrap:wrap; }
    .view.edit { top: auto; bottom: 96px; left: 10px; }
    .notice { left: 10px; top: 84px; }
    .view button { padding:0 7px; }
    .sum, .table { grid-column: 1 / -1; position: static; }
    .table { margin-top: 24px; }
  }
</style>
