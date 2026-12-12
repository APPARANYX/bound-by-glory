/* #414 placement authority: what prepared and runtime defense works do to men in real battles. Observe only.
   Per battle: works by type and faction, the plan's placement stats (rejected sites by reason, relocated, omitted
   by type including runtime engineer works, posts dropped; absent under ?workPlacement=0); and per sample,
   men within 3 m of a work's slab who are stopped short of their destination (> 2 m away, not moving), with their
   stop reason, plus garrison posts whose claimant has been more than 6 m away from it for 20 s or more. */
(function (root) {
  var c, away;
  function bump(m, k) {
    m[k] = (m[k] || 0) + 1;
  }
  (root.BattleProbes = root.BattleProbes || {})['defense-works'] = {
    every: 0.5,
    start: function () {
      c = {
        works: {},
        placement: {},
        stuckNearWork: 0,
        stuckNearWorkByType: {},
        stuckReasons: {},
        unreachedPosts: 0,
        samples: 0
      };
      away = new Map();
    },
    sample: function (sim) {
      c.samples++;
      var plans = sim._defensePlans || {},
        works = [];
      ['us', 'ge'].forEach(function (f) {
        var p = plans[f];
        if (p && p.works) works = works.concat(p.works);
      });
      var men = root.BattleModules.unitsFor(sim);
      for (var i = 0; i < men.length; i++) {
        var s = men[i];
        if (!s || s.dead || s.isPlayer || !s.root) continue;
        var p = s.root.position,
          d = s.destination || s.orderDestination;
        if (d && !s.moving && Math.hypot(d.x - p.x, d.z - p.z) > 2) {
          for (var k = 0; k < works.length; k++) {
            var w = works[k],
              hit = false;
            for (var m = 0; m < (w.obstacles || []).length && !hit; m++) {
              var o = w.obstacles[m];
              if (Math.hypot(o.x - p.x, o.z - p.z) <= (+o.radius || 1) + 3) hit = true;
            }
            if (hit) {
              c.stuckNearWork++;
              bump(c.stuckNearWorkByType, w.type);
              bump(c.stuckReasons, s._movementStopReason || 'none');
              break;
            }
          }
        }
        var post = s._planPost;
        if (post) {
          var far = Math.hypot(post.x - p.x, post.z - p.z) > 6,
            since = away.get(s);
          if (far && since == null) away.set(s, sim.time);
          else if (!far) away.delete(s);
          else if (since != null && sim.time - since >= 20) {
            c.unreachedPosts++;
            away.set(s, Infinity);
          }
        }
      }
    },
    report: function (sim) {
      var plans = sim._defensePlans || {};
      ['us', 'ge'].forEach(function (f) {
        var p = plans[f];
        if (!p) return;
        (p.works || []).forEach(function (w) {
          c.works[f + ':' + w.type] = (c.works[f + ':' + w.type] || 0) + 1;
        });
        if (p.stats && p.stats.placement) c.placement[f] = p.stats.placement;
      });
      return c;
    }
  };
})(window);
