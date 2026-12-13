// Per-step path search timing: which men search, how long, found or not.
var path = require('path');
var root = process.env.BRAID_ROOT || path.resolve(__dirname, '..');
var World = require(path.join(root, 'braid', 'world.js'));
var perf = require('node:perf_hooks').performance;
var opts = { scenario: process.argv[2] || 'countryside', seed: +(process.argv[3] || 42), squads: 5, enemySquads: 5, duration: 600 };
var T = +process.argv[4] || 600;
var b = World.createBattle(opts);
var tr = b.terrain,
  orig = tr.path,
  cur = [];
tr.path = function (ax, az, bx, bz, cap, cost) {
  var a = perf.now(),
    r = orig.apply(this, arguments);
  cur.push({ ms: perf.now() - a, ok: !!r, d: Math.hypot(bx - ax, bz - az), cap: cap, safe: !!cost });
  return r;
};
var worst = [],
  tot = { n: 0, ms: 0, fail: 0, failMs: 0 };
function t() {
  return b.time != null ? b.time : b.t;
}
while (t() < T) {
  cur = [];
  var a = perf.now();
  b.step();
  var ms = perf.now() - a,
    pm = 0;
  cur.forEach(function (c) {
    pm += c.ms;
    tot.n++;
    tot.ms += c.ms;
    if (!c.ok) {
      tot.fail++;
      tot.failMs += c.ms;
    }
  });
  worst.push({ t: +t().toFixed(1), ms: +ms.toFixed(2), pathMs: +pm.toFixed(2), calls: cur.map(function (c) { return (c.ok ? '' : 'X') + (c.safe ? 's' : '') + Math.round(c.d) + ':' + c.ms.toFixed(1); }).join(' ') });
}
worst.sort(function (a, b) {
  return b.ms - a.ms;
});
console.log(JSON.stringify(tot, function (k, v) { return typeof v === 'number' ? +v.toFixed(1) : v; }));
worst.slice(0, 8).forEach(function (w) {
  console.log(JSON.stringify(w));
});
