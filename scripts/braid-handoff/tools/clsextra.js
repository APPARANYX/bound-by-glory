function selfTest() {
  var assert = require('node:assert/strict'),
    n = 0;
  // A window: one sample a tick, moving along x, toward a goal at (gx, 0), in action a.
  function win(steps) {
    var out = [],
      t = 0;
    steps.forEach(function (st) {
      for (var k = 0; k < st.n; k++) {
        out.push({ t: t, x: st.x0 + (st.x1 - st.x0) * (k / st.n), z: 0, gx: st.gx, gz: 0, action: st.a });
        t += 0.1;
      }
    });
    return out;
  }
  function is(label, w, ev, kind, why) {
    var c = classify(w, ev || []);
    assert.equal(c.kind, kind, label + ': ' + c.kind);
    if (why !== undefined) assert.equal(c.why || null, why, label + ' (why)');
    n++;
  }
  is('nerve is tested first, even when he barely moved', win([{ n: 40, x0: 0, x1: 0.5, gx: 9, a: 'break' }, { n: 41, x0: 0.5, x1: 0.6, gx: 9, a: 'cover' }]), [], 'nerve');
  is('stall', win([{ n: 81, x0: 0, x1: 1.5, gx: 9, a: 'bound' }]), [], 'stall');
  var abab = [
    { n: 20, x0: 0, x1: 4, gx: 10, a: 'clear' },
    { n: 20, x0: 4, x1: 0, gx: -10, a: 'clear' },
    { n: 20, x0: 0, x1: 4, gx: 10, a: 'clear' },
    { n: 21, x0: 4, x1: 0.5, gx: -10, a: 'clear' }
  ];
  is('flip: goals A B A B', win(abab), [], 'flip');
  is(
    'A B A C is not a flip (one return)',
    win([
      { n: 20, x0: 0, x1: 4, gx: 10, a: 'support' },
      { n: 20, x0: 4, x1: 0, gx: -10, a: 'cover' },
      { n: 20, x0: 0, x1: 4, gx: 10, a: 'support' },
      { n: 21, x0: 4, x1: 0.5, gx: 30, a: 'advance' }
    ]),
    [],
    'other'
  );
  is('detour: one goal, one action', win([{ n: 40, x0: 0, x1: 5, gx: 20, a: 'cover' }, { n: 41, x0: 5, x1: 0.5, gx: 20, a: 'cover' }]), [], 'detour');
  var rev = [
    { n: 40, x0: 0, x1: 5, gx: 20, a: 'support' },
    { n: 41, x0: 5, x1: 0.5, gx: -10, a: 'cover' }
  ];
  is('react: shot at 0.5 s before he turned', win(rev), [{ t: 3.5, what: 'shot at' }], 'react', 'shot at');
  is('other: the same reversal, the event 3.5 s before it', win(rev), [{ t: 0.5, what: 'shot at' }], 'other');
  assert.equal(returns([0, 1, 0, 1]), 2);
  assert.equal(returns([0, 1, 0, 2]), 1);
  console.log('PASS ' + n + ' classifier self-tests');
}
var SWEEP = [];
['meeting-3', 'defense-7-5v5', 'village-7-3v3', 'strongpoint-7-3v3'].forEach(function (c) {
  [1, 2, 4, 5].forEach(function (sd) {
    SWEEP.push([c, sd]);
  });
});
[2, 4, 5, 6].forEach(function (sd) {
  SWEEP.push(['countryside-7', sd]);
});
var sumDir = value('sum', '');
if (args.indexOf('--self-test') >= 0) {
  selfTest();
  process.exit(0);
} else if (args.indexOf('--sweep-jobs') >= 0) {
  SWEEP.forEach(function (j) {
    console.log('--case ' + j[0] + ' --seed ' + j[1]);
  });
  process.exit(0);
} else if (sumDir) {
  var fs = require('fs'),
    tot = { battles: 0, stuck: 0, frozen: 0, passing: 0, byKind: Object.create(null) };
  fs.readdirSync(sumDir)
    .filter(function (f) {
      return /\.json$/.test(f);
    })
    .sort()
    .forEach(function (f) {
      JSON.parse(fs.readFileSync(path.join(sumDir, f))).results.forEach(function (r) {
        tot.battles++;
        tot.stuck += r.stuck;
        tot.frozen += r.frozen;
        if (r.stuck <= 2 && r.frozen === 0) tot.passing++;
        Object.keys(r.byKind).forEach(function (k) {
          tot.byKind[k] = (tot.byKind[k] || 0) + r.byKind[k];
        });
      });
    });
  console.log(JSON.stringify(tot));
  process.exit(0);
}
