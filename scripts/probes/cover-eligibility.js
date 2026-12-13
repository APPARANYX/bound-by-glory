/* #879 item 2: why does S1 take-cover so rarely find a usable slot (#868: 80 of 2,917 checks)? Observe only.
   The probe installs BattleCoverEligibilityObserver, Engagement's observe-only hook (absent on the page). For each
   take-cover attempt Engagement reports either the pre-gate that stopped it, in the gates' own order:
     no-threat, in-cover, has-claim, reloading, stoppage, 'state <s>' (cannot bound from it), cadence
   or a search, with findCover's tally:
     filter  per nearby slot, why it was not a candidate (out-of-range, faces-away, no-shelter, held,
             poor-quality) or 'candidate'; plus the obstacles scanned
     choice  per candidate, the choice gate that refused it (forward-guard, unreachable-memory,
             leader-anchor-limit, target-too-close, behind-order-line, lower-ranked-slot, no-standing-los,
             no-standing-muzzle-line, path-unreachable)
     outcome selected, incumbent-preferred, no-viable-cover, reservation-failed, no-target
   Reports per side and in total: pre-gate counts (cadence apart), searches and outcomes, summed filter and choice
   counts, and how many searches found no candidate at all, by the filter that removed the most slots. */
(function (root) {
  var c;
  function bump(map, key, n) {
    map[key] = (map[key] || 0) + (n == null ? 1 : n);
  }
  function side(f) {
    return (c.bySide[f] = c.bySide[f] || {
      preGate: {},
      cadence: 0,
      searches: 0,
      outcome: {},
      filter: {},
      choice: {},
      noCandidate: 0,
      noCandidateBy: {},
      noObstacleNear: 0
    });
  }
  function record(r, stage, code, tally) {
    if (stage === 'pre-gate') {
      if (code === 'cadence') r.cadence++;
      else bump(r.preGate, code);
      return;
    }
    r.searches++;
    bump(r.outcome, (tally && tally.outcome) || code);
    var f = (tally && tally.filter) || {},
      worst = null;
    Object.keys(f).forEach(function (k) {
      if (k === 'obstacles') return;
      bump(r.filter, k, f[k]);
      if (k !== 'candidate' && (!worst || f[k] > f[worst])) worst = k;
    });
    Object.keys((tally && tally.choice) || {}).forEach(function (k) {
      bump(r.choice, k, tally.choice[k]);
    });
    if (!f.obstacles) r.noObstacleNear++;
    if (!f.candidate) {
      r.noCandidate++;
      bump(r.noCandidateBy, worst || 'no-slot-near');
    }
  }
  (root.BattleProbes = root.BattleProbes || {})['cover-eligibility'] = {
    every: 0,
    start: function () {
      c = { bySide: {}, total: null };
      /* Engagement calls this only at take-cover's gates and after its search; it writes nothing. */
      root.BattleCoverEligibilityObserver = function (s, battle, stage, code, tally) {
        if (!s || s.dead) return;
        record(side(s.faction || '?'), stage, String(code), tally);
        record(side('all'), stage, String(code), tally);
      };
    },
    sample: function () {},
    report: function () {
      root.BattleCoverEligibilityObserver = null;
      c.total = c.bySide.all || null;
      delete c.bySide.all;
      return c;
    }
  };
})(window);
