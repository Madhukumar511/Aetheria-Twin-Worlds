# AETHERIA — 4 Enterable NPC Houses for Antigravity

Procedural modular buildings (not image-to-3D fused shells). Player walks
straight in through the front door of every house, real interior, no loading.

## Files / measured numbers

| House | NPC | File | Triangles | Bytes | Nodes | COL boxes |
|---|---|---|---:|---:|---:|---:|
| Sofia Boutique | Sofia Rossi, clothing | `sofia-boutique-enterable.glb` | 22,334 | 3,083,840 | 255 | 23 |
| Elias Forge | Elias Thorn, blacksmith | `elias-forge-enterable.glb` | 16,150 | 2,568,804 | 214 | 24 |
| Rosa Saloon | Rosa Delgado, saloon keeper | `rosa-saloon-enterable.glb` | 20,302 | 3,125,448 | 408 | 33 |
| June Clinic | June Park, frontier doctor | `june-clinic-enterable.glb` | 22,550 | 2,980,076 | 302 | 30 |

Realistic interior texture upgrade (`upgrade_realistic_textures.py`, textures in
`textures_realistic/`): procedural 1024px PBR baseColor + normal + roughness maps
embedded in each GLB — wood floor planks with grain/knots/gaps, aged plaster with
stains/cracks (clean painted clinic, sooty forge), stone, wood paneling/wainscot
with trim rail + baseboards inside, fabric weave/brocade garments, linen bedding,
detailed rug pattern, bottle glass with labels, scratched/rusted metal, roof
shingles/terracotta. File size grew to ~2.6–3.1 MB per house from textures.
Builders: `build_house.py` (boutique), `build_houses.py` (forge/saloon/clinic,
Blender, arg after `--`). Previews: `previews/contact-sheet-enterable-houses.jpg`
(exteriors), `previews/contact-sheet-enterable-houses-interior.jpg` (interiors),
`previews/houses/*-exterior|interior|door.png`, boutique `previews/walkthrough.mp4`.

## Shared dimensions (metres, glTF Y-up, front faces +Z)

- Footprint 9.0 wide (X) × 8.0 deep (Z), ground wall height 3.4, ceiling 3.4
  with beams, upper facade to ~4.56, roof ridge ~5.95. Floor top Y = 0.12.
- **Door opening 1.2 m wide × 2.3 m high, centred X = 0, front wall Z = +4.**
  No `COL_*` mesh blocks the doorway in any house — walk straight in.
  Boutique/forge/clinic door panel ajar inward; saloon has two swinging
  half-doors ajar, centre path clear.
- Back room Z -2.2 → -4.0 through partition doorway 1.2 × 2.2 m at X = -2.5,
  also walkable, no collision in opening.
- Blank sign board on every house — add name text in game.
- Forge extra: open forge bay in front wall right side (X 1.1→3.9, height 2.6,
  no glass) so forge/anvil visible from street; player can also enter there.
- Saloon extra: porch deck + balcony with railing across front (Z +4 → +5.75),
  interior stairs along right wall to a landing (upper floor is facade only).
- Clinic extra: porch + herb planters. Boutique extra: striped awning.

## Interiors

- **Boutique:** counter + glass case, 3 clothing racks, shelves, 3 mannequins,
  mirror, rug, lamps, back storage. Sofia behind counter.
- **Forge:** stone hearth with emissive fire + hood/flue/chimney, anvil,
  workbench with tools, weapon rack with 6 swords, quench barrel, grindstone,
  crates, bellows, back storage. Elias at anvil (Task_Hammer).
- **Saloon:** bar counter + stools + bottle shelves, 4 round tables with chairs,
  stage + piano corner, stairs, rug, back bottle storage. Rosa behind bar.
- **Clinic:** 2 beds, exam table, desk + lamp, medicine/herb jar shelves,
  waiting chairs, privacy screen, rug, back storage. June at desk/exam table.

## Collision / triggers — IMPORTANT

Nodes named `COL_*` are simple invisible collision boxes (walls, pillars,
windows, partition, porch posts, major furniture). `Door_Trigger`
(1.4 × 2.3 × 1.2 m) sits in each doorway.

```js
model.traverse(o => {
  if (o.name.startsWith('COL_') || o.name === 'Door_Trigger') o.visible = false;
});
```

Use `COL_*` world AABBs for player capsule collision / physics colliders.
Do NOT collide against visual meshes. Doorway, partition doorway and forge
bay have no blocking COL mesh. Use `Door_Trigger` for enter/exit events,
interior lighting, NPC greet. Add warm point lights inside each house
(shop centre, work area, back room); emissive lamps/fire alone do not light
Three.js scenes. Preview point lights: (-2,2.6,1), (2,2.6,-0.8), (0,2.6,-0.6),
(-1,2.6,-3.1) glTF coords.

## Performance / LOD

16k–22k triangles each is fine near player. Node counts 206–400 = many draw
calls unmerged: merge static meshes by material at load (keep `COL_*`,
`Door_Trigger`, door panels separate), or use only as hero buildings near
player. Beyond ~60 m swap to box+roof LOD / hide interior nodes. Phone
performance UNVERIFIED — test on Madhu's phone.

## Honest flaws

- Stylized low-poly geometry with realistic procedural textures, not photoreal.
  Props are simple shapes:
  garments/bottles/jars are slabs/cylinders, piano/mannequins simple,
  mirror has no real reflection, forge flames are emissive blobs (pale in
  bright preview lighting).
- Upper floor is facade only in all 4 (no upstairs interior; saloon stairs
  end at a landing below ceiling, balcony is exterior dressing).
- Doors fixed ajar / swinging doors static, no open-close animation.
- Sign boards blank. Back exteriors plain — place against alley/wall.
- Not tested in game or on phone. Replace old image-to-3D building shells
  (`resources/npc-buildings/`) with these enterable versions.
