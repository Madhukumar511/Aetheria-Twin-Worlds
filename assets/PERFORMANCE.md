# AETHERIA — performance

Target: RTX 3050 laptop, 1080p, stable 60 fps / 16.7 ms frame,
no stutter spikes, clean loading, exact Wade, no phone controls
on laptop. **60 fps on the RTX 3050 is not yet measured** — the
build/audit environment is software GL, and its numbers are
labelled as such wherever they appear. Do not quote audit fps
as laptop fps.

## Baseline (Nina P0 validation of the previous live build)

- Desktop cold launch 2,633 ms, no console errors/broken assets,
  Ready + Play, goal line, software-GL warning, laptop title
  keyboard-only.
- Perf readout at title (software GL, **not laptop**): 60 fps ·
  16.7 ms · 168 draws · 0.36M tris · scale 0.50 · 720×450 ·
  tex ~110.2 MB (95 tex / 1210 geo) · water low, hero lake-dock,
  actual 0 liquid particles (pre-particle build).
- Mobile capture did not reach Ready in the audit window
  (26/32 modules, 82%); desktop laptop remains the priority and
  mobile loading is a known audit-window limit, not a confirmed
  hardware failure.

Draw calls were already low (~168 at title, down from ~1,390
before distance streaming). The remaining risks are texture
memory (~110 MB estimate), geometry count (1210), shader-compile
hitches, chunk streaming spikes, water cost, and frame p95 —
not raw draw count. Optimization must not hide behind render
scale 0.50 / 720×450; that is the software-GL floor only.

## Budgets (laptop, 1080p) and where actuals live

| Metric | Budget | Actual source |
|---|---|---|
| Frame avg | ≤ 16.7 ms | menu perf readout, `__perf.ms` |
| Frame p95 | ≤ 20 ms | readout `p95`, `__perf.p95Ms` |
| Draw calls | ≤ 350 | readout `draws/350`, `__perf.draws` |
| Triangles | ≤ 1.2M | readout, `__perf.tris` |
| Texture memory est. | ≤ 220 MB | readout `tex ~`, `__perf.texMB` |
| Water draw calls | ≤ 12 | `AETHERIA_WATER.stats.drawCalls` |
| Hero water GPU | ≤ 4 ms (Medium target) | `stats.gpuMs` or `gpu n/a` |
| Render scale floor | 0.80 laptop Auto | readout `scale` |

The readout also shows worst frame, spike count (>25 ms), JS
heap (`performance.memory`, `n/a` where unavailable), active
terrain chunks, visible mesh/points/sprite count, resolution,
quality preset, audio state, water tier/sim, actual liquid +
whitewater particle counts vs Nina spec target, and the active
water label. `AETHERIA_QA.run()` returns the same in a report.

## Systems in place

- **Streaming/culling:** 160 m terrain chunks with LOD ranges +
  hysteresis, per-group view distance by size with 14 m
  hysteresis, instanced vegetation chunks with distance LOD and
  shadow-caster distance limits, water chunk distance cull,
  one full-rate hero water volume.
- **Instancing/shared materials:** vegetation, grass, rocks,
  props and city blocks are instanced/chunked with shared
  materials; clouds/mist sprites are capped and distance-faded.
- **Dynamic resolution:** EMA-driven, small steps, cooldown
  against oscillation, laptop floor 0.80 / cap 1.25 on Auto;
  water auto-shrinks **before** render scale drops; bloom and
  grass shed at low scale. Quality presets (Low/Medium/High/
  Ultra) visibly change shadows, grass, bloom, motion blur and
  pixel ratio; planar water reflection is High-only, half-rate,
  with a frame-time governor that drops it permanently if slow.
- **Physics/animation:** fixed 60 Hz timestep with render
  interpolation, substep cap, distance-streamed actors/groups,
  GPU deform only for near heroes.
- **Water:** see `WATER.md` — actual particle counts per tier,
  governor (High only while FPS holds, Benchmark steps down),
  base-surface masking inside the hero volume (no double
  water), particle seeding via cached depth grid (no
  per-particle `heightAt` rejection sampling at load).
