# AETHERIA — Animation Library (215 clips)

Wade is an unrigged single-mesh image-to-3D model (0 skins, 0 clips in the GLB), so every animation is a parametric pose function over shared joint channels (`assets/js/animlib.js`), driving Wade's GPU deformation rig, Nova's jointed GLB and the sculpted fallback with the same poses. Direction x speed x side x tier variants are distinct poses from shared generators, the way a real locomotion set is built.

## In game

- **Backquote** (or ☰ menu → Animations): library panel with live clip name + counts
- **, / .** : preview every clip on the character, **P** pause, move to exit preview
- **G / Shift+G**: emotes · **Ctrl or X**: crouch · **Space**: jump (tap = short hop, hold = full) · **U** thrust · **I** uppercut · **R** kick · **Shift+,/.** preview category

## Jump system (fixed)

Anticipation crouch (0.12 s standing / 0.07 s running) → takeoff extension → rise tuck with arms up-and-out → apex float → fall landing-prep → tiered landing absorption (soft/firm/hard/stagger, forward roll at speed). Input buffering, coyote time and variable jump height included. The old pose raised the arms overhead with soft deform weights that included the coat skirt and outer thighs, lifting the pants/coat sides ~0.5 m with the hands; the deform masks now exclude waistband/coat/pants from arm and leg weights (waistband displacement in jump pose: 0.00 m, coat-side mean +0.04 m, measured on the real Wade mesh vertices).

## Animation polish (rig + locomotion + masking)

- **Wade GPU rig (`deform.js`)**: added `uHeadRoll` (head tilts/neck rolls/shrugs), `uTorsoRoll` (lateral bend at the waist so feet stay flat on the ground), `uShLiftL`/`uShLiftR` (subtle clavicle shrug/breath rise), volume-preserving bend cushions at knees/elbows, exertion-coupled breathing speed/depth, gust-modulated coat hem flutter, smooth `bob.rotation.y` handling for 360° spins (no waist twist snapping), and soft gaze look-at toward nearby NPCs, Ember, or the active boss.
- **Upper-body IK masking (`animlib.js` / `locomotion.js` / `animation.js`)**: `applyUpperBodyPoseBlend` layers combat-ready guard stances, directional lean/arm offsets, exhausted slump, and walking NPC waves/talks without overwriting the 2-bone IK legs — eliminating foot skating while moving.
- **Fluidity**: added ~0.065-cycle forearm pendulum lag behind shoulder swing, turn look-ahead head anticipation/roll, and smoothstep (`easeIO`) fade-in/out for one-shot clips and idle variants.

## What fires when

- **Idle**: variants cycle automatically after standing still ~3 s
- **Locomotion**: distance-driven IK gait (no foot skating) + directional blends from velocity vs facing, crouch/stealth, injured limp (HP<38), exhausted (stamina<16), slope gaits, start/stop/turn clips
- **Jump/Climb/Swim**: jump phases by vertical velocity, sprint vault, steep-slope scramble, deep-water swim stroke/tread, shallow wade, dive pose when falling into deep water, hang→mantle→climb-up when jumping at a rock/fence/crate with W held; steep-slope climb mode (Space into a steep slope: W up, S down, A/D traverse left/right, no input climb-idle, Space jumps off)
- **Combat**: 4-hit light combo (slash/slash/spin/thrust), heavy, thrust (U), uppercut (I), kick (R, works undrawn), air slash, air-heavy dive, draw/sheath, ready stance, block, block-hit, parry, 4-direction dodge rolls, air dash, 4-direction hurt reactions, stagger/knockdown/death/get-up/victory
- **Interact**: talk/wave (NPCs too), pickup bend, campfire rest, mount/dismount, car enter/exit, first-person drive steer/brake/look-back poses (C camera while driving)
- **Ride**: rider pose by gait (walk sway, trot posting, canter rock, gallop crouch), turns, leap takeoff/air, backing
- **Sky Dive**: freefall/dive/steer, parachute deploy transition, chute steer/flare, landing roll
- **Emote**: G key cycles all 24

## Idle (24)

