// Stuck audit with flags off (OFF=a,b) and another seed (SEED=n), from ROOT (default .).
var path = require('path'), root = path.resolve(process.env.ROOT || '.');
var W = require(path.join(root, 'braid/world.js')), orig = W.createBattle;
var off = (process.env.OFF || '').split(',').filter(function (k) { return k && k !== 'none'; });
W.createBattle = function (o) { o = Object.assign({}, o); off.forEach(function (k) { o[k] = false; }); if (process.env.SEED) o.seed = +process.env.SEED; return orig(o); };
process.env.BRAID_ROOT = root;
process.argv = [process.argv[0], 'braid-stuck-audit.js'].concat(process.argv.slice(2));
require(path.resolve('scripts/probes/braid-stuck-audit.js'));
