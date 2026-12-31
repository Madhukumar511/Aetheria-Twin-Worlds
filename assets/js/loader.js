/* AETHERIA — Twin Worlds · assets/js/loader.js
   Entry loader: fetches the separate map files (assets/maps/*.json),
   preloads photo textures (assets/textures/), then loads three.js and
   the game modules (assets/js/*.js) in order. Models
   (assets/models/*.glb) load at runtime from models.js / combat.js.

   Loading must never look stuck: the start panel sits over a painted
   valley backdrop (game.css), a real progress bar + stage label move
   at every step, script files preload in parallel while they execute
   in order, and the browser gets a paint between heavy modules.
   Enter enables as soon as the modules are in — it does not wait on
   first-frame shader compilation. */
(function () {
  'use strict';
  var btn = document.getElementById('enterBtn');
  /* Asset version: defeats stale browser cache (an old cached
     module/model set is how a player can end up staring at the
     old procedural hero after an update). Bump on model changes. */
  var V = '?v=20261231j';
  window.AETHERIA_ASSET_V = V;
  /* Device class before first paint: laptop (fine pointer + hover)
     gets keyboard/mouse HUD only — no phone joystick/buttons.
     Touch-primary devices and the Android APK always get dual-thumb
     touch controls. */
  function deviceClass() {
    var isApk = !!window.__AETHERIA_ANDROID || /AetheriaAPK/i.test(navigator.userAgent || '');
    var fine = matchMedia('(pointer:fine)').matches;
    var hover = matchMedia('(hover:hover)').matches;
    var coarse = matchMedia('(pointer:coarse)').matches;
    var desktop = !isApk && fine && hover;
    document.body.classList.toggle('is-desktop', desktop);
    document.body.classList.toggle('is-touch', isApk || (!desktop && coarse));
    document.body.classList.toggle('is-apk', isApk);
    return desktop;
  }
  window.AETHERIA_IS_DESKTOP = deviceClass();
  window.addEventListener('resize', deviceClass);
  /* Wade gate, laptop-proof: Play unlocks as soon as the world
     modules are in. Exact Wade normally verifies before that; if
     his download/parse/verify is slow or fails, Play still opens
     with a clearly labelled temporary stand-in and the exact GLB
     keeps retrying (cache-bypass) and swaps in when ready. A
     single asset must never dead-end the whole game on
     "Try again" (Madhu's laptop, 2026-12-30). */
  window.__heroesPending = true;
  window.__wadeFallback = false;
  /* copyable loading-error detail: stage / url / status / time /
     browser, shown only under "Loading details" so the loading
     screen itself stays clean */
  window.__loadErrors = [];
  window.__recordLoadError = function (stage, url, err) {
    var rec = { stage: stage, url: url || '',
      message: String((err && err.message) || err || ''),
      at: new Date().toISOString(),
      elapsedMs: Date.now() - (window.__loadT0 || Date.now()),
      ua: navigator.userAgent };
    window.__loadErrors.push(rec);
    var wrap = document.getElementById('loadErrorWrap');
    var pre = document.getElementById('loadErrorText');
    if (wrap && pre) {
      wrap.hidden = false;
      pre.textContent = window.__loadErrors.map(function (e) {
        return e.stage + ' ' + e.url + '\n  ' + e.message +
          '\n  at ' + e.at + ' (+' + e.elapsedMs + 'ms)' +
          '\n  ' + e.ua;
      }).join('\n');
    }
    if (window.console) console.warn('Aetheria load error', rec);
    return rec;
  };
  var copyBtn = document.getElementById('loadErrorCopy');
  if (copyBtn) copyBtn.addEventListener('click', function () {
    var pre = document.getElementById('loadErrorText');
    var text = pre ? pre.textContent : '';
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function () {
        copyBtn.textContent = 'Copied';
      }, function () {});
    else if (pre) {
      var range = document.createRange();
      range.selectNodeContents(pre);
      var sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(range);
    }
  });
  /* cache-busting reload: a plain reload can re-serve the same
     corrupt/stale cached module that failed */
  window.__freshReload = function () {
    try {
      var u = new URL(location.href);
      u.searchParams.set('fresh', String(Date.now()));
      location.replace(u.toString());
    } catch (e) { location.reload(); }
  };
  var bar = document.getElementById('loadBar');
  var status = document.getElementById('loadStatus');
  var t0 = Date.now();
  window.__loadT0 = t0;
  var lastPct = 0, lastProgressAt = t0, loadStage = 'Starting';
  /* Startup profile: every stage timed, slowest modules named,
     long tasks (>50 ms main-thread blocks) counted. This is the
     evidence for "what blocked loading" — read it in the console
     or via window.__loadBreakdown after Ready. Hero-water particle
     seeding is NOT in here any more: it is deferred past Play and
     time-sliced (water.js stats.seedMs / seedSlices). */
  window.__loadBreakdown = { modules: {}, stages: [],
    longTasks: { count: 0, maxMs: 0, over50: [] } };
  window.__loadStage = loadStage;
  function stageDone(name, sinceMs) {
    var ms = Date.now() - sinceMs;
    window.__loadBreakdown.stages.push(
      { name: name, ms: ms, atMs: Date.now() - t0 });
    return ms;
  }
  window.__loadStageDone = stageDone;
  try {
    if (window.PerformanceObserver) {
      var ltObs = new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (e) {
          var lt = window.__loadBreakdown.longTasks;
          lt.count++;
          if (e.duration > lt.maxMs) lt.maxMs = Math.round(e.duration);
          if (lt.over50.length < 24) lt.over50.push(
            { atMs: Math.round(e.startTime), ms: Math.round(e.duration),
              stage: window.__loadStage });
        });
      });
      ltObs.observe({ type: 'longtask', buffered: true });
      window.__loadLongTaskObserver = ltObs;
    }
  } catch (e) { /* longtask API is Chromium-only; timings still ship */ }
  function progress(pct, stage) {
    /* Wade downloads/parses in parallel with module builds; his
       84-98% band must not jump ahead of "Building world n/32" or
       the label, bar and percentage disagree. Cap at 82 until
       modules are in, then the Wade band takes over. */
    if (!window.__modulesReady && pct > 82) { pct = 82; stage = null; }
    pct = Math.max(lastPct, Math.min(100, Math.round(pct)));
    if (pct > lastPct) { lastPct = pct; lastProgressAt = Date.now(); }
    if (stage) { loadStage = stage; window.__loadStage = stage; }
    if (bar) {
      bar.setAttribute('aria-valuenow', String(pct));
      var fill = bar.firstElementChild;
      if (fill) fill.style.width = pct + '%';
      if (pct >= 100) bar.classList.add('done');
    }
    if (status) status.textContent = pct >= 100 ? 'Ready' :
      loadStage + '… ' + pct + '%';
    /* exact stage + timing, visible: if loading ever stalls, the
       screen itself names the stage, elapsed time and the slowest
       module measured so far (full profile in __loadBreakdown) */
    var detail = document.getElementById('loadDetail');
    if (detail) {
      var mods = window.__loadBreakdown.modules, slow = '';
      Object.keys(mods).forEach(function (k) {
        if (!slow || mods[k] > mods[slow]) slow = k;
      });
      var stageTxt = '';
      if (pct >= 100) {
        var bd = window.__loadBreakdown, modSum = 0;
        Object.keys(mods).forEach(function (k) { modSum += mods[k]; });
        var wadeStage = bd.stages.filter(function (st) {
          return st.name.indexOf('wade') === 0;
        }).map(function (st) {
          return st.name + ' ' + (st.ms / 1000).toFixed(1) + 's';
        }).join(' · ');
        var wp = window.__wadeProfile || {};
        stageTxt = ' · modules ' + (modSum / 1000).toFixed(1) + 's' +
          ' · wade cache ' + (wp.cache || 'miss') +
          (wp.bytes ? ' ' + (wp.bytes / 1048576).toFixed(2) + 'MB' : '') +
          (wadeStage ? ' · wade (parallel) ' + wadeStage : '') +
          (slow ? ' · slowest module ' + slow + ' ' + mods[slow] +
            'ms' : '');
        bd.reconciliation = { readyMs: Date.now() - t0,
          modulesSumMs: modSum, mapsTexturesMs: bd.mapsTexturesMs,
          stages: bd.stages };
      }
      detail.textContent = pct >= 100 ?
        'Ready in ' + ((Date.now() - t0) / 1000).toFixed(1) +
          's in-page' + stageTxt :
        ((Date.now() - t0) / 1000).toFixed(1) + 's' +
          (slow ? ' · slowest so far ' + slow + ' ' + mods[slow] +
            'ms' : '');
    }
  }
  function markReady() {
    progress(100, 'Ready');
    scheduleDeferred();
    if (btn && btn.disabled) { btn.disabled = false; btn.textContent = 'Play'; }
    if (!window.__loadMs) {
      window.__loadMs = Date.now() - t0;
      window.__loadBreakdown.readyMs = window.__loadMs;
    }
  }
  /* models.js hero gate calls this when Wade verifies after the
     modules are in, so the Ready label/detail/timing update on
     that path too (previously the detail stayed at the last
     module progress text next to an enabled Play button). */
  window.__markReady = markReady;
  /* Open Play with the temporary stand-in; exact Wade keeps
     retrying in models.js and swaps in when verified. */
  function releasePlayFallback(reason) {
    if (!window.__modulesReady || window.__webglFailed) return false;
    if (!window.__heroesPending && !window.__wadeLoadFailed)
      return false;
    window.__heroesPending = false;
    window.__wadeFallback = !window.__realWadeVisible;
    markReady();
    if (status && window.__wadeFallback)
      status.textContent =
        'Ready — Wade still loading (temporary stand-in)';
    if (btn) { btn.disabled = false; btn.textContent = 'Play'; }
    if (window.console) console.info(
      'Play released with Wade fallback:', reason);
    return true;
  }
  window.__releasePlayFallback = releasePlayFallback;
  function ready() {
    window.__modulesReady = true;
    if (window.__webglFailed) { fail(window.__webglError); return; }
    if (window.__heroesPending) {
      progress(84, 'Loading Wade');
      scheduleDeferred();
      if (window.__wadeLoadFailed) {
        releasePlayFallback('wade already failed');
        return;
      }
      /* slow Wade must not hold Play hostage */
      setTimeout(function () {
        if (window.__heroesPending)
          releasePlayFallback('wade slow (>15s after modules)');
      }, 15000);
      return;
    }
    markReady();
  }
  function fail(e) {
    window.__recordLoadError(loadStage, '', e);
    /* if the world itself is in, a late failure never blocks Play */
    if (releasePlayFallback('boot failure after modules')) return;
    if (btn) {
      btn.disabled = false; btn.textContent = 'Try again';
      btn.onclick = function () { window.__freshReload(); };
    }
    if (status) status.textContent = window.__webglFailed ?
      'WebGL could not start — enable hardware acceleration, then try again.' :
      "Couldn't load. Check your connection, then try again.";
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = src + V;
      var timer = setTimeout(function () {
        reject(new Error('Timed out loading ' + src));
      }, 30000);
      el.onload = function () { clearTimeout(timer); resolve(); };
      el.onerror = function () {
        clearTimeout(timer); reject(new Error('Failed to load ' + src));
      };
      document.body.appendChild(el);
    });
  }
  /* Ordered parallel module loading: every script element is
     appended at once with async=false, so the browser fetches
     them in parallel at script priority but EXECUTES them in
     insertion order (the modules share one global scope). The
     old path — 33 low-priority <link rel=preload> plus sequential
     awaited loadScript — starved late modules behind the preload
     queue and Wade's download: minimap.js (a few KB of function
     definitions) measured 22.1 s as a "stage" because its fetch
     waited in line, and mobile sat at 82% "Building world 22/32".
     onload fires after execution, so per-module ms below is
     execute + any fetch wait still outstanding at its turn. */
  function loadOrdered(names, onEach) {
    return new Promise(function (resolve, reject) {
      var done = 0, lastAt = Date.now(), settled = false;
      var timer = setTimeout(function () {
        if (!settled) { settled = true;
          reject(new Error('Timed out loading modules (' +
            done + '/' + names.length + ')')); }
      }, 90000);
      names.forEach(function (name, i) {
        var el = document.createElement('script');
        el.async = false;
        /* Bandwidth priority: Wade (2.8 MB, parse+verify after) is
           the long pole to Ready, modules are ~1 MB total and
           execute in order as they land. three.js stays high
           (parse kickoff), the rest yield to Wade/maps. */
        try { el.fetchPriority = i === 0 ? 'high' : 'low'; } catch (e) {}
        el.src = 'assets/js/' + name + '.js' + V;
        el.onload = function () {
          var now = Date.now();
          if (onEach) onEach(name, i, now - lastAt);
          lastAt = now;
          done++;
          if (done === names.length && !settled) {
            settled = true; clearTimeout(timer); resolve();
          }
        };
        el.onerror = function () {
          /* one cache-bypass retry per module: a stale/corrupt
             cached script must not kill the whole boot */
          if (el.dataset.retried) {
            window.__recordLoadError('module', el.src,
              new Error('Failed to load ' + name + '.js'));
            if (!settled) { settled = true; clearTimeout(timer);
              reject(new Error('Failed to load ' + name + '.js')); }
            return;
          }
          el.dataset.retried = '1';
          window.__recordLoadError('module-retry', el.src,
            new Error('retrying ' + name + '.js cache-bypass'));
          var retry = document.createElement('script');
          retry.async = false;
          retry.src = 'assets/js/' + name + '.js' + V +
            '&cb=' + Date.now();
          retry.onload = el.onload;
          retry.onerror = function () {
            window.__recordLoadError('module', retry.src,
              new Error('Failed to load ' + name + '.js (retry)'));
            if (!settled) { settled = true; clearTimeout(timer);
              reject(new Error('Failed to load ' + name + '.js')); }
          };
          document.body.appendChild(retry);
        };
        document.body.appendChild(el);
      });
    });
  }
  var deferredStarted = false;
  function loadDeferred() {
    if (deferredStarted) return;
    deferredStarted = true;
    var t = Date.now();
    loadOrdered(DEFERRED, null).then(function () {
      stageDone('deferred-studio', t);
      window.__loadBreakdown.deferredLoaded = DEFERRED.slice();
    }).catch(function (e) {
      if (window.console) console.warn('deferred module', e);
    });
  }
  function scheduleDeferred() {
    /* after Ready: idle time, or immediately when Play is tapped */
    if (btn) btn.addEventListener('click', loadDeferred,
      { once: true });
    if (window.requestIdleCallback)
      requestIdleCallback(loadDeferred, { timeout: 4000 });
    else setTimeout(loadDeferred, 4000);
  }
  function fetchJSON(url) {
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
    /* maps/textures yield bandwidth to Wade (the Ready gate);
       they are small and module builds need them only at core.js */
    return fetch(url + V, ctl ? { signal: ctl.signal, priority: 'low' }
      : { priority: 'low' }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
      return r.json();
    }).catch(function () { return null; }); /* file:// fallback: built-in defaults */
  }
  function loadImage(url) {
    return new Promise(function (resolve) {
      var img = new Image();
      var done = false;
      var timer = setTimeout(function () {
        if (!done) { done = true; resolve(null); }
      }, 5000);
      img.onload = function () {
        if (!done) { done = true; clearTimeout(timer); resolve(img); }
      };
      img.onerror = function () {
        if (!done) { done = true; clearTimeout(timer); resolve(null); }
      };
      try { img.fetchPriority = 'low'; } catch (e) {}
      img.src = url + V;
    });
  }
  /* let the browser paint the progress update before the next
     synchronous module build blocks the main thread */
  function paint() {
    /* RAF normally; a 60 ms timer races it so a throttled/hidden
       frame clock (audit webview, background tab) can never stall
       module loading between paints. A genuinely blocked main
       thread blocks both — that shows up in longTasks instead. */
    return new Promise(function (r) {
      var done = false;
      function fin() { if (!done) { done = true; r(); } }
      requestAnimationFrame(function () { setTimeout(fin, 0); });
      setTimeout(fin, 16);
    });
  }
  var MODULES = [
    'core', 'land', 'mapdesign', 'textures', 'scanned', 'world', 'vegetation', 'twiggy', 'buildings', 'characters',
    'animals', 'valley', 'car', 'roads', 'modes', 'city', 'collectibles', 'outer', 'forest',
    'realism', 'deform', 'models', 'water', 'combat', 'rendering', 'state', 'sky',
    'physics', 'locomotion', 'animlib', 'toolbox', 'minimap', 'animation'
  ];
  /* QA/reporting only (window.AETHERIA_QA): never on the Ready
     path. Loaded idle after Ready / on Play, whichever first. */
  var DEFERRED = ['studio'];
  async function boot() {
    if (btn) btn.disabled = true;
    progress(2);
    /* No <link rel=preload> queue: loadOrdered() below appends the
       real script elements (async=false) so fetches run parallel
       at script priority and execution stays in module order. */
    /* Wade's download starts NOW, in parallel with maps, textures
       and module builds, and the bytes are handed to models.js.
       A <link preload> was unreliable here: Chrome warned it was
       unused (the fetch happens many seconds later, after module
       builds) and could download him twice. Horse/boss stream
       after Play. */
    window.__wadeFrac = 0;
    /* Wade profile: cold vs warm split, reported in loadDetail,
       __loadBreakdown.wade and the perf readout. cache = Cache
       Storage hit/miss/unavailable for the exact versioned URL;
       a version bump is a new key, so stale bytes can never be
       served after a model change. Only the model asset is
       cached — no user data. */
    window.__wadeProfile = { cache: 'miss', bytes: 0,
      downloadMs: null, parseMs: null, verifyMs: null,
      uploadMs: null, parsePath: null };
    var wadeFetchT = Date.now();
    var wadeCtl = ('AbortController' in window) ? new AbortController() : null;
    var wadeTimer = wadeCtl && setTimeout(function () {
      wadeCtl.abort();
    }, 35000);
    var wadeUrl = 'assets/models/wade.glb' + V;
    function wadeCacheMatch() {
      if (!window.caches) {
        window.__wadeProfile.cache = 'unavailable';
        return Promise.resolve(null);
      }
      return Promise.race([
        caches.open('aetheria-assets-v1').then(function (c) {
          return c.match(wadeUrl);
        }),
        new Promise(function (res) {
          setTimeout(function () { res(null); }, 1200);
        })
      ]).catch(function () { return null; });
    }
    function validGLB(buf) {
      if (!buf || buf.byteLength < 20) return false;
      var v = new DataView(buf);
      return v.getUint32(0, true) === 0x46546C67 && /* 'glTF' */
        v.getUint32(8, true) === buf.byteLength;
    }
    window.__validGLB = validGLB;
    function purgeWadeCache() {
      if (!window.caches) return;
      caches.open('aetheria-assets-v1').then(function (c) {
        return c.delete(wadeUrl);
      }).catch(function () {});
    }
    window.__purgeWadeCache = purgeWadeCache;
    window.__wadeBytes = wadeCacheMatch().then(function (hit) {
      if (hit) {
        return hit.arrayBuffer().then(function (b) {
          if (validGLB(b)) {
            window.__wadeProfile.cache = 'hit';
            window.__wadeFrac = 1;
            return b;
          }
          /* corrupt/truncated cached Wade: purge and fetch fresh
             instead of failing the same way every retry */
          window.__wadeProfile.cache = 'corrupt-purged';
          window.__recordLoadError('wade-cache', wadeUrl,
            new Error('cached GLB invalid (' + b.byteLength +
              ' bytes), purged'));
          purgeWadeCache();
          return fetchWadeFresh();
        });
      }
      return fetchWadeFresh();
    });
    function fetchWadeFresh() {
      return fetch(wadeUrl,
      { credentials: 'omit', priority: 'high', cache: 'reload',
        signal: wadeCtl ? wadeCtl.signal : undefined }).then(function (r) {
        if (wadeTimer) clearTimeout(wadeTimer);
        if (!r.ok) throw new Error('wade HTTP ' + r.status);
        var total = +r.headers.get('content-length') || 0;
        if (!r.body || !r.body.getReader || !total) {
          return r.arrayBuffer().then(function (b) {
            window.__wadeFrac = 1; return b;
          });
        }
        var reader = r.body.getReader(), chunks = [], got = 0;
        function pump() {
          return reader.read().then(function (part) {
            if (part.done) {
              var buf = new Uint8Array(got), off = 0;
              chunks.forEach(function (c) {
                buf.set(c, off); off += c.length;
              });
              window.__wadeFrac = 1;
              return buf.buffer;
            }
            chunks.push(part.value); got += part.value.length;
            window.__wadeFrac = Math.min(1, got / total);
            return pump();
          });
        }
        return pump();
      }).then(function (buf) {
        if (!validGLB(buf)) {
          window.__recordLoadError('wade-download', wadeUrl,
            new Error('downloaded GLB invalid (' +
              (buf ? buf.byteLength : 0) + ' bytes)'));
          return null;
        }
        /* cache only validated, complete bytes */
        if (window.caches) {
          try {
            caches.open('aetheria-assets-v1').then(function (c) {
              return c.put(wadeUrl, new Response(buf.slice(0),
                { headers: { 'Content-Type': 'model/gltf-binary' } }));
            }).catch(function () {});
          } catch (e) {}
        }
        return buf;
      });
    }
    window.__wadeBytes = window.__wadeBytes.then(function (buf) {
      if (buf) {
        window.__wadeProfile.downloadMs =
          stageDone('wade-download', wadeFetchT);
        window.__wadeProfile.bytes = buf.byteLength;
      }
      return buf;
    }).catch(function (e) {
      if (wadeTimer) clearTimeout(wadeTimer);
      window.__recordLoadError('wade-download', wadeUrl, e);
      return null; /* models.js retries cache-bypass */
    });
    /* Off-main-thread extraction starts the moment bytes land,
       in parallel with module builds. The worker slices the GLB;
       scene assembly (below, once THREE exists) only wraps typed
       arrays and decodes textures via createImageBitmap. Any
       failure falls back to GLTFLoader on the same bytes. */
    var wadeBufRef = null;
    /* worker spawned at boot: its script fetch must not queue
       behind three.js/modules when bytes land */
    var wadeWorker = null;
    try {
      if (window.Worker)
        wadeWorker = new Worker('assets/js/wade-worker.js' + V);
    } catch (e) { wadeWorker = null; }
    window.__wadeExtract = window.__wadeBytes.then(function (buf) {
      wadeBufRef = buf;
      if (!buf || !wadeWorker) return null;
      var extractT = Date.now();
      return new Promise(function (resolve) {
        var worker = wadeWorker;
        var timer = setTimeout(function () {
          try { worker.terminate(); } catch (e) {}
          resolve(null);
        }, 20000);
        worker.onmessage = function (e) {
          clearTimeout(timer);
          try { worker.terminate(); } catch (err) {}
          window.__wadeProfile.extractMs =
            stageDone('wade-extract', extractT);
          resolve(e.data && e.data.ok ? e.data.data : null);
        };
        worker.onerror = function () {
          clearTimeout(timer);
          try { worker.terminate(); } catch (err) {}
          resolve(null);
        };
        /* structured-clone copy: original bytes stay intact for
           the GLTFLoader fallback path */
        worker.postMessage(buf);
      });
    }).catch(function () { return null; });
    function wadeTexture(img, srgb) {
      var blob = new Blob([img.buf], { type: img.mime });
      function wrap(bitmap) {
        var tex = new THREE.Texture(bitmap);
        tex.flipY = false; /* glTF UV convention */
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
      }
      if (window.createImageBitmap) {
        return createImageBitmap(blob).then(wrap);
      }
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(blob);
        var im = new Image();
        im.onload = function () { resolve(wrap(im)); };
        im.onerror = reject;
        im.src = url;
      });
    }
    function buildWadeScene(data) {
      /* strict validation: same checks the hero gate applies */
      if (!data || !data.position || data.position.count < 20000 ||
          !data.images || data.images.length < 3) return null;
      var mn = data.position.min, mx = data.position.max;
      if (mn && mx && Math.abs((mx[1] - mn[1]) - 1) > 0.05)
        return null;
      var geo = new THREE.BufferGeometry();
      function attr(slice, itemSize, Type) {
        var a = new THREE.BufferAttribute(
          new Type(slice.buf), itemSize);
        a.normalized = !!slice.normalized;
        return a;
      }
      geo.setAttribute('position',
        attr(data.position, 3, Float32Array));
      geo.setAttribute('normal', attr(data.normal, 3, Int8Array));
      if (data.tangent) geo.setAttribute('tangent',
        attr(data.tangent, 4, Int8Array));
      geo.setAttribute('uv', attr(data.uv, 2, Uint16Array));
      geo.setIndex(new THREE.BufferAttribute(
        new Uint16Array(data.index.buf), 1));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      return Promise.all([
        wadeTexture(data.images[0], true),
        wadeTexture(data.images[1], false),
        wadeTexture(data.images[2], false)
      ]).then(function (texs) {
        var mat = new THREE.MeshStandardMaterial({
          map: texs[0],
          roughnessMap: texs[1],
          metalnessMap: texs[1],
          normalMap: texs[2],
          roughness: 1,
          metalness: 0
        });
        mat.name = 'wade_material';
        var mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'wade_mesh';
        var root = new THREE.Group();
        root.name = 'wade';
        root.add(mesh);
        return root;
      });
    }
    var assetDone = 0, assetTotal = 11;
    function counted(promise) {
      return promise.then(function (value) {
        assetDone++;
        progress(2 + (assetDone / assetTotal) * 10,
          assetDone < 9 ? 'Loading maps' : 'Loading textures');
        return value;
      });
    }
    var mapsPromise = Promise.all([
      'frontier', 'city', 'car-circuit', 'boss-arena', 'land',
      'land-heightmap', 'land-biomes', 'land-placement'
    ].map(function (name) {
      return counted(fetchJSON('assets/maps/' + name + '.json'));
    }));
    /* textures download in parallel with the maps, not after them */
    var imgsPromise = Promise.all([
      'meadow', 'oak-leaves', 'city-facade'
    ].map(function (name) {
      return counted(loadImage('assets/textures/' + name + '.webp'));
    }));
    /* three.js starts NOW, in parallel with maps/textures/Wade:
       it has no map dependency, and the old serial order (maps+
       textures awaited, then three+modules) left the module
       queue idle behind low-priority fetches on slow links —
       most of wade-gate-wait was modules not having started. */
    window.__loadBreakdown.moduleTimingNote =
      'ms = execute + fetch wait at its turn (ordered parallel)';
    window.__loadBreakdown.device =
      window.AETHERIA_IS_DESKTOP ? 'desktop' : 'touch';
    var queueT = Date.now();
    var threePromise = loadOrdered(['three.min'], function (name, i, ms) {
      window.__loadBreakdown.threeMs = ms;
      stageDone('three.js', queueT);
      startWadeParse();
    });
    function startWadeParse() {
      /* Assemble Wade's scene as soon as THREE + extracted buffers
         + decoded textures are ready, in parallel with module
         builds. wade-parse measures ONLY parse/assembly after
         bytes land (the old wade-parse-early billed the whole
         download wait as parse: 50.1 s of which download was
         27.1 s). Worker extraction already ran off-thread;
         GLTFLoader on the same bytes is the fallback. models.js
         consumes __wadeParse; the exact-Wade gate is unchanged. */
      if (!window.__wadeExtract || !window.THREE) return;
      window.__wadeParse = window.__wadeExtract
        .then(function (data) {
          var parseT = Date.now();
          function done(scene, path) {
            window.__wadeProfile.parseMs =
              stageDone('wade-parse', parseT);
            window.__wadeProfile.parsePath = path;
            return scene;
          }
          function gltfFallback() {
            if (!wadeBufRef || !THREE.GLTFLoader)
              return Promise.resolve(null);
            return new THREE.GLTFLoader()
              .parseAsync(wadeBufRef, 'assets/models/')
              .then(function (gltf) {
                return done(gltf && gltf.scene ? gltf.scene : null,
                  'gltfloader');
              });
          }
          if (data) {
            return buildWadeScene(data).then(function (scene) {
              if (scene) return done(scene, 'worker');
              throw new Error('worker scene invalid');
            }).catch(function (e) {
              if (window.console) console.warn('Wade worker build', e);
              return gltfFallback();
            });
          }
          return gltfFallback();
        }).catch(function (e) {
          if (window.console) console.warn('Wade parse', e);
          return null; /* models.js falls back to its path */
        });
    }
    var maps = await mapsPromise;
    window.AETHERIA_MAPS = {
      frontier: maps[0] || {}, city: maps[1] || {},
      carCircuit: maps[2] || {}, bossArena: maps[3] || {},
      land: maps[4] || {}, landHeightmap: maps[5] || null,
      landBiomes: maps[6] || null, landPlacement: maps[7] || null
    };
    window.AETHERIA_MAPS_LOADED = maps.filter(Boolean).length;
    progress(10, 'Loading maps');
    var imgs = await imgsPromise;
    window.AETHERIA_TEXTURES = { meadow: imgs[0], oakLeaves: imgs[1], cityFacade: imgs[2] };
    window.__loadBreakdown.mapsTexturesMs = Date.now() - t0;
    stageDone('maps+textures', t0);
    progress(12, 'Starting engine');
    await paint();
    progress(13, 'Starting engine');
    /* critical modules in one ordered-parallel queue (three.js
       already loading since boot, above); the browser paints
       between script executions, and progress advances as each
       module actually executes. */
    await threePromise;
    progress(14, 'Building world 1/' + MODULES.length);
    await loadOrdered(MODULES,
      function (name, i, ms) {
        window.__loadBreakdown.modules[name] = ms;
        progress(14 + ((i + 1) / MODULES.length) * 68,
          'Building world ' + Math.min(i + 2, MODULES.length) +
          '/' + MODULES.length);
      });
    window.__loadBreakdown.modulesMs = Date.now() - t0;
    stageDone('all-modules', t0);
    var mods = window.__loadBreakdown.modules;
    window.__loadBreakdown.slowestModules = Object.keys(mods)
      .map(function (k) { return { name: k, ms: mods[k] }; })
      .sort(function (a, b) { return b.ms - a.ms; }).slice(0, 8);
    if (window.console) console.info('Aetheria load breakdown',
      window.__loadBreakdown);
    /* modules are in: let the player enter now. animation.js also
       enables the button; whoever gets there first wins, and a slow
       first frame (shader compile) can no longer trap anyone at
       96% on a black screen. */
    ready();
  }
  /* Watchdog: a stall must never dead-end on "Try again". If the
     world modules are in, Play opens with the Wade fallback; only
     a boot that never built the world offers a cache-busting
     reload, with the exact stage in Loading details. */
  var watchdog = setInterval(function () {
    if (!btn || !btn.disabled) { clearInterval(watchdog); return; }
    if (!status) return;
    var stalledFor = Date.now() - lastProgressAt;
    if (stalledFor > 30000) {
      window.__recordLoadError('watchdog', '',
        new Error('stalled at ' + loadStage + ' ' + lastPct +
          '% for ' + Math.round(stalledFor / 1000) + 's'));
      if (releasePlayFallback('watchdog stall')) return;
      status.textContent = 'Loading timed out — check your connection';
      btn.disabled = false;
      btn.textContent = 'Try again';
      btn.onclick = function () { window.__freshReload(); };
    } else if (stalledFor > 15000 && window.__heroesPending) {
      status.textContent = 'Still loading Wade… Play opens shortly';
    } else if (status.textContent.indexOf('Still loading') === 0) {
      status.textContent = loadStage + '… ' + lastPct + '%';
    }
  }, 3000);
  /* models.js reports Wade's real download progress here */
  window.__loadProgress = progress;
  window.__loadProgressReset = function (pct) {
    lastPct = 0; lastProgressAt = Date.now();
    progress(pct || 84, 'Loading Wade');
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { boot().catch(fail); });
  } else {
    boot().catch(fail);
  }
})();