1. Idle Breathe — `idle-breathe` (loop)
2. Look Left — `idle-lookL` (loop)
3. Look Right — `idle-lookR` (loop)
4. Look Up (sky check) — `idle-lookUp` (loop)
5. Look Down (tracks) — `idle-lookDown` (loop)
6. Weight Shift Left — `idle-shiftL` (loop)
7. Weight Shift Right — `idle-shiftR` (loop)
8. Hands on Hips — `idle-handsHips` (loop)
9. Arms Crossed — `idle-armsCross` (loop)
10. Hat Tip — `idle-hatTip` (loop)
11. Adjust Hat — `idle-adjustHat` (loop)
12. Stretch (arms overhead) — `idle-stretch` (loop)
13. Neck Roll — `idle-neckRoll` (loop)
14. Shoulder Roll — `idle-shoulderRoll` (loop)
15. Impatient Toe Tap L — `idle-toeTapL` (loop)
16. Impatient Toe Tap R — `idle-toeTapR` (loop)
17. Shiver (cold) — `idle-shiver` (loop)
18. Warm Hands (rub) — `idle-warmHands` (loop)
19. Scan Horizon (hand shade) — `idle-scan` (loop)
20. Sigh (shoulders drop) — `idle-sigh` (loop)
21. Dust Off Coat — `idle-dustCoat` (loop)
22. Yawn (cover mouth) — `idle-yawn` (loop)
23. Lean Back (relaxed) — `idle-leanBack` (loop)
24. Crouch Rest — `idle-crouchRest` (loop)

## Locomotion (58)

1. Walk Forward — `loco-walk-fwd` (loop)
2. Walk Forward-Right — `loco-walk-fwdR` (loop)
3. Walk Strafe Right — `loco-walk-right` (loop)
4. Walk Backward-Right — `loco-walk-backR` (loop)
5. Walk Backward — `loco-walk-back` (loop)
6. Walk Backward-Left — `loco-walk-backL` (loop)
7. Walk Strafe Left — `loco-walk-left` (loop)
8. Walk Forward-Left — `loco-walk-fwdL` (loop)
9. Jog Forward — `loco-jog-fwd` (loop)
10. Jog Forward-Right — `loco-jog-fwdR` (loop)
11. Jog Strafe Right — `loco-jog-right` (loop)
12. Jog Backward-Right — `loco-jog-backR` (loop)
13. Jog Backward — `loco-jog-back` (loop)
14. Jog Backward-Left — `loco-jog-backL` (loop)
15. Jog Strafe Left — `loco-jog-left` (loop)
16. Jog Forward-Left — `loco-jog-fwdL` (loop)
17. Run Forward — `loco-run-fwd` (loop)
18. Run Forward-Right — `loco-run-fwdR` (loop)
19. Run Strafe Right — `loco-run-right` (loop)
20. Run Backward-Right — `loco-run-backR` (loop)
21. Run Backward — `loco-run-back` (loop)
22. Run Backward-Left — `loco-run-backL` (loop)
23. Run Strafe Left — `loco-run-left` (loop)
24. Run Forward-Left — `loco-run-fwdL` (loop)
25. Sprint Forward — `loco-sprint-fwd` (loop)
26. Sprint Forward-Right — `loco-sprint-fwdR` (loop)
27. Sprint Strafe Right — `loco-sprint-right` (loop)
28. Sprint Backward-Right — `loco-sprint-backR` (loop)
29. Sprint Backward — `loco-sprint-back` (loop)
30. Sprint Backward-Left — `loco-sprint-backL` (loop)
31. Sprint Strafe Left — `loco-sprint-left` (loop)
32. Sprint Forward-Left — `loco-sprint-fwdL` (loop)
33. Crouch Walk Forward — `loco-crouch-fwd` (loop)
34. Crouch Walk Forward-Right — `loco-crouch-fwdR` (loop)
35. Crouch Walk Strafe Right — `loco-crouch-right` (loop)
36. Crouch Walk Backward-Right — `loco-crouch-backR` (loop)
37. Crouch Walk Backward — `loco-crouch-back` (loop)
38. Crouch Walk Backward-Left — `loco-crouch-backL` (loop)
39. Crouch Walk Strafe Left — `loco-crouch-left` (loop)
40. Crouch Walk Forward-Left — `loco-crouch-fwdL` (loop)
41. Start Step (walk) — `loco-startWalk`
42. Start Step (run) — `loco-startRun`
43. Stop Steps (walk) — `loco-stopWalk`
44. Stop Skid (run) — `loco-stopRun`
45. Turn In Place 45° Left — `loco-turn45L`
46. Turn In Place 45° Right — `loco-turn45R`
47. Turn In Place 90° Left — `loco-turn90L`
48. Turn In Place 90° Right — `loco-turn90R`
49. Turn In Place 180° Left — `loco-turn180L`
50. Turn In Place 180° Right — `loco-turn180R`
51. Uphill Walk — `loco-uphillWalk` (loop)
52. Uphill Run — `loco-uphillRun` (loop)
53. Downhill Walk — `loco-downhillWalk` (loop)
54. Downhill Run — `loco-downhillRun` (loop)
55. Injured Limp Walk — `loco-limpWalk` (loop)
56. Injured Limp Run — `loco-limpRun` (loop)
57. Exhausted Walk — `loco-tiredWalk` (loop)
58. Stealth Walk — `loco-stealthWalk` (loop)

