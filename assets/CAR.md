# Aetheria GT — car workflow (OnMars3D-style)

How the GT is built, following the OnMars3D car workflow stages.
Generator: `assets/tools/make_supercar_gt.py` →
`assets/models/supercar-gt.glb`. No AI mesh is shipped: the body is
authored loft stations (concept/blockout proportions first), so
there is no 1M-tri generated mesh to decimate — the game budget is
met by construction.

## Stages

1. **Concept / blockout, real scale** — 4.91 m long, 2.01 m wide,
   wheelbase 3.07 m, nose +Z, ground Y=0. Body + glass canopy are
   lofted through authored cross-section stations with wheel-arch
   pinch at the axle lines (proportion guide = the stations).
2. **Separate moving parts with pivots before detail** — node tree:
   - `wheelFL/FR/RL/RR_suspension` (Y travel, damper + coil spring)
     → `_steer` (rotation.y, front) → `_spin` (rotation.x);
     brake caliper fixed to steer, disc spins with the wheel.
   - `doorL` / `doorR` — pivot on the front hinge line
     (±0.925, 0.62, 0.44), skin extends rearward; mirror rides the door.
   - `hood` — pivot on the rear hinge line (0, 0.875, 0.82).
   - `interior` — separate node, LOD-hidden beyond 110 m.
3. **Panel gaps / highlight check** — every opening panel has a dark
   gap frame 12 mm inboard and ~30 mm proud all round, plus
   shut-line strips, so gaps read in close inspection. Clearcoat
   paint (KHR_materials_clearcoat) carries the highlight sweep.
4. **UV / shared repeats** — carbon, tread, mesh, leather, disc and
   plate are small generated textures shared across parts; tyre
   tread repeats 14× around the lathe profile.
5. **Adjustable paint / dust / wear** — runtime
   `window.AETHERIA_GT.setPaint(hex) / setDust(0..1) / setWear(0..1)`
   and the ☰ menu controls (paint select + dust slider). Dust lerps
   paint toward dusty tan, raises roughness, kills clearcoat; wear
   adds roughness + clearcoat roughness.
6. **Three.js runtime rig** — steering (speed-sensitive, lagged),
   per-wheel suspension travel from ground height under each corner
   plus a bounce spring, body lean/dive from accel/cornering
   springs (`carDyn` pitch/roll in physics.js), doors/hood swing
   on hinge pivots (☰ → "GT doors / hood").

## Budget (measured)

- 30,268 triangles, 914 KB GLB, 17 nodes, 19 materials.
- LOD: interior hidden > 110 m; whole car is one GLB swap over the
  procedural fallback in `assets/js/car.js` (lights/cones kept).

## Inspection checklist

- Front: splitter, corner intakes, LED lamps, hood shut-lines + vents.
- Rear: diffuser fins, tail strip, exhausts, plate, spoiler.
- Side: door gap frame + handle + lower blade, mirror on door,
  arch trim, side skirt, suspension strut/spring behind wheels.
- Top: hood panel + badge, canopy, roof spine, deck vents.
- Motion: steer lock both ways (calipers stay, discs spin),
  suspension travel over a crest, brake dive, corner lean,
  doors/hood open-close without clipping the body.
