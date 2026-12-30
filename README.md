# AETHERIA — Twin Worlds

Open-world browser game built with Three.js/WebGL: a surreal frontier
valley (Wade, horse Ember, sword combat, Emberfall Giant boss) and Neon
City (Nova), plus portal Car Mode circuit and Sky Dive. Desktop/laptop
first, playable on phones.

**Big world:** 2,560 m x 2,560 m (6.55 km2, playable radius 1,140 m).
The authored core valley is baked map grids; the outer 8 districts
(Neon Strip, Aurelia Heights, Sunspire Dunes, Emerald Wilds, Serenity
Lake, Red Mesa, Pinefall Highlands, Snowcap), ring + spoke highways,
second lake and river extension are seed-generated in `assets/js/land.js`.
Terrain (160 m chunks, LOD + skirts), forest distance bands and instanced
scatter stream around the player. Goal: recover 8 gold nuggets across
the Twin Worlds.

## Run it

Serve the folder over HTTP (map/model files are fetched at runtime):

```
npx serve .
# or: python3 -m http.server 8000
```

Then open the printed URL. Opening `index.html` via `file://` still
plays with built-in map defaults, but GLB models/maps need HTTP.

Laptop: enable hardware acceleration in the browser. Quality **Auto**
or **High** targets 60 fps at 1080p on an RTX 3050-class GPU; **Ultra**
is explicit supersampling (screenshot mode). The menu (☰) shows live
fps / frame ms / draw calls vs budget / render scale / water particle
counts. Console: `AETHERIA_QA.run()` for the full QA report.

## Project structure (separate files, not one HTML file)

```
index.html                  entry page only (HUD + start screen)
assets/
  css/game.css              all styles
  js/loader.js              fetches maps + textures, loads modules in order
  js/core.js                utils, renderer/scene
  js/land.js                land generator + height/biome/placement sampling
  js/mapdesign.js           authored map: zones, Dustfall village plan,
                            path network, clearings/groves (MAP.md)
  js/forest.js              distance-band forest: near meshes / impostor
                            atlas / far points + canopy shading (FOREST.md)
  js/world.js               streamed terrain chunks, water, mountain ring
  js/outer.js               outer districts, highways, fast travel
  js/minimap.js             920 m player-centred minimap from land data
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
  js/combat.js              sword combat + boss AI
  js/deform.js              smooth animation for unrigged image-to-3D models
  js/locomotion.js          distance-driven IK gait, jump state machine
  js/animlib.js             215-clip procedural animation library
  js/animation.js           per-frame animation, camera, main loop
  js/water.js               GPU particle hero water + heightfield grid,
                            splashes/wakes/foam, planar reflection (High)
  js/textures.js            procedural + photo textures
  js/scanned.js             procedural PBR scanned-style surfaces
  js/realism.js             normal maps/AO, verlet cape cloth
  js/toolbox.js             rigid bodies, VFX, navmesh crowd, PBR, noise
  js/models.js              GLB loading & placement (models/MODELS.md)
  js/wade-worker.js         off-main-thread Wade GLB parse/verify
  js/rendering.js           post-processing, particles, audio
  js/state.js               game state, HUD, input
  js/sky.js                 sun/sky/atmosphere
  js/physics.js             movement, car & horse physics
  js/studio.js              QA report (AETHERIA_QA)
  js/three.min.js           three.js (vendored, MIT — see THIRD-PARTY-NOTICES.md)
  models/*.glb              Wade, Ember (horse), Nova, Emberfall Giant,
                            supercars, 7 trees + hero oak, 5 buildings, 6 props
  maps/*.json               authored land + baked height/biome/placement
                            grids, frontier/city/car-circuit/boss-arena data
  textures/*.webp           meadow, oak leaves, city facade, boss rock/cracks
  tools/bake_map.js         re-bake map grids from land.json
  tools/make_supercar_gt.py Aetheria GT car generator -> models/supercar-gt.glb
  *.md                      design/perf docs: README (full), MAP, FOREST,
                            WATER, PERFORMANCE, ANIMATIONS, CAR, RENDERING,
                            MEGASCANS, TOOLS, STUDIO, AUDIO, FACIAL
```

Full design notes: `assets/README.md`. Map/world pipeline (author ->
bake -> sample -> build -> minimap, one source of truth) is documented
there too.

## Controls

WASD move · Shift sprint/gallop/boost · Space jump/leap · Drag look ·
Wheel zoom · E ride/drive/talk · V switch Wade/Nova · 1/2/3 Open World /
Car / Sky · C camera · F draw sword · Click light combo · Right-click
heavy · B block/parry · Q dodge/air-dash · Tab lock-on · H minimal HUD ·
M mute · T time of day · Ctrl/X crouch · G emote · U thrust · I uppercut ·
R kick · ` animation library

## Models and assets

Wade, Ember (horse) and the Emberfall Giant are real image-to-3D models
(reference image -> imageto3d.com textured GLB -> decimated/quantized to
game size). They are unrigged single meshes; smooth animation is GPU
vertex deformation in `assets/js/deform.js`. The Aetheria GT supercar is
procedural coachwork from `assets/tools/make_supercar_gt.py`. Nova,
trees, buildings and props are sculpted GLBs with generated-image
textures. Per-model provenance: `assets/models/MODELS.md`.

This repo contains **no Fab/Quixel Megascans assets** — scanned-style
surfaces are original procedural PBR equivalents (`assets/js/scanned.js`,
`assets/MEGASCANS.md`). Third-party code/licences:
`THIRD-PARTY-NOTICES.md`.
