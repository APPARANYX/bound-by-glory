// For each battle: first remoteCover refusal, men refused; new/resolved failures and whether the man was refused in the 20 s before.
const fs = require('fs');
const D = '.pto/pair/rc';
const cases = 'countryside-1 countryside-7 countryside-11 countryside-42 meeting-3 meeting-7 defense-7-5v5 village-7-3v3 strongpoint-7-3v3 trench-7-2v2 duel-7-1v1 open-cover-7-1v1 cutoff-7-1v2'.split(' ');
const W = +(process.env.WIN || 20);
let tot = { newF: 0, newLinked: 0, gone: 0, goneRefusedBase: 0, men: 0, fixF: 0, fixLinked: 0 };
for (const c of cases) {
  const ev = fs.readFileSync(`${D}/ev/${c}.ev`, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  const b = JSON.parse(fs.readFileSync(`${D}/base/${c}.json`)).results[0];
  const f = JSON.parse(fs.readFileSync(`${D}/fix/${c}.json`)).results[0];
  const byMan = {};
  ev.forEach(e => (byMan[e.id] = byMan[e.id] || []).push(e.t));
  const men = Object.keys(byMan).length;
  tot.men += men;
  const bids = new Set(b.stuckIds);
  const first = {};
  (f.failures || []).forEach(x => {
    if (!first[x.id] || x.time < first[x.id].time) first[x.id] = x;
  });
  const linked = id => {
    const x = first[id];
    if (!x) return false;
    return (byMan[id] || []).some(t => t <= x.time && t >= x.time - W);
  };
  const fixIds = f.stuckIds;
  const nw = fixIds.filter(i => !bids.has(i));
  const nl = nw.filter(linked);
  const fl = fixIds.filter(linked);
  tot.newF += nw.length;
  tot.newLinked += nl.length;
  tot.fixF += fixIds.length;
  tot.fixLinked += fl.length;
  console.log(
    c.padEnd(18),
    'first refusal t=' + (ev.length ? ev[0].t : '-'),
    'men refused ' + men,
    'fix stuck ' + fixIds.length + ' (refused in the ' + W + ' s before: ' + fl.length + ')',
    'new ' + nw.length + ' (linked ' + nl.length + (nl.length ? ': ' + nl.map(i => i + '@' + first[i].time + ' ' + first[i].action).join(', ') : '') + ')'
  );
}
console.log(JSON.stringify(tot));
