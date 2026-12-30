# AETHERIA — authored map design

One source of truth: `assets/js/mapdesign.js` defines zones, the
Dustfall village plan, the path network and forest
clearings/groves. Terrain pads (`land.js`), village buildings and
path ribbons (`buildings.js`), tree placement (`vegetation.js`,
`forest.js`), NPC waypoints (`toolbox.js`), the minimap
(`minimap.js`) and the placement audit all read it, so the map
the player sees, walks and is shown cannot disagree.
`window.WORLD_DESIGN` holds the data; `window.designTraversable
(x,z)` names where the player can move and why not elsewhere
(water, cliff, world rim); `window.runMapDesignAudit()` checks
path continuity, village lots and forest spacing/clearance and
feeds the placement audit report.

## Layout (core valley)

- **Spawn Camp** (0, 58): start, campfire, signposts. Paved main
  road runs spawn → Dustfall plaza → river bridge → East
  Homestead. Dirt spur to the campfire; lake trail branches to
  the lake dock.
- **Dustfall Town** (-40, -14): main street north–south
  (x=-40, z 8..-34, packed dirt with wheel ruts), cross lane
  east–west to the water tower, plaza at the crossing with well
  and market stalls, boardwalks in front of the lots.
  Buildings front the street in aligned lots 11 m apart —
  west side saloon / general store / house facing east, east
  side house / stone house facing west, plus an open stable
  yard (wagon, hitching rail, trough) instead of a random
  cabin. Alleys between lots are 2.4–5 m and walkable; fences
  enclose the stable yard, back garden and south boundary with
  gates at the street and cross lane. Lanterns line both
  boardwalks; barrels/crates sit against the buildings they
  belong to; shade trees are authored at plaza/yard corners.
- **Trails** (dirt ribbons on the terrain benches `land.js`
  carved for the same alignments): lake trail to the dock,
  Pine Ridge trail climbing to the high country, west trail to
  the boss arena, homestead lane. Signposts at the junctions.
- **River**: cross at the bridge (z=0) or swim; banks are
  willow/broadleaf groves with clearings, never a tree wall.
- **Neon City** plateau east, **East Homestead**, **Old Hill
  Cabin**, **Pine Ridge**, **Boss Arena** as named zones.
- **Outer world**: 8 districts (Neon Strip, Aurelia Heights,
  Sunspire Dunes, Emerald Wilds, Serenity Lake, Red Mesa,
  Pinefall Highlands, Snowcap) on ring + spoke highways;
  fast travel arrives on the spoke at each district edge.

## Trees (RDR2-style stands)

Groves vs clearings from a low-frequency noise field plus
authored meadows/pastures (spawn, Dustfall fields, lake shore,
homestead pasture, bridge meadow, arena approach). Minimum
trunk spacing at placement, crown-aware; no wild trees on
streets, trails, roads, plaza or village lots. Rendering is
the distance-band forest in `FOREST.md`.

## Minimap

920 m player-centred window over the whole-world base sampled
from the same land data, with highways, authored streets /
trails / plaza / village lots, Dustfall and Spawn Camp labels,
district markers, nuggets, horse/car and the player arrow.
