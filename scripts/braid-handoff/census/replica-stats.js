// Six-replica comparison of two arms written by replica-job.sh (nkU, nk0, nk7, nk13, nk21, nk29 under each).
// Prints, for 13-battle and 33-battle stuck and frozen: each replica, the arm means, the difference, its
// SE (independent arms) and z, plus how many of the 13 battles pass the strict gate (<= 2 stuck, 0 frozen).
//
//   node replica-stats.js <control dir> <candidate dir>
'use strict';
var fs = require('fs'),
  path = require('path');
var c13 = fs.readFileSync(path.join(__dirname, 'cases13.txt'), 'utf8').trim().split('\n');
function arm(dir) {
  return ['nkU', 'nk0', 'nk7', 'nk13', 'nk21', 'nk29'].map(nk => {
    var d = path.join(dir, nk),
      o = { s13: 0, f13: 0, s33: 0, f33: 0, pass: 0, n: 0 };
    fs.readdirSync(d)
      .filter(f => f.endsWith('.json'))
      .forEach(f => {
        var r = JSON.parse(fs.readFileSync(path.join(d, f))).results[0];
        o.n++;
        o.s33 += r.stuck;
        o.f33 += r.frozen;
        if (c13.indexOf(f.replace('.json', '')) >= 0) {
          o.s13 += r.stuck;
          o.f13 += r.frozen;
          if (r.stuck <= 2 && r.frozen === 0) o.pass++;
        }
      });
    if (o.n !== 33) console.log('warning:', d, 'has', o.n, 'battles, not 33');
    return o;
  });
}
var A = arm(process.argv[2]),
  B = arm(process.argv[3]);
var mean = a => a.reduce((x, y) => x + y, 0) / a.length,
  sd = a => {
    var m = mean(a);
    return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / (a.length - 1));
  };
['s13', 'f13', 's33', 'f33'].forEach(k => {
  var a = A.map(o => o[k]),
    b = B.map(o => o[k]);
  var se = Math.sqrt(sd(a) ** 2 / 6 + sd(b) ** 2 / 6);
  console.log(
    k,
    'control',
    a.join('/'),
    'mean',
    mean(a).toFixed(1),
    '| candidate',
    b.join('/'),
    'mean',
    mean(b).toFixed(1),
    '| diff',
    (mean(b) - mean(a)).toFixed(1),
    'SE',
    se.toFixed(2),
    'z',
    ((mean(b) - mean(a)) / se).toFixed(2)
  );
});
console.log('pass13 control', A.map(o => o.pass).join('/'), 'candidate', B.map(o => o.pass).join('/'));
