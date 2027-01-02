/* AETHERIA — Twin Worlds · assets/js/npcs20.js
   Replaces legacy procedural NPCs with the 20 animated 17-bone rigged GLB NPCs
   (10 Frontier, 10 Neon City) and the 4 fused NPC workplace buildings from
   feature/npc-pack-20. Includes lazy distance streaming, AnimationMixer state
   machine (Task_* -> Walk -> Talk / Idle), sunk base slabs, invisible collision
   boxes, blank signboard overlays, and role services (Wardrobe, Heal, Buff). */
(function () {
  'use strict';

  var V = window.AETHERIA_ASSET_V || '?v=20270102j';

  /* 4 NPC Workplace Buildings — exact dimensions & -Z front orientation from docs/npc-buildings.md.
     Three.js Y-rotation of local -Z front:
       ry = -Math.PI/2 -> faces +X (East, for WEST side of a N-S road)
       ry = +Math.PI/2 -> faces -X (West, for EAST side of a N-S road)
       ry =  Math.PI   -> faces +Z (South, for NORTH side of an E-W road)
       ry =  0         -> faces -Z (North, for SOUTH side of an E-W road) */
  var BUILDING_DEFS = [
    {
      id: 'elias-forge',
      name: "Elias Thorn's Forge",
      file: 'assets/models/npc-buildings/building-01-elias-forge.glb',
      x: -50.5, z: -50.0, ry: -Math.PI / 2,
      w: 9.0, d: 9.1, h: 5.8,
      signText: 'FORGE', signY: 3.9, signZ: -3.2,
      colBoxes: [{ ox: 0, oz: 1.3, hw: 4.3, hd: 3.1 }],
      doorOffset: { x: 0, z: -4.2 }
    },
    {
      id: 'rosa-saloon',
      name: "Rosa Delgado's Saloon",
      file: 'assets/models/npc-buildings/building-02-rosa-saloon.glb',
      x: -50.5, z: -38.5, ry: -Math.PI / 2,
      w: 10.0, d: 9.5, h: 7.4,
      signText: 'SALOON', signY: 4.95, signZ: -3.9,
      colBoxes: [{ ox: 0, oz: 0.4, hw: 4.8, hd: 4.1 }],
      doorOffset: { x: 0, z: -4.6 }
    },
    {
      id: 'june-clinic',
      name: "Dr June Park's Clinic",
      file: 'assets/models/npc-buildings/building-04-june-clinic.glb',
      x: -29.5, z: -38.5, ry: Math.PI / 2,
      w: 9.0, d: 9.1, h: 5.1,
      signText: 'CLINIC', signY: 3.6, signZ: -3.5,
      colBoxes: [{ ox: 0, oz: 0.3, hw: 4.3, hd: 4.0 }],
      doorOffset: { x: 0, z: -4.4 }
    },
    {
      id: 'sofia-boutique',
      name: "Sofia's Boutique",
      file: 'assets/models/npc-buildings/building-03-sofia-boutique.glb',
      x: 126.0, z: 80.5, ry: Math.PI,
      w: 9.0, d: 8.5, h: 6.9,
      signText: "SOFIA'S BOUTIQUE", signY: 4.35, signZ: -3.85,
      colBoxes: [{ ox: 0, oz: 0.3, hw: 4.3, hd: 3.9 }],
      doorOffset: { x: 0, z: -4.3 }
    }
  ];

  /* All 20 Rigged Animated NPCs — exact filenames, heights, roles, Task clips & dialogue hooks */
  var NPC20_DEFS = [
    /* --- Frontier (10) --- */
    { id: 1, name: 'Elias Thorn', role: 'Blacksmith', file: 'npc-01-elias-thorn-blacksmith.glb', h: 1.86, task: 'Task_Hammer',
      x: -45.2, z: -50.0, ry: Math.PI / 2, service: 'repair',
      line: 'Steel remembers every bad swing, Wade.' },
    { id: 2, name: 'Mara Quinn', role: 'Stable Master', file: 'npc-02-mara-quinn-stable-master.glb', h: 1.72, task: 'Task_Brush',
      x: -31.5, z: -4.5, ry: -Math.PI / 2, service: 'horse',
      line: 'Your horse trusts you. Don’t make him regret it.' },
    { id: 3, name: 'Rosa Delgado', role: 'Saloon Keeper', file: 'npc-03-rosa-delgado-saloon-keeper.glb', h: 1.68, task: 'Task_WipeCounter',
      x: -45.2, z: -38.5, ry: Math.PI / 2, service: 'saloon',
      line: 'Every secret in Dustfall pays rent here.' },
    { id: 4, name: 'Sheriff Caleb Hart', role: 'Sheriff', file: 'npc-04-caleb-hart-sheriff.glb', h: 1.84, task: 'Task_PatrolWarn',
      x: -40.0, z: -22.0, ry: 0, patrol: { x1: -40.0, z1: -46.0, x2: -40.0, z2: -6.0 },
      line: 'Aetheria is wild enough without you helping.' },
    { id: 5, name: 'Dr June Park', role: 'Frontier Doctor', file: 'npc-05-june-park-frontier-doctor.glb', h: 1.65, task: 'Task_CheckPatient',
      x: -34.8, z: -38.5, ry: -Math.PI / 2, service: 'heal',
      line: 'Sit. Bleeding heroes make poor decisions.' },
    { id: 6, name: 'Tomas Reed', role: 'Trader', file: 'npc-06-tomas-reed-trader.glb', h: 1.76, task: 'Task_ArrangeGoods',
      x: -44.2, z: -15.0, ry: Math.PI / 2,
      line: 'For you, friend, only slightly unfair price.' },
    { id: 7, name: 'Priya Nair', role: 'Farmer', file: 'npc-07-priya-nair-farmer.glb', h: 1.62, task: 'Task_WaterCrops',
      x: -36.5, z: 16.0, ry: 0.4,
      line: 'Rain is late, but hope is stubborn.' },
    { id: 8, name: 'Jonah Pike', role: 'Hunter', file: 'npc-08-jonah-pike-hunter.glb', h: 1.82, task: 'Task_TrackCrouch',
      x: -19.0, z: 38.0, ry: 2.4,
      line: 'Everything leaves a story in mud.' },
    { id: 9, name: 'Lila Brooks', role: 'Ferry Keeper', file: 'npc-09-lila-brooks-ferry-keeper.glb', h: 1.70, task: 'Task_CastLine',
      x: 31.5, z: 2.5, ry: Math.PI / 2,
      line: 'River gives, river takes. Mind the current.' },
    { id: 10, name: 'Old Ben Carter', role: 'Prospector', file: 'npc-10-ben-carter-prospector.glb', h: 1.74, task: 'Task_StoryTell',
      x: -45.2, z: -35.0, ry: Math.PI * 0.42,
      line: 'I buried gold once. Forgot where. Or did I?' },

    /* --- Neon City (10) --- */
    { id: 11, name: 'Kenji Sato', role: 'Mechanic', file: 'npc-11-kenji-sato-mechanic.glb', h: 1.74, task: 'Task_FixEngine',
      x: 116.0, z: 86.0, ry: 0,
      line: 'Your supercar sounds angry. Good angry or bad angry?' },
    { id: 12, name: 'Aisha Khan', role: 'Cafe Owner', file: 'npc-12-aisha-khan-cafe-owner.glb', h: 1.66, task: 'Task_ServeClean',
      x: 164.0, z: 86.2, ry: 0, service: 'cafe',
      line: 'Sit, Nova. City can wait five minutes.' },
    { id: 13, name: 'Leo Martins', role: 'Street Musician', file: 'npc-13-leo-martins-street-musician.glb', h: 1.78, task: 'Task_PlayMusic',
      x: 145.0, z: 88.2, ry: 0,
      line: 'Every street has a chorus if you listen.' },
    { id: 14, name: 'Officer Dana Cole', role: 'Police Officer', file: 'npc-14-dana-cole-police-officer.glb', h: 1.76, task: 'Task_DirectTraffic',
      x: 92.0, z: 91.0, ry: -Math.PI / 2, patrol: { x1: 90.0, z1: 91.0, x2: 106.0, z2: 91.0 },
      line: 'Bridge is open. Try not to redecorate it with your car.' },
    { id: 15, name: 'Ravi Menon', role: 'Taxi Driver', file: 'npc-15-ravi-menon-taxi-driver.glb', h: 1.72, task: 'Task_WaveTaxi',
      x: 86.0, z: 98.8, ry: Math.PI,
      line: 'Frontier or Neon? I know every bad road.' },
    { id: 16, name: 'Sofia Rossi', role: 'Boutique Shopkeeper', file: 'npc-16-sofia-rossi-shopkeeper.glb', h: 1.70, task: 'Task_FoldClothes',
      x: 126.0, z: 86.2, ry: 0, service: 'wardrobe',
      line: 'Wade, that coat deserves better lighting.' },
    { id: 17, name: 'Arjun Mehta', role: 'City Engineer', file: 'npc-17-arjun-mehta-city-engineer.glb', h: 1.75, task: 'Task_CheckTablet',
      x: 72.0, z: 91.8, ry: -Math.PI / 2,
      line: 'If it falls, I need to know why before it falls.' },
    { id: 18, name: 'Elena Petrova', role: 'City Medic', file: 'npc-18-elena-petrova-medic.glb', h: 1.71, task: 'Task_CheckStretcher',
      x: 164.0, z: 103.8, ry: Math.PI, service: 'heal',
      line: 'Stay with me. Heroics after breathing.' },
    { id: 19, name: 'Zara Ahmed', role: 'Delivery Rider', file: 'npc-19-zara-ahmed-delivery-rider.glb', h: 1.67, task: 'Task_CheckPhone',
      x: 148.0, z: 103.8, ry: Math.PI,
      line: 'Race you to the bridge. Loser buys coffee.' },
    { id: 20, name: 'Marcus Kane', role: 'Neon Club Security', file: 'npc-20-marcus-kane-club-security.glb', h: 1.92, task: 'Task_GuardDoor',
      x: 176.0, z: 88.0, ry: 0,
      line: 'Name on list, or story good enough?' }
  ];

  var loader = (THREE.GLTFLoader ? new THREE.GLTFLoader() : null);
  var buildings = [];
  var npcRecs = [];
  var activeLoads = 0;
  var MAX_CONCURRENT = IS_DESKTOP ? 4 : 2;
  var NPC_LOAD_DIST = IS_DESKTOP ? 125 : 90;
  var NPC_VIS_DIST = IS_DESKTOP ? 110 : 68;
  var NPC_ANIM_DIST = IS_DESKTOP ? 82 : 52;
  var BLD_LOAD_DIST = IS_DESKTOP ? 185 : 135;

  function makeSignMesh(text) {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 112;
    var g = cv.getContext('2d');
    g.fillStyle = '#1f1812';
    g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = '#d9a441';
    g.lineWidth = 8;
    g.strokeRect(6, 6, cv.width - 12, cv.height - 12);
    g.fillStyle = '#fff2ce';
    g.font = 'bold 46px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, cv.width / 2, cv.height / 2 + 2);
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    var mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.7), mat);
    return mesh;
  }

  function makeArchBuilding(def) {
    var g = new THREE.Group();
    function box(w, h, d, color, x, y, z, rough, metal, emissive) {
      var mat = new THREE.MeshStandardMaterial({
        color: color,
        roughness: rough == null ? 0.78 : rough,
        metalness: metal == null ? 0.05 : metal,
        emissive: emissive || 0x000000,
        emissiveIntensity: emissive ? 0.55 : 0
      });
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = IS_DESKTOP;
      m.receiveShadow = true;
      g.add(m);
      return m;
    }
    function win(w, h, x, y, z, glow) {
      var mat = new THREE.MeshStandardMaterial({
        color: glow ? 0xffe4a8 : 0x7cb0d8,
        roughness: 0.18, metalness: 0.55,
        emissive: glow ? 0xffb347 : 0x1a3a52,
        emissiveIntensity: glow ? 0.65 : 0.25
      });
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), mat);
      m.position.set(x, y, z);
      g.add(m);
    }
    var w = def.w, d = def.d;
    /* Stone foundation plinth sunk slightly to prevent floating */
    box(w + 0.5, 0.7, d + 0.5, 0x6b655c, 0, 0.15, 0.2, 0.9);
    if (def.id === 'elias-forge') {
      /* Stone & warm timber smithy with covered porch, chimney & glowing hearth */
      box(w - 0.8, 3.8, d - 2.6, 0x8b7e6d, 0, 2.2, 1.3, 0.88);
      box(w - 0.2, 0.45, d - 1.8, 0x5c3c24, 0, 4.25, 1.0, 0.75);
      /* Gable roof */
      var rf = new THREE.Mesh(new THREE.ConeGeometry(w * 0.68, 2.3, 4),
        new THREE.MeshStandardMaterial({ color: 0x4c3728, roughness: 0.82 }));
      rf.position.set(0, 5.4, 1.2); rf.rotation.y = Math.PI / 4; rf.scale.set(1.05, 1, 0.9);
      rf.castShadow = IS_DESKTOP; g.add(rf);
      /* Porch awning & timber posts */
      box(w - 0.6, 0.22, 2.8, 0x6a4428, 0, 3.35, -2.55, 0.8);
      [-3.5, -1.5, 1.5, 3.5].forEach(function (px) { box(0.24, 3.1, 0.24, 0x4a2f1b, px, 1.75, -3.7, 0.85); });
      /* Chimney + forge hearth glow */
      box(1.5, 5.8, 1.4, 0x5a5550, -3.1, 3.1, 1.6, 0.92);
      box(1.9, 1.5, 1.5, 0x44403d, -2.3, 1.0, -2.1, 0.9);
      box(1.2, 0.65, 0.25, 0xff7a1a, -2.3, 1.15, -2.8, 0.3, 0.0, 0xff5a00);
      /* Anvil & workbench */
      box(1.2, 0.65, 0.55, 0x2b2d30, 1.4, 0.75, -2.5, 0.4, 0.75);
      box(1.4, 0.14, 0.7, 0x6d482a, 2.2, 1.15, -1.8, 0.8);
      /* Door & warm windows */
      box(1.4, 2.35, 0.16, 0x4e311d, 0, 1.5, -1.52, 0.82);
      win(1.15, 0.95, 2.4, 2.2, -1.52, true);
    } else if (def.id === 'rosa-saloon') {
      /* Bright 2-story warm western saloon with porch, balcony rail & trim */
      box(w - 0.6, 6.4, d - 2.2, 0xb87b4b, 0, 3.5, 0.9, 0.78);
      /* Lower & upper trim bands */
      box(w - 0.3, 0.26, d - 1.9, 0x6e4326, 0, 3.45, 0.9, 0.72);
      box(w - 0.2, 0.55, d - 1.6, 0x5c361e, 0, 6.85, 0.9, 0.74);
      /* Classic western false-front parapet */
      box(w - 0.4, 1.55, 0.45, 0xa86c3e, 0, 7.65, -2.75, 0.76);
      box(w - 0.1, 0.28, 0.65, 0x4e2d18, 0, 8.45, -2.75, 0.72);
      /* Covered porch + upper balcony */
      box(w - 0.4, 0.22, 2.6, 0x7c4c2b, 0, 3.45, -3.55, 0.8);
      [-4.1, -1.8, 1.8, 4.1].forEach(function (px) { box(0.24, 3.3, 0.24, 0x56321a, px, 1.8, -4.65, 0.82); });
      box(w - 0.5, 0.12, 0.14, 0x6e4326, 0, 4.45, -4.65, 0.8);
      [-4.1, -2.0, 0, 2.0, 4.1].forEach(function (px) { box(0.14, 0.95, 0.14, 0x6e4326, px, 4.0, -4.65, 0.82); });
      /* Batwing double doors */
      box(1.9, 2.4, 0.18, 0x5a321a, 0, 1.55, -2.32, 0.78);
      /* Warm lit windows */
      [-2.9, 2.9].forEach(function (wx) { win(1.25, 1.25, wx, 2.1, -2.32, true); });
      [-3.1, 0, 3.1].forEach(function (wx) { win(1.2, 1.35, wx, 5.15, -2.32, true); });
    } else if (def.id === 'june-clinic') {
      /* Crisp white-and-sage frontier clinic with pitched roof, porch & cross sign */
      box(w - 0.6, 4.0, d - 2.0, 0xf2f0e8, 0, 2.3, 0.7, 0.72);
      box(w - 0.3, 0.35, d - 1.7, 0x4f7a62, 0, 4.4, 0.7, 0.75);
      /* Pitched sage-slate roof */
      var crf = new THREE.Mesh(new THREE.ConeGeometry(w * 0.66, 2.1, 4),
        new THREE.MeshStandardMaterial({ color: 0x3f6452, roughness: 0.78 }));
      crf.position.set(0, 5.5, 0.7); crf.rotation.y = Math.PI / 4; crf.scale.set(1.05, 1, 0.95);
      crf.castShadow = IS_DESKTOP; g.add(crf);
      /* Porch */
      box(w - 0.8, 0.2, 2.4, 0xe6e2d6, 0, 3.1, -3.3, 0.76);
      [-3.4, -1.6, 1.6, 3.4].forEach(function (px) { box(0.2, 2.9, 0.2, 0xffffff, px, 1.7, -4.3, 0.65); });
      /* Red clinic cross emblem */
      box(0.85, 0.26, 0.14, 0xd43838, 0, 3.85, -2.38, 0.45);
      box(0.26, 0.85, 0.14, 0xd43838, 0, 3.85, -2.38, 0.45);
      /* Door & clean daylight windows */
      box(1.4, 2.35, 0.16, 0x4f7a62, 0, 1.5, -2.32, 0.72);
      [-2.5, 2.5].forEach(function (wx) { win(1.25, 1.15, wx, 2.15, -2.32, false); });
      /* Flower boxes */
      [-2.5, 2.5].forEach(function (wx) { box(1.3, 0.28, 0.36, 0x7c5334, wx, 1.42, -2.52, 0.85); });
    } else {
      /* Sofia's Boutique — cream-and-gold modern storefront with awning & glass display */
      box(w - 0.4, 6.2, d - 1.2, 0xf5efe2, 0, 3.4, 0.4, 0.62);
      /* Gold cornice trim */
      box(w - 0.1, 0.32, d - 0.9, 0xd4a448, 0, 6.6, 0.4, 0.35, 0.65);
      box(w - 0.1, 0.22, d - 0.9, 0xd4a448, 0, 3.45, 0.4, 0.35, 0.65);
      /* Striped boutique awning */
      for (var ai = -3; ai <= 3; ai++) {
        var acol = (ai % 2 === 0) ? 0x1e2a3a : 0xf4eee0;
        var awn = box(1.18, 0.14, 1.85, acol, ai * 1.18, 3.15, -3.55, 0.65);
        awn.rotation.x = 0.28;
      }
      /* Glass storefront display windows & door */
      win(2.4, 2.15, -2.55, 1.55, -3.22, true);
      win(2.4, 2.15, 2.55, 1.55, -3.22, true);
      box(1.5, 2.45, 0.18, 0x202b38, 0, 1.55, -3.22, 0.4, 0.45);
      [-2.4, 0, 2.4].forEach(function (wx) { win(1.5, 1.55, wx, 5.05, -3.22, false); });
    }
    return g;
  }

  function makeBuildingEntry(def) {
    var gy = groundAt(def.x, def.z);
    var holder = new THREE.Group();
    holder.name = 'npc-bld-' + def.id;
    holder.position.set(def.x, gy - 0.08, def.z);
    holder.rotation.y = def.ry;
    holder.userData.noMerge = true;
    holder.visible = true;
    scene.add(holder);

    /* Clean architectural procedural building (replaces rejected fused GLB models) */
    holder.add(makeArchBuilding(def));

    /* Blank board signboard overlay */
    if (def.signText) {
      var sg = makeSignMesh(def.signText);
      sg.position.set(0, def.signY, def.signZ);
      sg.rotation.y = Math.PI;
      holder.add(sg);
    }

    /* Invisible collision boxes (never raw mesh colliders!) */
    var s = Math.sin(def.ry), c = Math.cos(def.ry);
    (def.colBoxes || []).forEach(function (cb) {
      var wx = def.x + cb.ox * c + cb.oz * s;
      var wz = def.z - cb.ox * s + cb.oz * c;
      if (typeof boxes !== 'undefined') {
        boxes.push({ x: wx, z: wz, hw: cb.hw, hd: cb.hd, rot: def.ry });
      }
    });

    /* Keep roads/building footprints free of stray grass */
    if (typeof window.__registerGrassClear === 'function') {
      window.__registerGrassClear(def.x, def.z, Math.max(def.w, def.d) * 0.62);
    }

    return { def: def, holder: holder, loaded: true, loading: false };
  }

  function loadBuildingGLB(rec) {
    rec.loaded = true;
    rec.loading = false;
    rec.holder.visible = true;
  }

  function makeNpcEntry(def) {
    var gy = groundAt(def.x, def.z);
    var root = new THREE.Group();
    root.name = 'npc20-' + def.id + '-' + def.name;
    root.position.set(def.x, gy, def.z);
    root.rotation.y = def.ry;
    root.userData.noMerge = true;
    root.visible = false;
    scene.add(root);

    /* Subtle ground contact shadow disc */
    var sh = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    root.add(sh);

    /* Capsule collision circle */
    if (typeof colliders !== 'undefined') {
      colliders.push({ x: def.x, z: def.z, r: 0.42, npc20: true });
    }

    var rec = {
      id: def.id,
      name: def.name,
      role: def.role,
      line: def.name + ': "' + def.line + '"',
      service: def.service || null,
      taskClip: def.task || 'Idle',
      def: def,
      root: root,
      x: def.x, z: def.z, ry: def.ry,
      patrol: def.patrol || null,
      patrolT: 0, patrolDir: 1,
      loaded: false, loading: false,
      mixer: null, actions: {}, curClip: '',
      talkUntil: 0, wave: 0
    };
    return rec;
  }

  function loadNpcGLB(rec) {
    if (!loader || rec.loaded || rec.loading || activeLoads >= MAX_CONCURRENT) return;
    rec.loading = true;
    activeLoads++;
    loader.load('assets/models/npcs/' + rec.def.file + V, function (gltf) {
      activeLoads = Math.max(0, activeLoads - 1);
      var model = gltf.scene || gltf.scenes[0];
      if (!model) { rec.loading = false; return; }
      var sc = rec.def.h / 0.95;
      model.scale.setScalar(sc);
      /* Feet sit at y ≈ -0.47 in model space; rotate Y by π so front (-Z) faces forward (+Z) */
      model.position.set(0, 0.47 * sc, 0);
      model.rotation.y = Math.PI;
      model.traverse(function (o) {
        if (o.isMesh) {
          o.castShadow = IS_DESKTOP;
          o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });
      rec.root.add(model);

      var mixer = new THREE.AnimationMixer(model);
      rec.mixer = mixer;
      (gltf.animations || []).forEach(function (clip) {
        rec.actions[clip.name] = mixer.clipAction(clip);
      });
      playClip(rec, rec.actions[rec.taskClip] ? rec.taskClip : 'Idle', 0.01);
      rec.loaded = true;
      rec.loading = false;
      rec.root.visible = true;
    }, undefined, function () {
      activeLoads = Math.max(0, activeLoads - 1);
      rec.loading = false;
    });
  }

  function playClip(rec, clipName, fade) {
    if (!rec.mixer || rec.curClip === clipName) return;
    var next = rec.actions[clipName] || rec.actions.Idle;
    if (!next) return;
    var prev = rec.actions[rec.curClip];
    next.reset().fadeIn(fade === undefined ? 0.3 : fade).play();
    if (prev && prev !== next) prev.fadeOut(fade === undefined ? 0.3 : fade);
    rec.curClip = clipName;
  }

  function interactNpc(rec) {
    if (!rec) return false;
    rec.ry = Math.atan2(P.pos.x - rec.x, P.pos.z - rec.z);
    rec.talkUntil = elapsed + 5.2;
    playClip(rec, rec.actions.Talk ? 'Talk' : 'Idle', 0.25);
    if (typeof animPlay === 'function') animPlay('interact-talk', 0.85);
    if (typeof showSubtitle === 'function') showSubtitle(rec.name + ' · ' + rec.role, rec.def.line, 4.6);
    if (typeof tone === 'function') { tone(520, 0.16, 0.045, 'triangle'); tone(660, 0.2, 0.04, 'triangle', 0.1); }

    if (rec.service === 'wardrobe' && window.openWardrobe) {
      window.openWardrobe();
    } else if (rec.service === 'heal') {
      P.hp = 100; P.stamina = 100;
      if (typeof toast === 'function') toast(rec.name, 'Wounds treated — HP & Stamina restored!');
      if (typeof spawnBurst === 'function') spawnBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 12, 0.6, 1.4, 0x6dffb0);
    } else if (rec.service === 'cafe' || rec.service === 'saloon') {
      P.hp = Math.min(100, P.hp + 45); P.stamina = 100;
      if (typeof toast === 'function') toast(rec.name, 'Fresh drink served — Stamina restored!');
    } else if (rec.service === 'repair') {
      if (typeof toast === 'function') toast('Elias Thorn', 'Blade honed & polished for battle!');
      if (typeof spawnBurst === 'function') spawnBurst(P.pos.x, P.pos.y + 1.2, P.pos.z, 14, 0.9, 1.2, 0xffd27a);
    }
    return true;
  }

  function init() {
    BUILDING_DEFS.forEach(function (d) { buildings.push(makeBuildingEntry(d)); });
    NPC20_DEFS.forEach(function (d) { npcRecs.push(makeNpcEntry(d)); });
  }

  function update(dt) {
    if (typeof P === 'undefined' || !P || !P.pos) return;
    var px = P.pos.x, pz = P.pos.z;

    for (var bi = 0; bi < buildings.length; bi++) {
      var b = buildings[bi];
      var bd = Math.hypot(px - b.def.x, pz - b.def.z);
      if (bd < BLD_LOAD_DIST) {
        if (!b.loaded) loadBuildingGLB(b);
        else b.holder.visible = true;
      } else {
        b.holder.visible = false;
      }
    }

    for (var i = 0; i < npcRecs.length; i++) {
      var n = npcRecs[i];
      var d = Math.hypot(px - n.x, pz - n.z);
      if (d < NPC_LOAD_DIST && !n.loaded) loadNpcGLB(n);
      if (!n.loaded) continue;

      var vis = d < NPC_VIS_DIST;
      n.root.visible = vis;
      if (!vis) continue;

      var talking = n.talkUntil > elapsed;
      if (d < 2.9 || talking) {
        var faceP = Math.atan2(px - n.x, pz - n.z);
        n.ry = angleLerp(n.ry, faceP, Math.min(1, dt * 6));
        playClip(n, talking && n.actions.Talk ? 'Talk' : 'Idle', 0.25);
      } else if (n.patrol) {
        var seg = Math.max(0.5, Math.hypot(n.patrol.x2 - n.patrol.x1, n.patrol.z2 - n.patrol.z1));
        var strideSpd = 1.12 * (n.def.h / 1.75);
        n.patrolT += (dt * strideSpd / seg) * n.patrolDir;
        if (n.patrolT >= 1) { n.patrolT = 1; n.patrolDir = -1; }
        else if (n.patrolT <= 0) { n.patrolT = 0; n.patrolDir = 1; }
        var nx = lerp(n.patrol.x1, n.patrol.x2, n.patrolT);
        var nz = lerp(n.patrol.z1, n.patrol.z2, n.patrolT);
        n.ry = Math.atan2(nx - n.x, nz - n.z);
        n.x = nx; n.z = nz;
        playClip(n, n.actions.Walk ? 'Walk' : 'Idle', 0.3);
      } else {
        n.ry = angleLerp(n.ry, n.def.ry, Math.min(1, dt * 3));
        playClip(n, n.actions[n.taskClip] ? n.taskClip : 'Idle', 0.35);
      }

      n.root.position.set(n.x, groundAt(n.x, n.z), n.z);
      n.root.rotation.y = n.ry;

      if (n.mixer && d < NPC_ANIM_DIST) {
        n.mixer.update(Math.min(dt, 0.05));
      }
    }
  }

  function nearestInteract(maxDist) {
    var best = null, bd = maxDist || 4.2;
    for (var i = 0; i < npcRecs.length; i++) {
      var n = npcRecs[i];
      var d = Math.hypot(P.pos.x - n.x, P.pos.z - n.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  init();

  window.__npc20List = npcRecs;
  window.__npcBuildings = buildings;
  window.__updateNPC20 = update;
  window.__interactNPC20 = interactNpc;
  window.__nearestNPC20 = nearestInteract;
})();
