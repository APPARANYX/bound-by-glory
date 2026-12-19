#!/usr/bin/env node
/* Observe-only: trace men the strict stuck audit counts, tick by tick, round
 * their first failing 8 s window, and name the code that set each movement
 * intent (the tactics.js function and line that called rt.move or rt.hold).
 *
 * Sample (reproducible): from saved braid-stuck-audit.js --json runs, one man
 * at a time from each battle in the audit's order (countryside 1, 7, 11, 42,
 * meeting 3, 7, defense, village, strongpoint, trench, duel, open-cover,
 * cutoff), round and round, each battle's men in the order: frozen records
 * first, then stuck, each by time; a man is taken once. Until N men.
 *
 * Observe-only: the probe reads the man's context (Tactics.context) every
 * tick, and context writes his contact memory (f.contactAt); the probe puts
 * it back. --verify reruns the battle untraced and checks the traced man's
 * per-tick position and every body's end state are identical.
 *
 *   node scripts/probes/braid-stuck-trace.js --sample <dir> [--n 20] [--verify]
 *   node scripts/probes/braid-stuck-trace.js --case <id> --id <man> --t <s> [--before 12] [--after 6] [--json] [--verify]
 */
'use strict';

var path = require('path'),
  fs = require('fs');
var root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
var args = process.argv.slice(2);
function value(name, fallback) {
  var at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] != null ? args[at + 1] : fallback;
}
var ORDER = [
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

function sample(dir, n) {
  var queues = ORDER.map(function (o) {
    var file = path.join(dir, o[0] + '.json');
    if (!fs.existsSync(file)) return { label: o[0], men: [] };
    var fails = JSON.parse(fs.readFileSync(file)).results[0].failures.slice();
    fails.sort(function (a, b) {
      return (a.kind === 'frozen' ? 0 : 1) - (b.kind === 'frozen' ? 0 : 1) || a.time - b.time;
    });
    var seen = Object.create(null),
      men = [];
    fails.forEach(function (f) {
      if (seen[f.id]) return;
      seen[f.id] = true;
      men.push(f);
    });
    return { label: o[0], men: men };
  });
  var out = [];
  for (var round = 0; out.length < n; round++) {
    var any = false;
    for (var q = 0; q < queues.length && out.length < n; q++) {
      var m = queues[q].men[round];
      if (!m) continue;
      any = true;
      out.push({
        battle: queues[q].label,
        id: m.id,
        t: m.time,
        kind: m.kind,
        action: m.action,
        mode: m.mode
      });
    }
    if (!any) break;
  }
  return out;
}

function caseOpts(label) {
  var opts = null;
  ORDER.forEach(function (o) {
    if (o[0] === label) opts = o[1];
  });
  if (!opts) throw new Error('unknown case ' + label);
  return opts;
}
// Every body's position, hit points and action, exactly: the battle's state for --verify.
function stateKey(b) {
  return b.order
    .map(function (id) {
      var m = b.bodies[id];
      return id + ':' + m.x + ',' + m.z + ',' + m.hp + ',' + (m.alive ? b.rt.actionName[m.idx] : 'dead');
    })
    .join(';');
}
// The same battle untraced, to the trace's end: the man's per-tick position from t0, and the end state.
function untraced(label, id, t0, t1) {
  var World = require(path.join(root, 'braid', 'world.js'));
  var b = World.createBattle(Object.assign({ duration: 600 }, caseOpts(label))),
    m = b.bodies[id],
    pos = [];
  while (!b.ended && b.time < t1) {
    b.step();
    if (b.time >= t0) pos.push(m.x + ',' + m.z);
  }
  return { pos: pos, end: stateKey(b) };
}
function verify(tr) {
  var u = untraced(tr.battle, tr.id, tr.t0, tr.t1);
  var n = Math.min(u.pos.length, tr.pos.length),
    k = 0;
  while (k < n && u.pos[k] === tr.pos[k]) k++;
  var same = k === n && u.pos.length === tr.pos.length && u.end === tr.end;
  return {
    ok: same,
    ticks: n,
    firstDiff: k < n ? tr.rows[k].t : null,
    endSame: u.end === tr.end
  };
}

function trace(label, id, tFail, before, after) {
  var World = require(path.join(root, 'braid', 'world.js'));
  var b = World.createBattle(Object.assign({ duration: 600 }, caseOpts(label))),
    rt = b.rt,
    m = b.bodies[id];
  if (!m) throw new Error('no man ' + id);
  var i = m.idx,
    site = null,
    t0 = tFail - before,
    t1 = tFail + after;
  /* The tactics.js frames that led to the call, innermost first, helpers
     (moveTo, goToSpot) shown with the branch that called them: e.g.
     "moveTo:1178<run:1927". */
  function caller() {
    var st = new Error().stack.split('\n'),
      out = [];
    for (var k = 2; k < st.length && out.length < 3; k++) {
      var mm = st[k].match(/at (?:(\S+) )?\(?.*tactics\.js:(\d+):\d+\)?/);
      if (mm) {
        out.push((mm[1] || 'anon').replace(/^Object\./, '') + ':' + mm[2]);
        if (!/^(moveTo|goToSpot|haulToShelter|cornerCheck|useCoverStance):/.test(out[out.length - 1])) break;
      }
    }
    return out.length ? out.join('<') : '?';
  }
  var oMove = rt.move,
    oHold = rt.hold;
  rt.move = function (j) {
    if (j === i && b.time >= t0 - 0.2 && b.time <= t1) site = caller();
    return oMove.apply(this, arguments);
  };
  rt.hold = function (j) {
    if (j === i && b.time >= t0 - 0.2 && b.time <= t1) site = 'hold@' + caller();
    return oHold.apply(this, arguments);
  };
  var rows = [],
    pos = [],
    travel = 0,
    px = null,
    pz = null;
  // Tactics.context writes his contact memory; read it and put it back.
  function look() {
    var keep = rt.f.contactAt[i],
      c = rt.tactics.context(rt, i);
    rt.f.contactAt[i] = keep;
    return c;
  }
  while (!b.ended && b.time < t1) {
    b.step();
    if (b.time < t0) continue;
    pos.push(m.x + ',' + m.z);
    if (px !== null) travel += Math.hypot(m.x - px, m.z - pz);
    px = m.x;
    pz = m.z;
    var it = m.alive && !m.downed ? rt.intent(i) : null,
      gr = rt.goalResults[i],
      tk = rt.tasks[i],
      sq = rt.i.parent[i],
      c = m.alive && !m.downed ? look() : null;
    var goal = it && it.move ? { x: it.x, z: it.z } : null;
    if (goal && gr && gr.requestedX === it.x && gr.requestedZ === it.z && gr.status === 'accepted')
      goal = { x: gr.x, z: gr.z, repaired: Math.hypot(gr.x - it.x, gr.z - it.z) > 0.05 };
    if (goal && gr && gr.requestedX === it.x && gr.requestedZ === it.z && gr.status === 'rejected')
      goal.rejected = true;
    rows.push({
      t: +b.time.toFixed(1),
      x: +m.x.toFixed(2),
      z: +m.z.toFixed(2),
      travel: +travel.toFixed(2),
      moving: !!m.moving,
      state: m.downed ? 'down' : m.alive ? rt.actionName[i] : 'dead',
      move: it ? it.move : 0,
      mode: it ? it.mode : '',
      gx: goal ? +goal.x.toFixed(1) : null,
      gz: goal ? +goal.z.toFixed(1) : null,
      gd: goal ? +Math.hypot(goal.x - m.x, goal.z - m.z).toFixed(1) : null,
      repaired: !!(goal && goal.repaired),
      rejected: !!(goal && goal.rejected),
      site: site,
      task: tk
        ? tk.roleCode +
          '@' +
          Math.round(tk.x) +
          ',' +
          Math.round(tk.z) +
          (tk.boundX != null ? ' b' + Math.round(tk.boundX) + ',' + Math.round(tk.boundZ) : '') +
          (tk.rush ? ' rush' : '') +
          (tk.bld != null ? ' bld' + tk.bld : '')
        : '',
      squad: sq >= 0 ? rt.actionName[sq] + (rt.i.boundState[sq] ? ' token' + rt.i.boundTeam[sq] : '') : '',
      team: rt.i.team[i],
      uf: rt.i.underFire[i],
      stress: +rt.f.stress[i].toFixed(2),
      contact: c ? !!c.contact : false,
      threat:
        c && c.threat
          ? c.threat.src + ' d' + Math.round(c.threat.d) + ' age' + (b.time - c.threat.seen).toFixed(1)
          : '',
      cas:
        c && c.casualty
          ? rt.ext[c.casualty.sub] + (c.casualty.downed ? ' down' : '') + ' d' + c.casualty.d.toFixed(1)
          : '',
      nav: m.nav
        ? m.nav.pts.length + ' i' + m.nav.i + (m.nav.leg ? ' leg' : '') + (m.nav.safe ? ' safe' : '')
        : '',
      door: m.rs ? 'stage' + m.rs.stage : '',
      corner: rt.i.cornerId[i],
      spot:
        rt.f.coverSetAt[i] > 0
          ? Math.round(rt.f.coverX[i]) +
            ',' +
            Math.round(rt.f.coverZ[i]) +
            ' k' +
            rt.i.coverKind[i] +
            ' set' +
            rt.f.coverSetAt[i].toFixed(1)
          : ''
    });
    site = null;
  }
  // Segments: runs of ticks with the same state, intent goal (0.5 m), mode and issuing site.
  var segs = [],
    last = null,
    lastSite = null;
  rows.forEach(function (r) {
    if (r.site) lastSite = r.site;
    var key = [
      r.state,
      r.move,
      r.mode,
      r.gx === null ? '' : Math.round(r.gx * 2) / 2 + ',' + Math.round(r.gz * 2) / 2,
      lastSite,
      r.task,
      r.squad
    ].join('|');
    if (!last || last.key !== key) {
      last = { key: key, from: r, to: r, n: 0, movingTicks: 0, site: lastSite };
      segs.push(last);
    }
    last.to = r;
    last.n++;
    if (r.moving) last.movingTicks++;
  });
  var out = { battle: label, id: id, t: tFail, rows: rows, segments: segs };
  // For --verify only (not in the JSON).
  Object.defineProperty(out, 'pos', { value: pos });
  Object.defineProperty(out, 'end', { value: stateKey(b) });
  Object.defineProperty(out, 't0', { value: t0 });
  Object.defineProperty(out, 't1', { value: t1 });
  return out;
}

function show(tr) {
  console.log('== ' + tr.battle + ' ' + tr.id + ' failing window ends ' + tr.t + ' s');
  tr.segments.forEach(function (s) {
    var a = s.from,
      z = s.to;
    console.log(
      '  ' +
        a.t.toFixed(1) +
        '-' +
        z.t.toFixed(1) +
        ' ' +
        a.state +
        (a.move
          ? ' ' +
            a.mode +
            ' -> ' +
            a.gx +
            ',' +
            a.gz +
            ' (' +
            a.gd +
            ' m' +
            (a.repaired ? ', repaired' : '') +
            (a.rejected ? ', REJECTED' : '') +
            ')'
          : ' hold') +
        ' by ' +
        (s.site || '-') +
        ' | pos ' +
        a.x.toFixed(1) +
        ',' +
        a.z.toFixed(1) +
        ' -> ' +
        z.x.toFixed(1) +
        ',' +
        z.z.toFixed(1) +
        ' net ' +
        Math.hypot(z.x - a.x, z.z - a.z).toFixed(1) +
        ' travel ' +
        (z.travel - a.travel).toFixed(1) +
        ' moving ' +
        s.movingTicks +
        '/' +
        s.n +
        ' | task ' +
        a.task +
        ' | squad ' +
        a.squad +
        ' | uf ' +
        a.uf +
        ' stress ' +
        a.stress +
        (a.contact ? ' contact' : '') +
        (a.threat ? ' threat ' + a.threat : '') +
        (a.cas ? ' cas ' + a.cas : '') +
        (a.nav ? ' nav ' + a.nav : '') +
        (a.door ? ' door ' + a.door : '') +
        (a.corner >= 0 ? ' corner ' + a.corner : '') +
        (a.spot ? ' spot ' + a.spot : '')
    );
  });
}

var doVerify = args.indexOf('--verify') >= 0;
function verdict(tr) {
  var v = verify(tr);
  return (
    (v.ok ? 'PASS' : 'FAIL') +
    ' observe-only ' +
    tr.battle +
    ' ' +
    tr.id +
    ': ' +
    v.ticks +
    ' ticks' +
    (v.firstDiff !== null ? ', first difference at ' + v.firstDiff + ' s' : '') +
    (v.endSame ? ', end state identical' : ', END STATE DIFFERS')
  );
}
if (value('sample', '')) {
  var list = sample(value('sample', ''), +value('n', 20)),
    bad = 0;
  list.forEach(function (x, k) {
    console.log(
      k + 1 + '\t' + x.battle + '\t' + x.id + '\t' + x.t + '\t' + x.kind + '\t' + x.action + '/' + x.mode
    );
    if (doVerify) {
      var line = verdict(trace(x.battle, x.id, x.t, +value('before', 12), +value('after', 6)));
      if (line.indexOf('FAIL') === 0) bad++;
      console.log('  ' + line);
    }
  });
  if (doVerify) {
    console.log(bad + ' observe-only failures in ' + list.length + ' traces');
    if (bad) process.exitCode = 1;
  }
} else {
  var tr = trace(
    value('case', ''),
    value('id', ''),
    +value('t', 0),
    +value('before', 12),
    +value('after', 6)
  );
  if (args.indexOf('--json') >= 0) console.log(JSON.stringify(tr));
  else show(tr);
  if (doVerify) {
    var line = verdict(tr);
    console.log(line);
    if (line.indexOf('FAIL') === 0) process.exitCode = 1;
  }
}
