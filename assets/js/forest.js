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
  var spacing = SOFTWARE_GL ? 40 : (IS_DESKTOP ? 10 : 15);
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
      var bright = frr(0.82, 1.18);
      var tint = [bright * frr(0.92, 1.05), bright, bright * frr(0.88, 1.0)];
      if (biome === 'S' || h > 27) { /* snow-dusted */
        tint = [Math.min(tint[0] * 1.25, 1.45),
          Math.min(tint[1] * 1.3, 1.5), Math.min(tint[2] * 1.42, 1.6)];
      } else if (biome === 'D' || biome === 'C') {
        tint = [tint[0] * 1.12, tint[1] * 0.98, tint[2] * 0.72];
      }
      if (trunkTooClose(x, z, crownW)) continue;
      var rec0 = { x: x, y: h - 0.22, z: z, h: th, w: crownW,
        sp: sp, ry: frnd() * 6.283, tint: tint, district: dName,
        seed: frnd() };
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
    uFogNear: { value: 340 }, uFogFar: { value: 1550 }
  };
  var HASH_GLSL =
    'float fHash(){return fract(sin(dot(gl_FragCoord.xy,' +
    'vec2(12.9898,78.233)))*43758.5453);}\n';

  function patchNear(mat, isDepth) {
    var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh) {
      if (prev) prev(sh);
      sh.vertexShader = 'varying float vFDist;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' +
        '#ifdef USE_INSTANCING\n' +
        ' vec3 fCenter=vec3(instanceMatrix[3]);\n' +
        ' vFDist=distance(cameraPosition,fCenter);\n' +
        ' if(vFDist>' + (NEAR_OUT + 2).toFixed(1) + ') transformed*=0.0;\n' +
        '#endif\n');
      if (isDepth) {
        sh.fragmentShader = 'varying float vFDist;\n' + sh.fragmentShader;
      } else {
        sh.fragmentShader = 'varying float vFDist;\n' + HASH_GLSL +
          sh.fragmentShader.replace('#include <clipping_planes_fragment>',
            '#include <clipping_planes_fragment>\n' +
            ' if(fHash()>1.0-smoothstep(' + NEAR_IN.toFixed(1) + ',' +
            NEAR_OUT.toFixed(1) + ',vFDist)) discard;\n');
      }
    };
    var prevKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = function () {
      return 'forestNear' + (isDepth ? 'Depth' : '') +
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
    var parts = [{ geo: new THREE.CylinderGeometry(0.016, 0.034, 0.34, 7),
      color: 0x5a4030, m: m4(0, 0.17, 0) }];
    var cols = dark ? [0x223c28, 0x29472e, 0x315334, 0x3a5f3a, 0x446b40, 0x4f7847, 0x5a844e]
      : [0x2c4c2e, 0x345634, 0x3d613a, 0x476d40, 0x527a47, 0x5e874f, 0x6a9358];
    for (var i = 0; i < 7; i++) {
      var ft = i / 6;
      var jx = Math.sin(i * 2.7 + (dark ? 1 : 0)) * 0.018;
      var jz = Math.cos(i * 2.1) * 0.018;
      parts.push({ geo: new THREE.ConeGeometry(0.30 - ft * 0.215, 0.30, 8),
        color: cols[i],
        m: m4(jx, 0.34 + ft * 0.54, jz, i * 0.7, 1, 1, 1) });
    }
    return mergeParts(parts);
  }
  function broadGeo(willow) {
    var parts = [{ geo: new THREE.CylinderGeometry(0.02, 0.04, 0.42, 7),
      color: willow ? 0x6b5638 : 0x5d4630, m: m4(0, 0.21, 0, 0, 1, 1, 1, 0.05) }];
    [[0.10, 0.52, 0.03, 0.7], [-0.11, 0.55, -0.02, -0.75],
     [0.02, 0.58, 0.11, 0.35]].forEach(function (b) {
      parts.push({ geo: new THREE.CylinderGeometry(0.008, 0.02, 0.3, 5),
        color: 0x5d4630, m: m4(b[0] * 0.5, b[1] - 0.1, b[2] * 0.5, 0, 1, 1, 1, b[3]) });
    });
    var blobs = willow ?
      [[0, 0.78, 0, 0.30, 0.30], [0.20, 0.66, 0.06, 0.20, 0.34],
       [-0.20, 0.68, -0.05, 0.20, 0.32], [0.05, 0.60, -0.18, 0.19, 0.30],
       [-0.04, 0.62, 0.19, 0.19, 0.30]] :
      [[0, 0.76, 0, 0.30, 0.26], [0.19, 0.68, 0.07, 0.21, 0.20],
       [-0.19, 0.70, -0.06, 0.20, 0.19], [0.04, 0.88, -0.08, 0.20, 0.18],
       [-0.05, 0.66, 0.18, 0.18, 0.17]];
    var cols = willow ? [0x5d8438, 0x6b9440, 0x7aa34a, 0x86ae52, 0x749a44]
      : [0x466f34, 0x527d3c, 0x5f8c44, 0x6c9a4c, 0x588544];
    blobs.forEach(function (b, i) {
      parts.push({ geo: new THREE.IcosahedronGeometry(1, 1),
        color: cols[i % cols.length],
        m: m4(b[0], b[1], b[2], i * 1.3, b[3], b[4], b[3]) });
    });
    return mergeParts(parts);
  }
  var nearGeos = [coniferGeo(false), coniferGeo(true),
    broadGeo(false), broadGeo(true)];
  var nearMat = new THREE.MeshStandardMaterial({ vertexColors: true,
    roughness: 0.96, flatShading: true });
  nearMat.envMapIntensity = 0.06;
  if (typeof patchLeafWind === 'function')
    patchLeafWind(nearMat, 0.005, 1.0);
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

  /* canopy ground-shading disc texture (soft radial falloff) */
  var discCanvas = document.createElement('canvas');
  discCanvas.width = discCanvas.height = 128;
  (function () {
    var g = discCanvas.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  })();
  var discTex = new THREE.CanvasTexture(discCanvas);
  var discGeo = new THREE.CircleGeometry(1, 10);
  discGeo.rotateX(-Math.PI / 2);
  var canopyMat = new THREE.MeshBasicMaterial({ map: discTex,
    transparent: true, opacity: 0.34, depthWrite: false });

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
        dummy.position.set(rec.x, rec.y, rec.z);
        dummy.rotation.set(0, rec.ry, 0);
        dummy.scale.set(rec.w / 0.6, rec.h, rec.w / 0.6);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, tmpC.setRGB(rec.tint[0], rec.tint[1], rec.tint[2]));
      });
      im.castShadow = !SOFTWARE_GL;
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
    tex.anisotropy = Math.min(4, MAX_ANISO || 4);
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
    sh.uniforms.uNormalAtlas = { value: atlasNormal };
    sh.vertexShader =
      'attribute vec4 aImp;\n' + /* species, seed, crownW, rotY */
      'uniform float uWindTime;\nuniform float uProj;\n' +
      'uniform float uFarPx;\n' +
      'varying vec2 vImpUv;\nvarying float vFDist;\n' +
      'varying float vCrownPx;\nvarying vec3 vRight;\n' +
      'varying vec3 vFacing;\n' +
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
          ' if(fDist<' + (NEAR_IN - 2).toFixed(1) +
          '||vCrownPx<uFarPx-1.6) transformed*=0.0;\n' +
          '#endif\n');
    sh.fragmentShader =
      'uniform sampler2D uNormalAtlas;\nuniform vec3 uSunDir;\n' +
      'uniform float uFarPx;\n' +
      'varying vec2 vImpUv;\nvarying float vFDist;\n' +
      'varying float vCrownPx;\nvarying vec3 vRight;\n' +
      'varying vec3 vFacing;\n' + HASH_GLSL +
      sh.fragmentShader.replace('#include <map_fragment>',
        ' float fKeep=smoothstep(' + NEAR_IN.toFixed(1) + ',' +
        NEAR_OUT.toFixed(1) + ',vFDist)' +
        '*smoothstep(uFarPx-1.6,uFarPx+1.6,vCrownPx);\n' +
        ' if(fHash()>fKeep) discard;\n' +
        ' vec4 fTex=texture2D(map,vImpUv);\n' +
        ' vec3 fN=texture2D(uNormalAtlas,vImpUv).rgb*2.0-1.0;\n' +
        ' vec3 fWorldN=normalize(vRight*fN.x+vec3(0.0,1.0,0.0)*fN.y' +
        '+vFacing*max(fN.z,0.0));\n' +
        ' float fSun=0.58+0.62*max(dot(fWorldN,normalize(uSunDir)),0.0);\n' +
        ' diffuseColor*=fTex;\n' +
        ' diffuseColor.rgb*=fSun;\n');
  };
  impMat.customProgramCacheKey = function () { return 'forestImpostor1'; };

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
      HASH_GLSL +
      'void main(){\n' +
      ' vec2 pc=gl_PointCoord-0.5;\n' +
      ' if(dot(pc,pc)>0.25) discard;\n' +
      ' float keep=1.0-smoothstep(uFarPx-1.6,uFarPx+1.6,vPx);\n' +
      ' if(fHash()>keep) discard;\n' +
      ' vec3 col=vCol*(1.08-gl_PointCoord.y*0.38);\n' +
      ' float fogK=smoothstep(uFogNear,uFogFar,vDist);\n' +
      ' col=mix(col,uFogColor,fogK*0.85);\n' +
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
      dummy.position.set(rec.x, rec.y, rec.z);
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
    scene.add(pts);
    farMeshes.push(pts);
  }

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
      far: farMeshes.length, canopyTiles: 0, total: 0 },
    atlas: '1024x1024 colour + 1024x1024 pseudo-normal (procedural)',
    technique: 'WebGL adaptation of SmartImposter distance bands ' +
      '(MIT inspiration, no repo code/assets)'
  };
  window.__forestStats = stats;
  window.__forestRecords = records;

  var lastTileUpdate = 0, lastBandUpdate = 0;
  window.updateForest = function (nowMs) {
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
    if (nowMs - lastTileUpdate < 140) return;
    lastTileUpdate = nowMs;
    var cx = camera.position.x, cz = camera.position.z;
    var isStarted = typeof started !== 'undefined' && started;
    var canopyRange = isStarted ? 420 * gov : 0;
    farMeshes.forEach(function (m) { m.visible = isStarted; });
    var nearVis = 0, canopyVis = 0, i, m, t, d;
    for (i = 0; i < nearTiles.length; i++) {
      m = nearTiles[i]; t = m.userData.forestTile;
      d = Math.hypot(cx - t.x, cz - t.z) - TILE * 0.71;
      m.visible = d < NEAR_OUT + 10;
      if (m.visible) nearVis++;
    }
    for (i = 0; i < canopyTiles.length; i++) {
      m = canopyTiles[i]; t = m.userData.forestTile;
      d = Math.hypot(cx - t.x, cz - t.z) - (t.tile || TILE) * 0.71;
      m.visible = d < canopyRange;
      if (m.visible) canopyVis++;
    }
    stats.draws.nearTiles = nearVis;
    stats.draws.canopyTiles = canopyVis;
    stats.draws.total = nearVis + canopyVis +
      impostorMeshes.length + (isStarted ? farMeshes.length : 0);
    if (nowMs - lastBandUpdate > 600) {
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
      '; forest draws ~' + stats.draws.total + ' = nearTiles ' +
      stats.draws.nearTiles + '+impostor ' + stats.draws.impostor +
      '+far ' + stats.draws.far + '+canopy ' + stats.draws.canopyTiles +
      '; build ' + stats.buildMs + 'ms)';
  };

  stats.buildMs = Math.round(performance.now() - t0);
  if (window.console) console.info('Aetheria forest: ' + stats.total +
    ' trees, bands near<50m / impostor / far-points, built in ' +
    stats.buildMs + 'ms', bySpecies, byDistrict);
  window.updateForest(performance.now());
})();
