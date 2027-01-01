# Aetheria: Twin Worlds — Mobile Performance & Size Budget

Reference scene: `17:41` Golden Hour meadow + frontier village (`assets/js/` Three.js/WebGL engine).

> **Honest status note:** **`real-phone performance UNVERIFIED`** — no physical Android device is connected in this environment, so mobile FPS, 1% low FPS, peak RAM over 5 minutes, thermal throttling behavior, and real-phone load time are not claimed.

## Size Budget (Updated per Madhu: `<= 180 MB` APK Cap)

| Asset Category | Current Size | Cap / Target | Notes |
| --- | ---: | ---: | --- |
| `assets/models/` (GLBs) | `34.54 MB` (`36,220,944` B) | `<= 85 MB` | Largest: `boss.glb` (4.7M), `horse.glb` (3.3M), `wade-rigged.glb` (3.3M), `tree-cherry.glb` (2.2M), `wade.glb` (2.1M) |
| `assets/textures/` (`pbr/` + sky/grass) | `20.00 MB` (`20,969,188` B) | `<= 70 MB` | Largest: `grass_normal.jpg` (1.7M), `forest_normal.jpg` (1.6M), `dirt_normal.jpg` (1.5M), `dirt_albedo.jpg` (1.4M), `asphalt_albedo.jpg` (1.4M) |
| `assets/js/` (engine + Three.js) | `1.99 MB` (`2,087,963` B) | `<= 5 MB` | Classic scripts loaded by `loader.js` |
| `assets/maps/` (JSON layouts) | `0.26 MB` (`271,169` B) | `<= 2 MB` | Heightmap, biomes, districts, circuit, arena |
| `assets/audio/` (planned) | `0 MB` (procedural Web Audio) | `<= 15 MB` | Room for ambience / SFX / music under raised cap |
| **Total Android APK** | **`57.05 MB`** (`59,822,653` B at `f39490e`) | **`<= 180 MB`** | **`~122.9 MB` headroom** for KTX2/ASTC textures, HD models + LODs, water normal/flow/foam maps, HDRI 1024x512, and audio |

## Performance Budget Table

| Budget | Target | Current Status | Notes |
| --- | --- | --- | --- |
| **Draw calls (total)** | `<= 200` mobile / `<= 350` desktop | **UNVERIFIED in real WebView** *(headless SwiftShader `e1b9959`: `925` incl. shadow/unbatched pre-slice)* | Cloud dome uses 1 draw call (replaced 18-28 sprites). |
| **Visible triangles** | `500k – 1M` max | **UNVERIFIED in real WebView** *(headless SwiftShader: `~366k`)* | Measure live on phone via `F3` / tapping `#perfLine`. |
| **Frame time / FPS / 1% low** | `16.6 ms` (60 FPS) / `33 ms` (30 FPS) | **`real-phone performance UNVERIFIED`** | Mobile `auto` starts at `1.35x` DPR, normal floor `1.0x`, **thermal emergency floor `0.85x`** after sustained `>26 ms` EMA breach (with hysteresis recovery `<14.5 ms`). |
| **Cloud dome pixel cost** | Tiered per preset | **Implemented (Group 1)** | Phone `auto`/`med`: 3 FBM octaves without extra domain warp; `low`: 3 octaves, no self-shade; desktop/`high`/`ultra`: 5 octaves full domain warp. |
| **Grass carpet buffer upload** | Partial edge upload (`O(N)`) | **Implemented (Group 2)** | Uses `addUpdateRange()` on changed edge rows/columns instead of uploading the full buffer (`64 KB + 12 KB` mobile) every cell step; refreshes parked-car exclusion even when standing still. |
| **Shadow pacing** | `<= 2` frame interval on mobile `auto`, light-space texel-snapped | **Implemented (Group 3)** | Refreshes every 2nd frame while moving/driving/fighting on mobile `auto`/`high` (idle cached every 4th frame); light-space texel snapping stops diagonal shimmer. |
| **Texture compression (GPU)** | KTX2 / ASTC + mipmaps | **FAIL (pending Group 7)** | Currently JPEG/PNG decoded to uncompressed RGBA on GPU. Budget raised to `<= 180 MB` to accommodate ASTC/KTX2 + LOD chains. |
| **On-screen debug overlay** | Toggleable, OFF by default | **PASS** | `#perfOverlay` starts `hidden`; toggle via **`F3`** or tapping **`#perfLine`**. Reports `thermal: ACTIVE (0.85)` if emergency floor triggers. |

## Pending Groups (STOPPED after Groups 1+2+3 for Madhu approval)
- **Group 4:** Near-player subdivided `64x64` water patch with Gerstner displacement, mobile planar reflection (`384px` / `512px`), flow map, buoyancy bob, KTX2 water maps.
- **Group 5:** Time-sliced world build (`<=8 ms/frame`), KTX2 GPU-ready textures, pre-warm streamed bosses/car/city materials, resize prealloc.
- **Group 6:** Flower slope rejection, grass sink/slope-align, boss bounding-box feet grounding, capsule/blob contact AO under actors/car.
- **Group 7:** KTX2/ASTC cook (`6x6`/`4x4`), 4K terrain/hero where visible, tree LOD chains, coverage-preserving alpha mips, `1024x512` HDRI.
- **Group 8:** Sky final polish (clean sun disk/halo, matching horizon haze band, night stars/moon, optional projected cloud shadows).
