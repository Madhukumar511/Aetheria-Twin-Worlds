# AETHERIA — rendering notes

## RaySynapse evaluation

[RaySynapse](https://github.com/georgevibing/raysynapse) is a native
C++23 engine targeting Direct3D12/WebGPU (PBR, cascaded shadows, AO,
screen-space reflections, volumetric fog, skeletal animation/IK,
terrain/streaming, physics, quality tiers).

**It is not used in this game, and cannot realistically be integrated
into this hosted browser artifact**: the artifact runs as a static web
page (HTML/JS/WebGL) on phones and laptops; there is no native-code or
Direct3D12 runtime, and porting a full C++ engine would break phone
playability and all existing gameplay (modes, collision, character
switch, portals).

## Techniques borrowed in the current Three.js engine

| RaySynapse technique | AETHERIA implementation |
|---|---|
| Cascaded shadows | Tiered shadow-camera extents (tight near cascade on foot/horseback, wider far cascade driving/skydiving) with texel snapping, sized per quality tier |
| Auto exposure | Smoothed eye-adaptation exposure from time of day, dusk boost and sun-facing |
| TAA | 4x MSAA composer render target + sharpen pass (TAA accumulation is not in the bundled Three.js and ghosts on fast motion) |
| AO | Baked vertex AO on GLB models + contact AO discs under actors, buildings and trees (no SSAO pass in bundle) |
| Screen reflections | PMREM environment reflections on car paint/glass; lake/river water uses a real planar reflection pass (mirrored scene render, ripple-distorted, Fresnel + depth tint + shore foam) with a frame-time governor that falls back to sky-gradient reflection on weak GPUs |
| Volumetric fog | Layered drifting mist volumes over river/meadows, densest at dawn/dusk, over distance fog |
| Quality tiers | Auto / Ultra / High / Medium / Low presets drive shadow cascade size, mist, AO, bloom, motion blur, grass density and pixel ratio with dynamic resolution |
| PBR | MeshStandard/Physical materials, clearcoat paint, generated-image textures baked into GLB models |
| Terrain/streaming | Heightfield terrain, sector-chunked instanced trees, distance streaming of building groups |
| Physics | Custom car (inertia/grip/drift/weight transfer) and horse (gait/turning inertia/stamina) models with swept multi-circle collision |

## Desktop/laptop priority

The game is built desktop-first (keyboard/mouse/gamepad, pointer-lock
mouse look on click, Esc releases). On desktop (fine pointer, wide
viewport) it defaults to the High tier: full pixel ratio, 2048 shadow
cascade, full grass, ~660 instanced GLB trees and denser biome scatter;
Ultra supersamples to 2.25x render scale. Phone support is best-effort
(touch joystick/buttons, Auto tier) and does not cap desktop quality.
WebGPU: the bundled Three.js build contains no WebGPURenderer, so the
game runs WebGL2 with 4x MSAA; RaySynapse-style techniques above are
implemented in that pipeline rather than via a WebGPU engine switch.

## Infinigen evaluation

[Infinigen](https://github.com/princeton-vl/infinigen) (BSD-3) is a
Blender-based procedural generator for photorealistic nature/indoors,
exporting OBJ/USD. **It was not used to generate this game's assets**:
Blender/Infinigen is not available in this build environment, and its
photorealistic exports would need heavy decimation/retopology to run
in a browser at desktop frame rates. No asset here came from Infinigen.

Its procedural-generation principles are applied in the current
pipeline instead: biome rules drive scatter (moisture near the river
-> ferns/bushes, slope -> boulder clusters, elevation -> pine/dead
trees and sparse hardy bushes, town proximity -> cherry trees),
parent-child clustering with size variation, per-instance tint/material
variation, and species selection by habitat for the 7 GLB tree types.

## Combat / boss tools evaluation

Reference boss post tools (Godot, mcp-for-blender, TRELLIS image-to-3D,
mesh2motion rigging, LimboAI, Terrain3D, Effekseer) were not used.
Equivalents here: GLB joint rig + procedural pose animation, hand-built
boss AI state machine (chase/windup/strike/recover/stagger, phases),
particle/trail effects in Three.js.

Physika (Blender physics add-on) was not used to bake assets — no
Blender in this environment. Its principles are applied at runtime:
simulated cape cloth, debris rigid-body chunks with gravity/bounce,
splash droplets, impact particles.

## Update: real image-to-3D models + smooth deformation animation

Wade / Ember / Emberfall Giant are now real imageto3d.com GLBs
(single-mesh, unrigged). `assets/js/deform.js` animates them with GPU
vertex deformation (soft anatomical bend weights, shadow depth pass
included) driven by critically-damped dummy joints — idle/walk/run/
ride/combat/gait transitions blend smoothly; terrain-slope alignment,
contact AO, shared fog/grade/env light blend them into the world.
This is not skeletal animation (no rig exists to play clips on).
Boss green glow was baked into base colour only; engine pulses it via
emissiveMap + bloom + point light.

Horse controls rebuilt: W walk/trot, Shift gallop, A/D rein turn with
banking lean + neck/head bend, S brake/back up, Space leap, E
mount/dismount with arc + leg swing-over, gait-blended leg patterns
(walk 4-beat / trot diagonal / gallop pairs), stamina, hoof dust.

World density raised desktop-first (Infinigen-style biome rules):
540 GLB trees, 9 hamlets, 26 farmsteads, denser far scatter/grass/
flowers/rocks across the whole map, finer terrain mesh.

## Update: phone tier + tree rendering

Device tiers in `core.js`/`state.js`/`rendering.js`: desktop =
supersampling to 2.25x, 4x MSAA HalfFloat composer, full-res bloom,
2048 shadow cascade, 16x anisotropy. Phone = pixel ratio <= 1.5,
no-MSAA composer, half-res bloom, 1024 shadows, 4x anisotropy,
dynamic resolution down to 0.8 with bloom/grass shedding. Frame
loop isolates update/render and falls back from composer to direct
render; context-lost/restored handled. Leaf materials (GLB +
procedural) share a wind-sway vertex patch with gusting and
per-instance phase; GLB leaf depth material is alpha-tested so
canopy shadows dapple. Deform shader reverse-smoothstep rewritten
manually (GLSL smoothstep edge0>=edge1 is undefined on some phone
GPUs).

## Update: land-first rebuild + daylight lighting

The land is now built from separate map files, not one noise
function: `assets/maps/land.json` authors the valley (hill masses,
river channel with floodplain, lake, waterfall bluff, road/trail
elevation profiles, town/spawn/homestead/arena pads, hamlet
benches, Neon City plateau, mountain rim). `assets/js/land.js`
turns that into baked grids — `land-heightmap.json` (321x321
heights), `land-biomes.json` (splat/biome per cell) and
`land-placement.json` (where forest/meadow/rocks/reeds may
scatter) — which the game loads at runtime; the generator only
reruns in-browser as a file:// fallback. The road is a cut/fill
bench following its authored profile (bridge span masked so the
channel stays open), the river bed is always below water level
and its banks always above it, and vegetation scatter follows
the placement map (pines in forest cells, oaks on meadow cells,
grass/flowers only on grass biomes). Ground shading is a splat
shader: one detail texture per biome blended by the biome grid,
macro tint in vertex colours, matte finish (no sky sheen).

Lighting is balanced daylight first: the game starts at 10:24
with a moderate sun, strong hemisphere sky fill, fog pushed to
aerial-perspective distance (280-980 m), small sun glare only
near the disc, low bloom and a near-neutral grade. Golden hour,
dusk and night remain on the TIME slider / T key as presets
instead of a permanent wash over the scenery.
