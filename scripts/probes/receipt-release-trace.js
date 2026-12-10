/* Receipt-release trace (#902 investigation, Ivan's call 2026-12-10). Observe only: reads public state and Command
   Reception's read-only peek, draws no RNG, writes nothing, so a battle is unchanged.
   Answers three questions about R5b's receipt-gated release:
   1. Deferred windows: how long a man keeps executing a controller order after the controller ended it, until he hears
      the release or its replacement; how far he moves meanwhile, in or out of contact, and how each window ends.
   2. Order-handoff churn: for every order-handoff-churn alert, the squad's per-man order gains and losses over the 30 s
      before it, each labelled by cause (release heard, instant retire, parked hold, replacement, resume of the same key).
   3. Casualties: for every death, whether he was in a deferred window, how long, how far he moved in the last 10 s, and
      his squad's contact. */
(function (root) {
  'use strict';
  var EVERY = 0.5,
    HISTORY = 30;
  var men, windows, alertsSeen, alerts, deaths, totals;
  function units(sim) {
    try {
      return root.BattleModules.unitsFor(sim) || [];
    } catch (_) {
      return [];
    }
  }
  function pos(s) {
    var p = s && s.root && s.root.position;
    return p ? { x: +p.x || 0, z: +p.z || 0 } : null;
  }
  function stable(s) {
    return (s._movementResolver && s._movementResolver.stable) || null;
  }
  function liveOrder(s) {
    return !!((s._fireteamDestination || s.orderDestination) && !stable(s));
  }
  function releaseRecord(s, sim) {
    var CR = root.BattleCommandReception;
    if (!CR || !CR.peek) return null;
    var rec = CR.peek(s, sim, 'movement', 'soldier:' + String(s.id));
    if (!rec || !rec.data || !rec.data.release) return null;
    return rec;
  }
  function idOf(s) {
    return String(s.faction) + ':' + String(s.id);
  }
  function close(sim, m, how) {
    var w = m.window;
    if (!w) return;
    w.end = +(+sim.time).toFixed(1);
    w.seconds = +(w.end - w.start).toFixed(1);
    w.endedBy = how;
    w.moved = +w.moved.toFixed(1);
    w.movedInContact = +w.movedInContact.toFixed(1);
    windows.push(w);
    totals.windows++;
    totals.windowSeconds += w.seconds;
    totals.windowMoved += w.moved;
    totals.windowMovedInContact += w.movedInContact;
    totals.endedBy[how] = (totals.endedBy[how] || 0) + 1;
    m.window = null;
  }
  function sample(sim) {
    var now = +sim.time || 0;
    units(sim).forEach(function (s) {
      if (!s || s.isPlayer) return;
      var id = idOf(s),
        m = men.get(id);
      if (!m) men.set(id, (m = { last: null, trail: [], window: null, done: false, moves: [] }));
      if (m.done) return;
      var p = pos(s),
        sq = s.squad,
        contact = !!(sq && sq.inContact);
      if (s.dead) {
        m.done = true;
        var moved10 = 0;
        m.moves.forEach(function (mv) {
          if (now - mv.t <= 10) moved10 += mv.d;
        });
        deaths.push({
          t: +now.toFixed(1),
          man: id,
          squad: sq ? String(sq.id) : null,
          phase: (sq && sq.commandPhase) || null,
          inContact: contact,
          inDeferredWindow: !!m.window,
          deferredFor: m.window ? +(now - m.window.start).toFixed(1) : 0,
          deferredMoved: m.window ? +m.window.moved.toFixed(1) : 0,
          moved10: +moved10.toFixed(1),
          hadOrder: !!(m.last && m.last.ord),
          key: m.last ? m.last.key : null,
          engState: m.last ? m.last.eng : null
        });
        if (m.window) close(sim, m, 'death');
        return;
      }
      var rec = releaseRecord(s, sim),
        key = s._fireteamPublishKey || null,
        cur = {
          t: +now.toFixed(1),
          ord: liveOrder(s),
          key: key,
          hold: stable(s) ? stable(s).reason || 'stable' : null,
          rel: rec ? rec.phase : null,
          relKey: rec && rec.data ? String(rec.data.publishKey || '') : null,
          eng: s.eng ? s.eng.state : null,
          contact: contact
        },
        last = m.last,
        d = last && p && m.p ? Math.hypot(p.x - m.p.x, p.z - m.p.z) : 0;
      m.p = p;
      if (d > 0) m.moves.push({ t: now, d: d });
      while (m.moves.length && now - m.moves[0].t > 10) m.moves.shift();
      /* Deferred window: a release for his current key is out and he still carries that key. */
      var deferred = !!(rec && key && cur.relKey === 'release:' + key && rec.phase !== 'adopted');
      if (m.window) {
        m.window.moved += d;
        if (contact) m.window.movedInContact += d;
        if (cur.rel === 'unreachable') m.window.unreachable = true;
        if (key !== m.window.key)
          close(sim, m, rec && rec.phase === 'adopted' ? 'release-heard' : 'replacement');
        else if (!deferred && rec && rec.phase === 'adopted') close(sim, m, 'release-heard');
      }
      if (deferred && !m.window)
        m.window = {
          man: id,
          squad: sq ? String(sq.id) : null,
          key: key,
          start: +now.toFixed(1),
          startContact: contact,
          moved: 0,
          movedInContact: 0,
          unreachable: rec.phase === 'unreachable'
        };
      /* Order gains and losses, labelled by cause. */
      if (last && last.ord !== cur.ord) {
        var cause = cur.ord
          ? last.key && last.key === key
            ? 'resume-same-key'
            : 'new-order'
          : last.rel && last.relKey === 'release:' + last.key
            ? 'release-heard'
            : cur.hold
              ? 'parked:' + cur.hold
              : 'instant-retire';
        m.trail.push({ t: cur.t, gained: cur.ord, cause: cause, key: key || last.key, contact: contact });
        totals.flips[cause] = (totals.flips[cause] || 0) + 1;
      } else if (last && last.ord && cur.ord && last.key && key && last.key !== key) {
        m.trail.push({ t: cur.t, gained: true, cause: 'replacement', key: key, contact: contact });
        totals.flips.replacement = (totals.flips.replacement || 0) + 1;
      }
      while (m.trail.length && now - m.trail[0].t > HISTORY) m.trail.shift();
      m.last = cur;
    });
    var al = (sim._aiLoopWatch && sim._aiLoopWatch.alerts) || [];
    for (var i = 0; i < al.length; i++) {
      var a = al[i],
        k = a.key + '|' + a.at;
      if (alertsSeen[k] || a.kind !== 'order-handoff-churn') continue;
      alertsSeen[k] = 1;
      var trails = {};
      men.forEach(function (m, id) {
        if (id.indexOf(String(a.faction) + ':') !== 0 || !m.trail.length) return;
        var u = units(sim).find(function (s) {
          return idOf(s) === id;
        });
        if (u && u.squad && String(u.squad.id) === String(a.squadId)) trails[id] = m.trail.slice();
      });
      var causes = {};
      Object.keys(trails).forEach(function (id) {
        trails[id].forEach(function (f) {
          causes[f.cause] = (causes[f.cause] || 0) + 1;
        });
      });
      alerts.push({
        at: a.at,
        faction: a.faction,
        squad: a.squadId,
        phases: a.phases,
        rules: a.rules,
        sequence: a.sequence,
        causes: causes,
        trails: trails
      });
    }
  }
  (root.BattleProbes = root.BattleProbes || {})['receipt-release-trace'] = {
    every: EVERY,
    start: function () {
      men = new Map();
      windows = [];
      alertsSeen = Object.create(null);
      alerts = [];
      deaths = [];
      totals = {
        windows: 0,
        windowSeconds: 0,
        windowMoved: 0,
        windowMovedInContact: 0,
        endedBy: {},
        flips: {}
      };
    },
    sample: sample,
    report: function (sim) {
      sample(sim);
      men.forEach(function (m) {
        if (m.window) close(sim, m, 'battle-end');
      });
      var inWindow = deaths.filter(function (d) {
        return d.inDeferredWindow;
      }).length;
      return {
        totals: {
          windows: totals.windows,
          meanWindowSeconds: totals.windows ? +(totals.windowSeconds / totals.windows).toFixed(2) : 0,
          meanWindowMoved: totals.windows ? +(totals.windowMoved / totals.windows).toFixed(2) : 0,
          movedInContact: +totals.windowMovedInContact.toFixed(1),
          endedBy: totals.endedBy,
          flips: totals.flips,
          deaths: deaths.length,
          deathsInDeferredWindow: inWindow,
          handoffChurnAlerts: alerts.length
        },
        alerts: alerts,
        deaths: deaths,
        windows: windows.slice(0, 400)
      };
    }
  };
})(window);
