/* AETHERIA — Twin Worlds · assets/js/land.js — the land itself.
   BIG WORLD (Gangster-Vegas style compression): the authored core
   valley (760 m, baked grids below) is only the centre of a
   2,560 m x 2,560 m world (was 760x760, playable radius 292 m;
   now playable radius 1,140 m). The outer 8 districts, ring +
   spoke highways, second lake and river extension are NOT stored
   as objects or grids: they are generated deterministically from
   seeds/formulas in this file (outerHeight / biomeOuter /
   placementOuter), and world.js + outer.js stream terrain chunks
   and instanced scatter around the player. The baked core grids
   are delta/RLE compressed, so the map files got SMALLER while
   the world grew ~11x in area.
   Map/land-first rebuild: the world shape lives in separate map
   files under assets/maps/ —
     land.json             authored features (hills, river, lake,
                           road/trail elevation profiles, pads)
     land-heightmap.json   baked height grid (int16 base64)
     land-biomes.json      baked biome/splat grid (one char/cell)
     land-placement.json   baked scatter-placement grid
   loader.js fetches them; this module decodes the grids and
   provides heightAt / slopeAt / biomeAt / placementAt for every
   other module. If the baked files cannot be fetched (file://),
   the same feature generator below rebuilds the grids in memory,
   so the land is identical either way. Classic script, loaded
   after core.js, before textures.js / world.js (the 3D builder). */
