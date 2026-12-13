/* #879 work item 1: do interrupted S1 take-cover bounds get back into cover? Observe only.
   Every Engagement `bound` episode a man starts for himself (moveReason 'soldier-skill:take-cover') is
   followed to its end. It ends as `arrived` (Engagement's 'reached cover'), `dead`, or interrupted, with the
   interruption's cause read from his state on the first sample after the bound:
     pinned     his pin clock runs or he is in `pinned`
     grenade    he is winding up or throwing (`throw`, or a pending grenade)
     reaction   a stress reaction took him (`cower`, `flee`, `freeze`, `rage`)
     bound-ended Engagement ended the bound itself ('controller:execution ended': it overran its window, or
                the cover went unreachable or suppressed)
     controller a controller drill took him (`advance`, `withdraw`, `station`, or another 'controller:' reason)
     other      anything else
   An interrupted man is then watched for FOLLOW_S seconds:
     rebound  he starts another take-cover bound (to the same slot or another one)
     reached  he reaches cover (the same slot or another one), whether or not he rebounded first
   A second interruption inside the window closes the first one. Reports counts by cause, the distance to the
   slot when the bound broke, the commonest '<state> <reason>' per cause, and a few examples.
   #924 diagnosis (Ivan's call (b)): the probe installs BattleCoverResumeObserver, Engagement's observe-only hook.
   For each interrupted man it keeps the first release of his own cover after the bound began (what released it)
   and the resume's last decision (go, wait:<why>, declined:<why>). Per cause, `neitherWhy` counts the men who
   reached no cover by '<release> | <resume>', and `resumed` counts the men for whom a resume went. */
