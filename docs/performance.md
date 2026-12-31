# Aetheria: Twin Worlds — Mobile Performance Budget

Reference scene: `17:41` Golden Hour meadow + frontier village (`assets/js/` Three.js/WebGL engine, zero Godot).

> **Honest status note:** **`real-phone performance UNVERIFIED`** — no physical Android device is connected in this environment, so mobile FPS, 1% low, peak RAM over 5 minutes, and phone load time are not claimed.

## Budget Table (Target vs Current Implementation)

| Budget | Target | Current Status | Root Cause / Next Fix |
| --- | --- | --- | --- |
| **Draw calls (total)** | `<= 200` (main + shadow + HUD) | **UNVERIFIED in real WebView** *(prior browser baseline: `1,341–1,468`)* | **Fixes landed:** Disabled `rootFins` shadows, capped `castDist` (`48–56m`) on `pineClusters`/`oakClusters`/`logs`/`stumps`/`rocks`/`heroRocks`, enlarged chunk cells (`60–70m -> 110–120m`) cutting `InstancedMesh` count ~2.5–3×, tightened `__drawScale` governor (`<= 200` trigger, `0.55` floor). Measure live on phone via `F3` / tapping `#perfLine`. |
| **Visible triangles** | `500k – 1M` max | **UNVERIFIED in real WebView** *(prior baseline: `14.2M` before culling)* | **Fixes landed:** Distance-capped shadow casters + `cell: 120` frustum/distance culling + grass scaling via `setGrass`. |
| **Frame time / FPS / 1% low** | `16.6 ms` (60 FPS) / `33 ms` (30 FPS) | `CPU ms` tracked; `GPU ms: N/A` (WebGL timer ext absent) | **`real-phone performance UNVERIFIED`**. Dynamic resolution governor reacts at `ema > 19.5ms` (desktop) / `21.0ms` (mobile), floor `0.70`, ceiling `1.00` mobile. |
| **APK size (Android)** | `<= 70 MB` (target `50–60 MB`) | **`50.98 MB`** (`53,461,170 bytes`, prev CI `52997047107`) | **PASS** — re-verified on CI after push. |
| **Load to playable** | `<= 5.0 s` | Not measured on physical mid-range phone | **`real-phone performance UNVERIFIED`**. |
| **Peak RAM (5 min)** | Report peak MB | Not measured on device | **`real-phone performance UNVERIFIED`**. Removed per-500ms `Array.prototype.slice` alloc on `__frameSort` (now sorted in-place). |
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
