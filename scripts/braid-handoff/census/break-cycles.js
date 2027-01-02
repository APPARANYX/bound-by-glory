// For survival records that start in a break (stuck kind): is the man cycling through breaks, and does his
// next goal after the break return near where he broke? Reads transition-census.js output and its log dir.
//
//   node break-cycles.js <census.json> <census dir>
'use strict';
var fs = require('fs');
var recs = JSON.parse(fs.readFileSync(process.argv[2])),
  dir = process.argv[3],
  cache = {};
function evs(b) {
  if (!cache[b]) {
    var by = {};
    fs.readFileSync(dir + '/' + b + '.jsonl', 'utf8')
      .trim()
      .split('\n')
      .forEach(l => {
        var e = JSON.parse(l);
        (by[e.id] = by[e.id] || []).push(e);
      });
    cache[b] = by;
  }
  return cache[b];
}
var hist = {},
  ret = 0,
  n = 0,
  nextBreak = [],
  firstBreak = 0;
recs
  .filter(r => r.label === 'survival' && /^break/.test(r.seq) && r.kind === 'stuck')
  .forEach(r => {
    var E = evs(r.b)[r.id] || [];
    var brs = E.filter(e => e.e === 'act' && e.a === 'break');
    var cur = brs.filter(e => e.t <= r.t - 8 + 0.001).pop() || brs.filter(e => e.t <= r.t).pop();
    if (!cur) return;
    n++;
    var near = brs.filter(e => Math.abs(e.t - cur.t) <= 60).length;
    hist[near] = (hist[near] || 0) + 1;
    if (brs.indexOf(cur) === 0) firstBreak++;
    var nb = brs.find(e => e.t > cur.t + 0.5);
    nextBreak.push(nb ? +(nb.t - cur.t).toFixed(1) : null);
    var end = E.find(e => e.e === 'act' && e.t > cur.t && e.a !== 'break');
    if (!end) return;
    var g = E.find(e => e.e === 'goal' && e.t >= end.t);
    if (g && Math.hypot(g.x - cur.fx, g.z - cur.fz) < 3) ret++;
  });
console.log({
  records: n,
  breaksWithin60s: hist,
  firstBreakOfBattle: firstBreak,
  nextGoalWithin3mOfWhereHeBroke: ret,
  nextBreakAfter: nextBreak
    .filter(x => x != null)
    .sort((a, b) => a - b)
    .join(','),
  noNextBreak: nextBreak.filter(x => x == null).length
});
