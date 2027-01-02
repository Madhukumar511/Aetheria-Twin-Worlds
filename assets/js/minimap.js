/* AETHERIA — Twin Worlds · assets/js/minimap.js — the minimap.
   Big-world minimap (Gangster-Vegas style): the base image covers
   the whole 2,560 m world, sampled from the SAME land data the 3D
   world is built from (baked core grids + seed-generated outer
   biomes via land.js), and the HUD shows a player-centred 920 m
   window of it. Highways (ring + spokes), core road/trails, city
   plateau and district markers are drawn from the same authored /
   seed definitions, so the map can never disagree with the world.
   Classic script, loaded before animation.js. */
var __minimapBase = null;
var MINIMAP_VIEW = 920; /* metres across the HUD minimap */
/* Base-map generation must NEVER block Ready/Play. Nina measured
   the old path at 22.1 s of a 37.9 s desktop load and mobile
   stuck at 82%: 192x192 cells x3 heightAt() (outerHeight is
   fbm-heavy) sliced with setTimeout(0) still ran back-to-back,
   starving module execution, Wade's parse and frame rendering.
   Now: (1) nothing generates before Play — the HUD paints flat
   ground + roads + markers as a placeholder; (2) after Play a
   low-res base (64x64 samples) lands first, then the full
   192x192-sample base refines it, both in idle slices of
   <=8 ms with real gaps between them; (3) heights are sampled
   ONCE into a grid and shading reads grid neighbours (was 3x
   heightAt per cell); (4) the finished full base is cached in
   IndexedDB (guarded; any failure just regenerates). */
var __minimapJob = null;
var __minimapDetailState = 'placeholder'; /* placeholder|low|full|cached */
var __minimapCacheTried = false;
window.__minimapProfile = { slices: 0, maxSliceMs: 0,
  lowMs: null, fullMs: null, source: 'placeholder' };
function minimapPlayStarted() {
  return typeof started !== 'undefined' && started;
}
function minimapIdle(cb) {
  if (window.requestIdleCallback)
    requestIdleCallback(cb, { timeout: 150 });
  else setTimeout(function () { cb(null); }, 40);
}
var MINIMAP_COL = { G: [119, 137, 74], L: [93, 127, 66],
  D: [183, 160, 102], F: [66, 96, 56], R: [138, 127, 109],
  S: [232, 236, 236], B: [201, 181, 134], M: [154, 124, 85],
  C: [170, 106, 74], P: [116, 110, 100], W: [63, 125, 140] };
/* Build one base canvas of S px sampling every 2nd px.
   Two sliced phases: height grid, then colourise from the grid. */
function buildBaseSliced(S, detail, onDone) {
  var EXT = window.WORLD_EXTENT || 1280;
  var wl = window.WATER_LEVEL != null ? window.WATER_LEVEL : -0.22;
  var N = S / 2, spacing = EXT * 2 / N;
  var heights = new Float32Array(N * N);
  var cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  var g = cv.getContext('2d'), img = g.createImageData(S, S);
  var job = __minimapJob = { detail: detail, row: 0, phase: 0,
    t0: performance.now() };
  function slice(deadline) {
    if (__minimapJob !== job) return;
    var sliceT0 = performance.now();
    var budget = deadline && deadline.timeRemaining
      ? Math.max(2, Math.min(8, deadline.timeRemaining() - 1)) : 6;
    var end = sliceT0 + budget;
    while (job.row < N) {
      var j = job.row;
      var z = -EXT + (j + 0.5) * spacing;
      if (job.phase === 0) {
        for (var i = 0; i < N; i++)
          heights[j * N + i] =
            heightAt(-EXT + (i + 0.5) * spacing, z);
      } else {
        for (var i2 = 0; i2 < N; i2++) {
          var x = -EXT + (i2 + 0.5) * spacing;
          var h = heights[j * N + i2], c;
          if (h < wl) {
            var dep = Math.min(1, (wl - h) / 2.2);
            c = [58 - 26 * dep, 124 - 38 * dep, 142 - 34 * dep];
          } else {
            c = MINIMAP_COL[biomeAtH(x, z, h)] || MINIMAP_COL.G;
            var hx = (heights[j * N + Math.min(N - 1, i2 + 1)] - h) *
              (14 / spacing);
            var hz = (heights[Math.min(N - 1, j + 1) * N + i2] - h) *
              (14 / spacing);
            var shade = Math.max(0.58,
              Math.min(1.28, 1 - (hx + hz) * 0.05));
            c = [c[0] * shade, c[1] * shade, c[2] * shade];
          }
          for (var dj = 0; dj < 2; dj++)
            for (var di = 0; di < 2; di++) {
              var o = ((j * 2 + dj) * S + (i2 * 2 + di)) * 4;
              img.data[o] = c[0]; img.data[o + 1] = c[1];
              img.data[o + 2] = c[2]; img.data[o + 3] = 255;
            }
        }
      }
      job.row++;
      if (performance.now() > end) break;
    }
    var sliceMs = performance.now() - sliceT0;
    var prof = window.__minimapProfile;
    prof.slices++;
    if (sliceMs > prof.maxSliceMs)
      prof.maxSliceMs = Math.round(sliceMs * 10) / 10;
    if (job.row < N) { minimapIdle(slice); return; }
    if (job.phase === 0) {
      job.phase = 1; job.row = 0; minimapIdle(slice); return;
    }
    g.putImageData(img, 0, 0);
    cv.__extent = EXT;
    __minimapJob = null;
    var ms = Math.round(performance.now() - job.t0);
    if (detail === 'low') prof.lowMs = ms; else prof.fullMs = ms;
    onDone(cv, ms);
  }
  minimapIdle(slice);
}
/* IndexedDB cache of the finished full base (same world seed =>
   same map). Every step guarded: private mode / sandbox denial
   falls through to generation. */
