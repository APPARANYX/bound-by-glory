var W = require('../braid/world.js'), a = process.argv.slice(2);
var CASES = { 'duel-7-1v1': { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }, 'countryside-42': { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }, 'meeting-3': { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 } };
var b = W.createBattle(Object.assign({ duration: 600 }, CASES[a[0]])), rt = b.rt, ids = a[1].split(',');
while (b.time < +a[3]) {
  b.step();
  if (b.time < +a[2] || Math.round(b.time * 10) % +(a[4] || 2)) continue;
  var line = b.time.toFixed(1);
  ids.forEach(function (id) {
    var m = b.bodies[id], it = m.alive && !m.downed ? rt.intent(m.idx) : null;
    line += ' | ' + id.slice(3) + ' ' + (m.downed ? 'DOWN' : rt.actionName[m.idx]) + ' @' + m.x.toFixed(1) + ',' + m.z.toFixed(1) + (it ? (it.move ? '>' + it.x.toFixed(1) + ',' + it.z.toFixed(1) : ' hold') + ' tr' + it.treat + ' dr' + it.drag : '') + (m.dragging ? ' DRAGGING ' + m.dragging : '') + (m.helper ? ' helper ' + m.helper : '') + (m.downed && m.draggedBy ? ' by ' + m.draggedBy : '') + (rt.i.casSub[m.idx] >= 0 ? ' cas ' + rt.ext[rt.i.casSub[m.idx]] : '');
  });
  console.log(line);
}
