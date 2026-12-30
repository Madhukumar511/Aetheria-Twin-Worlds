# AETHERIA — forest (SmartImposter-style distance bands)

Technique inspiration: **SamG-Coder/SmartImposter-WebGPU** (MIT
licence), a Rust/WASM + WebGPU renderer drawing 1–16M trees on an
RTX 5080 with a 420–730 MB asset pack and BC-compressed atlases.
**None of that code or those assets are used here** — AETHERIA is
Three.js/WebGL and must run on an RTX 3050 laptop and a phone.
What is borrowed is the *distance-band idea*, re-implemented
independently in `assets/js/forest.js`:

| Band | Reference | AETHERIA (WebGL) |
|---|---|---|
| Near (< ~50 m) | real meshes, dissolving to impostor | instanced low-poly species meshes in 160 m tiles; only these cast shadows; trunk collision via own spatial hash |
| Mid (to ~2 px crown) | impostor ray-march of 144 baked views in a fragment shader | cylindrical billboards from a procedural 4-species × 4-azimuth-view atlas + matching pseudo-normal atlas; alpha-test depth, wind sway, sun-side shading from the pseudo-normal |
| Far (< 2 px) | GPU compute point rasteriser, 8-byte records | GPU points, one vertex per tree, point size = projected crown px, quadrant frustum culling |
| Ground | geometric-optical canopy model, `exp(-x)` | instanced soft shade discs, darkness from `1-exp(-local density)` |
| Shadows | traced through sun-facing impostors | real shadow map for near band only; canopy discs fake the rest |

Honest deviations, by design:

- **Far threshold is ~6 px crown, not 2 px.** The world is
  2.56 km across; a 5 m crown is still ~4 px at the far rim at
  1080p, so a 2 px handover would never trigger and impostor
  fragments would cover the horizon. 6 px (≈850 m for a 5 m
  crown at 1080p) bounds fragment cost. The draw governor raises
  the threshold under pressure (points take over earlier).
- **Atlas is procedural, not rendered views.** The 1024×1024
  colour + pseudo-normal atlases are painted at load from the
  same species parameters as the near meshes (pine / spruce /
  broadleaf / willow), 4 azimuth variants each. No download,
  ~11 MB GPU with mips.
- **Counts are tens of thousands, not millions.** One
  deterministic record set (spacing 10 m desktop / 15 m phone /
  40 m software-GL, biome/district density, grove/clearing field
  and minimum trunk spacing from `mapdesign.js`) drives all
  three bands. Exact total, per-species, per-district and
  per-band counts are in `window.__forestStats` and the menu
  perf readout (`forest N trees (near a / impostor b /
  far-points c; …)`), measured from the camera each half second.
- **Handover is a complementary screen-door dissolve** (same
  fragment hash, opposite keep probability) between near and
  impostor over 42–58 m and between impostor and points across
  the far-px threshold, so a tree is never double-drawn and
  never pops out. Instances outside their band collapse in the
  vertex shader.

Density follows the authored map: Emerald Wilds and Pinefall
Highlands are dense forest, riverbanks and lake shores grow
willow/broadleaf, Snowcap is sparse snow-dusted pine, desert /
mesa / city districts grow almost nothing, and no wild tree
grows on a street, trail, road, plaza or village lot
(`designTreeAllowed`). Groves and clearings come from a
low-frequency noise field plus authored meadows/pastures;
minimum trunk spacing is enforced at placement.

Draw cost: near tiles visible (typically 2–6) + 4 impostor
quadrants + 4 far-point quadrants + canopy tiles + nearby floor
detail tiles + 1 ground-mist mesh + 1 light-shaft mesh —
reported live as `forest draws ~N` in the perf readout. RTX 3050
frame times remain unmeasured until Madhu's laptop check; audit
numbers are software GL and labelled as such.

## GroveScape V2.1-inspired forest floor & atmosphere

Visual inspiration: **Bala (@Bala3dVerse) — GroveScape V2.1**
(Blender Geometry Nodes forest add-on showcasing *Bluebell Wood*,
*Mountain Trail*, *Ancient Oak Wood*, *Autumn*, *Pine* and *Winter*
presets). **No Blender `.blend` files or external assets are imported** —
everything below is lightweight procedural WebGL instancing inside
`assets/js/forest.js`, streamed in 160 m tiles hidden past ~120 m
desktop / 80 m phone / 55 m software GL:

- **Dappled canopy shadows**: ground shade discs now use painted
  foliage-gap dappled textures instead of flat smooth circles.
- **Richer near-band species & backlighting**: conifer root flares +
  9 drooping needle tiers, broadleaf forked limbs + fuller layered
  crowns, low-frequency autumn gold/amber grove pockets, and subtle
  warm sun-facing translucency on both near meshes and impostors.
- **Bluebell Wood carpets**: instanced nodding bluebell flower spikes
  (swaying in sync with `uWindTime`) under lush broadleaf groves,
  Emerald Wilds, and the Lake Trail woods edge.
- **Mountain Trail shoulders**: trail-hugging clumped wild grasses
  (mixed lush green + dry golden tussocks), white woodland flowers,
  and scattered trail pebbles/stones sampled from `WORLD_DESIGN.paths`.
- **Ancient Oak floor**: moss cushions, fallen bark twigs/branches,
  and 3D fallen leaves/needles around trunks.
- **Low-lying ground mist & sun shafts**: 1 instanced draw call for
  drifting canopy-floor mist inside dense groves, and 1 instanced
  draw call of crossed-plane additive sun shafts angled along `sunDir`
  during low-to-mid daylight.
- **Live mood presets**: call `window.setForestMood(name)` with
  `'default'`, `'bluebell'`, `'ancient'`, `'autumn'`, `'mountain'`,
  or `'winter'` (`window.__forestPresets` lists them).
