// Profile one step: run to just before T, then cpu-profile the step at T.
var path = require('path');
var root = process.env.BRAID_ROOT || path.resolve(__dirname, '..');
var World = require(path.join(root, 'braid', 'world.js'));
var T = +process.argv[2] || 252.2;
var opts = { scenario: process.argv[3] || 'countryside', seed: +(process.argv[4] || 42), squads: 5, enemySquads: 5, duration: 600 };
var b = World.createBattle(opts);
var perf = require('node:perf_hooks').performance;
var inspector = require('node:inspector');
var s = new inspector.Session();
s.connect();
function t() {
  return b.time != null ? b.time : b.t;
}
while (t() < T - 0.15) b.step();
console.log('at', t());
s.post('Profiler.enable', function () {
  s.post('Profiler.setSamplingInterval', { interval: 50 }, function () {
    s.post('Profiler.start', function () {
      var steps = [];
      for (var k = 0; k < 3; k++) {
        var a = perf.now();
        b.step();
        steps.push([t(), +(perf.now() - a).toFixed(2)]);
      }
      s.post('Profiler.stop', function (err, res) {
        console.log(JSON.stringify(steps));
        var nodes = res.profile.nodes,
          self = Object.create(null),
          byId = Object.create(null);
        nodes.forEach(function (n) {
          byId[n.id] = n;
        });
        var dts = res.profile.timeDeltas,
          samples = res.profile.samples;
        for (var i = 0; i < samples.length; i++) {
          var n = byId[samples[i]];
          var key = n.callFrame.functionName + ' ' + path.basename(n.callFrame.url) + ':' + n.callFrame.lineNumber;
          self[key] = (self[key] || 0) + (dts[i] || 0) / 1000;
        }
        Object.keys(self)
          .sort(function (a, b) {
            return self[b] - self[a];
          })
          .slice(0, 25)
          .forEach(function (k) {
            console.log(self[k].toFixed(2), k);
          });
      });
    });
  });
});
