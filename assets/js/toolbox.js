/* AETHERIA — Twin Worlds · assets/js/toolbox.js
   Browser equivalents of the Short's tool list (see assets/TOOLS.md
   for the honest per-tool mapping). None of Godot / Jolt / Effekseer /
   Terrain3D / godot_voxel / Material Maker / Recast / ozz-animation /
   meshoptimizer / FastNoiseLite can run inside this Three.js page —
   they are native engines and libraries — so each one is re-built
   here as a small equivalent system and wired into the live game:

     Godot            -> signal bus + node-style system registry below
     Jolt Physics     -> pooled rigid bodies (crates/barrels/rocks)
     Effekseer        -> pooled GPU particle VFX (dust/sparks/embers)
     Terrain3D        -> sculptable dirt mounds + brush API
     godot_voxel      -> destructible voxel crates/barrels + debris
     Material Maker   -> procedural PBR sets (albedo/normal/roughness)
     Recast           -> navmesh grid + A* + crowd separation for NPCs
     ozz-animation    -> layered additive pose blending on townsfolk
     meshoptimizer    -> LOD/quality governor + instanced low-poly props
     FastNoiseLite    -> FBM/cellular noise driving foliage scatter

   Classic script; loaded by loader.js just before animation.js.
   Every system is isolated: a failure in one can never stop the game. */
