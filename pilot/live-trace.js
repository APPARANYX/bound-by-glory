/* TEMPORARY pilot observer (#976 four-arm cover x tempo pilot; runner branch only, never merged). Observe only: chains
   the page's own battle.onUpdate (called once after every 0.15 s AI tick by BattleSim._frame) and adds one
   onBeforeRenderObservable observer that only reads the engine's frame delta, the time scale and sim.time. It writes no
   battle, soldier, squad, order or movement state and draws no random number.
   Per AI tick: the tick's sim.time, a position digest (every man's x/z to 0.1 m, alive or dead) and a decision digest
   (every man's Engagement state, target, hp, dead and cover slot; every squad's command phase and mission objective and
   version), and, every SNAP_EVERY ticks, a snapshot of those fields, so that two arms can be compared at matched ticks.
   It also samples the registered probes on the AI tick, as run_probe.cjs does on its fixed step (a probe with
   `every: s` is sampled at the first tick at or after its next due time; `every: 0` on every tick).
   Per render frame while running: the frame count, frames whose requested advance (engine delta x time scale) exceeded
   _frame's 0.25 s cap, the game seconds each frame actually advanced, and 10 s wall windows of game time, so the
   effective rate (game seconds per wall second) is measured, not assumed from the requested time scale. The time spent
   in this observer and in each probe is measured too (observerMs, probeMs), since it is part of every frame. */
