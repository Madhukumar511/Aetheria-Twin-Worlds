/* AETHERIA — Twin Worlds · assets/js/outer.js — the big outer world.
   Gangster-Vegas style compression: the 8 outer districts, ring +
   spoke highways and everything in them are generated from seeds
   (land.js: DISTRICTS / outerHeight / classifyOuter), never stored
   as objects. This module streams instanced scatter (trees, rocks,
   cactus, buildings, neon) in 160 m chunks around the player and
   drops it behind them, so a 2,560 m world costs the same memory
   as the old 760 m valley. Far landmarks + highway ribbons are
   always-visible impostors so districts read from kilometres away.
   Classic script, loaded after collectibles.js. */
(function () {
  'use strict';
  var CHUNK = 160;
  var RADIUS = SOFTWARE_GL ? 0 : (IS_DESKTOP ? 500 : 360);
  var DENSITY = IS_DESKTOP ? 1 : 0.55;
  var districts = window.DISTRICTS || [];

  /* deterministic per-chunk / per-lot RNG (same world every visit) */
  function seedRng(a, b, salt) {
    var s = (Math.imul(a, 374761393) + Math.imul(b, 668265263) +
      Math.imul(salt || 0, 974634211)) | 0;
    return function () {
      s = s + 0x6D2B79F5 | 0;
      var t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- merged vertex-colour geometries (1 draw per type) --- */
  function mergeGeos(parts) {
    var pos = [], nor = [], col = [], idx = [], off = 0;
    parts.forEach(function (part) {
      var g = part.geo.clone();
      if (part.m) g.applyMatrix4(part.m);
      var p = g.attributes.position, n = g.attributes.normal;
      var c = new THREE.Color(part.color);
      for (var i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(c.r, c.g, c.b);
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
    geo.setIndex(idx);
    return geo;
  }
  function mat4(x, y, z, ry, sx, sy, sz, rz) {
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, ry || 0, rz || 0));
    m.compose(new THREE.Vector3(x, y, z), q,
      new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy,
        sz == null ? 1 : sz));
    return m;
  }
  var vcMat = std({ vertexColors: true, roughness: 0.95, flatShading: true });
  vcMat.envMapIntensity = 0.05;
  var pineGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.14, 0.34, 2.6, 6),
      color: 0x5a4030, m: mat4(0, 1.3, 0) },
    { geo: new THREE.ConeGeometry(1.9, 3.4, 8),
      color: 0x33512e, m: mat4(0, 3.6, 0) },
    { geo: new THREE.ConeGeometry(1.45, 3.0, 8),
      color: 0x3d6034, m: mat4(0, 5.4, 0, 0.4) },
    { geo: new THREE.ConeGeometry(0.95, 2.4, 7),
      color: 0x4a703c, m: mat4(0, 7.0, 0, 0.9) }
  ]);
  var oakGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.18, 0.4, 3.0, 6),
      color: 0x624631, m: mat4(0, 1.5, 0, 0, 1, 1, 1, 0.06) },
    { geo: new THREE.IcosahedronGeometry(2.1, 1),
      color: 0x4d7234, m: mat4(0, 4.6, 0, 0.3, 1, 0.82, 1) },
    { geo: new THREE.IcosahedronGeometry(1.45, 1),
      color: 0x5d843c, m: mat4(1.15, 5.5, 0.4, 1.1, 1, 0.85, 1) },
    { geo: new THREE.IcosahedronGeometry(1.25, 1),
      color: 0x43682e, m: mat4(-1.2, 5.3, -0.35, 2.0, 1, 0.8, 1) }
  ]);
  var palmGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.13, 0.24, 5.6, 6),
      color: 0x7a5c3e, m: mat4(0, 2.8, 0, 0, 1, 1, 1, 0.14) },
    { geo: new THREE.IcosahedronGeometry(1.9, 1),
      color: 0x3f7a3a, m: mat4(0.8, 5.9, 0, 0.5, 1.25, 0.32, 1.25) }
  ]);
  var cactusGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.32, 0.38, 3.4, 7),
      color: 0x3e7048, m: mat4(0, 1.7, 0) },
    { geo: new THREE.CylinderGeometry(0.2, 0.22, 1.5, 6),
      color: 0x477d50, m: mat4(0.62, 2.2, 0, 0, 1, 1, 1, -0.5) },
    { geo: new THREE.CylinderGeometry(0.18, 0.2, 1.2, 6),
      color: 0x3a6a42, m: mat4(-0.58, 1.9, 0, 0, 1, 1, 1, 0.5) }
  ]);
  var rockGeo = window.SCAN_ROCK.lod1; /* displaced scanned-rock LOD1 */
  var bushGeo = mergeGeos([
    { geo: new THREE.IcosahedronGeometry(0.85, 1),
      color: 0x4d7234, m: mat4(0, 0, 0) }
  ]);
  var buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  buildingGeo.translate(0, 0.5, 0);
  var roofGeo = mergeGeos([
    { geo: new THREE.ConeGeometry(0.78, 0.42, 4),
      color: 0x8a4a34, m: mat4(0, 0.21, 0, Math.PI / 4) }
  ]);
  var neonGeo = new THREE.BoxGeometry(1, 1, 0.18);
  var neonMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  var lampGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.07, 0.1, 5.2, 5),
      color: 0x33363a, m: mat4(0, 2.6, 0) },
    { geo: new THREE.SphereGeometry(0.3, 8, 6),
      color: 0xffd9a0, m: mat4(0, 5.35, 0) }
  ]);
  var facadeMats = (typeof cityFacadeMats !== 'undefined' &&
    cityFacadeMats.length) ? cityFacadeMats : [MAT.stone];

  function streetDist(x, z) {
    var mx = Math.abs(((x % 46) + 46) % 46), mz = Math.abs(((z % 46) + 46) % 46);
    return Math.min(Math.min(mx, 46 - mx), Math.min(mz, 46 - mz));
  }

  /* ---------- highway ribbons: ring + spokes (impostor, always on) */
  (function buildHighways() {
    var tex = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = '#3f3c36'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 6000, ['#33302b', '#4a463f', '#554f45'], 1, 3);
      g.fillStyle = 'rgba(235,230,215,.8)';
      g.fillRect(10, 0, 6, h); g.fillRect(w - 16, 0, 6, h);
      g.fillStyle = 'rgba(240,205,110,.9)';
      g.fillRect(w / 2 - 4, 18, 8, 92);
    }, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    var positions = [], uvs = [], indices = [], base = 0;
    function ribbon(points, width) {
      var dist = 0;
      for (var i = 0; i < points.length; i++) {
        var p = points[i];
        var q = points[Math.min(i + 1, points.length - 1)];
        var o = points[Math.max(i - 1, 0)];
        var dx = q[0] - o[0], dz = q[1] - o[1];
        var len = Math.hypot(dx, dz) || 1;
        dx /= len; dz /= len;
        if (i > 0) dist += Math.hypot(p[0] - o[0], p[1] - o[1]) /
          (i === points.length - 1 ? 1 : 2);
        [-width, 0, width].forEach(function (off, k) {
          var vx = p[0] - dz * off, vz = p[1] + dx * off;
          positions.push(vx, heightAt(vx, vz) + 0.16 + (k === 1 ? 0.04 : 0), vz);
          uvs.push(k / 2, dist / 11);
        });
        if (i > 0) {
          var a = base + (i - 1) * 3, b = base + i * 3;
          indices.push(a, b, a + 1, a + 1, b, b + 1,
            a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
        }
      }
      base += points.length * 3;
    }
    var ringPts = [];
    for (var t = 0; t <= Math.PI * 2 + 0.001; t += 0.011) {
      var rr2 = window.ringRadius(t);
      ringPts.push([Math.cos(t) * rr2, Math.sin(t) * rr2]);
    }
    ribbon(ringPts, 4.6);
    districts.forEach(function (d) {
      var pts = [];
      for (var r = 235; r <= d.dist0 + 30; r += 6)
        pts.push([d.ux * r, d.uz * r]);
      ribbon(pts, 4.2);
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    var mat = std({ map: tex, roughness: 0.92, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.envMapIntensity = 0.08;
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.name = 'highways-ring-spokes';
    scene.add(mesh);
  })();

  /* ---------- city street grids (flat strips on the pads) -------- */
  districts.forEach(function (d) {
    if (d.type !== 'city') return;
    var streetMat = std({ color: 0x3a3833, roughness: 0.94,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    streetMat.envMapIntensity = 0.06;
    var g = new THREE.Group();
    for (var o = -d.padR; o <= d.padR; o += 46) {
      var chord = Math.sqrt(Math.max(d.padR * d.padR - o * o, 1)) * 2;
      [[o, 0, 9, chord], [0, o, chord, 9]].forEach(function (s) {
        var strip = new THREE.Mesh(new THREE.PlaneGeometry(s[2], s[3]),
          streetMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(d.x + s[0], d.padY + 0.14, d.z + s[1]);
        strip.receiveShadow = true;
        g.add(strip);
      });
    }
    scene.add(g);
  });

  /* ---------- far landmarks (impostors, readable kilometres away)  */
  function landmark(d, build) {
    var g = new THREE.Group();
    build(g);
    g.position.set(d.lx, heightAt(d.lx, d.lz) - 0.8, d.lz);
    scene.add(g);
    colliders.push({ x: d.lx, z: d.lz, r: 3.2 });
    return g;
  }
  var towerMat = facadeMats[0];
  districts.forEach(function (d) {
    /* landmark sits off-centre so the pad/fast-travel point is clear */
    d.lx = d.x - d.uz * d.padR * 0.52;
    d.lz = d.z + d.ux * d.padR * 0.52;
    if (d.type === 'city') {
      landmark(d, function (g) {
        var tall = d.name === 'Neon Strip' ? 96 : 72;
        var tower = new THREE.Mesh(new THREE.BoxGeometry(17, tall, 17),
          towerMat);
        tower.position.y = tall / 2; g.add(tower);
        var sign = new THREE.Mesh(new THREE.BoxGeometry(19, 7, 1.2),
          new THREE.MeshBasicMaterial({
            color: d.name === 'Neon Strip' ? 0xff4fa3 : 0x35c8e8 }));
        sign.position.set(0, tall - 9, 9.2); g.add(sign);
        var spire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.1, 17, 6),
          MAT.iron);
        spire.position.y = tall + 8; g.add(spire);
        var beacon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xffd75e }));
        beacon.position.y = tall + 17; g.add(beacon);
      });
    } else if (d.type === 'desert' || d.type === 'mesa') {
      landmark(d, function (g) {
        var butte = new THREE.Mesh(
          new THREE.CylinderGeometry(15, 26, 34, 9), MAT.rock);
        butte.position.y = 15; butte.scale.z = 0.72; g.add(butte);
        var cap = new THREE.Mesh(
          new THREE.CylinderGeometry(16.5, 15.5, 4, 9),
          std({ color: 0xa85f3d, roughness: 1 }));
        cap.position.y = 33; cap.scale.z = 0.72; g.add(cap);
      });
    } else if (d.type === 'forest') {
      landmark(d, function (g) {
        var trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(1.6, 3.2, 21, 8), MAT.trunk);
        trunk.position.y = 10.5; g.add(trunk);
        [[0, 26, 0, 11], [7, 22, 3, 7.5], [-7, 23, -3, 8]].forEach(
          function (s) {
            var crown = new THREE.Mesh(
              new THREE.IcosahedronGeometry(s[3], 1), MAT.leaf);
            crown.position.set(s[0], s[1], s[2]);
            crown.scale.y = 0.78; g.add(crown);
          });
      });
    } else if (d.type === 'lake') {
      landmark(d, function (g) {
        for (var i = 0; i < 5; i++) {
          var band = new THREE.Mesh(
            new THREE.CylinderGeometry(2.6 - i * 0.22, 2.85 - i * 0.22, 5.4, 10),
            std({ color: i % 2 ? 0xb23a2e : 0xe8e0d0, roughness: 0.8 }));
          band.position.y = 2.7 + i * 5.4; g.add(band);
        }
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xffe2a0 }));
        lamp.position.y = 29.5; g.add(lamp);
      });
    } else if (d.type === 'pine' || d.type === 'snow') {
      landmark(d, function (g) {
        var lodge = new THREE.Mesh(new THREE.BoxGeometry(15, 8, 11),
          MAT.woodDark);
        lodge.position.y = 4; g.add(lodge);
        var roof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 6, 4),
          d.type === 'snow' ? std({ color: 0xe9edf0, roughness: 0.9 })
            : MAT.roof);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1.25, 1, 0.95);
        roof.position.y = 11; g.add(roof);
        var tower = new THREE.Mesh(new THREE.BoxGeometry(4.5, 24, 4.5),
          MAT.wood);
        tower.position.set(11, 12, 0); g.add(tower);
        var cab = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.5, 6.5),
          MAT.glassDark);
        cab.position.set(11, 26, 0); g.add(cab);
      });
    }
    if (typeof landmarks !== 'undefined')
      landmarks.push({ x: d.x, z: d.z, r: Math.min(d.padR, 105),
        name: d.name, sub: d.sub, found: false });
  });

  /* ---------- streamed scatter chunks ----------------------------- */
  var chunkMap = {};
  var dummy = new THREE.Object3D();
  var tmpC = new THREE.Color();
  var deadColliders = 0;

  function instancedFrom(geo, mat, list, shadow) {
    if (!list.length) return null;
    var m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(function (it, i) {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (it.c) m.setColorAt(i, it.c);
    });
    m.castShadow = !!shadow;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    return m;
  }

  function buildChunk(cx, cz) {
    var key = cx + ',' + cz;
    var rng = seedRng(cx, cz, 1877);
    var x0 = cx * CHUNK, z0 = cz * CHUNK;
    var lists = { pine: [], oak: [], palm: [], cactus: [], rock: [], bush: [],
      building: [], building2: [], roof: [], neon: [], lamp: [] };
    var myColliders = [], myBoxes = [];

    /* --- buildings on deterministic lots inside district pads --- */
    districts.forEach(function (d) {
      if (Math.hypot(d.x - (x0 + 80), d.z - (z0 + 80)) > d.padR + 150) return;
      var isCity = d.type === 'city';
      var spacing = isCity ? 34 : 25;
      var gx0 = Math.floor(x0 / spacing), gz0 = Math.floor(z0 / spacing);
      for (var gz = gz0; gz * spacing < z0 + CHUNK; gz++) {
        for (var gx = gx0; gx * spacing < x0 + CHUNK; gx++) {
          var lx = gx * spacing + spacing / 2, lz = gz * spacing + spacing / 2;
          if (lx < x0 || lx >= x0 + CHUNK || lz < z0 || lz >= z0 + CHUNK)
            continue;
          if (Math.hypot(lx - d.x, lz - d.z) > d.padR * 0.92) continue;
          var lr = seedRng(gx, gz, isCity ? 41 : 97);
          if (lr() < (isCity ? 0.16 : 0.34)) continue; /* empty lot */
          if (window.roadDistOuter(lx, lz) < 17) continue;
          if (isCity && streetDist(lx, lz) < 11) continue;
          if (Math.hypot(lx - d.lx, lz - d.lz) < 22) continue;
          var gy = heightAt(lx, lz);
          if (gy < 0.8) continue;
          var w, dep, hgt;
          if (isCity) {
            w = 13 + lr() * 10; dep = 13 + lr() * 10;
            hgt = (d.name === 'Neon Strip' ? 16 + Math.pow(lr(), 1.6) * 52
              : 13 + Math.pow(lr(), 1.7) * 36);
          } else {
            w = 6.5 + lr() * 4.5; dep = 6 + lr() * 4;
            hgt = 3.6 + lr() * 3.2;
          }
          var tint = tmpC.setHSL(0.08 + lr() * 0.05, 0.12 + lr() * 0.2,
            0.62 + lr() * 0.3).clone();
          var item = { x: lx, y: gy - 0.15, z: lz, ry: 0,
            sx: w, sy: hgt, sz: dep, c: tint };
          (lr() < 0.5 ? lists.building : lists.building2).push(item);
          if (!isCity)
            lists.roof.push({ x: lx, y: gy + hgt - 0.1, z: lz, ry: 0,
              sx: w * 0.78, sy: 5.5 + lr() * 2.5, sz: dep * 0.78 });
          if (isCity && lr() < 0.6) {
            var neonCols = [0xff4fa3, 0x35c8e8, 0xffd75e, 0x7dff6a, 0xff7a3c];
            lists.neon.push({ x: lx, y: gy + hgt * (0.45 + lr() * 0.4),
              z: lz + dep / 2 + 0.25, ry: 0,
              sx: w * 0.72, sy: 1.6 + lr() * 2.6, sz: 1,
              c: new THREE.Color(neonCols[Math.floor(lr() * neonCols.length)]) });
          }
          var box = { x: lx, z: lz, hw: w / 2, hd: dep / 2, rot: 0,
            __outer: key };
          boxes.push(box); myBoxes.push(box);
          /* yard tree / palm */
          if (lr() < 0.4) {
            var tx = lx + (lr() - 0.5) * spacing * 0.8;
            var tz = lz + (lr() - 0.5) * spacing * 0.8;
            if (window.roadDistOuter(tx, tz) > 9 &&
                (!isCity || streetDist(tx, tz) > 7)) {
              var treeList = (d.type === 'city' || d.type === 'desert' ||
                d.type === 'lake') ? lists.palm : lists.oak;
              treeList.push({ x: tx, y: heightAt(tx, tz) - 0.2, z: tz,
                ry: lr() * 6.28, sx: 0.9 + lr() * 0.5,
                sy: 0.9 + lr() * 0.55, sz: 0.9 + lr() * 0.5 });
            }
          }
        }
      }
      /* street lamps on the city grid */
      if (isCity) {
        for (var lz2 = Math.ceil(z0 / 46) * 46; lz2 < z0 + CHUNK; lz2 += 46)
          for (var lx2 = Math.ceil(x0 / 46) * 46; lx2 < x0 + CHUNK; lx2 += 46) {
            if (Math.hypot(lx2 - d.x, lz2 - d.z) > d.padR * 0.95) continue;
            lists.lamp.push({ x: lx2 + 5.5, y: heightAt(lx2 + 5.5, lz2 + 5.5),
              z: lz2 + 5.5, ry: 0, sx: 1, sy: 1, sz: 1 });
          }
      }
    });

    /* --- wild scatter from biome/placement seeds --- */
    var attempts = Math.round(300 * DENSITY);
    for (var a = 0; a < attempts; a++) {
      var x = x0 + rng() * CHUNK, z = z0 + rng() * CHUNK;
      if (Math.hypot(x, z) < 300) continue; /* core scatter owns centre */
      var h = heightAt(x, z);
      if (h < 0.55 || h > 52) continue;
      var place = window.placementAtH(x, z, h);
      if (place === 'X') continue;
      var biome = window.biomeAtH(x, z, h);
      var roll = rng();
      var s = 0.75 + rng() * 0.85;
      function tree(list, tint) {
        list.push({ x: x, y: h - 0.25, z: z, ry: rng() * 6.28,
          rz: (rng() - 0.5) * 0.07, sx: s, sy: s * (0.85 + rng() * 0.6),
          sz: s, c: tint });
        var col = { x: x, z: z, r: 0.5 * s, __outer: key };
        colliders.push(col); myColliders.push(col);
      }
      if (place === 'F') {
        if (roll > 0.88) continue;
        var snowTint = biome === 'S' || h > 24;
        tree(rng() < 0.78 ? lists.pine : lists.oak,
          tmpC.setRGB(snowTint ? 1.25 : 0.85 + rng() * 0.4,
            snowTint ? 1.3 : 0.95 + rng() * 0.35,
            snowTint ? 1.35 : 0.85 + rng() * 0.3).clone());
      } else if (place === 'T') {
        if (roll > 0.72) continue;
        if (biome === 'D' || biome === 'C') {
          if (rng() < 0.55) tree(lists.cactus, null);
          else tree(lists.oak, tmpC.setRGB(1.1, 1.0, 0.75).clone());
        } else tree(rng() < 0.62 ? lists.oak : lists.pine,
          tmpC.setRGB(0.85 + rng() * 0.4, 0.95 + rng() * 0.35,
            0.85 + rng() * 0.3).clone());
      } else if (place === 'W') {
        if (roll > 0.55) continue;
        tree(rng() < 0.7 ? lists.oak : lists.palm,
          tmpC.setRGB(0.8, 1.1, 0.8).clone());
      } else if (place === 'R') {
        if (roll > 0.55) continue;
        if (rng() < 0.72)
          lists.rock.push({ x: x, y: h - 0.3 * s, z: z, ry: rng() * 6.28,
            rx: (rng() - 0.5) * 0.5, sx: s * (0.9 + rng() * 1.8),
            sy: s * (0.6 + rng() * 1.3), sz: s * (0.9 + rng() * 1.6),
            c: tmpC.setHSL(0.07, 0.1 + rng() * 0.14,
              0.42 + rng() * 0.24).clone() });
        else tree(lists.pine, null);
      } else { /* G / . meadow: bushes + sparse rocks */
        if (roll > 0.3) continue;
        if (biome === 'D' && rng() < 0.4) tree(lists.cactus, null);
        else if (rng() < 0.68)
          lists.bush.push({ x: x, y: h + 0.15, z: z, ry: rng() * 6.28,
            sx: s * 1.15, sy: s * 0.62, sz: s * 1.15,
            c: tmpC.setHSL(0.26 + rng() * 0.05, 0.42, 0.3 + rng() * 0.14)
              .clone() });
        else
          lists.rock.push({ x: x, y: h - 0.2, z: z, ry: rng() * 6.28,
            sx: s * 0.8, sy: s * 0.55, sz: s * 0.8,
            c: tmpC.setHSL(0.08, 0.08, 0.45 + rng() * 0.2).clone() });
      }
    }

    var group = new THREE.Group();
    group.name = 'outer_' + key;
    group.userData.noMerge = true;
    var defs = [
      [pineGeo, vcMat, lists.pine, true],
      [oakGeo, vcMat, lists.oak, true],
      [palmGeo, vcMat, lists.palm, true],
      [cactusGeo, vcMat, lists.cactus, true],
      [rockGeo, MAT.scanRock, lists.rock, true],
      [bushGeo, vcMat, lists.bush, false],
      [buildingGeo, facadeMats[0], lists.building, true],
      [buildingGeo, facadeMats[Math.min(1, facadeMats.length - 1)],
        lists.building2, true],
      [roofGeo, vcMat, lists.roof, true],
      [neonGeo, neonMat, lists.neon, false],
      [lampGeo, vcMat, lists.lamp, false]
    ];
    var counts = {};
    defs.forEach(function (def, di) {
      var mesh = instancedFrom(def[0], def[1], def[2], def[3]);
      if (mesh) { group.add(mesh); counts[di] = def[2].length; }
    });
    scene.add(group);
    chunkMap[key] = { group: group, cx: cx, cz: cz,
      ccx: x0 + CHUNK / 2, ccz: z0 + CHUNK / 2,
      colliders: myColliders, boxes: myBoxes, counts: counts };
    return chunkMap[key];
  }

  function dropChunk(key) {
    var ch = chunkMap[key];
    if (!ch) return;
    scene.remove(ch.group);
    ch.group.children.forEach(function (m) { m.dispose(); });
    ch.colliders.forEach(function (c) { c.r = 0; deadColliders++; });
    ch.boxes.forEach(function (b) { b.hw = -10; b.hd = -10; deadColliders++; });
    delete chunkMap[key];
  }

  var lastUpdate = 0, lastDistrict = '';
  function stream(px, pz, radius, budget) {
    if (!RADIUS) return;
    var pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    var span = Math.ceil(radius / CHUNK) + 1;
    var desired = [];
    for (var cz = pcz - span; cz <= pcz + span; cz++)
      for (var cx = pcx - span; cx <= pcx + span; cx++) {
        var ccx = (cx + 0.5) * CHUNK, ccz = (cz + 0.5) * CHUNK;
        var d = Math.hypot(ccx - px, ccz - pz) - CHUNK * 0.71;
        if (d > radius) continue;
        if (Math.hypot(ccx, ccz) < 300) continue; /* core owns centre */
        if (!chunkMap[cx + ',' + cz]) desired.push({ cx: cx, cz: cz, d: d });
      }
    desired.sort(function (a, b) { return a.d - b.d; });
    for (var i = 0; i < desired.length && i < budget; i++)
      buildChunk(desired[i].cx, desired[i].cz);
    Object.keys(chunkMap).forEach(function (key) {
      var ch = chunkMap[key];
      if (Math.hypot(ch.ccx - px, ch.ccz - pz) - CHUNK * 0.71 >
          radius + 260) dropChunk(key);
    });
    if (deadColliders > 600) {
      for (var ci = colliders.length - 1; ci >= 0; ci--)
        if (colliders[ci].r === 0 && colliders[ci].__outer)
          colliders.splice(ci, 1);
      for (var bi = boxes.length - 1; bi >= 0; bi--)
        if (boxes[bi].hw < 0 && boxes[bi].__outer) boxes.splice(bi, 1);
      deadColliders = 0;
    }
    window.__outerStats = { chunks: Object.keys(chunkMap).length,
      districts: districts.length, scatterRadius: RADIUS };
  }
  window.__streamOuterNow = function (px, pz) { stream(px, pz, 380, 999); };
  window.updateOuterWorld = function (px, pz, nowMs) {
    if (nowMs - lastUpdate < 240) return;
    lastUpdate = nowMs;
    if (typeof started !== 'undefined' && started) stream(px, pz, RADIUS, 2);
    /* district discovery toast */
    if (typeof started !== 'undefined' && started &&
        typeof gameMode !== 'undefined' && gameMode === 'open') {
      var da = window.districtAt(px, pz);
      var name = (da.d && da.w > 0.55) ? da.d.name : '';
      if (name && name !== lastDistrict && typeof toast === 'function')
        toast(name, da.d.sub);
      if (name) lastDistrict = name;
      else if (da.w < 0.2) lastDistrict = '';
    }
  };
  window.__outerStats = { chunks: 0, districts: districts.length,
    scatterRadius: RADIUS };

  /* ---------- fast travel (district select in the toolbar) ------- */
  function landingReport(label, x, z) {
    var h = heightAt(x, z), e = 2;
    var slope = Math.max(Math.abs(heightAt(x + e, z) - h),
      Math.abs(heightAt(x - e, z) - h),
      Math.abs(heightAt(x, z + e) - h),
      Math.abs(heightAt(x, z - e) - h)) / e;
    return { label: label, x: +x.toFixed(1), z: +z.toFixed(1),
      height: +h.toFixed(2), slope: +slope.toFixed(3),
      roadDist: window.roadDistOuter ?
        +window.roadDistOuter(x, z).toFixed(2) : null,
      dry: h > (window.WATER_LEVEL != null ? window.WATER_LEVEL : -0.22) + 0.35,
      safe: h > 0.15 && slope < 0.18 };
  }
  window.__fastTravelLandings = [
    landingReport('Spawn Camp', 0, 58),
    landingReport('Dustfall Town', -40, -14),
    landingReport('Neon City', 145, 88)
  ].concat(districts.map(function (d) {
    return landingReport(d.name, d.x - d.ux * d.padR * 0.62,
      d.z - d.uz * d.padR * 0.62);
  }));
  window.fastTravelTo = function (target) {
    if (typeof P === 'undefined') return;
    if (typeof gameMode !== 'undefined' && gameMode !== 'open') {
      if (typeof toast === 'function')
        toast('Fast travel', 'Fast travel works in the Open World');
      return;
    }
    var dest = null, label = '', sub = '';
    if (target === 'spawn') { dest = { x: 0, z: 58 }; label = 'Spawn Camp'; }
    else if (target === 'boss') {
      dest = { x: -102, z: -2 }; label = 'Final Boss Arena'; sub = 'Emberfall Giant awaits';
    } else if (target === 'dustfall') {
      dest = { x: -40, z: -14 }; label = 'Dustfall Town';
    } else if (target === 'neon-city') {
      dest = { x: 145, z: 88 }; label = 'Neon City';
    } else {
      var d = districts.filter(function (dd) {
        return dd.name === target;
      })[0];
      if (!d) return;
      /* arrive on the spoke highway at the district edge */
      dest = { x: d.x - d.ux * d.padR * 0.62,
        z: d.z - d.uz * d.padR * 0.62 };
      label = d.name; sub = d.sub;
      lastDistrict = d.name;
    }
    var fade = document.getElementById('portalFade');
    var lab = document.getElementById('portalLab');
    var subEl = document.getElementById('portalSub');
    if (lab) lab.textContent = label;
    if (subEl) subEl.textContent = sub || 'Fast travel';
    if (fade) fade.style.opacity = '1';
    setTimeout(function () {
      if (typeof cleanupModeState === 'function') cleanupModeState();
      P.pos.set(dest.x, groundAt(dest.x, dest.z), dest.z);
      P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true;
      window.__lastFastTravel = landingReport(label, dest.x, dest.z);
      if (typeof driving !== 'undefined' && driving &&
          typeof carState !== 'undefined') {
        carState.x = dest.x; carState.z = dest.z; carState.speed = 0;
      }
      if (typeof riding !== 'undefined' && riding &&
          typeof horseState !== 'undefined') {
        horseState.x = dest.x; horseState.z = dest.z;
      }
      if (window.__streamWorldNow) window.__streamWorldNow(dest.x, dest.z, 420);
      window.__streamOuterNow(dest.x, dest.z);
      if (typeof camYaw !== 'undefined') {
        /* face into the district / town */
        var d2 = districts.filter(function (dd) {
          return dd.name === target;
        })[0];
        if (d2) {
          P.facing = Math.atan2(d2.ux, d2.uz);
          camYaw = P.facing + Math.PI;
        } else if (target === 'boss' && typeof boss !== 'undefined') {
          P.facing = Math.atan2(boss.x - dest.x, boss.z - dest.z);
          camYaw = P.facing + Math.PI;
        }
      }
      if (fade) fade.style.opacity = '0';
      if (window.AETHERIA_AUDIO) {
        var dd = districts.filter(function (d3) {
          return d3.name === target;
        })[0];
        window.AETHERIA_AUDIO.setState(
          target === 'neon-city' || (dd && dd.type === 'city') ?
            'city' : 'frontier', { manual: true, holdMs: 1800 });
      }
      if (typeof toast === 'function') toast(label, sub || 'Fast travel');
      if (typeof drawMinimap === 'function') drawMinimap();
    }, 380);
  };
  var sel = document.getElementById('fastTravel');
  if (sel) {
    districts.forEach(function (d) {
      var opt = document.createElement('option');
      opt.value = d.name;
      opt.textContent = 'Fast travel: ' + d.name;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () {
      if (sel.value) window.fastTravelTo(sel.value);
      sel.value = '';
    });
  }
})();
