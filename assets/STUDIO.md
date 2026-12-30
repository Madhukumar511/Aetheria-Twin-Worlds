# AETHERIA — studio production / QA (browser build)

This build follows the Claude Code Game Studios *role structure* for
production and QA. That template is a set of agent/role definitions,
not a game engine, and it was not "run inside" the browser. The roles
map to real checks in this repo:

| Role | Responsibility here | Evidence |
|---|---|---|
| Producer | Scope split: browser completion build for the RTX 3050 laptop; native Unreal package is separate and outside this Space | README laptop notes |
| QA lead | Nina's P0/P1 checklist: loading gate, terrain/road validation, transitions, combat/boss/nuggets, laptop perf readout, no phone controls on laptop | `assets/js/studio.js` (`AETHERIA_QA.run()`, `window.__studioReport`) |
| Design | Goal line, onboarding (WASD/E/Shift/Space first, advanced controls collapsible), subtitles | `index.html`, `state.js` |
| Engineering | Streamed 160 m chunks + LOD, instancing, dynamic resolution, water auto-shrink before rescale | `world.js`, `outer.js`, `animation.js`, `water.js` |
| Animation | Distance-driven IK gait (zero-skate stance), horse 4-beat/trot/gallop offsets, deform joint clamps, sword trail from blade tip/base | `locomotion.js`, `deform.js`, `combat.js`; numeric checks in `studio.js` |
| Audio | Synthesized WebAudio state machine with crossfades; ACE-Step prompts/specs only | `rendering.js`, `AUDIO.md` |
| Facial | Subtitles + NPC jaw/lip viseme fallback; Audio2Face route documented, not used | `animation.js`, `FACIAL.md` |
| Water | Heightfield ripple sim + bounded hero volumes, compatibility label | `water.js`, `WATER.md` |
| Tools | Honest tool status; no fake Unreal/Blender/Audio2Face/ACE-Step claims | `TOOLS.md` |

## QA report

Open the browser console after load and run:

```js
AETHERIA_QA.run()
```

It returns (and stores on `window.__studioReport`) map validation,
ring-road max step, fast-travel landing coordinates/safety, gait
skate error, horse gait offsets, nugget/boss/combat state, audio
states, water tier/volumes/colliders, device class, hero-model gate
state and the live perf object. It never mutates gameplay.

## Completion checklist status

- Loading: staged real progress (maps, textures, engine, world build,
  Wade load/verify), 20 s still-loading notice, 45 s timeout with
  Try again; Play stays gated on the exact imageto3d Wade being
  loaded and verified visible. The procedural Wade never renders.
- Terrain/roads: `validateMap()` 0 failures on generated grids
  (river/lake beds, road profile, no dry land below water, scatter
  never underwater, spoke highways max step 4.73 m/15 m, district
  pads, outer dry land). Ring road and fast-travel landings are
  sampled with coordinates in the QA report.
- Transitions: mode/character/fast-travel/reset/death all clear keys,
  joystick, jump queue, combat state, subtitle, engine gain and
  camera smoothing (`cleanupModeState`).
- Combat: sword hits flash the boss bar, boss death/respawn and
  player death/respawn reset the fight, 8th nugget triggers the
  victory sting + subtitle + win card.
- Laptop: capability-based desktop detection (fine pointer + hover,
  not width), so no joystick/buttons on a laptop even in a narrow
  window; High/Auto render scale capped at 1.25 (Ultra is explicit
  supersampling), motion blur off by default on desktop tiers,
  dynamic resolution reacts at EMA > 19.5 ms after water shrinks.
- Perf readout (menu): fps, frame ms, draw calls, triangles, render
  scale, internal resolution, texture-memory estimate, texture/
  geometry counts, quality preset, audio state, water tier/sim
  size/sim ms/draw estimate/splash/hero volume/target-vs-actual
  particles. Software-GL audit numbers are not RTX 3050 numbers;
  60 fps at 1080p on the laptop still needs Madhu's device check.
