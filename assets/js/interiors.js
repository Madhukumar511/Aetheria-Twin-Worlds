/* AETHERIA — Twin Worlds · assets/js/interiors.js
   Loads real enterable GLB buildings (saloon-enterable.glb, safehouse-enterable.glb),
   registers exact 4-wall solid boundaries leaving open doorways, adds interior
   lantern light, and shows the contextual Enter/Exit button + minimap/world-map pins. */
(function initInteriors() {
  var DEFS = [
    {
      id: 'saloon',
      name: 'Dustfall Saloon',
      file: 'assets/models/saloon-enterable.glb',
      x: -13.5, z: -26.5, ry: 0.0,
      W: 11.0, D: 9.0, doorW: 2.4
    }
  ];

  var list = [];
  window.__enterableBuildings = list;
  var nearDef = null, insideDef = null;
  var promptEl = document.getElementById('enterablePrompt');

  function addWallBoxes(def, gy) {
    var s = Math.sin(def.ry), c = Math.cos(def.ry);
    function toWorld(lx, lz) {
      return { x: def.x + lx * c + lz * s, z: def.z - lx * s + lz * c };
    }
    var wt = 0.38;
    var segW = (def.W - def.doorW) / 2;
    var wallList = [
      // Back wall (-Z)
      { lx: 0, lz: -def.D / 2 + 0.16, hw: def.W / 2, hd: wt },
      // Left wall (-X)
      { lx: -def.W / 2 + 0.16, lz: 0, hw: wt, hd: def.D / 2 },
      // Right wall (+X)
      { lx: def.W / 2 - 0.16, lz: 0, hw: wt, hd: def.D / 2 },
      // Front left & right walls leaving open doorway centered at lx = 0
      { lx: -def.W / 2 + segW / 2, lz: def.D / 2 - 0.16, hw: segW / 2, hd: wt },
      { lx: def.W / 2 - segW / 2, lz: def.D / 2 - 0.16, hw: segW / 2, hd: wt }
    ];
    wallList.forEach(function (w) {
      var p = toWorld(w.lx, w.lz);
      boxes.push({ x: p.x, z: p.z, hw: w.hw, hd: w.hd, rot: def.ry, y: gy, skirt: 1.0, enterableWall: def.id });
    });
  }

  function loadBuilding(def) {
    var s = Math.sin(def.ry), c = Math.cos(def.ry);
    function cornerY(lx, lz) { return heightAt(def.x + lx * c + lz * s, def.z - lx * s + lz * c); }
    var hw = def.W * 0.48, hd = def.D * 0.48;
    var gy = Math.max(heightAt(def.x, def.z), cornerY(-hw, -hd), cornerY(hw, -hd), cornerY(-hw, hd), cornerY(hw, hd)) + 0.08;
    def.gy = gy;
    def.doorX = def.x + (def.D / 2 + 1.2) * s;
    def.doorZ = def.z + (def.D / 2 + 1.2) * c;
    def.inX = def.x + 1.4 * s;
    def.inZ = def.z + 1.4 * c;
    def.outX = def.x + (def.D / 2 + 2.8) * s;
    def.outZ = def.z + (def.D / 2 + 2.8) * c;

    addWallBoxes(def, gy);
    list.push(def);

    if (typeof window.__refreshGrassNear === 'function') {
      window.__refreshGrassNear(def.x, def.z, Math.max(def.W, def.D) * 0.95 + 2.5);
    }

    if (!THREE.GLTFLoader) return;
    var loader = new THREE.GLTFLoader();
    loader.load(def.file + (window.AETHERIA_ASSET_V || ''), function (gltf) {
      var root = gltf.scene;
      root.name = 'enterable-' + def.id;
      root.position.set(def.x, gy, def.z);
      root.rotation.y = def.ry;
      var hwS = def.W * 0.5 + 0.25, hdS = def.D * 0.5 + 0.25;
      var minH = Math.min(cornerY(-hwS, -hdS), cornerY(hwS, -hdS), cornerY(-hwS, hdS), cornerY(hwS, hdS), gy);
      var skirtH = (gy - minH) + 1.4;
      var plinthS = new THREE.Mesh(new THREE.BoxGeometry(def.W + 0.45, skirtH, def.D + 0.45), MAT.stone);
      plinthS.position.set(0, -skirtH / 2 + 0.14, 0);
      plinthS.receiveShadow = true;
      root.add(plinthS);
      root.traverse(function (o) {
        if (o.isMesh) {
          o.castShadow = IS_DESKTOP;
          o.receiveShadow = true;
          /* Gentle warm ambient lantern bounce inside roofed rooms (zero extra PointLights!) */
          var mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          mats.forEach(function (m) {
            if (!m || m.userData._warmed) return;
            m.userData._warmed = true;
            var nm = (m.name || '').toLowerCase();
            if (nm.indexOf('glass') >= 0 || nm.indexOf('win') >= 0) {
              if (m.emissive) { m.emissive.setHex(0xffd28a); m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.95); }
              if (m.roughness !== undefined) m.roughness = 0.14;
              if (m.metalness !== undefined) m.metalness = Math.max(m.metalness, 0.45);
              m.envMapIntensity = 1.9;
            } else if (nm.indexOf('glow') >= 0 || nm.indexOf('lamp') >= 0) {
              if (m.emissive) { m.emissive.setHex(0xffd28a); m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 1.35); }
              m.envMapIntensity = 1.1;
            } else if (m.emissive) {
              m.emissive.setHex(0x523c26);
              m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.34);
              m.envMapIntensity = 0.45;
            }
          });
        }
      });
      scene.add(root);
      def.mesh = root;
      if (typeof window.__refreshGrassNear === 'function') {
        window.__refreshGrassNear(def.x, def.z, Math.max(def.W, def.D) * 0.95 + 2.5);
      }
    });
  }

  DEFS.forEach(loadBuilding);

  function enterOrExit(def) {
    if (!def) return;
    if (typeof driving !== 'undefined' && driving) return;
    if (typeof riding !== 'undefined' && riding) return;
    if (insideDef === def) {
      P.pos.set(def.outX, heightAt(def.outX, def.outZ), def.outZ);
      P.facing = def.ry;
      insideDef = null;
      if (typeof toast === 'function') toast('Exited ' + def.name, '');
    } else {
      P.pos.set(def.inX, def.gy + 0.18, def.inZ);
      P.facing = def.ry + Math.PI;
      insideDef = def;
      if (typeof window.__refreshGrassNear === 'function') {
        window.__refreshGrassNear(def.x, def.z, Math.max(def.W, def.D) * 0.95 + 2.5);
      }
      if (typeof toast === 'function') toast('Inside ' + def.name, 'Walk out the door or tap Exit');
    }
    P.vel.set(0, 0, 0);
    if (typeof tone === 'function') tone(320, 0.11, 0.04, 'triangle');
  }

  if (promptEl) {
    promptEl.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      enterOrExit(insideDef || nearDef);
    });
  }

  window.enterBuildingById = function (id) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        insideDef = null;
        enterOrExit(list[i]);
        return true;
      }
    }
    return false;
  };

  if (typeof surrealUpdaters !== 'undefined') {
    surrealUpdaters.push(function () {
      if (!promptEl || typeof P === 'undefined' || !started) {
        if (promptEl) promptEl.classList.remove('show');
        return;
      }
      if ((typeof driving !== 'undefined' && driving) || (typeof riding !== 'undefined' && riding)) {
        promptEl.classList.remove('show');
        return;
      }
      var best = null, bd = 4.6;
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        var d = Math.hypot(P.pos.x - b.doorX, P.pos.z - b.doorZ);
        if (d < bd) { bd = d; best = b; }
      }
      nearDef = best;
      if (insideDef) {
        var din = Math.hypot(P.pos.x - insideDef.x, P.pos.z - insideDef.z);
        if (din > Math.max(insideDef.W, insideDef.D) * 0.72) insideDef = null;
      }
      var target = insideDef || nearDef;
      if (target) {
        promptEl.textContent = insideDef ? ('Exit ' + target.name) : ('Enter ' + target.name);
        promptEl.classList.add('show');
      } else {
        promptEl.classList.remove('show');
      }
    });
  }
})();