(function (root) {
  var FOLLOW_S = 30,
    c,
    men,
    after,
    released;
  function pos(s) {
    return s.root && s.root.position;
  }
  function distTo(s, slot) {
    var p = pos(s);
    return p && slot ? Math.hypot(p.x - slot.x, p.z - slot.z) : null;
  }
  function cause(s, e, sim) {
    var st = (e && e.state) || '?',
      why = (e && e.transition && e.transition.reason) || '',
      G = root.BattleGrenades;
    if (st === 'pinned' || s.suppressedUntil > sim.time) return 'pinned';
    if (st === 'throw' || (G && G.pendingOf && G.pendingOf(s, sim))) return 'grenade';
    if (['cower', 'flee', 'freeze', 'rage'].indexOf(st) >= 0) return 'reaction';
    /* Engagement's own decide(): the bound overran its window, its cover went unreachable or suppressed. */
    if (why === 'controller:execution ended') return 'bound-ended';
    if (['advance', 'withdraw', 'station'].indexOf(st) >= 0 || why.indexOf('controller:') === 0)
      return 'controller';
    return 'other';
  }
  function row(key) {
    return (c.byCause[key] = c.byCause[key] || {
      n: 0,
      reboundSame: 0,
      reboundOther: 0,
      reachedSame: 0,
      reachedOther: 0,
      neither: 0,
      resumed: 0,
      slotM: [],
      detail: {},
      neitherWhy: {}
    });
  }
  function reached(e) {
    return e && e.state === 'engage' && e.transition && e.transition.reason === 'reached cover';
  }
  /* 'soldier-skill:take-cover:resume' (#879 resume, ?coverResume=0 off) is the same skill's bound going on to the
     same slot: it counts as his own bound, and after an interruption as a rebound to that slot. */
  function ownBound(s, e) {
    return (
      !!(s && !s.dead && e && e.state === 'bound') &&
      String(e.moveReason || '').indexOf('soldier-skill:take-cover') === 0
    );
  }
  function slotOf(e) {
    var cv = e && (e.cover || e.ownCover);
    return cv ? { id: cv.slotId || null, x: cv.x, z: cv.z } : null;
  }
  /* For a man who kept his record and still reached no cover: where the window found him. */
  function keptAt(s, sim) {
    var e = s && s.eng;
    if (!s || s.dead) return 'kept (dead)';
    return (
      'kept (' +
      ((e && e.state) || '?') +
      (s.suppressedUntil > sim.time ? ', pinned' : '') +
      (e && e.cover && e.ownCover && e.cover !== e.ownCover ? ', other cover' : '') +
      ')'
    );
  }
  function settle(f, outcome, s, sim) {
    var r = row(f.cause);
    if (f.resumedGo) r.resumed++;
    if (outcome) r[outcome]++;
    else if (!f.rebound) {
      r.neither++;
      var key = (f.released || (sim ? keptAt(s, sim) : 'kept')) + (f.resume ? ' | ' + f.resume : '');
      r.neitherWhy[key] = (r.neitherWhy[key] || 0) + 1;
    }
  }
  function top(map, k) {
    return Object.keys(map)
      .sort(function (a, b) {
        return map[b] - map[a];
      })
      .slice(0, k)
      .map(function (key) {
        return key + ' x' + map[key];
      });
  }
  (root.BattleProbes = root.BattleProbes || {})['cover-bound-interruptions'] = {
    every: 0.15,
    start: function () {
      c = { followSeconds: FOLLOW_S, episodes: 0, arrived: 0, dead: 0, open: 0, byCause: {}, examples: [] };
      men = new Map();
      after = new Map();
      released = new Map();
      /* Engagement calls this only where it releases a man's own cover or the resume decides; it writes nothing. */
      root.BattleCoverResumeObserver = function (s, battle, event, detail) {
        var f = after.get(s);
        if (event === 'released') {
          released.set(s, { at: +battle.time || 0, detail: String(detail) });
          if (f && !f.released) f.released = String(detail);
        } else if (event === 'resume' && f) {
          f.resume = String(detail);
          if (detail === 'go') f.resumedGo = true;
        }
      };
    },
    sample: function (sim) {
      var all = root.BattleModules.unitsFor(sim);
      for (var i = 0; i < all.length; i++) {
        var s = all[i],
          e = s && s.eng,
          rec = men.get(s),
          f = after.get(s),
          own = ownBound(s, e);
        if (f) {
          var now = slotOf(e),
            same = !!(now && now.id && now.id === f.slotId);
          if (own && !rec && !f.rebound) {
            f.rebound = true;
            row(f.cause)[same ? 'reboundSame' : 'reboundOther']++;
          }
          if (!s.dead && reached(e)) {
            settle(f, same ? 'reachedSame' : 'reachedOther');
            after.delete(s);
          } else if (s.dead || sim.time - f.at > FOLLOW_S) {
            settle(f, null, s, sim);
            after.delete(s);
          }
        }
        if (own && !rec) {
          var slot = slotOf(e);
          men.set(s, { since: sim.time, slot: slot });
          c.episodes++;
          continue;
        }
        if (own || !rec) continue;
        men.delete(s);
        if (s.dead) {
          c.dead++;
          continue;
        }
        if (reached(e)) {
          c.arrived++;
          continue;
        }
        var why = cause(s, e, sim),
          d = distTo(s, rec.slot),
          r = row(why),
          label = ((e && e.state) || '?') + ' ' + ((e && e.transition && e.transition.reason) || '');
        r.n++;
        r.detail[label] = (r.detail[label] || 0) + 1;
        if (d != null) r.slotM.push(+d.toFixed(1));
        if (c.examples.length < 12)
          c.examples.push({
            soldier: s.id,
            faction: s.faction,
            role: s.role,
            at: +sim.time.toFixed(2),
            boundS: +(sim.time - rec.since).toFixed(2),
            cause: why,
            detail: label,
            slot: rec.slot && rec.slot.id,
            slotM: d == null ? null : +d.toFixed(1)
          });
        var prev = after.get(s);
        if (prev) settle(prev, null, s, sim); // interrupted again inside the window: the first one never got into cover
        var rel = released.get(s);
        after.set(s, {
          at: sim.time,
          cause: why,
          slotId: rec.slot && rec.slot.id,
          rebound: false,
          released: rel && rel.at >= rec.since ? rel.detail : null,
          resume: null,
          resumedGo: false
        });
      }
    },
    report: function () {
      c.open = men.size;
      c.following = after.size;
      Object.keys(c.byCause).forEach(function (k) {
        var r = c.byCause[k],
          m = r.slotM.sort(function (a, b) {
            return a - b;
          });
        r.slotMedianM = m.length ? m[Math.floor(m.length / 2)] : null;
        delete r.slotM;
        r.detail = top(r.detail, 5);
        r.neitherWhy = top(r.neitherWhy, 8);
      });
      root.BattleCoverResumeObserver = null;
      return c;
    }
  };
})(window);
