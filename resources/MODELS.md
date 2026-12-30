# AETHERIA Models — Image-to-3D Pipeline Report

Date: 2026-12-29
Pipeline: clean reference image -> imageto3d.com free guest flow (Quality mode, textured GLB, no signup/payment) -> download GLB -> front/back/side render check -> decimate to game size (target 20k-120k tris, few MB).

## Status: BLOCKED at browser step

This subagent cannot operate a live browser / launch browser tasks, so no imageto3d.com upload, generation, or GLB download was done. No quota was used. Reference images for the top priorities are generated, inspected, and ready for upload by the parent agent via browser.browse.

User update applied: supercar model SKIPPED (car not needed). Do not spend a generation on it. Its reference image exists but should not be uploaded.

## Priority order (updated)

1. Wade frontier character
2. Horse
3. Emberfall Giant boss
4. Tree variants (oak, pine, autumn, flowering, dead tree) — references not yet generated
5. Buildings (frontier cabin, city tower) — references not yet generated

## Reference images ready

### 1. Wade — references/wade-front.png (1152x2048, 1.8 MB)
Inspected: full-body front, face straight to camera, plain light-grey background, head-to-boots visible, arms slightly away from body.
Part inventory: brown cowboy hat, short dark beard, weathered brown duster coat, dark vest, white shirt, bullet belt with brass buckle, holstered revolver on right hip, sheathed sword with brass pommel/guard on left hip, dark trousers, brown cowboy boots.
Likely correction points after generation: face likeness/distortion, hat brim shape, sword/holster merging into coat, back inferred (front-only route guesses the back — verify coat back, no front design copied to back).

### 2. Horse — references/horse-side.png (1792x1344, 1.3 MB)
Inspected: full side profile facing left, all four legs visible, plain light-grey background, no rider.
Part inventory: dark bay coat, black mane/tail, western brown leather saddle, patterned saddle blanket (red/cream/navy), bridle and reins, stirrups, dark lower legs, hooves.
Likely correction points: far-side legs inferred, reins merging into neck, saddle symmetry, tail volume.

### 3. Emberfall Giant boss — references/boss-front.png (1152x2048, 2.2 MB)
Inspected: full-body front, plain dark-grey background, head-to-feet visible, arms away from body.
Part inventory: dark cracked rock body, glowing green cracks and chest core, green glowing eyes, large curved horns, spiky rock shoulders, long clawed stone arms, thick stone legs/feet.
Likely correction points: green glow may bake flat into texture (no emissive), horns symmetry, back spikes inferred.

### Skipped: supercar — references/supercar-3q.png
Generated before the skip update. Do not upload / do not spend generation.

## Not yet done

- Tree variant references (oak, pine, autumn, flowering, dead) — not generated (image tool limit per response; generate next).
- Building references (frontier cabin, city tower) — not generated.
- imageto3d.com quota/textured-GLB verification — must be checked in live browser before first generation; spend deliberately, one model at a time, keep one generation in reserve for a distorted-face restart. Never pay/sign up.
- GLB download, size/triangle inspection, front/back/side renders, colour deep-check, decimation — all pending GLBs.
- Rigging: image-to-3D GLBs are unrigged statues. Wade/horse/boss will need skeleton/joint rigging (or mesh2motion-style auto-rig) plus skin weights before walk/ride/combat animation; trees/buildings need no rig. Do not claim rigged.

## Exact next steps for parent (browser agent)

For each of Wade, horse, boss (in that order), one at a time:
1. browser.browse to https://imageto3d.com/ with the reference PNG attached; verify free guest quota and textured GLB output first.
2. Upload reference, Quality mode, textured GLB, no signup/payment. Wait for completion, download GLB.
3. Save as models/wade.glb / models/horse.glb / models/boss.glb (keep HD original as models/<name>-hd.glb if ~50 MB, decimate game copy to 20k-120k tris).
4. Render front/back/side from actual GLB into renders/, deep-check colours/parts vs inventories above, report size/triangles/quota remaining.
Then generate tree/building references and repeat if quota allows.

## User instruction 2026-12-29 09:27 IST
Models must have perfectly smooth animation and blend into environment. Use repos user gave: RaySynapse (renderer techniques), Infinigen (world building), Physika (physics/cloth/destruction). World map must be better/realistic using those repos. Integration must state honestly which repos were actually used vs techniques borrowed.
- Horse fix: current horse has no turning options/animations. Required: mount/dismount, walk/trot/gallop gaits, smooth turning (lean, head/neck turn, rein pull), stop/reverse, jump if feasible, idle tail/head, stamina, hoof dust/sound cues, rider animation sync.

## Processed 2026-12-29 — HD inspected, game versions decimated

