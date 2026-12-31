# Aetheria: Twin Worlds — Mobile Performance Budget

Reference scene: `17:41` Golden Hour meadow + frontier village (`assets/js/` Three.js/WebGL engine, zero Godot).

> **Honest status note:** **`real-phone performance UNVERIFIED`** — no physical Android device is connected in this environment, so mobile FPS, 1% low, peak RAM over 5 minutes, and phone load time are not claimed.

## Budget Table (Target vs Current Implementation)

| Budget | Target | Current Status | Root Cause / Next Fix |
| --- | --- | --- | --- |
| **Draw calls (total)** | `<= 200` (main + shadow + HUD) | **UNVERIFIED in real WebView** *(prior browser baseline: `1,341–1,468`)* | **Fixes landed:** Disabled `rootFins` and mobile outer-forest (`forest.js` `nearTiles`) shadows, capped `castDist` (`48–56m`), enlarged chunk cells (`60–70m -> 110–120m`), skipped 2nd full-scene water mirror RT on mobile `low`/`med`/`auto` (using built-in Fresnel sky+sun shader), cut mobile volumetric god-ray cones `12 -> 4` (`FrontSide`, 8 segs). Measure live on phone via `F3` / tapping `#perfLine`. |
| **Visible triangles** | `500k – 1M` max | **UNVERIFIED in real WebView** *(prior baseline: `14.2M` before culling)* | **Fixes landed:** Cut mobile `grassCarpet` `1,600 -> 676` tufts (`CG_N` `40->26`, `receiveShadow=false` on mobile) and static `_tuftTarget` `1,600 -> 850` (`maxDist 54->44`, `cell 60->90`), distance-capped shadow casters, frustum/distance culling. |
| **Frame time / FPS / 1% low** | `16.6 ms` (60 FPS) / `33 ms` (30 FPS) | `CPU ms` tracked; `GPU ms: N/A` (WebGL timer ext absent) | **`real-phone performance UNVERIFIED`**. Mobile `shadowMap.needsUpdate` throttled to every 6th frame (3rd while driving), `updateStreaming()` every 15th, mobile `auto` starts at `renderScale=0.82` (`floor=0.68`, `grass=0.55`). |
| **APK size (Android)** | `<= 70 MB` (target `50–60 MB`) | **`50.99 MB`** (`53,465,266 bytes`, prev CI `53023565875`) | **PASS** — re-verified on CI after push. |
| **Load to playable** | `<= 5.0 s` | Not measured on physical mid-range phone | **`real-phone performance UNVERIFIED`**. Removed spawn water mirror RT pass on mobile. |
| **Peak RAM (5 min)** | Report peak MB | Not measured on device | **`real-phone performance UNVERIFIED`**. Gated 2s/4s `scene.traverse()` diagnostic sweeps behind `!IS_PHONE \|\| showOverlay` (keeping `collectFarSprites` every 15s) and ran `estimateTextureMB()` only once on mobile; sorted `__frameSort` in-place. |
| **Texture compression (GPU)** | ASTC / ETC2 + mipmaps | JPEG/PNG + WebGL mipmaps (uncompressed RGBA on GPU) | **FAIL** — **Root cause:** No KTX2/Basis/ASTC transcoder bundled in WebGL build. **Next fix:** Transcode 2K `pbr/*.jpg` terrain maps to KTX2/BasisU or move final build into Rust + `wgpu` engine pipeline. |
| **On-screen debug overlay** | Toggleable, OFF by default in release | **PASS** | `#perfOverlay` starts `hidden`; toggle via **`F3`** or tapping **`#perfLine`** in menu. Shows preset, FPS, CPU ms, GPU ms, Draw Calls (`R` + `M+S`), Tris (`K`), Grass count, and `renderScale`. |

## Asset Folder Sizes (`assets/`)

- `assets/models/`: `29M`
- `assets/textures/`: `21M`
- `assets/js/`: `2.1M`
- `assets/maps/`: `292K`

## Next Pending Item
- **Lighting:** Waiting for the user's next lighting file before adjusting `sky.js` / `rendering.js` colors and reflections.
- **Engine consolidation:** Rust + `wgpu` `Aetheria-Engine` remains separate until the user sends the lighting file and confirms retiring/replacing the older engine.