(function (root) {
  'use strict';
  var CAP = 0.25,
    SNAP_EVERY = 20,
    WINDOW_MS = 10000;
  function fnv(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }
  function men(sim) {
    return (sim._roster.us || []).concat(sim._roster.ge || []);
  }
  function squads(sim) {
    var f = sim.factions || {};
    return ((f.us && f.us.squads) || []).concat((f.ge && f.ge.squads) || []);
  }
  function tid(s) {
    return s && s.target ? s.target.id : null;
  }
  function slot(s) {
    return s.eng && s.eng.cover ? s.eng.cover.slotId || 'pt' : null;
  }
  function mission(q) {
    var m = q._macroMission;
    return m ? (m.objectiveId || m.intent || '?') + '#' + (m.version || 0) : null;
  }
  var st = null;
  root.BattleLiveTrace = {
    install: function (sim, probes) {
      st = {
        sim: sim,
        probes: (probes || []).map(function (p) {
          return { n: p.n, p: p.p, next: 0 };
        }),
        ticks: 0,
        tickTime: [],
        pos: [],
        dec: [],
        snaps: [],
        frames: 0,
        capped: 0,
        advance: { '0': 0, '<0.05': 0, '0.05-0.15': 0, '0.15-0.25': 0, '0.25': 0 },
        windows: [],
        wall0: null,
        sim0: null,
        nextWindow: null,
        lastSim: null,
        observerMs: 0,
        probeMs: {},
        probeErrors: []
      };
      var orig = sim.onUpdate;
      sim.onUpdate = function (s) {
        if (orig) orig.call(this, s);
        tick(s);
      };
      var scene = sim.scene,
        engine = scene && scene.getEngine && scene.getEngine();
      st.observer = scene.onBeforeRenderObservable.add(function () {
        if (st.wall0 == null || sim.paused || sim.winner) return;
        var now = performance.now(),
          raw = ((engine ? engine.getDeltaTime() : 0) / 1000) * (+sim.timeScale || 0),
          t = +sim.time || 0,
          adv = st.lastSim == null ? 0 : t - st.lastSim;
        st.lastSim = t;
        st.frames++;
        if (raw > CAP + 1e-9) st.capped++;
        st.advance[
          adv <= 0
            ? '0'
            : adv < 0.05
              ? '<0.05'
              : adv < 0.15
                ? '0.05-0.15'
                : adv < CAP - 1e-6
                  ? '0.15-0.25'
                  : '0.25'
        ]++;
        if (now >= st.nextWindow) {
          st.windows.push({
            wall: +((now - st.wall0) / 1000).toFixed(2),
            sim: +t.toFixed(3),
            frames: st.frames
          });
          st.nextWindow += WINDOW_MS;
        }
      });
    },
    /* Called by the runner just before it resumes the battle at the requested speed. */
    begin: function () {
      st.wall0 = performance.now();
      st.sim0 = +st.sim.time || 0;
      st.lastSim = st.sim0;
      st.nextWindow = st.wall0 + WINDOW_MS;
    },
    status: function () {
      return {
        time: +st.sim.time || 0,
        winner: st.sim.winner || null,
        ticks: st.ticks,
        wall: st.wall0 == null ? 0 : (performance.now() - st.wall0) / 1000
      };
    },
    report: function () {
      var wall = (performance.now() - st.wall0) / 1000,
        game = (+st.sim.time || 0) - st.sim0;
      return {
        requestedSpeed: +st.sim.timeScale,
        wallSeconds: +wall.toFixed(2),
        gameSeconds: +game.toFixed(3),
        effectiveRate: wall > 0 ? +(game / wall).toFixed(3) : null,
        frames: st.frames,
        framesPerWallSecond: wall > 0 ? +(st.frames / wall).toFixed(2) : null,
        cappedFrames: st.capped,
        frameAdvance: st.advance,
        windows: st.windows,
        ticks: st.ticks,
        tickTime: st.tickTime,
        pos: st.pos,
        dec: st.dec,
        observerMs: +st.observerMs.toFixed(1),
        observerShare: wall > 0 ? +(st.observerMs / 1000 / wall).toFixed(4) : null,
        probeMs: st.probeMs,
        snapEvery: SNAP_EVERY,
        snaps: st.snaps,
        probeErrors: st.probeErrors.slice(0, 10)
      };
    }
  };
  function tick(sim) {
    if (!st || st.wall0 == null) return;
    var t0 = performance.now(),
      all = men(sim),
      p = '',
      d = '',
      i,
      s;
    for (i = 0; i < all.length; i++) {
      s = all[i];
      var pp = s.root && s.root.position;
      p += s.id + ':' + (pp ? pp.x.toFixed(1) + ',' + pp.z.toFixed(1) : '-') + ';';
      d +=
        s.id +
        ':' +
        ((s.eng && s.eng.state) || '-') +
        ',' +
        tid(s) +
        ',' +
        Math.round(+s.hp || 0) +
        ',' +
        (s.dead ? 1 : 0) +
        ',' +
        slot(s) +
        ';';
    }
    var qs = squads(sim);
    for (i = 0; i < qs.length; i++)
      d += qs[i].id + ':' + (qs[i].commandPhase || '-') + ',' + mission(qs[i]) + ';';
    st.tickTime.push(+(+sim.time).toFixed(3));
    st.pos.push(fnv(p));
    st.dec.push(fnv(d));
    if (st.ticks % SNAP_EVERY === 0)
      st.snaps.push({
        tick: st.ticks,
        time: +(+sim.time).toFixed(3),
        men: all.map(function (m) {
          var q = m.root && m.root.position;
          return [
            m.id,
            q ? +q.x.toFixed(2) : null,
            q ? +q.z.toFixed(2) : null,
            (m.eng && m.eng.state) || null,
            tid(m),
            Math.round(+m.hp || 0),
            m.dead ? 1 : 0,
            slot(m)
          ];
        }),
        squads: qs.map(function (q) {
          return [q.id, q.commandPhase || null, mission(q)];
        })
      });
    st.ticks++;
    for (i = 0; i < st.probes.length; i++) {
      var q = st.probes[i];
      if (!q.p.sample || sim.time + 1e-9 < q.next) continue;
      var p0 = performance.now();
      try {
        q.p.sample(sim);
      } catch (e) {
        st.probeErrors.push(q.n + ': ' + String((e && e.message) || e).slice(0, 200));
      }
      st.probeMs[q.n] = +((st.probeMs[q.n] || 0) + performance.now() - p0).toFixed(1);
      q.next = sim.time + (+q.p.every || 0);
    }
    st.observerMs += performance.now() - t0;
  }
})(window);
