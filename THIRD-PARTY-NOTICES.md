# Third-party notices

## three.js (vendored runtime)

`assets/js/three.min.js` is three.js (r186), MIT License.
Copyright (c) 2010-2025 three.js authors. https://threejs.org

> Permission is hereby granted, free of charge, to any person obtaining
> a copy of this software and associated documentation files (the
> "Software"), to deal in the Software without restriction, including
> without limitation the rights to use, copy, modify, merge, publish,
> distribute, sublicense, and/or sell copies of the Software, and to
> permit persons to whom the Software is furnished to do so, subject to
> the following conditions: the above copyright notice and this
> permission notice shall be included in all copies or substantial
> portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT
> WARRANTY OF ANY KIND.

## Technique references (no code or assets used)

- **SamG-Coder/SmartImposter-WebGPU** (MIT) — distance-band forest idea
  only; re-implemented independently in `assets/js/forest.js`
  (see `assets/FOREST.md`). None of its code/assets are included.
- **CC0Tree** (CC0-1.0) — identified as a safe reference; its files were
  not extracted or integrated. LOD1 tree variants are original geometry
  (see `assets/models/MODELS.md`).
- RaySynapse / Infinigen / Physika — techniques borrowed, nothing runs
  from those repos (see `assets/RENDERING.md`).
- Short's tools (Godot/Jolt/Recast/...) — equivalents re-implemented in
  `assets/js/toolbox.js` (see `assets/TOOLS.md`).

## Assets

- **No Fab / Quixel Megascans files** are included. Scanned-style
  surfaces are original procedural PBR equivalents
  (`assets/js/scanned.js`, `assets/MEGASCANS.md`).
- Wade / Ember (horse) / Emberfall Giant GLBs were produced by the
  author via imageto3d.com from reference images; Nova, trees,
  buildings, props and textures are author-generated/sculpted
  (per-model provenance in `assets/models/MODELS.md`).
