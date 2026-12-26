#!/usr/bin/env node
/* Generals census guards, one set per principle of The Art of War as Ivan framed it (#905 8053585893), measured on headless
 * battles and judged arm against baseline. Observer only (principles-census-check.cjs proves a battle with the observers equals
 * one without). Builds on momentum-census.js (windows, long stalls, responses) and adds what each principle needs.
 *
 *   P1 know enemy and yourself   report age of every squad the general holds; decisions made on stale reports; the force tactics
 *                                reads nothing but beliefs and its own unit list (a static ratchet on its source)
 *   P2 avoid strength            a main-effort commit against the objective with at least twice the enemy men (truth) of a
 *                                comparable alternative
 *   P3 concentration             one main effort; the squads on the biggest axis; piecemeal squads fed into a bad axis; reinforce
 *                                per allocation decision (Sol's R/A); reliefs sent into a stalled or culminated axis (needs relief events)
 *   P4 speed and timing          time from a long stall's start to the general marking it culminated; reserve releases by
 *                                reason (legal: exploit, plug); reversals without a trace; ledger breaks inside the dwell
 *   P5 preserve the army         Sol's E, D, L; men lost per capture; distress episodes (pinned, overrun, surrounded), what the general
 *                                does, and what happens to the squad in the next 90 s (Opus's census, reproduced independently)
 *   P6 terrain                   sheltered share of men in contact; whether the plan scorer has a cover term
 *   P7 morale and stress         squads at stress 0.8 or more: does the general act, and does a decision cite stress
 *   P8 logistics and respawn     reinforcement arrivals, their time to a first assault order and to contact, the pool left
 *   P9 deception, P10 strongpoints   no slice yet: PENDING, with what will be measured
 *
 * A rule is PASS, FAIL or PENDING. PENDING is a missing denominator, a missing trace or a slice not in the arm: never a pass.
 * Thresholds are in principles-gate.json (PROVISIONAL until Sol's architecture plan fixes them). Hard rules fail the run. */
'use strict';
var fs = require('fs');
var path = require('path');
var M = require('./momentum-census.js');

var SAMPLE = M.SAMPLE;
var dist = (ax, az, bx, bz) => Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz));

/* ---------- the observer ---------- */

/* What the generals' tactics may read of the runtime: beliefs (reports, objective beliefs, orders, plans, ledgers, flags) and
   his own unit list. A new read of anything else is a read of the truth. */
var ALLOWED_RT = {
  t: 1,
  ext: 1,
  trace: 1,
  reports: 1,
  orders: 1,
  objectives: 1,
  objBelief: 1,
  plans: 1,
  ledgers: 1,
  flags: 1,
  children: 1,
  doctrine: 1, // the force's standing doctrine: configuration, not what he has seen
  n: 1 // how many units there are
};
var ALLOWED_F = { x: 1, z: 1, safeX: 1, safeZ: 1 }; // his own squads' places (a fallback when no sitrep) and his HQ
var ALLOWED_I = { alive: 1, kind: 1, parent: 1, role: 1, side: 1 }; // his own list of units

/* The source of the force tactics of a checkout, scanned for what it reads of the runtime. */
function staticScan(root, source) {
  var text =
    source != null
      ? source
      : fs.readFileSync(path.join(root, 'braid', 'tactics', 'force', 'tactics.js'), 'utf8');
  var code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''); // no comments
  var bad = [],
    reads = {};
  var note = (key, ok) => {
    reads[key] = (reads[key] || 0) + 1;
    if (!ok && bad.indexOf(key) < 0) bad.push(key);
  };
  // 'var f = rt.f' and 'I = rt.i': the aliases are scanned as rt.f and rt.i themselves.
  var alias = {},
    am,
    are = /\b(\w+)\s*=\s*rt\.(f|i)\s*[,;]/g;
  while ((am = are.exec(code))) alias[am[1]] = am[2];
  var re = /\brt\.(f|i)\.(\w+)|\brt\.(f|i)\b(?!\.)|\brt\.(\w+)/g,
    m;
  while ((m = re.exec(code))) {
    if (m[1]) note('rt.' + m[1] + '.' + m[2], (m[1] === 'f' ? ALLOWED_F : ALLOWED_I)[m[2]]);
    else if (m[3]) {
      if (
        !new RegExp('=\\s*rt\\.' + m[3] + '\\s*[,;]').test(
          code.slice(Math.max(0, m.index - 40), m.index + m[0].length + 2)
        )
      )
        note('rt.' + m[3] + ' (passed on)', false);
    } else note('rt.' + m[4], ALLOWED_RT[m[4]]);
  }
  Object.keys(alias).forEach(function (name) {
    var fre = new RegExp('\\b' + name + '\\.(\\w+)', 'g'),
      fm;
    while ((fm = fre.exec(code)))
      note('rt.' + alias[name] + '.' + fm[1], (alias[name] === 'f' ? ALLOWED_F : ALLOWED_I)[fm[1]]);
  });
  // The only thing it may load is the core of the tactics: no path to the world or the terrain.
  var rq = /\brequire\(\s*['"]([^'"]+)['"]/g,
    rm;
  while ((rm = rq.exec(code)))
    if (rm[1] !== '../core/tactics.js' && bad.indexOf('require ' + rm[1]) < 0) bad.push('require ' + rm[1]);
  // Direct force-to-soldier writes (Sol row 13): an assignment into the runtime's soldier arrays (rt.f / rt.i, or an alias of them)
  var writes = [],
    wre = new RegExp(
      '\\b(?:rt\\.(?:f|i)' +
        Object.keys(alias)
          .map(a => '|' + a)
          .join('') +
        ')\\.\\w+\\s*\\[[^\\]]*\\]\\s*(?:=(?!=)|\\+=|-=|\\*=|\\/=|\\+\\+|--)',
      'g'
    ),
    wm;
  while ((wm = wre.exec(code))) writes.push(wm[0].replace(/\s+/g, ' ').slice(0, 60));
  // Anything of the battle itself: bodies, the terrain, the world's own state.
  ['bodies', 'terrain', 'battle', 'World', 'b.bodies'].forEach(function (w) {
    if (new RegExp('(?<!rt\\.)\\b' + w.replace('.', '\\.') + '\\b').test(code) && bad.indexOf(w) < 0)
      bad.push(w);
  });
  return { reads: reads, violations: bad, writes: writes };
}

/* Soldier actions that are an attack: a man closing on the enemy (not covering, holding, falling back, treating or dragging). */
var isAttacking = act => act === 'advance' || act === 'bound' || act === 'clear';

/* The observers handed to M.record: they only read. */
function observer(root) {
  var events = [];
  return {
    root: root,
    prepare: function (b, trace) {
      var rt = b.rt;
      trace.events = events;
      // The squads' own observe traces (the bounds of a pull-back, G2b): kept apart from the force's, which the other measures read.
      trace.squadEvents = [];
      trace.termKeys = [];
      var orig = rt.trace;
      rt.trace = function (i, action) {
        var r = orig.apply(this, arguments);
        if (rt.i.kind[i] === 1 && action === 'observe')
          trace.squadEvents.push({
            t: +rt.t.toFixed(1),
            side: rt.i.side[i],
            sq: rt.ext[i],
            why: String(arguments[2] || '')
          });
        if (rt.i.kind[i] === 2 && action !== 'idle') {
          var reps = rt.reports[i] || {},
            ages = {},
            srcAges = {};
          for (var k in reps)
            if (reps[k]) {
              ages[k] = +(rt.t - reps[k].t).toFixed(1);
              // The age the general's own freshness rules use runs from the report's source time (G0), not its delivery.
              if (reps[k].src != null) srcAges[k] = +(rt.t - reps[k].src).toFixed(1);
            }
          events.push({
            t: +rt.t.toFixed(1),
            side: rt.i.side[i],
            action: action,
            why: arguments[2] || null,
            ages: ages,
            srcAges: srcAges
          });
        }
        return r;
      };
    },
    sample: function (b, smp) {
      var rt = b.rt,
        f = [];
      for (var i = 0; i < rt.n; i++) {
        if (rt.i.kind[i] !== 2) continue;
        var reps = rt.reports[i] || {},
          out = {},
          act = {};
        for (var k in reps) {
          var r = reps[k];
          if (!r) continue;
          out[k] = [
            +(rt.t - r.t).toFixed(1),
            +(r.strength || 0).toFixed(2),
            +(r.stress || 0).toFixed(2),
            +r.x.toFixed(1),
            +r.z.toFixed(1),
            r.contact
              ? [+r.contact.x.toFixed(1), +r.contact.z.toFixed(1), +(r.contact.conf || 0).toFixed(2)]
              : null,
            r.objective || null,
            r.culminated ? [r.culminated.obj, +r.culminated.t.toFixed(1)] : null,
            r.status || null,
            r.src != null ? +r.src.toFixed(1) : null
          ];
        }
        for (var j = 0; j < rt.n; j++)
          if (rt.i.kind[j] === 1 && rt.i.side[j] === rt.i.side[i]) act[rt.ext[j]] = rt.actionName[j];
        var br = b.tactics.brief ? b.tactics.brief(rt, i) : null;
        if (br && br.considered)
          br.considered.forEach(function (o) {
            (o.terms || []).forEach(function (t) {
              Object.keys(t).forEach(function (key) {
                if (b.__terms == null) b.__terms = {};
                b.__terms[key] = 1;
              });
            });
          });
        f.push({
          side: rt.i.side[i],
          reps: out,
          act: act,
          safe: [rt.f.safeX[i], rt.f.safeZ[i]],
          axes: br && br.axes ? JSON.parse(JSON.stringify(br.axes)) : null,
          // consolidating (G1): the axis the main effort holds ground on instead of attacking, or null
          consol: br && br.consolidate ? br.consolidate : null,
          reserveOut: br ? br.reserveOut : null,
          reserveWhy: br && br.reserveWhy ? br.reserveWhy.why : null
        });
      }
      // What each squad's men are doing (soldier actions, cover, rounds left), for the defensive-posture guard.
      var posture = {},
        teams = {};
      b.order.forEach(function (id) {
        var m = b.bodies[id];
        if (!m.alive || m.downed) return;
        var q = posture[m.squad] || (posture[m.squad] = [0, 0, 0, 0]); // men up, attacking, sheltered, ammo
        var act = rt.actionName[m.idx],
          cs = rt.coverState && rt.coverState[m.idx];
        q[0]++;
        if (isAttacking(act)) q[1]++;
        var shelt = !!(cs && cs.sheltered && rt.t - cs.t < 2);
        if (shelt) q[2]++;
        q[3] += m.ammo || 0;
        // each team of the squad: men up, men moving, men stopped and sheltered (the squad's own words for a covered bound)
        var tm = rt.i.team ? rt.i.team[m.idx] : 0;
        var tq =
          teams[m.squad] ||
          (teams[m.squad] = [
            [0, 0, 0],
            [0, 0, 0]
          ]);
        if (tm === 0 || tm === 1) {
          tq[tm][0]++;
          if (rt.i.move && rt.i.move[m.idx]) tq[tm][1]++;
          else if (shelt) tq[tm][2]++;
        }
      });
      var truth = {};
      b.objectives.forEach(function (o) {
        var n = [0, 0];
        b.order.forEach(function (id) {
          var m = b.bodies[id];
          if (m.alive && !m.downed && dist(m.x, m.z, o.x, o.z) <= o.r + 40) n[m.side]++;
        });
        truth[o.id] = n;
      });
      smp.px = { f: f, truth: truth, posture: posture, teams: teams };
    },
    finish: function (b, trace) {
      trace.termKeys = Object.keys(b.__terms || {});
      var s = b.summary(),
        m = b.metrics();
      trace.rates = m.rates;
      trace.reinforce = s.reinforce
        ? { log: s.reinforce.log.filter(e => e.squad), pool: s.reinforce.pool }
        : null;
    }
  };
}

function record(opts, seconds, root) {
  return M.record(opts, seconds, null, observer(root));
}

/* ---------- reading a trace ---------- */

var ordersAt = (smp, side) => {
  var out = {};
  (smp.gens || []).forEach(function (g) {
    if (g && g.side === side)
      g.orders.forEach(function (o) {
        out[o[0]] = { role: o[1], obj: o[2], posture: o[3] };
      });
  });
  return out;
};
var fAt = (smp, side) => ((smp.px && smp.px.f) || []).filter(x => x.side === side)[0] || null;
var objOf = (trace, id) => trace.objectives.filter(o => o.id === id)[0];
function sampleIndex(trace, t, strict) {
  var k = -1;
  for (
    var i = 0;
    i < trace.samples.length && (strict ? trace.samples[i].t < t - 1e-6 : trace.samples[i].t <= t + 1e-6);
    i++
  )
    k = i;
  return k;
}
/* The objectives a side's general believes he holds. `brief.held` is recorded by the census from the
   general's objective beliefs, not the world's owners. Older traces have only the true owners, so keep
   their reading as a fallback; a trace that carries an explicit `held` list is judged on that list. */
function believedHeld(smp, side) {
  var g = (smp.gens || []).filter(x => x && x.side === side)[0];
  if (g && Array.isArray(g.held)) return g.held;
  var mine = side === 0 ? 'us' : 'ge';
  return Object.keys(smp.owners || {}).filter(o => smp.owners[o] === mine);
}
var squadMenUp = (smp, trace, sq) =>
  Object.keys(smp.men).filter(id => trace.roster[id] && trace.roster[id][0] === sq && smp.men[id][2] === 2)
    .length;
var squadContact = (smp, trace, sq) =>
  Object.keys(smp.men).some(
    id => trace.roster[id] && trace.roster[id][0] === sq && smp.men[id][2] === 2 && smp.men[id][3]
  );

/* ---------- P1: know ---------- */

