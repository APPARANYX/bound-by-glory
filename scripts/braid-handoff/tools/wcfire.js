// Run the stuck audit on head, logging each think where withdrawCover refused cover the old rule took.
// node .pto/rcfire.js --case <c> --json --report-only --seconds 600 > out.json; events in $EV (json lines).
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
var score = cover.score;
cover.score = function (c) {
  var fl = c.rt.flags,
    keep = fl.withdrawCover;
  fl.withdrawCover = false;
  var old = score.call(this, Object.assign({}, c));
  fl.withdrawCover = keep;
  var s = score.call(this, c);
  if (keep !== false && s === 0 && old > 0) {
    var id = null;
    if (battle)
      for (var k = 0; k < battle.order.length; k++)
        if (battle.bodies[battle.order[k]].idx === c.i) id = battle.order[k];
    var th = c.threat || {};
    ev.push({ t: +c.t.toFixed(1), id: id, old: +old.toFixed(2), td: Math.round(th.d), src: th.src, task: c.task && c.task.roleCode });
  }
  return s;
};
process.on('exit', function () {
  fs.writeFileSync(process.env.EV, ev.map(JSON.stringify).join('\n') + '\n');
});
process.env.BRAID_ROOT = root;
process.argv = [process.argv[0], 'braid-stuck-audit.js'].concat(process.argv.slice(2));
require(path.resolve('scripts/probes/braid-stuck-audit.js'));