## Jump (14)

1. Jump Anticipation (crouch) — `jump-anticipation`
2. Jump Anticipation (running) — `jump-anticipation-run`
3. Jump Takeoff (extension) — `jump-takeoff`
4. Jump Rise (tuck, arms out) — `jump-rise`
5. Jump Rise (standing, symmetric) — `jump-rise-standing`
6. Jump Apex (float) — `jump-apex`
7. Fall (prepare landing) — `jump-fall`
8. Fall Fast (windmill balance) — `jump-fall-fast` (loop)
9. Land Soft — `jump-land-soft`
10. Land Firm — `jump-land-firm`
11. Land Hard (deep absorb) — `jump-land-hard`
12. Land Stagger — `jump-land-stagger`
13. Land Roll (forward) — `jump-land-roll`
14. Vault (sprint hurdle) — `jump-vault`

## Climb (8)

1. Climb Idle (grip) — `climb-climbIdle` (loop)
2. Climb Up — `climb-climbUp` (loop)
3. Climb Down — `climb-climbDown` (loop)
4. Climb Left — `climb-climbLeft` (loop)
5. Climb Right — `climb-climbRight` (loop)
6. Hang (ledge) — `climb-hang` (loop)
7. Mantle Up — `climb-mantle` (loop)
8. Scramble (steep slope) — `climb-scramble` (loop)

## Swim (6)

1. Swim Idle (tread water) — `swim-swimIdle` (loop)
2. Swim Stroke — `swim-swimStroke` (loop)
3. Swim Fast — `swim-swimFast` (loop)
4. Wade (shallow) — `swim-wade` (loop)
5. Dive In — `swim-swimDive` (loop)
6. Climb Out of Water — `swim-swimExit` (loop)

## Combat (29)

1. Light Slash 1 (forehand) — `combat-light1`
2. Light Slash 2 (backhand) — `combat-light2`
3. Light Slash 3 (spin finisher) — `combat-light3`
4. Heavy Overhead Slam — `combat-heavy`
5. Thrust — `combat-thrust`
6. Rising Uppercut — `combat-uppercut`
7. Air Slash — `combat-airSlash`
8. Air Heavy Dive Slam — `combat-airHeavy`
9. Draw Sword — `combat-draw`
10. Sheathe Sword — `combat-sheath`
11. Combat Ready Stance — `combat-ready` (loop)
12. Block Guard — `combat-block` (loop)
13. Block Hit Reaction — `combat-blockHit`
14. Parry Deflect — `combat-parry`
15. Front Kick — `combat-kick`
16. Dodge Roll Forward — `combat-dodgeFwd`
17. Dodge Roll Backward — `combat-dodgeBack`
18. Dodge Roll Left — `combat-dodgeLeft`
19. Dodge Roll Right — `combat-dodgeRight`
20. Air Dash — `combat-airDash`
21. Hit Reaction Front — `combat-hurtFront`
22. Hit Reaction Back — `combat-hurtBack`
23. Hit Reaction Left — `combat-hurtLeft`
24. Hit Reaction Right — `combat-hurtRight`
25. Stagger — `combat-stagger`
26. Knockdown — `combat-knockdown`
27. Death Fall — `combat-death`
28. Get Up — `combat-getup`
29. Victory Pose — `combat-victory`

