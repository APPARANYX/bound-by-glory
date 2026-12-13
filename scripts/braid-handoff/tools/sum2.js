var fs = require('fs'), D = process.argv[2];
function load(d) {
  var o = {};
  fs.readdirSync(d).forEach(function (f) { o[f.replace('.json', '')] = JSON.parse(fs.readFileSync(d + '/' + f)).results[0]; });
  return o;
}
['c13', 'sw'].forEach(function (part) {
  var o = load(D + '/' + part), S = 0, F = 0, pass = 0, K = {}, row = [];
  Object.keys(o).sort().forEach(function (k) {
    var r = o[k];
    S += r.stuck; F += r.frozen; if (r.stuck <= 2 && r.frozen === 0) pass++;
    row.push(k.replace(/-\d+v\d+/, '') + ' ' + r.stuck + '/' + r.frozen);
    Object.keys(r.byKind).forEach(function (q) { var g = q.split(' ')[0]; K[g] = (K[g] || 0) + r.byKind[q]; });
  });
  if (part === 'c13') console.log(row.join(' | '));
  console.log(part, 'stuck/frozen', S + '/' + F, 'passing', pass + '/' + Object.keys(o).length, JSON.stringify(K));
});
