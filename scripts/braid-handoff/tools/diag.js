// For each stuck-audit failure record of a case, what happened in his 8 s window.
// node .pto/diag.js <case-label> [root]
var path = require('path'), fs = require('fs');
var label = process.argv[2], root = path.resolve(process.argv[3] || '.');
var CASES = {
  'countryside-1': { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 },
  'countryside-7': { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 },
  'countryside-11': { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 },
  'countryside-42': { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 },
  'meeting-3': { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 },
  'meeting-7': { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 },
  'defense-7-5v5': { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 },
  'village-7-3v3': { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 },
  'strongpoint-7-3v3': { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 },
  'trench-7-2v2': { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 },
  'duel-7-1v1': { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 },
  'open-cover-7-1v1': { scenario: 'open-cover', seed: 7, squads: 1, enemySquads: 1 },
  'cutoff-7-1v2': { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }
};
var stDir = process.argv[4] || '.pto/st';
var rec = JSON.parse(fs.readFileSync(stDir + '/' + label + '.json')).results[0].failures;
var W = require(path.join(root, 'braid', 'world.js'));
var b = W.createBattle(Object.assign({ duration: 600 }, CASES[label])), rt = b.rt;
var want = {};
rec.forEach(function (r) { (want[r.id] = want[r.id] || []).push(r); });
var hist = {};
var out = [];
while (!b.ended) {
  b.step();
  for (var id in want) {
    var m = b.bodies[id];
    var h = hist[id] || (hist[id] = []);
    var it = m.alive && !m.downed ? rt.intent(m.idx) : null;
    var tk = rt.tasks[m.idx];
    h.push({
      t: +b.time.toFixed(1), x: m.x, z: m.z, move: it ? it.move : 0, a: it ? it.action : '-', mode: it ? it.mode : '-',
      gx: it ? it.x : 0, gz: it ? it.z : 0, moving: !!m.moving, uf: rt.i.underFire[m.idx], role: tk ? tk.roleCode : -1,
      rush: tk ? tk.rush : 0, gr: rt.goalResults[m.idx] ? rt.goalResults[m.idx].status : '-', nav: m.nav ? m.nav.pts.length : -1,
      winded: rt.i.winded ? rt.i.winded[m.idx] : 0, stance: m.stance
    });
    while (h.length > 90) h.shift();
    want[id].forEach(function (r) {
      if (Math.abs(r.time - b.time) > 0.05 || r.done) return;
      r.done = true;
      var w = h.slice(-81), segs = [], last = null;
      w.forEach(function (s) {
        var key = s.a + '/' + s.mode + (s.move ? '' : '(hold)') + ' g' + s.gx.toFixed(0) + ',' + s.gz.toFixed(0);
        if (!last || last.key !== key) { last = { key: key, t0: s.t, x0: s.x, z0: s.z, n: 0, moved: 0, px: s.x, pz: s.z, mv: 0 }; segs.push(last); }
        last.n++; last.moved += Math.hypot(s.x - last.px, s.z - last.pz); last.px = s.x; last.pz = s.z; if (s.moving) last.mv++;
      });
      var e = w[w.length - 1];
      out.push(r.kind + ' ' + id + ' @' + r.time + ' net ' + r.net + ' gross ' + r.gross + ' goalD ' + r.goalDistance + ' uf ' + e.uf + ' role ' + e.role + (e.rush ? ' rush' : '') + ' stance ' + e.stance + ' winded ' + e.winded + '\n   ' +
        segs.map(function (g) { return g.t0 + ' ' + g.key + ' ' + (g.n / 10).toFixed(1) + 's moved ' + g.moved.toFixed(1) + ' movingTicks ' + g.mv; }).join('\n   '));
    });
  }
}
console.log(out.join('\n'));
