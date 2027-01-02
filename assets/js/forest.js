/* AETHERIA — Twin Worlds · assets/js/forest.js — SmartImposter-style
   distance-band forest, adapted honestly to WebGL/Three.js.

   Technique inspiration: SamG-Coder/SmartImposter-WebGPU (MIT) —
   real meshes near, impostors in the middle distance, points in
   the far field, canopy ground shading. That repo is Rust/WASM +
   WebGPU with a 420-730 MB pack and RTX 5080 benchmarks; none of
   its code or assets are used here. This is an independent WebGL
   implementation sized for an RTX 3050 laptop + phone:
     near  < ~50 m      instanced low-poly species meshes (tiles,
                        shadow casters only here, trunk collision)
     mid   crown >= ~6px cylindrical billboard impostors from a
                        procedural 4-species x 4-view atlas with a
                        matching pseudo-normal atlas, wind sway,
                        alpha-test depth, sun-side shading
     far   crown < ~6px GPU points (one vertex per tree), quadrant
                        frustum culling, size = projected crown px
   One deterministic record set drives all three bands; shader
   screen-door dissolve (complementary hash) hands over between
   bands so a tree is never double-drawn and never vanishes.
   (The reference hands to points under 2 px; in a 2.56 km world
   a 5 m crown is still ~4 px at the far rim at 1080p, so the
   far threshold here is ~6 px to bound impostor fragment cost —
   see assets/FOREST.md.)
   Canopy ground shading: instanced soft discs whose darkness is
   1-exp(-local density), the geometric-optical approximation.
   Classic script, loaded after outer.js. */
