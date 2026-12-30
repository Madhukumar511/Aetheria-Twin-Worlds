# AETHERIA — water

## Reference and scope

Intertidal by jeantimex (MIT): TypeScript + raw WebGPU + WGSL
compute, adaptive PIC/APIC particle-grid fluid with SDF rock
collision, boundary wave forcing, separate foam/bubbles/spray
whitewater and surface reconstruction. The post claims ~3M liquid
particles on High in a small bounded tank; no buoyancy/gameplay
coupling was demonstrated. Nina's revised package scopes that idea
to bounded hero volumes in AETHERIA, spawn lake edge first, one
full-rate volume at a time, with these spec targets:

| Tier | Liquid target | Whitewater target | Notes |
|---|---|---|---|
| Low | 0.25M | — | |
| Medium | 0.6M | 0.35M | RTX 3050 default target |
| High | 1.2M | 0.5M | only if full game holds 60 fps |
| Benchmark | 3M+ | — | toggle only, not a shipping preset |

Budgets: hero water ≤ 4 ms GPU (Medium target), ≤ 12 draw calls,
auto step-down.

## What actually ships in this browser build

**GPU particle hero volume (WebGL2 GPGPU, reduced PIC/APIC
approximation)** — that label is used in the perf readout and QA
report while the volume is active. This is **not Intertidal
parity** and the spec targets above are **not** the simulated
counts. Actual simulated counts (stepped every frame while the
spawn-lake volume is the nearest hero zone and the player is
within 185 m):

| Tier | Actual liquid | Actual whitewater | Spec target |
|---|---|---|---|
| Lite | 65,536 (256×256) | 16,384 | 0.25M |
| Medium (laptop Auto) | 262,144 (512×512) | 65,536 | 0.6M + 0.35M |
| High | 524,288 (1024×512) | 131,072 | 1.2M + 0.5M |
| Benchmark (toggle) | 1,048,576 (1024×1024) | 262,144 | 3M+ |

Software-GL/audit devices are capped at 4,096 liquid + 1,024
whitewater so the audit stays responsive; phones cap at Lite
counts. `AETHERIA_WATER.stats` reports allocated vs actual
(active) counts separately, plus GPU ms when
`EXT_disjoint_timer_query_webgl2` is available (`gpu n/a`
otherwise), particle CPU submit ms, and draw calls.

### Deferred seeding (loading repair)

The previous hero-water build failed verification: audits timed
out at 180 s in software GL (desktop stuck at Building world
17/32, mobile 29/32, Play disabled, main thread blocked >30 s),
while the pre-particle build had reached desktop Ready in
2,633 ms. Particle allocation/seeding therefore no longer runs
during module load or before Play at all:

- Play gate = exact Wade verified + spawn chunk + base surface
  water. Pre-Play the lake is surface water (compatibility) and
  `stats.particleState` is `deferred`, actual counts 0, planned
  counts reported separately (`plannedLiquidParticles` etc.).
- After Play, spawn-lake proximity (spawn is ~74 m from the hero
  volume) triggers seeding in ≤8 ms time slices: bed-depth grid
  rows → Lite system (65,536 + 16,384) → target tier system.
  Each system is warmed in its own slice (GPGPU shader compile +
  seed/home texture upload + one point draw into a 4×4 target),
  then swapped in atomically; the previous system keeps
  rendering during a tier change/governor step-down.
- `stats.seedMs`, `seedSlices`, `seedMaxSliceMs` and
  `seedProgress` measure the stream-in; the perf readout shows
  `particle hero deferred/seeding n%` until particles are live.
- The heightfield ripple sim likewise lazy-inits on the first
  in-game update, not at module load (`stats.simBuildMs`).
- Startup stage timings + long-task (>50 ms) records live in
  `window.__loadBreakdown` (loader.js): maps/textures, three.js,
  per-module ms with slowest-8, Wade download, Ready ms.

Why WebGL2 GPGPU instead of WebGPU compute: Three.js owns the
WebGL2 context and depth buffer for the whole game. A second
WebGPU device/canvas cannot share that depth in this static
build, so particles would sort/occlude wrongly against Wade,
the dock and terrain. The adapter probe still records
`stats.webgpuAvailable`; `stats.webgpuUsed` is false with the
reason in `stats.webgpuNote`. Running the fluid in the same
context is what makes correct depth, masking and hooks possible
here. A true WebGPU PIC/APIC solver remains native/separate-
renderer work (Unreal route: Niagara Fluids bounded volume).

