// node .pto/wdan.js <armdir> <refdir13>: check the instrumented run equals the reference, then count linked records.
const fs = require('fs'),
  path = require('path');
const [D, REF] = process.argv.slice(2);
const W = +(process.env.WIN || 8);
let tot = { battles: 0, stuck: 0, frozen: 0, ev: 0, men: 0, linkedStuck: 0, linkedFrozen: 0, passing: 0 },
  c13 = { stuck: 0, frozen: 0, linkedStuck: 0, linkedFrozen: 0 },
  mism = 0,
  rows = [];
for (const f of fs.readdirSync(D).filter(f => f.endsWith('.json')).sort()) {
  const name = f.slice(0, -5);
  const r = JSON.parse(fs.readFileSync(path.join(D, f))).results[0];
  if (REF && !name.startsWith('sw-')) {
    const q = JSON.parse(fs.readFileSync(path.join(REF, f))).results[0];
    if (JSON.stringify(q.stuckIds) !== JSON.stringify(r.stuckIds) || q.frozen !== r.frozen) mism++;
  }
  const ev = fs.readFileSync(path.join(D, name + '.ev'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  const men = new Set(ev.map(e => e.id));
  // Each stuck man's first failing window (from failures; capped at 12 per battle by the audit).
  const first = {};
  (r.failures || []).forEach(x => {
    if (!first[x.id] || x.time < first[x.id].time) first[x.id] = x;
  });
  const linked = id => first[id] && ev.some(e => e.id === id && e.t <= first[id].time && e.t >= first[id].time - W);
  const ls = r.stuckIds.filter(linked),
    lf = r.frozenIds.filter(linked);
  tot.battles++;
  tot.stuck += r.stuck;
  tot.frozen += r.frozen;
  tot.ev += ev.length;
  tot.men += men.size;
  tot.linkedStuck += ls.length;
  tot.linkedFrozen += lf.length;
  if (r.stuck <= 2 && r.frozen === 0 && !r.unreachableCrawl) tot.passing++;
  if (!name.startsWith('sw-')) {
    c13.stuck += r.stuck;
    c13.frozen += r.frozen;
    c13.linkedStuck += ls.length;
    c13.linkedFrozen += lf.length;
  }
  if (ls.length) rows.push(name + ' ' + ls.map(id => id + '@' + first[id].time + (r.frozenIds.includes(id) ? 'F' : '')).join(' '));
}
console.log('mismatches vs reference', mism);
console.log('13:', JSON.stringify(c13));
console.log('33:', JSON.stringify(tot));
rows.forEach(r => console.log('  ' + r));
