#!/usr/bin/env node
/* Observe-only: classify every man the strict stuck audit counts (the PR #905
 * Fix 4 definitions, as braid-stuck-audit.js applies them) by what happened
 * in his first failing 8 s window, so that genuine stalls can be told from
 * reversals and detours with evidence.
 *
 *   stall    he barely moved (under 2 m of travel) though he meant to move
 *   flip     he went back and forth between the same two goals or actions
 *            three times or more: a decision that cannot settle
 *   react    one reversal, within 1.5 s of an event that explains it: shot
 *            at, his nerve went, first contact, a grenade, a casualty, a new
 *            task from his squad
 *   detour   one action and one goal (within 3 m) all along: the way there
 *            went round and came back past where he was
 *   other    none of these
 *
 * The window and the stuck/frozen tests are the audit's (8 s sliding, a hold,
 * going down or death restarts it; goal over 3 m; net under 1 m; frozen under
 * 0.4 m with a reachable goal). Its stuck and frozen counts are printed for
 * comparison with braid-stuck-audit.js.
 *
 *   node scripts/probes/braid-stuck-classify.js [--seconds 600] [--case id] [--seed n] [--json]
 */
'use strict';

var path = require('path');
var root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
var World = require(path.join(root, 'braid', 'world.js'));

var args = process.argv.slice(2);
function value(name, fallback) {
  var at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] != null ? args[at + 1] : fallback;
}
var duration = +value('seconds', 600),
  only = value('case', ''),
  seedOver = value('seed', ''),
  json = args.indexOf('--json') >= 0;

var CASES = [
  ['countryside-1', { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 }],
  ['countryside-7', { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }],
  ['countryside-11', { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }],
  ['countryside-42', { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }],
  ['meeting-3', { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }],
  ['meeting-7', { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 }],
  ['defense-7-5v5', { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }],
  ['village-7-3v3', { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 }],
  ['strongpoint-7-3v3', { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 }],
  ['trench-7-2v2', { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 }],
  ['duel-7-1v1', { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }],
  ['open-cover-7-1v1', { scenario: 'open-cover', seed: 7, squads: 1, enemySquads: 1 }],
  ['cutoff-7-1v2', { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }]
];
var WINDOW = 8,
  EPS = 1e-6;

/* Reachability as the audit labels it (the world's 1 m grid, 0.9 m
   clearance, doors joined). */
function reachability(battle) {
  var T = battle.terrain,
    NAV = Math.ceil(battle.size),
    blocked = null,
    label = null,
    queue = null,
    parent = [0],
    next = 1;
  function cellBlocked(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= NAV || cz >= NAV) return true;
    var i = cz * NAV + cx,
      v = blocked[i];
    if (v < 0) {
      v = T.free(cx + 0.5, cz + 0.5, 0.9) ? 0 : 1;
      blocked[i] = v;
    }
    return v === 1;
  }
  function nearestOpen(cx, cz, r) {
    if (!cellBlocked(cx, cz)) return cz * NAV + cx;
    for (var d = 1; d <= r; d++)
      for (var dz = -d; dz <= d; dz++)
        for (var dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
          if (!cellBlocked(cx + dx, cz + dz)) return (cz + dz) * NAV + cx + dx;
        }
    return -1;
  }
  function find(a) {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  }
  function labelOf(cell) {
    if (label[cell]) return find(label[cell]);
    var id = next++,
      head = 0,
      tail = 0;
    parent[id] = id;
    label[cell] = id;
    queue[tail++] = cell;
    while (head < tail) {
      var c = queue[head++],
        cx = c % NAV,
        cz = (c / NAV) | 0;
      for (var n = 0; n < 4; n++) {
        var nx = cx + (n === 0 ? 1 : n === 1 ? -1 : 0),
          nz = cz + (n === 2 ? 1 : n === 3 ? -1 : 0);
        if (cellBlocked(nx, nz)) continue;
        var ni = nz * NAV + nx;
        if (label[ni]) continue;
        label[ni] = id;
        queue[tail++] = ni;
      }
    }
    return id;
  }
  function init() {
    blocked = new Int8Array(NAV * NAV).fill(-1);
    label = new Int32Array(NAV * NAV);
    queue = new Int32Array(NAV * NAV);
    battle.covers.forEach(function (f) {
      if (f.type !== 'building' || !f.doors) return;
      f.doors.forEach(function (d) {
        var a = nearestOpen(Math.floor(d.ox), Math.floor(d.oz), 3),
          b = nearestOpen(Math.floor(d.ix), Math.floor(d.iz), 3);
        if (a < 0 || b < 0) return;
        var la = labelOf(a),
          lb = labelOf(b);
        if (la !== lb) parent[lb] = la;
      });
    });
  }
  return function (body, goal) {
    if (!T.segmentBlocked(body.x, body.z, goal.x, goal.z, 0.55)) return true;
    if (!blocked) init();
    var s = nearestOpen(Math.floor(body.x), Math.floor(body.z), 4),
      g = nearestOpen(Math.floor(goal.x), Math.floor(goal.z), 8);
    return s >= 0 && g >= 0 && labelOf(s) === labelOf(g);
  };
}