function minimapCacheKey() {
  return 'base-384-' + (window.WORLD_EXTENT || 1280) + '-' +
    (window.AETHERIA_ASSET_V || 'v0');
}
function minimapCacheGet(cb) {
  var done = false;
  function fin(v) { if (!done) { done = true; cb(v); } }
  setTimeout(function () { fin(null); }, 1200);
  try {
    var req = indexedDB.open('aetheria-minimap', 1);
    req.onupgradeneeded = function () {
      req.result.createObjectStore('base');
    };
    req.onerror = function () { fin(null); };
    req.onsuccess = function () {
      try {
        var get = req.result.transaction('base')
          .objectStore('base').get(minimapCacheKey());
        get.onerror = function () { fin(null); };
        get.onsuccess = function () { fin(get.result || null); };
      } catch (e) { fin(null); }
    };
  } catch (e) { fin(null); }
}
function minimapCachePut(cv) {
  try {
    if (!cv.toBlob) return;
    cv.toBlob(function (blob) {
      if (!blob) return;
      try {
        var req = indexedDB.open('aetheria-minimap', 1);
        req.onupgradeneeded = function () {
          req.result.createObjectStore('base');
        };
        req.onsuccess = function () {
          try {
            req.result.transaction('base', 'readwrite')
              .objectStore('base').put(blob, minimapCacheKey());
          } catch (e) {}
        };
      } catch (e) {}
    }, 'image/png');
  } catch (e) {}
}
function scheduleMinimapBase() {
  if (__minimapJob || __minimapDetailState === 'full' ||
      __minimapDetailState === 'cached') return;
  if (!minimapPlayStarted()) return; /* placeholder until Play */
  if (!__minimapCacheTried) {
    __minimapCacheTried = true;
    __minimapJob = { detail: 'cache-lookup' };
    minimapCacheGet(function (blob) {
      if (__minimapJob && __minimapJob.detail === 'cache-lookup')
        __minimapJob = null;
      if (blob && window.URL && URL.createObjectURL) {
        var url = URL.createObjectURL(blob);
        var im = new Image();
        im.onload = function () {
          var cv = document.createElement('canvas');
          cv.width = im.width; cv.height = im.height;
          cv.getContext('2d').drawImage(im, 0, 0);
          cv.__extent = window.WORLD_EXTENT || 1280;
          __minimapBase = cv;
          __minimapDetailState = 'cached';
          window.__minimapProfile.source = 'indexeddb-cache';
          URL.revokeObjectURL(url);
        };
        im.onerror = function () {
          URL.revokeObjectURL(url); scheduleMinimapBase();
        };
        im.src = url;
        return;
      }
      scheduleMinimapBase();
    });
    return;
  }
  if (__minimapDetailState === 'placeholder') {
    buildBaseSliced(128, 'low', function (cv) {
      __minimapBase = cv;
      __minimapDetailState = 'low';
      window.__minimapProfile.source = 'generated-low-then-full';
      scheduleMinimapBase();
    });
    return;
  }
  if (__minimapDetailState === 'low') {
    buildBaseSliced(384, 'full', function (cv) {
      __minimapBase = cv;
      __minimapDetailState = 'full';
      window.__minimapBuildMs = window.__minimapProfile.fullMs;
      minimapCachePut(cv);
    });
  }
}
function buildMinimapBase() {
  scheduleMinimapBase();
  return __minimapBase;
}
function drawMinimap() {
  var cv = (typeof hudEls === 'function') ? hudEls().map
    : document.getElementById('minimap');
  if (!cv) return;
  if (!cv.__ctx) cv.__ctx = cv.getContext('2d');
  var g = cv.__ctx, S = cv.width, C = S / 2;
  if (typeof gameMode !== 'undefined' && gameMode === 'car') {
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(C, C, C - 3, 0, 7); g.clip();
    g.fillStyle = '#2e7d96'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#5d7a3e'; g.beginPath(); g.arc(C, C, C * 0.92, 0, 7); g.fill();
    g.strokeStyle = '#34373b'; g.lineWidth = S * 0.085;
    g.beginPath(); g.ellipse(C, C, S * 0.36, S * 0.22, 0, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(240,240,232,.8)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(C, C, S * 0.36, S * 0.22, 0, 0, 7); g.stroke();
    trackCheckpoints.forEach(function (cp, i) {
      g.fillStyle = i === carCheckpoint ? '#ffa63e' : '#d9a441';
      g.beginPath();
      g.arc(C + (cp.x - CM.x) / 380 * S, C + (cp.z - CM.z) / 380 * S, 4.5, 0, 7);
      g.fill();
    });
    g.fillStyle = '#fff3d6';
    g.beginPath();
    g.arc(C + (P.pos.x - CM.x) / 380 * S, C + (P.pos.z - CM.z) / 380 * S, 5, 0, 7);
    g.fill();
    g.fillStyle = '#f3e9d2'; g.font = 'bold 17px Georgia'; g.textAlign = 'center';
    g.fillText('N', C, 21);
    g.restore(); return;
  }
  if (!__minimapBase) scheduleMinimapBase();
  /* GTA / RDR2 dynamic zoom: tight 110m on foot, zooms out smoothly up to 260m at high speed */
  var spdNow = (typeof P !== 'undefined' && P.speedNow) ? P.speedNow : 0;
  var targetView = (typeof driving !== 'undefined' && driving) ? Math.min(260, 145 + spdNow * 4.2)
    : (typeof riding !== 'undefined' && riding) ? Math.min(200, 130 + spdNow * 3.8)
    : (108 + Math.min(48, spdNow * 6.0));
  window.__mmZoom = (window.__mmZoom == null) ? targetView : (window.__mmZoom + (targetView - window.__mmZoom) * 0.12);
  var dynView = window.__mmZoom;
  var scale = S / dynView;
  var rotAng = (typeof camYaw === 'number') ? camYaw : 0;
  function mx(x) { return C + (x - P.pos.x) * scale; }
  function mz(z) { return C + (z - P.pos.z) * scale; }
  function inView(x, z, pad) {
    return Math.hypot(x - P.pos.x, z - P.pos.z) * scale < C + (pad || 12);
  }
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(C, C, C - 3, 0, 7); g.clip();
  g.fillStyle = '#384132'; g.fillRect(0, 0, S, S);
  /* Rotate world layer so camera forward always points UP (GTA / RDR2 radar) */
  g.save();
  g.translate(C, C); g.rotate(rotAng); g.translate(-C, -C);
  if (!__minimapBase) {
    g.fillStyle = 'rgba(243,233,210,.75)';
    g.font = '11px Georgia'; g.textAlign = 'center';
    g.fillText(minimapPlayStarted() ? 'building map…' : 'map after Play',
      C, S - 26);
  }
  if (__minimapBase) {
    var EXT = __minimapBase.__extent || 1280;
    var baseScale = __minimapBase.width / (EXT * 2);
    var srcSize = dynView * baseScale;
    var srcX = (P.pos.x + EXT) * baseScale - srcSize / 2;
    var srcZ = (P.pos.z + EXT) * baseScale - srcSize / 2;
    g.imageSmoothingEnabled = true;
    g.drawImage(__minimapBase, srcX, srcZ, srcSize, srcSize, 0, 0, S, S);
  }
  var cfg = window.LAND_CFG || {};
  g.lineCap = 'round'; g.lineJoin = 'round';
  /* highways: ring + spokes from the seed definitions */
  if (window.ringRadius && window.DISTRICTS) {
    g.strokeStyle = 'rgba(232,220,192,.85)'; g.lineWidth = 3.2;
    g.beginPath();
    for (var t = 0; t <= Math.PI * 2 + 0.01; t += 0.05) {
      var rr2 = window.ringRadius(t);
      var px = mx(Math.cos(t) * rr2), pz = mz(Math.sin(t) * rr2);
      if (t === 0) g.moveTo(px, pz); else g.lineTo(px, pz);
    }
    g.stroke();
    g.strokeStyle = 'rgba(138,107,72,.9)'; g.lineWidth = 1.7; g.stroke();
    window.DISTRICTS.forEach(function (dd) {
      g.strokeStyle = 'rgba(232,220,192,.8)'; g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(mx(dd.ux * 235), mz(dd.uz * 235));
      g.lineTo(mx(dd.x), mz(dd.z));
      g.stroke();
      g.strokeStyle = 'rgba(138,107,72,.9)'; g.lineWidth = 1.4; g.stroke();
    });
  }
  /* city plateau outline from land.json */
  if (cfg.cityPad) {
    var cp = cfg.cityPad;
    g.strokeStyle = 'rgba(240,230,200,.55)'; g.lineWidth = 1.4;
    g.strokeRect(mx(cp.x1), mz(cp.z1), (cp.x2 - cp.x1) * scale,
      (cp.z2 - cp.z1) * scale);
  }
  (cfg.trails || []).forEach(function (tr) {
    g.strokeStyle = 'rgba(122,92,58,.85)'; g.lineWidth = 2;
    g.beginPath();
    tr.nodes.forEach(function (p, i) {
      if (i === 0) g.moveTo(mx(p[0]), mz(p[1]));
      else g.lineTo(mx(p[0]), mz(p[1]));
    });
    g.stroke();
  });
  if (cfg.road && cfg.road.nodes) {
    g.strokeStyle = '#e8dcc0'; g.lineWidth = 3.4;
    g.beginPath();
    cfg.road.nodes.forEach(function (p, i) {
      if (i === 0) g.moveTo(mx(p[0]), mz(p[1]));
      else g.lineTo(mx(p[0]), mz(p[1]));
    });
    g.stroke();
    g.strokeStyle = '#8a6b48'; g.lineWidth = 1.8; g.stroke();
  }
  /* authored map design (mapdesign.js): village streets, plaza,
     lots and named trails — same data the world is built from */
  if (window.WORLD_DESIGN) {
    var WD = window.WORLD_DESIGN;
    WD.paths.forEach(function (p) {
      if (p.kind === 'road') return; /* drawn below from land.json */
      g.strokeStyle = p.kind === 'street' || p.kind === 'lane' ?
        'rgba(226,205,165,.95)' : 'rgba(196,164,112,.9)';
      g.lineWidth = p.kind === 'street' ? 3.6 :
        p.kind === 'lane' ? 2.6 : 1.9;
      g.beginPath();
      p.pts.forEach(function (pt, i) {
        if (i === 0) g.moveTo(mx(pt[0]), mz(pt[1]));
        else g.lineTo(mx(pt[0]), mz(pt[1]));
      });
      g.stroke();
    });
    var V = WD.village;
    g.fillStyle = 'rgba(226,205,165,.5)';
    g.fillRect(mx(V.plaza.x - V.plaza.w / 2),
      mz(V.plaza.z - V.plaza.d / 2),
      V.plaza.w * scale, V.plaza.d * scale);
    g.fillStyle = '#6b4a2c';
    g.strokeStyle = 'rgba(60,40,18,.8)'; g.lineWidth = 0.8;
    V.lots.forEach(function (lot) {
      if (!inView(lot.x, lot.z, 8)) return;
      var lw = Math.max(lot.d * scale, 3), ld = Math.max(lot.w * scale, 3);
      g.fillRect(mx(lot.x) - lw / 2, mz(lot.z) - ld / 2, lw, ld);
      g.strokeRect(mx(lot.x) - lw / 2, mz(lot.z) - ld / 2, lw, ld);
    });
    if (inView(V.center.x, V.center.z, 30)) {
      g.fillStyle = '#fff3d6';
      g.font = 'bold 10.5px Georgia'; g.textAlign = 'center';
      g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 3;
      g.fillText('Dustfall', mx(V.center.x), mz(V.center.z) - 16);
      g.shadowBlur = 0;
    }
    if (inView(0, 58, 30)) {
      g.fillStyle = '#fff3d6';
      g.font = 'bold 10px Georgia'; g.textAlign = 'center';
      g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 3;
      g.fillText('Spawn Camp', mx(0), mz(58) - 10);
      g.shadowBlur = 0;
    }
  }
  g.fillStyle = '#5d4026';
  if (typeof boxes !== 'undefined') boxes.forEach(function (b) {
    if (b.hw < 0 || !inView(b.x, b.z, 4)) return;
    g.fillRect(mx(b.x) - 2.6, mz(b.z) - 2, 5.2, 4);
  });
  /* district markers: labelled in view, rim dots when far */
  if (window.DISTRICTS) window.DISTRICTS.forEach(function (dd) {
    var px = mx(dd.x), pz = mz(dd.z);
    var dx = px - C, dz = pz - C, dd2 = Math.hypot(dx, dz);
    g.fillStyle = dd.type === 'city' ? '#ff8fc7' : '#ffd75e';
    g.strokeStyle = 'rgba(60,40,10,.85)'; g.lineWidth = 1.2;
    if (dd2 < C - 14) {
      g.beginPath(); g.arc(px, pz, 4.6, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff3d6';
      g.font = 'bold 10.5px Georgia'; g.textAlign = 'center';
      g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 3;
      g.fillText(dd.name, px, pz - 8);
      g.shadowBlur = 0;
    } else if (dd2 > 0) {
      var ex = C + dx / dd2 * (C - 11), ez = C + dz / dd2 * (C - 11);
      g.beginPath(); g.arc(ex, ez, 3.6, 0, 7); g.fill(); g.stroke();
    }
  });
  g.fillStyle = '#ffd75e'; g.strokeStyle = '#7a5410'; g.lineWidth = 1;
  if (typeof nuggets !== 'undefined') nuggets.forEach(function (n) {
    if (n.taken || !inView(n.x, n.z, 6)) return;
    g.beginPath(); g.arc(mx(n.x), mz(n.z), 3.6, 0, 7); g.fill(); g.stroke();
  });
  g.fillStyle = 'rgba(255,255,255,.9)';
  if (typeof landmarks !== 'undefined') landmarks.forEach(function (l) {
    if (!l.found || !inView(l.x, l.z, 6)) return;
    g.beginPath(); g.arc(mx(l.x), mz(l.z), 2.4, 0, 7); g.fill();
  });
  if (typeof carState !== 'undefined' && inView(carState.x, carState.z, 6)) {
    g.fillStyle = '#dfe6ee'; g.strokeStyle = '#333'; g.lineWidth = 0.8;
    g.fillRect(mx(carState.x) - 3, mz(carState.z) - 2, 6, 4);
    g.strokeRect(mx(carState.x) - 3, mz(carState.z) - 2, 6, 4);
  }
  if (typeof horseState !== 'undefined' &&
      inView(horseState.x, horseState.z, 6)) {
    g.fillStyle = '#e8b13d';
    g.beginPath(); g.arc(mx(horseState.x), mz(horseState.z), 3.6, 0, 7);
    g.fill();
    g.strokeStyle = '#5d3d22'; g.lineWidth = 1.4; g.stroke();
  }
  /* GPS waypoint line to nearest gold nugget */
  if (typeof nuggets !== 'undefined') {
    var bestN = null, bestD = 1e9;
    nuggets.forEach(function (n) {
      if (n.taken) return;
      var d = Math.hypot(n.x - P.pos.x, n.z - P.pos.z);
      if (d < bestD) { bestD = d; bestN = n; }
    });
    if (bestN) {
      g.save();
      g.strokeStyle = 'rgba(255,215,94,0.82)'; g.lineWidth = 2.6;
      g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(C, C); g.lineTo(mx(bestN.x), mz(bestN.z)); g.stroke();
      g.restore();
    }
  }
  /* Enterable building door selectors on radar (bright amber square-door icon) */
  if (window.__enterableBuildings) {
    window.__enterableBuildings.forEach(function (eb) {
      if (!inView(eb.doorX, eb.doorZ, 10)) return;
      var ex2 = mx(eb.doorX), ez2 = mz(eb.doorZ);
      g.fillStyle = '#ffb84d'; g.strokeStyle = '#2b1804'; g.lineWidth = 1.4;
      g.fillRect(ex2 - 4.5, ez2 - 4.5, 9, 9);
      g.strokeRect(ex2 - 4.5, ez2 - 4.5, 9, 9);
      g.fillStyle = '#2b1804';
      g.fillRect(ex2 - 1.5, ez2 - 1.5, 3, 5);
    });
  }
  /* Final Boss glowing emerald beacon marker (always visible on rim when far) */
  if (typeof boss !== 'undefined' && !boss.defeated) {
    var bpx = mx(boss.x), bpz = mz(boss.z);
    var bdx = bpx - C, bdz = bpz - C, bdd = Math.hypot(bdx, bdz);
    var bx = bdd < C - 12 ? bpx : C + bdx / bdd * (C - 11);
    var bz = bdd < C - 12 ? bpz : C + bdz / bdd * (C - 11);
    g.fillStyle = '#39ff7a'; g.strokeStyle = '#073b18'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(bx, bz - 5.5); g.lineTo(bx + 5.5, bz);
    g.lineTo(bx, bz + 5.5); g.lineTo(bx - 5.5, bz); g.closePath();
    g.fill(); g.stroke();
  }
  /* End rotated world layer */
  g.restore();
  /* Player arrow always points UP in camera-rotating GTA/RDR2 mode */
  g.save(); g.translate(C, C);
  g.fillStyle = '#fff3d6'; g.strokeStyle = '#20150a'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3.5);
  g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  /* Orbiting N compass pip around radar rim */
  var nAng = rotAng - Math.PI / 2;
  var nx = C + Math.cos(nAng) * (C - 12), ny = C + Math.sin(nAng) * (C - 12);
  g.fillStyle = '#14100b';
  g.beginPath(); g.arc(nx, ny, 9.5, 0, 7); g.fill();
  g.fillStyle = '#ffd75e'; g.font = 'bold 12px Georgia'; g.textAlign = 'center';
  g.fillText('N', nx, ny + 4);
  g.fillStyle = 'rgba(243,233,210,.9)'; g.font = '10px Georgia';
  g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 3;
  g.fillText(Math.round(dynView) + ' m', C, S - 9);
  g.shadowBlur = 0;
  /* Crisp radar rim bevel */
  g.strokeStyle = 'rgba(217,164,65,.7)'; g.lineWidth = 3;
  g.beginPath(); g.arc(C, C, C - 3, 0, 7); g.stroke();
  g.restore();
}
window.__minimapBaseReady = function () { return !!__minimapBase; };
window.__minimapDetail = function () { return __minimapDetailState; };
window.__minimapViewM = MINIMAP_VIEW;

/* Full-screen interactive 2,560 m World Map (tap minimap or press M?) */
var __worldMapSpots = [];
function drawWorldMap() {
  var cv = document.getElementById('worldMapCanvas');
  if (!cv) return;
  var g = cv.getContext('2d'), S = cv.width, C = S / 2;
  var EXT = window.WORLD_EXTENT || 1280;
  var scale = S / (EXT * 2);
  function wx(x) { return C + x * scale; }
  function wz(z) { return C + z * scale; }
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#263022';
  g.fillRect(0, 0, S, S);
  if (__minimapBase) {
    g.imageSmoothingEnabled = true;
    g.drawImage(__minimapBase, 0, 0, S, S);
  } else {
    scheduleMinimapBase();
  }
  /* subtle warm vignette rim */
  var vg = g.createRadialGradient(C, C, S * 0.36, C, C, S * 0.52);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(12,10,6,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, S, S);
  /* playable rim circle */
  g.strokeStyle = 'rgba(226,205,165,0.32)';
  g.lineWidth = 1.5;
  g.setLineDash([6, 6]);
  g.beginPath(); g.arc(C, C, (window.PLAY_RADIUS || 1140) * scale, 0, 7); g.stroke();
  g.setLineDash([]);
  /* ring + spoke highways */
  if (window.ringRadius && window.DISTRICTS) {
    g.strokeStyle = 'rgba(232,220,192,.78)'; g.lineWidth = 3.2;
    g.beginPath();
    for (var t = 0; t <= Math.PI * 2 + 0.02; t += 0.05) {
      var rr2 = window.ringRadius(t);
      var px = wx(Math.cos(t) * rr2), pz = wz(Math.sin(t) * rr2);
      if (t === 0) g.moveTo(px, pz); else g.lineTo(px, pz);
    }
    g.stroke();
    g.strokeStyle = 'rgba(138,107,72,.9)'; g.lineWidth = 1.6; g.stroke();
    window.DISTRICTS.forEach(function (dd) {
      g.strokeStyle = 'rgba(232,220,192,.72)'; g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(wx(dd.ux * 220), wz(dd.uz * 220));
      g.lineTo(wx(dd.x), wz(dd.z));
      g.stroke();
      g.strokeStyle = 'rgba(138,107,72,.85)'; g.lineWidth = 1.2; g.stroke();
    });
  }
  /* authored paths */
  if (window.WORLD_DESIGN) {
    window.WORLD_DESIGN.paths.forEach(function (p) {
      g.strokeStyle = p.kind === 'road' ? '#e8dcc0' : 'rgba(206,174,122,.85)';
      g.lineWidth = p.kind === 'road' ? 2.8 : 1.5;
      g.beginPath();
      p.pts.forEach(function (pt, i) {
        if (i === 0) g.moveTo(wx(pt[0]), wz(pt[1]));
        else g.lineTo(wx(pt[0]), wz(pt[1]));
      });
      g.stroke();
    });
  }
  /* clickable fast-travel spots */
  __worldMapSpots = [];
  function markSpot(label, x, z, color, travelKey, radius, ldx, ldy) {
    var sx = wx(x), sz = wz(z);
    g.fillStyle = color;
    g.strokeStyle = 'rgba(20,14,8,.92)'; g.lineWidth = 1.8;
    g.beginPath(); g.arc(sx, sz, radius || 7, 0, 7); g.fill(); g.stroke();
    var lx = sx + (ldx || 0), ly = sz + (ldy !== undefined ? ldy : -((radius || 7) + 9));
    if (ldx || (ldy !== undefined && Math.abs(ldy) > 20)) {
      g.strokeStyle = 'rgba(255,246,223,.55)'; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(sx, sz); g.lineTo(lx, ly); g.stroke();
    }
    g.font = 'bold 12px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var tw = g.measureText(label).width;
    g.fillStyle = 'rgba(14,12,8,.76)';
    g.beginPath();
    if (g.roundRect) g.roundRect(lx - tw / 2 - 5, ly - 8.5, tw + 10, 17, 4);
    else g.rect(lx - tw / 2 - 5, ly - 8.5, tw + 10, 17);
    g.fill();
    g.fillStyle = '#fff6df';
    g.fillText(label, lx, ly);
    g.textBaseline = 'alphabetic';
    if (travelKey) __worldMapSpots.push({ label: label, x: x, z: z, sx: sx, sz: sz, key: travelKey });
  }
  markSpot('Spawn Camp', 0, 58, '#ffd75e', 'spawn', 7, 0, 34);
  markSpot('Dustfall', -40, -14, '#e6b86a', 'dustfall', 7, -4, -34);
  markSpot('Neon City', 149, 101, '#ff77cf', 'neon-city', 7, 68, 12);
  markSpot('☠ Boss Arena', -132, -2, '#39ff7a', 'boss', 8, -74, -2);
  if (window.__enterableBuildings) window.__enterableBuildings.forEach(function (eb) {
    markSpot('⌂ ' + eb.name, eb.doorX, eb.doorZ, '#ffb84d', 'enter:' + eb.id, 6.5, 0, 18);
  });
  if (window.DISTRICTS) window.DISTRICTS.forEach(function (dd) {
    var col = dd.type === 'city' ? '#ff77cf' :
      dd.type === 'forest' ? '#58c96c' :
      dd.type === 'pine' ? '#3d8f58' :
      dd.type === 'snow' ? '#e8f3ff' :
      dd.type === 'desert' ? '#f0c66c' :
      dd.type === 'mesa' ? '#d97652' :
      dd.type === 'lake' ? '#5cc4e8' : '#ffd75e';
    markSpot(dd.name, dd.x, dd.z, col, 'district:' + dd.name, 7.5, 0, -18);
  });
  /* gold nuggets */
  g.fillStyle = '#ffd75e'; g.strokeStyle = '#7a5410'; g.lineWidth = 1.2;
  if (typeof nuggets !== 'undefined') nuggets.forEach(function (n) {
    if (n.taken) return;
    g.beginPath(); g.arc(wx(n.x), wz(n.z), 4.2, 0, 7); g.fill(); g.stroke();
  });
  /* player arrow */
  if (typeof P !== 'undefined') {
    var px = wx(P.pos.x), pz = wz(P.pos.z);
    var heading = Math.atan2(-Math.sin(camYaw), Math.cos(camYaw));
    g.save(); g.translate(px, pz); g.rotate(heading);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#7a5410'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4);
    g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  g.fillStyle = '#f3e9d2'; g.font = 'bold 20px Georgia'; g.textAlign = 'center';
  g.fillText('N', C, 28);
}
window.toggleWorldMap = function (force) {
  var el = document.getElementById('worldMapOverlay');
  if (!el) return;
  var open = typeof force === 'boolean' ? force : !el.classList.contains('open');
  el.classList.toggle('open', open);
  if (open) {
    if (typeof started !== 'undefined' && !started && typeof startGame === 'function') startGame();
    scheduleMinimapBase();
    drawWorldMap();
  }
};
window.closeWorldMap = function () { window.toggleWorldMap(false); };
(function bindWorldMapUI() {
  var ov = document.getElementById('worldMapOverlay');
  var cv = document.getElementById('worldMapCanvas');
  var cls = document.getElementById('worldMapClose');
  var mm = document.getElementById('minimap');
  if (mm) {
    mm.style.pointerEvents = 'auto';
    mm.style.cursor = 'pointer';
    mm.title = 'Open World Map';
    mm.addEventListener('click', function (e) { e.stopPropagation(); window.toggleWorldMap(true); });
  }
  if (cls) cls.addEventListener('click', function () { window.toggleWorldMap(false); });
  if (ov) ov.addEventListener('click', function (e) { if (e.target === ov) window.toggleWorldMap(false); });
  if (cv) cv.addEventListener('click', function (e) {
    var r = cv.getBoundingClientRect();
    var sx = (e.clientX - r.left) * (cv.width / r.width);
    var sy = (e.clientY - r.top) * (cv.height / r.height);
    var best = null, bd = 42;
    for (var i = 0; i < __worldMapSpots.length; i++) {
      var sp = __worldMapSpots[i];
      var d = Math.hypot(sp.sx - sx, sp.sz - sy);
      if (d < bd) { bd = d; best = sp; }
    }
    if (!best) return;
    if (best.key.indexOf('enter:') === 0 && typeof window.enterBuildingById === 'function') {
      window.enterBuildingById(best.key.slice(6));
    } else if (typeof fastTravelTo === 'function' && best.key.indexOf('district:') !== 0) {
      fastTravelTo(best.key);
    } else if (typeof P !== 'undefined') {
      if (typeof riding !== 'undefined' && riding) { horseState.x = best.x; horseState.z = best.z; }
      var tx = best.x, tz = best.z;
      if (best.key.indexOf('district:') === 0 && window.DISTRICTS) {
        var dd = window.DISTRICTS.find(function (q) { return 'district:' + q.name === best.key; });
        if (dd) { tx = dd.x - dd.ux * (dd.padR * 0.45); tz = dd.z - dd.uz * (dd.padR * 0.45); }
      }
      P.pos.set(tx, groundAt(tx, tz) + 0.2, tz);
      P.vel.set(0, 0, 0);
      if (typeof toast === 'function') toast(best.label, 'Fast travel complete');
    }
    window.toggleWorldMap(false);
  });
})();
