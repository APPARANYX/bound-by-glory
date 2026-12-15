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
   counts, and how many searches found no candidate at all, by the filter that removed the most slots.
   Gate co-occurrence (tally.cooc): every geometric choice gate each candidate fails (forward-guard,
   leader-anchor-limit, target-too-close, behind-order-line), and how the later gates went for those that pass them.
   Each failed search with candidates is classed:
     blocked-late   some candidate passed the geometric gates, then failed standing LOS, muzzle line or path
     unlock-single  none passed; relaxing one gate alone would let some candidate through it (unlockBy counts each)
     unlock-pair    only a pair would (unlockPair)
     locked         three or more gates hold every candidate
   blockedLateBy counts the blocked-late searches by their commonest later failure.
   underFireSearches / underFireClass: the searches by a man under fire but not pinned (#879 U, ?coverUnderFire). 
   orderLineReach: for searches no candidate passed the geometric gates, the distance behind him of the nearest slot
   held only by the order line, binned with inclusive upper edges as the tolerance test is (#879 W1, ?coverOrderLine:
   its tolerance reaches the bins up to it; 'over-10m' is what 10 m does not reach). 
   nearestAny / nearestSheltering: for searches with no candidate, the distance to the nearest slot at all and to the
   nearest that faces the threat with shelter in between, whatever range, claims or quality (#879 census: is cover
   too far apart, or the search too small?). 
   blindType / blindHeight / blindBy: candidates refused on standing LOS, by cover type, height band and what blinds
   him (own-cover, other-cover, ground). blockedLateCorner: for
   blocked-late searches, whether a corner of a blind candidate's face would serve (inside: just inside the end, past:
   just past it; sheltered and with a standing line). selectedType / selectedHeight: what the selected slots were
   (#879 item 3a).
   #879 3f, hedge firing gaps: gapCandidates counts the hedge long-face candidates refused on standing LOS by their own
   hedge; gapAngle bins the angle between the slot's facing and the threat; gapSees counts, per gap width (0.8, 1.2,
   2.0 m) and slot position ('behind': the slot where it is; 'in-gap': standing in the gap on the hedge's
   centreline), those a gap centred on the slot would let see the threat; blockedLateGap counts the blocked-late
   searches with such a candidate ('searches') and, per variant, those any candidate would rescue.
   #879 unlock-single dig: unlockSingleBest, per gate, the unlock-single searches whose nearest one-gate candidate that
   gate held: its cover type, how many were hedge firing-gap slots, how far it failed the gate (0-1, 1-3, 3-6, 6-10,
   10 m+; n/a for the forward guard) and how far it lay from him. */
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
      noObstacleNear: 0,
      searchClass: {},
      unlockBy: {},
      unlockPair: {},
      blockedLateBy: {},
      late: {},
      underFireSearches: 0,
      underFireClass: {},
      orderLineReach: {},
      nearestAny: {},
      nearestSheltering: {},
      blindType: {},
      blindHeight: {},
      blindBy: {},
      blockedLateCorner: { inside: 0, past: 0, either: 0, neither: 0 },
      gapCandidates: 0,
      gapAngle: {},
      gapSees: {},
      blockedLateGap: { searches: 0 },
      unlockSingleBest: {},
      selectedType: {},
      selectedHeight: {}
    });
  }
  function distBin(m) {
    return m == null
      ? 'none'
      : m < 26
        ? '<26m'
        : m < 35
          ? '26-35m'
          : m < 50
            ? '35-50m'
            : m < 75
              ? '50-75m'
              : m < 100
                ? '75-100m'
                : '100m+';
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
      /* #879 census: how far the nearest slot is, and the nearest that would shelter him from this threat. */
      var nr = tally && tally.nearest;
      if (nr) {
        bump(r.nearestAny, distBin(nr.anyM));
        bump(r.nearestSheltering, distBin(nr.shelteringM));
      }
    }
    var cc = tally && tally.cooc,
      out = (tally && tally.outcome) || code,
      cls = classOf(r, cc, out);
    if (cls) bump(r.searchClass, cls);
    /* #879 item 3a: blind candidates by type and height, the corner reach of blocked-late searches, selected kinds. */
    if (cc) {
      Object.keys(cc.blindType || {}).forEach(function (k) {
        bump(r.blindType, k, cc.blindType[k]);
      });
      Object.keys(cc.blindHeight || {}).forEach(function (k) {
        bump(r.blindHeight, k, cc.blindHeight[k]);
      });
      Object.keys(cc.blindBy || {}).forEach(function (k) {
        bump(r.blindBy, k, cc.blindBy[k]);
      });
      if (cls === 'blocked-late') {
        var bc = r.blockedLateCorner;
        if (cc.cornerInside) bc.inside++;
        if (cc.cornerPast) bc.past++;
        if (cc.cornerInside || cc.cornerPast) bc.either++;
        else bc.neither++;
      }
      /* #879 3f: hedge candidates blinded by their own hedge, and whether a gap of each width and slot position would
         let him see; per blocked-late search with such a candidate, whether any would. */
      r.gapCandidates += cc.gapCandidates || 0;
      Object.keys(cc.gapAngle || {}).forEach(function (k) {
        bump(r.gapAngle, k, cc.gapAngle[k]);
      });
      Object.keys(cc.gapSees || {}).forEach(function (k) {
        bump(r.gapSees, k, cc.gapSees[k]);
      });
      if (cls === 'blocked-late' && cc.gapCandidates) {
        r.blockedLateGap.searches++;
        Object.keys(cc.gapRescue || {}).forEach(function (k) {
          bump(r.blockedLateGap, k);
        });
      }
    }
    if (tally && tally.selectedKind && cls === 'selected') {
      bump(r.selectedType, tally.selectedKind.type);
      bump(r.selectedHeight, tally.selectedKind.height);
    }
    /* #879 W1: for a search no candidate passed the geometric gates, how far behind him the nearest slot held only by
       the order line lies; a tolerance of N m reaches the searches in the bins up to N. */
    var mb = cc && !cc.geometricPass ? cc.orderLineOnlyMinBehind : null;
    if (mb != null)
      bump(
        r.orderLineReach,
        mb <= 1
          ? '0-1m'
          : mb <= 2
            ? '1-2m'
            : mb <= 3
              ? '2-3m'
              : mb <= 5
                ? '3-5m'
                : mb <= 10
                  ? '5-10m'
                  : 'over-10m'
      );
    /* #879 U: the men taking fire without being pinned, whom ?coverUnderFire searches like suppressed men. */
    if (tally && tally.underFire) {
      r.underFireSearches++;
      if (cls) bump(r.underFireClass, cls);
    }
  }
  function marginBin(m) {
    return m == null
      ? 'n/a'
      : m <= 1
        ? '0-1m'
        : m <= 3
          ? '1-3m'
          : m <= 6
            ? '3-6m'
            : m <= 10
              ? '6-10m'
              : '10m+';
  }
  function classOf(r, cc, out) {
    if (!cc) return null;
    Object.keys(cc.late).forEach(function (k) {
      bump(r.late, k, cc.late[k]);
    });
    if (out === 'selected' || out === 'incumbent-preferred') return 'selected';
    if (!cc.candidates) return 'no-candidate';
    if (cc.geometricPass) {
      var lateWorst = null;
      Object.keys(cc.late).forEach(function (k) {
        if (k !== 'qualified' && (!lateWorst || cc.late[k] > cc.late[lateWorst])) lateWorst = k;
      });
      bump(r.blockedLateBy, lateWorst || (cc.late.qualified ? 'qualified-not-taken' : 'unknown'));
      return 'blocked-late';
    }
    var singles = Object.keys(cc.single),
      pairs = Object.keys(cc.pair);
    if (singles.length) {
      singles.forEach(function (k) {
        bump(r.unlockBy, k);
      });
      /* #879 unlock-single dig: the nearest candidate one gate alone held, per gate. */
      var b1 = cc.singleBest;
      if (b1) {
        var g = (r.unlockSingleBest[b1.gate] = r.unlockSingleBest[b1.gate] || {
          searches: 0,
          byType: {},
          gapSlots: 0,
          margin: {},
          distance: {}
        });
        g.searches++;
        bump(g.byType, b1.type);
        if (b1.gap) g.gapSlots++;
        bump(g.margin, marginBin(b1.margin));
        bump(
          g.distance,
          b1.distance < 5 ? '<5m' : b1.distance < 15 ? '5-15m' : b1.distance < 26 ? '15-26m' : '26-50m'
        );
      }
      return 'unlock-single';
    }
    if (pairs.length) {
      pairs.forEach(function (k) {
        bump(r.unlockPair, k);
      });
      return 'unlock-pair';
    }
    return 'locked';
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