### Particle model (exact limits)

- Ping-pong float position/velocity textures; velocity pass then
  position pass per system (liquid + whitewater = 4 sim draws +
  2 point draws).
- Coupled to the heightfield grid below: impacts deposit
  momentum into the grid (splats), particles sample grid
  height/gradient back — a PIC-like transfer. There are **no
  APIC affine matrices and no pressure-projection
  incompressibility solve**; a home-anchor spring is the
  volume-preservation proxy, plus damping and a speed clamp.
- Boundary wave forcing travels in from the west shore;
  analytic SDF shore-rock spheres (picked on the rim where the
  bed meets the waterline, listed in `stats.rockColliders`)
  push particles out with tangential slide; terrain bed height
  clamps particles off dry land and pulls shore strays back
  toward the volume centre.
- Actor colliders every frame: Wade/Nova, horse, car, boss
  (sphere push + player velocity transfer). Impact impulses
  (4-slot ring) from footsteps, horse hooves, car bow wave
  (strong above 8 m/s), sword strikes, boss projectiles, Sky
  Dive landing, rain (water zones only, never roads) and the
  waterfall.
- Whitewater is a separate simulated system: foam (surface),
  spray (launched, gravity) and bubbles (below surface, rising),
  respawning at shore anchors, boosted by nearby impacts.
  One-way coupled: foam never pushes gameplay objects.
- Rendering is point sprites (size by tier/distance, foam in
  velocity alpha channel) over the hero surface patch, which
  acts as the surface-reconstruction layer. The general surface
  shader discards fragments inside the active hero ellipse
  (`uHeroMask*`) so there is no double water and no blue dry
  land inside the volume.

### General layers (unchanged, cover everywhere else)

1. Full-world surface water: chunked shader planes only on
   terrain chunks containing river/lake/pool; fragment discard
   above the waterline, depth colour/absorption, shoreline
   foam, Fresnel, sun glint, planar reflection on High only,
   sky-gradient fallback otherwise. Dry land/roads stay matte.
2. GPU heightfield ripple sim: ping-pong half-float texture,
   player-centred and texel-snapped, recentring shifts UV so
   ripples stay world-locked, teleport clears. Lite 128/64 m,
   Medium 256/80 m, High 512/96 m; splats capped at 16/frame.
3. Dormant hero zones (waterfall basin, river rapids, Serenity
   shore, boss pool, car coastal shore): hero patch + foam/
   ripple only, spec-ready for the particle system to move to
   (`stats.dormantVolumes`). Only the spawn lake edge runs
   particles, per Nina's one-full-rate-volume rule.
4. Whitewater FX pools: splash points (cap 420), foam/ripple
   rings, bow waves, wake; 4-probe buoyancy on the rowboat;
   wading slowdown; shoreline wetness in `sample()`.

### Quality governor

Auto starts Medium on laptop (Lite on software GL). Water steps
down before dynamic resolution drops render scale. High is
explicit and steps down to Medium if frame EMA exceeds 20.5 ms;
Benchmark steps down to High above 34 ms EMA. Step-up only
Lite→Medium with headroom. Quality choice persists for the
session across fast travel (no localStorage — static page rule).
The menu perf readout shows fps, frame ms, total draws,
triangles, render scale, resolution, water tier/sim, water draw
estimate, actual liquid/whitewater counts vs spec target, GPU
ms (or n/a) and the active water label.

## Risks / open items

- RTX 3050 GPU ms and 60 fps at Medium actual counts are a
  device check: the audit runs software GL (capped counts) and
  cannot measure the laptop GPU. If Medium actual 262k does not
  hold frame budget on the laptop, the governor steps to Lite;
  raising actual counts toward Nina's 0.6M target needs that
  measurement first.
- Point-sprite surface is not a reconstructed mesh; at close
  range individual particles read as spray/foam over the hero
  patch rather than a continuous Intertidal-style surface.
- Hero/surface seam at the ellipse edge: mitigated by the mask
  + foam, still needs Madhu's visual check at the lake edge.
- True SDF for arbitrary rocks and two-way coupling remain
  native-pass work.

## Test notes

Map validation proves beds below water and no dry land below
water outside river/lake/pool. In-browser probe/audit results
are reported with the build, including measured actual particle
counts on the audit device (software-capped), FPS/draw calls
from the perf readout, and any console errors.