var AGE_EDGES = [5, 10, 15, 30]; // buckets: <=5, <=10, <=15, <=30, over 30
function know(trace) {
  var h = [0, 0, 0, 0, 0],
    none = 0;
  trace.samples.forEach(function (smp) {
    [0, 1].forEach(function (side) {
      var f = fAt(smp, side);
      if (!f) return;
      var ord = ordersAt(smp, side);
      Object.keys(ord).forEach(function (sq) {
        var r = f.reps[sq];
        if (!r) {
          none++;
          return;
        }
        var b = AGE_EDGES.findIndex(e => r[0] <= e);
        h[b < 0 ? 4 : b]++;
      });
    });
  });
  // Decisions: an event that names an axis (or the whole force) and the report ages of the squads it rests on.
  var decisions = 0,
    blind = 0;
  (trace.events || []).forEach(function (ev) {
    var named = decisionAxis(ev);
    if (named === false) return;
    decisions++;
    var k = sampleIndex(trace, ev.t),
      ord = k >= 0 ? ordersAt(trace.samples[k], ev.side) : {};
    var on = /^squad:/.test(named || '')
      ? [named.slice(6)].filter(sq => ev.ages[sq] != null)
      : Object.keys(ev.ages).filter(sq => !named || (ord[sq] && ord[sq].obj === named));
    var pool = on.length ? on : /^squad:/.test(named || '') ? [] : Object.keys(ev.ages);
    var freshest = pool.length
      ? Math.min.apply(
          null,
          pool.map(sq => ev.ages[sq])
        )
      : Infinity;
    if (freshest > 30) blind++;
  });
  // Assignment epochs: an axis the ledger says it judged squads on (its 'squads') cannot have more squads judged than have been
  // ordered there for most of its 50 s window (a squad sent there a moment ago was judged on reports of its last mission).
  var epochChecks = 0,
    earlyJudged = 0;
  trace.samples.forEach(function (smp, k) {
    [0, 1].forEach(function (side) {
      var f = fAt(smp, side);
      if (!f || !f.axes) return;
      var ord = ordersAt(smp, side);
      Object.keys(f.axes).forEach(function (obj) {
        var a = f.axes[obj];
        if (!a || !a.squads) return;
        // judged squads: each was ordered to this axis, without a break, from 45 s to 15 s before now (the ledger counts a squad
        // until 15 s after its last report, so one that left or died a moment ago is still judged; one sent 20 s ago is not
        // yet a squad of this axis). The orders are those of every sample in that span, the squad's own (living or not).
        var seen = {};
        for (var q = k; q >= 0 && smp.t - trace.samples[q].t <= 45 + 1e-6; q--) {
          var back = smp.t - trace.samples[q].t,
            oq = ordersAt(trace.samples[q], side);
          if (back < 15 - 1e-6) continue;
          Object.keys(oq).forEach(sq => {
            if (oq[sq].obj === obj) seen[sq] = (seen[sq] || 0) + 1;
          });
          if (back > 15 - 1e-6) seen.__n = (seen.__n || 0) + 1;
        }
        var spans = seen.__n || 0;
        var steady =
          smp.t < 45 ? 0 : Object.keys(seen).filter(sq => sq !== '__n' && seen[sq] === spans).length;
        epochChecks++;
        if (a.squads > steady) earlyJudged++;
      });
    });
  });
  return {
    ageHist: h,
    ageNone: none,
    decisions: decisions,
    blindDecisions: blind,
    epochChecks: epochChecks,
    earlyJudged: earlyJudged
  };
}
/* The axis a decision event cites ('' for a whole-force decision), or false when the event is no decision of the ledger's kind. */
function decisionAxis(ev) {
  var m;
  if (ev.action === 'axis' && (m = /^culminated at (\w+)/.exec(ev.why || ''))) return m[1];
  if (ev.action === 'axis' && (m = /^weight from \w+ to (\w+)/.exec(ev.why || ''))) return m[1];
  if (ev.action === 'distress' && (m = /^(?:pull back|relief of|hold) ([\w-]+)/.exec(ev.why || '')))
    return 'squad:' + m[1];
  if (ev.action === 'reserve' && (m = /^plug: relief of ([\w-]+)/.exec(ev.why || ''))) return 'squad:' + m[1];
  if (
    ev.action === 'reserve' &&
    (m = /(?:exploit: main effort gaining at|plug: enemy at|enemy at) (\w+)/.exec(ev.why || ''))
  )
    return m[1];
  return false;
}

/* ---------- P2: avoid strength ---------- */

function strength(trace) {
  var commits = 0,
    attacksStrength = 0;
  [0, 1].forEach(function (side) {
    var prev = null;
    trace.samples.forEach(function (smp, k) {
      var g = (smp.gens || []).filter(x => x && x.side === side)[0];
      if (!g || !g.focus) return;
      var changed = prev !== g.focus;
      prev = g.focus;
      if (!changed || !smp.px) return;
      var mine = side === 0 ? 'us' : 'ge';
      var ord = ordersAt(smp, side);
      var main = Object.keys(ord).filter(sq => ord[sq].role === 'main effort');
      var ms = main
        .map(sq =>
          Object.keys(smp.men)
            .filter(id => trace.roster[id][0] === sq && smp.men[id][2] === 2)
            .map(id => smp.men[id])
        )
        .reduce((a, b) => a.concat(b), []);
      if (!ms.length) return;
      var cx = ms.reduce((a, m) => a + m[0], 0) / ms.length,
        cz = ms.reduce((a, m) => a + m[1], 0) / ms.length;
      var chosen = objOf(trace, g.focus);
      if (!chosen || smp.owners[g.focus] === mine) return;
      var enemy = id => smp.px.truth[id][side === 0 ? 1 : 0];
      var dChosen = dist(cx, cz, chosen.x, chosen.z);
      var alts = trace.objectives.filter(
        o => o.id !== g.focus && smp.owners[o.id] !== mine && dist(cx, cz, o.x, o.z) <= 1.5 * dChosen
      );
      if (!alts.length) return;
      commits++;
      var weakest = Math.min.apply(
        null,
        alts.map(o => enemy(o.id))
      );
      if (enemy(g.focus) >= 2 * weakest && enemy(g.focus) - weakest >= 4) attacksStrength++;
    });
  });
  return { commits: commits, attacksStrength: attacksStrength };
}

/* G1: the squads' sizes, the main effort's objective, and the reported combat power of the movable squads (not the reserve, not a
   garrison; a report at most 30 s old; power = strength x men). */
function squadSizes(trace) {
  var size = {};
  Object.keys(trace.roster).forEach(id => (size[trace.roster[id][0]] = (size[trace.roster[id][0]] || 0) + 1));
  return size;
}
function mainObjective(ord) {
  var obj = null;
  Object.keys(ord).forEach(function (sq) {
    var o = ord[sq];
    if (o.role === 'main effort' && o.posture === 'assault' && o.obj) obj = obj || o.obj;
  });
  return obj;
}
function movablePower(ord, f, size) {
  var main = 0,
    movable = 0;
  Object.keys(ord).forEach(function (sq) {
    var o = ord[sq],
      r = f && f.reps[sq];
    if (o.role === 'reserve' || o.role === 'garrison' || !r || r[0] > 30) return;
    var power = r[1] * (size[sq] || 0);
    movable += power;
    if (o.role === 'main effort') main += power;
  });
  return { main: main, movable: movable };
}

/* G1 named support missions (Kit 8063139231, option 2). A mission is traced by name, 'support: <squad> to seize <A> beside the main
   effort at <B> (main effort <N>% of the reported power)', and is legal only if the census, which measures all of it itself, finds:
   the trace complete and B the main effort's objective; the main effort attacking, not stalled or bleeding in the last window and
   holding at least 60% of the movable reported power at the start, or the force holding an objective it took; never while the
   general consolidates and never into an axis the ledger marked culminated (150 s), at the start or any sample after. A mission
   that fails any is counted as unnamed. Returns the legal squad-samples and the counts. */
var SUPPORT =
  /^support: ([\w-]+) to seize (\w+) beside the main effort at (\w+) \(main effort (\d+)% of the reported power\)$/;
var SUPPORT_REASONS = [
  'incomplete',
  'focus',
  'notAttacking',
  'stuck',
  'share',
  'consolidating',
  'culminated'
];
function supportMissions(trace, wins, size) {
  var out = {
    legal: {},
    missions: 0,
    legalMissions: 0,
    unseen: 0,
    illegal: {},
    samples: 0,
    captures: 0,
    carried: 0
  };
  SUPPORT_REASONS.forEach(r => (out.illegal[r] = 0));
  var culm = {};
  (trace.events || []).forEach(function (ev) {
    var m = ev.action === 'axis' && /^culminated at (\w+)/.exec(ev.why || '');
    if (m) (culm[ev.side + ':' + m[1]] = culm[ev.side + ':' + m[1]] || []).push(ev.t);
  });
  var culminated = (side, obj, t) =>
    (culm[side + ':' + obj] || []).some(te => te <= t - SAMPLE + 1e-6 && t - SAMPLE - te < 150);
  var active = {}; // side|obj -> sample times a legal mission was on it
  (trace.events || []).forEach(function (ev) {
    if (!/^support:/.test(ev.why || '')) return;
    var m = SUPPORT.exec(ev.why),
      head = /^support: ([\w-]+)/.exec(ev.why),
      squad = m ? m[1] : head ? head[1] : null,
      A = m ? m[2] : (/ seize (\w+)/.exec(ev.why) || [])[1];
    var k0 = sampleIndex(trace, ev.t);
    if (k0 < 0) k0 = 0;
    else if (Math.abs(trace.samples[k0].t - ev.t) > 1e-6) k0++;
    // The order is in that sample, or one late (an event can share a sample's timestamp).
    var k = -1;
    for (var q = k0; q <= k0 + 1 && k < 0 && q < trace.samples.length; q++) {
      var o0 = squad && ordersAt(trace.samples[q], ev.side)[squad];
      if (o0 && o0.posture === 'assault' && o0.obj === A) k = q;
    }
    if (k < 0) return void out.unseen++;
    out.missions++;
    var s0 = trace.samples[k],
      ord = ordersAt(s0, ev.side),
      g = (s0.gens || []).filter(x => x && x.side === ev.side)[0],
      mine = ev.side === 0 ? 'us' : 'ge';
    var reasons = [];
    if (!m) reasons.push('incomplete');
    // The runtime opens this mission on what the HQ believes it holds (its objective reports), not on the
    // world's true owners. Compare that belief with what it held at the start: a loss the HQ has not heard
    // about must not turn a legal "holding what we took" mission into notAttacking.
    var heldNow = believedHeld(s0, ev.side),
      initialHeld = believedHeld(trace.samples[0], ev.side),
      holds = heldNow.some(o => initialHeld.indexOf(o) < 0);
    if (!holds) {
      var mainObj = mainObjective(ord);
      if (!mainObj) reasons.push('notAttacking');
      else {
        if (m && m[3] !== mainObj) reasons.push('focus');
        var w = wins.filter(x => x.side === ev.side && x.obj === mainObj && x.t0 + 30 <= s0.t + 1e-6).pop();
        if (w && (w.status === 'stalled' || w.status === 'bleeding')) reasons.push('stuck');
        var pw = movablePower(ord, fAt(s0, ev.side), size);
        if (!(pw.movable > 0 && pw.main >= MAIN_SHARE * pw.movable - 1e-9)) reasons.push('share');
      }
    }
    if (reasons.length) {
      reasons.forEach(r => out.illegal[r]++);
      return; // every sample of an illegal mission counts as unnamed
    }
    out.legalMissions++;
    // the mission runs while the squad stays on the objective; a consolidation or a culminated axis, at its start or later, ends its
    // legality (so such a mission has no legal sample and is counted illegal at once)
    for (var j = k; j < trace.samples.length; j++) {
      var sj = trace.samples[j],
        oj = ordersAt(sj, ev.side)[squad],
        gj = (sj.gens || []).filter(x => x && x.side === ev.side)[0];
      if (!oj || oj.posture !== 'assault' || oj.obj !== A) break;
      if (!gj || gj.consolidate || !gj.focus) {
        out.illegal.consolidating++;
        out.legalMissions--;
        break;
      }
      // A changed main-effort focus is a new mission (the runtime traces it); this one stops here.
      if (m && gj.focus !== m[3]) break;
      if (culminated(ev.side, A, sj.t)) {
        out.illegal.culminated++;
        out.legalMissions--;
        break;
      }
      out.legal[ev.side + '|' + squad + '|' + sj.t] = 1;
      out.samples++;
      (active[ev.side + '|' + A] = active[ev.side + '|' + A] || {})[sj.t] = 1;
    }
  });
  // captures: an objective that changes hands to a side between two samples; carried if a legal mission was on it just before
  for (var i = 1; i < trace.samples.length; i++)
    Object.keys(trace.samples[i].owners).forEach(function (o) {
      var before = trace.samples[i - 1].owners[o],
        after = trace.samples[i].owners[o];
      if (after === before || (after !== 'us' && after !== 'ge')) return;
      out.captures++;
      var side = after === 'us' ? 0 : 1,
        a = active[side + '|' + o] || {};
      if (a[trace.samples[i - 1].t] || (i > 1 && a[trace.samples[i - 2].t])) out.carried++;
    });
  return out;
}

/* G1: the share of the movable reported combat power the main effort must hold (g1-gate.json mainShare must say the same). */
var MAIN_SHARE = 0.6;

/* ---------- P3: concentration ---------- */

var squadMen = (smp, trace, sq) =>
  Object.keys(smp.men)
    .filter(id => trace.roster[id] && trace.roster[id][0] === sq && smp.men[id][2] === 2)
    .map(id => smp.men[id]);
var cent = ms => [ms.reduce((a, m) => a + m[0], 0) / ms.length, ms.reduce((a, m) => a + m[1], 0) / ms.length];

function newOrders(trace, side) {
  // [t, squad, obj, role, posture, wasOrderedBefore] for each squad whose order changed from one sample to the next.
  var out = [];
  for (var k = 1; k < trace.samples.length; k++) {
    var a = ordersAt(trace.samples[k - 1], side),
      b = ordersAt(trace.samples[k], side);
    Object.keys(b).forEach(function (sq) {
      var x = a[sq],
        y = b[sq];
      if (!x || x.obj !== y.obj || x.posture !== y.posture || x.role !== y.role)
        out.push({
          t: trace.samples[k].t,
          sq: sq,
          obj: y.obj,
          role: y.role,
          posture: y.posture,
          before: x || null
        });
    });
  }
  return out;
}

