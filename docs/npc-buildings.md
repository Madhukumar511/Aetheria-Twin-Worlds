# AETHERIA — 4 NPC Buildings for Antigravity

Image-to-3D building models for important NPC workplaces. Each model is a single
fused textured mesh, decimated to about 20,000 triangles. Fronts come from the
reference images in `images/`; backs are inferred by the generator, not captured.

## Important model truth — read first

- **No interior.** These are fused shell meshes. The forge bay, saloon porch,
  boutique shop window and clinic porch look open in texture/geometry, but there
  is no walkable room, floor plan, stairs or separate door mesh inside.
- **No door animation.** Doors are fused into the mesh (saloon swing doors and
  clinic door are texture/geometry blobs, not separate objects).
- **Collision:** add invisible collision boxes yourself — one main box per
  building footprint, plus porch/balcony/awning boxes where listed. Do not use
  the raw mesh as collider (wavy surface, fused base slab).
- **Door/entrance:** place a door trigger volume in front of the entrance.
  On interact, either teleport/fade to a separate interior scene you build, or
  open a shop/dialogue UI. Do not let the player walk into the fused mesh.
- **Base slab:** every model has a fused flat ground slab from the reference
  image. Sink it slightly below terrain/road level or cover its edge with
  pavement/dirt so it does not look like a floating plate.
- **Scale:** models are normalised (~0.95 units wide). Scale uniformly to the
  suggested width below; depth/height follow from the model proportions.
  Feet/base at model min-Y; ground the base, then sink slab ~0.05–0.1 m.
- **Orientation:** entrance/front faces **-Z** in model space (verified in
  render check). Rotate so front faces the road/player path.
- **Signs are blank** on saloon and boutique. Add your own sign mesh/text
  ("SALOON", "SOFIA'S BOUTIQUE") in front of the blank board; do not rely on
  baked text — there is none readable.
- **LOD:** 20k tris is fine near/mid distance. Beyond ~60 m swap to a simple
  box+roof HLOD with flat colours, or hide detail buildings behind fog/LOD
  streaming like the NPCs. Do not load all full buildings + 20 NPCs at spawn
  if the player is far away. One material/draw call per building — keep it so.

## Buildings

### 01 — Elias Thorn Forge — `models/building-01-elias-forge.glb`
- NPC: Elias Thorn, blacksmith (NPC 01). Repair/upgrade/sell metal parts.
- Placement: Dustfall frontier village, forge yard beside main street, open
  bay facing street so player sees Elias hammering at the anvil.
- Suggested size: **9.0 m wide × 9.1 m deep × 5.8 m high** (incl. chimney).
- Entrance: open forge bay, no door. Elias `Task_Hammer` spot under the bay
  roof near fused anvil; player talk trigger at bay edge, keep player out of
  the dark fused interior with a collision box across the bay back half.
- Collision: main box for stone house part + two post boxes + bay back box.
- Flaws (visual check): front bay interior very dark, anvil/forge/tools are
  fused blobs; roof shingles wavy/melted; stone side wall texture smeared;
  back is plain wood with faint ghost windows, no stone, no back door; roof
  ridge dips slightly. Chimney reads well.

### 02 — Rosa Delgado Saloon — `models/building-02-rosa-saloon.glb`
- NPC: Rosa Delgado, saloon keeper (NPC 03). Food/drink/rumours/bounty board.
- Placement: frontier main street, porch facing street, near sheriff office.
- Suggested size: **10.0 m wide × 9.5 m deep × 7.4 m high** (two storeys).
- Entrance: centre porch steps + fused swing doors. Door trigger on porch;
  interior is a separate scene/UI, not inside this mesh. Rosa `Task_WipeCounter`
  behind a counter prop you place on the porch or in interior scene.
- Collision: main box + porch floor box (walkable step height) + balcony box
  (block jumping onto balcony unless you add a real floor).
