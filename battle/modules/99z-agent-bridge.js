/* Live playtest agent bridge. Opt-in with ?agentBridge=1; absent the flag this file does nothing.
   Exposes window.BattleAgent (observe + operator controls) and, unless ?agentBridgePort=0, connects out
   to a local MCP server (tools/agent-bridge-mcp, default ws://127.0.0.1:8765) that relays agent calls.
   Observe calls only read state and reuse BattleDiagnosticsExport / BattleAITimeline; the soldiers and
   reactions readings carry per-man condition (module 17 stress/band, declared in its READERS table)
   and the squad/general reaction table, plus each man's facing and what he is aiming at. `engagement`
   and `find` answer "who is actually fighting" and "which squad is worth looking at" without walking
   the timeline. Heavy payloads (the loops body, the timeline observer, mission evidence, the dead) are
   opt-in so a reading fits a reply budget. Controls use the
   same operator entry points as the page UI and Skills Lab (pause, resume, setTimeScale, the fixed-step
   clock, restart); the bridge never writes squad, soldier, order or movement state and has no eval.
   The camera is presentation only: it may be moved and pointed, and the reply says whether it moved. */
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
  function heightAtOf(s, x, z) {
    return (s.heightAt && s.heightAt(x, z)) || 0;
  }
  function wrapPi(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }
  function deg(rad) {
    return r((rad * 180) / Math.PI, 1);
  }
  /* Where a man is looking. Module 15g writes root.rotation.y = atan2(forward.x, forward.z),
     so forward is (sin yaw, cos yaw) on the x/z plane. */
  function facingOf(m) {
    var rot = m && m.root && m.root.rotation;
    if (!rot || !Number.isFinite(+rot.y)) return null;
    /* root.rotation.y accumulates without wrapping as a man turns, so it reaches several full
       turns (968 degrees seen in play). The engine does not care - facingError normalises with
       atan2(sin, cos) - but a reading has to be wrapped to be legible. */
    var yaw = wrapPi(+rot.y);
    return {
      yaw: r(yaw, 3),
      deg: deg(yaw),
      forward: [r(Math.sin(yaw), 3), r(Math.cos(yaw), 3)]
    };
  }
  /* What a man is actually aiming at: perception's target resolved to a position, a range and a
     bearing off his own bore. Null when perception has given him no target - which is itself the
     reading you want, since `engage` is gated on this field. */
  function aimOf(m) {
    var t = m && m.target;
    if (!t || !t.root || !t.root.position) return null;
    var p = m.root && m.root.position;
    if (!p) return null;
    var tp = t.root.position,
      dx = tp.x - p.x,
      dz = tp.z - p.z,
      bearing = Math.atan2(dx, dz),
      rot = m.root.rotation,
      off = rot && Number.isFinite(+rot.y) ? wrapPi(bearing - +rot.y) : null;
    return {
      targetId: t.id != null ? t.id : null,
      targetFaction: t.faction || null,
      targetDead: !!t.dead,
      pos: [r(tp.x), r(tp.z)],
      range: r(Math.sqrt(dx * dx + dz * dz)),
      bearingDeg: deg(bearing),
      offBoreDeg: off == null ? null : deg(off)
    };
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
  /* `alive` rises again when reinforcement squads arrive, so it is not a loss measure. `roster`
     (every man ever fielded) and `dead` (men actually down) make attrition readable alongside it. */
  function sideOf(s, f) {
    var side = (s.factions && s.factions[f]) || null,
      roster = (s._roster && s._roster[f]) || [],
      dead = 0;
    roster.forEach(function (m) {
      if (m && m.dead) dead++;
    });
    return {
      alive: side ? side.alive : null,
      kills: side ? side.kills : null,
      squads: side ? side.squads.length : 0,
      roster: roster.length,
      dead: dead
    };
  }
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
      us: sideOf(s, 'us'),
      ge: sideOf(s, 'ge'),
      camera: (s.scene && s.scene.activeCamera && s.scene.activeCamera.name) || null
    };
  }
  /* The exporter embeds the whole `mission.observations` evidence blob in every squad row, which
     overflows any sane reply budget at five squads. Default to a slim row; `verbose` restores it. */
  function slimSquadRow(row) {
    if (!row || typeof row !== 'object') return row;
    var out = {},
      k;
    for (k in row) if (Object.prototype.hasOwnProperty.call(row, k)) out[k] = row[k];
    if (out.mission && typeof out.mission === 'object') {
      var mission = {},
        j;
      for (j in out.mission)
        if (Object.prototype.hasOwnProperty.call(out.mission, j) && j !== 'observations')
          mission[j] = out.mission[j];
      if (out.mission.observations) mission.observationsOmitted = true;
      out.mission = mission;
    }
    if (out.fireControlTrail && out.fireControlTrail.length != null)
      out.fireControlTrail = out.fireControlTrail.length;
    return out;
  }
  function squads(params) {
    var s = sim(),
      faction = params && params.faction,
      verbose = !!(params && params.verbose),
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
    if (!verbose) list = list.map(slimSquadRow);
    return { time: r(s.time, 2), verbose: verbose, squads: list };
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
    var now = +s.time || 0,
      includeDead = !!(params && params.includeDead),
      all = sq.members || [],
      deadCount = 0;
    all.forEach(function (m) {
      if (m && m.dead) deadCount++;
    });
    /* Dead men keep their engagement, mover and mind fields, so they otherwise pollute a squad
       reading. Default to the living; `includeDead` brings the bodies back for corpse-state work. */
    var members = all.filter(function (m) {
      return m && (includeDead || !m.dead);
    });
    return {
      time: r(s.time, 2),
      squad: sq.id,
      faction: sq.faction,
      state: sq.state || null,
      captainAlive: sq.captainAlive !== false,
      inContact: !!sq.inContact,
      dead: deadCount,
      includeDead: includeDead,
      mind: squadMind(sq),
      soldiers: members.map(function (m) {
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
          facing: facingOf(m),
          aim: aimOf(m),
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
  /* Who is actually in the fight. One small reading instead of digging a faction engagement
     histogram out of the timeline samples: per faction the engagement-state counts, and per squad
     how many men hold a target, are in `engage`, are in cover, prone, suppressed or stopped.
     `engage` is gated on a man holding a target, so withTarget and engaged move together. */
  function engagement(params) {
    var s = sim(),
      faction = params && params.faction,
      now = +s.time || 0,
      factions = {},
      rows = [];
    ['us', 'ge'].forEach(function (f) {
      if (faction && faction !== f) return;
      var agg = {
        alive: 0,
        inContactSquads: 0,
        menInContactSquads: 0,
        withTarget: 0,
        engaged: 0,
        inCover: 0,
        prone: 0,
        crouching: 0,
        suppressed: 0,
        stopped: 0,
        states: {}
      };
      ((s.factions && s.factions[f] && s.factions[f].squads) || []).forEach(function (sq) {
        var row = {
          id: sq.id,
          faction: f,
          state: sq.state || null,
          inContact: !!sq.inContact,
          alive: 0,
          withTarget: 0,
          engaged: 0,
          inCover: 0,
          prone: 0,
          suppressed: 0,
          stopped: 0,
          states: {}
        };
        (sq.members || []).forEach(function (m) {
          if (!m || m.dead) return;
          var eng = (m.eng && m.eng.state) || 'none',
            mind = mindOf(m);
          agg.alive++;
          row.alive++;
          agg.states[eng] = (agg.states[eng] || 0) + 1;
          row.states[eng] = (row.states[eng] || 0) + 1;
          if (m.target) {
            agg.withTarget++;
            row.withTarget++;
          }
          if (eng === 'engage') {
            agg.engaged++;
            row.engaged++;
          }
          if (mind && mind.inCover) {
            agg.inCover++;
            row.inCover++;
          }
          if (m.prone) {
            agg.prone++;
            row.prone++;
          }
          if (m.crouching || m.tacticalCrouch) agg.crouching++;
          if ((+m.suppressedUntil || 0) > now) {
            agg.suppressed++;
            row.suppressed++;
          }
          if (!+m.moveSpeed) {
            agg.stopped++;
            row.stopped++;
          }
        });
        if (sq.inContact) {
          agg.inContactSquads++;
          agg.menInContactSquads += row.alive;
        }
        rows.push(row);
      });
      factions[f] = agg;
    });
    return { time: r(s.time, 2), factions: factions, squads: rows };
  }
  /* Jump straight to the squad worth looking at instead of polling each one. Filters read the same
     state the other observe calls expose and write nothing. */
  function find(params) {
    var s = sim(),
      p = params || {},
      out = [];
    allSquads(s).forEach(function (sq) {
      if (p.faction && sq.faction !== p.faction) return;
      var men = alive(sq);
      if (!men.length && !p.includeEmpty) return;
      var withTarget = 0,
        engaged = 0,
        stoppedArrived = 0,
        inCover = 0;
      men.forEach(function (m) {
        if (m.target) withTarget++;
        if (m.eng && m.eng.state === 'engage') engaged++;
        if (!+m.moveSpeed && m._movementStopReason === 'arrived') stoppedArrived++;
        var mind = mindOf(m);
        if (mind && mind.inCover) inCover++;
      });
      if (p.inContact != null && !!sq.inContact !== !!p.inContact) return;
      if (p.noTargets && withTarget > 0) return;
      if (p.stalled && !(men.length && stoppedArrived === men.length)) return;
      if (p.minAlive != null && men.length < +p.minAlive) return;
      out.push({
        id: sq.id,
        faction: sq.faction,
        state: sq.state || null,
        commandPhase: sq.commandPhase || null,
        alive: men.length,
        inContact: !!sq.inContact,
        withTarget: withTarget,
        engaged: engaged,
        stoppedArrived: stoppedArrived,
        inCover: inCover
      });
    });
    return { time: r(s.time, 2), matches: out.length, squads: out };
  }
  function timeline(params) {
    var s = sim(),
      T = root.BattleAITimeline;
    if (!T || !T.snapshot) throw new Error('AI timeline recorder not loaded');
    var snap = T.snapshot(s),
      since = Number(params && params.since),
      kinds = params && params.kinds,
      /* The observer carries full per-frame rosters and dwarfs everything else - a 176 s window ran
         to about 4 MB. Both it and the 1 s samples are now opt-in. */
      wantObserver = !!(params && params.observer),
      maxSamples = Math.max(0, Math.min(120, Number((params && params.samples) || 0)));
    if (!Number.isFinite(since)) since = Math.max(0, (+s.time || 0) - 30);
    var markers = (snap.markers || []).filter(function (m) {
      return (+m.t || 0) >= since;
    });
    if (Array.isArray(kinds) && kinds.length)
      markers = markers.filter(function (m) {
        return kinds.indexOf(m.kind) >= 0;
      });
    return {
      time: r(s.time, 2),
      since: since,
      markerCount: markers.length,
      markers: markers,
      samples: (snap.samples || []).slice(-maxSamples),
      observer: wantObserver ? snap.observer || null : null,
      observerOmitted: !wantObserver
    };
  }
  /* Pull the loop alerts out of the loops payload. The payload is dominated by the tactical
     snapshot, and a reply budget truncates the head, so the alerts - the only reason to ask for
     this kind - were unreachable. Bounded walk: skips the known-huge evidence subtree. */
  function collectAlerts(node, out, depth) {
    out = out || [];
    depth = depth || 0;
    if (!node || typeof node !== 'object' || depth > 6 || out.length >= 500) return out;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length && out.length < 500; i++) collectAlerts(node[i], out, depth + 1);
      return out;
    }
    if (node.kind === 'loop-alert' || node.diagnosticKind) {
      out.push(node);
      return out;
    }
    for (var k in node)
      if (Object.prototype.hasOwnProperty.call(node, k) && k !== 'observations' && out.length < 500)
        collectAlerts(node[k], out, depth + 1);
    return out;
  }
  function diagnostics(params) {
    var s = sim(),
      X = root.BattleDiagnosticsExport,
      kind = (params && params.kind) || 'compact',
      verbose = !!(params && params.verbose);
    if (!X) throw new Error('diagnostics export not loaded');
    if (kind === 'compact') return X.compact(s);
    if (kind !== 'full' && kind !== 'loops' && kind !== 'orders')
      throw new Error('kind must be compact|full|loops|orders');
    var payload = X.snapshot(kind, s);
    if (kind === 'loops' && !verbose) {
      var alerts = collectAlerts(payload);
      return {
        type: 'battle-ai-loop-alerts',
        time: r(s.time, 2),
        count: alerts.length,
        alerts: alerts,
        note: 'alerts only; pass verbose for the full loops payload'
      };
    }
    return payload;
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
  /* Move the active camera, not just its aim. The page's default `cam` is a UniversalCamera, which
     has no `radius`, so the old distance argument was silently dropped and setTarget only swung the
     camera where it stood - from a kilometre away that looked like nothing happened. ArcRotate
     cameras (?follow=1 / ?orbit=1) take setPosition; free cameras take a direct position write.
     The reply now says which camera answered and whether it actually moved. */
  function placeCamera(cam, from, look) {
    var V = root.BABYLON && root.BABYLON.Vector3,
      aim = typeof cam.setTarget === 'function',
      /* ArcRotate orbits a target, so the target must be set before setPosition recomputes
         alpha/beta/radius around it. A free camera instead derives its rotation from wherever it
         currently stands, so it has to be moved BEFORE it is aimed - aiming first leaves the old
         rotation and the shot points at the ground. */
      arc = typeof cam.setPosition === 'function',
      moved = false;
    if (!V) return false;
    if (arc && aim) cam.setTarget(new V(look.x, look.y, look.z));
    if (from) {
      if (arc) {
        cam.setPosition(new V(from.x, from.y, from.z));
        moved = true;
      } else if (cam.position && Number.isFinite(+cam.position.x)) {
        cam.position.x = from.x;
        cam.position.y = from.y;
        cam.position.z = from.z;
        moved = true;
      }
    }
    if (!arc && aim) cam.setTarget(new V(look.x, look.y, look.z));
    return moved;
  }
  function camera(params) {
    var s = sim(),
      cam = s.scene && s.scene.activeCamera,
      p = params || {},
      mode = p.mode || 'target',
      man = null,
      at = null;
    if (!cam || typeof cam.setTarget !== 'function') throw new Error('active camera cannot be aimed');
    if (p.soldier != null) {
      man = findSoldier(s, p.soldier);
      if (!man || !man.root) throw new Error('unknown soldier ' + p.soldier);
      at = man.root.position;
    } else if (p.squad != null) {
      var sq = findSquad(s, p.squad),
        men = alive(sq);
      if (!men.length) throw new Error('squad ' + p.squad + ' has nobody alive');
      var x = 0,
        z = 0;
      men.forEach(function (o) {
        x += o.root.position.x;
        z += o.root.position.z;
      });
      at = { x: x / men.length, z: z / men.length };
    } else if (Number.isFinite(+p.x) && Number.isFinite(+p.z)) at = { x: +p.x, z: +p.z };
    else throw new Error('give soldier, squad, or x and z');

    var ground = heightAtOf(s, at.x, at.z),
      distance = Number.isFinite(+p.distance) ? +p.distance : 12,
      height = Number.isFinite(+p.height) ? +p.height : 2.4,
      out = {
        camera: cam.name || null,
        mode: mode,
        target: [r(at.x), r(ground + 1), r(at.z)],
        moved: false
      };

    if (mode === 'forward' || mode === 'shoulder' || mode === 'eyes') {
      if (!man) throw new Error('mode ' + mode + ' needs a soldier');
      var facing = facingOf(man);
      if (!facing) throw new Error('soldier ' + p.soldier + ' has no facing to follow');
      var fx = facing.forward[0],
        fz = facing.forward[1],
        /* eyes: sit at the man's head. forward/shoulder: sit behind him looking down his bore. */
        back = mode === 'eyes' ? 0 : distance,
        eye = mode === 'eyes' ? 1.7 : height,
        px = at.x - fx * back,
        pz = at.z - fz * back,
        ahead = Number.isFinite(+p.lookAhead) ? +p.lookAhead : 60,
        lx = at.x + fx * ahead,
        lz = at.z + fz * ahead;
      out.moved = placeCamera(
        cam,
        { x: px, y: heightAtOf(s, px, pz) + eye, z: pz },
        { x: lx, y: ground + 1.6, z: lz }
      );
      out.facing = facing;
      out.lookAt = [r(lx), r(ground + 1.6), r(lz)];
      out.aim = aimOf(man);
      if (!out.moved) out.note = 'camera has no movable position; aim only';
      return out;
    }

    /* Plain aim. Honour distance on any camera: ArcRotate keeps using radius, everything else gets
       pulled to the requested distance along its current look direction. */
    if (Number.isFinite(+p.distance) && 'radius' in cam) {
      cam.radius = +p.distance;
      out.moved = true;
      out.radius = +p.distance;
    }
    var placed = null;
    if (!out.moved && Number.isFinite(+p.distance) && cam.position && Number.isFinite(+cam.position.x)) {
      var dx = cam.position.x - at.x,
        dz = cam.position.z - at.z,
        len = Math.sqrt(dx * dx + dz * dz) || 1,
        nx = at.x + (dx / len) * distance,
        nz = at.z + (dz / len) * distance;
      placed = { x: nx, y: heightAtOf(s, nx, nz) + height, z: nz };
    }
    var m = placeCamera(cam, placed, { x: at.x, y: ground + 1, z: at.z });
    out.moved = out.moved || m;
    if (man) {
      out.facing = facingOf(man);
      out.aim = aimOf(man);
    }
    if (!out.moved && Number.isFinite(+p.distance))
      out.note = 'camera has no movable position or radius; distance ignored';
    return out;
  }
  /* Frame and shoot in one call: any camera argument is applied first, so an over-the-shoulder
     screenshot of one man no longer needs two round trips. */
  function screenshot(params) {
    var s = sim(),
      p = params || {},
      framed = null;
    if (p.soldier != null || p.squad != null || (Number.isFinite(+p.x) && Number.isFinite(+p.z)))
      framed = camera(p);
    var engine = s.scene.getEngine(),
      cam = s.scene.activeCamera,
      width = Math.max(160, Math.min(1600, Number(p.width || 800)));
    if (!root.BABYLON || !BABYLON.Tools || !BABYLON.Tools.CreateScreenshotAsync)
      throw new Error('Babylon screenshot API unavailable');
    return BABYLON.Tools.CreateScreenshotAsync(engine, cam, { width: width }).then(function (dataUrl) {
      return { time: r(s.time, 2), width: width, framed: framed, dataUrl: dataUrl };
    });
  }

  var methods = {
    status: statusOf,
    squads: squads,
    soldiers: soldiers,
    reactions: reactions,
    timeline: timeline,
    diagnostics: diagnostics,
    engagement: engagement,
    find: find,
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
