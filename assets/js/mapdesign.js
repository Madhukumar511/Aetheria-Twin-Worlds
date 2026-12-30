/* AETHERIA — Twin Worlds · assets/js/mapdesign.js — the authored
   map design: zones, the Dustfall village plan, the path network
   and forest clearings/groves. ONE source of truth: terrain pads
   (land.js), village buildings + path ribbons (buildings.js),
   tree placement (vegetation.js / forest.js), NPC waypoints
   (toolbox.js), the minimap (minimap.js) and the placement audit
   all read this file, so the map the player sees, walks and is
   shown can never disagree. Pure data + geometry helpers, no
   rendering; loaded right after land.js.
   Layout intent (RDR2-style readability, not random scatter):
   spawn camp -> paved road -> Dustfall main street/plaza ->
   bridge -> homestead; dirt trails branch to the lake dock,
   Pine Ridge and the western arena. Buildings front the street
   in aligned lots with walkable alleys; trees grow in groves
   with clearings and real spacing between trunks. */
(function () {
  'use strict';

  /* ---------- village plan: Dustfall Town ----------
     Main street runs north-south at x=-40 (z 8..-34), cross lane
     east-west at z=-14 to the water tower. Plaza at the crossing.
     Lots front the street: west side faces east (ry=+PI/2),
     east side faces west (ry=-PI/2). Lot centres are 11 m apart
     along the street; building widths leave 2.4-5 m alleys. */
  var village = {
    name: 'Dustfall Town',
    center: { x: -40, z: -14 },
    bounds: { x1: -58, z1: -36, x2: -22, z2: 8 },
    plaza: { x: -40, z: -14, w: 15, d: 13 },
    mainStreet: { x: -40, z1: 8, z2: -34, width: 8 },
    crossLane: { z: -14, x1: -58, x2: -20, width: 5 },
    lots: [
      { name: 'Saloon', x: -49, z: -26, ry: Math.PI / 2,
        w: 8.6, d: 6, wallH: 3.5, doorX: 0 },
      { name: 'General store', x: -49, z: -15, ry: Math.PI / 2,
        w: 7.5, d: 5.6, wallH: 3.1, doorX: -1.2 },
      { name: 'House (west)', x: -49, z: -4, ry: Math.PI / 2,
        w: 6.8, d: 5.2, wallH: 3.0 },
      { name: 'House (east)', x: -31, z: -26, ry: -Math.PI / 2,
        w: 6.4, d: 5, wallH: 2.9, doorX: 1 },
      { name: 'Stone house', x: -31, z: -15, ry: -Math.PI / 2,
        w: 5.6, d: 4.6, wallH: 2.8, stone: true }
      /* east lot at z=-4 stays an open stable yard (wagon,
         hitching rail, trough, garden fence) — a working yard,
         not a sixth random cabin */
    ],
    yard: { name: 'Stable yard', x: -31, z: -4, w: 11, d: 10 },
    /* authored shade trees: plaza corners + yard, clear of paths */
    yardTrees: [
      { x: -45.5, z: -20.5, sp: 2 }, { x: -33, z: -8.8, sp: 2 },
      { x: -53, z: -9.5, sp: 3 }, { x: -27.5, z: -21, sp: 2 }
    ],
    lanterns: [
      { x: -44.6, z: -28 }, { x: -35.4, z: -28 },
      { x: -44.6, z: -14 }, { x: -35.4, z: -14 },
      { x: -44.6, z: 0 }, { x: -35.4, z: 0 }
    ]
  };

  /* ---------- path network ----------
     kind: road (paved, roads.js) / street / lane / trail / spur.
     Trail polylines mirror land.json trails (the terrain benches
     carved in land.js) so the visible ribbon sits on the bench. */
  var cfg = window.LAND_CFG || {};
  var trailNodes = (cfg.trails || []).map(function (t) {
    return t.nodes.map(function (n) { return [n[0], n[1]]; });
  });
  var paths = [
    { name: 'Main road: spawn - Dustfall - bridge - homestead',
      kind: 'road', width: 5.5,
      pts: (typeof PATH !== 'undefined' ? PATH :
        [[0, 58], [-14, 34], [-30, 8], [-40, -14], [-16, -4],
         [8, 0], [49, 0], [65, 0], [86, -26], [104, -70]]) },
    { name: 'Dustfall main street', kind: 'street', width: 8,
      pts: [[-40, 8], [-40, -34]] },
    { name: 'Dustfall cross lane (water tower)', kind: 'lane',
      width: 5, pts: [[-58, -14], [-20, -14]] },
    { name: 'Lake trail: spawn - lake dock', kind: 'trail',
      width: 2.6, pts: trailNodes[2] ||
        [[0, 58], [-20, 80], [-32, 92], [-37, 103]] },
    { name: 'Pine Ridge trail: Dustfall - high country',
      kind: 'trail', width: 2.6, pts: trailNodes[0] ||
        [[-40, -14], [-58, -42], [-72, -70], [-86, -96]] },
    { name: 'West trail: Dustfall - arena', kind: 'trail',
      width: 2.6, pts: trailNodes[1] ||
        [[-40, -14], [-70, -8], [-100, -4], [-122, -2]] },
    { name: 'Campfire spur', kind: 'spur', width: 2,
      pts: [[0, 58], [3, 52], [6, 47]] },
    { name: 'Homestead lane', kind: 'trail', width: 2.6,
      pts: [[86, -26], [92, -42], [94, -54]] }
  ];
  paths.forEach(function (p) {
    var xs = p.pts.map(function (q) { return q[0]; });
    var zs = p.pts.map(function (q) { return q[1]; });
    p.bbox = { x1: Math.min.apply(null, xs) - 12,
      x2: Math.max.apply(null, xs) + 12,
      z1: Math.min.apply(null, zs) - 12,
      z2: Math.max.apply(null, zs) + 12 };
    p.length = 0;
    for (var i = 0; i < p.pts.length - 1; i++)
      p.length += Math.hypot(p.pts[i + 1][0] - p.pts[i][0],
        p.pts[i + 1][1] - p.pts[i][1]);
  });

  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var t = ((px - ax) * dx + (pz - az) * dz) /
      (dx * dx + dz * dz || 1);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(ax + dx * t - px, az + dz * t - pz);
  }
  /* distance to the nearest authored path centreline */
  function pathDistDesign(x, z) {
    var best = 1e9;
    for (var i = 0; i < paths.length; i++) {
      var p = paths[i], b = p.bbox;
      if (x < b.x1 || x > b.x2 || z < b.z1 || z > b.z2) continue;
      for (var j = 0; j < p.pts.length - 1; j++) {
        var d = segDist(x, z, p.pts[j][0], p.pts[j][1],
          p.pts[j + 1][0], p.pts[j + 1][1]);
        if (d < best) best = d;
      }
    }
    return best;
  }

  /* ---------- zones: where the player can / cannot go ----------
     walk: open ground. blocked reasons are descriptive (water,
     cliff, built-up, city) — physics still allows swimming and
     climbing; the design layer names the intended traversal. */
  var zones = [
    { name: 'Spawn Camp', kind: 'camp', x: 0, z: 58, r: 20,
      walk: true, note: 'start, campfire, signpost to Dustfall/lake' },
    { name: 'Dustfall Town', kind: 'village', x: -40, z: -14, r: 30,
      walk: true, note: 'main street, plaza, lots, stable yard' },
    { name: 'Spawn Lake', kind: 'lake', x: -66, z: 112, r: 30,
      walk: false, note: 'water; dock + shore path only' },
    { name: 'River corridor', kind: 'river', x: 49, z: 0, r: 18,
      walk: false, note: 'cross at the bridge (z=0) or swim' },
    { name: 'Neon City', kind: 'city', x: 149, z: 101, r: 78,
      walk: true, note: 'Nova district, streets on the plateau' },
    { name: 'East Homestead', kind: 'farm', x: 96, z: -58, r: 24,
      walk: true, note: 'June ranch, fenced pasture' },
    { name: 'Old Hill Cabin', kind: 'cabin', x: -118, z: 64, r: 18,
      walk: true, note: 'prospector hut on Cabin Hill' },
    { name: 'Pine Ridge', kind: 'highland', x: -86, z: -96, r: 34,
      walk: true, note: 'trail climb, pine forest, gold' },
    { name: 'Boss Arena', kind: 'arena', x: -132, z: -2, r: 30,
      walk: true, note: 'Emberfall Giant, west trail' }
  ];
  (window.DISTRICTS || []).forEach(function (d) {
    zones.push({ name: d.name, kind: 'district-' + d.type,
      x: d.x, z: d.z, r: d.r, walk: true,
      note: d.sub + '; spoke highway + ring road' });
  });

  /* authored clearings: meadows/pastures where forest thins to
     scattered shade trees instead of a wall of trunks */
  var clearings = [
    { name: 'Spawn meadow', x: 0, z: 58, r: 30 },
    { name: 'Dustfall fields', x: -40, z: 16, r: 30 },
    { name: 'Lake shore meadow', x: -36, z: 98, r: 26 },
    { name: 'Homestead pasture', x: 96, z: -58, r: 32 },
    { name: 'Bridge meadow', x: 68, z: 6, r: 24 },
    { name: 'Arena approach', x: -112, z: -2, r: 24 }
  ];
  function clearingFactor(x, z) {
    var f = 1;
    for (var i = 0; i < clearings.length; i++) {
      var c = clearings[i];
      var d = Math.hypot(x - c.x, z - c.z);
      if (d < c.r) {
        var t = d / c.r;
        f = Math.min(f, 0.05 + 0.95 * t * t * (3 - 2 * t));
      }
    }
    return f;
  }
  /* grove field: low-frequency noise carves groves vs clearings
     across the whole world (RDR2 stand structure) */
  function groveFactor(x, z) {
    var n = (typeof fbm === 'function') ?
      fbm(x * 0.0075 + 41, z * 0.0075 + 13) : 0.5;
    if (n < 0.40) return 0.07;              /* clearing */
    if (n < 0.50) return 0.07 + (n - 0.40) * 6.3;  /* edge */
    if (n > 0.66) return 1.35;              /* grove core */
    return 0.7 + (n - 0.50) * 2.2;          /* open woodland */
  }

  function inVillage(x, z, pad) {
    var b = village.bounds, p = pad || 0;
    return x > b.x1 - p && x < b.x2 + p && z > b.z1 - p && z < b.z2 + p;
  }
  /* may a wild tree grow here? (authored yard trees bypass this) */
  function treeAllowed(x, z) {
    if (inVillage(x, z, 2)) return false;
    if (pathDistDesign(x, z) < 6) return false;
    return true;
  }
  function traversable(x, z) {
    var h = heightAt(x, z);
    var r = Math.hypot(x, z);
    if (r > (window.PLAY_RADIUS || 1140))
      return { walk: false, reason: 'world rim mountains' };
    var onBridge = Math.abs(z) < 3 && Math.abs(x - riverX(0)) < 17;
    if (h < -0.35 && !onBridge)
      return { walk: false, reason: 'water (swim / dock / bridge)' };
    var slope = (typeof slopeAt === 'function') ? slopeAt(x, z) : 0;
    if (slope > 0.95 && pathDistDesign(x, z) > 4)
      return { walk: false, reason: 'cliff / steep slope' };
    if (x > 80 && x < 218 && z > 34 && z < 168)
      return { walk: true, reason: 'Neon City streets' };
    if (inVillage(x, z, 0))
      return { walk: true, reason: 'Dustfall street/plaza/lots' };
    if (pathDistDesign(x, z) < 4)
      return { walk: true, reason: 'authored path' };
    return { walk: true, reason: 'open ground' };
  }

  /* ---------- design audit (called by placement audit) ---------- */
  function audit() {
    var checks = [];
    function check(name, fail, total, detail) {
      checks.push({ name: name, fail: fail, total: total,
        detail: detail || '' });
    }
    /* path continuity: sampled centreline must stay walkable —
       no water (bridge excepted), no cliff steps */
    paths.forEach(function (p) {
      var fail = 0, n = 0, prevH = null;
      for (var i = 0; i < p.pts.length - 1; i++) {
        var ax = p.pts[i][0], az = p.pts[i][1];
        var bx = p.pts[i + 1][0], bz = p.pts[i + 1][1];
        var len = Math.hypot(bx - ax, bz - az);
        var steps = Math.max(1, Math.round(len / 2));
        for (var s = 0; s <= steps; s++) {
          var x = ax + (bx - ax) * s / steps;
          var z = az + (bz - az) * s / steps;
          var onBridge = Math.abs(z) < 3 &&
            Math.abs(x - riverX(0)) < 17;
          var h = onBridge ? bridgeDeckY(x) : heightAt(x, z);
          n++;
          if (!onBridge && h < -0.2) fail++;
          if (prevH !== null && Math.abs(h - prevH) > 1.6) fail++;
          prevH = h;
        }
      }
      check('path continuous: ' + p.name, fail, n,
        Math.round(p.length) + 'm, ' + p.kind);
    });
    /* village lots: aligned facing, no overlap, walkable alleys */
    var lotFail = 0;
    village.lots.forEach(function (lot, i) {
      var frontX = Math.sin(lot.ry), frontZ = Math.cos(lot.ry);
      var toStreet = village.mainStreet.x - lot.x;
      if (frontX * Math.sign(toStreet) < 0.9) lotFail++;
      village.lots.forEach(function (other, j) {
        if (j <= i) return;
        var dx = Math.abs(lot.x - other.x), dz = Math.abs(lot.z - other.z);
        var needX = (lot.d + other.d) / 2 + 1;
        var needZ = (lot.w + other.w) / 2 + 2.2; /* alley >= 2.2 m */
        if (dx < needX && dz < needZ) lotFail++;
      });
    });
    check('village lots face street, alleys >=2.2m, no overlap',
      lotFail, village.lots.length,
      village.lots.map(function (l) { return l.name; }).join(', '));
    /* forest records vs design (when forest.js has run) */
    var recs = window.__forestRecords;
    if (recs && recs.length) {
      var onPath = 0, inVill = 0, inWater = 0;
      recs.forEach(function (rec) {
        if (rec.authored) return;
        if (pathDistDesign(rec.x, rec.z) < 4) onPath++;
        if (inVillage(rec.x, rec.z, 0)) inVill++;
        if (rec.y < 0.2) inWater++;
      });
      check('forest trees clear of paths', onPath, recs.length);
      check('forest trees out of village lots/streets', inVill,
        recs.length);
      check('forest trees out of water', inWater, recs.length);
      /* trunk spacing: grid sample, min neighbour distance */
      var grid = {}, spacingFail = 0, checked = 0;
      recs.forEach(function (rec) {
        var cx = Math.floor(rec.x / 6), cz = Math.floor(rec.z / 6);
        for (var ix = cx - 1; ix <= cx + 1; ix++)
          for (var iz = cz - 1; iz <= cz + 1; iz++) {
            var cell = grid[ix + ',' + iz];
            if (!cell) continue;
            for (var i = 0; i < cell.length; i++) {
              checked++;
              if (Math.hypot(cell[i].x - rec.x, cell[i].z - rec.z) < 3.4)
                spacingFail++;
            }
          }
        var k = cx + ',' + cz;
        (grid[k] || (grid[k] = [])).push(rec);
      });
      check('forest trunk spacing >=3.4m (groves, not walls)',
        spacingFail, recs.length, checked + ' neighbour pairs');
    }
    var fails = checks.reduce(function (a, c) { return a + c.fail; }, 0);
    var report = { checks: checks, totalFails: fails,
      zones: zones.length, paths: paths.length,
      villageLots: village.lots.length };
    window.__mapDesignReport = report;
    return report;
  }

  window.WORLD_DESIGN = { village: village, paths: paths,
    zones: zones, clearings: clearings };
  window.designPathDist = pathDistDesign;
  window.designTreeAllowed = treeAllowed;
  window.designInVillage = inVillage;
  window.designClearingFactor = clearingFactor;
  window.designGroveFactor = groveFactor;
  window.designTraversable = traversable;
  window.runMapDesignAudit = audit;
  if (window.console) console.info('Aetheria map design: ' +
    zones.length + ' zones, ' + paths.length + ' authored paths, ' +
    'Dustfall ' + village.lots.length + ' street lots + plaza/yard, ' +
    clearings.length + ' clearings');
})();