function concentration(trace, wins) {
  var mainSplit = 0,
    mainSamples = 0,
    concN = 0,
    concSum = 0;
  // G1 (Sol 8056982906 section 2): when a side attacks, its one main effort holds at least 60% of the reported combat power of
  // its movable squads, and every other assault is a named role or a legal named support mission (Kit 8063139231). An assault
  // past the main effort that is neither is unnamed.
  var size = squadSizes(trace);
  var sup = supportMissions(trace, wins, size);
  var attackSamples = 0,
    shareOk = 0,
    unnamedSecondary = 0,
    supportSamples = 0;
  var NAMED = { 'main effort': 1, garrison: 1, reserve: 1, relief: 1, contain: 1, fix: 1, 'pull back': 1 };
  trace.samples.forEach(function (smp) {
    [0, 1].forEach(function (side) {
      var ord = ordersAt(smp, side),
        f = fAt(smp, side);
      var mainObj = mainObjective(ord);
      if (mainObj) {
        attackSamples++;
        var pw = movablePower(ord, f, size);
        Object.keys(ord).forEach(function (sq) {
          var o = ord[sq];
          if (o.role === 'main effort' || o.role === 'reserve' || o.role === 'garrison') return;
          if (o.posture === 'assault' && o.obj && o.obj !== mainObj && !NAMED[o.role]) {
            if (sup.legal[side + '|' + sq + '|' + smp.t]) supportSamples++;
            else unnamedSecondary++;
          }
        });
        if (pw.movable > 0 && pw.main >= MAIN_SHARE * pw.movable - 1e-9) shareOk++;
      }
    });
  });
  trace.samples.forEach(function (smp) {
    [0, 1].forEach(function (side) {
      var ord = ordersAt(smp, side);
      var main = {},
        axis = {},
        assaulting = 0;
      Object.keys(ord).forEach(function (sq) {
        var o = ord[sq];
        if (o.posture !== 'assault' || !o.obj) return;
        assaulting++;
        axis[o.obj] = (axis[o.obj] || 0) + 1;
        if (o.role === 'main effort') main[o.obj] = 1;
      });
      if (Object.keys(main).length) {
        mainSamples++;
        if (Object.keys(main).length > 1) mainSplit++;
      }
      if (assaulting) {
        concN++;
        concSum += Math.max.apply(null, Object.values(axis)) / assaulting;
      }
    });
  });
  // The state of an axis at a time: the last window that ended by then.
  var badAt = (side, obj, t) => {
    var w = wins.filter(x => x.side === side && x.obj === obj && x.t0 + 30 <= t + 1e-6);
    w = w[w.length - 1];
    return !!w && (w.status === 'stalled' || w.status === 'bleeding') && t - (w.t0 + 30) < 30 + 1e-6;
  };
  var culmEvents = {};
  (trace.events || []).forEach(function (ev) {
    var m = ev.action === 'axis' && /^culminated at (\w+)/.exec(ev.why || '');
    if (m) (culmEvents[ev.side + ':' + m[1]] = culmEvents[ev.side + ':' + m[1]] || []).push(ev.t);
  });
  var badAdds = 0,
    culmAdds = 0,
    trickle = 0,
    alloc = 0,
    reinforce = 0;
  [0, 1].forEach(function (side) {
    var lastAdd = {};
    var smp0 = trace.samples[0];
    newOrders(trace, side).forEach(function (n) {
      if (n.posture !== 'assault' || !n.obj) return;
      // an addition to an axis that was bad before it: stalled or bleeding in the window that just ended, or marked culminated by the
      // ledger (a trace) before the sample that saw the order, still held (150 s)
      var bad =
        badAt(side, n.obj, n.t) ||
        (culmEvents[side + ':' + n.obj] || []).some(
          te => te <= n.t - SAMPLE + 1e-6 && n.t - SAMPLE - te < 150
        );
      if (
        (culmEvents[side + ':' + n.obj] || []).some(
          te => te <= n.t - SAMPLE + 1e-6 && n.t - SAMPLE - te < 150
        )
      )
        culmAdds++; // an addition to an axis the ledger marked culminated, still held (150 s)
      if (bad) {
        badAdds++;
        if (lastAdd[n.obj] != null && n.t - lastAdd[n.obj] <= 90) trickle++;
        lastAdd[n.obj] = n.t;
      }
    });
    // Sol's R/A: the allocation decisions made while the main effort was bad (the 30 s after a bad main-effort window), and
    // those that add a squad to that same effort. Each order change counts once.
    var mains = wins.filter(
      w => w.side === side && w.main && (w.status === 'stalled' || w.status === 'bleeding')
    );
    var changes = newOrders(trace, side);
    changes.forEach(function (n) {
      var w = mains.filter(x => x.t0 + 30 < n.t + 1e-6 && n.t <= x.t0 + 60 + 1e-6)[0];
      if (!w || (n.before && n.before.role === 'reserve')) return; // a reserve released is audited apart (Sol)
      alloc++;
      if (n.posture === 'assault' && n.obj === w.obj && (!n.before || n.before.obj !== w.obj)) reinforce++;
    });
  });
  // Distress answers (distressRelief; #1131's trace): 'pull back D: kind, a route out', 'hold D in place: ...',
  // 'relief of D by H: kind, C 1.8, arrive 40 s, collapse 47 s[, stalled axis]'.
  var pullBacks = 0,
    holds = 0,
    reliefs = 0,
    reliefBad = 0,
    reliefArrived = 0,
    arriveClaimed = [],
    arriveActual = [];
  (trace.events || []).forEach(function (ev) {
    if (ev.action !== 'distress') return;
    var why = ev.why || '',
      m;
    if (/^pull back /.test(why)) pullBacks++;
    else if (/^hold \S+ in place/.test(why)) holds++;
    else if (
      (m =
        /^relief of ([\w-]+) by ([\w-]+): [^,]+, C ([0-9.]+), arrive (\d+) s, collapse (\d+) s(, stalled axis)?/.exec(
          why
        ))
    ) {
      reliefs++;
      var k = sampleIndex(trace, ev.t),
        smp = trace.samples[Math.max(0, k)],
        ord = ordersAt(smp, ev.side),
        axes = (fAt(smp, ev.side) || {}).axes || {},
        obj = ord[m[1]] && ord[m[1]].obj;
      var bad = !!m[6] || !!(obj && axes[obj] && axes[obj].culminated);
      if (bad && +m[3] < 2.0) reliefBad++;
      // arrived: the relieving squad's men within 40 m of the distressed squad's, before it was destroyed (one man or none up)
      var arrived = false,
        arrivedAt = null;
      for (var q = k; q < trace.samples.length && !arrived; q++) {
        var sq = trace.samples[q];
        var D = squadMen(sq, trace, m[1]),
          H = squadMen(sq, trace, m[2]);
        if (D.length <= 1) break;
        if (H.length && dist(cent(D)[0], cent(D)[1], cent(H)[0], cent(H)[1]) <= 40) {
          arrived = true;
          arrivedAt = sq.t - ev.t;
        }
      }
      if (arrived) {
        reliefArrived++;
        arriveClaimed.push(+m[4]);
        arriveActual.push(+arrivedAt.toFixed(1));
      }
    }
  });
  return {
    mainSplit: mainSplit,
    mainSamples: mainSamples,
    concN: concN,
    concSum: +concSum.toFixed(3),
    badAdds: badAdds,
    culmAdds: culmAdds,
    attackSamples: attackSamples,
    shareOk: shareOk,
    unnamedSecondary: unnamedSecondary,
    supportMissions: sup.missions,
    supportLegal: sup.legalMissions,
    supportUnseen: sup.unseen,
    supportIllegal: sup.illegal,
    supportSamples: supportSamples,
    capturesSeen: sup.captures,
    capturesBySupport: sup.carried,
    trickle: trickle,
    alloc: alloc,
    reinforce: reinforce,
    pullBacks: pullBacks,
    holds: holds,
    reliefs: reliefs,
    reliefArrived: reliefArrived,
    arriveClaimed: arriveClaimed,
    arriveActual: arriveActual,
    reliefIntoBad: reliefBad
  };
}

/* ---------- P4: speed and timing ---------- */

var LEGAL_RELEASE = /^(exploit: main effort gaining at \w+|plug: enemy at \w+)/;
function timing(trace, longs) {
  // First time the general marked each axis culminated: the ledger's trace, or a squad's own report.
  var marks = {};
  (trace.events || []).forEach(function (ev) {
    var m = ev.action === 'axis' && /^culminated at (\w+)/.exec(ev.why || '');
    if (m) (marks[ev.side + ':' + m[1]] = marks[ev.side + ':' + m[1]] || []).push(ev.t);
  });
  trace.samples.forEach(function (smp) {
    [0, 1].forEach(function (side) {
      var f = fAt(smp, side);
      if (f)
        Object.keys(f.reps).forEach(function (sq) {
          var c = f.reps[sq][7];
          if (c) (marks[side + ':' + c[0]] = marks[side + ':' + c[0]] || []).push(c[1]);
        });
    });
  });
  var lat = [],
    unmarked = 0;
  longs.forEach(function (l) {
    var side = +l.axis.split(':')[0],
      obj = l.axis.split(':')[1];
    var ts = (marks[side + ':' + obj] || [])
      .filter(t => t >= l.t0 - 1e-6 && t <= l.t0 + 30 * l.windows + 60)
      .sort((a, b) => a - b);
    if (ts.length) lat.push(+(ts[0] - l.t0).toFixed(1));
    else unmarked++;
  });
  var culmMarks = (trace.events || []).filter(
    e => e.action === 'axis' && /^culminated at \w+/.test(e.why || '')
  ).length;
  var rel = {
    n: 0,
    legal: 0,
    illegal: 0,
    unnamedPlug: 0,
    backstop: 0,
    heldUp: 0,
    below60: 0,
    counter: 0,
    other: 0
  };
  (trace.events || []).forEach(function (ev) {
    if (ev.action !== 'reserve') return;
    rel.n++;
    var why = ev.why || '';
    if (LEGAL_RELEASE.test(why)) rel.legal++;
    else {
      rel.illegal++;
      if (/^enemy at \w+$/.test(why)) rel.unnamedPlug++;
      else if (/^at 4 min/.test(why)) rel.backstop++;
      else if (/held up/.test(why)) rel.heldUp++;
      else if (/below 60%/.test(why)) rel.below60++;
      else if (/^counterattack/.test(why)) rel.counter++;
      else rel.other++;
    }
  });
  // Reversals A -> B -> A of the main effort inside 90 s, and whether the trace explains the second move.
  var reversals = 0,
    untraced = 0,
    dwell = 0;
  [0, 1].forEach(function (side) {
    var seq = [];
    trace.samples.forEach(function (smp) {
      var g = (smp.gens || []).filter(x => x && x.side === side)[0];
      if (g && g.focus && (!seq.length || seq[seq.length - 1].f !== g.focus))
        seq.push({ t: smp.t, f: g.focus });
    });
    for (var i = 2; i < seq.length; i++)
      if (seq[i].f === seq[i - 2].f && seq[i].t - seq[i - 2].t <= 90) {
        reversals++;
        var near = (trace.events || []).filter(
          e =>
            e.side === side &&
            (e.action === 'plan' || e.action === 'axis') &&
            e.t >= seq[i].t - SAMPLE - 1e-6 &&
            e.t <= seq[i].t + 1e-6
        );
        if (!near.length) untraced++;
      }
    // two ledger breaks (weight from ..) inside the dwell
    var shifts = (trace.events || []).filter(
      e =>
        e.side === side && e.action === 'axis' && /^weight from \w+ to \w+: axis culminated/.test(e.why || '')
    );
    for (var s = 1; s < shifts.length; s++) if (shifts[s].t - shifts[s - 1].t < 60) dwell++;
  });
  return {
    culmMarks: culmMarks,
    stallsLong: longs.length,
    latencies: lat,
    unmarked: unmarked,
    release: rel,
    reversals: reversals,
    untracedReversals: untraced,
    dwellBreaks: dwell
  };
}

/* ---------- P5: preserve ---------- */

function preserve(trace, wins) {
  // Sol's E, D and L (8052741767): episodes of one side's assault on one objective (a run of consecutive windows).
  var byAxis = {};
  wins.forEach(w => (byAxis[w.side + ':' + w.obj] = byAxis[w.side + ':' + w.obj] || []).push(w));
  var episodes = 0,
    badWin = 0,
    allWin = 0,
    longEp = 0,
    lostLong = 0,
    manMin = 0,
    longMin = 0;
  Object.keys(byAxis).forEach(function (k) {
    var run = [],
      bad = w => w.status === 'stalled' || w.status === 'bleeding',
      prev = null;
    var flush = function () {
      if (run.length >= M.LONG_WINDOWS) {
        longEp++;
        longMin += run.length * 0.5;
        run.forEach(function (w) {
          lostLong += w.lost;
          manMin += (w.men * 30) / 60;
        });
      }
      run = [];
    };
    byAxis[k].forEach(function (w) {
      if (!prev || prev.t0 + 30 !== w.t0) episodes++;
      allWin++;
      if (bad(w)) {
        badWin++;
        run.push(w);
      } else flush();
      prev = w;
    });
    flush();
  });
  return {
    episodes: episodes,
    longEpisodes: longEp,
    axisWindows: allWin,
    badWindows: badWin,
    lostLong: lostLong,
    manMinLong: +manMin.toFixed(1),
    longMin: longMin,
    battleMin: (2 * (trace.end ? trace.end.time : trace.seconds)) / 60
  };
}

/* Opus's distress census (#905 8053488148), reproduced from its text. A squad is in distress when its general's beliefs show it in
   contact and it is pinned, overrun or surrounded; it has a route out when the line to the force's safe point leads away from its
   contact and, past its first 30 m, passes no reported contact within 40 m. */
