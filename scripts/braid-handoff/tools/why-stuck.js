/* Why men are stuck (the #905 Fix 4 definition): for the first stuck window
   of each man, the actions and goals he had in it. node .pto/why-stuck.js <root> <scenario> <seed> <squads> [seconds] */
var a = process.argv.slice(2),
  W = require(require('path').resolve(a[0]) + '/braid/world.js');
var o = { scenario: a[1], seed: +a[2], duration: +(a[4] || 600) };
if (a[3] !== '-') o.squads = o.enemySquads = +a[3];
var b = W.createBattle(o),
  rt = b.rt,
  men = {},
  out = [];
function goalOf(body, it) {
  var r = rt.goalResults[body.idx];
  if (r && r.requestedX === it.x && r.requestedZ === it.z && r.status === 'accepted') return { x: r.x, z: r.z };
  return { x: it.x, z: it.z };
}
while (!b.ended) {
  b.step();
  for (var k = 0; k < b.order.length; k++) {
    var m = b.bodies[b.order[k]],
      it = m.alive && !m.downed ? rt.intent(m.idx) : null;
    if (!it || !it.move) {
      delete men[m.id];
      continue;
    }
    var g = goalOf(m, it),
      w = men[m.id] || (men[m.id] = { s: [], done: false, travel: 0, lx: m.x, lz: m.z });
    w.travel += Math.hypot(m.x - w.lx, m.z - w.lz);
    w.lx = m.x;
    w.lz = m.z;
    w.s.push({ t: b.time, x: m.x, z: m.z, act: rt.actionName[m.idx], mode: it.mode, gx: g.x, gz: g.z, travel: w.travel, task: rt.tasks[m.idx] ? rt.tasks[m.idx].roleCode : -1, uf: rt.i.underFire[m.idx], contact: rt.f.contactAt ? b.time - rt.f.contactAt[m.idx] : null });
    while (w.s.length > 1 && w.s[1].t <= b.time - 8 + 1e-6) w.s.shift();
    var f = w.s[0];
    if (w.done || b.time - f.t < 8 - 1e-6) continue;
    var gd = Math.hypot(g.x - m.x, g.z - m.z),
      net = Math.hypot(m.x - f.x, m.z - f.z);
    if (gd <= 3 || net >= 1) continue;
    w.done = true;
    var seq = [],
      goals = [];
    w.s.forEach(function (q) {
      var lab = q.act + '/' + q.mode;
      if (!seq.length || seq[seq.length - 1] !== lab) seq.push(lab);
      var last = goals[goals.length - 1];
      if (!last || Math.hypot(last.x - q.gx, last.z - q.gz) > 1) goals.push({ x: q.gx, z: q.gz, t: q.t });
    });
    out.push({
      id: m.id,
      t: +b.time.toFixed(1),
      gross: +(w.travel - f.travel).toFixed(1),
      net: +net.toFixed(2),
      goalD: +gd.toFixed(1),
      seq: seq.slice(0, 8).join(' > '),
      goals: goals.length,
      task: f.task,
      underFire: w.s.some(function (q) { return q.uf; }),
      stance: m.stance,
      inHouse: !!b.terrain.buildingAt(m.x, m.z)
    });
  }
}
console.log(JSON.stringify({ case: a.slice(1, 4).join('-'), stuckMen: out.length, events: out }));
