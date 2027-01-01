/* AETHERIA — Twin Worlds · assets/js/scanned.js
   Megascans-style scanned-surface equivalents, generated locally.

   IMPORTANT / HONEST LABELLING: this build contains NO Quixel
   Megascans files. Fab downloads need an Epic account claim, so the
   builder could not legally fetch raw Megascans without the user's
   account. Instead this module creates original procedural PBR
   equivalents in the same slots a Megascans swap would use:
   correlated albedo + tangent-space normal + packed AO/roughness,
   plus displaced low-poly rock geometry with LOD tiers.
   assets/MEGASCANS.md lists the exact Fab assets to claim later and
   the optimisation / licence rules for swapping them in.

   Classic script, loaded by loader.js after textures.js (MAT and the
   fallback canvas textures exist) and before world.js /
   vegetation.js, which consume SCAN_PBR + the rock geometries. */
(function () {
  'use strict';

  var SIZE = SOFTWARE_GL ? 96 : 256;
  var DETAIL_SIZE = SOFTWARE_GL ? 96 : 256;

  /* ---------- tileable value noise / fbm / cellular ---------- */
  function hashI(ix, iy, seed) {
    var n = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^
      Math.imul(seed | 0, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function wrapI(i, period) { return ((i % period) + period) % period; }
  /* periodic value noise: u,v in [0,1), period = lattice cells/tile */
  function pnoise(u, v, period, seed) {
    var x = u * period, y = v * period;
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var su = xf * xf * (3 - 2 * xf), sv = yf * yf * (3 - 2 * yf);
    var x0 = wrapI(xi, period), x1 = wrapI(xi + 1, period);
    var y0 = wrapI(yi, period), y1 = wrapI(yi + 1, period);
    var a = hashI(x0, y0, seed), b = hashI(x1, y0, seed);
    var c = hashI(x0, y1, seed), d = hashI(x1, y1, seed);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  }
  function pfbm(u, v, base, octaves, seed) {
    var sum = 0, amp = 0.55, norm = 0, freq = base;
    for (var i = 0; i < octaves; i++) {
      sum += pnoise(u, v, freq, seed + i * 101) * amp;
      norm += amp; amp *= 0.52; freq *= 2;
    }
    return sum / norm;
  }
  function ridged(u, v, base, octaves, seed) {
    var n = pfbm(u, v, base, octaves, seed);
    return 1 - Math.abs(2 * n - 1);
  }
  /* periodic Voronoi: returns [F1, F2, cellId] in cell units */
  var cellId = 0;
  function pcell(u, v, cells, seed) {
    var x = u * cells, y = v * cells;
    var xi = Math.floor(x), yi = Math.floor(y);
    var f1 = 1e9, f2 = 1e9, id = 0;
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
      var cx = xi + ox, cy = yi + oy;
      var wx = wrapI(cx, cells), wy = wrapI(cy, cells);
      var px = cx + 0.15 + hashI(wx, wy, seed) * 0.7;
      var py = cy + 0.15 + hashI(wx, wy, seed + 77) * 0.7;
      var dx = px - x, dy = py - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; id = hashI(wx, wy, seed + 131); }
      else if (d < f2) f2 = d;
    }
    cellId = id;
    return [f1, f2, id];
  }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function mixc(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t];
  }
  function ramp(stops, t) {
    t = clamp01(t);
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i];
        return mixc(a[1], b[1], (t - a[0]) / Math.max(b[0] - a[0], 1e-5));
      }
    }
    return stops[stops.length - 1][1];
  }

  /* ---------- PBR surface builder ----------
     One height field drives every map, like a scan: albedo darkens
     in cavities, the normal comes from the height gradient, AO from
     cavity depth, roughness from height + surface type. Outputs:
       map       sRGB albedo
       normalMap tangent-space normal (OpenGL green-up)
       ormMap    R = AO, G = roughness, B = height
       detailMap packed for the terrain splat shader:
                 R/G = normal XY, B = AO, A = roughness          */
  function makeSurface(opts) {
    var S = opts.size || SIZE;
    var height = new Float32Array(S * S);
    var ids = new Float32Array(S * S);
    var x, y, i;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      i = y * S + x;
      height[i] = clamp01(opts.height(x / S, y / S));
      ids[i] = cellId;
    }
    function hAt(xx, yy) {
      return height[wrapI(yy, S) * S + wrapI(xx, S)];
    }
    var alb = document.createElement('canvas'); alb.width = alb.height = S;
    var nor = document.createElement('canvas'); nor.width = nor.height = S;
    var orm = document.createElement('canvas'); orm.width = orm.height = S;
    var det = document.createElement('canvas'); det.width = det.height = S;
    var ag = alb.getContext('2d'), ng = nor.getContext('2d');
    var og = orm.getContext('2d'), dg = det.getContext('2d');
    var aImg = ag.createImageData(S, S), nImg = ng.createImageData(S, S);
    var oImg = og.createImageData(S, S), dImg = dg.createImageData(S, S);
    var strength = opts.normalStrength == null ? 2.4 : opts.normalStrength;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      i = y * S + x;
      var u = x / S, v = y / S, h = height[i];
      var dx = (hAt(x + 1, y) - hAt(x - 1, y)) * strength;
      var dy = (hAt(x, y + 1) - hAt(x, y - 1)) * strength;
      var slope = Math.min(Math.sqrt(dx * dx + dy * dy), 1.6);
      var cavity = clamp01(((hAt(x - 2, y) + hAt(x + 2, y) +
        hAt(x, y - 2) + hAt(x, y + 2)) * 0.25 - h) * 3.2);
      var ao = clamp01(1 - cavity * (opts.ao == null ? 0.55 : opts.ao));
      var rough = clamp01(opts.roughness(u, v, h, cavity, ids[i]));
      var col = opts.albedo(u, v, h, cavity, slope, ids[i]);
      var o = i * 4;
      aImg.data[o] = col[0]; aImg.data[o + 1] = col[1];
      aImg.data[o + 2] = col[2]; aImg.data[o + 3] = 255;
      var inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      var nx = -dx * inv, ny = dy * inv, nz = inv;
      nImg.data[o] = (nx * 0.5 + 0.5) * 255;
      nImg.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      nImg.data[o + 2] = (nz * 0.5 + 0.5) * 255;
      nImg.data[o + 3] = 255;
      oImg.data[o] = ao * 255;
      oImg.data[o + 1] = rough * 255;
      oImg.data[o + 2] = h * 255;
      oImg.data[o + 3] = 255;
      dImg.data[o] = (nx * 0.5 + 0.5) * 255;
      dImg.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      dImg.data[o + 2] = ao * 255;
      dImg.data[o + 3] = rough * 255;
    }
    ag.putImageData(aImg, 0, 0); ng.putImageData(nImg, 0, 0);
    og.putImageData(oImg, 0, 0); dg.putImageData(dImg, 0, 0);
    function tex(canvas, srgb) {
      var t = new THREE.CanvasTexture(canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = MAX_ANISO;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
      return t;
    }
    return {
      map: tex(alb, true), normalMap: tex(nor, false),
      ormMap: tex(orm, false), detailMap: tex(det, false),
      detailCanvas: det, size: S
    };
  }
  /* detail-only set (normal + ORM + packed) for surfaces whose
     albedo already exists (wood planks, roof shingles, masonry) */
  function makeDetail(heightFn, roughBase, seed) {
    var set = makeSurface({
      size: DETAIL_SIZE, height: heightFn,
      albedo: function () { return [128, 128, 128]; },
      roughness: function (u, v, h, cavity) {
        return roughBase + cavity * 0.08 +
          (pfbm(u, v, 12, 3, seed) - 0.5) * 0.1;
      },
      normalStrength: 1.9, ao: 0.45
    });
    set.map = null; /* keep the caller's existing albedo */
    return set;
  }

  /* ---------- height fields (the "scan" shapes) ---------- */
  function rockHeight(u, v) {
    var r = ridged(u, v, 5, 4, 11);
    var cell = pcell(u, v, 7, 23);
    var crack = clamp01((cell[1] - cell[0]) * 2.6);
    return 0.16 + Math.pow(r, 1.7) * 0.58 +
      pfbm(u, v, 24, 3, 31) * 0.2 - (1 - crack) * 0.16;
  }
  function cliffHeight(u, v) {
    var warp = pfbm(u, v, 4, 3, 41);
    var strata = 0.5 + 0.5 * Math.sin((v * 7 + warp * 1.6) * Math.PI * 2);
    strata = Math.pow(strata, 1.6);
    var r = ridged(u, v, 6, 4, 43);
    var cell = pcell(u, v, 6, 47);
    var crack = clamp01((cell[1] - cell[0]) * 2.2);
    return 0.14 + strata * 0.3 + Math.pow(r, 1.8) * 0.46 +
      pfbm(u, v, 28, 3, 53) * 0.16 - (1 - crack) * 0.14;
  }
  function gravelHeight(u, v) {
    var cell = pcell(u, v, 13, 61);
    var dome = clamp01(1 - cell[0] * 1.55);
    return 0.2 + Math.pow(dome, 1.5) * 0.52 +
      pfbm(u, v, 18, 3, 67) * 0.22;
  }
  function forestHeight(u, v) {
    var leaf = pnoise(u, v, 26, 71) * 0.6 +
      pnoise((u + v * 0.35) % 1, v, 9, 73) * 0.4;
    var twig = ridged(u, v, 11, 3, 79);
    var cell = pcell(u, v, 10, 83);
    return 0.22 + pfbm(u, v, 7, 4, 89) * 0.34 + leaf * 0.2 +
      Math.pow(twig, 3) * 0.16 + clamp01(1 - cell[0] * 1.8) * 0.12;
  }
  function sandHeight(u, v) {
    var warp = pfbm(u, v, 5, 3, 97);
    var ripple = 0.5 + 0.5 * Math.sin((v * 11 + warp * 2.4 +
      Math.sin(u * Math.PI * 2) * 0.22) * Math.PI * 2);
    var cell = pcell(u, v, 16, 101);
    return 0.3 + Math.pow(ripple, 1.7) * 0.34 +
      pfbm(u, v, 30, 3, 103) * 0.18 +
      clamp01(1 - cell[0] * 2) * 0.14;
  }
  function dryHeight(u, v) {
    var blades = pnoise(u, v, 34, 107) * 0.55 +
      pnoise(u, (v * 0.24) % 1, 12, 109) * 0.45;
    return 0.24 + pfbm(u, v, 8, 4, 113) * 0.3 +
      Math.pow(blades, 1.8) * 0.42;
  }
  function barkHeight(u, v) {
    /* vertical ridges: fast across u, slow along v */
    var ridgeN = pnoise(u, v * 0.16, 13, 127) * 0.62 +
      pnoise(u, v * 0.5, 26, 131) * 0.38;
    var ridge = 1 - Math.abs(2 * ridgeN - 1);
    var fissure = clamp01((0.34 - ridgeN) * 3.4);
    var cross = pnoise(u, v, 20, 137);
    return 0.18 + Math.pow(ridge, 1.5) * 0.62 -
      fissure * 0.3 + cross * 0.12;
  }
  function grassHeight(u, v) {
    return 0.3 + pfbm(u, v, 10, 4, 139) * 0.34 +
      Math.pow(pnoise(u, v, 36, 149), 1.7) * 0.3;
  }
  function snowHeight(u, v) {
    return 0.42 + pfbm(u, v, 6, 4, 151) * 0.3 +
      pnoise(u, v, 42, 157) * 0.1;
  }

  /* ---------- surfaces ---------- */
  var rock = makeSurface({
    height: rockHeight, normalStrength: 2.9, ao: 0.62,
    repeat: [2, 1.5],
    albedo: function (u, v, h, cavity, slope, id) {
      var col = ramp([[0, [62, 56, 48]], [0.42, [104, 95, 82]],
        [0.72, [138, 127, 109]], [1, [172, 160, 140]]], h);
      var patch = pfbm(u, v, 6, 3, 163);
      if (patch > 0.62) /* pale lichen */
        col = mixc(col, [148, 156, 128], clamp01((patch - 0.62) * 2.4) * 0.55);
      var moss = clamp01(cavity * 1.5 + (patch - 0.45)) *
        clamp01(1.2 - slope);
      col = mixc(col, [74, 96, 52], moss * 0.5);
      var stain = pfbm(u, v, 4, 3, 167);
      if (stain > 0.66) col = mixc(col, [122, 88, 60],
        clamp01((stain - 0.66) * 2.2) * 0.4);
      var shade = 1 - cavity * 0.42;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h, cavity) {
      return 0.86 + cavity * 0.12 - Math.max(h - 0.72, 0) * 0.35;
    }
  });
  var cliff = makeSurface({
    height: cliffHeight, normalStrength: 3.1, ao: 0.66,
    albedo: function (u, v, h, cavity, slope) {
      var col = ramp([[0, [70, 60, 50]], [0.4, [112, 98, 82]],
        [0.75, [146, 130, 108]], [1, [178, 164, 140]]], h);
      var band = 0.5 + 0.5 * Math.sin((v * 7 +
        pfbm(u, v, 4, 3, 41) * 1.6) * Math.PI * 2);
      col = mixc(col, [128, 96, 70], band * 0.22);
      var patch = pfbm(u, v, 5, 3, 173);
      var moss = clamp01(cavity * 1.6 + patch - 0.55) *
        clamp01(1.15 - slope);
      col = mixc(col, [70, 94, 50], moss * 0.48);
      var shade = 1 - cavity * 0.45;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h, cavity) {
      return 0.88 + cavity * 0.11 - Math.max(h - 0.75, 0) * 0.3;
    }
  });
  var gravel = makeSurface({
    height: gravelHeight, normalStrength: 2.5, ao: 0.6,
    albedo: function (u, v, h, cavity, slope, id) {
      var soil = ramp([[0, [66, 50, 36]], [0.5, [104, 82, 58]],
        [1, [140, 114, 84]]], h);
      var pebble = ramp([[0, [96, 90, 82]], [0.5, [132, 124, 112]],
        [1, [168, 158, 142]]], id);
      var onPebble = clamp01((h - 0.48) * 3.2);
      var col = mixc(soil, pebble, onPebble * 0.85);
      var patch = pfbm(u, v, 7, 3, 179);
      if (patch > 0.68) col = mixc(col, [86, 104, 56],
        clamp01((patch - 0.68) * 2.6) * 0.4);
      var shade = 1 - cavity * 0.4;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h, cavity) {
      return 0.9 + cavity * 0.09 - Math.max(h - 0.7, 0) * 0.22;
    }
  });
  var forest = makeSurface({
    height: forestHeight, normalStrength: 2.3, ao: 0.64,
    albedo: function (u, v, h, cavity, slope, id) {
      var col = ramp([[0, [44, 36, 26]], [0.45, [76, 62, 40]],
        [0.8, [110, 88, 54]], [1, [138, 112, 70]]], h);
      var litter = pfbm(u, v, 9, 3, 181);
      if (litter > 0.55) col = mixc(col, [126, 88, 46],
        clamp01((litter - 0.55) * 2.2) * 0.55);
      var moss = pfbm(u, v, 6, 3, 191);
      if (moss > 0.58) col = mixc(col, [66, 92, 46],
        clamp01((moss - 0.58) * 2.4) * 0.55);
      var shade = 1 - cavity * 0.44;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h, cavity) {
      return 0.93 + cavity * 0.06;
    }
  });
  var sand = makeSurface({
    height: sandHeight, normalStrength: 1.9, ao: 0.42,
    albedo: function (u, v, h, cavity, slope, id) {
      var col = ramp([[0, [142, 120, 92]], [0.5, [180, 156, 118]],
        [1, [214, 192, 152]]], h);
      if (id > 0.82) col = mixc(col, [110, 102, 92], 0.5);
      var shade = 1 - cavity * 0.3;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h, cavity) {
      return 0.9 + cavity * 0.08 - Math.max(h - 0.72, 0) * 0.18;
    }
  });
  var dry = makeSurface({
    height: dryHeight, normalStrength: 2.1, ao: 0.5,
    albedo: function (u, v, h, cavity) {
      var col = ramp([[0, [82, 78, 44]], [0.45, [122, 116, 62]],
        [0.8, [164, 150, 88]], [1, [196, 178, 116]]], h);
      var patch = pfbm(u, v, 6, 3, 193);
      if (patch > 0.62) col = mixc(col, [104, 92, 54],
        clamp01((patch - 0.62) * 2.4) * 0.45);
      var shade = 1 - cavity * 0.36;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function () { return 0.96; }
  });
  var bark = makeSurface({
    height: barkHeight, normalStrength: 3.2, ao: 0.68,
    repeat: [2, 2],
    albedo: function (u, v, h, cavity, slope) {
      var col = ramp([[0, [38, 26, 17]], [0.38, [78, 56, 38]],
        [0.72, [118, 90, 62]], [1, [156, 124, 88]]], h);
      var patch = pfbm(u, v, 6, 3, 197);
      var moss = clamp01(cavity * 1.4 + patch - 0.6);
      col = mixc(col, [72, 98, 52], moss * 0.42);
      var shade = 1 - cavity * 0.46;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h, cavity) {
      return 0.92 + cavity * 0.07;
    }
  });
  var grassDetail = makeSurface({
    size: DETAIL_SIZE, height: grassHeight, normalStrength: 1.7, ao: 0.4,
    albedo: function (u, v, h, cavity) {
      var col = ramp([[0, [58, 82, 40]], [0.55, [92, 122, 58]],
        [1, [132, 158, 84]]], h);
      var shade = 1 - cavity * 0.32;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function () { return 0.97; }
  });
  var snowDetail = makeSurface({
    size: DETAIL_SIZE, height: snowHeight, normalStrength: 1.2, ao: 0.3,
    albedo: function (u, v, h, cavity) {
      var col = ramp([[0, [206, 210, 208]], [0.6, [232, 234, 230]],
        [1, [248, 248, 244]]], h);
      var shade = 1 - cavity * 0.2;
      return [col[0] * shade, col[1] * shade, col[2] * shade];
    },
    roughness: function (u, v, h) {
      /* sparkle patches: lower roughness on wind-polished crests */
      return 0.82 - Math.max(h - 0.68, 0) * 0.9 +
        (pfbm(u, v, 18, 2, 199) - 0.5) * 0.12;
    }
  });
  /* detail for existing albedo surfaces */
  var woodDetail = makeDetail(function (u, v) {
    var plank = Math.abs(((v * 6) % 1) - 0.5) * 2;
    var grain = pnoise(u, v, 30, 211) * 0.5 +
      pnoise((u * 0.2) % 1, v, 14, 223) * 0.5;
    return 0.34 + plank * 0.3 + grain * 0.3;
  }, 0.88, 227);
  var roofDetail = makeDetail(function (u, v) {
    var row = (v * 9) % 1;
    var colOff = (Math.floor(v * 9) % 2) * 0.5;
    var col = Math.abs((((u * 7 + colOff) % 1) + 1) % 1 - 0.5) * 2;
    return 0.26 + row * 0.42 + col * 0.14 +
      pnoise(u, v, 26, 229) * 0.16;
  }, 0.92, 233);

  /* ---------- apply to shared materials ---------- */
  function applyPBR(mat, set, normalScale, aoIntensity) {
    if (!mat || !set) return mat;
    if (set.map) mat.map = set.map;
    mat.normalMap = set.normalMap;
    mat.roughnessMap = set.ormMap;
    mat.aoMap = set.ormMap;
    mat.aoMapIntensity = aoIntensity == null ? 0.85 : aoIntensity;
    mat.normalScale = new THREE.Vector2(normalScale, normalScale);
    mat.roughness = 1; /* roughnessMap carries the authored value */
    mat.userData.scanPBR = true;
    mat.needsUpdate = true;
    return mat;
  }
  function cloneTex(t, rx, ry) {
    var c = t.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  }

  /* terrain splat slots (world.js reads these globals) */
  texCliff = cliff.map;
  texDirt = gravel.map;
  texForestFloor = forest.map;
  texSand = sand.map;
  texDryGrass = dry.map;
  texSnow = snowDetail.map;
  texBark = bark.map;

  /* rock: scanned albedo/normal/ORM, near-white tint so the albedo
     is not double-darkened by the old material colour */
  MAT.rock.color.set(0xf2ece2);
  applyPBR(MAT.rock, rock, 1.05, 0.9);
  MAT.rock.flatShading = false;
  /* vertex-coloured twin for displaced rock geometry (moss/AO baked
     into vertex colours); shared MAT.rock stays safe for plain
     cylinders/boxes that have no colour attribute */
  MAT.scanRock = MAT.rock.clone();
  MAT.scanRock.flatShading = false;
  MAT.scanRock.vertexColors = true;
  MAT.scanRock.userData.scanPBR = true;

  MAT.trunk.color.set(0xe9ddcb);
  applyPBR(MAT.trunk, bark, 1.1, 0.9);

  /* masonry: keep the block albedo, add rock micro-detail at the
     same repeat so walls read as rough stone, not flat print */
  var stoneSet = {
    normalMap: cloneTex(rock.normalMap, 1.6, 1.6),
    ormMap: cloneTex(rock.ormMap, 1.6, 1.6)
  };
  MAT.stone.color.set(0xd8d2c6);
  applyPBR(MAT.stone, stoneSet, 0.7, 0.7);

  applyPBR(MAT.wood, woodDetail, 0.65, 0.6);
  applyPBR(MAT.woodDark, woodDetail, 0.65, 0.6);
  applyPBR(MAT.roof, roofDetail, 0.8, 0.65);

  /* gravel decal material (grounding discs under hero boulders) */
  var gravelMat = std({
    map: gravel.map, roughness: 1, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  gravelMat.envMapIntensity = 0.04;
  applyPBR(gravelMat, {
    map: cloneTex(gravel.map, 2, 2),
    normalMap: cloneTex(gravel.normalMap, 2, 2),
    ormMap: cloneTex(gravel.ormMap, 2, 2)
  }, 0.9, 0.85);

  /* ---------- displaced scanned-rock geometry, 3 LOD tiers ------
     Icosahedron detail 2/1/0 = 320/80/20 triangles. Multi-octave
     radial displacement + flattened base + baked moss/cavity vertex
     colours. Instanced everywhere; chunk culling + maxDist in
     vegetation.js / outer.js decide which tier is on screen. */
  function scanRockGeo(detail, seed) {
    var geo = new THREE.IcosahedronGeometry(1, detail);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var v = new THREE.Vector3();
    for (var i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      var n1 = fbm(v.x * 1.9 + seed, v.y * 1.6 + v.z * 1.4 + seed * 0.7);
      var n2 = fbm(v.z * 3.4 + seed * 1.3, v.x * 2.8 - v.y * 2.2);
      var ridge = 1 - Math.abs(2 * n1 - 1);
      var d = 0.72 + Math.pow(ridge, 1.6) * 0.42 + (n2 - 0.5) * 0.34;
      var px = v.x * d, py = v.y * d * 0.8, pz = v.z * d;
      if (py < -0.42) py = -0.42 + (py + 0.42) * 0.32; /* seated base */
      pos.setXYZ(i, px, py, pz);
      var mossPatch = fbm(v.x * 2.6 + seed * 2.1, v.z * 2.6 - seed);
      var moss = clamp01((mossPatch - 0.52) * 2.6) *
        clamp01(v.y * 1.6 + 0.55) * clamp01(1.25 - Math.abs(v.y));
      var cavity = clamp01((0.86 - d) * 2.2);
      var base = 0.82 + n2 * 0.3 - cavity * 0.34;
      colors[i * 3] = base * (1 - moss * 0.42);
      colors[i * 3 + 1] = base * (1 - moss * 0.08);
      colors[i * 3 + 2] = base * (1 - moss * 0.5);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    /* Average normals across shared positions so non-indexed icosahedra shade smoothly */
    var nrm = geo.attributes.normal;
    var acc = Object.create(null);
    for (var j = 0; j < pos.count; j++) {
      var key = Math.round(pos.getX(j) * 1000) + ',' + Math.round(pos.getY(j) * 1000) + ',' + Math.round(pos.getZ(j) * 1000);
      var a = acc[key];
      if (!a) { a = [0, 0, 0]; acc[key] = a; }
      a[0] += nrm.getX(j); a[1] += nrm.getY(j); a[2] += nrm.getZ(j);
    }
    for (var k = 0; k < pos.count; k++) {
      var key2 = Math.round(pos.getX(k) * 1000) + ',' + Math.round(pos.getY(k) * 1000) + ',' + Math.round(pos.getZ(k) * 1000);
      var b = acc[key2];
      var len = Math.hypot(b[0], b[1], b[2]) || 1;
      nrm.setXYZ(k, b[0] / len, b[1] / len, b[2] / len);
    }
    nrm.needsUpdate = true;
    geo.computeBoundingSphere();
    return geo;
  }
  var rockLOD0 = scanRockGeo(SOFTWARE_GL ? 1 : 2, 11);
  var rockLOD1 = scanRockGeo(1, 23);
  var rockLOD2 = scanRockGeo(0, 37);

  /* One packed-detail atlas for the terrain splat shader: seven
     separate detail samplers would push the terrain fragment past
     the 16 texture units some phones expose. Tiles (4x2):
     0 grass, 1 dry, 2 cliff, 3 gravel, 4 sand, 5 snow, 6 forest,
     7 rock. world.js samples it with textureGrad so tile repeats
     do not create mip seams. */
  var detailAtlas = (function () {
    var tiles = [grassDetail, dry, cliff, gravel, sand, snowDetail,
      forest, rock];
    var tile = SIZE;
    var canvas = document.createElement('canvas');
    canvas.width = tile * 4; canvas.height = tile * 2;
    var g = canvas.getContext('2d');
    tiles.forEach(function (set, i) {
      g.drawImage(set.detailCanvas, (i % 4) * tile,
        Math.floor(i / 4) * tile, tile, tile);
    });
    var t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = MAX_ANISO;
    return t;
  })();

  window.SCAN_PBR = {
    detailAtlas: detailAtlas,
    rock: rock, cliff: cliff, gravel: gravel, forest: forest,
    sand: sand, dry: dry, bark: bark, grass: grassDetail,
    snow: snowDetail, gravelMat: gravelMat,
    applyPBR: applyPBR
  };
  window.SCAN_ROCK = { lod0: rockLOD0, lod1: rockLOD1, lod2: rockLOD2 };
  window.__scanStats = {
    proceduralEquivalents: true,
    megascansFiles: 0,
    textureSize: SIZE,
    surfaces: ['rock', 'cliff', 'gravel', 'forest', 'sand', 'dry',
      'bark', 'grass-detail', 'snow-detail', 'wood-detail',
      'roof-detail'],
    rockTriangles: {
      lod0: rockLOD0.attributes.position.count / 3,
      lod1: rockLOD1.attributes.position.count / 3,
      lod2: rockLOD2.attributes.position.count / 3
    }
  };

  /* Real Poly Haven CC0 photo-scanned 2K PBR maps (assets/textures/pbr/*).
     Staggered sequentially (one every 220ms) so mobile WebView never stalls
     decoding/uploading 60MB of 2K JPEGs on the same boot frame. */
  if (typeof THREE !== 'undefined' && THREE.TextureLoader && !SOFTWARE_GL) {
    var phLoader = new THREE.TextureLoader();
    var phV = (typeof window !== 'undefined' && window.AETHERIA_ASSET_V) || '';
    var phQueue = [
      [typeof texMeadow !== 'undefined' ? texMeadow : null, 'assets/textures/pbr/grass_albedo.jpg', true],
      [bark.map, 'assets/textures/pbr/bark_albedo.jpg', true],
      [bark.normalMap, 'assets/textures/pbr/bark_normal.jpg', false],
      [forest.map, 'assets/textures/pbr/forest_albedo.jpg', true],
      [gravel.map, 'assets/textures/pbr/dirt_albedo.jpg', true],
      [cliff.map, 'assets/textures/pbr/cliff_albedo.jpg', true],
      [rock.map, 'assets/textures/pbr/cliff_albedo.jpg', true],
      [sand.map, 'assets/textures/pbr/sand_albedo.jpg', true],
      [MAT.stone && MAT.stone.map, 'assets/textures/pbr/cobble_albedo.jpg', true],
      [gravel.normalMap, 'assets/textures/pbr/dirt_normal.jpg', false],
      [cliff.normalMap, 'assets/textures/pbr/cliff_normal.jpg', false],
      [rock.normalMap, 'assets/textures/pbr/cliff_normal.jpg', false],
      [forest.normalMap, 'assets/textures/pbr/forest_normal.jpg', false],
      [sand.normalMap, 'assets/textures/pbr/sand_normal.jpg', false],
      [MAT.stone && MAT.stone.normalMap, 'assets/textures/pbr/cobble_normal.jpg', false]
    ];
    var _curPBR2K = !IS_PHONE;
    function runPhQueue(qi, use2K) {
      if (qi >= phQueue.length) return;
      var item = phQueue[qi];
      if (!item[0]) { runPhQueue(qi + 1, use2K); return; }
      var url = use2K ? item[1] : item[1].replace('/pbr/', '/pbr/1k/');
      phLoader.load(url + phV, function (loaded) {
        if (loaded && loaded.image) {
          item[0].image = loaded.image;
          if (item[2]) item[0].colorSpace = THREE.SRGBColorSpace;
          item[0].wrapS = item[0].wrapT = THREE.RepeatWrapping;
          item[0].anisotropy = MAX_ANISO;
          item[0].needsUpdate = true;
        }
        setTimeout(function () { runPhQueue(qi + 1, use2K); }, IS_DESKTOP ? 50 : 90);
      }, undefined, function () {
        setTimeout(function () { runPhQueue(qi + 1, use2K); }, 40);
      });
    }
    window.__setGroundPBRTier = function (want2K) {
      var target = !IS_PHONE || !!want2K;
      if (target === _curPBR2K) return target;
      _curPBR2K = target;
      window.__scanStats.polyHavenRes = target ? '2K' : '1K';
      runPhQueue(0, target);
      return target;
    };
    setTimeout(function () { runPhQueue(0, _curPBR2K); }, IS_DESKTOP ? 80 : 160);
    window.__photoPBRActive = true;
    window.__scanStats.polyHavenCC0 = true;
    window.__scanStats.polyHavenRes = _curPBR2K ? '2K' : '1K';
  }
})();
