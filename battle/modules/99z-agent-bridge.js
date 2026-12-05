/* Live playtest agent bridge. Opt-in with ?agentBridge=1; absent the flag this file does nothing.
   Exposes window.BattleAgent (observe + operator controls) and, unless ?agentBridgePort=0, connects out
   to a local MCP server (tools/agent-bridge-mcp, default ws://127.0.0.1:8765) that relays agent calls.
   Observe calls only read state and reuse BattleDiagnosticsExport / BattleAITimeline; the soldiers and
   reactions readings carry per-man condition (module 17 stress/band, declared in its READERS table)
   and the squad/general reaction table. Controls use the
   same operator entry points as the page UI and Skills Lab (pause, resume, setTimeScale, the fixed-step
   clock, restart); the bridge never writes squad, soldier, order or movement state and has no eval. */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof location === 'undefined') return;
  var q = new URLSearchParams(location.search || '');
  if (q.get('agentBridge') !== '1' || root.BattleAgent) return;

  var VERSION = '1.1';
  var STEP = (root.BattleSim && root.BattleSim.AI_TICK) || 0.15;
  var MAX_STEP_SECONDS = 120;
  var MIN_SPEED = 0.1,
    MAX_SPEED = 16;
  var port = Number(q.get('agentBridgePort') || 8765);
  var socket = null,
    status = 'off',
    badge = null,
    retryMs = 2000;

  function sim() {
    var s = root.__battle__;
    if (!s) throw new Error('battle not started yet');
    return s;
  }
  function r(v, d) {
    var p = Math.pow(10, d == null ? 1 : d);
    return Number.isFinite(+v) ? Math.round(+v * p) / p : null;
  }
  function alive(sq) {
    return ((sq && sq.members) || []).filter(function (s) {
      return s && !s.dead && s.root;
    });
  }
  function allSquads(s) {
    var out = [];
    ['us', 'ge'].forEach(function (f) {
      ((s.factions && s.factions[f] && s.factions[f].squads) || []).forEach(function (sq) {
        out.push(sq);
      });
    });
    return out;
  }
  function findSquad(s, id) {
    var list = allSquads(s);
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function findSoldier(s, id) {
    var all = (s._roster.us || []).concat(s._roster.ge || []);
    for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(id)) return all[i];
    return null;
  }
  function flags() {
    var out = {};
    new URLSearchParams(location.search || '').forEach(function (v, k) {
      out[k] = v;
    });
    return out;
  }
  function scenarioOf(s) {
    return (
      (s.scene && s.scene.metadata && (s.scene.metadata.battleScenario || s.scene.metadata.battleTown)) || {}
    );
  }

  /* ---- observe ---- */
  function statusOf() {
    var s = sim(),
      f = s.factions || {};
    return {
      bridge: VERSION,
      build: root.BATTLE_BUILD || root.BATTLE_BUILD_DEPLOYED || 'dev',
      ref: root.BATTLE_REF || null,
      seed: scenarioOf(s).seed || s.seed || null,
      flags: flags(),
      time: r(s.time, 2),
      timeLimit: r(s.timeLimit, 0),
      paused: !!s.paused,
      timeScale: r(s.timeScale, 2),
      winner: s.winner || null,
      us: {
        alive: f.us ? f.us.alive : null,
        kills: f.us ? f.us.kills : null,
        squads: f.us ? f.us.squads.length : 0
      },
      ge: {
        alive: f.ge ? f.ge.alive : null,
        kills: f.ge ? f.ge.kills : null,
        squads: f.ge ? f.ge.squads.length : 0
      },
      camera: (s.scene && s.scene.activeCamera && s.scene.activeCamera.name) || null
    };
  }
  function squads(params) {
    var s = sim(),
      faction = params && params.faction,
      X = root.BattleDiagnosticsExport,
      list = X && X.compact ? X.compact(s).squads || [] : null;
    if (!list)
      list = allSquads(s).map(function (sq) {
        return { id: sq.id, faction: sq.faction, state: sq.state || null, alive: alive(sq).length };
      });
    if (faction)
      list = list.filter(function (x) {
        return x.faction === faction;
      });
    return { time: r(s.time, 2), squads: list };
  }
  /* Per-man condition (module 17): stress, band, peak, floor, cover, wounds, fled. Declared in
     module 17's READERS table as an export reader; null when the mind module is absent. */
  function mindOf(m) {
    return root.BattleSoldierMind ? root.BattleSoldierMind.snapshot(m) : null;
  }
  /* Squad condition roll-up (module 17 aggregate): mean/max stress and band counts. */
  function squadMind(sq) {
    var m = sq.mind;
    if (!m) return null;
    return {
      n: m.n,
      mean: r(m.mean, 3),
      max: r(m.max, 3),
      shaken: m.shaken,
      rattled: m.rattled,
      broken: m.broken
    };
  }
  function soldiers(params) {
    var s = sim(),
      sq = findSquad(s, params && params.squad);
    if (!sq) throw new Error('unknown squad ' + (params && params.squad));
    var now = +s.time || 0;
    return {
      time: r(s.time, 2),
      squad: sq.id,
      faction: sq.faction,
      state: sq.state || null,
      captainAlive: sq.captainAlive !== false,
      inContact: !!sq.inContact,
      mind: squadMind(sq),
      soldiers: (sq.members || []).map(function (m) {
        var p = m.root && m.root.position,
          d = m.destination,
          w = m.weapon || {},
          last = (m._movementResolver && m._movementResolver.last) || {};
        return {
          id: m.id,
          role: m.role || null,
          dead: !!m.dead,
          hp: r(m.hp),
          pos: p ? [r(p.x), r(p.z)] : null,
          dest: d ? [r(d.x), r(d.z)] : null,
          speed: r(m.moveSpeed || 0),
          engagement: (m.eng && m.eng.state) || null,
          target: (m.target && m.target.id) || null,
          mover: { owner: last.owner || null, kind: last.kind || null, reason: last.reason || null },
          stop: m._movementStopReason || null,
          suppressed: (+m.suppressedUntil || 0) > now,
          stance: {
            prone: !!m.prone,
            crouching: !!(m.crouching || m.tacticalCrouch),
            crawling: !!m.crawling,
            setUp: !!m.setUp
          },
          weapon: {
            kind: w.kind || null,
            ammo: r(w.ammo, 0),
            reserveAmmo: r(w.reserveAmmo, 0),
            reloading: !!m.reloading,
            outOfAmmo: !!m.outOfAmmo
          },
          mind: mindOf(m)
        };
      })
    };
  }
  /* The full reaction table for a playtest: every layer's condition in one reading.
     Individual: band counts, stress mean/max, who is reacting (cower/flee/freeze/rage),
     suppressed. Squad: state, command phase, leader, contact, condition roll-up.
     General: each squad's Macro mission (intent/action/status) as the General briefed it. */
  function reactions(params) {
    var s = sim(),
      faction = params && params.faction,
      now = +s.time || 0,
      factions = {},
      squads = [],
      reacting = [];
    ['us', 'ge'].forEach(function (f) {
      if (faction && faction !== f) return;
      var agg = {
        alive: 0,
        bands: { steady: 0, shaken: 0, rattled: 0, broken: 0 },
        reacting: { cower: 0, flee: 0, freeze: 0, rage: 0 },
        suppressed: 0,
        meanStress: null,
        maxStress: null
      };
      var stressSum = 0,
        stressed = 0,
        stressMax = 0;
      ((s.factions && s.factions[f] && s.factions[f].squads) || []).forEach(function (sq) {
        var mission = sq._macroMission || null;
        var row = {
          id: sq.id,
          faction: f,
          state: sq.state || null,
          commandPhase: sq.commandPhase || null,
          commandRole: sq.commandRole || null,
          alive: alive(sq).length,
          captainAlive: sq.captainAlive !== false,
          inContact: !!sq.inContact,
          mission: mission
            ? {
                intent: mission.intent || null,
                action: mission.action || null,
                status: mission.status || null,
                objectiveId: mission.objectiveId || null
              }
            : null,
          mind: squadMind(sq),
          bands: { steady: 0, shaken: 0, rattled: 0, broken: 0 },
          reacting: 0
        };
        (sq.members || []).forEach(function (m) {
          if (!m || m.dead) return;
          var mind = mindOf(m),
            band = mind ? mind.band : 'steady',
            eng = (m.eng && m.eng.state) || null,
            suppressed = (+m.suppressedUntil || 0) > now;
          agg.alive++;
          if (agg.bands[band] != null) agg.bands[band]++;
          if (row.bands[band] != null) row.bands[band]++;
          if (mind) {
            stressSum += mind.stress;
            stressed++;
            if (mind.stress > stressMax) stressMax = mind.stress;
          }
          if (agg.reacting[eng] != null) agg.reacting[eng]++;
          if (suppressed) agg.suppressed++;
          if (band !== 'steady' || agg.reacting[eng] != null || suppressed) {
            row.reacting++;
            reacting.push({
              id: m.id,
              squad: sq.id,
              faction: f,
              role: m.role || null,
              band: band,
              stress: mind ? mind.stress : null,
              engagement: eng,
              suppressed: suppressed,
              hp: r(m.hp)
            });
          }
        });
        squads.push(row);
      });
      if (stressed) {
        agg.meanStress = r(stressSum / stressed, 3);
        agg.maxStress = r(stressMax, 3);
      }
      factions[f] = agg;
    });
    return { time: r(s.time, 2), factions: factions, squads: squads, reacting: reacting };
  }
  function timeline(params) {
    var s = sim(),
      T = root.BattleAITimeline;
    if (!T || !T.snapshot) throw new Error('AI timeline recorder not loaded');
    var snap = T.snapshot(s),
      since = Number(params && params.since),
      maxSamples = Math.max(0, Math.min(120, Number((params && params.samples) || 10)));
    if (!Number.isFinite(since)) since = Math.max(0, (+s.time || 0) - 30);
    return {
      time: r(s.time, 2),
      since: since,
      markers: (snap.markers || []).filter(function (m) {
        return (+m.t || 0) >= since;
      }),
      samples: (snap.samples || []).slice(-maxSamples),
      observer: snap.observer || null
    };
  }
  function diagnostics(params) {
    var s = sim(),
      X = root.BattleDiagnosticsExport,
      kind = (params && params.kind) || 'compact';
    if (!X) throw new Error('diagnostics export not loaded');
    if (kind === 'compact') return X.compact(s);
    if (kind !== 'full' && kind !== 'loops' && kind !== 'orders')
      throw new Error('kind must be compact|full|loops|orders');
    return X.snapshot(kind, s);
  }

  /* ---- operator controls (same entry points as the page UI and Skills Lab) ---- */
  function pause() {
    sim().pause();
    return statusOf();
  }
  function resume() {
    var ok = sim().resume();
    var out = statusOf();
    out.resumed = ok !== false;
    return out;
  }
  function setSpeed(params) {
    var v = Number(params && params.speed);
    if (!Number.isFinite(v)) throw new Error('speed must be a number');
    sim().setTimeScale(Math.max(MIN_SPEED, Math.min(MAX_SPEED, v)));
    return statusOf();
  }
  /* Advance N sim-seconds on the fixed 0.15 s clock (Commander/Meso tick included), then stay paused. */
  function step(params) {
    var s = sim(),
      seconds = Math.max(STEP, Math.min(MAX_STEP_SECONDS, Number((params && params.seconds) || STEP))),
      n = Math.round(seconds / STEP),
      clock = s._fixedClock;
    if (s.winner) throw new Error('battle has ended');
    s.pause();
    s.resume();
    for (var i = 0; i < n && !s.winner; i++) {
      if (clock) {
        var scale = s.timeScale;
        s.setTimeScale(1);
        clock.advance(STEP);
        s.setTimeScale(scale);
      } else {
        s.step(STEP);
        if (!s.winner && s._liveCommanderTick) s._liveCommanderTick(STEP);
      }
    }
    s.pause();
    var out = statusOf();
    out.stepped = r(n * STEP, 2);
    out.clock = clock ? 'fixed-step' : 'sim.step';
    return out;
  }
  function restart() {
    sim().restart();
    return statusOf();
  }
  /* Reload the page with flags changed (value null removes one). agentBridge=1 is always kept. */
  function reload(params) {
    var set = (params && params.flags) || {},
      next = new URLSearchParams(location.search || '');
    Object.keys(set).forEach(function (k) {
      if (set[k] === null || set[k] === undefined || set[k] === '') next.delete(k);
      else next.set(k, String(set[k]));
    });
    next.set('agentBridge', '1');
    var url = location.pathname + '?' + next.toString() + location.hash;
    setTimeout(function () {
      location.assign(url);
    }, 150);
    return { reloading: url };
  }
  function camera(params) {
    var s = sim(),
      cam = s.scene && s.scene.activeCamera,
      at = null;
    if (!cam || typeof cam.setTarget !== 'function') throw new Error('active camera cannot be aimed');
    if (params && params.soldier != null) {
      var m = findSoldier(s, params.soldier);
      if (!m || !m.root) throw new Error('unknown soldier ' + params.soldier);
      at = m.root.position;
    } else if (params && params.squad != null) {
      var sq = findSquad(s, params.squad),
        men = alive(sq);
      if (!men.length) throw new Error('squad ' + params.squad + ' has nobody alive');
      var x = 0,
        z = 0;
      men.forEach(function (o) {
        x += o.root.position.x;
        z += o.root.position.z;
      });
      at = { x: x / men.length, z: z / men.length };
    } else if (params && Number.isFinite(+params.x) && Number.isFinite(+params.z))
      at = { x: +params.x, z: +params.z };
    else throw new Error('give soldier, squad, or x and z');
    var y = s.heightAt ? s.heightAt(at.x, at.z) || 0 : 0;
    cam.setTarget(new BABYLON.Vector3(at.x, y + 1, at.z));
    if (params && Number.isFinite(+params.distance) && 'radius' in cam) cam.radius = +params.distance;
    return { camera: cam.name || null, target: [r(at.x), r(y + 1), r(at.z)] };
  }
  function screenshot(params) {
    var s = sim(),
      engine = s.scene.getEngine(),
      cam = s.scene.activeCamera,
      width = Math.max(160, Math.min(1600, Number((params && params.width) || 800)));
    if (!root.BABYLON || !BABYLON.Tools || !BABYLON.Tools.CreateScreenshotAsync)
      throw new Error('Babylon screenshot API unavailable');
    return BABYLON.Tools.CreateScreenshotAsync(engine, cam, { width: width }).then(function (dataUrl) {
      return { time: r(s.time, 2), width: width, dataUrl: dataUrl };
    });
  }

  var methods = {
    status: statusOf,
    squads: squads,
    soldiers: soldiers,
    reactions: reactions,
    timeline: timeline,
    diagnostics: diagnostics,
    pause: pause,
    resume: resume,
    setSpeed: setSpeed,
    step: step,
    restart: restart,
    reload: reload,
    camera: camera,
    screenshot: screenshot
  };
  function call(method, params) {
    if (!Object.prototype.hasOwnProperty.call(methods, method))
      return Promise.reject(new Error('unknown method ' + method));
    try {
      return Promise.resolve(methods[method](params || {}));
    } catch (e) {
      return Promise.reject(e);
    }
  }

  /* ---- socket to the local MCP server ---- */
  function show(text) {
    status = text;
    if (!badge && document.body) {
      badge = document.createElement('div');
      badge.id = 'agentBridgeBadge';
      badge.style.cssText =
        'position:fixed;left:8px;bottom:8px;z-index:99999;padding:3px 7px;border-radius:4px;font:11px Arial;' +
        'background:#1d2a1fcc;color:#cfe8d2;pointer-events:none';
      document.body.appendChild(badge);
    }
    if (badge) badge.textContent = 'Agent bridge: ' + text;
  }
  function connect() {
    if (!(port > 0) || typeof WebSocket === 'undefined') return show('API only');
    try {
      socket = new WebSocket('ws://127.0.0.1:' + port);
    } catch (e) {
      show('blocked');
      return;
    }
    show('waiting for server :' + port);
    socket.onopen = function () {
      show('connected');
      var hello = { type: 'hello', bridge: VERSION, url: location.href };
      try {
        hello.status = statusOf();
      } catch (e) {
        hello.status = null;
      }
      socket.send(JSON.stringify(hello));
    };
    socket.onmessage = function (ev) {
      var msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (!msg || msg.id == null || typeof msg.method !== 'string') return;
      call(msg.method, msg.params).then(
        function (result) {
          if (socket && socket.readyState === 1) socket.send(JSON.stringify({ id: msg.id, result: result }));
        },
        function (err) {
          if (socket && socket.readyState === 1)
            socket.send(JSON.stringify({ id: msg.id, error: String((err && err.message) || err) }));
        }
      );
    };
    socket.onclose = function () {
      socket = null;
      show('waiting for server :' + port);
      setTimeout(connect, retryMs);
    };
    socket.onerror = function () {};
  }

  root.BattleAgent = {
    version: VERSION,
    methods: Object.keys(methods),
    call: call,
    bridgeStatus: function () {
      return status;
    }
  };
  Object.keys(methods).forEach(function (k) {
    root.BattleAgent[k] = methods[k];
  });
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', connect, { once: true });
  else connect();
  if (root.GTLog) root.GTLog('[AGENT] live playtest bridge ready' + (port > 0 ? ' (ws :' + port + ')' : ''));
})(typeof window !== 'undefined' ? window : globalThis);
