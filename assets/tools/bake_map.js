/* AETHERIA — bake the map grids from the authored land definition.
   HOW THE MAP IS BUILT (the whole pipeline):
     1. assets/maps/land.json      authored features: hills, river,
                                   lake, road/trail elevation profiles,
                                   settlement pads. EDIT THIS FILE to
                                   change the shape of the world.
     2. node assets/tools/bake_map.js
                                   runs the generator in assets/js/land.js
                                   and writes the baked grids:
                                     land-heightmap.json  (heights)
                                     land-biomes.json     (ground type)
                                     land-placement.json  (where scatter
                                                           may grow)
                                   then validates the carving (river bed
                                   below water, road on profile, ...).
     3. assets/js/land.js          loads the baked grids at runtime and
                                   answers heightAt/biomeAt/placementAt.
     4. assets/js/world.js         builds the 3D meshes from those grids
                                   (chunked terrain LOD, water, ring).
     5. assets/js/minimap.js       draws the minimap from the same grids.
   Collision, mesh and minimap all read step 3, so they cannot disagree.
   Note: land.js keeps a DEFAULTS mirror of land.json for file:// play;
   this script warns if the two drift apart.
   BIG WORLD: these baked grids are only the 760 m core. The outer
   world (to 2,560 m, 8 districts + highways) is seed-generated in
   land.js (outerHeight/classifyOuter) and stored nowhere. Core
   grids are written compressed: heights as delta-from-neighbour
   zigzag varints, biome/placement as run-length pairs. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const land = require(path.join(root, 'assets/js/land.js'));
const authored = JSON.parse(fs.readFileSync(
  path.join(root, 'assets/maps/land.json'), 'utf8'));

/* drift check: DEFAULTS mirror vs authored file */
const pick = (o, ks) => ks.map(k => o[k]);
const drift = [];
if (JSON.stringify(land.DEFAULTS.hills.map(h => pick(h, ['x','z','amp','sigma','sx','sz','rot']))) !==
    JSON.stringify(authored.hills.map(h => pick(h, ['x','z','amp','sigma','sx','sz','rot']))))
  drift.push('hills');
if (JSON.stringify(land.DEFAULTS.pads.map(p => pick(p, ['x','z','y','r','blend','rimAmp','rimAt','rimWidth']))) !==
    JSON.stringify(authored.pads.map(p => pick(p, ['x','z','y','r','blend','rimAmp','rimAt','rimWidth']))))
  drift.push('pads');
if (JSON.stringify(land.DEFAULTS.road) !== JSON.stringify({
      nodes: authored.road.nodes,
      flatHalfWidth: authored.road.flatHalfWidth,
      shoulderWidth: authored.road.shoulderWidth })) drift.push('road');
if (drift.length)
  console.warn('WARNING: land.js DEFAULTS drifted from land.json:', drift.join(', '),
    '— update the mirror or file:// play will differ.');

land.generateGrids();
const g = land.grids();
const N = land.N, EXT = land.EXT;

/* heightmap: delta-from-neighbour zigzag varints, base64.
   Predictor: left neighbour, first column uses the cell above. */
const vals = [];
for (let i = 0; i < N * N; i++) vals.push(Math.round(g.heights[i] * 100));
const hbytes = [];
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const pred = i > 0 ? vals[j * N + i - 1] : (j > 0 ? vals[(j - 1) * N + i] : 0);
    let zz = ((vals[j * N + i] - pred) << 1) ^ ((vals[j * N + i] - pred) >> 31);
    zz = zz >>> 0;
    while (true) {
      const byte = zz & 127; zz = zz >>> 7;
      if (zz) hbytes.push(byte | 128); else { hbytes.push(byte); break; }
    }
  }
}
fs.writeFileSync(path.join(root, 'assets/maps/land-heightmap.json'), JSON.stringify({
  name: 'Aetheria Land Heightmap (core)',
  description: 'Baked from land.json by assets/tools/bake_map.js (generator in assets/js/land.js). Core 760m only; outer world to 2560m is seed-generated in land.js. Delta-from-neighbour zigzag varints of height*100, base64, row 0 is z=-extent.',
  grid: N, extent: EXT, scale: 100, encoding: 'delta-varint-b64',
  data: Buffer.from(hbytes).toString('base64')
}));
/* biome / placement: run-length pairs [count, char], base64 */
function rle(rows) {
  const flat = rows.join('');
  const out = [];
  let i = 0;
  while (i < flat.length) {
    let j = i;
    while (j < flat.length && flat[j] === flat[i] && j - i < 255) j++;
    out.push(j - i, flat.charCodeAt(i));
    i = j;
  }
  return Buffer.from(out).toString('base64');
}
fs.writeFileSync(path.join(root, 'assets/maps/land-biomes.json'), JSON.stringify({
  name: 'Aetheria Land Biomes (core)',
  description: 'Baked from land.json by assets/tools/bake_map.js. Run-length pairs [count,char] base64, row 0 is z=-extent. Legend in land.json biomeLegend. Outer-world biomes are seed-generated (classifyOuter in land.js).',
  grid: N, extent: EXT, encoding: 'rle-b64', data: rle(g.biomeGrid)
}));
fs.writeFileSync(path.join(root, 'assets/maps/land-placement.json'), JSON.stringify({
  name: 'Aetheria Land Placement (core)',
  description: 'Baked from land.json by assets/tools/bake_map.js. Run-length pairs [count,char] base64, row 0 is z=-extent: X blocked, W waterside, F forest, T trees, G grass scatter, R rocky, . sparse. Outer placement is seed-generated.',
  grid: N, extent: EXT, encoding: 'rle-b64', data: rle(g.placeGrid)
}));
console.log('baked', N + 'x' + N, 'core grids over', EXT * 2 + 'm',
  '(compressed; outer world to', land.WORLD_EXT * 2 + 'm is seed-generated)');

land.openWorldRim(); /* validate the world as the game sees it */
const report = land.validateMap();
report.checks.forEach(c =>
  console.log((c.fail ? 'FAIL' : 'ok  ') + ' ' + c.name + ': ' +
    c.fail + '/' + c.total + (c.detail ? ' (' + c.detail + ')' : '')));
if (report.totalFails) { console.error('MAP VALIDATION FAILED'); process.exit(1); }
console.log('map validation: all checks pass');
