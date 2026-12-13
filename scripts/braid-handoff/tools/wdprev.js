// Baseline prevalence for withdrawCover: run the stuck audit (OFF=flags off) and log every think where the
// cover action, for a man withdrawing, sets a move goal more than 2 m farther from his rally point than he is.
// node .pto/wdprev.js --case <c> --json --report-only --seconds 600 > out.json ; events in $EV
var path = require('path'),
  fs = require('fs'),
  root = path.resolve('.');
var W = require(path.join(root, 'braid/world.js')),
  T = require(path.join(root, 'braid/tactics.js')),
  orig = W.createBattle,
  battle = null,
  ev = [];
var off = (process.env.OFF || '').split(',').filter(Boolean);
W.createBattle = function (o) {
  o = Object.assign({}, o);
  off.forEach(function (k) {
    o[k] = false;
  });
  if (process.env.SEED) o.seed = +process.env.SEED;
  battle = orig(o);
  return battle;
};
var cover = T.tables[0].find(function (a) {
  return a.id === 'cover';
});
var run = cover.run;
cover.run = function (c) {
  var r = run.call(this, c);
  var rt = c.rt,
    i = c.i;
  var wd = c.isolated || c.sawWithdraw || (c.task && c.task.roleCode === 4);
  if (wd && rt.i.move[i]) {
    var it = rt.intent(i);
    var sx = rt.f.safeX[i],
      sz = rt.f.safeZ[i];
    var back = Math.hypot(it.x - sx, it.z - sz) - Math.hypot(c.x - sx, c.z - sz);
    if (back > 2) {
      var id = null;
      for (var k = 0; k < battle.order.length; k++) if (battle.bodies[battle.order[k]].idx === i) id = battle.order[k];
      ev.push({ t: +c.t.toFixed(1), id: id, back: +back.toFixed(1), uf: !!c.underFire });
    }
  }
  return r;
};
process.on('exit', function () {
  fs.writeFileSync(process.env.EV, ev.map(JSON.stringify).join('\n') + '\n');
});
process.env.BRAID_ROOT = root;
process.argv = [process.argv[0], 'braid-stuck-audit.js'].concat(process.argv.slice(2));
require(path.resolve('scripts/probes/braid-stuck-audit.js'));