- **Loading:** staged real progress with stage labels, maps +
  textures + Wade fetched in parallel, scripts preloaded in
  parallel and executed in order with a paint between modules,
  timeouts with explicit retry, hero gate (Play only when the
  real Wade GLB is verified on screen — never a procedural
  stand-in), horse/boss/city models stream after Play,
  `compileAsync` with a cap so shader compile does not trap
  loading. Per-module timings: `window.__loadBreakdown`.

## This pass (before/after, honest scope)

- Added p95/worst/spike/heap/chunk/visible-object
  instrumentation and explicit budgets in the readout + QA.
- Hero water now actually simulates particles (see WATER.md
  for actual vs target counts); its cost is inside the same
  governor as everything else.
- Removed per-frame allocations in the water update (ripple
  counting, dormant-volume list).

## Loading repair pass (hero-water verification failure)

The first hero-water build failed verification (180 s software-GL
audit timeouts, desktop 17/32, mobile 29/32, Play disabled,
main thread blocked >30 s) against Nina's 2,633 ms desktop Ready
baseline above, so it was treated as a loading/main-thread
regression. Repairs, all aimed at "no >50 ms main-thread task
during loading where feasible":

- Hero particle allocation/seeding, bed-depth grid, texture
  upload and GPGPU shader compile are deferred past Play and
  time-sliced at ≤8 ms per slice (Lite first, then target tier,
  atomic swap). Play gate is exact Wade + spawn chunk + base
  surface water only. See WATER.md "Deferred seeding".
- Heightfield ripple sim lazy-inits on first in-game update.
- Loader paint yield races RAF against a 60 ms timer so a
  throttled frame clock cannot stall module loading.
- QA self-tests (studio report, placement audit) auto-run only
  in idle time after Play; on-demand runs unchanged.
- Two more synchronous startup blocks found by stage profiling
  and time-sliced at ≤8 ms: minimap base sampling (192×192
  cells ×3 `heightAt`, previously inside animation.js before
  Ready; flat ground + markers until it lands,
  `__minimapBuildMs`) and streamable-group registration
  (`Box3.setFromObject` over every scene group; groups stay
  visible until registered, `__streamablesPending/Ms`).
  Pending async buildings register ≤4 per streaming tick.
- Software-GL title render pixel ratio 0.30 → 0.22 so audit /
  no-GPU devices keep a responsive main thread; laptop GPU
  path unchanged.
- Startup profiling: `window.__loadBreakdown` carries stage
  timings, per-module ms, slowest-8 modules, Wade download ms,
  Ready ms, and long-task records (count/max/stage) where the
  Chromium longtask API exists. Water stats carry `initMs`,
  `seedMs`, `seedSlices`, `seedMaxSliceMs`, `simBuildMs`.
- Budgets unchanged: ≤350 draws, ≤1.2M tris, 16.7 ms avg /
  20 ms p95, ≤220 MB textures, hero water ≤4 ms GPU target
  (Medium). Readout reports p95/worst/spikes/heap/chunks/
  visible objects/water GPU ms next to them. RTX 3050 numbers
  remain unmeasured until Madhu's laptop check.

Not done / not claimed: RTX 3050 1080p 60 fps measurement,
geometry-count reduction by merging (1210 geos; draw calls
already inside budget, merging risks breaking streaming/LOD),
and Nina's full particle-count targets (see WATER.md).

### Repair verification (software-GL audit + probe, 2026-12-29)

- Desktop audit capture: Ready + Play enabled, no phone
  controls, no console errors, cold launch ~1.9–2.4 s, honest
  pre-Play readout (`actual 0k liquid + 0k whitewater …
  particle hero deferred`, fps/p95 `n/a` until measured).
  Full load on the throttled audit CPU took 24.4 s with the
  slowest labelled stage `studio` 5,759 ms — that is queue time
  behind the first software-GL title frames + Wade parse, not
  studio code; pre-Ready software-GL frames are now capped to
  one per 1.5 s so module completion is not queued behind them.
  This is still far from Nina's 2,633 ms Ready baseline on her
  capture setup and is **not** claimed as fixed loading
  smoothness; the stage/timing is labelled on the loading
  screen itself and in `__loadBreakdown`.
- Mobile: audit capture window still ends mid-load (22–26/32),
  but the live probe session reached Ready, Play was clicked,
  and the in-game view rendered (Wade, HUD, minimap, touch
  controls) with no console errors. Exact remaining mobile
  cost is total module execution on the audit CPU, per-module
  in `__loadBreakdown.slowestModules`.
