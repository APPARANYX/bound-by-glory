var W = require('../braid/world.js');
var b = W.createBattle({ seed: 7, scenario: 'trench', squads: 2, enemySquads: 2, perSquad: 8, duration: 150 }), rt = b.rt;
var A = b.bodies['ge-s1-m0'], B = b.bodies['ge-s1-m1'];
while (b.time < 115.3) {
  b.step();
  if (b.time < 112.5) continue;
  var it = rt.intent(B.idx);
  console.log(b.time.toFixed(1), 'A', A.x.toFixed(2), A.z.toFixed(2), A.downed ? 'down' : rt.actionName[A.idx], 'B', B.x.toFixed(2), B.z.toFixed(2), rt.actionName[B.idx], 'goal', it.move ? it.x.toFixed(1) + ',' + it.z.toFixed(1) + ' m' + it.mode : 'hold', 'd', Math.hypot(A.x - B.x, A.z - B.z).toFixed(2), 'care', B.careFor, 'door', !!(B.doorRoute || B.door), 'inHouse', !!b.terrain.buildingAt(B.x, B.z));
}