(function () {
  'use strict';
  var TIER = SOFTWARE_GL ? 0.25 : (IS_DESKTOP ? 1 : 0.55);
  var stats = { bodies: 0, particles: 0, navCells: 0, scatter: 0,
                broken: 0, lod: 1, systems: [] };
  window.AETHERIA_TOOLBOX = stats;

  /* ---------- Godot-style signals + system registry ---------- */
  var listeners = {};
  var bus = {
    on: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    emit: function (name, data) {
      var list = listeners[name] || [];
      for (var i = 0; i < list.length; i++) {
        try { list[i](data); } catch (e) { /* one listener never breaks emit */ }
      }
    }
  };
  window.AETHERIA_BUS = bus;
  var systems = [];
  function system(name, update) {
    systems.push({ name: name, update: update });
    stats.systems.push(name);
  }

  /* ---------- FastNoiseLite equivalent: value FBM + cellular ---------- */
  function hashN(x, z, seedOff) {
    var s = Math.sin(x * 127.1 + z * 311.7 + (seedOff || 0) * 74.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function valueNoise(x, z, seedOff) {
    var xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    var u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    return lerp(lerp(hashN(xi, zi, seedOff), hashN(xi + 1, zi, seedOff), u),
                lerp(hashN(xi, zi + 1, seedOff), hashN(xi + 1, zi + 1, seedOff), u), v);
  }
  function fbmNoise(x, z, octaves, seedOff) {
    var sum = 0, amp = 0.5, norm = 0;
    for (var i = 0; i < (octaves || 4); i++) {
      sum += valueNoise(x, z, (seedOff || 0) + i * 13) * amp;
      norm += amp; amp *= 0.5; x = x * 2.03 + 11.3; z = z * 2.03 - 7.1;
    }
    return sum / norm;
  }
  function cellular(x, z) { /* Worley F1, for patchy clearings */
    var xi = Math.floor(x), zi = Math.floor(z), best = 9;
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
      var px = xi + i + hashN(xi + i, zi + j, 41);
      var pz = zi + j + hashN(xi + i, zi + j, 97);
      var d = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  function moistureAt(x, z) { /* domain-warped FBM: where things grow */
    var wx = fbmNoise(x * 0.012 + 40, z * 0.012, 3, 5) * 26;
    var wz = fbmNoise(x * 0.012, z * 0.012 + 40, 3, 9) * 26;
    return fbmNoise((x + wx) * 0.02, (z + wz) * 0.02, 4, 3);
  }
  window.AETHERIA_NOISE = { fbm: fbmNoise, cellular: cellular, moisture: moistureAt };

  /* ---------- Material Maker equivalent: procedural PBR sets ----------
     Each set is generated node-graph style on canvas: height field ->
     albedo + Sobel normal map + roughness map, tileable. */
  function pbrSet(size, heightFn, colorFn, roughBase, roughVar) {
    var H = new Float32Array(size * size);
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++)
      H[y * size + x] = heightFn(x / size, y / size);
    function hAt(x, y) {
      return H[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
    }
    function makeCanvas(fn) {
      var c = document.createElement('canvas'); c.width = c.height = size;
      var g = c.getContext('2d'), img = g.createImageData(size, size);
      for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++) {
        var rgb = fn(xx, yy), k = (yy * size + xx) * 4;
        img.data[k] = rgb[0]; img.data[k + 1] = rgb[1];
        img.data[k + 2] = rgb[2]; img.data[k + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      var tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = MAX_ANISO;
      return tex;
    }
    var albedo = makeCanvas(function (x, y) { return colorFn(x / size, y / size, hAt(x, y)); });
    albedo.colorSpace = THREE.SRGBColorSpace;
    var normal = makeCanvas(function (x, y) {
      var dx = (hAt(x + 1, y) - hAt(x - 1, y)) * 2.2;
      var dy = (hAt(x, y + 1) - hAt(x, y - 1)) * 2.2;
      var inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      return [(-dx * inv * 0.5 + 0.5) * 255, (dy * inv * 0.5 + 0.5) * 255,
              (inv * 0.5 + 0.5) * 255];
    });
    var rough = makeCanvas(function (x, y) {
      var v = clamp(roughBase + (hAt(x, y) - 0.5) * roughVar, 0.05, 1) * 255;
      return [v, v, v];
    });
    return { map: albedo, normalMap: normal, roughnessMap: rough };
  }
  function woodPBR() { /* crate planks with grain + frame battens */
    return pbrSet(256, function (u, v) {
      var plank = Math.floor(v * 4), edge = Math.min((v * 4) % 1, 1 - ((v * 4) % 1));
      var grain = fbmNoise(u * 22, v * 90 + plank * 31, 3, 21);
      var batten = (u < 0.09 || u > 0.91 || v < 0.09 || v > 0.91) ? 0.16 : 0;
      return 0.45 + grain * 0.3 - (edge < 0.045 ? 0.3 : 0) + batten;
    }, function (u, v, h) {
      var plank = Math.floor(v * 4);
      var tone = 0.82 + hashN(plank, 3, 7) * 0.36;
      var batten = (u < 0.09 || u > 0.91 || v < 0.09 || v > 0.91) ? 0.72 : 1;
      var k = tone * batten * (0.72 + h * 0.5);
      return [168 * k, 122 * k, 76 * k];
    }, 0.82, 0.25);
  }
  function metalPBR() { /* painted barrel steel: ribs, scuffs, rust freckles */
    return pbrSet(256, function (u, v) {
      var rib = Math.pow(0.5 + 0.5 * Math.sin(v * Math.PI * 6), 3) * 0.35;
      return 0.5 + rib + fbmNoise(u * 30, v * 30, 3, 33) * 0.18;
    }, function (u, v, h) {
      var scuff = fbmNoise(u * 46 + 9, v * 46, 3, 55);
      var rust = cellular(u * 14, v * 14) < 0.16 ? 0.55 : 0;
      var k = 0.75 + h * 0.45;
      return [lerp(146 * k, 128, rust) * (0.8 + scuff * 0.35),
              lerp(52 * k, 74, rust) * (0.8 + scuff * 0.3),
              lerp(38 * k, 44, rust) * (0.8 + scuff * 0.3)];
    }, 0.48, 0.4);
  }
  function stonePBR() {
    return pbrSet(256, function (u, v) {
      return fbmNoise(u * 9, v * 9, 4, 61) * 0.8 + cellular(u * 7, v * 7) * 0.25;
    }, function (u, v, h) {
      var k = 0.62 + h * 0.62;
      return [138 * k, 132 * k, 122 * k];
    }, 0.95, 0.12);
  }
  window.AETHERIA_PBR = { make: pbrSet, wood: woodPBR, metal: metalPBR, stone: stonePBR };

  /* ---------- Effekseer equivalent: pooled GPU particle VFX ----------
     Two instanced point pools (soft dust, additive glow). One draw
     call each, zero allocation after init, per-particle size/alpha. */
  function makeVFX(capacity, additive) {
    var pos = new Float32Array(capacity * 3);
    var col = new Float32Array(capacity * 3);
    var size = new Float32Array(capacity);
    var alpha = new Float32Array(capacity);
    var vel = new Float32Array(capacity * 3);
    var life = new Float32Array(capacity), lifeMax = new Float32Array(capacity);
    var grav = new Float32Array(capacity), drag = new Float32Array(capacity);
    var grow = new Float32Array(capacity), baseA = new Float32Array(capacity);
    for (var i = 0; i < capacity; i++) pos[i * 3 + 1] = -200;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    var mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec3 aColor;attribute float aSize;' +
        'attribute float aAlpha;varying vec3 vC;varying float vA;' +
        'void main(){vC=aColor;vA=aAlpha;' +
        'vec4 mv=modelViewMatrix*vec4(position,1.0);' +
        'gl_PointSize=aSize*260.0/max(1.0,-mv.z);' +
        'gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'varying vec3 vC;varying float vA;' +
        'void main(){vec2 d=gl_PointCoord-vec2(0.5);' +
        'float fall=smoothstep(0.5,0.08,length(d));' +
        'gl_FragColor=vec4(vC,vA*fall);}'
    });
    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false; points.renderOrder = 6;
    scene.add(points);
    var cursor = 0, alive = 0;
    return {
      emit: function (x, y, z, vx, vy, vz, ttl, sz, r, g, b, a, gv, dr, gr) {
        var k = cursor; cursor = (cursor + 1) % capacity;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        vel[k * 3] = vx; vel[k * 3 + 1] = vy; vel[k * 3 + 2] = vz;
        col[k * 3] = r; col[k * 3 + 1] = g; col[k * 3 + 2] = b;
        size[k] = sz; life[k] = lifeMax[k] = ttl; baseA[k] = a;
        grav[k] = gv || 0; drag[k] = dr || 0; grow[k] = gr || 0;
      },
      burst: function (x, y, z, n, opt) {
        opt = opt || {};
        var spread = opt.spread || 2.2, up = opt.up || 2.4;
        var c = opt.color || [0.85, 0.75, 0.58];
        for (var i = 0; i < n; i++) {
          var a = rnd() * Math.PI * 2, sp = spread * (0.3 + rnd() * 0.7);
          this.emit(x + rr(-0.15, 0.15), y + rr(-0.1, 0.2), z + rr(-0.15, 0.15),
            Math.cos(a) * sp, up * (0.35 + rnd() * 0.85), Math.sin(a) * sp,
            (opt.ttl || 0.8) * (0.6 + rnd() * 0.8), (opt.size || 0.5) * rr(0.6, 1.5),
            c[0] * rr(0.8, 1.1), c[1] * rr(0.8, 1.1), c[2] * rr(0.8, 1.1),
            opt.alpha || 0.5, opt.gravity == null ? -2.2 : opt.gravity,
            opt.drag || 1.4, opt.grow || 0.7);
        }
      },
      update: function (dt) {
        alive = 0;
        for (var k = 0; k < capacity; k++) {
          if (life[k] <= 0) continue;
          life[k] -= dt;
          if (life[k] <= 0) { pos[k * 3 + 1] = -200; alpha[k] = 0; continue; }
          alive++;
          var dr = Math.max(0, 1 - drag[k] * dt);
          vel[k * 3] *= dr; vel[k * 3 + 2] *= dr;
          vel[k * 3 + 1] = vel[k * 3 + 1] * dr + grav[k] * dt;
          pos[k * 3] += vel[k * 3] * dt;
          pos[k * 3 + 1] += vel[k * 3 + 1] * dt;
          pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
          size[k] += grow[k] * dt;
          var f = life[k] / lifeMax[k];
          alpha[k] = baseA[k] * Math.min(1, f * 3) * Math.min(1, (1 - f) * 6 + 0.25);
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
        return alive;
      }
    };
  }
  var dust = makeVFX(Math.round(900 * TIER) + 120, false);
  var glow = makeVFX(Math.round(600 * TIER) + 80, true);
  window.AETHERIA_VFX = { dust: dust, glow: glow };

  /* ---------- Jolt equivalent: pooled rigid bodies ----------
     Crates, barrels and rocks with velocity, spin, gravity, ground
     bounce, friction, sleeping, body-body push and impulses from the
     player, horse and car. Crates/barrels are the godot_voxel-style
     destructibles: enough damage shatters them into voxel debris. */
  function groundY(x, z) { return Math.hypot(x - CM.x, z - CM.z) < 200 ? CM.y : groundAt(x, z); }
  var bodies = [], bodyMeshes = {}, debris = null, debrisBodies = [];
  var dummy = new THREE.Object3D();
  function addBodyMesh(kind, geo, mat, count) {
    var mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = !SOFTWARE_GL; mesh.receiveShadow = true;
    mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh); bodyMeshes[kind] = mesh;
    return mesh;
  }
  (function buildBodies() {
    var wood = woodPBR(), metal = metalPBR(), stone = stonePBR();
    var crateMat = std({ map: wood.map, normalMap: wood.normalMap,
      roughnessMap: wood.roughnessMap, roughness: 1, metalness: 0 });
    var barrelMat = std({ map: metal.map, normalMap: metal.normalMap,
      roughnessMap: metal.roughnessMap, roughness: 1, metalness: 0.55 });
    barrelMat.envMapIntensity = 0.7;
    var rockMat = std({ map: stone.map, normalMap: stone.normalMap,
      roughnessMap: stone.roughnessMap, roughness: 1, metalness: 0, flatShading: true });
    var spots = [];
    function cluster(cx, cz, n, kinds) {
      for (var i = 0; i < n; i++)
        spots.push({ x: cx + rr(-2.4, 2.4), z: cz + rr(-2.4, 2.4),
                     kind: kinds[Math.floor(rnd() * kinds.length)] });
    }
    cluster(TOWN.x + 7, TOWN.z + 5, 7, ['crate', 'crate', 'barrel']);
    cluster(TOWN.x - 8, TOWN.z - 6, 6, ['crate', 'barrel', 'rock']);
    cluster(4.5, 52, 5, ['crate', 'barrel']);            /* near spawn/campfire */
    cluster(-16, 30, 5, ['crate', 'rock', 'barrel']);    /* trail */
    cluster(93, -46, 6, ['crate', 'crate', 'barrel', 'rock']); /* homestead */
    cluster(riverX(0) + 21, 4, 4, ['crate', 'barrel']);  /* east bridge */
    cluster(CM.x - 34, CM.z + 18, 6, ['crate', 'barrel']);     /* circuit infield */
    cluster(CM.x + 40, CM.z - 22, 6, ['crate', 'crate', 'barrel']);
    if (TIER < 1) spots = spots.filter(function (_, i) { return i % 2 === 0; });
    var counts = { crate: 0, barrel: 0, rock: 0 };
    spots.forEach(function (s) { counts[s.kind]++; });
    addBodyMesh('crate', new THREE.BoxGeometry(0.74, 0.74, 0.74), crateMat, counts.crate);
    addBodyMesh('barrel', new THREE.CylinderGeometry(0.34, 0.34, 0.94, 18), barrelMat, counts.barrel);
    addBodyMesh('rock', window.SCAN_ROCK.lod2.clone().scale(0.46,0.4,0.46), MAT.scanRock, counts.rock);
    var slot = { crate: 0, barrel: 0, rock: 0 };
    spots.forEach(function (s) {
      var r = s.kind === 'barrel' ? 0.42 : (s.kind === 'rock' ? 0.5 : 0.52);
      var gy = groundY(s.x, s.z);
      bodies.push({
        kind: s.kind, slot: slot[s.kind]++, r: r,
        pos: new THREE.Vector3(s.x, gy + r * 0.92, s.z),
        vel: new THREE.Vector3(), axis: new THREE.Vector3(0, 1, 0),
        angle: rr(0, 6.28), spin: 0, mass: s.kind === 'rock' ? 6 : 1.4,
        hp: s.kind === 'crate' ? 26 : (s.kind === 'barrel' ? 20 : 1e9),
        home: { x: s.x, z: s.z }, broken: false, respawnT: 0, hitCd: 0,
        scale: s.kind === 'rock' ? rr(0.8, 1.35) : rr(0.9, 1.1)
      });
    });
    stats.bodies = bodies.length;
    /* voxel debris pool: little cubes that burst out of broken props */
    var dCount = Math.round(72 * TIER) + 12;
    debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16),
      std({ map: wood.map, roughness: 0.9 }), dCount);
    debris.castShadow = false; debris.frustumCulled = false;
    debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(debris);
    for (var i = 0; i < dCount; i++)
      debrisBodies.push({ pos: new THREE.Vector3(0, -50, 0), vel: new THREE.Vector3(),
        angle: 0, spin: 0, life: 0, slot: i });
    syncBodies(true);
  })();
  var debrisCursor = 0;
  function spawnDebris(x, y, z, n, power) {
    for (var i = 0; i < n; i++) {
      var d = debrisBodies[debrisCursor];
      debrisCursor = (debrisCursor + 1) % debrisBodies.length;
      d.pos.set(x + rr(-0.25, 0.25), y + rr(-0.1, 0.35), z + rr(-0.25, 0.25));
      d.vel.set(rr(-1, 1) * power, rr(1.6, 3.6), rr(-1, 1) * power);
      d.angle = rr(0, 6.28); d.spin = rr(-9, 9); d.life = rr(1.6, 2.8);
    }
  }
  function syncBodies(force) {
    bodies.forEach(function (b) {
      dummy.position.copy(b.pos);
      dummy.quaternion.setFromAxisAngle(b.axis, b.angle);
      var s = b.broken ? 0.0001 : b.scale;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      bodyMeshes[b.kind].setMatrixAt(b.slot, dummy.matrix);
    });
    Object.keys(bodyMeshes).forEach(function (k) {
      bodyMeshes[k].instanceMatrix.needsUpdate = true;
    });
    if (debris) {
      debrisBodies.forEach(function (d) {
        dummy.position.copy(d.pos);
        dummy.rotation.set(d.angle, d.angle * 0.7, 0);
        var s = d.life > 0 ? Math.min(1, d.life) : 0.0001;
        dummy.scale.set(s, s, s); dummy.updateMatrix();
        debris.setMatrixAt(d.slot, dummy.matrix);
      });
      debris.instanceMatrix.needsUpdate = true;
    }
  }
  function breakBody(b) {
    b.broken = true; b.respawnT = 26; stats.broken++;
    var p = b.pos;
    if (b.kind === 'barrel') {
      glow.burst(p.x, p.y + 0.3, p.z, Math.round(46 * TIER) + 10,
        { spread: 4.6, up: 5.2, ttl: 0.85, size: 0.85, alpha: 0.85,
          color: [1.0, 0.52, 0.16], gravity: -1.2, grow: 1.6 });
      dust.burst(p.x, p.y + 0.4, p.z, 22,
        { spread: 3.2, up: 3.4, ttl: 1.5, size: 1.1, alpha: 0.42,
          color: [0.22, 0.2, 0.19], gravity: 0.7, grow: 1.8 });
      bodies.forEach(function (o) {
        if (o === b || o.broken) return;
        var dx = o.pos.x - p.x, dz = o.pos.z - p.z, d = Math.hypot(dx, dz);
        if (d < 6.5 && d > 0.01) {
          var f = (6.5 - d) * 1.5 / o.mass;
          o.vel.x += dx / d * f; o.vel.z += dz / d * f; o.vel.y += f * 0.55;
          o.spin += rr(-4, 4); o.hp -= (6.5 - d) * 4;
        }
      });
      if (typeof noiseBurst === 'function') noiseBurst(0.5, 90, 0.22);
      bus.emit('barrelExploded', b);
    } else {
      dust.burst(p.x, p.y + 0.2, p.z, 20,
        { spread: 2.4, up: 2.6, ttl: 0.9, size: 0.6, alpha: 0.5,
          color: [0.72, 0.56, 0.36], gravity: -2.6 });
      spawnDebris(p.x, p.y, p.z, Math.round(10 * TIER) + 4, 2.6);
      if (typeof noiseBurst === 'function') noiseBurst(0.22, 320, 0.1);
      bus.emit('crateBroken', b);
    }
    syncBodies();
  }
  function impulse(b, vx, vy, vz, damage) {
    b.vel.x += vx / b.mass; b.vel.y += vy / b.mass; b.vel.z += vz / b.mass;
    b.axis.set(rr(-1, 1), rr(-0.3, 0.3), rr(-1, 1)).normalize();
    b.spin += rr(-3.5, 3.5);
    if (damage) {
      b.hp -= damage;
      if (b.hp <= 0 && !b.broken) breakBody(b);
    }
  }
  var activeRadius = 95;
  system('jolt-rigid-bodies', function (dt) {
    var px = P.pos.x, pz = P.pos.z;
    var carSpeed = driving ? Math.abs(carState.speed) : 0;
    var anyMoved = false;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (b.hitCd > 0) b.hitCd -= dt;
      if (b.broken) {
        b.respawnT -= dt;
        if (b.respawnT <= 0 && Math.hypot(px - b.home.x, pz - b.home.z) > 18) {
          b.broken = false;
          b.hp = b.kind === 'crate' ? 26 : 20;
          b.pos.set(b.home.x, groundY(b.home.x, b.home.z) + b.r * 0.92, b.home.z);
          b.vel.set(0, 0, 0); b.spin = 0; anyMoved = true;
        }
        continue;
      }
      var dPlayer = Math.hypot(b.pos.x - px, b.pos.z - pz);
      var moving = b.vel.lengthSq() > 0.002 || Math.abs(b.spin) > 0.02;
      /* impulses from actors */
      if (dPlayer < b.r + (driving ? 1.65 : riding ? 1.15 : 0.62)) {
        var dx = b.pos.x - px, dz = b.pos.z - pz;
        var d = Math.max(0.05, Math.hypot(dx, dz));
        if (driving && carSpeed > 2.5) {
          impulse(b, P.vel.x * 1.15 + dx / d * 3, 2.6 + carSpeed * 0.12,
                  P.vel.z * 1.15 + dz / d * 3, carSpeed * 2.4);
          dust.burst(b.pos.x, b.pos.y, b.pos.z, 8,
            { spread: 2, up: 2, ttl: 0.7, size: 0.7, alpha: 0.4 });
          if (typeof noiseBurst === 'function') noiseBurst(0.16, 200, 0.09);
        } else if (P.speedNow > 1.2) {
          impulse(b, P.vel.x * 0.85 + dx / d * 1.4, 1.5,
                  P.vel.z * 0.85 + dz / d * 1.4, riding ? 9 : 0);
        } else {
          b.pos.x = px + dx / d * (b.r + 0.62);
          b.pos.z = pz + dz / d * (b.r + 0.62);
        }
        moving = true;
      }
      /* sword hits shatter crates */
      if (typeof combat !== 'undefined' && combat.attack > 0 && b.hitCd <= 0 &&
          !driving && !riding && dPlayer < 2.3) {
        var fx = Math.sin(P.facing), fz = Math.cos(P.facing);
        if ((b.pos.x - px) * fx + (b.pos.z - pz) * fz > 0.4) {
          b.hitCd = 0.45;
          impulse(b, fx * 4.2, 2.2, fz * 4.2, 14);
          glow.burst(b.pos.x, b.pos.y + 0.3, b.pos.z, 7,
            { spread: 1.8, up: 1.6, ttl: 0.4, size: 0.34, alpha: 0.7,
              color: [1.0, 0.85, 0.5], gravity: -3 });
          moving = true;
        }
      }
      if (!moving && dPlayer > activeRadius) continue;
      if (moving) {
        anyMoved = true;
        var sub = 2, sdt = dt / sub;
        for (var sStep = 0; sStep < sub; sStep++) {
          b.vel.y -= 17.5 * sdt;
          b.pos.addScaledVector(b.vel, sdt);
          var gy = groundY(b.pos.x, b.pos.z) + b.r * 0.92 * b.scale;
          if (b.pos.y < gy) {
            b.pos.y = gy;
            if (b.vel.y < -1.4) {
              b.vel.y = -b.vel.y * 0.34;
              b.spin *= 0.6;
              if (b.vel.y > 1.6)
                dust.burst(b.pos.x, gy, b.pos.z, 4,
                  { spread: 0.9, up: 0.7, ttl: 0.55, size: 0.55, alpha: 0.32 });
            } else b.vel.y = 0;
            var fr = Math.max(0, 1 - 4.2 * sdt);
            b.vel.x *= fr; b.vel.z *= fr; b.spin *= Math.max(0, 1 - 3.2 * sdt);
          }
          b.angle += b.spin * sdt;
        }
        if (b.vel.lengthSq() < 0.004 && Math.abs(b.spin) < 0.05) {
          b.vel.set(0, 0, 0); b.spin = 0;
        }
      }
    }
    /* body-body separation (small N, only near the player) */
    for (var a = 0; a < bodies.length; a++) {
      var ba = bodies[a];
      if (ba.broken || Math.hypot(ba.pos.x - px, ba.pos.z - pz) > 40) continue;
      for (var c = a + 1; c < bodies.length; c++) {
        var bb = bodies[c];
        if (bb.broken) continue;
        var ddx = bb.pos.x - ba.pos.x, ddz = bb.pos.z - ba.pos.z;
        var rrSum = ba.r + bb.r, dd = ddx * ddx + ddz * ddz;
        if (dd > rrSum * rrSum || dd < 0.0001) continue;
        var dist = Math.sqrt(dd), push = (rrSum - dist) / dist * 0.5;
        ba.pos.x -= ddx * push; ba.pos.z -= ddz * push;
        bb.pos.x += ddx * push; bb.pos.z += ddz * push;
        var rel = (bb.vel.x - ba.vel.x) * ddx / dist +
                  (bb.vel.z - ba.vel.z) * ddz / dist;
        if (rel < 0) {
          ba.vel.x += ddx / dist * rel * 0.4; ba.vel.z += ddz / dist * rel * 0.4;
          bb.vel.x -= ddx / dist * rel * 0.4; bb.vel.z -= ddz / dist * rel * 0.4;
        }
        anyMoved = true;
      }
    }
    /* voxel debris physics */
    var debrisMoved = false;
    debrisBodies.forEach(function (d) {
      if (d.life <= 0) return;
      debrisMoved = true;
      d.life -= dt;
      d.vel.y -= 17.5 * dt;
      d.pos.addScaledVector(d.vel, dt);
      d.angle += d.spin * dt;
      var gy = groundY(d.pos.x, d.pos.z) + 0.09;
      if (d.pos.y < gy) {
        d.pos.y = gy;
        d.vel.y = Math.abs(d.vel.y) > 1.2 ? -d.vel.y * 0.35 : 0;
        d.vel.x *= 0.72; d.vel.z *= 0.72; d.spin *= 0.6;
      }
      if (d.life <= 0) d.pos.y = -50;
    });
    if (anyMoved || debrisMoved) syncBodies();
  });

  /* ---------- Terrain3D equivalent: sculptable dirt mounds ----------
     The land itself is baked map data (assets/maps/land*.json), so
     sculpting lives on deformable mound patches: drive or ride over
     one and it flattens with a dust burst; the brush API raises or
     lowers mounds in a radius, Terrain3D-brush style. */
  var mounds = [];
  (function buildMounds() {
    var mat = std({ map: texDirt, color: 0xa88a66, roughness: 1, metalness: 0 });
    mat.envMapIntensity = 0.03;
    var spots = [[-8, 44], [10, 34], [-24, 16], [-34, -2], [16, 8],
                 [62, -18], [88, -44], [CM.x - 20, CM.z + 30], [CM.x + 26, CM.z - 34]];
    spots.forEach(function (sp) {
      var radius = rr(2.2, 3.6), height = rr(0.5, 0.85);
      var rings = 6, segs = 22, posA = [], uvA = [], idxA = [];
      for (var rI = 0; rI <= rings; rI++) {
        for (var sI = 0; sI <= segs; sI++) {
          var a = sI / segs * Math.PI * 2, fr = rI / rings;
          var wob = 1 + (fbmNoise(Math.cos(a) * 2 + sp[0], Math.sin(a) * 2 + sp[1], 3, 71) - 0.5) * 0.35;
          var x = Math.cos(a) * radius * fr * wob, z = Math.sin(a) * radius * fr * wob;
          var y = height * Math.cos(fr * Math.PI * 0.5) *
                  (0.85 + fbmNoise(x * 0.8 + sp[0], z * 0.8, 2, 73) * 0.3);
          posA.push(x, Math.max(0, y), z); uvA.push(x * 0.3, z * 0.3);
        }
      }
      for (var r2 = 0; r2 < rings; r2++) for (var s2 = 0; s2 < segs; s2++) {
        var q = r2 * (segs + 1) + s2;
        idxA.push(q, q + segs + 1, q + 1, q + 1, q + segs + 1, q + segs + 2);
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(posA, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvA, 2));
      geo.setIndex(idxA); geo.computeVertexNormals();
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(sp[0], groundY(sp[0], sp[1]) - 0.04, sp[1]);
      mesh.receiveShadow = true; mesh.castShadow = false;
      scene.add(mesh);
      mounds.push({ mesh: mesh, x: sp[0], z: sp[1], radius: radius,
                    level: 1, target: 1 });
    });
  })();
  window.AETHERIA_SCULPT = function (x, z, radius, delta) {
    var touched = 0;
    mounds.forEach(function (m) {
      var d = Math.hypot(m.x - x, m.z - z);
      if (d < radius + m.radius) {
        m.target = clamp(m.target + delta * (1 - d / (radius + m.radius)), 0.12, 1.9);
        touched++;
      }
    });
    bus.emit('terrainSculpted', { x: x, z: z, touched: touched });
    return touched;
  };
  system('terrain3d-mounds', function (dt) {
    mounds.forEach(function (m) {
      var d = Math.hypot(P.pos.x - m.x, P.pos.z - m.z);
      if (d < m.radius * 0.8 && P.speedNow > 3 && m.target > 0.3) {
        m.target = Math.max(0.22, m.target - dt * (driving ? 0.55 : 0.3));
        if (rnd() < dt * 14)
          dust.burst(P.pos.x, groundY(P.pos.x, P.pos.z) + 0.35, P.pos.z, 3,
            { spread: 1.2, up: 1.1, ttl: 0.8, size: 0.8, alpha: 0.38,
              color: [0.66, 0.54, 0.38] });
      }
      if (Math.abs(m.level - m.target) > 0.002) {
        m.level = lerp(m.level, m.target, Math.min(1, dt * 2.4));
        m.mesh.scale.y = m.level;
      }
    });
  });

  /* ---------- FastNoiseLite scatter: grass, flowers, pebbles ----------
     Moisture-mask placement: dense in damp hollows, sparse on dry
     rises, never on road/river/city/cliff. One instanced draw each. */
  (function scatter() {
    if (SOFTWARE_GL) return;
    var tuftGeo = (function () {
      var posA = [], uvA = [], idxA = [], nA = [];
      [0, Math.PI / 2].forEach(function (ry, plane) {
        var c = Math.cos(ry), s = Math.sin(ry), base = plane * 4;
        [[-0.42, 0], [0.42, 0], [0.42, 0.62], [-0.42, 0.62]].forEach(function (p) {
          posA.push(p[0] * c, p[1], -p[0] * s);
          uvA.push(p[0] + 0.5, p[1] / 0.62);
          nA.push(s, 0.55, c);
        });
        idxA.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(posA, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nA, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvA, 2));
      g.setIndex(idxA);
      return g;
    })();
    var tuftMat = std({ map: (window.__grassTuftTex||texGrassBlade), alphaTest: 0.34, side: THREE.DoubleSide,
      roughness: 0.84, metalness: 0, emissive: 0x132206, emissiveIntensity: 0.22 });
    tuftMat.envMapIntensity = 0.36;
    window.__toolboxTuftMat = tuftMat;
    if (typeof patchLeafWind === 'function') patchLeafWind(tuftMat, 0.05, 0.62);
    var _prevTCompile = tuftMat.onBeforeCompile;
    tuftMat.onBeforeCompile = function (sh) {
      if (_prevTCompile) _prevTCompile(sh);
      sh.fragmentShader = sh.fragmentShader
        .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')
        .replace('normal *= faceDirection;', 'normal = normalize(normal);')
        .replace('normal = normal * faceDirection;', 'normal = normalize(normal);');
    };
    tuftMat.customProgramCacheKey = function () { return 'toolboxTuftImgSunlit2'; };
    var tuftCount = 0; /* consolidated into unified grassCarpet in vegetation.js */
    var flowerCount = Math.round(650 * TIER);
    var pebbleCount = Math.round(480 * TIER);
    var tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, Math.max(1, tuftCount));
    if (tuftCount === 0) tufts.visible = false;
    var flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0),
      std({ roughness: 0.65, emissive: 0x1a0d10 }), flowerCount);
    var pebbles = new THREE.InstancedMesh(
      window.SCAN_ROCK.lod2.clone().scale(0.11,0.09,0.11),
      MAT.scanRock, pebbleCount);
    [tufts, flowers, pebbles].forEach(function (m) {
      m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
      scene.add(m);
    });
    var col = new THREE.Color();
    function place(mesh, count, accept, yOff, sMin, sMax, colorFn) {
      var placed = 0, tries = 0;
      while (placed < count && tries++ < count * 14) {
        var a = rnd() * Math.PI * 2, rad = 6 + Math.pow(rnd(), 0.7) * 150;
        var x = Math.cos(a) * rad, z = Math.sin(a) * rad + 14;
        var h = heightAt(x, z);
        if (h < 0.45 || h > 24) continue;
        if (Math.abs(x - riverX(z)) < 7.5) continue;
        if (pathDist(x, z) < 3.4) continue;
        if (Math.hypot(x - 145, z - 95) < 82) continue;
        var slope = Math.abs(heightAt(x + 2, z) - h) + Math.abs(heightAt(x, z + 2) - h);
        if (slope > 1.15) continue;
        if (!accept(x, z)) continue;
        dummy.position.set(x, h + yOff, z);
        dummy.rotation.set(rr(-0.08, 0.08), rr(0, 6.28), rr(-0.08, 0.08));
        var s = rr(sMin, sMax);
        dummy.scale.set(s, s * rr(0.8, 1.3), s);
        dummy.updateMatrix();
        mesh.setMatrixAt(placed, dummy.matrix);
        mesh.setColorAt(placed, colorFn(x, z, col));
        placed++;
      }
      mesh.count = placed;
      stats.scatter += placed;
      return placed;
    }
    place(tufts, tuftCount, function (x, z) {
      return moistureAt(x, z) > 0.42 || cellular(x * 0.05, z * 0.05) < 0.32;
    }, -0.03, 0.8, 1.7, function (x, z, c) {
      var m = moistureAt(x, z);
      return c.setHSL(0.26 + m * 0.05, 0.52, 0.3 + m * 0.22);
    });
    var flowerCols = [0xffa8c8, 0xfff3d6, 0xf2c94c, 0xc9a8ff, 0xff8f6b];
    place(flowers, flowerCount, function (x, z) {
      return moistureAt(x + 60, z - 30) > 0.56;
    }, 0.16, 0.7, 1.35, function (x, z, c) {
      return c.set(flowerCols[Math.floor(rnd() * flowerCols.length)]);
    });
    place(pebbles, pebbleCount, function (x, z) {
      return cellular(x * 0.035 + 9, z * 0.035) < 0.4 || moistureAt(x, z) < 0.4;
    }, 0.02, 0.6, 1.9, function (x, z, c) {
      return c.setHSL(0.09, rr(0.05, 0.16), rr(0.34, 0.58));
    });
  })();

  /* ---------- Effekseer emitters wired to gameplay ---------- */
  var emitAcc = { car: 0, hoof: 0, foot: 0, ember: 0 };
  var prevGrounded = true, prevVy = 0;
  var nuggetSeen = (typeof nuggets !== 'undefined')
    ? nuggets.map(function (n) { return n.taken; }) : [];
  system('effekseer-vfx', function (dt, t) {
    var rate = stats.lod;
    if (driving && Math.abs(carState.speed) > 5) {
      var offroad = gameMode === 'open' && pathDist(P.pos.x, P.pos.z) > 4.2;
      var sliding = Math.abs(carState.steer) > 0.55 && Math.abs(carState.speed) > 11;
      if (offroad || sliding) {
        emitAcc.car += dt * 46 * rate;
        var fx = Math.sin(P.facing), fz = Math.cos(P.facing);
        while (emitAcc.car >= 1) {
          emitAcc.car -= 1;
          var side = rnd() < 0.5 ? -0.85 : 0.85;
          dust.emit(P.pos.x - fx * 1.55 + fz * side, groundY(P.pos.x, P.pos.z) + 0.3,
            P.pos.z - fz * 1.55 - fx * side,
            -P.vel.x * 0.16 + rr(-0.7, 0.7), rr(0.7, 1.9), -P.vel.z * 0.16 + rr(-0.7, 0.7),
            rr(0.7, 1.4), rr(0.55, 1.05), 0.72, 0.62, 0.47, 0.34, 0.55, 1.7, 1.5);
        }
      }
      var boosting = (keys.ShiftLeft || keys.ShiftRight || runToggle) &&
                     carState.speed > 12;
      if (boosting && rnd() < dt * 34 * rate) {
        var bx = Math.sin(P.facing), bz = Math.cos(P.facing);
        glow.emit(P.pos.x - bx * 2.6, groundY(P.pos.x, P.pos.z) + 0.36,
          P.pos.z - bz * 2.6, -bx * 7 + rr(-0.6, 0.6), rr(-0.2, 0.7),
          -bz * 7 + rr(-0.6, 0.6), rr(0.22, 0.45), rr(0.3, 0.55),
          0.55, 0.8, 1.0, 0.8, 0, 2.2, -0.4);
      }
    }
    if (riding && P.speedNow > 3.6) {
      emitAcc.hoof += dt * P.speedNow * 1.5 * rate;
      while (emitAcc.hoof >= 1) {
        emitAcc.hoof -= 1;
        dust.emit(P.pos.x + rr(-0.5, 0.5), groundY(P.pos.x, P.pos.z) + 0.18,
          P.pos.z + rr(-0.5, 0.5), rr(-0.5, 0.5), rr(0.5, 1.2), rr(-0.5, 0.5),
          rr(0.5, 1.0), rr(0.4, 0.75), 0.7, 0.6, 0.46, 0.3, 0.4, 1.6, 1.1);
      }
    }
    if (!riding && !driving && P.grounded && P.speedNow > 5.2) {
      emitAcc.foot += dt * 9 * rate;
      while (emitAcc.foot >= 1) {
        emitAcc.foot -= 1;
        dust.emit(P.pos.x + rr(-0.2, 0.2), groundY(P.pos.x, P.pos.z) + 0.14,
          P.pos.z + rr(-0.2, 0.2), rr(-0.4, 0.4), rr(0.4, 0.9), rr(-0.4, 0.4),
          rr(0.4, 0.8), rr(0.32, 0.55), 0.72, 0.63, 0.49, 0.28, 0.3, 1.8, 0.9);
      }
    }
    if (P.grounded && !prevGrounded && prevVy < -4.5) {
      dust.burst(P.pos.x, groundY(P.pos.x, P.pos.z) + 0.16, P.pos.z, 14,
        { spread: 1.7, up: 0.9, ttl: 0.75, size: 0.65, alpha: 0.4,
          color: [0.72, 0.62, 0.47], gravity: -0.6, grow: 1.3 });
      bus.emit('landed', { vy: prevVy });
    }
    prevGrounded = P.grounded; prevVy = P.vy;
    var fire = window.__campfire;
    if (fire && Math.hypot(P.pos.x - fire.x, P.pos.z - fire.z) < 55) {
      var night = typeof dayFactor !== 'undefined' ? 1 - dayFactor : 0;
      emitAcc.ember += dt * (7 + night * 13) * rate;
      while (emitAcc.ember >= 1) {
        emitAcc.ember -= 1;
        glow.emit(fire.x + rr(-0.3, 0.3), fire.y + 0.35, fire.z + rr(-0.3, 0.3),
          rr(-0.25, 0.25), rr(0.9, 1.9), rr(-0.25, 0.25),
          rr(0.9, 2.0), rr(0.1, 0.22), 1.0, 0.55, 0.2, 0.85, 0.55, 0.7, -0.03);
      }
    }
    if (typeof nuggets !== 'undefined') {
      nuggets.forEach(function (n, i) {
        if (n.taken && !nuggetSeen[i]) {
          nuggetSeen[i] = true;
          glow.burst(n.x, n.y + 0.3, n.z, 34,
            { spread: 1.7, up: 3.0, ttl: 1.05, size: 0.4, alpha: 0.9,
              color: [1.0, 0.82, 0.34], gravity: -2.4, grow: -0.1 });
          bus.emit('goldCollected', n);
        }
      });
    }
    stats.particles = dust.update(dt) + glow.update(dt);
  });

  /* ---------- Recast equivalent: navmesh + A* + crowd ----------
     Extra townsfolk first so the crowd is worth avoiding. */
  (function extraTownsfolk() {
    if (SOFTWARE_GL || typeof buildCharacter !== 'function') return;
    var defs = [
      { x: -44, z: -10.5, ry: 1.4, name: 'Bram',
        line: 'Bram: "Crates by the store are fair game, stranger — sword, horse or that red GT. Mind the red barrels though."',
        cfg: { coat: '#4a4238', shirt: '#d8c9a8', vest: '#33291e', pants: '#3e3a34',
               hat: '#5a4630', scarf: '#8a6a3c', hair: 0x2a1c10, skin: '#c68e64' } },
      { x: -44, z: -17.5, ry: -1.4, name: 'Wren',
        line: 'Wren: "The GT by the trail? Ember-red, clearcoat like still water. Press E and mind the dirt mounds."',
        cfg: { coat: '#31505a', shirt: '#e8dcc2', vest: '#22333a', pants: '#4c4038',
               hat: '#7a5a34', scarf: '#c2a24c', hair: 0x6b3a1a, skin: '#d9a878', rifle: false } },
      { x: -38, z: -23, ry: 2.8, name: 'Tomas',
        line: 'Tomas: "We walk the town paths now, no more cutting through walls. Recast would be proud."',
        cfg: { coat: '#5d4a2e', shirt: '#e0d0ae', vest: '#40341f', pants: '#42506b',
               hat: '#33261a', scarf: '#7a8a5a', hair: 0x1c120a, skin: '#a06a42' } },
      { x: 89, z: -49, ry: -0.6, name: 'Ada',
        line: 'Ada: "June and I keep the homestead. Gold glints up on Pine Ridge when the light is right."',
        cfg: { coat: '#6d3a4a', shirt: '#e6d7bd', vest: '#4a2c38', pants: '#4c4038',
               hat: '#8a6a3c', scarf: '#b08a3e', hair: 0x3a2410, skin: '#b57e56', rifle: false } }
    ];
    defs.forEach(function (d, i) {
      try {
        d.cfg.simple = true; /* townsfolk LOD: full rig was ~116 draws each */
        var c = buildCharacter(d.cfg);
        c.root.userData.streamLive = true;
        c.root.userData.streamDist = 75;
        c.root.position.set(d.x, heightAt(d.x, d.z), d.z);
        c.root.rotation.y = d.ry;
        scene.add(c.root);
        var col = { x: d.x, z: d.z, r: 0.45 };
        colliders.push(col);
        npcs.push({ c: c, x: d.x, z: d.z, ry: d.ry, name: d.name, line: d.line,
                    phase: 4 + i * 1.7, wave: 0 });
      } catch (e) { /* a missing townsfolk never blocks the game */ }
    });
  })();

  var nav = null;
  (function buildNav() {
    var minX = -78, maxX = 128, minZ = -88, maxZ = 88, cell = 2;
    var W = Math.ceil((maxX - minX) / cell), H = Math.ceil((maxZ - minZ) / cell);
    var walk = new Uint8Array(W * H);
    var npcColliders = [];
    npcs.forEach(function (n) {
      for (var i = 0; i < colliders.length; i++) {
        var c = colliders[i];
        if (Math.abs(c.x - n.x) < 0.01 && Math.abs(c.z - n.z) < 0.01 && c.r === 0.45) {
          npcColliders.push(c); n.__collider = c; break;
        }
      }
    });
    for (var gz = 0; gz < H; gz++) for (var gx = 0; gx < W; gx++) {
      var x = minX + (gx + 0.5) * cell, z = minZ + (gz + 0.5) * cell;
      var h = heightAt(x, z);
      if (h < 0.4 || h > 26) continue;
      if (Math.hypot(x - 145, z - 95) < 80) continue;
      var slope = Math.abs(heightAt(x + 2, z) - h) + Math.abs(heightAt(x, z + 2) - h);
      if (slope > 1.5) continue;
      if (Math.abs(x - riverX(z)) < 6.5 && Math.abs(z) > 3.2) continue;
      walk[gz * W + gx] = 1;
    }
    colliders.forEach(function (c) {
      if (npcColliders.indexOf(c) >= 0 || c.r === undefined || c.r <= 0) return;
      var rad = c.r + 0.4;
      var x0 = Math.max(0, Math.floor((c.x - rad - minX) / cell));
      var x1 = Math.min(W - 1, Math.floor((c.x + rad - minX) / cell));
      var z0 = Math.max(0, Math.floor((c.z - rad - minZ) / cell));
      var z1 = Math.min(H - 1, Math.floor((c.z + rad - minZ) / cell));
      for (var gz2 = z0; gz2 <= z1; gz2++) for (var gx2 = x0; gx2 <= x1; gx2++) {
        var wx = minX + (gx2 + 0.5) * cell, wz = minZ + (gz2 + 0.5) * cell;
        if (Math.hypot(wx - c.x, wz - c.z) < rad) walk[gz2 * W + gx2] = 0;
      }
    });
    boxes.forEach(function (b) {
      var reach = Math.max(b.hw, b.hd) + 1.2;
      var x0 = Math.max(0, Math.floor((b.x - reach - minX) / cell));
      var x1 = Math.min(W - 1, Math.floor((b.x + reach - minX) / cell));
      var z0 = Math.max(0, Math.floor((b.z - reach - minZ) / cell));
      var z1 = Math.min(H - 1, Math.floor((b.z + reach - minZ) / cell));
      var cos = Math.cos(-b.rot), sin = Math.sin(-b.rot);
      for (var gz3 = z0; gz3 <= z1; gz3++) for (var gx3 = x0; gx3 <= x1; gx3++) {
        var wx = minX + (gx3 + 0.5) * cell - b.x;
        var wz = minZ + (gz3 + 0.5) * cell - b.z;
        var lx = wx * cos - wz * sin, lz = wx * sin + wz * cos;
        if (Math.abs(lx) < b.hw + 0.45 && Math.abs(lz) < b.hd + 0.45)
          walk[gz3 * W + gx3] = 0;
      }
    });
    var cells = 0;
    for (var i = 0; i < walk.length; i++) cells += walk[i];
    stats.navCells = cells;
    nav = { minX: minX, minZ: minZ, cell: cell, W: W, H: H, walk: walk };
  })();
  function navCell(x, z) {
    var gx = clamp(Math.floor((x - nav.minX) / nav.cell), 0, nav.W - 1);
    var gz = clamp(Math.floor((z - nav.minZ) / nav.cell), 0, nav.H - 1);
    if (nav.walk[gz * nav.W + gx]) return [gx, gz];
    for (var r = 1; r <= 4; r++)
      for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) {
        var ax = gx + i, az = gz + j;
        if (ax < 0 || az < 0 || ax >= nav.W || az >= nav.H) continue;
        if (nav.walk[az * nav.W + ax]) return [ax, az];
      }
    return null;
  }
  function navPath(x0, z0, x1, z1) {
    if (!nav) return null;
    var start = navCell(x0, z0), goal = navCell(x1, z1);
    if (!start || !goal) return null;
    var W = nav.W, H = nav.H;
    var gScore = new Float32Array(W * H).fill(Infinity);
    var came = new Int32Array(W * H).fill(-1);
    var closed = new Uint8Array(W * H);
    var heap = [], heapF = [];
    function push(idx, f) {
      heap.push(idx); heapF.push(f);
      var i = heap.length - 1;
      while (i > 0) {
        var p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        var ti = heap[p]; heap[p] = heap[i]; heap[i] = ti;
        var tf = heapF[p]; heapF[p] = heapF[i]; heapF[i] = tf;
        i = p;
      }
    }
    function pop() {
      var top = heap[0], last = heap.pop(), lastF = heapF.pop();
      if (heap.length) {
        heap[0] = last; heapF[0] = lastF;
        var i = 0;
        for (;;) {
          var l = i * 2 + 1, r = l + 1, m = i;
          if (l < heap.length && heapF[l] < heapF[m]) m = l;
          if (r < heap.length && heapF[r] < heapF[m]) m = r;
          if (m === i) break;
          var ti = heap[m]; heap[m] = heap[i]; heap[i] = ti;
          var tf = heapF[m]; heapF[m] = heapF[i]; heapF[i] = tf;
          i = m;
        }
      }
      return top;
    }
    var sIdx = start[1] * W + start[0], gIdx = goal[1] * W + goal[0];
    gScore[sIdx] = 0; push(sIdx, 0);
    var dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
                [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    var guard = 0;
    while (heap.length && guard++ < 9000) {
      var cur = pop();
      if (cur === gIdx) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      var cx = cur % W, cz = (cur / W) | 0;
      for (var d = 0; d < 8; d++) {
        var nx = cx + dirs[d][0], nz = cz + dirs[d][1];
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        var nIdx = nz * W + nx;
        if (!nav.walk[nIdx] || closed[nIdx]) continue;
        var ng = gScore[cur] + dirs[d][2];
        if (ng < gScore[nIdx]) {
          gScore[nIdx] = ng; came[nIdx] = cur;
          var hx = nx - goal[0], hz = nz - goal[1];
          push(nIdx, ng + Math.sqrt(hx * hx + hz * hz));
        }
      }
    }
    if (came[gIdx] === -1 && gIdx !== sIdx) return null;
    var path = [], at = gIdx;
    while (at !== -1) {
      path.push({ x: nav.minX + ((at % W) + 0.5) * nav.cell,
                  z: nav.minZ + (((at / W) | 0) + 0.5) * nav.cell });
      if (at === sIdx) break;
      at = came[at];
    }
    path.reverse();
    /* string-pull: drop waypoints with clear line of sight */
    var smooth = [], anchor = { x: x0, z: z0 };
    for (var i = 1; i < path.length; i++) {
      if (!navLOS(anchor.x, anchor.z, path[i].x, path[i].z)) {
        smooth.push(path[i - 1]); anchor = path[i - 1];
      }
    }
    smooth.push({ x: x1, z: z1 });
    return smooth;
  }
  function navLOS(x0, z0, x1, z1) {
    var dist = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(dist / 1.2);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var c = navCell(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
      if (!c) return false;
      var wx = nav.minX + (c[0] + 0.5) * nav.cell;
      var wz = nav.minZ + (c[1] + 0.5) * nav.cell;
      if (Math.hypot(wx - (x0 + (x1 - x0) * t), wz - (z0 + (z1 - z0) * t)) > 1.6)
        return false;
    }
    return true;
  }
  window.AETHERIA_NAV = { path: navPath, cells: function () { return stats.navCells; } };

  /* waypoints on the authored map (mapdesign.js): plaza, main
     street, cross lane to the water tower, spawn camp, homestead */
  var POIS = [
    { x: -40, z: -14 }, { x: -40, z: -24 }, { x: -40, z: -4 },
    { x: -44, z: -14 }, { x: -27, z: -14 }, { x: -40, z: 4 },
    { x: -30, z: 8 }, { x: -16, z: 30 },
    { x: 2, z: 50 }, { x: 6, z: 44 }, { x: 93, z: -50 }, { x: 98, z: -58 },
    { x: riverX(0) - 20, z: 3 }
  ];
  npcs.forEach(function (n) {
    n.__brain = { state: 'idle', timer: rr(1.5, 6), path: null, wp: 0,
                  homeX: n.x, homeZ: n.z, headYaw: 0, lean: 0 };
  });
  system('recast-crowd+ozz-blend', function (dt, t) {
    npcs.forEach(function (n, idx) {
      var b = n.__brain;
      if (!b) return;
      n.wanderT = 999; /* the crowd brain owns strolling now */
      if (n.__collider) { n.__collider.x = n.x; n.__collider.z = n.z; }
      var pd = Math.hypot(P.pos.x - n.x, P.pos.z - n.z);
      if (pd < 3.4 && !driving) {
        n.walking = false;
        n.ry = Math.atan2(P.pos.x - n.x, P.pos.z - n.z);
        b.state = 'idle'; b.timer = Math.max(b.timer, 1.6);
      } else if (b.state === 'idle') {
        n.walking = false;
        b.timer -= dt;
        if (b.timer <= 0 && pd > 6) {
          var near = POIS.filter(function (p) {
            return Math.hypot(p.x - b.homeX, p.z - b.homeZ) < 68;
          });
          var dest = near.length && rnd() < 0.72
            ? near[Math.floor(rnd() * near.length)]
            : { x: b.homeX + rr(-11, 11), z: b.homeZ + rr(-11, 11) };
          b.path = navPath(n.x, n.z, dest.x + rr(-2, 2), dest.z + rr(-2, 2));
          b.wp = 0;
          if (b.path && b.path.length) b.state = 'walk';
          else b.timer = rr(2, 5);
        }
      } else if (b.state === 'walk' && b.path) {
        var wp = b.path[b.wp];
        if (!wp) { b.state = 'idle'; b.timer = rr(3, 8); n.walking = false; }
        else {
          n.walking = true; n.tx = wp.x; n.tz = wp.z;
          if (Math.hypot(wp.x - n.x, wp.z - n.z) < 0.95) b.wp++;
        }
      }
      /* crowd separation + obstacle avoidance steering */
      if (n.walking) {
        npcs.forEach(function (o) {
          if (o === n) return;
          var dx = n.x - o.x, dz = n.z - o.z, d = Math.hypot(dx, dz);
          if (d > 0.01 && d < 1.5) {
            n.x += dx / d * (1.5 - d) * dt * 1.6;
            n.z += dz / d * (1.5 - d) * dt * 1.6;
          }
        });
        if (typeof collidersNear === 'function') {
          var nearCols = collidersNear(n.x, n.z);
          for (var ci = 0; ci < nearCols.length; ci++) {
            var c = nearCols[ci];
            if (c === n.__collider || c.r === undefined || c.r <= 0) continue;
            var cdx = n.x - c.x, cdz = n.z - c.z;
            var cd = Math.hypot(cdx, cdz), minD = c.r + 0.55;
            if (cd > 0.01 && cd < minD) {
              n.x += cdx / cd * (minD - cd) * dt * 2.2;
              n.z += cdz / cd * (minD - cd) * dt * 2.2;
            }
          }
        }
      }
      /* ozz-style additive layer over the base pose: breathing,
         speed lean and smooth head tracking, blended by weight */
      if (n.c && n.c.body && n.c.head) {
        var walkW = n.walking ? 1 : 0;
        b.lean = lerp(b.lean, walkW * 0.055, Math.min(1, dt * 3));
        n.c.body.rotation.x += b.lean + Math.sin(t * 1.35 + idx * 2.1) * 0.012;
        var targetYaw = 0;
        if (pd < 11) {
          var rel = Math.atan2(P.pos.x - n.x, P.pos.z - n.z) - n.c.root.rotation.y;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          targetYaw = clamp(rel, -0.72, 0.72);
        }
        b.headYaw = lerp(b.headYaw, targetYaw, Math.min(1, dt * 4.5));
        n.c.head.rotation.y = b.headYaw;
      }
    });
  });

  /* ---------- meshoptimizer equivalent: LOD / quality governor ----------
     Watches frame time and scales particle emission + rigid-body
     active radius before it ever touches resolution (the renderer
     already owns dynamic resolution). Props are authored low-poly
     and instanced: one draw call per kind, like a decimated LOD0. */
  var frameEma = 16.7;
  system('meshopt-lod-governor', function (dt) {
    frameEma = frameEma * 0.94 + Math.min(50, dt * 1000) * 0.06;
    var target = frameEma < 17.5 ? 1 : frameEma < 24 ? 0.7 :
                 frameEma < 34 ? 0.45 : 0.28;
    stats.lod = lerp(stats.lod, target, 0.03);
    activeRadius = 45 + stats.lod * 60;
  });

  /* ---------- run every system from the world updater ---------- */
  surrealUpdaters.push(function (dt, t) {
    for (var i = 0; i < systems.length; i++) {
      try { systems[i].update(dt, t); }
      catch (e) {
        if (window.console) console.warn('toolbox', systems[i].name, e);
        systems.splice(i, 1); i--;
      }
    }
  });
  bus.emit('toolboxReady', stats);
})();