var STEP30 = 30 / SAMPLE;
function distressEpisodes(trace) {
  var eps = [];
  [0, 1].forEach(function (side) {
    var open = {};
    trace.samples.forEach(function (smp, k) {
      var f = fAt(smp, side);
      if (!f) return;
      var ord = ordersAt(smp, side);
      var fresh = Object.keys(f.reps).filter(sq => f.reps[sq][0] <= 30);
      var contacts = fresh.map(sq => f.reps[sq][5]).filter(Boolean);
      var past = k >= STEP30 ? fAt(trace.samples[k - STEP30], side) : null;
      fresh.forEach(function (sq) {
        var r = f.reps[sq],
          c = r[5];
        if (!c || r[0] > 20) return;
        var o0 = past && past.reps[sq],
          o = ord[sq];
        var type = null;
        var ob = o && o.obj ? objOf(trace, o.obj) : null;
        var moved = o0 ? dist(r[3], r[4], o0[3], o0[4]) : null;
        var pinned = !!(
          o &&
          o.posture === 'assault' &&
          ob &&
          dist(r[3], r[4], ob.x, ob.z) > ob.r + 10 &&
          moved != null &&
          moved < 5 &&
          r[2] >= 0.4
        );
        var overrun = dist(r[3], r[4], c[0], c[1]) <= 30 && r[1] <= 0.6 && o0 && o0[1] - r[1] >= 0.15;
        // contacts its side reported within 60 m, merged inside 15 m, and the arc they span
        var near = [];
        contacts.forEach(function (q) {
          if (dist(q[0], q[1], r[3], r[4]) > 60) return;
          if (!near.some(p => dist(p[0], p[1], q[0], q[1]) < 15)) near.push(q);
        });
        var surrounded = false;
        if (near.length >= 3) {
          var b = near.map(q => Math.atan2(q[1] - r[4], q[0] - r[3])).sort((x, y) => x - y);
          var gap = 0;
          for (var i = 0; i < b.length; i++)
            gap = Math.max(gap, i === b.length - 1 ? b[0] + 2 * Math.PI - b[i] : b[i + 1] - b[i]);
          surrounded = ((2 * Math.PI - gap) * 180) / Math.PI >= 210;
        }
        type = overrun ? 'overrun' : surrounded ? 'surrounded' : pinned ? 'pinned' : null;
        var key = sq;
        if (!type) return;
        var ep = open[key];
        if (ep && smp.t - ep.last <= 60) {
          ep.last = smp.t;
          return;
        }
        var routeOk = routeOut(f, r, contacts);
        ep = {
          side: side,
          sq: sq,
          t0: smp.t,
          last: smp.t,
          type: type,
          route: routeOk,
          k: k,
          c: c,
          pos: [r[3], r[4]]
        };
        open[key] = ep;
        eps.push(ep);
      });
    });
  });
  return eps;
}

/* The route-out test, on one report: the line from the squad to its force's safe point leads away from its contact (more than 90 degrees from
   the line to the contact) and, past its first 30 m, passes no reported contact within 40 m. r: the squad's report (position r[3], r[4],
   contact r[5]); contacts: the contacts of the side's fresh reports. */
