# Megascans in AETHERIA — status, licence, swap list

## Current status (2026-12-29): no Megascans files in this build

Quixel announced the full Megascans library is free again on Fab
(https://quixel.com/news/update-megascans-are-going-free-again).
Claiming/downloading from Fab needs an Epic Games account — there is
no public no-account download or API the builder could use, and the
builder must not use the user's account credentials. So this build
contains **zero Megascans files** and must not be described as using
Megascans assets.

What shipped instead (`assets/js/scanned.js`): original procedural
PBR equivalents in the exact slots a Megascans swap would occupy —

- Correlated scanned-style surfaces: one height field drives albedo,
  tangent-space normal, packed AO/roughness (ORM) and a packed
  terrain-detail atlas (normal XY + AO + roughness in one sampler,
  so phone GPUs stay within fragment texture-unit limits).
  Surfaces: rock, cliff strata, gravel/dirt, forest floor, sand,
  dry grass, bark, grass detail, snow detail, wood detail,
  roof-shingle detail.
- Terrain splat shader samples that detail per biome at the same
  world scales as the albedo layers, blends steep slopes to cliff
  rock, and fades detail normals with distance (no shimmer).
- Displaced scanned-rock geometry in 3 LOD tiers
  (320 / 80 / 20 triangles), flat scan facets, baked moss/cavity
  vertex colours, instanced with chunk culling + distance cutoffs
  across the core valley, far scatter, lake/waterfall rocks, trail
  stones, road debris, boss arena and the outer districts.
- Bark detail over procedural trunks/logs/stumps and over the GLB
  tree bark; rock detail over the boulder prop; hero mossy boulders
  on gravel grounding discs near spawn.
- Texture sizes are capped for the web: 320px surfaces on desktop,
  224px on phones, 160px on software GL (detail-only maps smaller).
  No download cost — everything is generated at load.

## Licence rules that govern a real swap (Fab Standard License)

Summary at https://www.fab.com/eula (the full EULA text binds):

- Use commercially or privately, modify, and commercially
  distribute **your project** with the assets incorporated.
- Use with any compatible tool — not limited to Unreal Engine.
- Share with collaborators on the same project, including via a
  private repository.
- **Do not resell or redistribute the assets on a standalone basis**
  (free or paid), or let others do the same.

Practical consequences for this game:

1. Shipping Megascans **inside the playable game** is the intended
   use. Offering the raw GLB/texture files as a separate download,
   asset pack, or public source repo is not.
2. `assets/aetheria-twin-worlds.zip` is a downloadable project
   bundle. It currently contains **no Fab/Megascans assets** (only
   this project's own code, models and procedural equivalents), so
   it is safe as-is. If real Megascans are swapped in, raw Fab files
   must be removed from any public ZIP/repo — keep the ZIP
   source-only (code + docs + own assets) or share the full project
   privately with collaborators only. The in-game copies stay.
3. Keep a licence record per claimed asset: listing title, seller
   (Quixel Megascans), date claimed, licence shown on the listing,
   and a screenshot. Verify each listing still shows Free +
   Standard License before claiming; listings can change.
4. Megaplants are Unreal `.uasset` vegetation for the Procedural
   Vegetation Editor — not directly usable in this three.js game.
   Megascans static assets ship as FBX/glTF and are the right pool.

## Exact Fab assets to claim (search the exact title)

Seller page: `fab.com/sellers/Quixel%20Megascans`. Search each exact
title there, confirm Free + Fab Standard License, claim to the Epic
account library, then download the glTF variant.

| Game slot (current procedural equivalent) | Fab asset title to claim | Use |
|---|---|---|
| Rock scatter LOD0/LOD1 (`SCAN_ROCK.lod0/lod1`, `MAT.scanRock`) | Grassland Pakistani Rock Boulder Stone Medium 08 | Hero/medium boulders |
| Rock scatter variant | Grassland Pakistani Rock Boulder Stone Medium 18 | Second silhouette so scatter does not repeat |
| Mossy boulders near spawn/forest | Japanese Mossy Boulder | Hero props |
| Lichen rocks, high ground | Lichen Rock | Slope/highland scatter |
| Rock formations, waterfall, arena ring | Mossy Rock Formation | Clustered formations |
| Cliff terrain layer (`texCliff` / detail tile 2) | Granite Cliff | Cliff surface + formation |
| Cliff variant | Rock Cliff | Second cliff surface |
| Distant hero cliff (use sparingly, decimate hard) | Massive Nordic Coastal Cliff | Landmark only |
| Forest floor layer (`texForestFloor` / tile 6) | Forest Floor Compost | Forest biome ground |
| Moss patches / forest blend | Moss Patch | Decal/blend layer |
| Dirt layer (`texDirt` / tile 3) | Dirt Patch | Trails, clearings |
| Gravel discs + path shoulders | Ground Gravel | Gravel grounding, roads |
| Town ground | Flagstone Floor | Dustfall town pads |
| Bark (`MAT.trunk`, GLB tree bark) | Pine Bark | Pine trunks, logs |
| Bark variant | Alder Branch Bark | Broadleaf trunks, branches |
| Stone architecture (`MAT.stone`) | Historic Pakistan Street Facade Stone Ornate | City/town stone facades |
| Brick modular walls | Historic Pakistan Street Wall Brick Modular 01 | Modular walls |
| Weathered plaster | Historic Pakistan Street Wall Plaster Weathered | Building walls |
| Wood arch/trim | Historic Pakistan Street Arch Wood L | Wooden architecture trim |
| Frontier prop | Rusty Gas Tank | Town/homestead prop |
| Lantern prop | Japanese Stone Lantern | Trail/town dressing |
| Lamp prop | Japanese Wooden Lamp | Town dressing |

Titles above were verified against Fab search results / published
credits on 2026-12-29; availability and price on each listing must
be re-checked at claim time.

## Swap pipeline (when the assets are downloaded)

Raw Megascans glTF variants are far too heavy for a browser game
(multi-MB meshes, 4K–8K textures). For every asset:

1. **Pick the smallest sufficient variant** at download (lowest
   texture resolution that still reads at game distance).
2. **Decimate** (Blender Decimate / meshoptimizer `gltfpack -si`):
   hero boulder LOD0 3k–8k tris, scatter LOD0 800–2k, LOD1 300–800,
   LOD2 80–200. Keep the existing instancing + chunk culling; swap
   geometry into `SCAN_ROCK.lod0/lod1/lod2` slots.
3. **Textures**: albedo + normal at 1024px max (512px for scatter),
   pack AO/roughness/metalness into one ORM texture at 512px,
   export WebP (or KTX2/Basis if a transcoder is added). Delete
   displacement/height maps — the normal map carries the detail at
   game scale. Total budget: under ~1.5 MB per hero asset,
   under ~400 KB per scatter asset, compressed.
4. **Normalise**: metres, pivot at ground contact centre, +Y up,
   freeze transforms, one material per asset where possible.
5. **Wire in**: replace the procedural set in `scanned.js`
   (`SCAN_PBR.rock/cliff/gravel/forest/bark/...`) or load the GLB in
   `models.js` like the existing props; keep `userData.scanPBR` so
   `realism.js` does not overwrite the maps. Terrain layers keep
   sampling the packed detail atlas — rebuild the atlas tiles from
   the Megascans normal/AO/roughness maps at 320px.
6. **Verify**: cold load time, phone FPS, texture-unit count in the
   terrain shader, and that no raw Fab file is exposed as a
   standalone download (see ZIP rule above).