(function () {
  'use strict';
  var t0 = performance.now();

  /* deterministic local RNG: never consume the shared world seed,
     so later modules scatter exactly as before */
  var _s = 0xA37E11A;
  function frnd() {
    _s |= 0; _s = _s + 0x6D2B79F5 | 0;
    var t = Math.imul(_s ^ _s >>> 15, 1 | _s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function frr(a, b) { return a + frnd() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var SP = ['pine', 'spruce', 'broadleaf', 'willow'];
  var SP_H = [[10.5, 16.5], [11.5, 17.5], [8.5, 13], [7, 10.5]];
  var SP_W = [0.44, 0.35, 0.64, 0.68]; /* crown width / height */

  /* ---------- placement: biome/district density field ---------- */
  var spacing = SOFTWARE_GL ? 40 : (IS_DESKTOP ? 10 : 19);
  var records = [];
  var bySpecies = {}, byDistrict = {};
  SP.forEach(function (s) { bySpecies[s] = 0; });

  /* existing core trees: keep trunks apart */
  var existGrid = {};
  if (typeof treePts !== 'undefined') treePts.forEach(function (t) {
    var k = Math.floor(t.x / 6) + ',' + Math.floor(t.z / 6);
    (existGrid[k] || (existGrid[k] = [])).push(t);
  });
  function nearExisting(x, z) {
    var cx = Math.floor(x / 6), cz = Math.floor(z / 6);
    for (var ix = cx - 1; ix <= cx + 1; ix++)
      for (var iz = cz - 1; iz <= cz + 1; iz++) {
        var cell = existGrid[ix + ',' + iz];
        if (!cell) continue;
        for (var i = 0; i < cell.length; i++) {
          var dx = cell[i].x - x, dz = cell[i].z - z;
          if (dx * dx + dz * dz < 11) return true;
        }
      }
    return false;
  }

  var districts = window.DISTRICTS || [];
  /* accepted trunks: minimum spacing so groves read as spaced
     trees with light between crowns, not a solid wall */
  var trunkGrid = {};
  function trunkTooClose(x, z, crownW) {
    var cx = Math.floor(x / 7), cz = Math.floor(z / 7);
    for (var ix = cx - 1; ix <= cx + 1; ix++)
      for (var iz = cz - 1; iz <= cz + 1; iz++) {
        var cell = trunkGrid[ix + ',' + iz];
        if (!cell) continue;
        for (var i = 0; i < cell.length; i++) {
          var minD = Math.max(4.6, (cell[i].w + crownW) * 0.34);
          var dx = cell[i].x - x, dz = cell[i].z - z;
          if (dx * dx + dz * dz < minD * minD) return true;
        }
      }
    return false;
  }
  function trunkAccept(rec) {
    var k = Math.floor(rec.x / 7) + ',' + Math.floor(rec.z / 7);
    (trunkGrid[k] || (trunkGrid[k] = [])).push(rec);
  }
  for (var gz = -1120; gz <= 1120; gz += spacing) {
    for (var gx = -1120; gx <= 1120; gx += spacing) {
      var x = gx + (frnd() - 0.5) * spacing * 0.76;
      var z = gz + (frnd() - 0.5) * spacing * 0.76;
      var r = Math.hypot(x, z);
      if (r > 1120) continue;
      if (Math.hypot(x, z - 58) < 17) continue;      /* spawn camp */
      if (Math.hypot(x + 40, z + 14) < 27) continue;  /* Dustfall */
      if (x > 72 && x < 226 && z > 26 && z < 176) continue; /* Neon City core */
      var h = heightAt(x, z);
      if (h < 0.6 || h > 58) continue;
      /* one classification pass in the outer world (biome +
         placement + district share road/district lookups);
         core grids are cheap cell reads */
      var place, biome, da = null;
      if (Math.max(Math.abs(x), Math.abs(z)) > 345 &&
          window.classifyOuterH) {
        var cls = window.classifyOuterH(x, z, h);
        place = cls.place; biome = cls.biome; da = cls.district;
      } else {
        place = window.placementAtH(x, z, h);
        biome = window.biomeAtH(x, z, h);
      }
      if (place === 'X') continue;
      if (biome === 'P' || biome === 'M' || biome === 'W') continue;
      var p = place === 'F' ? 0.94 : place === 'T' ? 0.58 :
        place === 'W' ? 0.66 : place === 'R' ? 0.24 :
        place === 'G' ? 0.17 : 0.06;
      if (biome === 'D') p *= 0.06;        /* desert/dry: almost none */
      else if (biome === 'C') p *= 0.16;   /* canyon */
      else if (biome === 'B') p *= 0.1;    /* sand */
      else if (biome === 'S') p *= 0.38;   /* snowfield: sparse pine */
      else if (biome === 'F') p *= 1.1;
      if (!da) da = window.districtAt ? window.districtAt(x, z) : { d: null, w: 0 };
      var dName = r < 330 ? 'Core valley' : 'Wilds';
      if (da.d && da.w > 0.22) {
        dName = da.d.name;
        var dt = da.d.type;
        if (dt === 'city') { if (da.w > 0.3) continue; p *= 0.25; }
        else if (dt === 'forest') p *= 1.55;       /* Emerald Wilds */
        else if (dt === 'pine') p *= 1.5;          /* Pinefall */
        else if (dt === 'lake') p *= 1.3;          /* Serenity shore */
        else if (dt === 'snow') p *= 0.75;
        else if (dt === 'desert' || dt === 'mesa') p *= 0.3;
      }
      var riverD = Math.abs(x - riverX(z));
      var waterside = (riverD > 10.5 && riverD < 34) || place === 'W';
      if (waterside) p *= 1.25;
      /* authored stand structure (mapdesign.js): groves vs
         clearings, meadows/pastures kept open */
      if (window.designGroveFactor) p *= window.designGroveFactor(x, z);
      if (window.designClearingFactor)
        p *= window.designClearingFactor(x, z);
      if (window.designTreeAllowed && !window.designTreeAllowed(x, z))
        continue;
      if (frnd() > Math.min(p, 0.97)) continue;
      if (nearExisting(x, z)) continue;

      /* species from biome / elevation / moisture */
      var roll = frnd(), sp;
      var piney = (da.d && (da.d.type === 'pine' || da.d.type === 'snow')) ||
        biome === 'S' || h > 15;
      if (waterside && h < 12 && roll < 0.52) sp = 3;
      else if (piney) sp = roll < 0.58 ? 0 : (roll < 0.88 ? 1 : 2);
      else if (h > 10.5) sp = roll < 0.42 ? 0 : (roll < 0.62 ? 1 :
        (roll < 0.88 ? 2 : 3));
      else if (biome === 'D' || biome === 'C') sp = 2; /* dry oak */
      else sp = roll < 0.58 ? 2 : (roll < 0.74 ? 3 :
        (roll < 0.9 ? 0 : 1));
      var th = frr(SP_H[sp][0], SP_H[sp][1]);
      var crownW = th * SP_W[sp] * frr(0.88, 1.14);
      var bright = frr(0.80, 1.18);
      var tint = [bright * frr(0.92, 1.06), bright, bright * frr(0.86, 1.0)];
      var autumnN = (typeof fbm === 'function') ?
        fbm(x * 0.0085 + 73, z * 0.0085 + 19) : 0.4;
      var bluebellN = (typeof fbm === 'function') ?
        fbm(x * 0.014 + 17, z * 0.014 + 59) : 0.4;
      var mood = 'ancient';
      if (biome === 'S' || h > 27) { /* snow-dusted */
        mood = 'winter';
        tint = [Math.min(tint[0] * 1.25, 1.45),
          Math.min(tint[1] * 1.3, 1.5), Math.min(tint[2] * 1.42, 1.6)];
      } else if (biome === 'D' || biome === 'C') {
        mood = 'mountain';
        tint = [tint[0] * 1.12, tint[1] * 0.98, tint[2] * 0.72];
      } else if (sp >= 2 && autumnN > 0.64 && (!da.d || da.d.type !== 'forest')) {
        /* GroveScape-inspired autumn pocket (amber / russet / gold) */
        mood = 'autumn';
        if (roll < 0.35) {
          tint = [bright * 1.28, bright * 0.86, bright * 0.40];
        } else if (roll < 0.68) {
          tint = [bright * 1.22, bright * 0.66, bright * 0.34];
        } else {
          tint = [bright * 1.30, bright * 1.04, bright * 0.44];
        }
      } else if (piney) {
        mood = 'pine';
        tint = [tint[0] * 0.92, tint[1] * 1.0, tint[2] * 0.96];
      } else if (sp >= 2 && ((da.d && da.d.type === 'forest') || bluebellN > 0.52)) {
        mood = 'bluebell';
        tint = [tint[0] * 0.90, tint[1] * 1.06, tint[2] * 0.90];
      }
      if (trunkTooClose(x, z, crownW)) continue;
      var rec0 = { x: x, y: h - 0.22, z: z, h: th, w: crownW,
        sp: sp, ry: frnd() * 6.283, tint: tint, district: dName,
        seed: frnd(), mood: mood, autumn: mood === 'autumn' ? 1 : 0 };
      records.push(rec0);
      trunkAccept(rec0);
      bySpecies[SP[sp]]++;
      byDistrict[dName] = (byDistrict[dName] || 0) + 1;
    }
  }

  /* authored village shade trees (mapdesign yardTrees): placed,
     not scattered — plaza corners and the stable yard */
  if (window.WORLD_DESIGN && window.WORLD_DESIGN.village.yardTrees) {
    window.WORLD_DESIGN.village.yardTrees.forEach(function (yt) {
      var th2 = frr(SP_H[yt.sp][0], SP_H[yt.sp][1]) * 0.92;
      var rec = { x: yt.x, y: heightAt(yt.x, yt.z) - 0.22, z: yt.z,
        h: th2, w: th2 * SP_W[yt.sp], sp: yt.sp, ry: frnd() * 6.283,
        tint: [1.02, 1.05, 0.95], district: 'Dustfall Town',
        seed: frnd(), authored: true };
      records.push(rec);
      bySpecies[SP[yt.sp]]++;
      byDistrict['Dustfall Town'] =
        (byDistrict['Dustfall Town'] || 0) + 1;
    });
  }

  /* local stand density for canopy shading: neighbours within
     ~26 m via a coarse grid, alpha = 1-exp(-density) */
  var densGrid = {};
  records.forEach(function (rec) {
    var k = Math.floor(rec.x / 26) + ',' + Math.floor(rec.z / 26);
    (densGrid[k] || (densGrid[k] = [])).push(rec);
  });
  records.forEach(function (rec) {
    var cx = Math.floor(rec.x / 26), cz = Math.floor(rec.z / 26), n = 0;
    for (var ix = cx - 1; ix <= cx + 1; ix++)
      for (var iz = cz - 1; iz <= cz + 1; iz++) {
        var cell = densGrid[ix + ',' + iz];
        if (cell) n += cell.length;
      }
    rec.density = n / 9; /* mean trees per 26 m cell around it */
    rec.canopy = 1 - Math.exp(-rec.density * 0.55);
  });

  /* ---------- shared uniforms / band thresholds ---------- */
  var NEAR_IN = 42, NEAR_OUT = 58; /* dissolve window, nominal 50 m */
  var U = {
    uWindTime: window.__windUniform || { value: 0 },
    uProj: { value: 900 },          /* px per metre at 1 m */
    uFarPx: { value: 6 },           /* crown px handover mid->far */
    uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3) },
    uFogColor: { value: new THREE.Color(0xcacdb8) },
    uFogNear: { value: 340 }, uFogFar: { value: 1550 },
    uMoodTint: { value: new THREE.Color(1, 1, 1) },
    uMistBoost: { value: 1.0 },
    uShaftBoost: { value: 1.0 },
    uShadowDir: { value: new THREE.Vector2(-0.7, -0.7) },
    uShadowLen: { value: 0.75 },
    uShadowAlpha: { value: 0.48 },
    uGoldenBoost: { value: 0.0 }
  };
  var HASH_GLSL =
    'float fHash(){return fract(sin(dot(gl_FragCoord.xy,' +
    'vec2(12.9898,78.233)))*43758.5453);}\n';

  function patchNear(mat, isDepth) {
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh) {
      if (prev) prev(sh);
      sh.uniforms.uSunDir = U.uSunDir;
      sh.uniforms.uMoodTint = U.uMoodTint;
      sh.vertexShader = 'varying float vFDist;\nvarying vec3 vFWorldPos;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          '#ifdef USE_INSTANCING\n' +
          ' vec3 fCenter=vec3(instanceMatrix[3]);\n' +
          ' vFDist=distance(cameraPosition,fCenter);\n' +
          ' vFWorldPos=(instanceMatrix*vec4(transformed,1.0)).xyz;\n' +
          ' if(vFDist>' + (NEAR_OUT + 2).toFixed(1) + ') transformed*=0.0;\n' +
          '#else\n' +
          ' vFWorldPos=(modelMatrix*vec4(transformed,1.0)).xyz;\n' +
          '#endif\n');
      if (isDepth) {
        sh.fragmentShader = 'varying float vFDist;\n' + sh.fragmentShader;
      } else {
        sh.fragmentShader = 'varying float vFDist;\nvarying vec3 vFWorldPos;\n' +
          'uniform vec3 uSunDir;\nuniform vec3 uMoodTint;\n' + HASH_GLSL +
          sh.fragmentShader
            .replace('#include <map_fragment>',
              '#include <map_fragment>\n' +
              ' diffuseColor.rgb*=uMoodTint;\n' +
              ' vec3 fViewD=normalize(vFWorldPos-cameraPosition);\n' +
              ' vec3 fSunN=normalize(uSunDir);\n' +
              ' float fIsDay=smoothstep(-0.08,0.08,fSunN.y);\n' +
              ' float fLow=(1.0-smoothstep(0.06,0.58,fSunN.y))*fIsDay;\n' +
              ' float fBack=pow(clamp(dot(fViewD,fSunN),0.0,1.0),2.6);\n' +
              ' vec3 fRimCol=mix(vec3(0.55,0.68,0.92),mix(vec3(0.62,0.72,0.42),vec3(1.12,0.88,0.54),fLow),fIsDay);\n' +
              ' float fSide=clamp(1.0-abs(dot(fViewD,vec3(0.0,1.0,0.0))),0.0,1.0);\n' +
              ' diffuseColor.rgb+=vec3(0.10,0.12,0.14)*mix(0.65,1.0,fIsDay);\n' +
              ' diffuseColor.rgb+=diffuseColor.rgb*fRimCol*(fBack*(0.9+0.7*fLow)+fSide*0.26);\n' +
              ' diffuseColor.rgb+=fRimCol*(fBack*0.18+fSide*0.045);\n');
      }
    };
    var prevKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () {
      return 'forestNear4' + (isDepth ? 'Depth' : '') +
        (prevKey ? prevKey.call(mat) : '');
    };
    mat.needsUpdate = true;
    return mat;
  }

  /* ---------- near band: merged species geometry, 160 m tiles --- */
  function mergeParts(parts) {
    var pos = [], nor = [], col = [], uv = [], idx = [], off = 0;
    parts.forEach(function (part) {
      var g = part.geo.clone();
      if (part.m) g.applyMatrix4(part.m);
      var p = g.attributes.position, n = g.attributes.normal;
      var u = g.attributes.uv;
      var c = new THREE.Color(part.color);
      for (var i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(c.r, c.g, c.b);
        uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      }
      if (g.index) {
        for (var k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + off);
      } else {
        for (var k2 = 0; k2 < p.count; k2++) idx.push(k2 + off);
      }
      off += p.count;
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }
  function m4(x, y, z, ry, sx, sy, sz, rz) {
    var m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, rz || 0)),
      new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy,
        sz == null ? 1 : sz));
    return m;
  }
  /* unit-height species (y 0..1, crown diameter ~0.6) */
  function coniferGeo(dark) {
    var parts = [
      { geo: new THREE.CylinderGeometry(0.015, 0.036, 0.36, 8),
        color: dark ? 0x4b3526 : 0x5c4130, m: m4(0, 0.18, 0) },
      /* root flare buttress for grounded trunks */
      { geo: new THREE.CylinderGeometry(0.032, 0.068, 0.08, 7),
        color: dark ? 0x412d20 : 0x4e3728, m: m4(0, 0.035, 0) }
    ];
    var cols = dark ?
      [0x1b3322, 0x223c27, 0x29462d, 0x315133, 0x395d39, 0x426940, 0x4c7646, 0x56824d, 0x618f55] :
      [0x244228, 0x2c4d2e, 0x355834, 0x3f643b, 0x497141, 0x547e48, 0x608b4f, 0x6c9857, 0x78a560];
    for (var i = 0; i < 9; i++) {
      var ft = i / 8;
      var jx = Math.sin(i * 2.9 + (dark ? 1.3 : 0.2)) * 0.022;
      var jz = Math.cos(i * 2.3 + (dark ? 0.5 : 0)) * 0.022;
      var rx = (dark ? 0.28 : 0.32) - ft * (dark ? 0.205 : 0.235);
      parts.push({ geo: new THREE.ConeGeometry(Math.max(0.06, rx), 0.24 - ft * 0.04, 9),
        color: cols[i],
        m: m4(jx, 0.28 + ft * 0.62, jz, i * 0.85, 1, 1, 0.94 + (i % 2) * 0.1) });
    }
    return mergeParts(parts);
  }
  function broadGeo(willow) {
    var bark = willow ? 0x655034 : 0x543e2a;
    var parts = [
      { geo: new THREE.CylinderGeometry(0.021, 0.044, 0.44, 8),
        color: bark, m: m4(0, 0.22, 0, 0, 1, 1, 1, 0.045) },
      { geo: new THREE.CylinderGeometry(0.04, 0.078, 0.09, 7),
        color: willow ? 0x524029 : 0x463322, m: m4(0, 0.04, 0) }
    ];
    [[0.11, 0.51, 0.03, 0.72], [-0.12, 0.54, -0.02, -0.78],
     [0.02, 0.57, 0.12, 0.38], [-0.03, 0.55, -0.11, -0.34]].forEach(function (b) {
      parts.push({ geo: new THREE.CylinderGeometry(0.009, 0.021, 0.33, 5),
        color: bark, m: m4(b[0] * 0.5, b[1] - 0.09, b[2] * 0.5, 0, 1, 1, 1, b[3]) });
    });
    var blobs = willow ?
      [[0, 0.79, 0, 0.31, 0.28], [0.21, 0.66, 0.06, 0.20, 0.34],
       [-0.21, 0.68, -0.05, 0.20, 0.32], [0.05, 0.59, -0.19, 0.19, 0.30],
       [-0.05, 0.61, 0.20, 0.19, 0.30], [0.12, 0.87, -0.08, 0.19, 0.20],
       [-0.13, 0.86, 0.09, 0.18, 0.19]] :
      [[0, 0.75, 0, 0.30, 0.25], [0.21, 0.67, 0.07, 0.22, 0.20],
       [-0.21, 0.69, -0.06, 0.21, 0.19], [0.04, 0.89, -0.07, 0.21, 0.19],
       [-0.05, 0.65, 0.20, 0.19, 0.17], [0.14, 0.82, 0.12, 0.18, 0.17],
       [-0.16, 0.80, -0.11, 0.19, 0.18], [0.02, 0.68, -0.20, 0.18, 0.17]];
    var cols = willow ?
      [0x3a5824, 0x45662b, 0x4f7432, 0x5b8239, 0x648d3f, 0x567a35, 0x6b9442] :
      [0x2c4720, 0x355427, 0x3f612d, 0x496e34, 0x537a3b, 0x42662f, 0x5a8440, 0x3a5c29];
    var icoDetail = SOFTWARE_GL ? 0 : 1;
    blobs.forEach(function (b, i) {
      var bg = new THREE.IcosahedronGeometry(1, icoDetail);
      var bp = bg.attributes.position;
      for (var vi = 0; vi < bp.count; vi++) {
        var vx = bp.getX(vi), vy = bp.getY(vi), vz = bp.getZ(vi);
        var lump = 1.0 + 0.14 * Math.sin(vx * 4.1 + i) * Math.cos(vy * 3.7 - vz * 2.9);
        bp.setXYZ(vi, vx * lump, vy * (0.94 + 0.10 * lump), vz * lump);
      }
      bg.computeVertexNormals();
      parts.push({ geo: bg,
        color: cols[i % cols.length],
        m: m4(b[0], b[1], b[2], i * 1.37, b[3], b[4], b[3] * (0.9 + (i % 3) * 0.08)) });
    });
    return mergeParts(parts);
  }
  var nearGeos = [coniferGeo(false), coniferGeo(true),
    broadGeo(false), broadGeo(true)];
  var nearMat = new THREE.MeshStandardMaterial({ vertexColors: true,
    roughness: 0.92, flatShading: false });
  nearMat.envMapIntensity = 0.14;
  if (typeof patchLeafWind === 'function')
    patchLeafWind(nearMat, 0.032, 1.0);
  patchNear(nearMat, false);
  var nearDepth = patchNear(new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking }), true);

  var TILE = 160;
  var tiles = {};
  records.forEach(function (rec) {
    var k = Math.floor(rec.x / TILE) + ',' + Math.floor(rec.z / TILE);
    (tiles[k] || (tiles[k] = [])).push(rec);
  });
  var dummy = new THREE.Object3D();
  var tmpC = new THREE.Color();
  var nearTiles = [], canopyTiles = [];

  /* dappled canopy ground-shading disc texture (GroveScape-style
     leaf-gap sunlight mottling instead of a flat smooth circle) */
  var discCanvas = document.createElement('canvas');
  discCanvas.width = discCanvas.height = 128;
  (function () {
    var g = discCanvas.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.88)');
    gr.addColorStop(0.58, 'rgba(255,255,255,0.48)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    /* dappled leaf shadow blotches + tiny sunlit gaps */
    g.globalCompositeOperation = 'source-atop';
    for (var bi = 0; bi < 42; bi++) {
      var ba = frnd() * 6.283, br = Math.pow(frnd(), 0.65) * 46;
      var bx = 64 + Math.cos(ba) * br, by = 64 + Math.sin(ba) * br;
      var rad = 6 + frnd() * 12;
      g.fillStyle = bi % 3 === 0 ? 'rgba(255,255,240,0.38)' : 'rgba(20,30,14,0.45)';
      g.beginPath(); g.ellipse(bx, by, rad, rad * (0.6 + frnd() * 0.5), ba, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    for (var hi = 0; hi < 24; hi++) {
      var ha = frnd() * 6.283, hr = Math.pow(frnd(), 0.7) * 48;
      var hx = 64 + Math.cos(ha) * hr, hy = 64 + Math.sin(ha) * hr;
      var hrad = 2.5 + frnd() * 5.2;
      g.fillStyle = 'rgba(0,0,0,' + (0.28 + frnd() * 0.42).toFixed(2) + ')';
      g.beginPath(); g.arc(hx, hy, hrad, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  })();
  var discTex = new THREE.CanvasTexture(discCanvas);
  var discGeo = new THREE.CircleGeometry(1, 12);
  discGeo.rotateX(-Math.PI / 2);
  var canopyMat = new THREE.MeshBasicMaterial({ map: discTex,
    transparent: true, opacity: 0.48, depthWrite: false });
  canopyMat.onBeforeCompile = function (sh) {
    sh.uniforms.uShadowDir = U.uShadowDir;
    sh.uniforms.uShadowLen = U.uShadowLen;
    sh.uniforms.uWindTime = U.uWindTime;
    sh.vertexShader =
      'uniform vec2 uShadowDir;\nuniform float uShadowLen;\n' +
      'uniform float uWindTime;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        'vec4 mvPosition = vec4( transformed, 1.0 );\n' +
        '#ifdef USE_INSTANCING\n' +
        '  vec3 cBase = vec3(instanceMatrix[3].xyz);\n' +
        '  float cRad = max(length(instanceMatrix[0].xyz), 2.0);\n' +
        '  vec4 cWorld = instanceMatrix * mvPosition;\n' +
        /* Shift dappled shadow opposite the sun direction proportionally to crown height */
        '  float cOff = cRad * 1.15 * uShadowLen;\n' +
        '  vec2 cRel = cWorld.xz - cBase.xz;\n' +
        /* Elongate shadow ellipse along the anti-sun axis at low sun elevation */
        '  float cAlong = dot(cRel, uShadowDir);\n' +
        '  cWorld.xz += uShadowDir * (cAlong * uShadowLen * 0.48 + cOff);\n' +
        /* Subtle wind-driven sway so canopy shadow dances across the forest floor */
        '  cWorld.x += sin(uWindTime * 1.45 + cBase.x * 0.23 + cBase.z * 0.17) * 0.28;\n' +
        '  cWorld.z += cos(uWindTime * 1.15 + cBase.z * 0.21 + cBase.x * 0.13) * 0.22;\n' +
        '  mvPosition = viewMatrix * cWorld;\n' +
        '#else\n' +
        '  mvPosition = modelViewMatrix * mvPosition;\n' +
        '#endif\n' +
        'gl_Position = projectionMatrix * mvPosition;\n'
      );
  };
  canopyMat.customProgramCacheKey = function () { return 'forestCanopySun1'; };

  Object.keys(tiles).forEach(function (k) {
    var list = tiles[k];
    var parts = k.split(',');
    var cx = (+parts[0] + 0.5) * TILE, cz = (+parts[1] + 0.5) * TILE;
    /* near meshes per species in this tile */
    for (var sp = 0; sp < 4; sp++) {
      var sub = list.filter(function (r2) { return r2.sp === sp; });
      if (!sub.length) continue;
      var im = new THREE.InstancedMesh(nearGeos[sp], nearMat, sub.length);
      sub.forEach(function (rec, i) {
        rec._nearIM = im;
        rec._nearIdx = i;
        dummy.position.set(rec.x, rec.y, rec.z);
        dummy.rotation.set(0, rec.ry, 0);
        dummy.scale.set(rec.w / 0.6, rec.h, rec.w / 0.6);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, tmpC.setRGB(rec.tint[0], rec.tint[1], rec.tint[2]));
      });
      im.castShadow = IS_DESKTOP && !SOFTWARE_GL;
      im.receiveShadow = true;
      im.customDepthMaterial = nearDepth;
      im.computeBoundingSphere();
      im.userData.forestTile = { x: cx, z: cz, kind: 'near' };
      im.visible = false;
      scene.add(im);
      nearTiles.push(im);
    }
  });
  /* canopy shade discs in 320 m super-tiles: a quarter of the
     draw calls of per-tile discs for the same ground shading */
  var canopyGroups = {};
  records.forEach(function (rec) {
    var k = Math.floor(rec.x / 320) + ',' + Math.floor(rec.z / 320);
    (canopyGroups[k] || (canopyGroups[k] = [])).push(rec);
  });
  Object.keys(canopyGroups).forEach(function (k) {
    var list = canopyGroups[k];
    var parts = k.split(',');
    var cm = new THREE.InstancedMesh(discGeo, canopyMat, list.length);
    list.forEach(function (rec, i) {
      var rad = rec.w * 0.78;
      dummy.position.set(rec.x, rec.y + 0.28, rec.z);
      dummy.rotation.set(0, rec.ry, 0);
      dummy.scale.set(rad, 1, rad * 0.92);
      dummy.updateMatrix();
      cm.setMatrixAt(i, dummy.matrix);
      /* exp(-density) ground light: denser stand, darker disc */
      var dk = 0.16 + 0.5 * (1 - rec.canopy);
      cm.setColorAt(i, tmpC.setRGB(dk * 0.75, dk, dk * 0.55));
    });
    cm.renderOrder = 1;
    cm.receiveShadow = false;
    cm.computeBoundingSphere();
    cm.userData.forestTile = { x: (+parts[0] + 0.5) * 320,
      z: (+parts[1] + 0.5) * 320, kind: 'canopy', tile: 320 };
    cm.visible = false;
    scene.add(cm);
    canopyTiles.push(cm);
  });

  /* ---------- mid band: procedural impostor atlas ---------- */
  /* 4 species (rows) x 4 azimuth views (cols), colour + pseudo-
     normal atlases drawn from the same seeded silhouettes. */
  function drawAtlas(mode) {
    var S = 256, cv = document.createElement('canvas');
    cv.width = cv.height = S * 4;
    var g = cv.getContext('2d');
    g.clearRect(0, 0, S * 4, S * 4);
    var pal = [
      { trunk: '#4c3622', dark: '#223d24', mid: '#33552f', lite: '#5d8445' },
      { trunk: '#43301f', dark: '#1b3322', mid: '#29482c', lite: '#4c7040' },
      { trunk: '#543d28', dark: '#2c4c26', mid: '#466e33', lite: '#7ba24e' },
      { trunk: '#65502f', dark: '#3d5c28', mid: '#5f8438', lite: '#9ab75c' }
    ];
    function nCol(dx, dy) { /* pseudo-normal -> rgb */
      var nx = clamp(dx, -1, 1), ny = clamp(dy, -1, 1);
      var nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));
      return 'rgb(' + Math.round((nx * 0.5 + 0.5) * 255) + ',' +
        Math.round((ny * 0.5 + 0.5) * 255) + ',' +
        Math.round((nz * 0.5 + 0.5) * 255) + ')';
    }
    for (var sp = 0; sp < 4; sp++) {
      for (var view = 0; view < 4; view++) {
        var ox = view * S, oy = sp * S;
        var seed = 1234 + sp * 977 + view * 389;
        var R = function () {
          seed |= 0; seed = seed + 0x6D2B79F5 | 0;
          var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
          t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
          return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
        var cx = ox + S / 2 + (R() - 0.5) * 14;
        var baseY = oy + S - 6;
        /* trunk + branches */
        g.strokeStyle = mode === 'normal' ? nCol(0, 0.1) : pal[sp].trunk;
        g.lineCap = 'round';
        g.lineWidth = sp < 2 ? 9 : 12;
        g.beginPath(); g.moveTo(cx, baseY);
        g.quadraticCurveTo(cx + (R() - 0.5) * 10, oy + S * 0.68,
          cx + (R() - 0.5) * 16, oy + S * (sp < 2 ? 0.3 : 0.52));
        g.stroke();
        if (sp >= 2) {
          g.lineWidth = 5;
          for (var b = 0; b < 5; b++) {
            var ba = -Math.PI / 2 + (b - 2) * 0.55 + (R() - 0.5) * 0.3;
            g.beginPath();
            g.moveTo(cx, oy + S * 0.58);
            g.lineTo(cx + Math.cos(ba) * S * 0.3,
              oy + S * 0.58 + Math.sin(ba) * S * 0.3);
            g.stroke();
          }
        }
        if (sp < 2) {
          /* conifer: drooping tier skirts, jagged edges */
          var tiers = 9;
          for (var ti = tiers - 1; ti >= 0; ti--) {
            var ft = ti / (tiers - 1);
            var ty = oy + S * (0.05 + ft * 0.72);
            var tw = S * (0.05 + ft * (sp === 0 ? 0.34 : 0.27));
            var th2 = S * 0.17;
            var grad = null;
            if (mode !== 'normal') {
              grad = g.createLinearGradient(cx - tw, ty, cx + tw, ty + th2);
              grad.addColorStop(0, pal[sp].dark);
              grad.addColorStop(0.55, pal[sp].mid);
              grad.addColorStop(1, pal[sp].lite);
            }
            g.fillStyle = mode === 'normal' ? nCol(0, 0.35) : grad;
            g.beginPath();
            g.moveTo(cx, ty - th2 * 0.55);
            var steps = 7;
            for (var si = 0; si <= steps; si++) {
              var sx = cx + tw * (si / steps);
              var sy = ty + th2 * (0.55 + 0.3 * Math.sin(si * 2.4 + R() * 2));
              g.lineTo(sx, sy);
            }
            for (var sj = steps; sj >= 0; sj--) {
              var sx2 = cx - tw * (sj / steps);
              var sy2 = ty + th2 * (0.55 + 0.3 * Math.sin(sj * 2.1 + R() * 2));
              g.lineTo(sx2, sy2);
            }
            g.closePath(); g.fill();
            /* needle speckle on the sun side */
            if (mode !== 'normal') {
              g.fillStyle = pal[sp].lite;
              for (var nI = 0; nI < 26; nI++) {
                var nx2 = cx + (R() - 0.25) * tw * 1.7;
                var ny2 = ty + R() * th2 * 0.8;
                g.globalAlpha = 0.35 + R() * 0.4;
                g.fillRect(nx2, ny2, 2.4, 1.6);
              }
              g.globalAlpha = 1;
            }
          }
        } else {
          /* broadleaf / willow: clustered crown ellipses, dark
             interior first, lit shell last (top-right light) */
          var crownY = oy + S * (sp === 3 ? 0.40 : 0.38);
          var crownRx = S * (sp === 3 ? 0.40 : 0.38);
          var crownRy = S * (sp === 3 ? 0.34 : 0.32);
          var clusters = [];
          for (var ci = 0; ci < 64; ci++) {
            var a = R() * 6.283, rad = Math.pow(R(), 0.55);
            clusters.push({
              x: cx + Math.cos(a) * rad * crownRx,
              y: crownY + Math.sin(a) * rad * crownRy,
              r: S * (0.055 + R() * 0.075) * (1.15 - rad * 0.4),
              rad: rad, a: a
            });
          }
          clusters.sort(function (p, q) { return q.rad - p.rad; });
          clusters.forEach(function (cl) {
            var lightK = clamp(0.5 + (cl.x - cx) / crownRx * 0.45 -
              (cl.y - crownY) / crownRy * 0.5, 0, 1);
            if (mode === 'normal') {
              g.fillStyle = nCol((cl.x - cx) / crownRx * 0.9,
                -(cl.y - crownY) / crownRy * 0.7);
            } else {
              var gr2 = g.createRadialGradient(
                cl.x - cl.r * 0.35, cl.y - cl.r * 0.35, 1,
                cl.x, cl.y, cl.r);
              gr2.addColorStop(0, lightK > 0.62 ? pal[sp].lite : pal[sp].mid);
              gr2.addColorStop(1, pal[sp].dark);
              g.fillStyle = gr2;
            }
            g.beginPath();
            g.ellipse(cl.x, cl.y, cl.r,
              cl.r * (sp === 3 ? 1.25 : 0.82), cl.a, 0, 7);
            g.fill();
          });
          if (sp === 3 && mode !== 'normal') {
            /* willow curtain strands */
            g.strokeStyle = pal[sp].mid; g.lineWidth = 2.2;
            for (var wi = 0; wi < 34; wi++) {
              var wx = cx + (R() - 0.5) * crownRx * 1.85;
              var wy = crownY + (R() - 0.3) * crownRy * 0.8;
              g.globalAlpha = 0.5 + R() * 0.4;
              g.beginPath(); g.moveTo(wx, wy);
              g.quadraticCurveTo(wx + (R() - 0.5) * 8,
                wy + S * 0.14, wx + (R() - 0.5) * 12, wy + S * 0.27);
              g.stroke();
            }
            g.globalAlpha = 1;
          }
        }
      }
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = mode === 'normal' ? THREE.NoColorSpace :
      THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = MAX_ANISO || 4;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    return tex;
  }
  var atlasTex = drawAtlas('color');
  var atlasNormal = drawAtlas('normal');

  var impMat = new THREE.MeshStandardMaterial({ map: atlasTex,
    alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.96 });
  impMat.envMapIntensity = 0.05;
  impMat.onBeforeCompile = function (sh) {
    sh.uniforms.uWindTime = U.uWindTime;
    sh.uniforms.uProj = U.uProj;
    sh.uniforms.uFarPx = U.uFarPx;
    sh.uniforms.uSunDir = U.uSunDir;
    sh.uniforms.uMoodTint = U.uMoodTint;
    sh.uniforms.uFogColor = U.uFogColor;
    sh.uniforms.uNormalAtlas = { value: atlasNormal };
    sh.vertexShader =
      'attribute vec4 aImp;\n' + /* species, seed, crownW, rotY */
      'uniform float uWindTime;\nuniform float uProj;\n' +
      'uniform float uFarPx;\n' +
      'varying vec2 vImpUv;\nvarying float vFDist;\n' +
      'varying float vCrownPx;\nvarying vec3 vRight;\n' +
      'varying vec3 vFacing;\nvarying vec3 vImpWorldPos;\n' +
      sh.vertexShader
        .replace('#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n' +
          '#ifdef USE_INSTANCING\n' +
          ' vec3 fCenterN=vec3(instanceMatrix[3]);\n' +
          ' vec3 fToCamN=cameraPosition-fCenterN;\n' +
          ' objectNormal=normalize(vec3(fToCamN.x,0.35,fToCamN.z));\n' +
          '#endif\n')
        .replace('#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          '#ifdef USE_INSTANCING\n' +
          ' vec3 fCenter=vec3(instanceMatrix[3]);\n' +
          ' vec3 fToCam=cameraPosition-fCenter;\n' +
          ' float fDist=length(fToCam);\n' +
          ' vFDist=fDist;\n' +
          ' vCrownPx=aImp.z*uProj/max(fDist,1.0);\n' +
          ' vec3 fRight=normalize(vec3(fToCam.z,0.0,-fToCam.x)+vec3(0.0001));\n' +
          ' vRight=fRight;\n' +
          ' vFacing=normalize(vec3(fToCam.x,0.0,fToCam.z)+vec3(0.0001));\n' +
          /* azimuth view from the 4-view atlas */
          ' float fAng=atan(fToCam.x,fToCam.z)-aImp.w;\n' +
          ' float fView=floor(mod(fAng/1.5707963+0.5,4.0));\n' +
          ' vec2 fCellUv=vec2(mix(0.035,0.965,uv.x),mix(0.035,0.965,uv.y));\n' +
          ' vImpUv=vec2((fView+fCellUv.x)*0.25,' +
          ' 1.0-(aImp.x+1.0-fCellUv.y)*0.25);\n' +
          /* cylindrical billboard in instance-local space:
             instance scale is (w,h,w), so right offsets scale right */
          ' float fSway=sin(uWindTime*1.25+aImp.y*43.0)*0.014' +
          ' +sin(uWindTime*2.9+aImp.y*91.0)*0.006;\n' +
          ' transformed=vec3(fRight.x*(position.x+fSway*position.y*position.y),' +
          ' position.y,' +
          ' fRight.z*(position.x+fSway*position.y*position.y));\n' +
          ' vImpWorldPos=(instanceMatrix*vec4(transformed,1.0)).xyz;\n' +
          ' if(fDist<' + (NEAR_IN - 2).toFixed(1) +
          '||vCrownPx<uFarPx-1.6) transformed*=0.0;\n' +
          '#endif\n');
    sh.fragmentShader =
      'uniform sampler2D uNormalAtlas;\nuniform vec3 uSunDir;\n' +
      'uniform vec3 uMoodTint;\nuniform vec3 uFogColor;\nuniform float uFarPx;\n' +
      'varying vec2 vImpUv;\nvarying float vFDist;\n' +
      'varying float vCrownPx;\nvarying vec3 vRight;\n' +
      'varying vec3 vFacing;\nvarying vec3 vImpWorldPos;\n' + HASH_GLSL +
      sh.fragmentShader.replace('#include <map_fragment>',
        ' float fKeep=smoothstep(' + NEAR_IN.toFixed(1) + ',' +
        NEAR_OUT.toFixed(1) + ',vFDist)' +
        '*smoothstep(uFarPx-1.6,uFarPx+1.6,vCrownPx);\n' +
        ' if(fKeep<0.35) discard;\n' +
        ' vec4 fTex=texture2D(map,vImpUv);\n' +
        ' vec3 fN=texture2D(uNormalAtlas,vImpUv).rgb*2.0-1.0;\n' +
        ' vec3 fWorldN=normalize(vRight*fN.x+vec3(0.0,1.0,0.0)*fN.y' +
        '+vFacing*max(fN.z,0.0));\n' +
        ' vec3 fSunN=normalize(uSunDir);\n' +
        ' float fIsDay=smoothstep(-0.08,0.08,fSunN.y);\n' +
        ' float fLow=(1.0-smoothstep(0.06,0.58,fSunN.y))*fIsDay;\n' +
        ' float fSun=mix(0.46,0.68,fIsDay)+mix(0.68,0.56,1.0-fLow)*max(dot(fWorldN,fSunN),0.0);\n' +
        ' vec3 fVDir=normalize(vImpWorldPos-cameraPosition);\n' +
        ' float fBack=pow(clamp(dot(fVDir,fSunN),0.0,1.0),2.6);\n' +
        ' float fSide=clamp(1.0-abs(dot(fVDir,vec3(0.0,1.0,0.0))),0.0,1.0);\n' +
        ' vec3 fRimCol=mix(vec3(0.55,0.68,0.92),mix(vec3(0.56,0.64,0.38),vec3(1.08,0.84,0.50),fLow),fIsDay);\n' +
        ' diffuseColor*=fTex;\n' +
        ' diffuseColor.rgb*=fSun*uMoodTint;\n' +
        ' diffuseColor.rgb+=vec3(0.08,0.10,0.12)*mix(0.65,1.0,fIsDay);\n' +
        ' diffuseColor.rgb+=diffuseColor.rgb*fRimCol*(fBack*(0.65+0.65*fLow)+fSide*0.24);\n' +
        ' diffuseColor.rgb+=fRimCol*(fBack*0.14+fSide*0.04);\n' +
        ' float fFog=smoothstep(95.0,440.0,vFDist)*0.68;\n' +
        ' diffuseColor.rgb=mix(diffuseColor.rgb,uFogColor,fFog);\n');
  };
  impMat.customProgramCacheKey = function () { return 'forestImpostor5'; };

  /* impostors + far points split into 4 quadrants for frustum
     culling; shader band tests do the rest */
  var quadGeoBase = new THREE.PlaneGeometry(1, 1);
  quadGeoBase.translate(0, 0.5, 0);
  var impostorMeshes = [], farMeshes = [];

  var farMat = new THREE.ShaderMaterial({
    uniforms: { uProj: U.uProj, uFarPx: U.uFarPx,
      uFogColor: U.uFogColor, uFogNear: U.uFogNear,
      uFogFar: U.uFogFar, uSunDir: U.uSunDir },
    vertexShader:
      'attribute vec3 aCol;\nattribute vec2 aFar;\n' + /* crownW, seed */
      'uniform float uProj;\nuniform float uFarPx;\n' +
      'varying vec3 vCol;\nvarying float vPx;\nvarying float vDist;\n' +
      'void main(){\n' +
      ' vec4 wp=modelMatrix*vec4(position,1.0);\n' +
      ' float dist=distance(cameraPosition,wp.xyz);\n' +
      ' vDist=dist;\n' +
      ' float px=aFar.x*uProj/max(dist,1.0);\n' +
      ' vPx=px;\n' +
      ' vCol=aCol;\n' +
      ' vec4 mv=viewMatrix*wp;\n' +
      ' if(px>uFarPx+1.6||dist<40.0){mv=vec4(0.0,0.0,-10.0,1.0);}\n' +
      ' gl_Position=projectionMatrix*mv;\n' +
      ' gl_PointSize=clamp(px,1.0,9.0);\n' +
      '}\n',
    fragmentShader:
      'uniform vec3 uFogColor;\nuniform float uFogNear;\n' +
      'uniform float uFogFar;\nuniform float uFarPx;\n' +
      'varying vec3 vCol;\nvarying float vPx;\nvarying float vDist;\n' +
      'void main(){\n' +
      ' vec2 pc=gl_PointCoord-0.5;\n' +
      ' if(dot(pc,pc)>0.25) discard;\n' +
      ' if(vPx>uFarPx) discard;\n' +
      ' vec3 col=vCol*(1.08-gl_PointCoord.y*0.38);\n' +
      ' float fogK=smoothstep(uFogNear,uFogFar,vDist);\n' +
      ' col=mix(col,uFogColor,fogK);\n' +
      ' gl_FragColor=vec4(col,1.0);\n' +
      '}\n',
    transparent: false, depthWrite: true
  });

  var speciesCol = [[0.16, 0.30, 0.16], [0.13, 0.26, 0.15],
    [0.24, 0.40, 0.17], [0.34, 0.48, 0.20]];
  for (var q = 0; q < 4; q++) {
    var qx = q % 2 ? 1 : -1, qz = q < 2 ? -1 : 1;
    var sub2 = records.filter(function (rec) {
      return (rec.x >= 0 ? 1 : -1) === qx && (rec.z >= 0 ? 1 : -1) === qz;
    });
    if (!sub2.length) continue;
    /* impostor instances */
    var geo = quadGeoBase.clone();
    var aImp = new Float32Array(sub2.length * 4);
    var im2 = new THREE.InstancedMesh(geo, impMat, sub2.length);
    sub2.forEach(function (rec, i) {
      dummy.position.set(rec.x, rec.y - 0.65, rec.z);
      dummy.rotation.set(0, 0, 0);
      var iw = rec.w * 1.18;
      dummy.scale.set(iw, rec.h, iw);
      dummy.updateMatrix();
      im2.setMatrixAt(i, dummy.matrix);
      im2.setColorAt(i, tmpC.setRGB(rec.tint[0], rec.tint[1], rec.tint[2]));
      aImp[i * 4] = rec.sp; aImp[i * 4 + 1] = rec.seed;
      aImp[i * 4 + 2] = rec.w; aImp[i * 4 + 3] = rec.ry;
    });
    geo.setAttribute('aImp', new THREE.InstancedBufferAttribute(aImp, 4));
    im2.castShadow = false;
    im2.receiveShadow = false;
    im2.computeBoundingSphere();
    im2.name = 'forest-impostors-q' + q;
    scene.add(im2);
    impostorMeshes.push(im2);
    /* far points at crown centres */
    var pGeo = new THREE.BufferGeometry();
    var pPos = new Float32Array(sub2.length * 3);
    var pCol = new Float32Array(sub2.length * 3);
    var pFar = new Float32Array(sub2.length * 2);
    sub2.forEach(function (rec, i) {
      pPos[i * 3] = rec.x;
      pPos[i * 3 + 1] = rec.y + rec.h * 0.62;
      pPos[i * 3 + 2] = rec.z;
      var sc = speciesCol[rec.sp];
      pCol[i * 3] = sc[0] * rec.tint[0];
      pCol[i * 3 + 1] = sc[1] * rec.tint[1];
      pCol[i * 3 + 2] = sc[2] * rec.tint[2];
      pFar[i * 2] = rec.w; pFar[i * 2 + 1] = rec.seed;
    });
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aCol', new THREE.BufferAttribute(pCol, 3));
    pGeo.setAttribute('aFar', new THREE.BufferAttribute(pFar, 2));
    pGeo.computeBoundingSphere();
    var pts = new THREE.Points(pGeo, farMat);
    pts.name = 'forest-far-points-q' + q;
    pts.visible = IS_DESKTOP;
    scene.add(pts);
    farMeshes.push(pts);
  }

  /* ---------- GroveScape-inspired forest floor & atmosphere ----------
     Inspired by Bala (@Bala3dVerse) GroveScape V2.1 (Bluebell Wood,
     Mountain Trail, Ancient Oak Wood): NO Blender assets are imported —
     everything below is lightweight WebGL instanced geometry streamed in
     160 m tiles so RTX 3050 laptops and phones stay fast. */
  var FLOOR_TILE = 160;
  var FLOOR_RANGE = SOFTWARE_GL ? 55 : (IS_DESKTOP ? 120 : 60);
  var floorTiles = [];
  var floorCounts = { bluebells: 0, whiteFlowers: 0, trailGrass: 0,
    pebbles: 0, twigs: 0, moss: 0, leaves3D: 0 };

  function pushTiled(map, x, z, item) {
    var k = Math.floor(x / FLOOR_TILE) + ',' + Math.floor(z / FLOOR_TILE);
    (map[k] || (map[k] = [])).push(item);
  }
  function buildFloorTiles(map, geo, mat, kind, renderOrd, recvShadow) {
    var keys = Object.keys(map);
    keys.forEach(function (k) {
      var list = map[k];
      if (!list.length) return;
      var parts = k.split(',');
      var cx = (+parts[0] + 0.5) * FLOOR_TILE;
      var cz = (+parts[1] + 0.5) * FLOOR_TILE;
      var im = new THREE.InstancedMesh(geo, mat, list.length);
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        if (it.c) im.setColorAt(i, tmpC.setRGB(it.c[0], it.c[1], it.c[2]));
      }
      im.castShadow = false;
      im.receiveShadow = !!recvShadow;
      if (renderOrd) im.renderOrder = renderOrd;
      im.computeBoundingSphere();
      im.userData.forestTile = { x: cx, z: cz, kind: 'floor-' + kind, tile: FLOOR_TILE };
      im.visible = false;
      scene.add(im);
      floorTiles.push(im);
    });
  }
  function patchFloorWind(mat, amp, key) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uWindTime = U.uWindTime;
      sh.vertexShader = 'uniform float uWindTime;\n' +
        sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          '#ifdef USE_INSTANCING\n' +
          ' float fwPh=instanceMatrix[3][0]*0.31+instanceMatrix[3][2]*0.23;\n' +
          ' float fwH=max(position.y,0.0);\n' +
          ' float fwSway=sin(uWindTime*1.85+fwPh)+sin(uWindTime*3.1+fwPh*1.7)*0.35;\n' +
          ' transformed.x+=fwSway*fwH*fwH*' + amp.toFixed(3) + ';\n' +
          ' transformed.z+=cos(uWindTime*1.45+fwPh*1.2)*fwH*fwH*' + (amp * 0.65).toFixed(3) + ';\n' +
          '#endif\n');
    };
    mat.customProgramCacheKey = function () { return key; };
  }

  /* shared organic floor geometries (tapered blades, no boxy planes) */
  var bluebellGeo = mergeParts([
    /* drooping bluebell spike: slender stem + cluster of hanging bells + pointed leaves */
    { geo: new THREE.CylinderGeometry(0.011, 0.017, 0.42, 4), color: 0x3b6930, m: m4(0, 0.21, 0, 0, 1, 1, 1, 0.08) },
    { geo: new THREE.ConeGeometry(0.056, 0.11, 5), color: 0x5c68e8, m: m4(0.05, 0.40, 0, 0, 1, 1, 1, 2.7) },
    { geo: new THREE.ConeGeometry(0.05, 0.10, 5), color: 0x7058ec, m: m4(-0.04, 0.34, 0.04, 1.8, 1, 1, 1, 2.6) },
    { geo: new THREE.ConeGeometry(0.048, 0.095, 5), color: 0x4872ea, m: m4(0.03, 0.28, -0.05, 3.4, 1, 1, 1, 2.8) },
    { geo: new THREE.ConeGeometry(0.044, 0.085, 5), color: 0x8672f2, m: m4(-0.02, 0.45, -0.02, 0.9, 1, 1, 1, 2.5) },
    { geo: new THREE.ConeGeometry(0.036, 0.34, 3), color: 0x2f5e2c, m: m4(0.05, 0.15, 0.02, 0.6, 1.6, 1, 0.35, -0.35) },
    { geo: new THREE.ConeGeometry(0.034, 0.30, 3), color: 0x376930, m: m4(-0.05, 0.13, -0.02, 2.3, 1.6, 1, 0.35, 0.38) }
  ]);
  var whiteFlwGeo = mergeParts([
    { geo: new THREE.CylinderGeometry(0.01, 0.015, 0.34, 4), color: 0x466d32, m: m4(0, 0.17, 0) },
    { geo: new THREE.CylinderGeometry(0.11, 0.03, 0.05, 6), color: 0xf4f2e8, m: m4(0, 0.35, 0) },
    { geo: new THREE.CylinderGeometry(0.04, 0.04, 0.06, 5), color: 0xe6cf64, m: m4(0, 0.365, 0) }
  ]);
  /* fanned tuft of 6 pointed grass blades (organic Mountain Trail clump) */
  var trailGrassGeo = mergeParts([
    { geo: new THREE.ConeGeometry(0.038, 0.56, 3), color: 0x5c7a36, m: m4(0, 0.25, 0, 0.1, 1.4, 1, 0.32, 0.18) },
    { geo: new THREE.ConeGeometry(0.036, 0.50, 3), color: 0x6f8b3f, m: m4(0.06, 0.22, 0.03, 1.15, 1.35, 1, 0.32, -0.30) },
    { geo: new THREE.ConeGeometry(0.034, 0.46, 3), color: 0x7e9644, m: m4(-0.06, 0.20, -0.03, 2.25, 1.35, 1, 0.32, 0.34) },
    { geo: new THREE.ConeGeometry(0.032, 0.44, 3), color: 0x637e37, m: m4(0.02, 0.19, -0.06, 3.4, 1.25, 1, 0.32, -0.22) },
    { geo: new THREE.ConeGeometry(0.030, 0.40, 3), color: 0x899d4a, m: m4(-0.03, 0.17, 0.06, 4.6, 1.2, 1, 0.32, 0.28) },
    { geo: new THREE.ConeGeometry(0.032, 0.36, 3), color: 0x768f40, m: m4(0.08, 0.15, -0.02, 5.5, 1.25, 1, 0.32, -0.44) }
  ]);
  var pebbleGeo = new THREE.DodecahedronGeometry(0.15, 0);
  var twigGeo = new THREE.CylinderGeometry(0.015, 0.032, 1.0, 5);
  twigGeo.rotateZ(Math.PI / 2);
  var mossGeo = new THREE.SphereGeometry(0.55, 7, 5);
  mossGeo.scale(1.3, 0.24, 1.1);
  var leaf3DGeo = new THREE.ConeGeometry(0.09, 0.18, 3);
  leaf3DGeo.scale(0.85, 1, 0.18);
  leaf3DGeo.rotateX(-Math.PI / 2);

  var bluebellMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: THREE.DoubleSide });
  patchFloorWind(bluebellMat, 0.20, 'forestBluebellWind2');
  var whiteFlwMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.80, side: THREE.DoubleSide });
  patchFloorWind(whiteFlwMat, 0.16, 'forestWhiteFlwWind2');
  var trailGrassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
  patchFloorWind(trailGrassMat, 0.24, 'forestTrailGrassWind2');
  var pebbleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, flatShading: true });
  var twigMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, flatShading: true });
  var mossMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.98, flatShading: true });
  var leaf3DMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, side: THREE.DoubleSide });

  var bluebellMap = {}, whiteFlwMap = {}, trailGrassMap = {},
    pebbleMap = {}, twigMap = {}, mossMap = {}, leaf3DMap = {};
  var mistSpots = [];
  var shaftAnchors = [];
  var floorCap = SOFTWARE_GL ? 1400 : (IS_DESKTOP ? 4200 : 1200);

  /* 1) Under-canopy detail: Bluebells, moss cushions, fallen branches,
        and 3D fallen leaves/cones around forest trees (especially
        dense near core valley/spawn groves and Emerald Wilds) */
  for (var ri = 0; ri < records.length; ri++) {
    var rc = records[ri];
    var distCore = Math.hypot(rc.x, rc.z);
    var inShowcase = distCore < 220 || rc.district === 'Emerald Wilds' ||
      rc.district === 'Pinefall Highlands' || rc.mood === 'bluebell' || rc.mood === 'autumn';
    if (!inShowcase) continue;
    /* keep floor density higher in the core valley so spawn/trails feel handcrafted */
    var nearMul = distCore < 180 ? 1 : 0.45;
    if (SOFTWARE_GL && distCore > 140) continue;
    var mistTh = SOFTWARE_GL ? 0.18 : 0.45;
    if (rc.canopy > mistTh && mistSpots.length < 32 && frnd() < (distCore < 190 ? 0.28 : 0.09)) {
      mistSpots.push({ x: rc.x, y: rc.y + 0.6 + frnd() * 1.1, z: rc.z,
        s: 14 + frnd() * 14, ph: frnd() * 6.283, sp: 0.25 + frnd() * 0.45,
        mood: rc.mood });
    }
    if (rc.canopy > mistTh && shaftAnchors.length < 64 && frnd() < (distCore < 190 ? 0.30 : 0.08)) {
      shaftAnchors.push({ x: rc.x, y: rc.y + 0.2, z: rc.z, h: rc.h });
    }

    /* Bluebell Wood carpets under broadleaf/bluebell groves */
    if ((rc.mood === 'bluebell' || (rc.sp >= 2 && distCore < 170)) &&
        floorCounts.bluebells < floorCap && frnd() < 0.72 * nearMul) {
      var bbN = SOFTWARE_GL ? 3 : (distCore < 150 ? 6 : 3);
      for (var bi = 0; bi < bbN; bi++) {
        var ba = frnd() * 6.283, br = 1.2 + Math.pow(frnd(), 0.7) * Math.max(3.2, rc.w * 0.95);
        var bx = rc.x + Math.cos(ba) * br, bz = rc.z + Math.sin(ba) * br;
        if (window.designPathDist && window.designPathDist(bx, bz) < 2.2) continue;
        var bh = heightAt(bx, bz);
        if (bh < 0.35) continue;
        var bs = 0.78 + frnd() * 0.62;
        var blueShade = frnd();
        var bc = blueShade < 0.5 ? [0.92, 0.94, 1.18] :
          (blueShade < 0.85 ? [1.05, 0.88, 1.22] : [0.85, 1.0, 1.25]);
        pushTiled(bluebellMap, bx, bz, { x: bx, y: bh - 0.04, z: bz,
          rx: (frnd() - 0.5) * 0.14, ry: frnd() * 6.283, rz: (frnd() - 0.5) * 0.14,
          sx: bs, sy: bs * (0.88 + frnd() * 0.35), sz: bs, c: bc });
        floorCounts.bluebells++;
      }
    }

    /* Moss cushions hugging roots in Ancient Oak / lush groves (deep linear emerald, embedded) */
    if ((rc.mood === 'ancient' || rc.mood === 'bluebell' || rc.canopy > 0.52) &&
        floorCounts.moss < Math.round(floorCap * 0.32) && frnd() < 0.52 * nearMul) {
      var ma = frnd() * 6.283, mr = 0.7 + frnd() * 2.1;
      var mx = rc.x + Math.cos(ma) * mr, mz = rc.z + Math.sin(ma) * mr;
      var mh = heightAt(mx, mz);
      if (mh > 0.3) {
        var ms = 0.55 + frnd() * 0.85;
        var mTiltX = clamp((heightAt(mx, mz + 0.6) - heightAt(mx, mz - 0.6)) / 1.2, -0.45, 0.45);
        var mTiltZ = clamp(-(heightAt(mx + 0.6, mz) - heightAt(mx - 0.6, mz)) / 1.2, -0.45, 0.45);
        pushTiled(mossMap, mx, mz, { x: mx, y: mh - 0.045, z: mz,
          rx: mTiltX, ry: frnd() * 6.283, rz: mTiltZ,
          sx: ms, sy: ms * (0.7 + frnd() * 0.4), sz: ms,
          c: [0.05 + frnd() * 0.03, 0.12 + frnd() * 0.05, 0.03 + frnd() * 0.015] });
        floorCounts.moss++;
      }
    }

    /* Fallen branches & twigs on the forest floor */
    if (floorCounts.twigs < Math.round(floorCap * 0.4) && frnd() < 0.46 * nearMul) {
      var ta = frnd() * 6.283, tr = 1.4 + frnd() * 4.2;
      var tx = rc.x + Math.cos(ta) * tr, tz = rc.z + Math.sin(ta) * tr;
      var th3 = heightAt(tx, tz);
      if (th3 > 0.3) {
        var ts = 0.65 + frnd() * 1.15;
        var tTiltX = clamp((heightAt(tx, tz + 0.5) - heightAt(tx, tz - 0.5)), -0.35, 0.35);
        var tTiltZ = clamp(-(heightAt(tx + 0.5, tz) - heightAt(tx - 0.5, tz)), -0.35, 0.35);
        pushTiled(twigMap, tx, tz, { x: tx, y: th3 + 0.012, z: tz,
          rx: tTiltX + (frnd() - 0.5) * 0.06, ry: frnd() * 6.283, rz: tTiltZ + (frnd() - 0.5) * 0.06,
          sx: ts, sy: 0.7 + frnd() * 0.6, sz: 0.7 + frnd() * 0.6,
          c: [0.11 + frnd() * 0.05, 0.07 + frnd() * 0.03, 0.035 + frnd() * 0.02] });
        floorCounts.twigs++;
      }
    }

    /* 3D fallen leaves & pine needles/cones around trunks */
    if (floorCounts.leaves3D < Math.round(floorCap * 0.9) && frnd() < 0.65 * nearMul) {
      var ln = SOFTWARE_GL ? 2 : (distCore < 150 ? 4 : 2);
      for (var li = 0; li < ln; li++) {
        var la = frnd() * 6.283, lr = 0.9 + frnd() * 3.8;
        var lx = rc.x + Math.cos(la) * lr, lz = rc.z + Math.sin(la) * lr;
        var lh = heightAt(lx, lz);
        if (lh < 0.3) continue;
        var lc;
        if (rc.mood === 'autumn') {
          lc = frnd() < 0.5 ? [0.46, 0.14, 0.02] : [0.54, 0.28, 0.03];
        } else if (rc.sp < 2) {
          lc = [0.12 + frnd() * 0.04, 0.06 + frnd() * 0.03, 0.02 + frnd() * 0.015];
        } else {
          lc = frnd() < 0.45 ? [0.18, 0.11, 0.03] : [0.28, 0.14, 0.03];
        }
        var ls = 0.75 + frnd() * 0.85;
        pushTiled(leaf3DMap, lx, lz, { x: lx, y: lh + 0.018, z: lz,
          rx: (frnd() - 0.5) * 0.24, ry: frnd() * 6.283, rz: (frnd() - 0.5) * 0.24,
          sx: ls, sy: 1, sz: ls * (0.75 + frnd() * 0.4), c: lc });
        floorCounts.leaves3D++;
      }
    }
  }

  /* 2) Mountain Trail & Bluebell Trail shoulders: hug authored paths
        with clumped wild grass, white ground flowers, pebbles & twigs */
  var designPaths = (window.WORLD_DESIGN && window.WORLD_DESIGN.paths) || [];
  designPaths.forEach(function (dp) {
    if (dp.kind === 'street' || dp.kind === 'lane') return;
    var step = dp.kind === 'trail' || dp.kind === 'spur' ? 2.4 : 4.2;
    var shoulderBase = (dp.width || 3.0) * 0.5;
    for (var pi = 0; pi < dp.pts.length - 1; pi++) {
      var ax = dp.pts[pi][0], az = dp.pts[pi][1];
      var bx = dp.pts[pi + 1][0], bz = dp.pts[pi + 1][1];
      var segLen = Math.hypot(bx - ax, bz - az);
      var nx = -(bz - az) / (segLen || 1), nz = (bx - ax) / (segLen || 1);
      var steps = Math.max(1, Math.floor(segLen / step));
      for (var si = 0; si < steps; si++) {
        var f = (si + frnd()) / steps;
        var px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
        var onBridge = Math.abs(pz) < 3.4 && Math.abs(px - riverX(0)) < 17;
        if (onBridge) continue;
        [-1, 1].forEach(function (side) {
          /* trail pebbles & small stones embedded right along the dirt edge */
          if (floorCounts.pebbles < Math.round(floorCap * 0.55) && frnd() < (SOFTWARE_GL ? 0.35 : 0.72)) {
            var po = shoulderBase * (0.55 + frnd() * 0.75) * side;
            var pbx = px + nx * po + (frnd() - 0.5) * 0.5;
            var pbz = pz + nz * po + (frnd() - 0.5) * 0.5;
            var pbh = heightAt(pbx, pbz);
            if (pbh > 0.35) {
              var ps = 0.45 + frnd() * 0.85;
              var gr = 0.16 + frnd() * 0.14;
              pushTiled(pebbleMap, pbx, pbz, { x: pbx, y: pbh - ps * 0.015, z: pbz,
                rx: frnd() * 3, ry: frnd() * 6.283, rz: frnd() * 3,
                sx: ps * (0.85 + frnd() * 0.45), sy: ps * 0.42, sz: ps * (0.8 + frnd() * 0.45),
                c: [gr * 1.12, gr * 1.03, gr * 0.88] });
              floorCounts.pebbles++;
            }
          }
          /* clumped wild grass tufts hugging the trail bank (Mountain Trail feel) */
          if (floorCounts.trailGrass < floorCap && frnd() < (SOFTWARE_GL ? 0.4 : 0.85)) {
            var go = (shoulderBase + 0.35 + frnd() * 3.0) * side;
            var gx2 = px + nx * go + (frnd() - 0.5) * 0.7;
            var gz2 = pz + nz * go + (frnd() - 0.5) * 0.7;
            var gh2 = heightAt(gx2, gz2);
            if (gh2 > 0.35) {
              var gs = 0.75 + frnd() * 0.95;
              var dryK = frnd() > 0.68 ? 1 : 0;
              var gc = dryK ? [0.95, 0.90, 0.58] : [0.76 + frnd() * 0.2, 0.96, 0.64 + frnd() * 0.14];
              pushTiled(trailGrassMap, gx2, gz2, { x: gx2, y: gh2 - 0.04, z: gz2,
                rx: (frnd() - 0.5) * 0.16, ry: frnd() * 6.283, rz: (frnd() - 0.5) * 0.16,
                sx: gs, sy: gs * (0.8 + frnd() * 0.45), sz: gs, c: gc });
              floorCounts.trailGrass++;
            }
          }
          /* small white woodland flowers (cow-parsley / trail daisies) */
          if (floorCounts.whiteFlowers < Math.round(floorCap * 0.38) && frnd() < (SOFTWARE_GL ? 0.16 : 0.36)) {
            var wo = (shoulderBase + 0.9 + frnd() * 3.4) * side;
            var wx = px + nx * wo + (frnd() - 0.5) * 0.7;
            var wz = pz + nz * wo + (frnd() - 0.5) * 0.7;
            var wh = heightAt(wx, wz);
            if (wh > 0.4) {
              var ws = 0.7 + frnd() * 0.65;
              pushTiled(whiteFlwMap, wx, wz, { x: wx, y: wh - 0.02, z: wz,
                ry: frnd() * 6.283, sx: ws, sy: ws * (0.85 + frnd() * 0.4), sz: ws,
                c: [1, 0.99, 0.94] });
              floorCounts.whiteFlowers++;
            }
          }
          /* bluebell clumps flanking the Lake Trail & Spawn woods edge */
          if (dp.name && (dp.name.indexOf('Lake trail') >= 0 || dp.name.indexOf('Main road') >= 0) &&
              floorCounts.bluebells < floorCap && frnd() < (SOFTWARE_GL ? 0.14 : 0.32)) {
            var bo = (shoulderBase + 1.8 + frnd() * 4.5) * side;
            var bbx = px + nx * bo + (frnd() - 0.5) * 0.9;
            var bbz = pz + nz * bo + (frnd() - 0.5) * 0.9;
            var bbh = heightAt(bbx, bbz);
            if (bbh > 0.45 && Math.hypot(bbx, bbz - 58) > 12) {
              var bbs = 0.85 + frnd() * 0.65;
              pushTiled(bluebellMap, bbx, bbz, { x: bbx, y: bbh - 0.02, z: bbz,
                rx: (frnd() - 0.5) * 0.14, ry: frnd() * 6.283, rz: (frnd() - 0.5) * 0.14,
                sx: bbs, sy: bbs * (0.9 + frnd() * 0.3), sz: bbs,
                c: frnd() < 0.6 ? [0.92, 0.94, 1.2] : [1.06, 0.88, 1.24] });
              floorCounts.bluebells++;
            }
          }
        });
      }
    }
  });

  buildFloorTiles(bluebellMap, bluebellGeo, bluebellMat, 'bluebells', 0, true);
  buildFloorTiles(whiteFlwMap, whiteFlwGeo, whiteFlwMat, 'whiteFlowers', 0, true);
  buildFloorTiles(trailGrassMap, trailGrassGeo, trailGrassMat, 'trailGrass', 0, true);
  buildFloorTiles(pebbleMap, pebbleGeo, pebbleMat, 'pebbles', 0, true);
  buildFloorTiles(twigMap, twigGeo, twigMat, 'twigs', 0, true);
  buildFloorTiles(mossMap, mossGeo, mossMat, 'moss', 0, true);
  buildFloorTiles(leaf3DMap, leaf3DGeo, leaf3DMat, 'leaves3D', 1, true);

  /* 3) Ancient Oak low-lying drifting forest ground mist (1 draw call!) */
  var mistTex = (function () {
    var cv = document.createElement('canvas'); cv.width = cv.height = 128;
    var g = cv.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(226,236,228,0.52)');
    gr.addColorStop(0.5, 'rgba(210,224,218,0.22)');
    gr.addColorStop(1, 'rgba(210,224,218,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(cv);
  })();
  var groundMistGeo = new THREE.PlaneGeometry(1, 1);
  groundMistGeo.rotateX(-Math.PI / 2);
  var _mistWarm = new THREE.Color(0xffdfa0);
  var groundMistMat = new THREE.MeshBasicMaterial({ map: mistTex,
    transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide });
  var groundMistMesh = mistSpots.length ?
    new THREE.InstancedMesh(groundMistGeo, groundMistMat, mistSpots.length) : null;
  if (groundMistMesh) {
    groundMistMesh.renderOrder = 2;
    groundMistMesh.frustumCulled = false;
    groundMistMesh.name = 'forest-ground-mist';
    scene.add(groundMistMesh);
  }

  /* 4) GroveScape-style dappled sunlight shafts between trees (1 draw call!) */
  var shaftTex = (function () {
    var cv = document.createElement('canvas'); cv.width = 96; cv.height = 192;
    var g = cv.getContext('2d');
    var lg = g.createLinearGradient(0, 0, 0, 192);
    lg.addColorStop(0, 'rgba(255,246,214,0)');
    lg.addColorStop(0.22, 'rgba(255,244,202,0.44)');
    lg.addColorStop(0.72, 'rgba(255,236,184,0.20)');
    lg.addColorStop(1, 'rgba(255,230,170,0)');
    g.fillStyle = lg; g.fillRect(0, 0, 96, 192);
    /* dappled leaf-gap streaks so rays feel like sunlight filtering through branches */
    g.globalCompositeOperation = 'destination-in';
    var hg = g.createLinearGradient(0, 0, 96, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.18, 'rgba(0,0,0,0.88)');
    hg.addColorStop(0.32, 'rgba(0,0,0,0.22)');
    hg.addColorStop(0.50, 'rgba(0,0,0,1)');
    hg.addColorStop(0.68, 'rgba(0,0,0,0.26)');
    hg.addColorStop(0.82, 'rgba(0,0,0,0.84)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg; g.fillRect(0, 0, 96, 192);
    return new THREE.CanvasTexture(cv);
  })();
  var shaftGeo = new THREE.CylinderGeometry(0.18, 0.95, 1, 10, 1, true);
  shaftGeo.translate(0, 0.5, 0);
  var shaftMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffdf9e) },
      uOpacity: { value: 0.28 },
      uTime: { value: 0 }
    },
    vertexShader: [
      'varying vec2 vUv; varying vec3 vN; varying vec3 vVP; varying float vSeed;',
      'void main() {',
      '  vUv = uv;',
      '  vec4 wPos = instanceMatrix * vec4(position, 1.0);',
      '  vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);',
      '  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);',
      '  vec4 mv = modelViewMatrix * wPos;',
      '  vVP = -mv.xyz;',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uColor; uniform float uOpacity; uniform float uTime;',
      'varying vec2 vUv; varying vec3 vN; varying vec3 vVP; varying float vSeed;',
      'void main() {',
      '  float edge = pow(abs(dot(normalize(vN), normalize(vVP))), 2.0);',
      '  float lenFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));',
      '  float streak = 0.70 + 0.30 * sin(vUv.x * 25.13 + uTime * 0.45 + vSeed * 6.28);',
      '  float a = edge * lenFade * streak * uOpacity;',
      '  a *= smoothstep(6.0, 18.0, length(vVP));',
      '  if (a < 0.002) discard;',
      '  gl_FragColor = vec4(uColor, a);',
      '}'
    ].join('\n'),
    transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  var shaftPoolN = SOFTWARE_GL ? 0 : Math.min(IS_DESKTOP ? 34 : 22, shaftAnchors.length);
  var shaftMesh = shaftPoolN ?
    new THREE.InstancedMesh(shaftGeo, shaftMat, shaftPoolN) : null;
  if (shaftMesh) {
    shaftMesh.renderOrder = 3;
    shaftMesh.frustumCulled = false;
    shaftMesh.name = 'forest-light-shafts';
    scene.add(shaftMesh);
  }
  var _shaftQ = new THREE.Quaternion();
  var _shaftUp = new THREE.Vector3(0, 1, 0);
  var _shaftDir = new THREE.Vector3();
  var _camFwdS = new THREE.Vector3();

  /* ---------- live forest mood presets (GroveScape-inspired) ---------- */
  var FOREST_PRESETS = {
    default:  { tint: [1.0, 1.0, 1.0], mist: 1.0, shafts: 1.0, label: 'Natural Twin Worlds' },
    bluebell: { tint: [0.92, 1.08, 0.96], mist: 0.85, shafts: 1.15, label: 'Bluebell Wood' },
    ancient:  { tint: [0.84, 0.94, 0.82], mist: 1.85, shafts: 1.45, label: 'Ancient Oak Wood' },
    autumn:   { tint: [1.26, 0.86, 0.54], mist: 0.95, shafts: 1.35, label: 'Autumn Wood' },
    mountain: { tint: [1.04, 1.02, 0.90], mist: 0.65, shafts: 1.1, label: 'Mountain Trail' },
    winter:   { tint: [1.14, 1.18, 1.28], mist: 1.5, shafts: 0.9, label: 'Winter Pine' }
  };
  var activeMood = 'default';
  window.setForestMood = function (name) {
    var p = FOREST_PRESETS[name] || FOREST_PRESETS.default;
    activeMood = FOREST_PRESETS[name] ? name : 'default';
    U.uMoodTint.value.setRGB(p.tint[0], p.tint[1], p.tint[2]);
    U.uMistBoost.value = p.mist;
    U.uShaftBoost.value = p.shafts;
    window.__forestMood = activeMood;
    if (typeof toast === 'function') toast('Forest Mood: ' + p.label, 'GroveScape-inspired preset');
    return activeMood;
  };
  window.__forestPresets = Object.keys(FOREST_PRESETS);
  window.__forestMood = activeMood;

  /* ---------- trunk collision (own hash, near gameplay only) ---- */
  var colHash = {};
  records.forEach(function (rec) {
    var k = Math.floor(rec.x / 10) + ',' + Math.floor(rec.z / 10);
    (colHash[k] || (colHash[k] = []))
      .push({ x: rec.x, z: rec.z, r: 0.45, __forest: true });
  });
  window.__forestCollidersNear = function (x, z, out) {
    var cx = Math.floor(x / 10), cz = Math.floor(z / 10);
    for (var ix = cx - 1; ix <= cx + 1; ix++)
      for (var iz = cz - 1; iz <= cz + 1; iz++) {
        var cell = colHash[ix + ',' + iz];
        if (cell) for (var i = 0; i < cell.length; i++) out.push(cell[i]);
      }
    return out;
  };

  /* ---------- stats + per-frame update ---------- */
  var stats = {
    total: records.length, bySpecies: bySpecies, byDistrict: byDistrict,
    spacingM: spacing, buildMs: 0,
    bands: { near: 0, mid: 0, far: 0 },
    thresholds: { nearM: 50, dissolveM: [NEAR_IN, NEAR_OUT], farPx: 6 },
    draws: { nearTiles: 0, impostor: impostorMeshes.length,
      far: farMeshes.length, canopyTiles: 0, floorTiles: 0, total: 0 },
    floor: floorCounts,
    mistCount: mistSpots.length,
    shaftCount: shaftPoolN,
    atlas: '1024x1024 colour + 1024x1024 pseudo-normal (procedural)',
    technique: 'WebGL SmartImposter distance bands + GroveScape-inspired floor/mist/shafts'
  };
  window.__forestStats = stats;
  window.__forestRecords = records;

  var lastTileUpdate = 0, lastBandUpdate = 0, lastShaftUpdate = 0;
  var forestWarmed = false;
  function warmForestShaders() {
    if (forestWarmed || typeof renderer === 'undefined' || !renderer.compile) return;
    forestWarmed = true;
    try {
      /* Frame-paced PSO/shader pre-warm: compile 1 forest material per frame
         so startup & first steps into the woods never hitch the GPU. */
      var samples = [nearTiles[0], canopyTiles[0], impostorMeshes[0]];
      var fSeen = {};
      for (var wi = 0; wi < floorTiles.length; wi++) {
        var fm = floorTiles[wi];
        var fk = fm.userData.forestTile && fm.userData.forestTile.kind;
        if (fk && !fSeen[fk]) { fSeen[fk] = true; samples.push(fm); }
      }
      var warmScene = new THREE.Scene();
      warmScene.fog = scene.fog;
      var q = samples.filter(Boolean), qi = 0;
      function warmNext() {
        if (qi >= q.length) return;
        var sm = q[qi++];
        var prevP = sm.parent, prevV = sm.visible;
        try {
          sm.visible = true;
          warmScene.add(sm);
          if (renderer.compileAsync) {
            renderer.compileAsync(warmScene, camera).catch(function () {});
          } else {
            renderer.compile(warmScene, camera);
          }
          warmScene.remove(sm);
        } catch (e) {}
        sm.visible = prevV;
        if (prevP) prevP.add(sm);
        if (qi < q.length) requestAnimationFrame(function () { setTimeout(warmNext, 45); });
      }
      requestAnimationFrame(warmNext);
    } catch (e) { /* keep gameplay safe on unusual GL drivers */ }
  }
  window.__warmForestShaders = warmForestShaders;
  setTimeout(warmForestShaders, 900);

  var lastMistUpdate = -999;
  window.updateForest = function (nowMs) {
    if (!forestWarmed && typeof started !== 'undefined' && started) warmForestShaders();
    /* projected-size uniform from the real drawing buffer */
    var dbH = renderer.domElement.height || innerHeight;
    U.uProj.value = dbH / (2 * Math.tan(camera.fov * Math.PI / 360));
    if (typeof sunDir !== 'undefined') U.uSunDir.value.copy(sunDir);
    if (scene.fog) {
      U.uFogColor.value.copy(scene.fog.color);
      U.uFogNear.value = scene.fog.near;
      U.uFogFar.value = scene.fog.far;
    }
    var gov = window.__drawScale || 1;
    /* governor pressure: hand to points earlier, shrink canopy */
    U.uFarPx.value = 6 / Math.max(gov, 0.45);
    stats.thresholds.farPx = +U.uFarPx.value.toFixed(1);
    var tSec = (nowMs || 0) * 0.001;
    var dayK = typeof dayFactor !== 'undefined' ? dayFactor : 1;
    var duskK = typeof goldenFactor !== 'undefined' ? goldenFactor : 0;
    U.uGoldenBoost.value = duskK;

    /* Update GPU sun-opposite dappled canopy shadow projection (0 CPU rebuild cost) */
    if (typeof sunDir !== 'undefined') {
      var lDir = (sunDir.y > -0.04 || typeof moonDir === 'undefined') ? sunDir : moonDir;
      var hLen = Math.hypot(lDir.x, lDir.z);
      if (hLen > 0.001) {
        U.uShadowDir.value.set(-lDir.x / hLen, -lDir.z / hLen);
      } else {
        U.uShadowDir.value.set(0, 0);
      }
      U.uShadowLen.value = clamp(hLen / Math.max(0.22, lDir.y), 0.2, 3.2);
      var wOver = (typeof weatherState !== 'undefined' && (weatherState.active === 'storm' || weatherState.active === 'rain')) ? 0.55 :
        ((typeof weatherState !== 'undefined' && weatherState.active === 'cloudy') ? 0.72 : 1.0);
      canopyMat.opacity = (sunDir.y > -0.04 ? lerp(0.18, 0.68, dayK) : 0.16) * wOver;
    }

    /* animate drifting low-lying forest ground mist (throttled to ~18 Hz) */
    if (groundMistMesh) {
      var mistOp = clamp((0.12 + duskK * 0.26 + (1 - dayK) * 0.05) * U.uMistBoost.value, 0, 0.42);
      if (IS_PHONE) {
        var _mp = (typeof P !== 'undefined' && P && P.pos) ? P.pos : camera.position;
        var nearWaterM = (typeof riverX === 'function' && Math.abs(_mp.x - riverX(_mp.z)) < 26) ||
          Math.hypot(_mp.x + 12, _mp.z - 108) < 55 || heightAt(_mp.x, _mp.z) < 1.2;
        var isDawnM = (typeof timeHours === 'number' && timeHours >= 5 && timeHours <= 8.6);
        var isRainM = (typeof weatherState !== 'undefined' && /rain|storm|fog/i.test(weatherState.active || ''));
        if (!nearWaterM && !isDawnM && !isRainM) mistOp = 0;
      }
      groundMistMat.opacity = mistOp;
      if (scene.fog) {
        groundMistMat.color.copy(scene.fog.color).lerp(_mistWarm, duskK * 0.45);
      }
      groundMistMesh.visible = mistOp > 0.015;
      if (groundMistMesh.visible && nowMs - lastMistUpdate >= (IS_DESKTOP ? 55 : 140)) {
        lastMistUpdate = nowMs;
        for (var mi = 0; mi < mistSpots.length; mi++) {
          var ms = mistSpots[mi];
          dummy.position.set(
            ms.x + Math.sin(tSec * 0.14 * ms.sp + ms.ph) * 4.5,
            ms.y + Math.sin(tSec * 0.25 + ms.ph) * 0.25,
            ms.z + Math.cos(tSec * 0.11 * ms.sp + ms.ph) * 3.8);
          dummy.rotation.set(0, ms.ph + tSec * 0.03, 0);
          dummy.scale.set(ms.s, 1, ms.s * 0.85);
          dummy.updateMatrix();
          groundMistMesh.setMatrixAt(mi, dummy.matrix);
        }
        groundMistMesh.instanceMatrix.needsUpdate = true;
      }
    }

    /* update sun/moon-angle light shafts in nearby groves (throttled to ~11 Hz) */
    if (shaftMesh && typeof sunDir !== 'undefined') {
      var isSunS = sunDir.y > 0.04;
      var rayLD = isSunS ? sunDir : (typeof moonDir !== 'undefined' ? moonDir : sunDir);
      var lowSun = clamp(1 - Math.abs(rayLD.y - 0.24) / 0.72, 0.42, 1);
      var shaftOp = (isSunS ? Math.max(0.45, dayK) * lowSun * 0.54 : 0.42 * lowSun) * U.uShaftBoost.value;
      var ce = camera.matrixWorld.elements;
      var toward = Math.max(0, -(ce[8] * rayLD.x + ce[10] * rayLD.z));
      if (IS_PHONE) shaftOp *= 0.10 + 0.40 * toward * toward;
      shaftMat.uniforms.uOpacity.value = shaftOp;
      shaftMat.uniforms.uTime.value = tSec;
      if (isSunS && typeof sun !== 'undefined') shaftMat.uniforms.uColor.value.copy(sun.color);
      else shaftMat.uniforms.uColor.value.setHex(0x9bc4ff);
      shaftMesh.visible = shaftOp > 0.015 && rayLD.y > 0.04;
      if (shaftMesh.visible && nowMs - lastShaftUpdate >= 90) {
        lastShaftUpdate = nowMs;
        _shaftDir.copy(rayLD).normalize();
        _shaftQ.setFromUnitVectors(_shaftUp, _shaftDir);
        var cxS = camera.position.x, czS = camera.position.z;
        camera.getWorldDirection(_camFwdS);
        var fxl = _camFwdS.x, fzl = _camFwdS.z, fl = Math.hypot(fxl, fzl) || 1;
        fxl /= fl; fzl /= fl;
        /* Pick nearest shaft anchors inside camera view cone first */
        var picked = 0;
        for (var pass = 0; pass < 2 && picked < shaftPoolN; pass++) {
          for (var si = 0; si < shaftAnchors.length && picked < shaftPoolN; si++) {
            var sa = shaftAnchors[si];
            var sdx = sa.x - cxS, sdz = sa.z - czS;
            var sd = Math.hypot(sdx, sdz);
            if (sd > 140 || sd < 2) continue;
            var inFront = (sdx * fxl + sdz * fzl) / sd > -0.05;
            if ((pass === 0) !== inFront) continue;
            var shimmer = 0.84 + 0.16 * Math.sin(tSec * 0.85 + si * 1.9);
            var driftX = Math.sin(tSec * 0.65 + si * 1.3) * 0.9;
            var driftZ = Math.cos(tSec * 0.55 + si * 2.1) * 0.7;
            var coneW = 4.6 * shimmer;
            dummy.position.set(sa.x + driftX, sa.y, sa.z + driftZ);
            dummy.quaternion.copy(_shaftQ);
            dummy.scale.set(coneW, Math.max(22, sa.h * 2.05), coneW);
            dummy.updateMatrix();
            shaftMesh.setMatrixAt(picked++, dummy.matrix);
          }
        }
        for (var rem = picked; rem < shaftPoolN; rem++) {
          dummy.scale.set(0, 0, 0); dummy.updateMatrix();
          shaftMesh.setMatrixAt(rem, dummy.matrix);
        }
        shaftMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (nowMs - lastTileUpdate < 110) return;
    lastTileUpdate = nowMs;
    var cx = camera.position.x, cz = camera.position.z;
    camera.getWorldDirection(_camFwdS);
    var cfx = _camFwdS.x, cfz = _camFwdS.z, cfl = Math.hypot(cfx, cfz) || 1;
    cfx /= cfl; cfz /= cfl;
    var isStarted = typeof started !== 'undefined' && started;
    var canopyRange = isStarted ? (IS_DESKTOP ? 420 : 195) * gov : 0;
    var floorRange = isStarted ? (IS_DESKTOP ? FLOOR_RANGE : Math.min(FLOOR_RANGE, 110)) * gov : Math.min(85, FLOOR_RANGE);
    farMeshes.forEach(function (m) { m.visible = isStarted && IS_DESKTOP; });
    /* View-cone priority streaming: only what you see loads first & quickly! */
    var maxReveal = (isStarted && !IS_DESKTOP) ? 3 : (isStarted ? 5 : 99);
    var toShow = [];
    var nearVis = 0, canopyVis = 0, floorVis = 0, i, m, t, d, tx, tz, tdist, tdot, prio;
    for (i = 0; i < nearTiles.length; i++) {
      m = nearTiles[i]; t = m.userData.forestTile;
      tx = t.x - cx; tz = t.z - cz; tdist = Math.hypot(tx, tz) || 1;
      tdot = (tx * cfx + tz * cfz) / tdist;
      d = tdist - TILE * 0.71;
      if (d < NEAR_OUT + 10 && (IS_DESKTOP || d < 32 || tdot > -0.25)) {
        if (m.visible) nearVis++;
        else toShow.push({ m: m, prio: d - (tdot > 0.15 ? 200 : 0), kind: 'near' });
      } else {
        m.visible = false;
      }
    }
    for (i = 0; i < canopyTiles.length; i++) {
      m = canopyTiles[i]; t = m.userData.forestTile;
      tx = t.x - cx; tz = t.z - cz; tdist = Math.hypot(tx, tz) || 1;
      tdot = (tx * cfx + tz * cfz) / tdist;
      d = tdist - (t.tile || TILE) * 0.71;
      if (d < canopyRange && (IS_DESKTOP || d < 40 || tdot > -0.25)) {
        if (m.visible) canopyVis++;
        else toShow.push({ m: m, prio: d - (tdot > 0.15 ? 160 : 0), kind: 'canopy' });
      } else {
        m.visible = false;
      }
    }
    for (i = 0; i < floorTiles.length; i++) {
      m = floorTiles[i]; t = m.userData.forestTile;
      tx = t.x - cx; tz = t.z - cz; tdist = Math.hypot(tx, tz) || 1;
      tdot = (tx * cfx + tz * cfz) / tdist;
      d = tdist - (t.tile || FLOOR_TILE) * 0.71;
      if (d < floorRange && (IS_DESKTOP || d < 28 || tdot > -0.2)) {
        if (m.visible) floorVis++;
        else toShow.push({ m: m, prio: d - (tdot > 0.15 ? 140 : 0), kind: 'floor' });
      } else {
        m.visible = false;
      }
    }
    if (toShow.length > 1) toShow.sort(function (a, b) { return a.prio - b.prio; });
    for (i = 0; i < toShow.length && i < maxReveal; i++) {
      toShow[i].m.visible = true;
      if (toShow[i].kind === 'near') nearVis++;
      else if (toShow[i].kind === 'canopy') canopyVis++;
      else floorVis++;
    }
    stats.draws.nearTiles = nearVis;
    stats.draws.canopyTiles = canopyVis;
    stats.draws.floorTiles = floorVis;
    stats.draws.total = nearVis + canopyVis + floorVis +
      impostorMeshes.length + (isStarted ? farMeshes.length : 0) +
      (groundMistMesh && groundMistMesh.visible ? 1 : 0) +
      (shaftMesh && shaftMesh.visible ? 1 : 0);
    if (forestGLBReady && nowMs - lastGLBSwapMs >= 500) {
      lastGLBSwapMs = nowMs;
      updateForestGLBSwap(cx, cz);
    }
    if (window.__forestDebug && nowMs - lastBandUpdate > 600) {
      lastBandUpdate = nowMs;
      var near = 0, mid = 0, far = 0;
      var proj = U.uProj.value, farPx = U.uFarPx.value;
      var cy = camera.position.y;
      for (i = 0; i < records.length; i++) {
        var rec = records[i];
        var dx = rec.x - cx, dy = rec.y - cy, dz = rec.z - cz;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 50) near++;
        else if (rec.w * proj / Math.max(dist, 1) >= farPx) mid++;
        else far++;
      }
      stats.bands.near = near; stats.bands.mid = mid; stats.bands.far = far;
    }
  };
  /* ---------- Nearby GLB tree LOD swapper (preallocated InstancedMesh) ---------- */
  var forestGLBReady = false, forestGLBCap = IS_DESKTOP ? 40 : 14, lastGLBSwapMs = -999;
  var forestGLBPools = [null, null, null, null]; /* sp 0..3 -> {geoH, bodyIMs[], shadowIMs[]} */
  var forestSwappedSet = new Set();
  var _swapDummy = new THREE.Object3D();
  var _swapDirtyIMs = new Set();
  function _buildSpeciesPool(tpl) {
    if (!tpl) return null;
    var bbox = new THREE.Box3().setFromObject(tpl);
    var geoH = Math.max(1, bbox.max.y - bbox.min.y);
    var bodyIMs = [], shadowIMs = [];
    tpl.traverse(function (src) {
      if (!src.isMesh) return;
      var geo = src.geometry;
      var groups = geo.groups && geo.groups.length ? geo.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
      groups.forEach(function (gr) {
        var mat = Array.isArray(src.material) ? src.material[gr.materialIndex] : src.material;
        if (!mat) return;
        var isLeaf = mat.alphaTest > 0 || /leaf|leaves|canopy|needle|maple|willow|cherry|card/i.test(mat.name || '');
        if (mat.map) {
          mat.map.generateMipmaps = true;
          mat.map.minFilter = THREE.LinearMipmapLinearFilter;
          mat.map.magFilter = THREE.LinearFilter;
          mat.map.anisotropy = Math.min(4, MAX_ANISO || 4);
          mat.map.needsUpdate = true;
        }
        var depthMat = null;
        if (isLeaf && mat.map) {
          mat.alphaTest = Math.max(mat.alphaTest || 0, 0.34);
          mat.side = THREE.DoubleSide;
          depthMat = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: mat.alphaTest
          });
        }
        var gUse = geo;
        if (gr.count !== Infinity) { gUse = geo.clone(); gUse.setDrawRange(gr.start, gr.count); }
        var bIM = new THREE.InstancedMesh(gUse, mat, forestGLBCap);
        bIM.count = 0; bIM.castShadow = false; bIM.receiveShadow = true;
        bIM.frustumCulled = false; bIM.name = 'forest-glb-body';
        scene.add(bIM); bodyIMs.push(bIM);
        var sIM = new THREE.InstancedMesh(gUse, mat, 6);
        sIM.count = 0; sIM.castShadow = !SOFTWARE_GL; sIM.receiveShadow = true;
        sIM.frustumCulled = false; sIM.name = 'forest-glb-shadow';
        if (depthMat) sIM.customDepthMaterial = depthMat;
        scene.add(sIM); shadowIMs.push(sIM);
      });
    });
    return { geoH: geoH, minY: isFinite(bbox.min.y) ? bbox.min.y : 0, bodyIMs: bodyIMs, shadowIMs: shadowIMs };
  }
  function updateForestGLBSwap(cx, cz) {
    var KEEP_D2 = 40 * 40, ADD_D2 = 35 * 35;
    var cands = [];
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (!forestGLBPools[r.sp] || !r._nearIM) continue;
      var dx = r.x - cx, dz = r.z - cz, d2 = dx * dx + dz * dz;
      var lim = forestSwappedSet.has(r) ? KEEP_D2 : ADD_D2;
      if (d2 <= lim) cands.push({ rec: r, d2: d2 });
    }
    if (cands.length > 1) cands.sort(function (a, b) { return a.d2 - b.d2; });
    if (cands.length > forestGLBCap) cands.length = forestGLBCap;
    var nextSet = new Set();
    for (i = 0; i < cands.length; i++) nextSet.add(cands[i].rec);
    _swapDirtyIMs.clear();
    /* Restore procedural trees leaving hysteresis range */
    forestSwappedSet.forEach(function (r) {
      if (!nextSet.has(r) && r._nearIM) {
        _swapDummy.position.set(r.x, r.y, r.z);
        _swapDummy.rotation.set(0, r.ry, 0);
        _swapDummy.scale.set(r.w / 0.6, r.h, r.w / 0.6);
        _swapDummy.updateMatrix();
        r._nearIM.setMatrixAt(r._nearIdx, _swapDummy.matrix);
        _swapDirtyIMs.add(r._nearIM);
      }
    });
    /* Hide newly swapped procedural slots */
    nextSet.forEach(function (r) {
      if (!forestSwappedSet.has(r) && r._nearIM) {
        _swapDummy.position.set(r.x, r.y - 50, r.z);
        _swapDummy.rotation.set(0, 0, 0);
        _swapDummy.scale.set(0, 0, 0);
        _swapDummy.updateMatrix();
        r._nearIM.setMatrixAt(r._nearIdx, _swapDummy.matrix);
        _swapDirtyIMs.add(r._nearIM);
      }
    });
    _swapDirtyIMs.forEach(function (im) { im.instanceMatrix.needsUpdate = true; });
    forestSwappedSet = nextSet;
    for (var sp = 0; sp < 4; sp++) {
      var p = forestGLBPools[sp]; if (!p) continue;
      for (var bi = 0; bi < p.bodyIMs.length; bi++) p.bodyIMs[bi].count = 0;
      for (var si = 0; si < p.shadowIMs.length; si++) p.shadowIMs[si].count = 0;
    }
    var shadowBudget = 6;
    for (i = 0; i < cands.length; i++) {
      var rc = cands[i].rec, pool = forestGLBPools[rc.sp];
      var sc = rc.h / pool.geoH;
      _swapDummy.position.set(rc.x, rc.y - pool.minY * sc - 0.12, rc.z);
      _swapDummy.rotation.set(0, rc.ry, 0);
      _swapDummy.scale.set(sc, sc, sc);
      _swapDummy.updateMatrix();
      var useShadow = shadowBudget > 0;
      if (useShadow) shadowBudget--;
      var arr = useShadow ? pool.shadowIMs : pool.bodyIMs;
      for (var ai = 0; ai < arr.length; ai++) {
        var im2 = arr[ai];
        im2.setMatrixAt(im2.count, _swapDummy.matrix);
        im2.count++;
      }
    }
    for (sp = 0; sp < 4; sp++) {
      p = forestGLBPools[sp]; if (!p) continue;
      for (bi = 0; bi < p.bodyIMs.length; bi++) {
        p.bodyIMs[bi].visible = p.bodyIMs[bi].count > 0;
        if (p.bodyIMs[bi].count > 0) p.bodyIMs[bi].instanceMatrix.needsUpdate = true;
      }
      for (si = 0; si < p.shadowIMs.length; si++) {
        p.shadowIMs[si].visible = p.shadowIMs[si].count > 0;
        if (p.shadowIMs[si].count > 0) p.shadowIMs[si].instanceMatrix.needsUpdate = true;
      }
    }
    stats.glbSwapped = cands.length;
  }
  window.__installForestGLBs = function (map) {
    if (!map || forestGLBReady) return;
    var pine = map['tree-pine-lod'] || map['tree-pine'];
    var oak = map['tree-oak-lod'] || map['tree-oak'];
    var willow = map['tree-willow-lod'] || map['tree-willow'];
    forestGLBPools[0] = _buildSpeciesPool(pine);
    forestGLBPools[1] = _buildSpeciesPool(pine);
    forestGLBPools[2] = _buildSpeciesPool(oak);
    forestGLBPools[3] = _buildSpeciesPool(willow);
    forestGLBReady = !!(forestGLBPools[0] || forestGLBPools[2]);
    if (forestGLBReady) {
      lastGLBSwapMs = -999;
      updateForestGLBSwap(camera.position.x, camera.position.z);
    }
  };
  window.__forestDetail = function () {
    var top = Object.keys(byDistrict).sort(function (a, b) {
      return byDistrict[b] - byDistrict[a];
    }).slice(0, 3).map(function (k) {
      return k + ' ' + byDistrict[k];
    }).join(', ');
    return 'forest ' + stats.total + ' trees (near ' + stats.bands.near +
      ' / impostor ' + stats.bands.mid + ' / far-points ' +
      stats.bands.far + '; pine ' + bySpecies.pine + ' spruce ' +
      bySpecies.spruce + ' broadleaf ' + bySpecies.broadleaf +
      ' willow ' + bySpecies.willow + '; ' + top +
      '; floor bb=' + floorCounts.bluebells + ' grass=' + floorCounts.trailGrass +
      ' peb=' + floorCounts.pebbles + ' leaf=' + floorCounts.leaves3D +
      '; mood=' + activeMood +
      '; forest draws ~' + stats.draws.total + ' = nearTiles ' +
      stats.draws.nearTiles + '+impostor ' + stats.draws.impostor +
      '+far ' + stats.draws.far + '+canopy ' + stats.draws.canopyTiles +
      '+floor ' + stats.draws.floorTiles +
      '; build ' + stats.buildMs + 'ms)';
  };

  stats.buildMs = Math.round(performance.now() - t0);
  if (window.console) console.info('Aetheria forest: ' + stats.total +
    ' trees + floor (' + floorCounts.bluebells + ' bluebells, ' +
    floorCounts.trailGrass + ' trail grass, ' + floorCounts.pebbles +
    ' pebbles, ' + floorCounts.leaves3D + ' leaves, ' + mistSpots.length +
    ' mist, ' + shaftPoolN + ' shafts), built in ' +
    stats.buildMs + 'ms', bySpecies, byDistrict);
  window.updateForest(performance.now());
})();
