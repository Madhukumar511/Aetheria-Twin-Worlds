# AETHERIA A-pose assets — instruction for Antigravity

New A-pose models (arms/legs separated, no body parts touching, easy to add bones):
- `wade-hero-apose.glb` — NEW hero model
- `lava-golem-apose.glb`
- `frost-wyvern-apose.glb`
- `swamp-brute-apose.glb`
Reference images with same names (.webp) are included.

## Required change
1. Replace the hero model with `wade-hero-apose.glb`.
2. Delete the old hero model file(s) from the game/engine project after replacement — do not keep both heroes.
3. Add bones/rig to the new hero and the 3 monsters; limbs are separated in A-pose for easy rigging.
4. Do not spoil the original game: keep original look, grass, trees, HUD, minimap, compass, objective. No Godot. Keep total size small (original ~50 MB, not 200 MB).
5. Verify on phone with screenshot + FPS before claiming done.