- Post-Play: probe interactions intermittently timed out
  (>30 s main-thread block) in software GL, traced to
  non-essential GLB streaming parses right after Play; on
  software GL that streaming now waits 25 s after Play.
  Spawn-lake particle seeding completion, actual counts,
  `seedMs`/`seedMaxSliceMs` and frame p95/worst were **not**
  captured in the audit (menu readout unreachable during the
  blocks) and remain unverified until a laptop/device check.
  Seeding itself is ≤8 ms slices by construction with the
  max slice measured in stats.

## Laptop test checklist (Madhu, RTX 3050)

1. Hardware acceleration on; no software-rendering warning.
2. Cold load: Ready + Play, note `__loadBreakdown` in console.
3. Menu (☰) perf readout at spawn, lake dock, Dustfall, Neon
   City, Car Mode, Sky Dive, boss arena: record fps, avg/p95
   ms, draws, tris, scale, resolution, tex MB, heap, chunks,
   water actual counts + gpu ms.
4. Fast travel to each district; watch spike count.
5. Water quality Medium → High → Benchmark at the lake dock;
   confirm governor step-downs instead of sustained stutter.
6. Worst scene + bottleneck from those numbers decides the
   next optimization pass.

### Minimap / mobile-Ready repair (2026-12-30, Nina validation)

Nina measured desktop 37.9 s load with the `minimap` stage at
22,124 ms and mobile capture stuck at "Building world 22/32, 82%"
with Play dimmed. Root causes found in code, not in the minimap
drawing itself:

- The loader issued 33 low-priority `<link rel=preload>` fetches
  and then awaited each module sequentially; late modules
  (minimap is 30th) queued behind the preloads and Wade's 2.8 MB
  download, so a few KB of function definitions "took" 22 s.
  Modules now load as one ordered-parallel queue
  (`async=false` script elements: parallel fetch at script
  priority, execution in module order). Per-module ms in
  `__loadBreakdown` is execute + fetch wait at its turn, labelled
  as such (`moduleTimingNote`).
- Minimap base generation (192×192 cells ×3 `heightAt`, sliced
  with `setTimeout(0)`) still ran back-to-back before Ready.
  It now does not start before Play (placeholder flat ground +
  roads + markers, labelled "map after Play"), then builds a
  low-res base (64×64 samples) and refines to full (192×192) in
  idle slices ≤8 ms with real gaps; heights are sampled once
  into a grid and shading reads grid neighbours (3× fewer
  `heightAt` calls). The finished base is cached in IndexedDB
  (guarded; failure regenerates). State: `__minimapDetail()`
  placeholder|low|full|cached, profile in `__minimapProfile`
  (slices, max slice ms, low/full ms, source).
- `studio.js` (QA reporting only) left the critical module list
  (31 modules to Ready); it loads idle after Ready or on Play.
  Ember's 2.7 MB GLB likewise waits until critical modules are
  in. Wade + spawn + base surface water + controls remain the
  only Ready gate.
- Loading honesty: the title screen reports "Ready in Xs
  in-page · slowest stage …". The earlier "~1.9 s cold launch"
  figure was navigation/title-paint time on the audit setup,
  not in-page Ready, and is withdrawn as a load claim.
- Readout correctness: fps/avg/p95/worst/spikes are `n/a` with
  the reason until frames are sampled after Play (avg/fps come
  from the sampled ring, not the EMA); scale is labelled with
  render size vs CSS size and software-GL-capture vs laptop vs
  phone; hero water shows actual vs planned (tier) counts
  separately from the Nina spec target, plus the deferred
  reason ("pre-play; seeds at spawn lake after Play").

Still not claimed: RTX 3050 1080p 60 fps (unmeasured), spawn-lake
seeding completion in the software-GL audit, and any mobile
Ready time beyond what the audit capture/probe actually shows.

Audit verification of this repair (software GL, desktop+mobile
captures running concurrently on a shared throttled CPU/pipe):
both captures reach Ready/Play — mobile included, where it
previously stuck at 82% — and the minimap is no longer a stage
(placeholder pre-Play, `minimap placeholder` in the readout).
Total in-page Ready in that environment remains dominated by
Wade download/parse/verify and varies widely run to run
(desktop 35–69 s, Wade download alone 0.9–24.6 s across runs),
so audit totals are not claimed as laptop loading times; the
title screen and `__loadBreakdown.reconciliation` report the
actual stage split on whatever device loads it. Wade parse now
starts as soon as three.js executes (parallel with module
builds), pre-Play software-GL title frames skip world/HUD
updates, and bandwidth priority favours Wade/maps over module
scripts. RTX 3050 / real-phone Ready times remain unmeasured
until Madhu's device check.

