<script lang="ts">
  import { onMount } from "svelte";
  import type { Mesh, Object3D, Vector3 } from 'three';
  import { param } from '../params';
  import { KINDS } from '../system';
  let { assembly, name = "Model", trailer = '' }: { assembly: string; name?: string; trailer?:string } = $props();
  let canvas: HTMLCanvasElement;
  let loading = $state(true);
  let error = $state("");
  let inside = $state(false);
  let note = $state('');
  let coupling = $state(false);
  let parts = $state.raw<{ name: string; note: string; at: Vector3; size: number }[]>([]);
  let chosen = $state(-1);
  let dots = $state<HTMLButtonElement[]>([]);
  let apply: () => void = () => {};
  const SIZES = [[68, 'Kalın şişe, kutu'], [58, 'İnce uzun şişe'], [53, 'İnce kutu']] as const;
  let bottle = $state(68);
  let resetView: () => void = () => {};
  const toggle = () => { inside = !inside; chosen = -1; coupling = false; apply(); resetView(); };
  const choose = (i: number) => { chosen = chosen === i ? -1 : i; resetView(); };

  onMount(() => {
    let disposed = false;
    const cleanups: (() => void)[] = [];
    async function start() {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed) return;
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.localClippingEnabled = true;
      const scene = new THREE.Scene();
      const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer);
      const light = pmrem.fromScene(room, .04);
      scene.environment = light.texture; scene.environmentIntensity = .32;
      room.dispose(); pmrem.dispose();
      const camera = new THREE.PerspectiveCamera(32, 1, 1, 10000);
      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.minDistance = 50;
      controls.maxDistance = 2000;
      scene.add(new THREE.HemisphereLight(0xffffff, 0xc9bc93, 1.0));
      const sun = new THREE.DirectionalLight(0xfffaf0, 1.25);
      sun.position.set(250, 500, 320);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.normalBias = .6;
      Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300 });
      scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(600, 64), new THREE.ShadowMaterial({ color: 0x4a3f20, opacity: 0.14 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 10.5;
      floor.receiveShadow = true;
      scene.add(floor);

      let frame = 0, visible = true, ready = false;
      const spot = new THREE.Vector3();
      let animate: (dt: number) => void = () => {}, then = performance.now();
      const resize = () => { if (!canvas.clientWidth || !canvas.clientHeight) return; renderer.setSize(canvas.clientWidth, canvas.clientHeight, false); camera.aspect = canvas.clientWidth / canvas.clientHeight; camera.updateProjectionMatrix(); if (ready) resetView(); };
      const ro = new ResizeObserver(resize); ro.observe(canvas);
      const tick = () => {
        if (disposed) return;
        const now = performance.now(); animate(Math.min(.05, (now - then) / 1000)); then = now;
        controls.update(); renderer.render(scene, camera);
        if (inside) parts.forEach((part, i) => {
          const dot = dots[i];
          if (!dot) return;
          spot.copy(part.at).project(camera);
          const shown = Math.abs(spot.x) < .97 && Math.abs(spot.y) < .95 && spot.z < 1;
          dot.style.visibility = shown ? 'visible' : 'hidden';
          dot.style.transform = `translate(${((spot.x + 1) / 2 * canvas.clientWidth).toFixed(1)}px,${((1 - spot.y) / 2 * canvas.clientHeight).toFixed(1)}px) translate(-50%,-50%)`;
        });
        frame = visible ? requestAnimationFrame(tick) : 0;
      };
      const io = new IntersectionObserver((entries) => { visible = entries.at(-1)!.isIntersecting; if (visible && !frame) frame = requestAnimationFrame(tick); }); io.observe(canvas);
      cleanups.push(() => { cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); controls.dispose(); floor.geometry.dispose(); floor.material.dispose(); light.dispose(); renderer.dispose(); });
      frame = requestAnimationFrame(tick);

      const [{ loadClassic, isLid }, { harness, jumper }] = await Promise.all([import('../classicModel'), import('../wiring3d')]);
      const { Steam, radarHead, tipper, tipCycle, bottles } = await import('../motion3d');
      const offset = -(param('t_len')/2 + param('cpl_gap') + param('car_len')/2);
      const train = new THREE.Group(), electronics = new THREE.Group();
      const list: typeof parts = [];
      let spin: InstanceType<typeof THREE.Group> | null = null;
      for (const [i, file] of [assembly, trailer].entries()) {
        if (!file) continue;
        const car = await loadClassic(file);
        cleanups.push(car.dispose);
        if (disposed) return;
        const wires = harness(file);
        cleanups.push(wires.dispose);
        for (const group of [car.group, wires.group, wires.ports]) group.position.x = i ? offset : 0;
        train.add(car.group, wires.ports); electronics.add(wires.group);
        wires.parts.forEach(part => { if (i) part.at.x += offset; list.push(part); });
        if (!i) note = wires.note;
        if (file === 'damper250' && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const tilt = tipper(car.group); let clock = 0; animate = dt => { clock = inside ? 0 : clock + dt; tilt(tipCycle(clock)); }; }
        if (file === 'radar250') spin = radarHead(car.group);
      }
      if (trailer) {
        const cable = jumper(offset);
        cleanups.push(cable.dispose);
        electronics.add(cable.group);
        note = 'Önce halka ve kancayı bağla. Enerji kesikken tenderin arka yuvasıyla vagonun ön yuvası arasına dört damarlı kabloyu tak.';
      }
      parts = list;
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (assembly === 'lokomotif') {
        const steam = new Steam(), mouth = new THREE.Vector3(param('chim_x'), 156, 0);
        scene.add(steam.group); cleanups.push(() => steam.dispose());
        animate = dt => steam.update(dt, calm ? null : mouth);
      } else if (spin && !calm) { const head = spin; animate = () => { head.rotation.y = inside ? 0 : Math.sin(performance.now() / 900) * Math.PI / 2; }; }
      scene.add(train, electronics);
      // Yakın yarı kesilir; içteki parçalar ve vagon tekerlekleri bütün kalır.
      const cut = [new THREE.Plane(new THREE.Vector3(0, 0, -1), -.35)];
      const loco = assembly === 'lokomotif';
      const body: { mesh: Mesh; lid: boolean; whole: boolean }[] = [];
      train.traverse(o => { if (o instanceof THREE.Mesh && o.userData.body) body.push({ mesh: o, lid: isLid(o.name), whole: loco ? /^(Pilot|FootplateR)/.test(o.name) : /^(Wheel|Axle|K|OyI|OyKas|OyServo|OyT|SjDeck|SjKizak|SjSerit|Bogie|TDeck|TFrame|Ring)/.test(o.name) }); });
      const copies = new Map<object, { clone: () => object; dispose: () => void }>();
      const clipped = <M extends { clone: () => object; dispose: () => void }>(material: M): M => {
        if (!copies.has(material)) { const copy = material.clone() as M; Object.assign(copy, { clippingPlanes: cut }); copies.set(material, copy); }
        return copies.get(material) as M;
      };
      cleanups.push(() => copies.forEach(m => m.dispose()));
      const originals = new Map<Object3D, object>();
      const loads = assembly === 'sise250' ? SIZES.map(([d]) => { const load = bottles(d); cleanups.push(load.dispose); scene.add(load.group); return { d, group: load.group }; }) : [];
      apply = () => {
        electronics.visible = inside;
        for (const load of loads) load.group.visible = load.d === bottle;
        for (const { mesh, lid, whole } of body) {
          mesh.visible = !(inside && lid) && (!mesh.name.startsWith('OyInce') || mesh.name.startsWith(`OyInce${bottle}`));
          if (whole) continue;
          for (const o of [mesh, ...mesh.children] as Mesh[]) {
            if (!originals.has(o)) originals.set(o, o.material as object);
            const source = originals.get(o) as InstanceType<typeof THREE.Material>;
            o.material = inside ? clipped(source) : source;
          }
          mesh.castShadow = !inside;
        }
      };
      apply();
      const box = new THREE.Box3().setFromObject(train);
      if (assembly === 'sise250') box.max.y += 150;
      const center = box.getCenter(new THREE.Vector3());
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      /** Kutunun sekiz köşesini kadraja sığdıran en kısa uzaklık; hedefi görüntünün ortasına kaydırır. */
      const fitted = (direction: Vector3, vertical: number, horizontal: number, focus: Vector3) => {
        const back = direction.clone().normalize(), right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right);
        const [tx, ty] = [Math.tan(horizontal / 2) * .93, Math.tan(vertical / 2) * .86];
        const range = (axis: Vector3, tan: number) => {
          const p = corners.map(c => c.clone().sub(center)), high = Math.max(...p.map(c => c.dot(axis) + c.dot(back) * tan)), low = Math.max(...p.map(c => -c.dot(axis) + c.dot(back) * tan));
          return { distance: (high + low) / 2 / tan, shift: (high - low) / 2 };
        };
        const x = range(right, tx), y = range(up, ty);
        focus.addScaledVector(right, x.shift).addScaledVector(up, y.shift);
        return Math.max(x.distance, y.distance);
      };
      resetView = () => {
        const part = inside ? parts[chosen] : undefined;
        const vertical = THREE.MathUtils.degToRad(camera.fov);
        const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
        const narrow = Math.tan(Math.min(vertical, horizontal) / 2);
        const port = part && /yuva|girişi/.test(part.name) && !/durumu/.test(part.name) ? Math.sign(part.at.x - center.x) : 0;
        const direction = coupling ? new THREE.Vector3(-.12,.3,1) : port ? new THREE.Vector3(port,.5,.7) : part?.name === 'N20 motor' ? new THREE.Vector3(.35,1.5,.75) : part ? new THREE.Vector3(.25,.8,1) : inside ? new THREE.Vector3(.2,.62,1) : new THREE.Vector3(.57,.48,.95);
        const focus = part ? part.at : coupling ? new THREE.Vector3(-param('t_len')/2-22, inside ? 74 : 47, 0) : center.clone();
        const distance = coupling ? (inside ? 230 : 135) : part ? part.size / narrow * .85 : fitted(direction, vertical, horizontal, focus);
        controls.target.copy(focus);
        camera.position.copy(focus).addScaledVector(direction.normalize(), distance);
        controls.update();
      };
      ready = true;
      resize();
      loading = false;
    }
    start().catch(() => { if (!disposed) { error = "3D model açılamadı. Çizim sekmesini kullanabilir veya parça dosyalarını indirebilirsin."; loading = false; } });
    return () => { disposed = true; cleanups.reverse().forEach(run => run()); };
  });
