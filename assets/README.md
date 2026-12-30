# AETHERIA — Twin Worlds

Open-world browser game: a surreal frontier valley (Wade, horse Ember,
sword combat, Emberfall Giant boss) and Neon City (Nova), plus portal
Car Mode circuit and Sky Dive. Desktop/laptop first.

**Big world:** 2,560 m x 2,560 m (6.55 km2, playable radius 1,140 m),
up from the old 760x760 m valley (0.58 km2, radius 292 m) — ~11x the
area. Gangster-Vegas style compression: the authored core valley is
baked grids (now delta/RLE compressed, 483 KB -> 261 KB for all three
map files), while the outer 8 districts (Neon Strip, Aurelia Heights,
Sunspire Dunes, Emerald Wilds, Serenity Lake, Red Mesa, Pinefall
Highlands, Snowcap), the ring + spoke highways, second lake and river
extension are seed-generated formulas in `land.js` stored nowhere.
Terrain (160 m chunks, LOD + skirts) and instanced scatter stream
around the player; far landmarks/highways are always-on impostors;
fast travel (toolbar select) jumps between districts.

## Project structure (separate files, not one HTML file)

```
index.html                  entry page only (HUD + start screen)
assets/
  css/game.css              all styles
  js/loader.js              fetches maps + textures, loads modules in order
  js/core.js                utils, renderer/scene
  js/land.js                land generator + height/biome/placement sampling
  js/textures.js            procedural + photo textures
  js/scanned.js             Megascans-style PBR equivalents (see MEGASCANS.md)
  MEGASCANS.md              Fab licence, exact claim list, swap pipeline
  js/world.js               3D world builder: streamed terrain chunks
                            (160 m, LOD + skirts), water, mountain ring
  js/outer.js               outer districts: streamed instanced scatter,
                            highways, far landmarks, fast travel
  js/mapdesign.js           authored map: zones, Dustfall village plan,
                            path network, clearings/groves (MAP.md)
  js/forest.js              SmartImposter-style distance-band forest:
                            near meshes / impostor atlas / far points
                            + canopy shading (FOREST.md)
  js/minimap.js             920 m player-centred minimap from land data
  tools/bake_map.js         re-bake map grids from land.json
  js/vegetation.js          forest, rocks, hero-oak GLB
  js/buildings.js           frontier buildings/props
  js/characters.js          character builder (procedural fallback rig)
  js/animals.js             animals
  js/valley.js              world tree, waterfall, aurora, herd
  js/car.js                 drivable supercar
  js/roads.js               road ribbon
  js/modes.js               Open World / Car Mode / Sky Dive, circuit
  js/city.js                Neon City + character switch
  js/collectibles.js        gold nuggets & landmarks (from map JSON)
  js/realism.js             normal maps/AO, verlet cape cloth
  js/deform.js              smooth animation for unrigged image-to-3D models
  js/locomotion.js          distance-driven IK gait, jump state machine
  js/animlib.js             215-clip procedural animation library
  js/toolbox.js             Short's tools as equivalents (see TOOLS.md):
                            rigid bodies, VFX, navmesh crowd, PBR, noise
  TOOLS.md                  honest per-tool mapping (Godot/Jolt/Recast/...)
  tools/make_supercar_gt.py Aetheria GT car generator -> models/supercar-gt.glb
  ANIMATIONS.md             full animation list + what fires when
  js/models.js              GLB loading & placement (see models/MODELS.md)
  js/water.js               GPU particle hero volume (spawn lake,
                            WebGL2 GPGPU) + heightfield grid,
                            splashes/wakes/foam, planar reflection (High)
  js/studio.js              Game Studios-style QA report (AETHERIA_QA)
  STUDIO.md / AUDIO.md /    production roles, ACE-Step plan,
  FACIAL.md / WATER.md      Audio2Face route, Intertidal water status
  PERFORMANCE.md            budgets, baseline, laptop test checklist
  js/combat.js              sword combat + boss AI, loads boss.glb
  js/rendering.js           post-processing, particles, audio
  js/state.js               game state, HUD, input
  js/sky.js                 sun/sky/atmosphere
  js/physics.js             movement, car & horse physics
  js/animation.js           per-frame animation, camera, main loop
  js/three.min.js           three.js (vendored)
  models/*.glb              characters, horse, car, boss, 7 trees + hero oak,
                            5 buildings, 6 props (see models/MODELS.md)
  maps/land.json            authored land: hills, river, lake, road/trail
                            elevation profiles, settlement pads, benches
  maps/land-heightmap.json  baked core height grid (321x321, delta-varint)
  maps/land-biomes.json     baked core biome grid (run-length encoded)
  maps/land-placement.json  baked core scatter-placement grid (RLE)
  maps/frontier.json        spawn, town, river, trail, nuggets, landmarks, props
  maps/city.json            Neon City centre, ground height, Nova slot
  maps/car-circuit.json     circuit centre, radii, checkpoints
  maps/boss-arena.json      arena position/radius, boss HP/poise/model
  textures/*.webp           meadow, oak leaves, city facade, boss rock/cracks
  textures/concepts/        boss 2D concept image (see models/MODELS.md
                            for exactly how each model was made)
```

