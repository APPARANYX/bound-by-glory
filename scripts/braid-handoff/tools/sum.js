var a = process.argv.slice(2), W = require(require('path').resolve(a[0]) + '/braid/world.js');
var o = { scenario: a[1], seed: +a[2], duration: +a[4] };
if (a[3] !== '-') o.squads = o.enemySquads = +a[3];
if (a[5]) a[5].split(',').forEach(function (k) { o[k] = false; });
var b = W.createBattle(o), pos = '';
while (!b.ended) b.step();
b.order.forEach(function (id) { var m = b.bodies[id]; pos += id + m.x.toFixed(6) + m.z.toFixed(6) + m.hp.toFixed(6); });
var s = JSON.stringify(b.summary()) + pos;
console.log(require('crypto').createHash('sha1').update(s).digest('hex').slice(0, 12), b.summary().kills.us + '/' + b.summary().kills.ge, b.time.toFixed(0));
