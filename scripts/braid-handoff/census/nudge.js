// Replica runner wrapper, a port of scripts/braid-handoff/tools/noise.js (branch
// experiment/braid-solid-world-handoff). With NK set, the NK-th living soldier (kind 0, by rt index)
// is moved 1 mm east at 250 s. SEED overrides the case seed. With neither set it changes nothing.
//
//   NK=7 SEED=4 BRAID_ROOT=<tree> node nudge.js <probe.js> [probe args]
'use strict';
var path = require('path');
var root = path.resolve(process.env.BRAID_ROOT);
var W = require(path.join(root, 'braid', 'world.js')),
  orig = W.createBattle;
var nkSet = process.env.NK !== undefined && process.env.NK !== '',
  NK = +(process.env.NK || 0);
W.createBattle = function (o) {
  o = Object.assign({}, o);
  if (process.env.SEED) o.seed = +process.env.SEED;
  var b = orig(o),
    step = b.step,
    done = !nkSet;
  b.step = function () {
    var r = step.apply(b, arguments);
    if (!done && b.time >= 250) {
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
var probe = path.resolve(process.argv[2]);
process.argv.splice(1, 2, probe);
require(probe);