function goalOf(battle, body, intent) {
  var r = battle.rt.goalResults[body.idx];
  if (r && r.requestedX === intent.x && r.requestedZ === intent.z) {
    if (r.status === 'rejected') return { x: intent.x, z: intent.z, status: 'rejected' };
    if (r.status === 'accepted') return { x: r.x, z: r.z, status: 'accepted' };
  }
  return { x: intent.x, z: intent.z, status: 'requested' };
}

// Count switches between members of the sequence that return to an earlier value.
function returns(seq) {
  var n = 0;
  for (var k = 2; k < seq.length; k++) if (seq[k] === seq[k - 2] && seq[k] !== seq[k - 1]) n++;
  return n;
}

function classify(win, ev) {
  var gross = 0,
    acts = [],
    goals = [],
    clusters = [];
  for (var k = 1; k < win.length; k++) gross += Math.hypot(win[k].x - win[k - 1].x, win[k].z - win[k - 1].z);
  win.forEach(function (s) {
    if (!acts.length || acts[acts.length - 1] !== s.action) acts.push(s.action);
    var ci = -1;
    for (var q = 0; q < clusters.length && ci < 0; q++)
      if (Math.hypot(clusters[q].x - s.gx, clusters[q].z - s.gz) < 3) ci = q;
    if (ci < 0) {
      clusters.push({ x: s.gx, z: s.gz });
      ci = clusters.length - 1;
    }
    if (!goals.length || goals[goals.length - 1] !== ci) goals.push(ci);
  });
  if (gross < 2) return { kind: 'stall', gross: gross, acts: acts, goals: clusters.length };
  if (returns(goals) >= 1 && goals.length >= 4)
    return { kind: 'flip', gross: gross, acts: acts, goals: clusters.length };
  if (returns(acts) >= 1 && acts.length >= 4)
    return { kind: 'flip', gross: gross, acts: acts, goals: clusters.length };
  if (acts.length === 1 && clusters.length === 1)
    return { kind: 'detour', gross: gross, acts: acts, goals: 1 };
  // The first change of goal or action: what happened around it?
  var t0 = null;
  for (var j = 1; j < win.length && t0 === null; j++)
    if (
      win[j].action !== win[j - 1].action ||
      Math.hypot(win[j].gx - win[j - 1].gx, win[j].gz - win[j - 1].gz) >= 3
    )
      t0 = win[j].t;
  var why = null;
  if (t0 !== null)
    for (var e = 0; e < ev.length && !why; e++) if (Math.abs(ev[e].t - t0) <= 1.5) why = ev[e].what;
  return { kind: why ? 'react' : 'other', why: why, gross: gross, acts: acts, goals: clusters.length };
}

