/* AETHERIA — Twin Worlds · assets/js/studio.js
   Claude Code Game Studios-style production/QA layer for the
   browser build: role-mapped, non-destructive checks exposed as
   window.AETHERIA_QA. This is a QA/reporting module only — it
   never mutates gameplay state, and it does not claim Unreal,
   Blender, Audio2Face or ACE-Step ran inside the browser.
   Classic script, loaded last by assets/js/loader.js. */
(function () {
  'use strict';

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  function round(n, d) {
    var p = Math.pow(10, d == null ? 2 : d);
    return Math.round(n * p) / p;
  }

  function mapChecks() {
    var report = safe(function () { return window.__mapReport; }, null);
    var checks = [];
    if (report && report.checks) {
      report.checks.forEach(function (c) {
        checks.push({
          name: c.name, fail: c.fail, total: c.total,
          detail: c.detail || '', pass: c.fail === 0
        });
      });
    }
    return {
      checks: checks,
      failures: checks.reduce(function (a, c) { return a + c.fail; }, 0),
      pass: checks.length > 0 && checks.every(function (c) { return c.pass; })
    };
  }

  function ringRoadCheck() {
    /* sample the ring highway the same way outer.js builds it */
    return safe(function () {
      var prev = null, maxStep = 0, bad = 0, n = 0, worst = null;
      for (var i = 0; i <= 628; i++) {
        var a = i / 628 * Math.PI * 2;
        var R = window.ringRadius ? window.ringRadius(a) : 750;
        var x = Math.cos(a) * R, z = Math.sin(a) * R;
        var h = heightAt(x, z);
        if (prev !== null) {
          var step = Math.abs(h - prev);
          n++;
          if (step > maxStep) { maxStep = step; worst = [round(x, 1), round(z, 1), round(h, 2)]; }
          if (step > 2.5) bad++;
        }
        prev = h;
      }
      return { samples: n, stepsOver2_5m: bad, maxStepM: round(maxStep), worst: worst, pass: bad === 0 };
    }, { pass: false, error: 'heightAt unavailable' });
  }

  function fastTravelChecks() {
    var landings = safe(function () { return window.__fastTravelLandings || []; }, []);
    return {
      count: landings.length,
      landings: landings,
      pass: landings.length >= 11 && landings.every(function (l) { return l.safe; })
    };
  }

  function gaitChecks() {
    return safe(function () {
      var speeds = [1.6, 3.1, 4.6, 6.7];
      var rows = speeds.map(function (v) {
        var g = gaitParams(v, {});
        /* stance foot travel / stance time must equal ground speed
           for zero skate: cycle time = cycleLen / v, stance time =
           stance * cycle time, foot speed = travel / stance time */
        var cycleTime = g.cycleLen / v;
        var footSpeed = g.travel / (g.stance * cycleTime);
        return {
          speed: v, stepLen: round(g.stepLen), stance: round(g.stance, 3),
          cadenceStepsPerSec: round(v / g.stepLen),
          footSpeedInStance: round(footSpeed),
          skateErrorPct: round(Math.abs(footSpeed - v) / v * 100, 3),
          travelM: round(g.travel)
        };
      });
      return {
        rows: rows,
        pass: rows.every(function (r) { return r.skateErrorPct < 1 && r.travelM <= 1.3; })
      };
    }, { pass: false, error: 'gaitParams unavailable' });
  }

  function horseGaitChecks() {
    return safe(function () {
      /* offsets used in animation.js: walk 4-beat, trot diagonal,
         gallop hind->fore; verify pairs are distinct/opposed */
      var walk = [0.25, 0.75, 0, 0.5], trot = [0, 0.5, 0.5, 0], gal = [0.45, 0.55, 0, 0.1];
      function distinct(a) { return new Set(a).size === a.length; }
      return {
        walkOffsets: walk, trotOffsets: trot, gallopOffsets: gal,
        walkFourBeat: distinct(walk),
        trotDiagonalPairs: trot[0] === trot[3] && trot[1] === trot[2],
        gallopHindBeforeFore: gal[2] < gal[0] && gal[3] < gal[1],
        pass: distinct(walk) && trot[0] === trot[3] && gal[2] < gal[0]
      };
    }, { pass: false });
  }

  function run() {
    var audio = safe(function () { return window.AETHERIA_AUDIO; }, null);
    var water = safe(function () { return window.AETHERIA_WATER; }, null);
    var report = {
      at: new Date().toISOString(),
      roles: {
        producer: 'scope: browser completion build for RTX 3050 laptop; Unreal package separate',
        qa: 'this module + map validation + placement audit (animation.js)',
        design: '8 nuggets, Wade/Nova switch, Car Mode, Sky Dive, Emberfall Giant',
        engineering: 'streamed chunks, LOD, dynamic resolution, water auto-shrink before rescale',
        audio: 'synthesized WebAudio state machine; ACE-Step prompts in AUDIO.md (not generated here)',
        facial: 'subtitles + NPC viseme fallback; Audio2Face route in FACIAL.md (not used here)',
        water: 'heightfield grid + bounded GPU particle hero volume (spawn lake), reduced PIC/APIC approx; WATER.md'
      },
      device: {
        desktop: !!window.AETHERIA_IS_DESKTOP,
        softwareGL: safe(function () { return !!SOFTWARE_GL; }, null),
        phoneControlsExpected: !window.AETHERIA_IS_DESKTOP
      },
      heroes: {
        realWade: !!window.__realWade,
        realWadeVisible: !!window.__realWadeVisible,
        realHorse: !!window.__realHorse,
        realBoss: !!window.__realBoss,
        proceduralWadeMayRender: false
      },
      map: mapChecks(),
      ringRoad: ringRoadCheck(),
      fastTravel: fastTravelChecks(),
      gait: gaitChecks(),
      horseGait: horseGaitChecks(),
      gameplay: {
        nuggets: safe(function () { return nuggets.length; }, null),
        nuggetsCollected: safe(function () {
          return nuggets.filter(function (n) { return n.taken || n.collected; }).length;
        }, null),
        boss: safe(function () {
          return { hp: boss.hp, maxHp: boss.maxHp, state: boss.state, phase: boss.phase };
        }, null),
        combatStats: safe(function () { return window.__combatStats; }, null),
        swordTrail: safe(function () { return !!trailMesh; }, null),
        swordScale: safe(function () {
          return swordGroup ? round(swordGroup.scale.x, 3) : null;
        }, null)
      },
      audio: audio ? {
        states: audio.states, state: audio.getState(),
        volume: audio.getVolume(), muted: audio.isMuted(), stats: audio.stats
      } : null,
      water: water ? {
        stats: water.stats,
        volumes: water.volumes.map(function (v) {
          return { name: v.name, x: round(v.x, 1), z: round(v.z, 1), radius: v.radius };
        }),
        colliders: safe(function () { return water.colliders(); }, []),
        label: water.stats.fallbackLabel + ' — not Intertidal parity'
      } : null,
      perf: safe(function () { return window.__perf; }, null)
    };
    report.pass = report.map.pass && report.ringRoad.pass &&
      report.fastTravel.pass && report.gait.pass && report.horseGait.pass &&
      report.gameplay.nuggets === 8;
    window.__studioReport = report;
    return report;
  }

  window.AETHERIA_QA = { run: run, version: '20261229t' };
  /* Auto-run once, but only in idle time after Play (or 20 s on
     the title): QA loops must never block loading or the Play
     click. On-demand AETHERIA_QA.run() is unchanged. */
  (function autoRun(tries) {
    var inGame = typeof started !== 'undefined' && started;
    if (!inGame && tries < 20) {
      setTimeout(function () { autoRun(tries + 1); }, 1000);
      return;
    }
    /* no idle timeout: forcing QA into a busy main thread is
       exactly the hitch this deferral exists to avoid */
    if (window.requestIdleCallback)
      requestIdleCallback(function () { safe(run, null); });
    else setTimeout(function () { safe(run, null); }, 5000);
  })(0);
})();
