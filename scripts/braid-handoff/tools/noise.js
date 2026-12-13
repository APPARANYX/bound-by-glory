// Noise floor: the stuck audit with one soldier nudged 1 mm east at NT s (the NK-th living soldier, by index).
// No rule changes. NT=250 NK=0 [SEED=n] node .pto/noise.js --case <c> --json --report-only --seconds 600
var path = require('path'),
  root = path.resolve('.');
var W = require(path.join(root, 'braid/world.js')),
  orig = W.createBattle;
var NT = +(process.env.NT || 250),
  NK = +(process.env.NK || 0);
W.createBattle = function (o) {
  o = Object.assign({}, o);
  if (process.env.SEED) o.seed = +process.env.SEED;
  var b = orig(o),
    step = b.step,
    done = false;
  b.step = function () {
    var r = step.apply(b, arguments);
    if (!done && b.time >= NT) {
      done = true;
      var rt = b.rt,
        live = [];
      for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 0 && rt.i.alive[i]) live.push(i);
      if (live.length) {
        var j = live[NK % live.length];
        rt.f.x[j] += 0.001;
        for (var id in b.bodies) if (b.bodies[id].idx === j) b.bodies[id].x = rt.f.x[j];
      }
    }
    return r;
  };
  return b;
};
process.env.BRAID_ROOT = root;
process.argv = [process.argv[0], 'braid-stuck-audit.js'].concat(process.argv.slice(2));
require(path.resolve('scripts/probes/braid-stuck-audit.js'));