## Wade parsing + draw calls (2026-12-30)

Measured in the software-GL audit (not laptop): desktop Ready
64.3 s -> 8.6 s, mobile Ready 7.7-8.0 s. Wade split now reported
in the loading detail and perf readout: cache hit/miss, download,
worker extract, parse, gate wait, swap, verify, upload.
- Hero GLBs quantized (normal int8, UV uint16): wade 2.84 -> 2.15 MB,
  positions/indices/tangents/textures byte-identical.
- Cache Storage (versioned URL key) for Wade bytes; warm reload
  probe showed `wade cache hit 2.05MB` and Play entered the game
  (probe virtual-time Ready 0.0 s is not a credible warm time).
- Worker GLB extraction (assets/js/wade-worker.js) + createImageBitmap
  texture decode; GLTFLoader fallback on the same bytes. Parse
  measured 196-264 ms (worker) vs the old 40.5 s "parse-early"
  label that billed download wait as parse.
- Verify is an isolated 64x64 render of a clone sharing Wade's
  geometry/material (1 draw, upload ~100-230 ms) instead of a
  full title-scene render; exact-Wade Play gate unchanged.
- No software-GL title renders while loading (they starved
  parse/verify); three.js loads parallel with maps/textures.

Draws: title/pre-Play 1341 -> 680 in software GL (no shadow/
bloom/reflection there). Static group merging, global static
batching by material x cell, tighter streaming/chunk/sprite
distances, shadow-caster distance toggling, traffic/lamp
material sharing, and an in-game draw governor (measured draws
over 350 tighten streaming scale stepwise to 0.35) are in.
Readout shows phase (title/in-game), budget status, governor
scale, main+shadow+post vs reflection, visible inst/mesh/pts/spr,
shadow casters, stream culled, chunks, top groups, merged/batched
counts. Still over the 350 budget at title in software GL and
in-game Medium on the RTX 3050 remains unmeasured — do not quote
audit draws/fps as laptop numbers.

## SmartImposter-style forest + authored map (2026-12-30)

Distance-band forest adapted from SamG-Coder/SmartImposter-WebGPU
(MIT, technique inspiration only — no repo code/assets; see
FOREST.md): near instanced species meshes (<~50 m, shadow
casters + trunk collision), procedural 4x4 impostor atlas with
pseudo-normal shading in the mid band, GPU far points under
~6 px crown, exp(-density) canopy ground discs. One record set,
complementary screen-door handover, counts by band/species/
district + forest draw count in the perf readout and
`window.__forestStats`. Authored map layer (MAP.md): Dustfall
street/plaza/lots, trail ribbons, grove/clearing tree spacing,
minimap streets/lots/labels, design checks in the placement
audit. Budgets unchanged (<=350 draws in-game Medium target);
RTX 3050 numbers still unmeasured.

## Laptop "Try again" fix (2026-12-30)

Madhu's laptop showed "Try again" and would not open, while audits
reached Ready. Exact failing gate on his machine is not directly
observable from here, but every code path that could produce it was
a hard dead-end: (1) Wade GLB download/parse/verify failure turned
Play into "Try again" and retry repeated the same cached path;
(2) boot/module failure reloaded the same cache; (3) 45 s watchdog
stall did the same. Fixes: Play opens once world modules are in,
with a labelled temporary stand-in if exact Wade is still
loading/failed; exact Wade retries in the background with
Cache Storage purge + `cb=` + `cache:'reload'` and swaps in when
verified; cached Wade bytes are GLB-validated (magic + length)
before use and only validated bytes are cached; module scripts get
one cache-bypass retry; true boot failure offers a cache-busting
reload; WebGL context failure is named. Loading screen stays
clean; exact stage/url/status/time/browser are copyable under
"Loading details". Laptop fix is NOT claimed from software-GL
audit alone — Madhu retest: hard-refresh once (Ctrl+Shift+R), then
Play; if it still fails, copy Loading details.
