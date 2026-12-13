// node .pto/wcan.js <baseDir (wd/head|wd/c4)> <fixDir (wc/A|wc/B)> <plainDir>
const fs = require('fs'),
  path = require('path');
const [BD, FD, PD] = process.argv.slice(2);
const W = 8;
const ord = 'countryside-1 countryside-7 countryside-11 countryside-42 meeting-3 meeting-7 defense-7-5v5 village-7-3v3 strongpoint-7-3v3 trench-7-2v2 duel-7-1v1 open-cover-7-1v1 cutoff-7-1v2'.split(' ');
const names = fs.readdirSync(FD).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
names.sort((a, b) => {
  const ia = ord.indexOf(a),
    ib = ord.indexOf(b);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (a < b ? -1 : 1);
});
const res = (d, n) => JSON.parse(fs.readFileSync(path.join(d, n + '.json'))).results[0];
const evs = (d, n) =>
  fs.readFileSync(path.join(d, n + '.ev'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const pass = r => r.stuck <= 2 && r.frozen === 0 && !r.unreachableCrawl;
let T = { c13: [0, 0, 0, 0, 0, 0], all: [0, 0, 0, 0, 0, 0] },
  mism = 0,
  preDiff = 0,
  linkedRows = [],
  newMen = [],
  goneMen = [],
  table = [];
let lk = { c13: [0, 0], all: [0, 0] };
for (const n of names) {
  const b = res(BD, n),
    f = res(FD, n),
    p = res(PD, n);
  if (JSON.stringify(p.stuckIds) !== JSON.stringify(f.stuckIds) || p.frozen !== f.frozen) mism++;
  const bev = evs(BD, n),
    fev = evs(FD, n);
  const t0 = fev.length ? fev[0].t : Infinity;
  // Records whose window closed before the first refusal: identical in both.
  const pre = r => (r.failures || []).filter(x => x.time < t0).map(x => x.kind + x.id + x.time).sort().join();
  if (pre(b) !== pre(f)) preDiff++;
  const k = ord.includes(n) ? 'c13' : 'all';
  for (const key of k === 'c13' ? ['c13', 'all'] : ['all']) {
    T[key][0] += b.stuck;
    T[key][1] += b.frozen;
    T[key][2] += f.stuck;
    T[key][3] += f.frozen;
    T[key][4] += pass(b) ? 1 : 0;
    T[key][5] += pass(f) ? 1 : 0;
  }
  if (ord.includes(n)) table.push([n, b.stuck + '/' + b.frozen, f.stuck + '/' + f.frozen]);
  // Linked baseline men: a withdraw-back cover run in their first failing window.
  const first = {};
  (b.failures || []).forEach(x => {
    if (!first[x.id] || x.time < first[x.id].time) first[x.id] = x;
  });
  const linked = b.stuckIds.filter(id => first[id] && bev.some(e => e.id === id && e.t <= first[id].time && e.t >= first[id].time - W));
  for (const id of linked) {
    const t = first[id].time;
    const still = f.stuckIds.includes(id);
    const fired = fev.some(e => e.id === id && e.t <= t && e.t >= t - W);
    const ok = !still && fired;
    for (const key of k === 'c13' ? ['c13', 'all'] : ['all']) {
      lk[key][0]++;
      if (ok) lk[key][1]++;
    }
    const ff = (f.failures || []).filter(x => x.id === id).map(x => x.kind + ' ' + x.action + '/' + x.mode + '@' + x.time);
    linkedRows.push(`${n} ${id}@${t}${b.frozenIds.includes(id) ? 'F' : ''}: ${still ? 'still stuck' : 'not stuck'}; rule refused in window: ${fired}${ff.length ? ' [' + ff.join('; ') + ']' : ''}`);
  }
  const bids = new Set(b.stuckIds),
    fids = new Set(f.stuckIds);
  f.stuckIds.filter(i => !bids.has(i)).forEach(i => newMen.push(n + ' ' + i));
  b.stuckIds.filter(i => !fids.has(i)).forEach(i => goneMen.push(n + ' ' + i));
}
console.log('instrumented vs plain mismatches', mism, '| battles whose pre-refusal records differ', preDiff);
table.forEach(r => console.log(r.join('\t')));
console.log('13: base', T.c13[0] + '/' + T.c13[1], 'fix', T.c13[2] + '/' + T.c13[3], 'passing', T.c13[4], '->', T.c13[5]);
console.log('33: base', T.all[0] + '/' + T.all[1], 'fix', T.all[2] + '/' + T.all[3], 'passing', T.all[4], '->', T.all[5]);
console.log('linked men resolved by the rule: 13', lk.c13[1] + '/' + lk.c13[0], '| 33', lk.all[1] + '/' + lk.all[0]);
linkedRows.forEach(r => console.log('  ' + r));
console.log('resolved (any reason)', goneMen.length, 'new', newMen.length);
console.log('new:', newMen.join(', '));
