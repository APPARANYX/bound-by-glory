// Classify every stuck/frozen record of an uncapped audit by what happened in its 8 s window, from the
// transition log (census-job.sh output). First match wins:
//   survival  his action changed and a survival action (grenade, break, fallback) is in the window's sequence
//   order     his order changed in the window
//   action    his action changed for another reason
//   entry     clear throughout, with a goal from a room-entry call site
//   none      no change at all
// It also records, at the first transition, the cosine between the goal before and the goal after, seen
// from where he stood (rev < 0 = reversal).
//
//   node transition-census.js <census dir> [out.json]
// CENSUS_ENTRY_LINES lists the soldier-tactics lines of the clear action's entry moves. The default is for
// 861b35a; at ad32358b they were 1455,1471,1476,1485,1488,1506.
'use strict';
var fs = require('fs'),
  path = require('path');
var dir = process.argv[2],
  outFile = process.argv[3] || path.join(dir, 'census.json');
var SURV = { grenade: 1, break: 1, fallback: 1 };
var lines = (process.env.CENSUS_ENTRY_LINES || '1460,1476,1481,1490,1493,1511').split(',').join('|');
var ENTRY = new RegExp('run:(' + lines + ')\\b');
var out = [];
fs.readdirSync(dir)
  .filter(f => f.endsWith('.audit.json'))
  .forEach(f => {
    var k = f.replace('.audit.json', '');
    var a = JSON.parse(fs.readFileSync(path.join(dir, f))).results[0];
    var evs = fs
      .readFileSync(path.join(dir, k + '.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(JSON.parse);
    var by = {};
    evs.forEach(e => (by[e.id] = by[e.id] || []).push(e));
    a.failures.forEach(fl => {
      if (fl.kind === 'crawl') return;
      var E = by[fl.id] || [],
        t1 = fl.time + 0.001,
        t0 = fl.time - 8;
      var acts = E.filter(e => e.e === 'act'),
        tasks = E.filter(e => e.e === 'task'),
        goals = E.filter(e => e.e === 'goal' || e.e === 'hold');
      var a0 = (acts.filter(e => e.t <= t0).pop() || { a: '?' }).a,
        tk0 = tasks.filter(e => e.t <= t0).pop() || { key: 'none', role: -1 };
      var aw = acts.filter(e => e.t > t0 && e.t <= t1),
        tw = tasks.filter(e => e.t > t0 && e.t <= t1),
        gw = goals.filter(e => e.t > t0 && e.t <= t1);
      var seq = [a0].concat(aw.map(e => e.a));
      var surv = seq.some(x => SURV[x]) && aw.length > 0;
      var roleChange = tw.some((e, j) => e.role !== (j ? tw[j - 1].role : tk0.role));
      var entry = seq.every(x => x === 'clear') && gw.some(e => e.s && ENTRY.test(e.s));
      var label = surv ? 'survival' : tw.length ? 'order' : aw.length ? 'action' : entry ? 'entry' : 'none';
      var tc = surv || aw.length ? aw[0] && aw[0].t : tw.length ? tw[0].t : null,
        rev = null;
      if (tc != null) {
        var gb = goals.filter(e => e.e === 'goal' && e.t < tc).pop(),
          ga = goals.filter(e => e.e === 'goal' && e.t >= tc && e.t <= t1)[0];
        if (gb && ga) {
          var px = ga.fx,
            pz = ga.fz,
            ux = gb.x - px,
            uz = gb.z - pz,
            vx = ga.x - px,
            vz = ga.z - pz,
            l = Math.hypot(ux, uz) * Math.hypot(vx, vz);
          rev = l > 0 ? +((ux * vx + uz * vz) / l).toFixed(2) : null;
        }
      }
      var gs = gw.filter(e => e.e === 'goal');
      out.push({
        b: k,
        id: fl.id,
        kind: fl.kind,
        t: fl.time,
        label: label,
        seq: seq.join('>'),
        roles: [tk0.role].concat(tw.map(e => e.role)).join('>'),
        roleChange: roleChange,
        taskChanges: tw.length,
        entry: entry,
        rev: rev,
        goalsN: gs.length,
        goalsDistinct: new Set(gs.map(e => Math.round(e.x / 2) + ',' + Math.round(e.z / 2))).size,
        act: fl.action,
        gd: fl.goalDistance
      });
    });
  });
fs.writeFileSync(outFile, JSON.stringify(out));
function tab(filter, keyf) {
  var c = {};
  out.filter(filter).forEach(r => {
    var k = keyf(r);
    c[k] = c[k] || { stuck: 0, frozen: 0 };
    c[k][r.kind]++;
  });
  return Object.entries(c).sort((x, y) => y[1].stuck - x[1].stuck);
}
var runs = s => s.replace(/(\w+)(>\1)+/g, '$1');
console.log(
  'records',
  out.filter(r => r.kind === 'stuck').length,
  'stuck',
  out.filter(r => r.kind === 'frozen').length,
  'frozen'
);
console.log(
  'PRIMARY',
  tab(
    () => 1,
    r => r.label
  )
);
console.log(
  'SURVIVAL seq',
  tab(
    r => r.label === 'survival',
    r => runs(r.seq)
  ).slice(0, 15)
);
console.log(
  'ORDER roles',
  tab(
    r => r.label === 'order',
    r => (r.roleChange ? 'roleChange ' : 'sameRole ') + runs(r.seq)
  ).slice(0, 15)
);
console.log(
  'ACTION seq',
  tab(
    r => r.label === 'action',
    r => runs(r.seq)
  ).slice(0, 15)
);
console.log(
  'NONE act',
  tab(
    r => r.label === 'none' || r.label === 'entry',
    r => r.label + ' ' + r.seq + ' goals' + Math.min(r.goalsDistinct, 3)
  ).slice(0, 20)
);
console.log(
  'REVERSAL (cos<0) by label',
  tab(
    r => r.rev != null,
    r => r.label + (r.rev < 0 ? ' reverse' : ' notReverse')
  )
);
