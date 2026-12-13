// ROOT=<wt> node .pto/brk2.js <case>: breaks, man-seconds under fire, kills, for one canonical case.
var path = require('path'),
  root = path.resolve(process.env.ROOT || '.');
var W = require(path.join(root, 'braid/world.js'));
var C = {
  'countryside-1': ['countryside', 1, 5, 5],
  'countryside-7': ['countryside', 7, 5, 5],
  'countryside-11': ['countryside', 11, 5, 5],
  'countryside-42': ['countryside', 42, 5, 5],
  'meeting-3': ['meeting', 3, 5, 5],
  'meeting-7': ['meeting', 7, 5, 5],
  'defense-7-5v5': ['defense', 7, 5, 5],
  'village-7-3v3': ['village', 7, 3, 3],
  'strongpoint-7-3v3': ['strongpoint', 7, 3, 3],
  'trench-7-2v2': ['trench', 7, 2, 2],
  'duel-7-1v1': ['duel', 7, 1, 1],
  'open-cover-7-1v1': ['open-cover', 7, 1, 1],
  'cutoff-7-1v2': ['cutoff', 7, 1, 2]
};
var k = process.argv[2],
  c = C[k];
var o = { scenario: c[0], seed: c[1], squads: c[2], enemySquads: c[3], duration: 600 };
(process.env.OFF || '').split(',').filter(Boolean).forEach(function (f) {
  o[f] = false;
});
var b = W.createBattle(o),
  rt = b.rt,
  inBreak = {},
  breaks = 0,
  coverT = 0,
  coverRuns = 0,
  prev = {};
while (!b.ended) {
  b.step();
  for (var i = 0; i < rt.n; i++) {
    if (rt.i.kind[i] !== 0) continue;
    var a = rt.actionName[i];
    if (a === 'break' && !inBreak[i]) breaks++;
    inBreak[i] = a === 'break';
    if (a === 'cover') coverT += 0.1;
    if (a === 'cover' && prev[i] !== 'cover') coverRuns++;
    prev[i] = a;
  }
}
var s = b.summary();
console.log(
  JSON.stringify({ case: k, breaks: breaks, coverRuns: coverRuns, coverMin: +(coverT / 60).toFixed(1), kills: s.kills })
);