</script>

<div class="mv" class:open={inside}>
  <div class="scene">
    <canvas bind:this={canvas} aria-label="{name}, döndürülebilir 3D model"></canvas>
    {#if inside}
      {#each parts as part, i}
        <button class="dot" class:active={chosen === i} bind:this={dots[i]} tabindex="-1" aria-hidden="true" title={part.name} onclick={() => choose(i)}>{i + 1}</button>
      {/each}
    {/if}
    {#if loading}<div class="state" role="status"><span class="loader"></span>Model yükleniyor…</div>{/if}
    {#if error}<div class="state" role="alert">{error}</div>{/if}
    {#if !loading && !error}
      <div class="seg wires">
        <button class:active={inside} aria-pressed={inside} onclick={toggle}>{inside ? 'Gövdeyi göster' : 'İçini göster'}</button>
        {#if assembly==='tender' && (!inside || trailer)}
          <button class:active={coupling} aria-pressed={coupling} onclick={() => {coupling=!coupling;chosen=-1;resetView();}}>{coupling ? 'Tümünü gör' : trailer ? 'Bağlantıya yaklaş' : 'Arka halka'}</button>
        {/if}
      </div>
      {#if assembly === 'sise250'}<div class="seg sizes" role="group" aria-label="Şişe kalınlığı">{#each SIZES as [d, label]}<button class:active={bottle === d} aria-pressed={bottle === d} onclick={() => { bottle = d; apply(); }}>{label} · Ø{d}</button>{/each}</div>{/if}
      <div class="seg reset"><button onclick={() => {chosen=-1; coupling=false; resetView();}}>Görünümü sıfırla</button></div>
    {/if}
  </div>
  {#if inside && !loading}
    <div class="wiring">
      <div class="parts" role="group" aria-label="İçindeki parçalar">
        {#each parts as part, i}<button class:active={chosen === i} aria-pressed={chosen === i} onclick={() => choose(i)}><i>{i + 1}</i>{part.name}</button>{/each}
      </div>
      <p role="status">{chosen < 0 ? note : parts[chosen].note}</p>
      <div class="keys">{#each Object.values(KINDS) as kind}<span style={`--c:${kind.color}`}>{kind.label}</span>{/each}</div>
    </div>
  {/if}
</div>

<style>
  .mv { width: 100%; min-height: 280px; display: flex; flex-direction: column; }
  .scene { position: relative; flex: 1; min-height: 340px; overflow: hidden; }
  .mv.open .scene { min-height: 480px; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
  canvas:active { cursor: grabbing; }
  .dot { position: absolute; left: 0; top: 0; width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--ink); background: var(--plate); font: 600 11px var(--mono); }
  .dot:hover, .dot.active { background: var(--signal); }
  .state { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 10px; padding: 25px; font-size: 14px; color: #665c40; pointer-events: none; text-align: center; }
  .loader { height: 13px; width: 13px; border: 2px solid #e7d9a8; border-top-color: #8a6a12; border-radius: 50%; animation: spin 900ms linear infinite; }
  .reset { position: absolute; bottom: 8px; right: 12px; }
  .wires { position:absolute; top:44px; left:12px; max-width:calc(100% - 24px); flex-wrap:wrap; }
  .sizes { position:absolute; bottom:44px; left:12px; max-width:calc(100% - 24px); flex-wrap:wrap; }
  .wiring { padding: 12px 14px 40px; border-top: 1px solid var(--hair); font-size: 14px; }
  .wiring p { margin: 12px 0; min-height: 3em; max-width: 70ch; line-height: 1.5; }
  .parts { display: flex; flex-wrap: wrap; gap: 6px; }
  .parts button { display: flex; align-items: center; gap: 7px; min-height: 34px; padding: 4px 10px 4px 5px; border: 1px solid var(--hair-strong); font-size: 13px; }
  .parts button:hover { border-color: var(--ink); }
  .parts button.active { background: var(--signal); border-color: var(--ink); }
  .parts i { display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; border: 1px solid var(--ink); background: var(--plate); font: 600 11px var(--mono); }
  .keys { display: flex; flex-wrap: wrap; gap: 5px 14px; font-size: 12px; color: var(--muted); }
  .keys span::before { content: ''; display: inline-block; width: 14px; height: 5px; margin-right: 5px; vertical-align: middle; background: var(--c); border: 1px solid var(--ink); }
  @media (max-width: 680px) { .mv.open .scene { min-height: 340px; } .wires { top: 8px; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .loader { animation: none; } }
</style>