function runCase(label, options) {
  var opts = Object.assign({ duration: duration }, options);
  if (seedOver) opts.seed = +seedOver;
  var battle = World.createBattle(opts),
    rt = battle.rt,
    reach = reachability(battle),
    men = Object.create(null),
    out = { stuck: new Set(), frozen: new Set(), records: [] },
    seen = Object.create(null);
  function events(m) {
    return m.events || (m.events = []);
  }
  while (!battle.ended) {
    battle.step();
    var t = battle.time;
    for (var k = 0; k < battle.order.length; k++) {
      var body = battle.bodies[battle.order[k]],
        i = body.idx,
        intent = body.alive && !body.downed ? rt.intent(i) : null,
        m = men[body.id] || (men[body.id] = { samples: [], ev: [], prev: null });
      // Events, kept 10 s whether or not he is moving.
      if (body.alive && !body.downed) {
        var p = m.prev,
          tk = rt.tasks[i],
          now = {
            uf: rt.i.underFire[i],
            contact: rt.isContact ? rt.isContact(i) : 0,
            action: rt.actionName[i],
            task: tk ? tk.roleCode + ':' + Math.round(tk.x) + ',' + Math.round(tk.z) : '',
            cas: rt.i.casSub[i]
          };
        if (p) {
          if (now.uf && !p.uf) m.ev.push({ t: t, what: 'shot at' });
          if (now.action === 'break' && p.action !== 'break') m.ev.push({ t: t, what: 'nerve' });
          if (now.contact && !p.contact) m.ev.push({ t: t, what: 'contact' });
          if (now.action === 'grenade' && p.action !== 'grenade') m.ev.push({ t: t, what: 'grenade' });
          if (now.cas !== p.cas && now.cas >= 0) m.ev.push({ t: t, what: 'casualty' });
          if (now.task !== p.task) m.ev.push({ t: t, what: 'new task' });
        }
        m.prev = now;
        while (m.ev.length && t - m.ev[0].t > 10) m.ev.shift();
      }
      if (!intent || !intent.move) {
        m.samples = [];
        continue;
      }
      var goal = goalOf(battle, body, intent);
      m.samples.push({ t: t, x: body.x, z: body.z, gx: goal.x, gz: goal.z, action: intent.action });
      while (m.samples.length > 1 && m.samples[1].t <= t - WINDOW + EPS) m.samples.shift();
      var first = m.samples[0];
      if (t - first.t < WINDOW - EPS) continue;
      if (Math.hypot(goal.x - body.x, goal.z - body.z) <= 3) continue;
      var net = Math.hypot(body.x - first.x, body.z - first.z);
      if (net >= 1) continue;
      out.stuck.add(body.id);
      var frozen = net < 0.4 && goal.status !== 'rejected' && reach(body, goal);
      if (frozen) out.frozen.add(body.id);
      if (seen[body.id]) continue;
      seen[body.id] = true;
      var c = classify(m.samples, m.ev);
      out.records.push({
        id: body.id,
        t: +t.toFixed(1),
        kind: c.kind,
        why: c.why || null,
        frozen: frozen,
        gross: +c.gross.toFixed(1),
        acts: c.acts.join('>'),
        goals: c.goals
      });
    }
  }
  var byKind = Object.create(null);
  out.records.forEach(function (r) {
    var key = r.kind + (r.why ? ' (' + r.why + ')' : '');
    byKind[key] = (byKind[key] || 0) + 1;
  });
  return {
    label: label,
    stuck: out.stuck.size,
    frozen: out.frozen.size,
    byKind: byKind,
    records: out.records
  };
}

var results = CASES.filter(function (c) {
  return !only || c[0] === only;
}).map(function (c) {
  return runCase(c[0], c[1]);
});
if (json) console.log(JSON.stringify({ duration: duration, results: results }, null, 1));
else
  results.forEach(function (r) {
    console.log(r.label.padEnd(20), (r.stuck + '/' + r.frozen).padEnd(7), JSON.stringify(r.byKind));
  });