Method: pygltflib/trimesh inspection; gltfpack (meshoptimizer) simplification ratio 0.06, error limit 0.02, attribute-aware (-sv), float attributes; textures downscaled 2048->1024 JPEG q88 (color/ORM/normal); material metallicFactor fixed 1.0 -> 0.0 (1.0 would grey skin/hair/coat in PBR), roughnessFactor 1.0 (ORM texture drives it). Renders are software orthographic textured renders from the actual GLB files (flat per-triangle texture sampling, so facets look stronger than in a real per-pixel renderer).

| Model | HD file | HD size | HD tris/verts | Game file | Game size | Game tris/verts |
|---|---|---|---|---|---|---|
| Wade | models/wade-hd.glb | 50,366,996 B (48.0 MiB) | 1,486,062 / 769,336 | models/wade.glb | 2,839,140 B (2.71 MiB) | 89,162 / 52,997 |
| Horse | models/horse-hd.glb | 49,465,284 B (47.2 MiB) | 1,443,216 / 754,977 | models/horse.glb | 2,816,420 B (2.69 MiB) | 86,592 / 53,917 |
| Boss | models/boss-hd.glb | 51,248,692 B (48.9 MiB) | 1,469,476 / 769,029 | models/boss.glb | 2,896,964 B (2.76 MiB) | 88,168 / 53,518 |

All: single mesh, single material, 3 textures (Color/ORM/NormalGL, 2048 HD -> 1024 game), no skins, no animations, not watertight. Game files re-parsed OK in pygltflib + trimesh; bounds preserved; no visible UV seam cracking in renders at this size (check again in-engine at close range).

### Orientation / scale (normalized, origin at centre, Y up)
- Wade: height 1.0 (Y -0.5..0.5), width Z 0.442, depth X 0.263. Faces +X. Game must rotate -90 deg around Y (or equivalent) for standard +Z/-Z facing, scale x~1.8 for metres, feet at Y-0.5.
- Horse: length Z 1.0 (head at +Z), height Y 0.751, width X 0.348. Faces +Z. Scale x~2.4 for metres.
- Boss: height Y 1.0, width Z 0.659, depth X 0.362. Faces +X. Scale x~4-5 for boss size.

### Renders (renders/)
- Wade: wade-front.png, wade-back.png, wade-side.png, wade-face-closeup.png, wade-hd-front.png
- Horse: horse-front.png, horse-back.png, horse-side-left.png, horse-side-right.png, horse-hd-side.png
- Boss: boss-front.png, boss-back.png, boss-side.png, boss-hd-front.png

### Visual check vs references (honest flaws)
- Wade: front excellent — hat, beard, white shirt, dark vest, brass belt buckle, holster right hip, sheathed sword left hip with brass pommel, brown duster/boots all match. Face straight, eyes level, chin centred; eyes partly shadowed by hat brim, mouth slightly asymmetric. Back (inferred): plain brown duster, no front design copied, belt sits diagonal, sword tip only visible — acceptable game back. Side profile clean, beard/hat/sword readable. Coat hem asymmetric flare.
- Horse: both sides excellent — dark bay coat, black mane/tail, western saddle, patterned blanket, bridle/reins, stirrups, dark lower legs/hooves. Far-side legs present and correct in front/back views. Flaws: stirrups look bell-like from front/back, blanket pattern is geometric tan/brown (not exact red/cream/navy), tail has grey highlight streak, saddle horn small. Reins are solid geometry (will not flex when turning).
- Boss: front excellent — curved horns, spiky shoulders, glowing green chest core/cracks, clawed arms, thick stone legs. Back (inferred) darker, less green, no chest core copied — good. Flaws: green eyes barely visible, green glow is baked into base colour only (emissiveFactor 0, no emissive texture — engine should add emissive/bloom or extract green mask), horns slightly asymmetric.

### Rigging status — UNRIGGED
All three are single-mesh statues: 0 skins, 0 animations, hair/mane/tail/coat/sword/saddle/reins fused into body mesh. Before smooth animation blending:
- Wade: humanoid skeleton (hips/spine/chest/neck/head, arms/fingers, legs), skin weights, separate sword+holster meshes for draw, coat cloth (Physika bake or runtime cloth), IK feet, idle/walk/run/sprint/dodge/combat blend tree.
- Horse: quadruped skeleton (spine/neck/head/ears, 4 legs with knee/hock/fetlock, tail segments), skin weights, mane/tail secondary motion, separate saddle/reins or rein bones. Required animations per user: mount/dismount, idle (tail/head), walk/trot/gallop gaits, smooth turning with lean + head/neck turn + rein pull, stop/reverse, jump if feasible, stamina, hoof dust/sound cues, rider sync. Current in-game horse has no turning/animations — this rig + animation set is the fix, not yet done.
- Boss: humanoid-monster skeleton, claw/arm attack animations, stagger/poise, phase/enrage, emissive pulse.
- Environment blending: contact shadows/AO, foot IK/grounding, matched colour grading/fog, motion blur on fast moves. Repos user gave (RaySynapse/Infinigen/Physika) to be used or techniques borrowed with honest labelling in integration.