## How the map and the 3D world are built (separate files)

Think of it like a real game engine: the **map** is data, the
**world** is meshes built from that data. They are different files
so they can never disagree about where the ground is.

1. **Author the map** — `assets/maps/land.json`: hills, the river,
   the lake, road/trail elevation profiles, town/city pads. This is
   the file you edit to change the shape of the land.
2. **Bake it** — `node assets/tools/bake_map.js` runs the generator
   in `assets/js/land.js` and writes three grids next to it:
   `land-heightmap.json` (ground height everywhere),
   `land-biomes.json` (grass/rock/sand/snow/... per cell) and
   `land-placement.json` (where trees/rocks may grow, X = blocked).
   It also validates the carving: river bed below water with banks
   above, lake bed below water, road on its elevation profile, no
   dry land below water, scatter never underwater.
3. **Read the map** — `assets/js/land.js` loads the compressed core
   grids, opens the old valley rim into foothills + highway passes,
   and answers `heightAt / biomeAt / placementAt` for the whole
   2,560 m world: baked grid inside, seed-generated outer land
   (districts, highways, river/lake extension) beyond.
4. **Build the 3D world** — `assets/js/world.js` streams 160 m
   terrain chunks around the camera (LOD 2.5/5/10/20 m vertex
   spacing with hysteresis, dropped skirts where detail levels
   differ — no cracks), water only on chunks that contain
   river/lake, mountain-ring impostor, clouds. Chunks near the
   player are always full detail, matching collision underfoot.
   `assets/js/outer.js` streams instanced district scatter
   (buildings, neon, trees, cactus, rocks) from per-chunk seeds.
5. **Draw the minimap** — `assets/js/minimap.js` renders a
   player-centred 920 m window of the full-world base (same biome
   + height data, hill-shaded) with highways, district markers and
   rim dots for far districts, so the minimap is the world.

Collision (`groundAt -> heightAt`), the terrain mesh and the
minimap all read step 3 — one source of truth, no glitch where
feet, mesh and map disagree.

## Run it

Serve the folder over HTTP (map/model files are fetched at runtime):

```
npx serve .
# or: python3 -m http.server 8000
```

Then open the printed URL. Opening `index.html` via `file://` still
plays with built-in map defaults, but GLB models/maps need HTTP.

### Laptop (RTX 3050) settings

- Enable hardware acceleration in the browser; if the start screen
  shows the software-rendering warning, the GPU is not being used.
- Quality **Auto** or **High** targets 60 fps at 1080p: render scale
  starts near native and is capped at 1.25, motion blur off, water
  Auto starts Medium and shrinks before resolution drops.
- **Ultra** is explicit supersampling (up to 2.25x) — a screenshot
  mode, not the 60 fps preset.
- Menu (☰) shows live fps/frame ms avg+p95/draw calls vs budget/
  triangles/render scale/resolution/texture-memory estimate/heap/
  chunks/water actual particle counts + GPU ms. Budgets and the
  laptop test checklist: `PERFORMANCE.md`.
  Console: `AETHERIA_QA.run()` for the full QA report.
- Docs: `STUDIO.md` (roles/QA), `AUDIO.md`, `FACIAL.md`,
  `WATER.md`, `PERFORMANCE.md`, `TOOLS.md`, `MEGASCANS.md`,
  `RENDERING.md`.

## Controls