function routeOut(f, r, contacts) {
  var c = r[5];
  var sx = f.safe[0],
    sz = f.safe[1];
  var toS = Math.atan2(sz - r[4], sx - r[3]),
    toC = Math.atan2(c[1] - r[4], c[0] - r[3]);
  var ang = Math.abs(((toS - toC + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  var away = (ang * 180) / Math.PI > 90;
  var clear = true,
    len = dist(r[3], r[4], sx, sz);
  for (var d = 30; d < len && clear; d += 5) {
    var px = r[3] + ((sx - r[3]) * d) / len,
      pz = r[4] + ((sz - r[4]) * d) / len;
    if (contacts.some(q => dist(q[0], q[1], px, pz) < 40)) clear = false;
  }
  return away && clear;
}

/* Row 15 (Sol 8072919089): the route-out test for one squad on the latest sample at or before t, whatever the census labelled the squad.
   null when it cannot be measured: no sample, no report of the squad, or a report without a contact to lead away from. */
function routeOutAt(trace, side, sq, t) {
  var k = sampleIndex(trace, t);
  var f = k >= 0 ? fAt(trace.samples[k], side) : null;
  var r = f && f.reps[sq];
  if (!r || !r[5]) return null;
  var contacts = Object.keys(f.reps)
    .filter(q => f.reps[q][0] <= 30)
    .map(q => f.reps[q][5])
    .filter(Boolean);
  return routeOut(f, r, contacts);
}

function distress(trace) {
  var eps = distressEpisodes(trace);
  var out = {
    episodes: 0,
    nothing: 0,
    reinforced: 0,
    relieved: 0,
    withdraw: 0,
    lost90: 0,
    seen90: 0,
    unchanged: 0,
    g2Named: 0,
    qual: { n: 0, seen: 0, lost: 0, kinds: {} },
    by: {}
  };
  var tally = (k, o) =>
    (out.by[k] = out.by[k] || {
      n: 0,
      nothing: 0,
      destroyed: 0,
      halved: 0,
      contact: 0,
      recovered: 0,
      lost: 0,
      seen: 0
    });
  eps.forEach(function (ep) {
    var smp = trace.samples[ep.k],
      after = trace.samples[ep.k + STEP30],
      end = trace.samples[ep.k + 90 / SAMPLE];
    var cell = tally(ep.type + (ep.route ? ', route out' : ', no route'));
    out.episodes++;
    cell.n++;
    // the general's answer in the next 30 s
    var resp = 'nothing';
    if (after) {
      var b = ordersAt(smp, ep.side),
        a = ordersAt(after, ep.side),
        mine = b[ep.sq],
        now = a[ep.sq];
      var toC = Math.atan2(ep.c[1] - ep.pos[1], ep.c[0] - ep.pos[0]);
      var movedAway = false;
      if (mine && now && (now.obj !== mine.obj || now.posture !== mine.posture || now.role !== mine.role)) {
        var tgt = now.obj ? objOf(trace, now.obj) : null,
          fa = fAt(after, ep.side);
        var tx = tgt ? tgt.x : fa ? fa.safe[0] : ep.pos[0],
          tz = tgt ? tgt.z : fa ? fa.safe[1] : ep.pos[1];
        var ang = Math.abs(
          ((Math.atan2(tz - ep.pos[1], tx - ep.pos[0]) - toC + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
        );
        movedAway = (ang * 180) / Math.PI > 90;
      }
      var added =
        mine && mine.obj
          ? Object.keys(a).some(
              s =>
                s !== ep.sq &&
                a[s].obj === mine.obj &&
                a[s].posture === 'assault' &&
                !(b[s] && b[s].obj === mine.obj)
            )
          : false;
      var wd = trace.samples.slice(ep.k + 1, ep.k + STEP30 + 1).some(s => {
        var fx = fAt(s, ep.side);
        return fx && (fx.act[ep.sq] === 'withdraw' || fx.act[ep.sq] === 'disengage');
      });
      resp = movedAway ? 'relieved' : added ? 'reinforced' : wd ? 'withdraw' : 'nothing';
    }
    if (resp === 'nothing') {
      out.nothing++;
      cell.nothing++;
    } else out[resp]++;
    // Sol row 11: no changed response = the squad's order (objective, posture or role) unchanged in the next 30 s, and no G2 mission
    // traced for it from 5 s before to 30 s after the episode began
    var ordB = ordersAt(smp, ep.side)[ep.sq],
      ordA = after ? ordersAt(after, ep.side)[ep.sq] : null;
    var orderChanged = !!(
      ordB &&
      ordA &&
      (ordB.obj !== ordA.obj || ordB.posture !== ordA.posture || ordB.role !== ordA.role)
    );
    var mission = g2Events(trace).filter(
      e => e.side === ep.side && e.sq === ep.sq && e.t >= ep.t0 - 5 && e.t <= ep.t0 + 30
    )[0];
    if (!orderChanged && !mission) out.unchanged++;
    if (mission) {
      out.g2Named++;
      if (mission.kind !== 'defendObserve') {
        // a qualifying G2b episode: its men lost in the 90 s after, by kind, to be set against G1-only's mean for the same kinds
        out.qual.n++;
        var key = ep.type + (ep.route ? ', route out' : ', no route');
        out.qual.kinds[key] = (out.qual.kinds[key] || 0) + 1;
        if (end) {
          out.qual.seen++;
          out.qual.lost += Math.max(0, squadMenUp(smp, trace, ep.sq) - squadMenUp(end, trace, ep.sq));
        }
      }
    }
    // what happens to it
    if (end) {
      var n0 = squadMenUp(smp, trace, ep.sq),
        n1 = squadMenUp(end, trace, ep.sq);
      var inC = squadContact(end, trace, ep.sq);
      out.seen90++;
      cell.seen++;
      var lost = Math.max(0, n0 - n1);
      out.lost90 += lost;
      cell.lost += lost;
      if (n1 <= 1) cell.destroyed++;
      else if (n1 <= n0 / 2) cell.halved++;
      else if (inC) cell.contact++;
      else cell.recovered++;
    }
  });
  return out;
}

/* Ivan's distress doctrine (8055789521): a distressed squad goes defensive: avoids the enemy, moves between cover, observes rather
   than engages, preserves itself while reporting. Seen on the squad, in the 60 s after its distress begins (not on what the general
   ordered): the share of its man-time attacking, the share sheltered, rounds fired a man-minute, whether it closed on its contact,
   and whether it kept reporting (its report no older than 15 s). */
function posture(trace) {
  var n = 0,
    manT = 0,
    atk = 0,
    sheltered = 0,
    rounds = 0,
    manMin = 0,
    closed = 0,
    reportable = 0,
    reportOk = 0,
    closeSum = 0;
  // Sol 8073001308: the static comparison does not take in the active withdrawal of a pull-back (squads moving back by bounds);
  // the squad's observing, before or after it, is compared as ever. The withdrawal is judged by pullback().
  var wds = withdrawals(trace);
  distressEpisodes(trace).forEach(function (ep) {
    var k0 = ep.k,
      k1 = Math.min(trace.samples.length - 1, ep.k + 60 / SAMPLE);
    if (k1 - k0 < 60 / SAMPLE) return; // the battle ended inside the 60 s: not observable
    n++;
    var ammo0 = null,
      ammo1 = null;
    for (var q = k0; q <= k1; q++) {
      var smp = trace.samples[q],
        p = smp.px && smp.px.posture && smp.px.posture[ep.sq];
      var f = fAt(smp, ep.side);
      var moving = wds.some(
        w => w.side === ep.side && w.sq === ep.sq && smp.t >= w.t0 - 1e-6 && smp.t <= w.t1 + 1e-6
      );
      if (p && !moving) {
        manT += p[0];
        atk += p[1];
        sheltered += p[2];
        if (ammo0 == null) ammo0 = p[3];
        ammo1 = p[3];
        manMin += (p[0] * SAMPLE) / 60;
      }
      if (f) {
        reportable++;
        if (f.reps[ep.sq] && f.reps[ep.sq][0] <= 15) reportOk++;
      }
    }
    if (ammo0 != null) rounds += Math.max(0, ammo0 - ammo1);
    // closing on its contact: its men's centre against the contact point reported when the distress began
    var a = trace.samples[k0],
      z = trace.samples[k1];
    var A0 = squadMen(a, trace, ep.sq),
      Z0 = squadMen(z, trace, ep.sq);
    if (A0.length && Z0.length) {
      var d0 = dist(cent(A0)[0], cent(A0)[1], ep.c[0], ep.c[1]),
        d1 = dist(cent(Z0)[0], cent(Z0)[1], ep.c[0], ep.c[1]);
      closeSum += d1 - d0;
      if (d1 < d0 - 5) closed++;
    }
  });
  return {
    episodes: n,
    manSamples: manT,
    attackSamples: atk,
    shelteredSamples: sheltered,
    rounds: rounds,
    manMin: +manMin.toFixed(2),
    closed: closed,
    closeMetres: +closeSum.toFixed(1),
    reportSamples: reportable,
    reportFresh: reportOk
  };
}

/* How fast men really get anywhere on foot, and how often the general changes a squad's order (Ivan: soldiers keep their autonomy,
   orders are intent). Speed: each squad's centre over 30 s while it moved 5 m or more, in 0.2 m/s buckets (the last is 3 m/s and
   over). Churn: changes of objective, posture or role a squad gets, per squad-battle. */
var SPEED_BINS = 16;
function mobility(trace) {
  var h = new Array(SPEED_BINS).fill(0);
  var squads = {};
  Object.keys(trace.roster).forEach(id => (squads[trace.roster[id][0]] = trace.roster[id][1]));
  trace.samples.forEach(function (smp, k) {
    if (k < STEP30) return;
    var prev = trace.samples[k - STEP30];
    Object.keys(squads).forEach(function (sq) {
      var a = squadMen(prev, trace, sq),
        b = squadMen(smp, trace, sq);
      if (!a.length || !b.length) return;
      var d = dist(cent(a)[0], cent(a)[1], cent(b)[0], cent(b)[1]);
      if (d < 5) return;
      h[Math.min(SPEED_BINS - 1, Math.floor(d / 30 / 0.2))]++;
    });
  });
  var changes = 0;
  [0, 1].forEach(side => (changes += newOrders(trace, side).filter(n => n.before).length)); // a change, not a first order
  return {
    speedHist: h,
    orderChanges: changes,
    squadBattles: Object.keys(squads).length,
    squadMinutes: +((Object.keys(squads).length * (trace.end ? trace.end.time : trace.seconds)) / 60).toFixed(
      2
    )
  };
}
var speedMedian = h => {
  var n = h.reduce((a, b) => a + b, 0),
    c = 0;
  if (!n) return null;
  for (var i = 0; i < h.length; i++) {
    c += h[i];
    if (c >= n / 2) return +((i + 0.5) * 0.2).toFixed(2);
  }
  return null;
};

/* ---------- G2 (Sol 8068574905): the missions, consolidation and its exits ---------- */

/* The G2 missions the force traces (action 'distress'): 'defendObserve <squad>: <kind>, until <N> s',
   'pullBackObserve <squad>: <kind>, to <where>, until <N> s', 'defendInPlace <squad>: <kind>, until <N> s'. A mission with no
   'until' has until = null (incomplete). */
var G2_MISSION = /^(defendObserve|pullBackObserve|defendInPlace) ([\w-]+):/;
function g2Events(trace) {
  if (trace.__g2) return trace.__g2;
  var out = [];
  (trace.events || []).forEach(function (ev) {
    var m = ev.action === 'distress' && G2_MISSION.exec(ev.why || '');
    if (!m) return;
    var u = /, until (\d+) s\b/.exec(ev.why);
    out.push({
      t: ev.t,
      side: ev.side,
      kind: m[1],
      sq: m[2],
      until: u ? +u[1] : null,
      why: ev.why,
      age: ev.ages ? ev.ages[m[2]] : undefined,
      srcAge: ev.srcAges ? ev.srcAges[m[2]] : undefined
    });
  });
  Object.defineProperty(trace, '__g2', { value: out, enumerable: false });
  return out;
}

/* Rows 12, 15, 18 and the missions' counts, measured against the battle: a mission protects its squad for 'until' s. */
function g2(trace) {
  var out = {
    missions: 0,
    defendObserve: 0,
    pullBacks: 0,
    pullBackLegal: 0,
    pullBackIllegal: { stale: 0, noRoute: 0, unmeasured: 0 },
    inPlace: 0,
    inPlaceLegal: 0,
    inPlaceIllegal: { incomplete: 0, noAssault: 0, notReplaced: 0, reassignedEarly: 0 },
    assaultIssued: 0,
    protectedSamples: 0
  };
  var changes = {};
  [0, 1].forEach(side => (changes[side] = newOrders(trace, side)));
  var end = trace.samples[trace.samples.length - 1].t;
  g2Events(trace).forEach(function (m) {
    out.missions++;
    // a mission protects its squad for 'until' s (the runtime traces seconds, not an absolute expiry).
    var win = m.until == null ? 0 : m.until;
    // row 12: an assault order issued to the squad inside its protected window. The runtime protects a mission while t < its
    // expiry, so the sample on the expiry tick (recorded after the protection ends) is outside the window.
    changes[m.side].forEach(function (n) {
      if (n.sq === m.sq && n.posture === 'assault' && n.t > m.t && n.t < m.t + win - 1e-6)
        out.assaultIssued++;
    });
    if (m.kind === 'defendObserve') return void out.defendObserve++;
    if (m.kind === 'pullBackObserve') {
      out.pullBacks++;
      // judged at its own decision time (Sol 8072919089): the supporting report at most 15 s old by its source time (when the squad
      // sent it, not when it was delivered: the G0 age of #1156), and the route-out test on the latest sample at or before the decision,
      // whatever kind of distress the census labelled around it (or none: consolidationHold)
      var route = routeOutAt(trace, m.side, m.sq, m.t);
      var srcFresh = m.srcAge != null && m.srcAge <= 15;
      var why = route == null ? 'unmeasured' : !srcFresh ? 'stale' : !route ? 'noRoute' : null;
      if (why) out.pullBackIllegal[why]++;
      else out.pullBackLegal++;
      return;
    }
    // defendInPlace: the order before the decision is the latest sample strictly before its timestamp, since the sample on the
    // decision's own tick is recorded after it and already shows the replacement posture. The order that replaces the assault (posture
    // defend, no objective) is the protected mission, not a reassignment: the protection window starts after that assignment epoch
    // (Sol 8072919089). The epoch is the first sample from the decision's own tick on whose order is no longer an assault, so an order
    // given at the next sample is judged against the replacement, never adopted as the protected order.
    out.inPlace++;
    var k = sampleIndex(trace, m.t, true);
    var before = k >= 0 ? ordersAt(trace.samples[k], m.side)[m.sq] : null;
    var reason = null;
    if (m.until == null) reason = 'incomplete';
    else if (!before || before.posture !== 'assault') reason = 'noAssault';
    else {
      var epoch = trace.samples.filter(
        s =>
          s.t >= m.t - 1e-6 &&
          s.t <= m.t + 10 + 1e-6 &&
          (ordersAt(s, m.side)[m.sq] || {}).posture !== 'assault'
      )[0];
      if (!epoch) reason = 'notReplaced';
      else {
        // the protected order: what the squad was given at the epoch; none if it had died (nothing then to protect)
        var held = ordersAt(epoch, m.side)[m.sq];
        var reassigned = false; // the first reassignment is judged; what follows it is the same one
        trace.samples.forEach(function (s) {
          // before the expiry only: the runtime protects while t < expiry, and the sample on the expiry tick is recorded after the
          // protection ends, so it shows the order that follows the mission, not a reassignment of it
          if (!held || reason || reassigned || s.t <= epoch.t + 1e-6 || s.t >= m.t + m.until - 1e-6) return;
          var o = ordersAt(s, m.side)[m.sq];
          // death, expiry and an identical refresh are not reassignments; an assault, an objective, another role or posture is
          if (!o || (o.posture === held.posture && o.obj === held.obj && o.role === held.role)) return;
          reassigned = true;
          var traced = (trace.events || []).some(
            e =>
              e.side === m.side &&
              /^(lost |collapse)/.test((e.why || '').replace(/^.*?: /, '')) &&
              e.t >= s.t - SAMPLE - 10 - 1e-6 &&
              e.t <= s.t + 5 + 1e-6
          );
          if (!traced) reason = 'reassignedEarly';
        });
      }
    }
    if (reason) out.inPlaceIllegal[reason]++;
    else out.inPlaceLegal++;
  });
  return out;
}

/* G2b active withdrawal (Sol 8073001308 sections 1 and 3). The force gives a pull-back as intent, an area and an expiry; the squad
   carries it out by bounds and traces them (squad 'observe' traces, kept in trace.squadEvents):
     'bound-back: team-<0|1|all> to cover at <x>,<z> (<n> m back)'                    a bound begins
     'bound-done: team-<0|1|all> <at its spots|time up|a team lost> after <n> s'      a bound ends
     'bound-done: team-<n> <in the area|no enemy believed>'                           the squad has arrived
     'abort-to-observe: no covered next bound'                                       it holds where it is
   The active withdrawal of a mission runs from the mission to the arrival trace, or to its expiry when there is none; a mission whose
   squad traced no bound has none (it was in its area, or had no enemy to bound from), and all of it is static observation. */
var BOUND_GO = /^bound-back: team-(0|1|all)\b/,
  BOUND_DONE = /^bound-done: team-(0|1|all) (at its spots|time up|a team lost) after \d+ s$/,
  BOUND_ARRIVE = /^bound-done: team-\d (in the area|no enemy believed)$/,
  BOUND_ABORT = /^abort-to-observe\b/;
function withdrawals(trace) {
  if (trace.__wd) return trace.__wd;
  var out = [],
    sev = (trace.squadEvents || []).slice().sort((a, b) => a.t - b.t);
  var lastT = trace.samples.length ? trace.samples[trace.samples.length - 1].t : 0;
  g2Events(trace).forEach(function (m) {
    if (m.kind !== 'pullBackObserve') return;
    var end = Math.min(lastT, m.t + (m.until == null ? 0 : m.until));
    var mine = sev.filter(e => e.side === m.side && e.sq === m.sq && e.t >= m.t - 1e-6 && e.t <= end + 1e-6);
    var legs = [],
      cur = null,
      arrive = null,
      aborts = [];
    var close = (t, how) => {
      if (cur) legs.push({ team: cur.team, t0: cur.t0, t1: t, how: how });
      cur = null;
    };
    mine.forEach(function (e) {
      if (arrive != null) return;
      var go = BOUND_GO.exec(e.why),
        done = BOUND_DONE.exec(e.why);
      if (go) {
        close(e.t, 'open');
        cur = { team: go[1], t0: e.t };
      } else if (done)
        close(e.t, done[2] === 'at its spots' ? 'spots' : done[2] === 'time up' ? 'timeup' : 'lost');
      else if (BOUND_ARRIVE.test(e.why)) {
        close(e.t, 'open');
        arrive = e.t;
      } else if (BOUND_ABORT.test(e.why)) aborts.push(e.t);
    });
    close(end, 'open');
    if (!legs.length) return;
    out.push({
      side: m.side,
      sq: m.sq,
      t0: m.t,
      t1: arrive != null ? arrive : end,
      end: end,
      legs: legs,
      aborts: aborts
    });
  });
  Object.defineProperty(trace, '__wd', { value: out, enumerable: false });
  return out;
}

/* Rows 12 (procedure) of the cumulative gate: what the squads do in their active withdrawals, read from the squads' own traces and the
   census's samples. Each judged bound: with two teams the one that does not move is stopped and sheltered (its share of its living men,
   over the bound's samples) and the one that moves ends the bound at cover (its best stopped-and-sheltered share in the 10 s after the end);
   a bound that ends 'time up' did not get to cover. The gate reads the shares against its constants. Squad actions in the interval
   that are an attack, the change of the distance to the reported contact, the men's shelter (reported only), and how far a squad that
   aborted to observe moved before it bounded again or its mission ended. */
var WITHDRAW_ATTACK = { advance: 1, bound: 1, clear: 1, investigate: 1 };
function pullback(trace) {
  var out = {
    withdrawals: 0,
    legs: [],
    actSamples: 0,
    offenseSamples: 0,
    manSamples: 0,
    shelteredSamples: 0,
    closeN: 0,
    closeMetres: 0,
    aborts: 0,
    abortMoves: []
  };
  var at = (t, dir) => {
    var k = sampleIndex(trace, t);
    return dir > 0 && k >= 0 && trace.samples[k].t < t - 1e-6 ? k + 1 : k;
  };
  var share = (smp, sq, team) => {
    var q = smp.px && smp.px.teams && smp.px.teams[sq] && smp.px.teams[sq][team];
    return q && q[0] > 0 ? q[2] / q[0] : null;
  };
  withdrawals(trace).forEach(function (w) {
    out.withdrawals++;
    var kLo = at(w.t0, 1),
      kHi = sampleIndex(trace, w.t1);
    // the squad's actions and its men's shelter in the interval
    for (var k = kLo; k <= kHi && k >= 0; k++) {
      var smp = trace.samples[k],
        f = fAt(smp, w.side),
        p = smp.px && smp.px.posture && smp.px.posture[w.sq];
      if (f && f.act && f.act[w.sq] != null) {
        out.actSamples++;
        if (WITHDRAW_ATTACK[f.act[w.sq]]) out.offenseSamples++;
      }
      if (p) {
        out.manSamples += p[0];
        out.shelteredSamples += p[2];
      }
    }
    // the distance to its fresh reported contact, from the start to the arrival (or the expiry)
    var s0 = trace.samples[Math.max(0, sampleIndex(trace, w.t0))],
      s1 = trace.samples[kHi];
    var f0 = s0 && fAt(s0, w.side),
      c0 = f0 && f0.reps[w.sq] && f0.reps[w.sq][5];
    var m0 = s0 && squadMen(s0, trace, w.sq),
      m1 = s1 && squadMen(s1, trace, w.sq);
    if (c0 && m0.length && m1.length) {
      out.closeN++;
      out.closeMetres +=
        dist(cent(m1)[0], cent(m1)[1], c0[0], c0[1]) - dist(cent(m0)[0], cent(m0)[1], c0[0], c0[1]);
    }
    // each bound: the covering team's stopped-and-sheltered share of its men over the bound's samples, and the best such share of the
    // moving team over the 10 s after the bound ends (a man re-tasked to his hold place is moving for a moment)
    w.legs.forEach(function (lg) {
      var rec = { team: lg.team, how: lg.how, cover: null, end: null };
      var after = [];
      for (
        var q = at(lg.t1, 1);
        q >= 0 && q < trace.samples.length && trace.samples[q].t <= lg.t1 + 10 + 1e-6;
        q++
      )
        after.push(trace.samples[q]);
      if (lg.team !== 'all') {
        var up = 0,
          ok = 0;
        for (var q2 = at(lg.t0, 1); q2 >= 0 && q2 <= sampleIndex(trace, lg.t1); q2++) {
          var smp = trace.samples[q2];
          if (smp.t <= lg.t0 + 1e-6) continue;
          var tq = smp.px && smp.px.teams && smp.px.teams[w.sq] && smp.px.teams[w.sq][1 - +lg.team];
          if (tq) {
            up += tq[0];
            ok += tq[2];
          }
        }
        rec.cover = up > 0 ? +(ok / up).toFixed(3) : null;
        after.forEach(function (smp) {
          var v = share(smp, w.sq, +lg.team);
          if (v != null) rec.end = rec.end == null ? v : Math.max(rec.end, v);
        });
      } else
        after.forEach(function (smp) {
          var pa = smp.px && smp.px.posture && smp.px.posture[w.sq];
          if (pa && pa[0] > 0) rec.end = rec.end == null ? pa[2] / pa[0] : Math.max(rec.end, pa[2] / pa[0]);
        });
      if (rec.end != null) rec.end = +rec.end.toFixed(3);
      out.legs.push(rec);
    });
    // a squad that aborted to observe holds where it is: its centre's move to the next bound, the arrival or the expiry
    w.aborts.forEach(function (ta) {
      out.aborts++;
      var next = w.legs.filter(l => l.t0 > ta).map(l => l.t0);
      var tEnd = Math.min.apply(null, next.concat([w.t1]));
      var a = trace.samples[sampleIndex(trace, ta)],
        z = trace.samples[sampleIndex(trace, tEnd)];
      var A = a && squadMen(a, trace, w.sq),
        Z = z && squadMen(z, trace, w.sq);
      if (A && Z && A.length && Z.length)
        out.abortMoves.push(+dist(cent(A)[0], cent(A)[1], cent(Z)[0], cent(Z)[1]).toFixed(1));
    });
  });
  out.closeMetres = +out.closeMetres.toFixed(1);
  return out;
}

/* Rows 8 to 10: the force's consolidation (the brief's `consolidate`, read every 5 s). Per battle-side: the seconds spent consolidating,
   whether it still is at the end, and each exit (the consolidation ends, the main effort attacks again): the exit must name the squads whose
   reports it rests on (a force trace within 10 s before to 5 s after, naming squad ids), and the census checks those reports itself: the
   source time after the consolidation began, at most 15 s old at the exit, and a change since the consolidation began in posture
   (the sitrep status), position (10 m), contact (appears, goes or moves 20 m) or reported power (0.10). A clock-only exit has none. */
function consolidation(trace) {
  var out = { sides: 0, seconds: 0, still: 0, exits: 0, evidenced: 0, clockOnly: 0, unnamed: 0 };
  var lastK = trace.samples.length - 1;
  [0, 1].forEach(function (side) {
    out.sides++;
    var startK = null;
    trace.samples.forEach(function (smp, k) {
      var f = fAt(smp, side),
        c = f && f.consol,
        pf = k > 0 ? fAt(trace.samples[k - 1], side) : null,
        was = pf && pf.consol;
      if (c) {
        out.seconds += SAMPLE;
        if (startK == null) startK = k;
        if (k === lastK) out.still++;
      }
      if (was && !c) {
        out.exits++;
        var t0 = trace.samples[k - 1].t;
        var named = {},
          exitWhy = 'consolidation at ' + was + ' ends:';
        (trace.events || []).forEach(function (e) {
          if (e.side === side && e.t >= t0 - 10 - 1e-6 && e.t <= smp.t + 5 + 1e-6) {
            if (String(e.why || '').indexOf(exitWhy) !== 0) return;
            (String(e.why || '').match(/\b(?:us|ge)-[sr]\d+\b/g) || []).forEach(q => (named[q] = 1));
          }
        });
        var squads = Object.keys(named);
        if (!squads.length) out.unnamed++;
        var s0 = trace.samples[startK],
          f0 = fAt(s0, side);
        var ok = squads.some(function (q) {
          var r = f && f.reps[q],
            r0 = f0 && f0.reps[q];
          if (!r || !r0) return false;
          // r[9] is the report's source time (observer): sent after the consolidation began, at most 15 s old
          if (!(r[9] != null && r[9] > s0.t && smp.t - r[9] <= 15)) return false;
          var moved = dist(r[3], r[4], r0[3], r0[4]) >= 10;
          var contact =
            !!r[5] !== !!r0[5] || (r[5] && r0[5] && dist(r[5][0], r[5][1], r0[5][0], r0[5][1]) >= 20);
          return r[8] !== r0[8] || moved || contact || Math.abs(r[1] - r0[1]) >= 0.1 - 1e-9;
        });
        if (ok) out.evidenced++;
        else out.clockOnly++;
        startK = null;
      }
    });
  });
  return out;
}

/* ---------- P6 .. P8 ---------- */

function terrain(trace) {
  return {
    sheltered: trace.rates ? trace.rates.shelteredInContact : null,
    coverTerm: (trace.termKeys || []).some(k => /cover|terrain|conceal/i.test(k)) ? 1 : 0
  };
}

function morale(trace) {
  var eps = 0,
    acted = 0,
    cited = (trace.events || []).filter(e => /stress|morale|panic|cohesion/i.test(e.why || '')).length;
  [0, 1].forEach(function (side) {
    var last = {};
    trace.samples.forEach(function (smp, k) {
      var f = fAt(smp, side);
      if (!f) return;
      Object.keys(f.reps).forEach(function (sq) {
        var r = f.reps[sq];
        if (r[0] > 20 || r[2] < 0.8) return;
        if (last[sq] != null && smp.t - last[sq] <= 60) {
          last[sq] = smp.t;
          return;
        }
        last[sq] = smp.t;
        eps++;
        var after = trace.samples[k + STEP30];
        if (!after) {
          eps--;
          return;
        }
        var b = ordersAt(smp, side)[sq],
          a = ordersAt(after, side)[sq];
        if (b && a && (b.obj !== a.obj || b.posture !== a.posture || b.role !== a.role)) acted++;
      });
    });
  });
  return { highStressEpisodes: eps, highStressActed: acted, stressCited: cited };
}

function logistics(trace) {
  var arrivals = [],
    t0 = {};
  ((trace.reinforce && trace.reinforce.log) || []).forEach(e => (t0[e.squad] = e.t));
  Object.keys(t0).forEach(function (sq) {
    var first = null,
      contact = null;
    trace.samples.forEach(function (smp) {
      if (smp.t < t0[sq]) return;
      [0, 1].forEach(function (side) {
        var o = ordersAt(smp, side)[sq];
        if (o && o.posture === 'assault' && first == null) first = smp.t - t0[sq];
      });
      if (contact == null && squadContact(smp, trace, sq)) contact = smp.t - t0[sq];
    });
    arrivals.push([first, contact]);
  });
  var pool = trace.reinforce ? trace.reinforce.pool : null;
  return {
    arrivals: arrivals.length,
    toAssault: arrivals.map(a => a[0]).filter(x => x != null),
    toContact: arrivals.map(a => a[1]).filter(x => x != null),
    unassigned: arrivals.filter(a => a[0] == null).length,
    poolEnd: pool ? pool.us + pool.ge : null
  };
}

/* G1 displacements (Sol 8064168462, option 3): the main effort leaving one attacked axis for another assault. Between two samples of one
   side the main-effort squads' assault objective changes from A to B, with no consolidation (no focus) between. Not counted: a
   consolidation, a support mission, a defence moving among held objectives, a later G2 mission, and (a reading of mine, on record)
   a move on after A was taken, which completes an axis and leaves nothing. Each displacement must be traced (a ledger 'weight from A to B'
   within 10 s before to 5 s after the change), fresh (every squad taking the new assault has a report at most 30 s old and no contact,
   measured by the census; reachable and decisive are the force's own legality test, which it cannot re-measure from outside) and must pay: the
   men ordered to B, those on their feet at both ends, get 15 m or more nearer within 150 s, or the side takes B. One that does not
   by the end of the battle is unproductive. Unproductive = untraced, stale or noResult (a displacement can be more than one). */
function displacements(trace) {
  var out = { all: 0, productive: 0, unproductive: 0, untraced: 0, stale: 0, noResult: 0 };
  // the ledger's own 'weight from A to B' traces, for reading how many shifts the row looked at (most go to a defence or a consolidation)
  out.weightEvents = (trace.events || []).filter(
    e => e.action === 'axis' && /^weight from \w+ to \w+/.test(e.why || '')
  ).length;
  [0, 1].forEach(function (side) {
    var mine = side === 0 ? 'us' : 'ge',
      prev = null;
    trace.samples.forEach(function (smp, k) {
      var ord = ordersAt(smp, side),
        g = (smp.gens || []).filter(x => x && x.side === side)[0],
        cur = g && g.focus ? mainObjective(ord) : null;
      if (!cur) return void (prev = null); // a consolidation, or no main effort assaulting: the chain is broken
      var from = prev;
      prev = cur;
      if (!from || from === cur || smp.owners[from] === mine) return; // no change, or the axis was taken: an advance
      out.all++;
      var reasons = [];
      var t0 = trace.samples[k - 1].t;
      var traced = (trace.events || []).some(
        e =>
          e.side === side &&
          e.action === 'axis' &&
          new RegExp('^weight from ' + from + ' to ' + cur + '\\b').test(e.why || '') &&
          e.t >= t0 - 10 - 1e-6 &&
          e.t <= smp.t + 5 + 1e-6
      );
      if (!traced) reasons.push('untraced');
      var f = fAt(smp, side);
      var taking = Object.keys(ord).filter(
        sq => ord[sq].role === 'main effort' && ord[sq].posture === 'assault' && ord[sq].obj === cur
      );
      var fresh = true;
      taking.forEach(function (sq) {
        var r = f && f.reps[sq];
        // every squad taking the new assault needs a usable report: at most 30 s old and not in contact
        if (!r || !(r[0] <= 30) || r[5]) fresh = false;
      });
      if (!fresh) reasons.push('stale');
      var dest = objOf(trace, cur),
        ids = Object.keys(smp.men).filter(
          id => ord[trace.roster[id][0]] && ord[trace.roster[id][0]].obj === cur && smp.men[id][2] === 2
        );
      var paid = false;
      for (
        var q = k + 1;
        q < trace.samples.length && trace.samples[q].t <= smp.t + 150 + 1e-6 && !paid;
        q++
      ) {
        var sq = trace.samples[q],
          n = 0,
          gain = 0;
        ids.forEach(function (id) {
          if (sq.men[id] && sq.men[id][2] === 2) {
            n++;
            gain +=
              dist(smp.men[id][0], smp.men[id][1], dest.x, dest.z) -
              dist(sq.men[id][0], sq.men[id][1], dest.x, dest.z);
          }
        });
        if ((n && gain / n >= 15) || (sq.owners[cur] === mine && smp.owners[cur] !== mine)) paid = true;
      }
      if (!paid) reasons.push('noResult'); // including a late one that the battle's end cut short
      if (reasons.length) {
        out.unproductive++;
        reasons.forEach(r => out[r]++);
      } else out.productive++;
    });
  });
  return out;
}

/* Where the weight went (a ledger shift 'weight from X to Y'): did the destination pay? One result per shift, not per squad or window.
   Productive: the men ordered to Y in the first sample that saw the order, those on their feet at both ends, got 15 m or more
   nearer to it within 150 s, or the side took Y in that time. A shift with less than 150 s left is not observable. */
function shifts(trace) {
  var out = { shifts: 0, toDefence: 0, observable: 0, productive: 0 };
  var last = trace.samples[trace.samples.length - 1].t;
  (trace.events || []).forEach(function (ev) {
    var m = ev.action === 'axis' && /^weight from \w+ to (\w+):/.exec(ev.why || '');
    if (!m) return;
    out.shifts++;
    var dest = objOf(trace, m[1]);
    if (!dest) return void out.toDefence++;
    if (ev.t + 150 > last + 1e-6) return;
    out.observable++;
    var k0 = sampleIndex(trace, ev.t) + 1,
      s0 = trace.samples[k0];
    if (!s0) return;
    var ord = ordersAt(s0, ev.side),
      mine = ev.side === 0 ? 'us' : 'ge';
    var ids = Object.keys(s0.men).filter(
      id => ord[trace.roster[id][0]] && ord[trace.roster[id][0]].obj === m[1] && s0.men[id][2] === 2
    );
    var best = 0,
      taken = false;
    for (var q = k0 + 1; q < trace.samples.length && trace.samples[q].t <= ev.t + 150 + 1e-6; q++) {
      var sq = trace.samples[q],
        n = 0,
        g = 0;
      ids.forEach(function (id) {
        if (sq.men[id] && sq.men[id][2] === 2) {
          n++;
          g +=
            dist(s0.men[id][0], s0.men[id][1], dest.x, dest.z) -
            dist(sq.men[id][0], sq.men[id][1], dest.x, dest.z);
        }
      });
      if (n) best = Math.max(best, g / n);
      if (sq.owners[m[1]] === mine && s0.owners[m[1]] !== mine) taken = true;
    }
    if (best >= 15 || taken) out.productive++;
  });
  return out;
}

/* The runtime keeps the force's plans and ledgers on itself, made when first needed. After reset(seed) none of what the force
   tactics keeps there may survive (a restart would carry the last battle's ledger into the next). Played 150 s, then reset: a key
   the force tactics reads or writes that was not on a fresh runtime must be empty; other keys that survive are listed apart. */
function resetLeaks(root, opts) {
  var World = require(
    path.join(root || path.resolve(__dirname, '..', '..', '..', '..'), 'braid', 'world.js')
  );
  var o = Object.assign({ seed: 42, duration: 200, scenario: 'countryside', respawn: true }, opts || {});
  var fresh = Object.keys(World.createBattle(o).rt);
  var b = World.createBattle(o);
  while (!b.ended && b.time < 150) b.step();
  var rt = b.rt;
  var src = fs.readFileSync(
    path.join(
      root || path.resolve(__dirname, '..', '..', '..', '..'),
      'braid',
      'tactics',
      'force',
      'tactics.js'
    ),
    'utf8'
  );
  rt.reset(o.seed);
  return leaksOf(rt, fresh, src);
}
/* Keys of a runtime after reset that a fresh one did not have and that are not empty: the ones the force tactics reads are leaks. */
function leaksOf(rt, freshKeys, src) {
  var empty = v => v == null || (typeof v === 'object' && Object.keys(v).every(k => empty(v[k])));
  var leaks = [],
    other = [];
  Object.keys(rt)
    .filter(k => freshKeys.indexOf(k) < 0 && !empty(rt[k]))
    .forEach(k => (new RegExp('\\brt\\.' + k + '\\b').test(src) ? leaks : other).push(k));
  return { leaks: leaks, other: other };
}

/* ---------- one battle, all principles ---------- */

/* Both sides' men put out of the battle: the kills each side made (the end digest). */
function casualties(trace) {
  var k = trace.end && trace.end.summary && trace.end.summary.kills;
  return k && typeof k.us === 'number' && typeof k.ge === 'number' ? k.us + k.ge : 0;
}

function analyse(trace) {
  var base = M.analyse(trace),
    wins = M.windows(trace);
  return {
    momentum: base,
    know: know(trace),
    strength: strength(trace),
    conc: concentration(trace, wins),
    timing: timing(trace, base.longs),
    shifts: shifts(trace),
    displace: displacements(trace),
    preserve: preserve(trace, wins),
    distress: distress(trace),
    posture: posture(trace),
    g2: g2(trace),
    pull: pullback(trace),
    consol: consolidation(trace),
    cas: { n: casualties(trace) },
    mobility: mobility(trace),
    terrain: terrain(trace),
    morale: morale(trace),
    logistics: logistics(trace),
    end: trace.end
  };
}

var sumObj = (a, b) => {
  Object.keys(b).forEach(function (k) {
    if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k];
    else if (k === 'ageHist' || k === 'speedHist')
      a[k] = b[k].map((v, i) => (a[k] ? a[k][i] : 0) + v); // a histogram adds bucket by bucket
    else if (Array.isArray(b[k])) a[k] = (a[k] || []).concat(b[k]);
    else if (b[k] && typeof b[k] === 'object') a[k] = sumObj(a[k] || {}, b[k]);
  });
  return a;
};

function aggregate(results) {
  var A = {};
  results.forEach(function (r) {
    [
      'know',
      'strength',
      'conc',
      'timing',
      'shifts',
      'displace',
      'preserve',
      'distress',
      'posture',
      'g2',
      'pull',
      'consol',
      'cas',
      'mobility',
      'morale',
      'logistics'
    ].forEach(function (k) {
      A[k] = sumObj(A[k] || {}, r[k]);
    });
    A.terrain = A.terrain || { sheltered: [], coverTerm: 0 };
    if (r.terrain.sheltered != null) A.terrain.sheltered.push(r.terrain.sheltered);
    A.terrain.coverTerm = Math.max(A.terrain.coverTerm, r.terrain.coverTerm);
  });
  A.momentum = M.aggregate(results.map(r => r.momentum));
  A.battles = results.length;
  return A;
}

/* ---------- rules: arm against baseline ---------- */

var PASS = 'PASS',
  FAIL = 'FAIL',
  PENDING = 'PENDING';
var median = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)] : null);
var share = (n, d) => (d ? n / d : null);
var ageP95 = h => {
  var n = h.reduce((a, b) => a + b, 0),
    c = 0;
  if (!n) return null;
  for (var i = 0; i < h.length; i++) {
    c += h[i];
    if (c >= 0.95 * n) return i < AGE_EDGES.length ? AGE_EDGES[i] : 999;
  }
  return 999;
};
var mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/* ctx: { opts: the arm's createBattle options, scan: its staticScan, params: principles-gate.json's params }.
   Each rule: { id, principle, name, cls: 'hard'|'advisory', status, detail }. */
function rules(base, arm, ctx) {
  var P = ctx.params,
    R = [];
  var add = (principle, id, name, cls, status, detail) =>
    R.push({ principle: principle, id: id, name: name, cls: cls, status: status, detail: detail });
  var le = (principle, id, name, cls, a, limit, unit, den) => {
    if (a == null || (den != null && !den))
      return add(principle, id, name, cls, PENDING, 'no denominator (' + (unit || '') + ')');
    add(
      principle,
      id,
      name,
      cls,
      a <= limit + 1e-9 ? PASS : FAIL,
      a.toFixed ? +a.toFixed(3) + ' needs <= ' + +limit.toFixed(3) : a + ' needs <= ' + limit
    );
  };
  var flagOn = k => !!(ctx.opts && ctx.opts[k]);
  // Coverage is judged against a baseline that measured something and saw the generals: a baseline with no windows or any blind
  // sample leaves every ratio against it empty (0 >= 0.5 x 0 would pass).
  var cov =
    base.momentum.windows > 0 &&
    base.momentum.blind === 0 &&
    arm.momentum.windows >= P.coverage * base.momentum.windows &&
    arm.momentum.blind === 0;

  // P1
  add(
    'P1',
    'know.coverage',
    'the census sees the generals: no sample without a brief, windows at least ' + P.coverage + ' x baseline',
    'hard',
    cov ? PASS : FAIL,
    'blind ' +
      arm.momentum.blind +
      ' (baseline ' +
      base.momentum.blind +
      '), windows ' +
      arm.momentum.windows +
      ' of ' +
      base.momentum.windows
  );
  add(
    'P1',
    'know.beliefsOnly',
    'the force tactics reads only beliefs and its own unit list (static)',
    'hard',
    ctx.scan.violations.length ? FAIL : PASS,
    ctx.scan.violations.length
      ? 'reads ' + ctx.scan.violations.join(', ')
      : 'rt reads: ' + Object.keys(ctx.scan.reads).length + ' kinds, all allowed'
  );
  le(
    'P1',
    'know.reportAge',
    'p95 report age no worse than baseline + ' + P.ageSlack + ' s',
    'advisory',
    ageP95(arm.know.ageHist),
    (ageP95(base.know.ageHist) || 0) + P.ageSlack,
    's',
    arm.know.ageHist.reduce((a, b) => a + b, 0)
  );
  le(
    'P1',
    'know.blind',
    'decisions made with no fresh report (freshest over 30 s): none',
    'hard',
    arm.know.blindDecisions,
    0,
    'decisions',
    arm.know.decisions
  );

  // P1, the substrate: assignment epochs and reset
  if (!arm.know.epochChecks)
    add(
      'P1',
      'know.epoch',
      'no axis judged on more squads than have been on it for most of the window (assignment epochs)',
      'hard',
      PENDING,
      'no ledger axes to check (slice axisLedger not in this arm)'
    );
  else
    le(
      'P1',
      'know.epoch',
      'no axis judged on more squads than have been on it for most of the window (assignment epochs)',
      'hard',
      arm.know.earlyJudged,
      0,
      'axis samples',
      arm.know.epochChecks
    );
  if (!ctx.reset)
    add(
      'P1',
      'reset.leaks',
      'after reset(seed), nothing the force tactics keeps on the runtime survives',
      'hard',
      PENDING,
      'not measured (run with --reset-check)'
    );
  else
    add(
      'P1',
      'reset.leaks',
      'after reset(seed), nothing the force tactics keeps on the runtime survives',
      'hard',
      ctx.reset.leaks.length ? FAIL : PASS,
      ctx.reset.leaks.length
        ? 'survive reset: rt.' + ctx.reset.leaks.join(', rt.')
        : 'clean' +
            (ctx.reset.other.length
              ? ' (soldier-level caches that survive, not the generals: ' + ctx.reset.other.join(', ') + ')'
              : '')
    );

  // P2
  var rs = share(arm.strength.attacksStrength, arm.strength.commits),
    rb = share(base.strength.attacksStrength, base.strength.commits);
  if (rs == null || arm.strength.commits < P.minCommits)
    add(
      'P2',
      'strength.attack',
      'main-effort commits against twice the enemy of a comparable alternative: not above baseline',
      'hard',
      PENDING,
      'commits ' + arm.strength.commits + ' (needs ' + P.minCommits + ')'
    );
  else
    add(
      'P2',
      'strength.attack',
      'main-effort commits against twice the enemy of a comparable alternative: not above baseline',
      'hard',
      rs <= (rb || 0) + P.strengthSlack ? PASS : FAIL,
      arm.strength.attacksStrength +
        '/' +
        arm.strength.commits +
        ' vs baseline ' +
        base.strength.attacksStrength +
        '/' +
        base.strength.commits
    );

  // P3
  le(
    'P3',
    'conc.oneMain',
    'one main effort: samples with the main effort on two objectives',
    'hard',
    arm.conc.mainSplit,
    0,
    'samples',
    arm.conc.mainSamples
  );
  le(
    'P3',
    'conc.trickle',
    'squads fed one by one into a bad axis within 90 s: not above baseline',
    'hard',
    arm.conc.trickle,
    base.conc.trickle,
    'axes',
    1
  );
  var ra = share(arm.conc.reinforce, arm.conc.alloc),
    rbb = share(base.conc.reinforce, base.conc.alloc);
  if (arm.conc.alloc < P.minAlloc || base.conc.alloc < P.minAlloc)
    add(
      'P3',
      'conc.RA',
      "Sol's R/A (reinforcing a bad main effort per allocation decision)",
      'hard',
      PENDING,
      'allocation decisions ' +
        arm.conc.alloc +
        ' / baseline ' +
        base.conc.alloc +
        ' (needs ' +
        P.minAlloc +
        ')'
    );
  else {
    var lim = ctx.respawn === 'on' ? P.raOn * rbb : rbb;
    add(
      'P3',
      'conc.RA',
      "Sol's R/A: arm rate <= " + (ctx.respawn === 'on' ? P.raOn + ' x ' : '') + 'baseline rate',
      'hard',
      ra <= lim + 1e-9 ? PASS : FAIL,
      arm.conc.reinforce +
        '/' +
        arm.conc.alloc +
        ' = ' +
        ra.toFixed(3) +
        ' vs baseline ' +
        base.conc.reinforce +
        '/' +
        base.conc.alloc +
        ' = ' +
        rbb.toFixed(3)
    );
  }
  if (!flagOn('distressRelief'))
    add(
      'P3',
      'conc.relief',
      'reliefs sent into a stalled or culminated axis with C < 2.0: none',
      'hard',
      PENDING,
      'slice distressRelief not in this arm'
    );
  else if (!arm.conc.reliefs)
    add(
      'P3',
      'conc.relief',
      'reliefs sent into a stalled or culminated axis with C < 2.0: none',
      'hard',
      PENDING,
      'flag on but no "relief" trace with C= and stalled=/culminated= (the contract)'
    );
  else
    le(
      'P3',
      'conc.relief',
      'reliefs sent into a stalled or culminated axis with C < 2.0: none',
      'hard',
      arm.conc.reliefIntoBad,
      0,
      'reliefs',
      arm.conc.reliefs
    );

  // P3, G2: reliefs that arrive, the pull-backs and holds the general makes
  if (!flagOn('distressRelief'))
    add(
      'P3',
      'conc.reliefArrive',
      'reliefs sent arrive (within 40 m of the squad, before it is destroyed): >= ' +
        Math.round(P.reliefArrive * 100) +
        '%',
      'hard',
      PENDING,
      'slice distressRelief not in this arm'
    );
  else if (!arm.conc.reliefs)
    add(
      'P3',
      'conc.reliefArrive',
      'reliefs sent arrive (within 40 m of the squad, before it is destroyed): >= ' +
        Math.round(P.reliefArrive * 100) +
        '%',
      'hard',
      PENDING,
      'no relief sent in this set (pull-backs ' +
        arm.conc.pullBacks +
        ', holds ' +
        arm.conc.holds +
        '): no denominator, so not a pass'
    );
  else
    add(
      'P3',
      'conc.reliefArrive',
      'reliefs sent arrive (within 40 m of the squad, before it is destroyed): >= ' +
        Math.round(P.reliefArrive * 100) +
        '%',
      'hard',
      arm.conc.reliefArrived >= P.reliefArrive * arm.conc.reliefs - 1e-9 ? PASS : FAIL,
      arm.conc.reliefArrived + ' of ' + arm.conc.reliefs + ' arrived'
    );

  // P4
  var lm = share(arm.timing.latencies.filter(x => x <= P.latencyS).length, arm.timing.stallsLong),
    lb = share(base.timing.latencies.filter(x => x <= P.latencyS).length, base.timing.stallsLong);
  if (!arm.timing.stallsLong)
    add(
      'P4',
      'time.latency',
      'long stalls the general marks culminated within ' +
        P.latencyS +
        ' s of their start: not below baseline',
      'hard',
      PENDING,
      'no long stalls'
    );
  else
    add(
      'P4',
      'time.latency',
      'long stalls the general marks culminated within ' +
        P.latencyS +
        ' s of their start: not below baseline',
      'hard',
      lm >= (lb || 0) - 1e-9 ? PASS : FAIL,
      (lm * 100).toFixed(0) +
        '% (' +
        arm.timing.latencies.filter(x => x <= P.latencyS).length +
        '/' +
        arm.timing.stallsLong +
        '), median ' +
        median(arm.timing.latencies) +
        ' s; baseline ' +
        (lb == null ? 'n/a' : (lb * 100).toFixed(0) + '%') +
        ', median ' +
        median(base.timing.latencies) +
        ' s'
    );
  var rel = arm.timing.release;
  if (!flagOn('axisLedger'))
    add(
      'P4',
      'time.release',
      'reserve releases: illegal 0/N (legal: exploit, plug)',
      'hard',
      PENDING,
      'slice axisLedger not in this arm (' + rel.illegal + '/' + rel.n + ' illegal as it stands)'
    );
  else
    add(
      'P4',
      'time.release',
      'reserve releases: illegal 0/N (legal: exploit, plug)',
      'hard',
      rel.illegal === 0 ? PASS : FAIL,
      rel.illegal +
        '/' +
        rel.n +
        ' illegal (backstop ' +
        rel.backstop +
        ', held up ' +
        rel.heldUp +
        ', below 60% ' +
        rel.below60 +
        ', unnamed plug "enemy at X" ' +
        rel.unnamedPlug +
        ', counterattack ' +
        rel.counter +
        ', other ' +
        rel.other +
        ')'
    );
  le(
    'P4',
    'time.untraced',
    'reversals A to B to A inside 90 s without a trace: none',
    'hard',
    arm.timing.untracedReversals,
    0,
    'reversals',
    1
  );
  le(
    'P4',
    'time.dwell',
    'ledger breaks inside the 60 s dwell: none',
    'hard',
    arm.timing.dwellBreaks,
    0,
    'breaks',
    1
  );
  le(
    'P4',
    'time.flips',
    'A to B to A inside 90 s: baseline + ' + P.flipAdd,
    'hard',
    arm.timing.reversals,
    base.timing.reversals + P.flipAdd,
    'flips',
    1
  );

  // P5: Sol's E, D, L against the baseline (hard: E <= 1.2, D <= 1.1, L <= 1.0)
  var E = share(arm.preserve.longEpisodes, arm.preserve.episodes),
    Eb = share(base.preserve.longEpisodes, base.preserve.episodes),
    D = share(arm.preserve.badWindows, arm.preserve.axisWindows),
    Db = share(base.preserve.badWindows, base.preserve.axisWindows),
    L = share(arm.preserve.lostLong * 100, arm.preserve.manMinLong),
    Lb = share(base.preserve.lostLong * 100, base.preserve.manMinLong);
  [
    ['E', E, Eb, P.E],
    ['D', D, Db, P.D],
    ['L', L, Lb, P.L]
  ].forEach(function (x) {
    if (x[1] == null || !x[2])
      add(
        'P5',
        'preserve.' + x[0],
        'Sol ' + x[0] + ': candidate / baseline <= ' + x[3],
        'hard',
        PENDING,
        'no denominator (baseline ' + x[2] + ')'
      );
    else
      add(
        'P5',
        'preserve.' + x[0],
        'Sol ' + x[0] + ': candidate / baseline <= ' + x[3],
        'hard',
        x[1] / x[2] <= x[3] + 1e-9 ? PASS : FAIL,
        x[1].toFixed(3) + ' / ' + x[2].toFixed(3) + ' = ' + (x[1] / x[2]).toFixed(2)
      );
  });
  le(
    'P5',
    'preserve.captures',
    'objectives captured >= ' + P.captures + ' x baseline',
    'hard',
    -arm.momentum.captures,
    -Math.ceil(P.captures * base.momentum.captures - 1e-9),
    'captures',
    base.momentum.captures
  );
  // Opus's relief bars (8053625191), when the arm is the relief slice
  var d = arm.distress,
    db = base.distress;
  var rr = key => (d.by[key] ? d.by[key].destroyed : 0);
  if (!flagOn('distressRelief')) {
    [
      'rule 2: distress episodes with no answer <= ' + Math.round(P.reliefNothing * 100) + '%',
      'rule 3: overrun with no route, destroyed <= 1/2 baseline',
      'rule 4: overrun with a route, destroyed <= ' + P.reliefOverrunRoute,
      'rule 5: men lost in the 90 s after distress <= ' + P.reliefLost + ' x baseline'
    ].forEach((n, i) =>
      add(
        'P5',
        'relief.' + (i + 2),
        'relief ' + n,
        'hard',
        PENDING,
        'slice distressRelief not in this arm; as it stands: ' +
          d.episodes +
          ' episodes, nothing ' +
          d.nothing +
          ', lost ' +
          d.lost90
      )
    );
  } else {
    le(
      'P5',
      'relief.2',
      'relief rule 2: distress episodes with no answer <= ' + Math.round(P.reliefNothing * 100) + '%',
      'hard',
      share(d.nothing, d.episodes),
      P.reliefNothing,
      'episodes',
      d.episodes
    );
    le(
      'P5',
      'relief.3',
      'relief rule 3: overrun with no route, destroyed <= 1/2 baseline',
      'hard',
      rr('overrun, no route'),
      Math.floor((db.by['overrun, no route'] ? db.by['overrun, no route'].destroyed : 0) / 2),
      'episodes',
      db.episodes
    );
    le(
      'P5',
      'relief.4',
      'relief rule 4: overrun with a route, destroyed <= ' + P.reliefOverrunRoute,
      'hard',
      rr('overrun, route out'),
      P.reliefOverrunRoute,
      'episodes',
      d.episodes
    );
    le(
      'P5',
      'relief.5',
      'relief rule 5: men lost in the 90 s after distress <= ' + P.reliefLost + ' x baseline',
      'hard',
      d.lost90,
      Math.floor(P.reliefLost * db.lost90),
      'men',
      db.episodes
    );
  }

  // P5, the cost of time: all-axis long-stall minutes (Sol's T) and what a shift gains
  var T = share(arm.preserve.longMin, arm.preserve.battleMin),
    Tb = share(base.preserve.longMin, base.preserve.battleMin);
  if (T == null || !Tb)
    add(
      'P5',
      'preserve.T',
      'Sol T: all-axis long-stall minutes per battle-minute, arm / baseline <= ' + P.T,
      'hard',
      PENDING,
      'no baseline long-stall minutes'
    );
  else
    add(
      'P5',
      'preserve.T',
      'Sol T: all-axis long-stall minutes per battle-minute, arm / baseline <= ' + P.T,
      'hard',
      T / Tb <= P.T + 1e-9 ? PASS : FAIL,
      T.toFixed(4) + ' / ' + Tb.toFixed(4) + ' = ' + (T / Tb).toFixed(2)
    );
  var sh0 = arm.shifts;
  if (sh0.observable < P.minShifts)
    add(
      'P2',
      'prod.shift',
      'shifts that gain 15 m or take the objective within 150 s: >= ' +
        Math.round(P.shiftProductive * 100) +
        '% (one per shift)',
      'hard',
      PENDING,
      sh0.observable +
        ' observable shifts of ' +
        sh0.shifts +
        ' (needs ' +
        P.minShifts +
        '; the sparse rule pools respawn off and on); productive ' +
        sh0.productive
    );
  else
    add(
      'P2',
      'prod.shift',
      'shifts that gain 15 m or take the objective within 150 s: >= ' +
        Math.round(P.shiftProductive * 100) +
        '% (one per shift)',
      'hard',
      sh0.productive >= P.shiftProductive * sh0.observable - 1e-9 ? PASS : FAIL,
      sh0.productive +
        ' of ' +
        sh0.observable +
        ' observable shifts (' +
        sh0.shifts +
        ' in all, ' +
        sh0.toDefence +
        ' to defence)'
    );

  // G2, Ivan's distress doctrine (8055789521): the squad goes defensive, observes, keeps reporting; men on foot are slow
  var pa = arm.posture,
    pb = base.posture;
  var postureRule = (id, name, cls, f) => {
    if (pa.episodes < P.minEpisodes || pb.episodes < P.minEpisodes)
      return add(
        'P5',
        id,
        name,
        cls,
        PENDING,
        'distress episodes with 60 s to watch: ' +
          pa.episodes +
          ' (baseline ' +
          pb.episodes +
          '), needs ' +
          P.minEpisodes
      );
    var r = f();
    add('P5', id, name, cls, r[0] ? PASS : FAIL, r[1]);
  };
  var f2 = x => (x == null ? 'n/a' : x.toFixed(3));
  postureRule(
    'posture.report',
    'a squad in distress keeps reporting: report at most 15 s old in >= ' +
      Math.round(P.reportFresh * 100) +
      '% of samples',
    'hard',
    function () {
      var v = share(pa.reportFresh, pa.reportSamples);
      return [
        v != null && v >= P.reportFresh,
        pa.reportFresh +
          '/' +
          pa.reportSamples +
          ' = ' +
          f2(v) +
          ' (baseline ' +
          f2(share(pb.reportFresh, pb.reportSamples)) +
          ')'
      ];
    }
  );
  postureRule(
    'posture.attack',
    'share of its men attacking (advance, bound, clear) in the 60 s after distress: not above baseline + ' +
      P.postureSlack,
    'advisory',
    function () {
      var v = share(pa.attackSamples, pa.manSamples),
        b = share(pb.attackSamples, pb.manSamples);
      return [v <= b + P.postureSlack + 1e-9, f2(v) + ' vs baseline ' + f2(b)];
    }
  );
  postureRule(
    'posture.shelter',
    'share of its men sheltered: not below baseline - ' + P.shelterSlack,
    'advisory',
    function () {
      var v = share(pa.shelteredSamples, pa.manSamples),
        b = share(pb.shelteredSamples, pb.manSamples);
      return [v >= b - P.shelterSlack - 1e-9, f2(v) + ' vs baseline ' + f2(b)];
    }
  );
  postureRule(
    'posture.close',
    'squads that close 5 m or more on their contact in 60 s: not above baseline',
    'advisory',
    function () {
      var v = share(pa.closed, pa.episodes),
        b = share(pb.closed, pb.episodes);
      return [
        v <= b + 1e-9,
        pa.closed +
          '/' +
          pa.episodes +
          ' vs baseline ' +
          pb.closed +
          '/' +
          pb.episodes +
          ', mean change ' +
          f2(pa.closeMetres / pa.episodes) +
          ' m'
      ];
    }
  );
  postureRule(
    'posture.fire',
    'rounds fired per man-minute (observe, do not engage; soldiers keep self-defence): not above baseline',
    'advisory',
    function () {
      var v = share(pa.rounds, pa.manMin),
        b = share(pb.rounds, pb.manMin);
      return [v <= b + 1e-9, f2(v) + ' vs baseline ' + f2(b)];
    }
  );
  var ratios = arm.conc.arriveClaimed
    .map((c, i) => (c > 0 ? arm.conc.arriveActual[i] / c : null))
    .filter(x => x != null);
  var foot = speedMedian(arm.mobility.speedHist);
  if (!ratios.length)
    add(
      'P5',
      'mobility.claim',
      'a relief arrives in the time it claimed: median actual / claimed <= ' + P.arriveRatio,
      'hard',
      PENDING,
      'no relief arrived in this set; men really move at a median ' + foot + ' m/s on foot'
    );
  else
    add(
      'P5',
      'mobility.claim',
      'a relief arrives in the time it claimed: median actual / claimed <= ' + P.arriveRatio,
      'hard',
      median(ratios) <= P.arriveRatio + 1e-9 ? PASS : FAIL,
      'median ' +
        f2(median(ratios)) +
        ' over ' +
        ratios.length +
        ' reliefs; men really move at a median ' +
        foot +
        ' m/s on foot'
    );
  var ch = share(arm.mobility.orderChanges, arm.mobility.squadBattles),
    chb = share(base.mobility.orderChanges, base.mobility.squadBattles);
  if (ch == null || chb == null)
    add(
      'P1',
      'autonomy.churn',
      'order changes per squad per battle: not above baseline + ' +
        P.churnAdd +
        ' (a rise is for Ivan to call)',
      'advisory',
      PENDING,
      'no squads'
    );
  else
    add(
      'P1',
      'autonomy.churn',
      'order changes per squad per battle: not above baseline + ' +
        P.churnAdd +
        ' (a rise is for Ivan to call)',
      'advisory',
      ch <= chb + P.churnAdd + 1e-9 ? PASS : FAIL,
      f2(ch) + ' vs baseline ' + f2(chb)
    );

  // P6
  var sh = mean(arm.terrain.sheltered),
    sb = mean(base.terrain.sheltered);
  if (sh == null || sb == null)
    add(
      'P6',
      'terrain.sheltered',
      'sheltered share of men in contact: not below baseline - ' + P.shelterSlack,
      'advisory',
      PENDING,
      'no rates'
    );
  else
    add(
      'P6',
      'terrain.sheltered',
      'sheltered share of men in contact: not below baseline - ' + P.shelterSlack,
      'advisory',
      sh >= sb - P.shelterSlack ? PASS : FAIL,
      sh.toFixed(3) + ' vs baseline ' + sb.toFixed(3)
    );
  add(
    'P6',
    'terrain.term',
    'the plan scorer has a cover/terrain term',
    'advisory',
    arm.terrain.coverTerm ? PASS : PENDING,
    arm.terrain.coverTerm ? 'term present' : 'no such term in the scorer (slice not landed)'
  );

  // P7
  var mo = arm.morale;
  add(
    'P7',
    'morale.cited',
    'a decision cites stress or morale',
    'advisory',
    mo.stressCited ? PASS : PENDING,
    mo.stressCited +
      ' decisions cite it; at stress >= 0.8 the general acts on ' +
      mo.highStressActed +
      '/' +
      mo.highStressEpisodes +
      ' squads in 30 s (baseline ' +
      base.morale.highStressActed +
      '/' +
      base.morale.highStressEpisodes +
      ')'
  );

  // P8
  var lg = arm.logistics,
    lgb = base.logistics;
  if (!lg.arrivals)
    add(
      'P8',
      'logistics.assign',
      'every fresh squad gets an assault order',
      'advisory',
      PENDING,
      'no arrivals (respawn off or none paid)'
    );
  else
    add(
      'P8',
      'logistics.assign',
      'every fresh squad gets an assault order: unassigned not above baseline',
      'advisory',
      lg.unassigned <= lgb.unassigned ? PASS : FAIL,
      lg.unassigned +
        '/' +
        lg.arrivals +
        ' unassigned (baseline ' +
        lgb.unassigned +
        '/' +
        lgb.arrivals +
        '), median to first assault order ' +
        median(lg.toAssault) +
        ' s, to contact ' +
        median(lg.toContact) +
        ' s, pool left ' +
        lg.poolEnd
    );

  // P9, P10
  add(
    'P9',
    'feint.todo',
    'a fixing attack pins the enemy while the main effort shifts',
    'advisory',
    PENDING,
    'no slice; will measure enemy men moved off the shifted axis while the fixing squads hold'
  );
  add(
    'P10',
    'siege.todo',
    'strongpoints are bypassed or contained unless decisive',
    'advisory',
    PENDING,
    'no slice; will measure the share of assault effort on a strongpoint objective that was not the focus'
  );
  R.forEach(function (r) {
    r.slice = sliceOf(r.id);
  });
  return R;
}

/* The slice a rule belongs to (Sol's sequence, 8053780244): G1 knowledge and tempo substrate first, then G2 relief, then the rest. */
function sliceOf(id) {
  if (/^(relief\.|conc\.relief|posture\.|mobility\.)/.test(id)) return 'G2';
  if (/^autonomy\./.test(id)) return 'G1';
  if (/^(know\.|reset\.|time\.|preserve\.)/.test(id)) return 'G1';
  if (/^terrain\./.test(id)) return 'G3';
  if (/^(strength\.|conc\.|prod\.)/.test(id)) return 'G4';
  if (/^siege\./.test(id)) return 'G5';
  if (/^morale\./.test(id)) return 'G6';
  if (/^logistics\./.test(id)) return 'G7';
  if (/^feint\./.test(id)) return 'G8';
  return 'G0';
}

module.exports = {
  MAIN_SHARE,
  supportMissions,
  SUPPORT_REASONS,
  observer,
  record,
  analyse,
  aggregate,
  rules,
  staticScan,
  isAttacking,
  sliceOf,
  shifts,
  displacements,
  resetLeaks,
  leaksOf,
  know,
  strength,
  concentration,
  timing,
  preserve,
  distress,
  posture,
  g2,
  g2Events,
  withdrawals,
  pullback,
  consolidation,
  casualties,
  mobility,
  speedMedian,
  terrain,
  morale,
  logistics,
  ALLOWED_RT,
  ALLOWED_F,
  ALLOWED_I,
  PASS,
  FAIL,
  PENDING,
  median,
  ageP95,
  LEGAL_RELEASE,
  AGE_EDGES
};

if (require.main === module) require('./principles-census-cli.js').main(module.exports);