(function () {
  'use strict';

  /* ---------- small pure utils (same noise as core.js) ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function hash2(x, z) {
    var s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function noise2(x, z) {
    var xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    var u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
      lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
  }
  function fbm(x, z) {
    return noise2(x, z) * 0.55 + noise2(x * 2.13 + 7, z * 2.13 + 3) * 0.3 +
      noise2(x * 4.7 + 13, z * 4.7 + 9) * 0.15;
  }

  /* ---------- authored defaults (mirror of assets/maps/land.json;
     used only when the JSON cannot be fetched) ---------- */
  var DEFAULTS = {
    extent: 380, grid: 321, waterLevel: -0.22,
    river: { baseX: 42, amp1: 17, freq1: 0.014, amp2: 7, freq2: 0.037,
      phase2: 1.7, bedY: -1.7, bedHalfWidth: 4.2, bankWidth: 11,
      floodplainY: 1.85, floodplainWidth: 26 },
    lake: { x: -66, z: 112, bedY: -2.3, bedRadius: 15, shoreRadius: 26,
      shoreY: 1.6, blend: 26, stretchX: 1.25, stretchZ: 0.82, rot: -0.35 },
    pool: { x: 62, z: 14, bedY: 0.1, bedRadius: 5, shoreRadius: 9 },
    hills: [
      { x: -92, z: -102, amp: 15, sigma: 52 }, { x: -158, z: 28, amp: 12, sigma: 55 },
      { x: -128, z: 128, amp: 11, sigma: 52 }, { x: -118, z: 64, amp: 6, sigma: 34 },
      { x: -24, z: -168, amp: 13, sigma: 58 }, { x: 118, z: -138, amp: 15, sigma: 60 },
      { x: 205, z: -70, amp: 10, sigma: 55 }, { x: 238, z: 30, amp: 12, sigma: 60 },
      { x: -30, z: 215, amp: 10, sigma: 60 }, { x: 60, z: 225, amp: 9, sigma: 55 },
      { x: 85, z: 17, amp: 9, sigma: 20, sx: 0.75, sz: 1.5, rot: 0.4 },
      { x: 104, z: -62, amp: 3.5, sigma: 40 },
      { x: -30, z: 30, amp: 1.6, sigma: 18 }, { x: 26, z: 88, amp: 1.2, sigma: 16 }
    ],
    pads: [
      { x: 0, z: 54, y: 2.65, r: 17, blend: 18 },
      { x: -40, z: -14, y: 2.45, r: 34, blend: 22 },
      { x: 96, z: -58, y: 4.6, r: 19, blend: 20 },
      { x: -118, z: 64, y: 7.4, r: 13, blend: 20 },
      { x: -132, z: -2, y: 3.4, r: 30, blend: 18, rimAmp: 3.4, rimAt: 42, rimWidth: 10 },
      { x: -155, z: -72, y: 7.5, r: 26, blend: 42 },
      { x: 84, z: -178, y: 6.5, r: 26, blend: 42 },
      { x: -188, z: 88, y: 6.0, r: 26, blend: 42 },
      { x: -72, z: 188, y: 5.5, r: 26, blend: 42 },
      { x: 192, z: -58, y: 8.0, r: 26, blend: 42 },
      { x: 98, z: 198, y: 4.2, r: 26, blend: 36 },
      { x: -228, z: -168, y: 11, r: 26, blend: 48 },
      { x: 224, z: 196, y: 9, r: 26, blend: 48 },
      { x: -196, z: 214, y: 9.5, r: 26, blend: 48 }
    ],
    cityPad: { x1: 80, z1: 34, x2: 218, z2: 168, y: 3.0, blend: 20 },
    road: { nodes: [[0, 58, 2.65], [-14, 34, 2.7], [-30, 8, 2.55],
      [-40, -14, 2.45], [-16, -4, 2.5], [8, 0, 2.55], [32.94, 0, 2.6],
      [64.94, 0, 2.7], [86, -26, 3.6], [104, -70, 4.55]],
      flatHalfWidth: 3.4, shoulderWidth: 9.5 },
    trails: [
      { nodes: [[-40, -14, 2.45], [-58, -42, 7.0], [-72, -70, 10.5], [-86, -96, 14.5]] },
      { nodes: [[-40, -14, 2.45], [-70, -8, 3.0], [-100, -4, 3.3], [-122, -2, 3.4]] },
      { nodes: [[0, 58, 2.65], [-20, 80, 2.7], [-32, 92, 2.55], [-37, 103, 2.35]] }
    ]
  };

  var maps = (typeof window !== 'undefined' && window.AETHERIA_MAPS) || {};
  var CFG = maps.land && maps.land.hills ? maps.land : DEFAULTS;
  var EXT = CFG.extent || 380;
  var N = CFG.grid || 321;
  var STEP = (EXT * 2) / (N - 1);
  var RIV = CFG.river;

  function landRiverX(z) {
    return RIV.baseX + RIV.amp1 * Math.sin(z * RIV.freq1) +
      RIV.amp2 * Math.sin(z * RIV.freq2 + RIV.phase2);
  }
  /* nearest point on a [x,z,elev] polyline: distance + elevation */
  function nearestLine(x, z, nodes) {
    var bestD = 1e9, bestE = nodes[0][2];
    for (var i = 0; i < nodes.length - 1; i++) {
      var ax = nodes[i][0], az = nodes[i][1], bx = nodes[i + 1][0], bz = nodes[i + 1][1];
      var dx = bx - ax, dz = bz - az;
      var t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      var ex = ax + dx * t - x, ez = az + dz * t - z;
      var d = Math.sqrt(ex * ex + ez * ez);
      if (d < bestD) { bestD = d; bestE = lerp(nodes[i][2], nodes[i + 1][2], t); }
    }
    return { d: bestD, elev: bestE };
  }
  function rectDist(x, z, r) {
    var dx = Math.max(r.x1 - x, 0, x - r.x2);
    var dz = Math.max(r.z1 - z, 0, z - r.z2);
    return Math.sqrt(dx * dx + dz * dz);
  }

  /* normalised distance to the lake centre: rotated ellipse with
     an angle-warped radius, in "shore metres" (shoreRadius = the
     beach ring, bedRadius = the deep bowl) */
  function lakeDist(x, z) {
    var lk = CFG.lake;
    var dx = x - lk.x, dz = z - lk.z;
    var rot = lk.rot || 0;
    if (rot) {
      var cr = Math.cos(rot), sr = Math.sin(rot);
      var rx = dx * cr - dz * sr, rz = dx * sr + dz * cr;
      dx = rx; dz = rz;
    }
    var ex = dx / (lk.stretchX || 1), ez = dz / (lk.stretchZ || 1);
    var d = Math.sqrt(ex * ex + ez * ez);
    if (d < 0.001) return 0;
    var ang = Math.atan2(ez, ex);
    var warp = 0.84 + 0.34 * fbm(Math.cos(ang) * 1.6 + 9.2,
      Math.sin(ang) * 1.6 + 4.1);
    return d / warp;
  }


  /* ---------- BIG WORLD: outer districts from seeds ----------
     No stored height/biome/scatter grids out here: a handful of
     district definitions + noise fields + analytic road distance
     describe ~5.8 km2 of outer land. Same seed => same world on
     every device, so collision, terrain chunks, scatter and the
     minimap all agree without downloading the world. */
  var WORLD_EXT = 1280;          /* world is 2,560 m across */
  var PLAY_R = 1140;             /* playable radius (was 292) */
  var LAKE2 = { x: -820, z: 600, shoreRadius: 95, bedRadius: 55,
    bedY: -2.4, shoreY: 1.5 };
  var DISTRICTS = [
    { name: 'Neon Strip', sub: 'Casinos, towers and the big lights',
      x: 860, z: 360, r: 205, padR: 138, elev: 1.5, amp: 1, type: 'city' },
    { name: 'Aurelia Heights', sub: 'East city towers',
      x: 820, z: -520, r: 185, padR: 118, elev: 5, amp: 3, type: 'city' },
    { name: 'Sunspire Dunes', sub: 'Desert town under the mesas',
      x: 560, z: 880, r: 215, padR: 88, elev: 4, amp: 7, type: 'desert' },
    { name: 'Emerald Wilds', sub: 'Deep forest and river bends',
      x: -140, z: 940, r: 215, padR: 78, elev: 3, amp: 5, type: 'forest' },
    { name: 'Serenity Lake', sub: 'Lakeside town, clear water',
      x: -700, z: 700, r: 210, padR: 86, elev: 0.5, amp: 4, type: 'lake' },
    { name: 'Red Mesa', sub: 'Canyon town in the red rock',
      x: -940, z: 40, r: 205, padR: 88, elev: 9, amp: 13, type: 'mesa' },
    { name: 'Pinefall Highlands', sub: 'Pine forests, high passes',
      x: -680, z: -660, r: 215, padR: 86, elev: 15, amp: 15, type: 'pine' },
    { name: 'Snowcap', sub: 'Snowfields and the high lodge',
      x: -240, z: -960, r: 205, padR: 84, elev: 24, amp: 17, type: 'snow' }
  ];
  function baseHeight(x, z) {
    return 3.0 + (fbm(x * 0.0015 + 3, z * 0.0015 + 7) - 0.5) * 6.5 +
      (noise2(x * 0.0055 + 11, z * 0.0055 + 1) - 0.5) * 2.6;
  }
  DISTRICTS.forEach(function (d) {
    var len = Math.hypot(d.x, d.z);
    d.ux = d.x / len; d.uz = d.z / len; d.dist0 = len;
    d.padY = clamp(baseHeight(d.x, d.z) + d.elev, 1.7, 64);
  });
  function ringRadius(theta) {
    return 720 + 42 * Math.sin(theta * 3 + 1.3) +
      26 * Math.sin(theta * 5 - 0.7);
  }
  /* analytic distance to the highway network: one ring road plus
     a spoke highway to every district. No stored polylines. */
  function roadDistOuter(x, z) {
    var r = Math.hypot(x, z);
    var d = Math.abs(r - ringRadius(Math.atan2(z, x)));
    for (var i = 0; i < DISTRICTS.length; i++) {
      var s = DISTRICTS[i];
      var proj = s.ux * x + s.uz * z;
      var perp = Math.abs(s.ux * z - s.uz * x);
      var ds;
      if (proj < 150) ds = Math.hypot(x - s.ux * 150, z - s.uz * 150);
      else if (proj > s.dist0 + 60)
        ds = Math.hypot(x - s.ux * (s.dist0 + 60), z - s.uz * (s.dist0 + 60));
      else ds = perp;
      if (ds < d) d = ds;
    }
    return d;
  }
  function districtAt(x, z) {
    var best = null, bestW = 0, bestDist = 1e9;
    for (var i = 0; i < DISTRICTS.length; i++) {
      var d = DISTRICTS[i];
      var dx = x - d.x, dz = z - d.z, reach = d.r * 1.35;
      if (dx * dx + dz * dz > reach * reach) continue;
      var dist = Math.sqrt(dx * dx + dz * dz);
      var w = sstep(reach, d.r * 0.5, dist);
      if (w > bestW) { bestW = w; best = d; bestDist = dist; }
    }
    return { d: best, w: bestW, dist: bestDist };
  }
  function lake2Dist(x, z) {
    var dx = (x - LAKE2.x) / 1.18, dz = (z - LAKE2.z) / 0.86;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.001) return 0;
    var ang = Math.atan2(dz, dx);
    return d / (0.86 + 0.3 * fbm(Math.cos(ang) * 1.7 + 4.4,
      Math.sin(ang) * 1.7 + 8.8));
  }
  var _dists = new Float64Array(DISTRICTS.length);
  function outerHeight(x, z) {
    var r = Math.hypot(x, z);
    var h = baseHeight(x, z);
    var roadTarget = h, cityW = 0, amp = 4.5, i, d, dist, w;
    for (i = 0; i < DISTRICTS.length; i++) {
      d = DISTRICTS[i];
      var ddx = x - d.x, ddz = z - d.z;
      dist = Math.sqrt(ddx * ddx + ddz * ddz);
      _dists[i] = dist;
      if (dist < d.r * 1.7) {
        w = sstep(d.r * 1.35, d.r * 0.5, dist);
        h += d.elev * w; roadTarget += d.elev * w; amp += d.amp * w;
        if (d.type === 'city' && w > cityW) cityW = w;
      }
    }
    /* ridged hills, amplitude set by district biome: snow/pine/
       mesa country is mountainous, city/desert stays open */
    var ridge = 1 - Math.abs(2 * fbm(x * 0.004 + 21, z * 0.004 + 13) - 1);
    var mask = sstep(340, 620, r) * (1 - cityW * 0.92);
    h += mask * Math.min(amp, 34) * ridge * ridge *
      (0.5 + 0.5 * noise2(x * 0.011 + 4, z * 0.011 + 9));
    h += (noise2(x * 0.016 + 5, z * 0.016 + 2) - 0.5) * 1.7 *
      sstep(300, 540, r) * (1 - cityW * 0.7);
    /* district pads: flat town/city ground blended into hills */
    for (i = 0; i < DISTRICTS.length; i++) {
      d = DISTRICTS[i]; dist = _dists[i];
      if (dist < d.padR + 85)
        h = lerp(d.padY, h, sstep(d.padR, d.padR + 85, dist));
    }
    if (h < 0.85) h = 0.85; /* dry floor: water is carved below */
    /* Serenity Lake basin */
    var ld = lake2Dist(x, z);
    if (ld < LAKE2.shoreRadius + 80) {
      var benchY = LAKE2.shoreY +
        (fbm(x * 0.02 + 17, z * 0.02 + 3) - 0.5) * 0.6;
      h = lerp(benchY, h,
        sstep(LAKE2.shoreRadius * 0.94, LAKE2.shoreRadius + 80, ld));
      if (ld < LAKE2.shoreRadius) {
        var bowl = LAKE2.bedY +
          Math.pow(clamp(ld / LAKE2.bedRadius, 0, 1), 2) * 0.9;
        h = lerp(bowl, h, sstep(LAKE2.bedRadius, LAKE2.shoreRadius, ld));
      }
    }
    /* the river keeps flowing north and south through the whole
       world: wide valley bench, then the carved channel */
    var rd = Math.abs(x - landRiverX(z));
    if (rd < 95) {
      var floodY = 1.85 + (fbm(z * 0.02, 4) - 0.5) * 0.5;
      h = lerp(h, floodY, sstep(95, 24, rd) * 0.93);
    }
    if (rd < 11) h = lerp(RIV.bedY, h, sstep(RIV.bedHalfWidth, 11, rd));
    /* highways are cut/filled benches following the smooth
       regional profile (causeways where they cross the river) */
    var roadD = roadDistOuter(x, z);
    if (roadD < 17 && r > 245) {
      h = lerp(h, Math.max(roadTarget, 1.35),
        sstep(17, 5.5, roadD) * 0.97);
    }
    /* world rim: real mountains close the playable disc */
    if (r > 1110) {
      var rim = sstep(1110, 1290, r);
      h += rim * rim * (42 + ridge * 58);
    }
    return h;
  }
  /* one classification pass for biome + placement (shared road /
     district lookups — this runs per terrain vertex) */
  function classifyOuter(x, z, h) {
    var roadD = roadDistOuter(x, z);
    var da = districtAt(x, z);
    var biome;
    if (roadD < 5.8)
      biome = (da.d && da.d.type === 'city' && da.w > 0.4) ? 'P' : 'M';
    else if (h < -1.5) biome = 'W';
    else if (h < 0.55) biome = 'B';
    else if (da.d && da.w > 0.34) {
      var t = da.d.type;
      if (t === 'city') biome = 'P';
      else if (t === 'desert') biome = fbm(x * 0.02 + 8, z * 0.02 + 2) > 0.58 ? 'B' : 'D';
      else if (t === 'mesa') biome = fbm(x * 0.018 + 5, z * 0.018 + 9) > 0.5 ? 'C' : 'D';
      else if (t === 'snow') biome = h > 17 ? 'S' : (fbm(x * 0.02 + 3, z * 0.02 + 6) > 0.55 ? 'R' : 'D');
      else if (t === 'pine') biome = 'F';
      else if (t === 'forest') biome = fbm(x * 0.014 + 7, z * 0.014 + 1) > 0.45 ? 'F' : 'L';
      else biome = fbm(x * 0.016 + 2, z * 0.016 + 8) > 0.5 ? 'L' : 'G';
    }
    else if (h > 36) biome = 'S';
    else if (h > 25) biome = fbm(x * 0.02 + 9, z * 0.02 + 4) > 0.45 ? 'R' : 'D';
    else {
      var moisture = fbm(x * 0.008 + 47, z * 0.008 + 3);
      var forestN = fbm(x * 0.009 + 31, z * 0.009 + 17);
      var dryN = fbm(x * 0.01 + 51, z * 0.01 + 29);
      if (forestN > 0.6 && moisture > 0.4) biome = 'F';
      else if (dryN > 0.68) biome = 'D';
      else if (moisture > 0.62) biome = 'L';
      else biome = 'G';
    }
    var place;
    if (h < 0.55 || roadD < 8.5) place = 'X';
    else if (da.d && da.dist < da.d.padR * 0.94 &&
        da.d.type !== 'forest') place = 'X'; /* built-up pad */
    else if (biome === 'F') place = 'F';
    else if (biome === 'R' || biome === 'S' || biome === 'C') place = 'R';
    else if (biome === 'P' || biome === 'M' || biome === 'W') place = 'X';
    else if (biome === 'B') place = 'W';
    else place = fbm(x * 0.017 + 63, z * 0.017 + 5) > 0.52 ? 'T' : 'G';
    return { biome: biome, place: place, roadD: roadD, district: da };
  }
  function biomeOuter(x, z, h) { return classifyOuter(x, z, h).biome; }
  function placementOuter(x, z, h) { return classifyOuter(x, z, h).place; }

  /* ---------- the feature stack: one coherent landform ----------
     Order matters: valley + hills + rim, then settlement pads cut
     into the hills, then the river carves through everything (so
     no pad can dam it), then lake/pool, then road and trails are
     cut/filled to their authored elevation profiles. */
  function landHeightRaw(x, z) {
    var r = Math.sqrt(x * x + z * z);
    /* valley floor: broad swells + gentle medium rolling, readable
       at walking scale instead of noise bumps */
    var h = 2.7 + (fbm(x * 0.008 + 3, z * 0.008 + 7) - 0.5) * 2.2 +
      (fbm(x * 0.03 + 11, z * 0.03 + 1) - 0.5) * 0.7;
    /* regional rise: west uplands, north hills, east bench */
    h += sstep(-40, -190, x) * 5.5;
    h += sstep(-60, -210, z) * 4.5;
    h += sstep(70, 190, x) * 3.0;
    /* authored hill masses as irregular ridges, never cones:
       the sample point is domain-warped by low-frequency noise
       (so contour lines wander instead of circling the summit),
       each mass can be stretched/rotated into a ridge (sx/sz/rot),
       and a ridged-noise crest breaks the skyline into shoulders
       and saddles instead of one smooth pyramid peak */
    for (var i = 0; i < CFG.hills.length; i++) {
      var hl = CFG.hills[i];
      var warp = hl.sigma * 0.62;
      var wx = x + (fbm(x * 0.011 + hl.x * 0.07, z * 0.011 + 3) - 0.5) * warp;
      var wz = z + (fbm(x * 0.011 + 9, z * 0.011 + hl.z * 0.07) - 0.5) * warp;
      var dx = wx - hl.x, dz = wz - hl.z;
      var reach = hl.sigma * 3.4 * Math.max(hl.sx || 1, hl.sz || 1);
      if (dx * dx + dz * dz > reach * reach) continue;
      if (hl.rot) {
        var cr = Math.cos(hl.rot), sr = Math.sin(hl.rot);
        var rx = dx * cr - dz * sr, rz = dx * sr + dz * cr;
        dx = rx; dz = rz;
      }
      var ex = dx / (hl.sigma * (hl.sx || 1));
      var ez = dz / (hl.sigma * (hl.sz || 1));
      var d2 = ex * ex + ez * ez;
      if (d2 > 11) continue;
      var crest = 1 - Math.abs(2 * fbm(x * 0.016 + hl.x * 0.11,
        z * 0.016 + hl.z * 0.11) - 1);
      h += hl.amp * Math.exp(-d2 / 2) *
        (0.66 + 0.42 * fbm(x * 0.02 + hl.x * 0.13, z * 0.02 + hl.z * 0.13) +
         0.34 * crest * Math.exp(-d2));
    }
    /* mountain rim: ridged noise silhouette around the playable
       valley, rising well past the hamlet benches */
    /* rim radius is domain-warped so the range front advances and
       retreats in spurs and bays instead of circling the valley
       as one smooth cone wall; two ridge octaves break the crest */
    var rWarp = r + (fbm(x * 0.008 + 3, z * 0.008 + 17) - 0.5) * 84;
    var rim = sstep(238, 362, rWarp);
    if (rim > 0) {
      var ridge = 1 - Math.abs(2 * fbm(x * 0.006 + 21, z * 0.006 + 13) - 1);
      var ridge2 = 1 - Math.abs(2 * fbm(x * 0.021 + 7, z * 0.021 + 29) - 1);
      h += rim * rim * (20 + ridge * 42 + ridge2 * ridge2 * 17) +
        sstep(302, 380, rWarp) * 16;
    }
    /* settlement pads + hamlet benches: flat ground where people
       live, blended into the surrounding hills */
    var padsSorted = CFG.pads.slice().sort(function (a, b) {
      return b.blend - a.blend;
    });
    for (var p = 0; p < padsSorted.length; p++) {
      var pd = padsSorted[p];
      var pdx = x - pd.x, pdz = z - pd.z;
      var dist = Math.sqrt(pdx * pdx + pdz * pdz);
      if (pd.rimAmp) {
        var rd0 = (dist - pd.rimAt) / pd.rimWidth;
        h += pd.rimAmp * Math.exp(-rd0 * rd0);
      }
      if (dist < pd.r + pd.blend) {
        h = lerp(pd.y, h, sstep(pd.r, pd.r + pd.blend, dist));
      }
    }
    /* Neon City plateau: a real rectangular bench, not a disc */
    var cp = CFG.cityPad;
    var cd = rectDist(x, z, cp);
    if (cd < cp.blend) h = lerp(cp.y, h, sstep(0, cp.blend, cd));
    /* river: floodplain bench, then a carved channel whose bed is
       always below water level and whose banks always rise above
       it — the river reads as one continuous watercourse */
    var rd = Math.abs(x - landRiverX(z));
    if (rd < RIV.floodplainWidth) {
      var floodY = RIV.floodplainY + (fbm(z * 0.02, 4) - 0.5) * 0.5;
      h = lerp(h, floodY, sstep(RIV.floodplainWidth, RIV.bankWidth, rd) *
        0.88 * sstep(0, 18, cd));
    }
    if (rd < RIV.bankWidth) {
      h = lerp(RIV.bedY, h, sstep(RIV.bedHalfWidth, RIV.bankWidth, rd));
    }
    /* lake: an irregular elliptical basin BENCHED into the west
       uplands. The old lake was a small circular carve dropped
       into terrain 7-13 m above water level, so its banks were a
       steep faceted pit wall — the "pyramid" behind spawn. Now
       the whole shore ring is first blended down to a meadow
       bench at shoreY over a wide blend, then the bed is carved
       as a gentle bowl below it: beach, shallows, deep middle,
       hills rising again beyond the bench. The shoreline radius
       is noise-warped by angle so the waterline wanders like a
       real lake instead of tracing a perfect ellipse. */
    var lk = CFG.lake;
    var ld = lakeDist(x, z);
    var lkBlend = lk.blend || 24;
    if (ld < lk.shoreRadius + lkBlend) {
      var benchY = (lk.shoreY != null ? lk.shoreY : 1.6) +
        (fbm(x * 0.03 + 31, z * 0.03 + 7) - 0.5) * 0.7;
      h = lerp(benchY, h,
        sstep(lk.shoreRadius * 0.94, lk.shoreRadius + lkBlend, ld));
    }
    if (ld < lk.shoreRadius) {
      var bowl = lk.bedY + Math.pow(clamp(ld / lk.bedRadius, 0, 1), 2) * 0.85 +
        (fbm(x * 0.06 + 5, z * 0.06 + 11) - 0.5) * 0.35;
      h = lerp(bowl, h, sstep(lk.bedRadius, lk.shoreRadius, ld));
    }
    var pl = CFG.pool;
    var pld = Math.hypot(x - pl.x, z - pl.z);
    if (pld < pl.shoreRadius) h = lerp(pl.bedY, h, sstep(pl.bedRadius, pl.shoreRadius, pld));
    /* road: cut/fill bench following the authored profile, masked
       out across the bridge span so the channel stays open */
    var road = nearestLine(x, z, CFG.road.nodes);
    if (road.d < CFG.road.shoulderWidth) {
      var w = sstep(CFG.road.shoulderWidth, CFG.road.flatHalfWidth, road.d);
      var bcx = landRiverX(0);
      var bridgeMask = (1 - sstep(13.5, 16.5, Math.abs(x - bcx))) *
        (1 - sstep(7, 11, Math.abs(z)));
      h = lerp(h, road.elev, w * 0.97 * (1 - bridgeMask));
    }
    /* dirt trails: narrower, softer benches */
    for (var t = 0; t < CFG.trails.length; t++) {
      var tr = nearestLine(x, z, CFG.trails[t].nodes);
      if (tr.d < 5.2) h = lerp(h, tr.elev, sstep(5.2, 1.8, tr.d) * 0.9);
    }
    /* micro relief, kept off the road bench and out of the water */
    var microMask = sstep(-0.1, 0.9, h) * sstep(2.6, 6, road.d) *
      sstep(2, 10, cd);
    h += (fbm(x * 0.14 + 5, z * 0.14 + 9) - 0.5) * 0.16 * microMask;
    return h;
  }

  /* ---------- biome + placement classification ---------- */
  function classify(x, z, h, slope) {
    var rd = Math.abs(x - landRiverX(z));
    var road = nearestLine(x, z, CFG.road.nodes);
    var trailD = 1e9;
    for (var t = 0; t < CFG.trails.length; t++) {
      trailD = Math.min(trailD, nearestLine(x, z, CFG.trails[t].nodes).d);
    }
    var cityD = rectDist(x, z, CFG.cityPad);
    var townD = Math.hypot(x + 40, z + 14);
    var arenaD = Math.hypot(x + 132, z + 2);
    var lakeD = lakeDist(x, z);
    var hN = h + (fbm(x * 0.02 + 61, z * 0.02 + 19) - 0.5) * 10;
    var moisture = fbm(x * 0.011 + 47, z * 0.011 + 3);
    var forestN = fbm(x * 0.011 + 31, z * 0.011 + 17);
    var dryN = fbm(x * 0.013 + 51, z * 0.013 + 29);

    var biome;
    if (cityD < 3) biome = 'P';
    else if (road.d < 3.7 || trailD < 2.0) biome = 'M';
    /* sandy shallows: only the deep bed is dark silt, so clear
       water over a pale beach shelf reads shallow at the shore */
    else if (h < -1.5) biome = 'W';
    else if (h < 0.55) biome = 'B';
    else if (townD < 31) biome = fbm(x * 0.06, z * 0.06) > 0.64 ? 'G' : 'M';
    else if (arenaD < 31) biome = fbm(x * 0.05 + 8, z * 0.05) > 0.6 ? 'C' : 'M';
    /* height thresholds are noise-jittered: hard cutoffs painted
       contour-line bands around every hill (the banded pyramid
       look), jitter makes rock/snow/dry patches break up the
       slope like real geology and vegetation */
    else if (slope > 0.82 && fbm(x * 0.03 + 51, z * 0.03 + 23) > 0.32) biome = 'R';
    else if (hN > 60 && slope < 0.55) biome = 'S';
    else if (hN > 25) biome = slope > 0.42 ? 'R' : (dryN > 0.5 ? 'D' : 'R');
    else if (slope > 0.52 && fbm(x * 0.02 + 77, z * 0.02 + 41) > 0.66) biome = 'C';
    else if (rd < 24 || lakeD < 42 || (moisture > 0.6 && h < 10)) biome = 'L';
    else if (forestN > 0.64 && h > 5 && slope < 0.62) biome = 'F'; /* forest floor only under real upland forest, valley floor stays meadow */
    else if (dryN > 0.72 || hN > 19) biome = 'D'; /* valley floor is green meadow, dry grass is the exception */
    else biome = 'G';

    var place;
    var padBlock = false;
    var padsSorted = CFG.pads.slice().sort(function (a, b) {
      return b.blend - a.blend;
    });
    for (var p = 0; p < padsSorted.length; p++) {
      var pd = padsSorted[p];
      if (Math.hypot(x - pd.x, z - pd.z) < pd.r + 5) { padBlock = true; break; }
    }
    if (padBlock || cityD < 9 || road.d < 6.5 || trailD < 3 ||
        h < 0.55 || slope > 0.85 || rd < 10.5) place = 'X';
    else if (h < 2.4 && (rd < 16 || lakeD < 36)) place = 'W';
    else if (biome === 'F' || (h > 6 && h < 25 && forestN > 0.52 && slope < 0.6)) place = 'F';
    else if (slope > 0.48 || h > 20) place = 'R';
    else if ((biome === 'G' || biome === 'L' || biome === 'D') &&
        fbm(x * 0.017 + 63, z * 0.017 + 5) > 0.55) place = 'T';
    else if (biome === 'G' || biome === 'L') place = 'G';
    else place = '.';
    return { biome: biome, place: place };
  }

  /* ---------- grids: baked files first, generator fallback ---------- */
  var heights = new Float32Array(N * N);
  var biomeGrid = null, placeGrid = null, source = 'generated';

  function generateGrids() {
    var i, j, x, z;
    for (j = 0; j < N; j++) {
      z = -EXT + j * STEP;
      for (i = 0; i < N; i++) {
        x = -EXT + i * STEP;
        heights[j * N + i] = landHeightRaw(x, z);
      }
    }
    biomeGrid = []; placeGrid = [];
    for (j = 0; j < N; j++) {
      z = -EXT + j * STEP;
      var brow = '', prow = '';
      for (i = 0; i < N; i++) {
        x = -EXT + i * STEP;
        var h = heights[j * N + i];
        var hx = heights[j * N + Math.min(i + 1, N - 1)] -
          heights[j * N + Math.max(i - 1, 0)];
        var hz = heights[Math.min(j + 1, N - 1) * N + i] -
          heights[Math.max(j - 1, 0) * N + i];
        var slope = Math.sqrt(hx * hx + hz * hz) / (2 * STEP);
        var c = classify(x, z, h, slope);
        brow += c.biome; prow += c.place;
      }
      biomeGrid.push(brow); placeGrid.push(prow);
    }
    source = 'generated';
  }

  /* Compressed baked grids (Gangster-Vegas style): heights are
     delta-from-neighbour zigzag varints, biome/placement are
     run-length pairs — the 760 m core grids shrink ~45% and the
     2,560 m outer world needs no grid at all (seed formulas).
     Old uncompressed encodings still decode. */
  function b64bytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
    return out;
  }
  function decodeRows(grid) {
    if (grid.rows) return grid.rows;
    if (!grid.data) return null;
    var bytes = b64bytes(grid.data), rows = [], row = '';
    for (var i = 0; i + 1 < bytes.length; i += 2) {
      var ch = String.fromCharCode(bytes[i + 1]);
      for (var c = 0; c < bytes[i]; c++) {
        row += ch;
        if (row.length === N) { rows.push(row); row = ''; }
      }
    }
    return rows.length === N ? rows : null;
  }
  function decodeBaked() {
    var hm = maps.landHeightmap, bm = maps.landBiomes, pm = maps.landPlacement;
    if (!hm || !hm.data || hm.grid !== N || !bm || !pm) return false;
    try {
      var scale = hm.scale || 100;
      if (hm.encoding === 'delta-varint-b64') {
        var bytes = b64bytes(hm.data), pos = 0;
        var vals = new Int32Array(N * N);
        for (var j = 0; j < N; j++) {
          for (var i = 0; i < N; i++) {
            var zz = 0, shift = 0, byte;
            do {
              byte = bytes[pos++];
              zz |= (byte & 127) << shift; shift += 7;
            } while (byte & 128);
            var delta = (zz >> 1) ^ -(zz & 1);
            var pred = i > 0 ? vals[j * N + i - 1]
              : (j > 0 ? vals[(j - 1) * N + i] : 0);
            vals[j * N + i] = pred + delta;
          }
        }
        for (var k = 0; k < N * N; k++) heights[k] = vals[k] / scale;
      } else {
        var bin = atob(hm.data);
        var view = new DataView(new ArrayBuffer(bin.length));
        for (var k2 = 0; k2 < bin.length; k2++)
          view.setUint8(k2, bin.charCodeAt(k2));
        for (var i2 = 0; i2 < N * N; i2++)
          heights[i2] = view.getInt16(i2 * 2, true) / scale;
      }
      biomeGrid = decodeRows(bm); placeGrid = decodeRows(pm);
      if (!biomeGrid || !placeGrid) return false;
      source = 'baked';
      return true;
    } catch (e) { return false; }
  }

  /* Open the old valley rim: the baked core was ringed by
     impassable mountains at r~300. Lower that ring into foothills
     (keeping ridge character off-road) and cut clean passes where
     the spoke highways leave the valley, so the core flows into
     the big outer world. Deterministic, runs once at load; the
     centre (spawn/town/city/lake, r<240) is untouched. */
  var rimOpened = false;
  function openWorldRim() {
    if (rimOpened || !biomeGrid) return;
    rimOpened = true;
    /* coarse (every 2nd cell) outer-height / ridge-keep fields,
       bilinearly sampled per cell: same landform, ~4x faster load */
    var CN = (N + 1) >> 1;
    var outerC = new Float32Array(CN * CN);
    var keepC = new Float32Array(CN * CN);
    var i, j, x, z;
    for (j = 0; j < CN; j++) {
      z = -EXT + (j * 2) * STEP;
      for (i = 0; i < CN; i++) {
        x = -EXT + (i * 2) * STEP;
        if (Math.hypot(x, z) < 180) continue;
        outerC[j * CN + i] = outerHeight(x, z);
        var ridge = 1 - Math.abs(2 * fbm(x * 0.006 + 21, z * 0.006 + 13) - 1);
        keepC[j * CN + i] = ridge * 15;
      }
    }
    function sampleC(arr, ci, cj) {
      var gx = clamp(ci / 2, 0, CN - 1.001), gz = clamp(cj / 2, 0, CN - 1.001);
      var ii = Math.floor(gx), jj = Math.floor(gz);
      var fx = gx - ii, fz = gz - jj;
      return lerp(lerp(arr[jj * CN + ii], arr[jj * CN + ii + 1], fx),
        lerp(arr[(jj + 1) * CN + ii], arr[(jj + 1) * CN + ii + 1], fx), fz);
    }
    for (j = 0; j < N; j++) {
      z = -EXT + j * STEP;
      for (i = 0; i < N; i++) {
        x = -EXT + i * STEP;
        var r = Math.hypot(x, z);
        if (r < 195) continue;
        var roadD = roadDistOuter(x, z);
        var riverD = Math.abs(x - landRiverX(z));
        var isPass = roadD < 22 || riverD < 24;
        if (!isPass && r < 240) continue;
        var idx = j * N + i, h = heights[idx];
        var outer = sampleC(outerC, i, j);
        var target;
        if (isPass) target = outer; /* highway / river exit corridor */
        else {
          var keep = sampleC(keepC, i, j) * sstep(240, 330, r) *
            (1 - sstep(340, 380, r) * 0.55);
          target = Math.min(h, outer + keep + 6);
        }
        heights[idx] = lerp(h, target,
          isPass ? sstep(195, 345, r) : sstep(240, 345, r));
      }
    }
    /* reclassify the old snow/rock ring with outer biomes
       (2x2 blocks: splat blur hides the step, scatter stays safe) */
    var cp = CFG.cityPad;
    var browArr = biomeGrid.map(function (row) { return row.split(''); });
    var prowArr = placeGrid.map(function (row) { return row.split(''); });
    for (j = 0; j < N; j += 2) {
      z = -EXT + j * STEP;
      for (i = 0; i < N; i += 2) {
        x = -EXT + i * STEP;
        if (Math.hypot(x, z) < 248) continue;
        var cls = classifyOuter(x, z, heights[j * N + i]);
        for (var dj = 0; dj < 2 && j + dj < N; dj++) {
          for (var di = 0; di < 2 && i + di < N; di++) {
            var bx = x + di * STEP, bz = z + dj * STEP;
            if (rectDist(bx, bz, cp) < 3) {
              browArr[j + dj][i + di] = 'P';
              prowArr[j + dj][i + di] = 'X';
              continue;
            }
            browArr[j + dj][i + di] = cls.biome;
            var padBlock = false;
            for (var p = 0; p < CFG.pads.length; p++) {
              var pd = CFG.pads[p];
              if (Math.hypot(bx - pd.x, bz - pd.z) < pd.r + 5) {
                padBlock = true; break;
              }
            }
            prowArr[j + dj][i + di] = padBlock ? 'X' : cls.place;
          }
        }
      }
    }
    biomeGrid = browArr.map(function (row) { return row.join(''); });
    placeGrid = prowArr.map(function (row) { return row.join(''); });
  }

  if (typeof window !== 'undefined') {
    if (!decodeBaked()) generateGrids();
    openWorldRim();
  }

  /* ---------- runtime sampling (global, used by all modules) ---- */
  function gridCoord(v) { return clamp((v + EXT) / STEP, 0, N - 1.001); }
  function gridHeight(x, z) {
    var gx = gridCoord(x), gz = gridCoord(z);
    var i = Math.floor(gx), j = Math.floor(gz);
    var fx = gx - i, fz = gz - j;
    var a = heights[j * N + i], b = heights[j * N + i + 1];
    var c = heights[(j + 1) * N + i], d = heights[(j + 1) * N + i + 1];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
  }
  /* one height function for the whole 2,560 m world: baked core
     grid inside, seed-generated outer land beyond, blended across
     the old rim so there is no seam to fall through */
  function heightAt(x, z) {
    var dmax = Math.max(Math.abs(x), Math.abs(z));
    if (dmax <= 345) return gridHeight(x, z);
    if (dmax >= 470) return outerHeight(x, z);
    return lerp(gridHeight(x, z), outerHeight(x, z),
      sstep(345, 470, dmax));
  }
  function slopeAt(x, z) {
    var e = 2.2;
    var dx = heightAt(x + e, z) - heightAt(x - e, z);
    var dz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.sqrt(dx * dx + dz * dz) / (2 * e);
  }
  function cellAt(grid, x, z) {
    if (!grid) return '.';
    var i = clamp(Math.round((x + EXT) / STEP), 0, N - 1);
    var j = clamp(Math.round((z + EXT) / STEP), 0, N - 1);
    return grid[j].charAt(i);
  }
  function biomeAtH(x, z, h) {
    if (Math.max(Math.abs(x), Math.abs(z)) <= 345)
      return cellAt(biomeGrid, x, z);
    return biomeOuter(x, z, h);
  }
  function biomeAt(x, z) { return biomeAtH(x, z, heightAt(x, z)); }
  function placementAtH(x, z, h) {
    if (Math.max(Math.abs(x), Math.abs(z)) <= 345)
      return cellAt(placeGrid, x, z);
    return placementOuter(x, z, h);
  }
  function placementAt(x, z) { return placementAtH(x, z, heightAt(x, z)); }
  function trailDist(x, z) {
    var d = 1e9;
    for (var t = 0; t < CFG.trails.length; t++) {
      d = Math.min(d, nearestLine(x, z, CFG.trails[t].nodes).d);
    }
    return d;
  }

  /* splat weight textures from the biome grid: two RGBA maps,
     blurred so biome borders blend over a few metres.
     A: grass / dry / rock / dirt   B: lush / sand / snow / forest */
  var SPLAT_A = { G: [255, 0, 0, 0], D: [0, 255, 0, 0], R: [0, 0, 255, 0],
    M: [0, 0, 0, 255], C: [0, 0, 110, 145], P: [0, 0, 150, 105],
    W: [0, 0, 0, 255] };
  var SPLAT_B = { L: [255, 0, 0, 0], B: [0, 255, 0, 0], S: [0, 0, 255, 0],
    F: [0, 0, 0, 255], W: [0, 120, 0, 0] };
  function splatTexture(table) {
    /* Raw DataTexture, not canvas: canvas premultiplies alpha, so
       weights stored in RGB with A=0 would be destroyed. Weights
       are box-blurred in JS so biome borders blend over ~5 m. */
    var data=new Float32Array(N*N*4);
    for (var j=0;j<N;j++) {
      for (var i=0;i<N;i++) {
        var w=table[biomeGrid[j].charAt(i)]||[0,0,0,0];
        var o=(j*N+i)*4;
        data[o]=w[0];data[o+1]=w[1];data[o+2]=w[2];data[o+3]=w[3];
      }
    }
    for (var pass=0;pass<2;pass++) {
      var src=data.slice();
      for (var y=0;y<N;y++) {
        for (var x=0;x<N;x++) {
          var oo=(y*N+x)*4;
          for (var c=0;c<4;c++) {
            var sum=0,cnt=0;
            for (var dy=-1;dy<=1;dy++) {
              var yy=y+dy; if (yy<0||yy>=N) continue;
              for (var dx=-1;dx<=1;dx++) {
                var xx=x+dx; if (xx<0||xx>=N) continue;
                sum+=src[(yy*N+xx)*4+c];cnt++;
              }
            }
            data[oo+c]=sum/cnt;
          }
        }
      }
    }
    var bytes=new Uint8Array(N*N*4);
    for (var k=0;k<data.length;k++) bytes[k]=Math.round(data[k]);
    var tex=new THREE.DataTexture(bytes,N,N,THREE.RGBAFormat);
    tex.flipY=false;
    tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
    tex.magFilter=THREE.LinearFilter;
    tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;
    tex.anisotropy=4;
    tex.needsUpdate=true;
    return tex;
  }
  /* outer splat: 256px over the full 2,560 m world, sampled from
     the seed biome field (no stored grid). The terrain shader
     blends core splat -> outer splat across the old rim. */
  function outerSplatPair() {
    var S = 256;
    var chars = new Array(S * S);
    for (var j = 0; j < S; j++) {
      var z = -WORLD_EXT + j / (S - 1) * WORLD_EXT * 2;
      for (var i = 0; i < S; i++) {
        var x = -WORLD_EXT + i / (S - 1) * WORLD_EXT * 2;
        chars[j * S + i] = biomeOuter(x, z, outerHeight(x, z));
      }
    }
    function make(table) {
      var data = new Float32Array(S * S * 4);
      for (var k = 0; k < S * S; k++) {
        var w = table[chars[k]] || [0, 0, 0, 0];
        data[k * 4] = w[0]; data[k * 4 + 1] = w[1];
        data[k * 4 + 2] = w[2]; data[k * 4 + 3] = w[3];
      }
      var src = data.slice();
      for (var y = 0; y < S; y++) for (var x2 = 0; x2 < S; x2++) {
        var oo = (y * S + x2) * 4;
        for (var c = 0; c < 4; c++) {
          var sum = 0, cnt = 0;
          for (var dy = -1; dy <= 1; dy++) {
            var yy = y + dy; if (yy < 0 || yy >= S) continue;
            for (var dx = -1; dx <= 1; dx++) {
              var xx = x2 + dx; if (xx < 0 || xx >= S) continue;
              sum += src[(yy * S + xx) * 4 + c]; cnt++;
            }
          }
          data[oo + c] = sum / cnt;
        }
      }
      var bytes = new Uint8Array(S * S * 4);
      for (var k2 = 0; k2 < data.length; k2++)
        bytes[k2] = Math.round(data[k2]);
      var tex = new THREE.DataTexture(bytes, S, S, THREE.RGBAFormat);
      tex.flipY = false;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }
    return { a: make(SPLAT_A), b: make(SPLAT_B) };
  }
  function buildSplatTextures() {
    var outer = outerSplatPair();
    return { a: splatTexture(SPLAT_A), b: splatTexture(SPLAT_B),
      outerA: outer.a, outerB: outer.b };
  }

  /* ---------- map validation (the glitch audit) ----------
     Checks the authored features actually carved the land the way
     the 3D world expects: river bed below water with banks above,
     lake bed below water, road on its elevation profile, no dry
     land below water outside river/lake/pool, scatter cells never
     underwater. Report: window.__mapReport. */
  function validateMap() {
    var checks = [];
    function check(name, fail, total, detail) {
      checks.push({ name: name, fail: fail, total: total, detail: detail || '' });
    }
    var wl = CFG.waterLevel != null ? CFG.waterLevel : -0.22;
    var riverBad = 0, riverN = 0, bankBad = 0;
    for (var z = -300; z <= 300; z += 3) {
      var rx = landRiverX(z); riverN++;
      if (heightAt(rx, z) > wl) riverBad++;
      if (Math.min(heightAt(rx - 13, z), heightAt(rx + 13, z)) < wl + 0.15) bankBad++;
    }
    check('river bed below water, banks above', riverBad + bankBad, riverN * 2);
    check('lake bed below water',
      heightAt(CFG.lake.x, CFG.lake.z) < wl - 0.8 ? 0 : 1, 1,
      'centre ' + heightAt(CFG.lake.x, CFG.lake.z).toFixed(2) + 'm');
    var roadBad = 0, roadN = 0, bcx = landRiverX(0);
    var nodes = CFG.road.nodes;
    for (var i = 0; i < nodes.length - 1; i++) {
      for (var t = 0; t <= 1; t += 0.05) {
        var x = lerp(nodes[i][0], nodes[i + 1][0], t);
        var zz = lerp(nodes[i][1], nodes[i + 1][1], t);
        var e = lerp(nodes[i][2], nodes[i + 1][2], t);
        if (Math.abs(x - bcx) < 17 && Math.abs(zz) < 8) continue; /* bridge */
        roadN++;
        if (Math.abs(heightAt(x, zz) - e) > 0.45) roadBad++;
      }
    }
    check('road follows authored elevation profile', roadBad, roadN);
    var dryBelow = 0, dryN = 0, scatterWet = 0, scatterN = 0;
    for (var j = 0; j < N; j += 2) {
      for (var ii = 0; ii < N; ii += 2) {
        var gx = -EXT + ii * STEP, gz = -EXT + j * STEP;
        var h = heights[j * N + ii];
        dryN++;
        if (h < wl + 0.04 && Math.abs(gx - landRiverX(gz)) > 14 &&
            lakeDist(gx, gz) > 34 &&
            Math.hypot(gx - CFG.pool.x, gz - CFG.pool.z) > 12) dryBelow++;
        var pc = placeGrid[j].charAt(ii);
        if ('TFWG'.indexOf(pc) >= 0) { scatterN++; if (h < 0.55) scatterWet++; }
      }
    }
    check('no dry land below water outside river/lake/pool', dryBelow, dryN);
    check('scatter placement never underwater', scatterWet, scatterN);
    /* ---- big-world checks: outer river, lake, highways, pads ---- */
    var oRiverBad = 0, oRiverN = 0;
    for (var oz = -1080; oz <= 1080; oz += 40) {
      if (Math.abs(oz) < 400) continue;
      var orx = landRiverX(oz);
      if (roadDistOuter(orx, oz) < 10) continue; /* causeway crossing */
      oRiverN++;
      if (heightAt(orx, oz) > wl) oRiverBad++;
      if (Math.min(heightAt(orx - 15, oz), heightAt(orx + 15, oz)) < wl + 0.1)
        oRiverBad++;
    }
    check('outer river bed below water, banks above', oRiverBad, oRiverN * 2);
    check('Serenity Lake bed below water',
      heightAt(LAKE2.x, LAKE2.z) < wl - 0.8 ? 0 : 1, 1,
      'centre ' + heightAt(LAKE2.x, LAKE2.z).toFixed(2) + 'm');
    var spokeBad = 0, spokeN = 0, maxStep = 0;
    DISTRICTS.forEach(function (d) {
      var prev = null;
      for (var rr2 = 250; rr2 <= d.dist0; rr2 += 15) {
        var sx = d.ux * rr2, sz = d.uz * rr2;
        var sh = heightAt(sx, sz);
        if (prev !== null) {
          spokeN++;
          var step = Math.abs(sh - prev);
          if (step > maxStep) maxStep = step;
          if (step > 7.5) spokeBad++;
        }
        prev = sh;
      }
    });
    check('spoke highways drivable (no cliff steps)', spokeBad, spokeN,
      'max step ' + maxStep.toFixed(2) + 'm / 15m');
    var padBad = 0;
    DISTRICTS.forEach(function (d) {
      if (Math.abs(heightAt(d.x, d.z) - d.padY) > 0.85) padBad++;
    });
    check('district pads flat at authored height', padBad, DISTRICTS.length);
    var oDry = 0, oDryN = 0;
    for (var gy = -WORLD_EXT; gy <= WORLD_EXT; gy += 53) {
      for (var gx = -WORLD_EXT; gx <= WORLD_EXT; gx += 53) {
        if (Math.hypot(gx, gy) > PLAY_R) continue;
        if (Math.max(Math.abs(gx), Math.abs(gy)) <= 400) continue;
        oDryN++;
        if (heightAt(gx, gy) < wl + 0.04 &&
            Math.abs(gx - landRiverX(gy)) > 16 &&
            lake2Dist(gx, gy) > LAKE2.shoreRadius + 12) oDry++;
      }
    }
    check('no dry outer land below water', oDry, oDryN);
    var fails = checks.reduce(function (a, c) { return a + c.fail; }, 0);
    var report = { checks: checks, totalFails: fails, source: source,
      grid: N, extent: EXT, worldExtent: WORLD_EXT, playRadius: PLAY_R,
      districts: DISTRICTS.length, waterLevel: wl };
    if (typeof window !== 'undefined') {
      window.__mapReport = report;
      if (window.console) {
        console.info('Aetheria map validation: ' + fails + ' failures (' +
          source + ' grids)');
        checks.forEach(function (c) {
          console.info('  ' + (c.fail ? 'FAIL' : 'ok  ') + ' ' + c.name +
            ': ' + c.fail + '/' + c.total + (c.detail ? ' (' + c.detail + ')' : ''));
        });
      }
    }
    return report;
  }

  if (typeof window !== 'undefined') {
    window.heightAt = heightAt;
    window.slopeAt = slopeAt;
    window.biomeAt = biomeAt;
    window.placementAt = placementAt;
    window.trailDist = trailDist;
    window.lakeDist = lakeDist;
    window.LAKE = CFG.lake;
    window.buildSplatTextures = buildSplatTextures;
    window.LAND_EXTENT = EXT;
    window.WORLD_EXTENT = WORLD_EXT;
    window.PLAY_RADIUS = PLAY_R;
    window.DISTRICTS = DISTRICTS;
    window.LAKE2 = LAKE2;
    window.outerHeight = outerHeight;
    window.roadDistOuter = roadDistOuter;
    window.ringRadius = ringRadius;
    window.districtAt = districtAt;
    window.biomeAtH = biomeAtH;
    window.classifyOuterH = classifyOuter; /* one pass: biome+place+district */
    window.placementAtH = placementAtH;
    window.LAND_CFG = CFG;
    window.WATER_LEVEL = CFG.waterLevel != null ? CFG.waterLevel : -0.22;
    /* one river definition for the whole game: land.json wins over
       the frontier.json copy core.js started with */
    window.riverX = landRiverX;
    /* raw grids for the minimap (minimap.js draws the map from the
       exact same data the 3D world is built from) */
    window.LAND_GRID = {
      n: N, extent: EXT, step: STEP, heights: heights,
      biomeRows: biomeGrid, placeRows: placeGrid, source: source
    };
    window.validateMap = validateMap;
    validateMap();
    window.__landInfo = { source: source, grid: N, extent: EXT,
      worldExtent: WORLD_EXT, playRadius: PLAY_R,
      worldSizeM: WORLD_EXT * 2, districts: DISTRICTS.length };
    if (window.console) {
      console.info('Aetheria land: ' + source + ' core grids ' + N + 'x' + N +
        ' over ' + (EXT * 2) + 'm + seed-generated outer world to ' +
        (WORLD_EXT * 2) + 'm, playable radius ' + PLAY_R + 'm');
    }
  }

  /* node export for the bake step (not used in the browser) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CFG: CFG, DEFAULTS: DEFAULTS, N: N, EXT: EXT, STEP: STEP,
      WORLD_EXT: WORLD_EXT, PLAY_R: PLAY_R, DISTRICTS: DISTRICTS,
      LAKE2: LAKE2, outerHeight: outerHeight, heightAt: heightAt,
      biomeOuter: biomeOuter, placementOuter: placementOuter,
      classifyOuter: classifyOuter,
      roadDistOuter: roadDistOuter, ringRadius: ringRadius,
      openWorldRim: openWorldRim,
      landHeightRaw: landHeightRaw, classify: classify,
      landRiverX: landRiverX, nearestLine: nearestLine,
      generateGrids: generateGrids, validateMap: validateMap,
      grids: function () {
        return { heights: heights, biomeGrid: biomeGrid, placeGrid: placeGrid };
      }
    };
  }
})();