WASD move · Shift sprint/gallop/boost · Space jump/leap · Drag look ·
On Ember: W walk/trot · A/D rein turn · S stop/back up ·
Wheel zoom · E ride/drive/talk · V switch character · C camera ·
T time of day · F draw sword · Click light combo · Right-click heavy ·
B block/parry · Q dodge/air-dash · Tab lock-on · Ctrl/X crouch ·
G emote · U thrust · I uppercut · R kick · ` animation library
(,/. preview all 215 clips, Shift+,/. category, P pause)

## Scanned-style surfaces (Megascans request, honest status)

Quixel Megascans are free on Fab, but claiming/downloading needs an
Epic account, so this build contains **no Megascans files**.
`js/scanned.js` ships original procedural PBR equivalents in the
same slots: correlated albedo/normal/AO/roughness for rock, cliff,
gravel, forest floor, sand, dry grass and bark; a packed detail
atlas in the terrain splat shader (slope-blended cliff rock,
distance-faded normals); displaced scanned-rock geometry in 3 LOD
tiers (320/80/20 tris) instanced across the world; hero mossy
boulders on gravel discs near spawn. `MEGASCANS.md` lists the exact
Fab assets to claim later, the Fab Standard License rules (ship
inside the game, never redistribute raw assets standalone — the
project ZIP contains no Fab assets), and the decimation/texture
budgets for swapping real scans in.

## About the models (2D image -> 3D)

**Wade, Ember (horse) and the Emberfall Giant are real image-to-3D
models**: clean reference image -> imageto3d.com Quality textured GLB
(same pipeline as Karus) -> decimated to game size (~87-89k tris,
~2.8 MB each, 1024px textures). They live in `assets/models/wade.glb`,
`horse.glb`, `boss.glb`. The Aetheria GT supercar is procedural coachwork (lofted body, clearcoat
paint, detailed wheels/interior) from `tools/make_supercar_gt.py`;
the older sculpted supercar.glb is its fallback. Nova,
trees, buildings and props are sculpted GLBs with generated-image
textures (see `assets/models/MODELS.md` per model).

**Rigging limit, honestly:** image-to-3D output is a single-mesh,
unrigged statue (0 skins, 0 animation clips) — there is no skeleton.
Smooth animation is done in `assets/js/deform.js`: GPU vertex
deformation with soft anatomical bend weights (legs/arms/neck/spine/
coat/tail/mane/ears, shadow pass included) driven by dummy joints,
every angle critically damped so idle/walk/run/ride/combat blend
without pops, plus terrain-slope alignment, contact AO and shared
fog/grade/env light for environment blending. It is not full skeletal
animation; fingers, separate sword draw and true cloth coat would
need a real rig + skin weights.

Boss glow: green is baked into base colour only (emissive was 0), so
the engine re-uses the texture as emissiveMap and pulses it — cracks
and chest core bloom, dark rock stays dark.

## Repos the user pointed at (honest labelling)

None of RaySynapse / Infinigen / Physika runs inside this browser
artifact (native C++/Blender pipelines — see `assets/RENDERING.md`).
Their techniques are borrowed: RaySynapse-style tiered shadow
cascades, auto-exposure, MSAA+sharpen, volumetric mist, quality tiers;
Infinigen-style biome scatter rules (moisture/slope/elevation ->
species, parent-child clustering) driving denser whole-map density;
Physika-style runtime verlet cape/flags, debris rigid bodies, water
splash/ripple simulation.

## Update: phone crash fix + real trees + PC peak tier

Phone black-screen fix (`Cannot read properties of null (reading
'rotation')` under a live HUD): the frame loop now isolates update
from render — a throwing update can no longer skip rendering
forever. GLB rigs fill missing joints with dummy groups, pose/combat/
deform code guards every joint, the composer falls back to direct
render on failure, WebGL context loss is handled, and the error
notice is a small auto-hiding pill that never covers the HUD.
Models load in stages (heroes -> forest -> buildings) instead of one
~14 MB burst, and phones get a capped tier (pixel ratio <= 1.5,
1024 shadows, no MSAA composer, half-res bloom, dynamic resolution
floor 0.8) so the GPU context survives. PC keeps the peak path:
High/Ultra supersampling, 4x MSAA HDR composer, 2048 shadows.

Trees: GLB species now use real per-species heights/canopy widths
(oak/pine/birch/maple/cherry/willow/dead), per-instance hue/lean/
width variation, wind sway in the leaf shader (gusting, per-tree
phase), alpha-tested depth material so shadows dapple through
canopies, leaf-litter contact discs, and backlit-leaf translucency.
Procedural forest got denser displaced canopies, saturated species
tints, more leaf cards, litter discs and a horizon pine ring on the
mountain rim. Terrain contour banding broken up with noise.
