// Trace probe with flags off (OFF=a,b), same module as the probe loads.
var path = require('path');
var W = require(path.resolve('braid/world.js')), orig = W.createBattle;
var off = (process.env.OFF || '').split(',').filter(Boolean);
W.createBattle = function (o) { o = Object.assign({}, o); off.forEach(function (k) { o[k] = false; }); return orig(o); };
process.argv = [process.argv[0], 'braid-stuck-trace.js'].concat(process.argv.slice(2));
require(path.resolve('scripts/probes/braid-stuck-trace.js'));
