# Credits & Open-Source Stack

## Animations (Shipped in GLBs)
- **Quaternius — Universal Animation Library 1 & 2** (`UAL1.glb`, `UAL2.glb`)
  - License: **CC0 1.0 Universal (Public Domain Dedication)** — https://creativecommons.org/publicdomain/zero/1.0/
  - Author: `@Quaternius` (https://quaternius.com/)
  - Retargeted onto Wade's 58-bone skeleton (`22` clips) and the 3 humanoid 49-bone bosses (`Emberfall Giant`, `Lava Golem`, `Swamp Brute` — `8` clips each) via [`tools/retarget_ual_to_glb.py`](tools/retarget_ual_to_glb.py) with world-space quaternion delta math, T-pose/I-pose/A-pose limb alignment, and root-motion stripping.
  - Note: Raw `UAL1.glb`/`UAL2.glb` source packs (41 MB) are **not** bundled in the APK — only the compact retargeted animation tracks are embedded inside the shipped models.

## Open-Source Optimization Tools (Recommended Production Pipeline)
- **glTF-Transform** (`donmccurdy/glTF-Transform`, MIT) — CLI & SDK for pruning, deduplicating, resampling animations, and resizing/compressing GLBs.
- **KTX2 / Basis Universal** (Khronos Group, Apache-2.0) — GPU-compressed textures (transcodes to ASTC/ETC2 on Android) that cut 2K texture VRAM from ~22 MB down to ~1–3 MB per texture.
- **Meshoptimizer** (`zeux/meshoptimizer`, MIT) — vertex/index cache optimization and compact mesh/animation compression.
- **@three.ez/instanced-mesh** (`agargaro/instanced-mesh`, MIT) — enhanced Three.js `InstancedMesh2` with per-instance frustum culling, dynamic BVH, LOD, and shadow LOD for high-density foliage/props.
- **Three.js** (MIT) — WebGL rendering runtime.