- Flaws: balcony railing melted into a wavy solid band; sign board blank;
  windows are glowing orange blobs, frames soft; porch posts thin/warped;
  swing doors not readable as doors; back is plain orange-brown wood with
  ghost window rectangles, no back door/stairs; chimney small and offset.

### 03 — Sofia Rossi Boutique — `models/building-03-sofia-boutique.glb`
- NPC: Sofia Rossi, boutique shopkeeper (NPC 16). Outfits/coat colours.
- Placement: Neon City commercial street, shopfront + awning facing pavement.
- Suggested size: **9.0 m wide × 8.5 m deep × 6.9 m high** (two storeys).
- Entrance: centre glass door under striped awning (fused). Door trigger on
  pavement; shop UI or separate interior. Sofia `Task_FoldClothes` at window
  or inside interior scene. Mannequin/clothes in window are fused texture
  blobs — add real clothing rack props if player can get close.
- Collision: main box + awning box overhead (head clearance ~2.6 m at scale).
- Flaws: shop-window interior melted (mannequin, racks unreadable up close);
  sign board blank; most upper windows lost, one arched window survives;
  roof is a flat dark slab, slightly warped; back is a blank cream box with
  teal trim lines — no windows, no back door. Keep back against another
  building/alley wall so blank back is not a hero view.

### 04 — Dr June Park Clinic — `models/building-04-june-clinic.glb`
- NPC: Dr June Park, frontier doctor (NPC 05). Heal/medicine/cure.
- Placement: frontier village, quieter side street near herb garden.
- Suggested size: **9.0 m wide × 9.1 m deep × 5.1 m high**.
- Entrance: centre porch door (fused, faint). Door trigger on porch steps;
  heal UI or separate interior. June `Task_CheckPatient` on porch or inside.
- Collision: main box + porch floor/steps box + porch roof box.
- Flaws: door and front windows faint/washed; window planters are green
  blobs; porch posts thin; roof tile texture good but edges wavy; back plain
  cream with ghost windows, no back door; chimney reads well. Cleanest of
  the four overall.

## Verification table

Rendered in Three.js (GLTFLoader, headless Chrome), front (-Z) and back (+Z)
three-quarter views. See `previews/contact-sheet-front.jpg` and
`previews/contact-sheet-back.jpg`. All 4 GLBs parse and load: 1 mesh,
1 material, textured, no animations, `KHR_mesh_quantization`.

| Building | File | Triangles | Size | Front check | Back check |
|---|---|---:|---:|---|---|
| 01 Elias Forge | building-01-elias-forge.glb | 20,000 | 1,006,296 B | Open bay, chimney, dark fused interior | Plain wood, ghost windows |
| 02 Rosa Saloon | building-02-rosa-saloon.glb | 19,998 | 1,015,660 B | Balcony/porch read, railing melted, blank sign | Plain wood, ghost windows |
| 03 Sofia Boutique | building-03-sofia-boutique.glb | 20,000 | 1,004,252 B | Awning/shopfront read, interior melted | Blank cream box, no windows |
| 04 June Clinic | building-04-june-clinic.glb | 20,000 | 1,042,440 B | Porch/roof read, door faint | Plain cream, ghost windows |

Total: 79,998 triangles, 4,068,648 bytes (~3.9 MiB) for all 4 buildings.

## Integration order for Antigravity

1. Place buildings at suggested sizes, front (-Z) to road, slab sunk.
2. Add invisible collision boxes + door triggers as listed. No mesh colliders.
3. Add sign text meshes for saloon/boutique blank boards.
4. Place owner NPC task spots (forge bay, saloon porch/interior, boutique
   window/interior, clinic porch) with existing NPC state logic:
   far = Task, schedule = Walk, player near = stop/face/Talk.
5. Props (anvil, counter, racks, bed) are separate game props — fused mesh
   props are decoration only, do not attach gameplay to them.
6. LOD/HLOD beyond ~60 m; report FPS/draw calls with buildings + NPCs loaded.
   Phone performance UNVERIFIED until Madhu tests on device.