## Interact (27)

1. Talk Gesture — `interact-talk`
2. Wave — `interact-wave`
3. Nod Yes — `interact-nod`
4. Shake Head No — `interact-shakeHead`
5. Point — `interact-point`
6. Pickup (bend) — `interact-pickup`
7. Pickup (kneel) — `interact-pickupKneel`
8. Open / Push — `interact-openDoor`
9. Pull (heavy) — `interact-pull`
10. Push (heavy) — `interact-pushHeavy`
11. Sit Down — `interact-sit`
12. Stand Up — `interact-standUp`
13. Rest at Campfire — `interact-restFire`
14. Drink — `interact-drink`
15. Eat — `interact-eat`
16. Whistle for Ember — `interact-whistle`
17. Pet Horse — `interact-petHorse`
18. Feed Horse (open palm) — `interact-feedHorse`
19. Mount Horse (left) — `interact-mountL`
20. Dismount Horse (left) — `interact-dismountL`
21. Enter Car — `interact-carEnter`
22. Exit Car — `interact-carExit`
23. Drive (steer) — `interact-driveSteer`
24. Drive (brake brace) — `interact-driveBrake`
25. Drive (look back) — `interact-driveReverse`
26. Mount Horse (right) — `interact-mountR`
27. Dismount Horse (right) — `interact-dismountR`

## Ride (15)

1. Ride Idle Sit — `ride-rideIdle` (loop)
2. Ride Walk Sway — `ride-rideWalk` (loop)
3. Ride Trot (posting) — `ride-rideTrot` (loop)
4. Ride Canter Rock — `ride-rideCanter` (loop)
5. Ride Gallop Crouch — `ride-rideGallop` (loop)
6. Ride Turn Left — `ride-rideTurnL` (loop)
7. Ride Turn Right — `ride-rideTurnR` (loop)
8. Ride Leap Takeoff — `ride-rideLeapTakeoff` (loop)
9. Ride Leap Air — `ride-rideLeapAir` (loop)
10. Ride Leap Land — `ride-rideLeapLand` (loop)
11. Ride Rein Stop (lean back) — `ride-rideStop` (loop)
12. Ride Pat Neck — `ride-ridePat` (loop)
13. Ride Look Back — `ride-rideLookBack` (loop)
14. Ride Duck (branch) — `ride-rideDuck` (loop)
15. Ride Backing Up — `ride-rideBacking` (loop)

## Sky Dive (10)

1. Freefall Arch — `sky-freefall` (loop)
2. Dive (head down) — `sky-dive` (loop)
3. Freefall Steer Left — `sky-freefallSteerL` (loop)
4. Freefall Steer Right — `sky-freefallSteerR` (loop)
5. Freefall Spin — `sky-freefallSpin` (loop)
6. Parachute Deploy — `sky-chuteDeploy`
7. Chute Steer Left — `sky-chuteSteerL`
8. Chute Steer Right — `sky-chuteSteerR`
9. Chute Flare — `sky-chuteFlare`
10. Chute Landing Roll — `sky-chuteLand`

## Emote (24)

1. Wave — `emote-wave`
2. Bow — `emote-bow`
3. Salute — `emote-salute`
4. Clap — `emote-clap`
5. Cheer — `emote-cheer`
6. Laugh — `emote-laugh`
7. Shrug — `emote-shrug`
8. Thumbs Up — `emote-thumbsUp`
9. Beckon — `emote-beckon`
10. Dance Step 1 (side shuffle) — `emote-dance1` (loop)
11. Dance Step 2 (spin) — `emote-dance2` (loop)
12. Dance Step 3 (heel toe) — `emote-dance3` (loop)
13. Dance Step 4 (arms up) — `emote-dance4` (loop)
14. Spin — `emote-spin`
15. Jump Cheer — `emote-jumpCheer`
16. Sit — `emote-sit`
17. Kneel — `emote-kneel`
18. Facepalm — `emote-facepalm`
19. Point & Laugh — `emote-pointLaugh`
20. Hat Tip — `emote-hatTip`
21. Stretch — `emote-stretch`
22. Whistle — `emote-whistle`
23. Pet Ember — `emote-pet`
24. Victory — `emote-victory`

