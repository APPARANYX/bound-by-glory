'use strict';
// node .pto/pairsum.js <pairdir> [sample.tsv]: per-battle and total stuck/frozen, base vs fix; ids resolved and new.
const fs = require('fs'),
  path = require('path');
const D = process.argv[2];
const cases = fs
  .readdirSync(path.join(D, 'base'))
  .filter(f => f.endsWith('.json'))
  .map(f => f.slice(0, -5));
const order = [
  'countryside-1',
  'countryside-7',
  'countryside-11',
  'countryside-42',
  'meeting-3',
  'meeting-7',
  'defense-7-5v5',
  'village-7-3v3',
  'strongpoint-7-3v3',
  'trench-7-2v2',
  'duel-7-1v1',
  'open-cover-7-1v1',
  'cutoff-7-1v2'
].filter(c => cases.includes(c));
const load = (k, c) => JSON.parse(fs.readFileSync(path.join(D, k, c + '.json'), 'utf8')).results[0];
let T = { bs: 0, bf: 0, fs: 0, ff: 0, bp: 0, fp: 0 };
const rows = [],
  moves = [];
for (const c of order) {
  const b = load('base', c),
    f = load('fix', c);
  T.bs += b.stuck;
  T.bf += b.frozen;
  T.fs += f.stuck;
  T.ff += f.frozen;
  const pass = r => r.stuck <= 2 && r.frozen === 0;
  if (pass(b)) T.bp++;
  if (pass(f)) T.fp++;
  const bids = new Set(b.stuckIds),
    fids = new Set(f.stuckIds);
  const gone = [...bids].filter(i => !fids.has(i)),
    added = [...fids].filter(i => !bids.has(i));
  rows.push(
    [c, b.stuck + '/' + b.frozen, f.stuck + '/' + f.frozen, (f.stuck - b.stuck) + '/' + (f.frozen - b.frozen), gone.length, added.length].join('\t')
  );
  const fa = id => (f.failures || []).find(x => x.id === id),
    ba = id => (b.failures || []).find(x => x.id === id);
  gone.forEach(id => moves.push(['resolved', c, id, ba(id) ? ba(id).action + '/' + ba(id).mode + '@' + ba(id).time : ''].join('\t')));
  added.forEach(id => moves.push(['new', c, id, fa(id) ? fa(id).kind + ' ' + fa(id).action + '/' + fa(id).mode + '@' + fa(id).time : ''].join('\t')));
}
console.log('battle\tbase s/f\tfix s/f\tdelta\tresolved\tnew');
rows.forEach(r => console.log(r));
console.log(['total', T.bs + '/' + T.bf, T.fs + '/' + T.ff, T.fs - T.bs + '/' + (T.ff - T.bf), 'passing ' + T.bp + ' -> ' + T.fp].join('\t'));
if (process.argv[3]) {
  console.log('\nsampled men:');
  for (const line of fs.readFileSync(process.argv[3], 'utf8').trim().split('\n')) {
    const [n, c, id, t] = line.split('\t');
    if (!order.includes(c)) continue;
    const b = load('base', c),
      f = load('fix', c);
    const st = r => (r.frozenIds.includes(id) ? 'frozen' : r.stuckIds.includes(id) ? 'stuck' : 'ok');
    const ff = (f.failures || []).filter(x => x.id === id).map(x => x.kind + ' ' + x.action + '/' + x.mode + '@' + x.time);
    console.log([n, c, id, t, st(b), '->', st(f), ff.join('; ')].join('\t'));
  }
}
console.log('\nmen:');
moves.forEach(m => console.log(m));
