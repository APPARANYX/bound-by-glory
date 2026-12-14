// Break-crawl census (#905, after #951): every spell of a man on break crawling to a goal, and whether he closes
// on it. Observer only: reads the runtime after each step, writes nothing back.
//
//   BRAID_ROOT=<tree> [WEAPONS=0] [NK=.. SEED=..] node nudge.js break-crawl.js <case> [seed]
//
// A crawl tick: alive, not downed, action 'break', moving (i.move 1) in crawl mode (moveMode 0). A spell is a run
// of crawl ticks of one man; a break of up to 1 s joins two runs. Within a spell, a goal is the move intent
// (intentX/Z); it changes when the intent moves more than 0.5 m. Per spell:
//   d0, dEnd, dMin   distance to the current goal at the start, end, and least (m)
//   approach         sum over goals of (distance at its first tick - at its last tick) (m)
//   away             largest rise of the distance to one goal above its least so far (m)
//   stall8           a window of 8 s on one goal in which he closed less than 1 m (a crawl makes 0.35 m/s = 2.8 m)
//   speed            path length / duration (m/s)
//   stress, uf       mean stress, share of ticks under fire
//   goals, accepted  goal changes, share of ticks the world reported the goal accepted
//   end              reached (within 1.4 m of the goal when he stopped), stopped (still on break, short of it),
//                    action (left break), down (wounded or killed), over (battle end)
'use strict';
var path = require('path');
var W = require(path.join(path.resolve(process.env.BRAID_ROOT), 'braid', 'world.js'));
var CASES = {
  'countryside-1': { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 },
  'countryside-7': { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 },
  'countryside-11': { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 },
  'countryside-42': { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 },
  'meeting-3': { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 },
  'meeting-7': { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 },
  'defense-7-5v5': { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 },
  'village-7-3v3': { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 },
  'strongpoint-7-3v3': { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 },
  'trench-7-2v2': { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 },
  'duel-7-1v1': { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 },
  'open-cover-7-1v1': { scenario: 'open-cover', seed: 7, squads: 1, enemySquads: 1 },
  'cutoff-7-1v2': { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }
};
var label = process.argv[2],
  seed = process.argv[3];
if (!CASES[label]) {
  console.error('unknown case ' + label);
  process.exit(2);
}
var o = Object.assign({ duration: 600 }, CASES[label]);
if (seed) o.seed = +seed;
if (process.env.WEAPONS === '0') o.weapons = false;
var b = W.createBattle(o),
  rt = b.rt,
  f = rt.f,
  I = rt.i;
var men = b.order.map(id => b.bodies[id]);
var open = {},
  spells = [];
var r1 = v => Math.round(v * 10) / 10,
  r2 = v => Math.round(v * 100) / 100;
function close(s, end) {
  var dur = s.last - s.t0;
  if (dur < 1) return; // a crawl of under a second is a step, not a spell
  var goals = s.goals,
    g = goals[goals.length - 1];
  spells.push({
    id: s.id,
    t0: r1(s.t0),
    t1: r1(s.last),
    dur: r1(dur),
    x: r1(s.x0),
    z: r1(s.z0),
    d0: r2(goals[0].d0),
    dEnd: r2(g.d),
    dMin: r2(
      Math.min.apply(
        null,
        goals.map(q => q.dMin)
      )
    ),
    approach: r2(goals.reduce((a, q) => a + (q.d0 - q.d), 0)),
    away: r2(
      Math.max.apply(
        null,
        goals.map(q => q.away)
      )
    ),
    stall8: s.stall8,
    speed: r2(s.path / dur),
    stress: r2(s.stress / s.n),
    uf: r2(s.uf / s.n),
    goals: goals.length,
    accepted: r2(s.acc / s.n),
    end: end
  });
}
for (var tick = 0; tick < 6000 && !b.over; tick++) {
  b.step();
  var t = b.time;
  men.forEach(m => {
    var i = m.idx,
      s = open[m.id];
    var crawl =
      m.alive && !m.downed && rt.actionName[i] === 'break' && I.move[i] === 1 && I.moveMode[i] === 0;
    if (!crawl) {
      if (s && t - s.last > 1) {
        close(
          s,
          !m.alive || m.downed
            ? 'down'
            : s.reach
              ? 'reached'
              : rt.actionName[i] !== 'break'
                ? 'action'
                : 'stopped'
        );
        delete open[m.id];
      }
      return;
    }
    var gx = f.intentX[i],
      gz = f.intentZ[i],
      d = Math.hypot(m.x - gx, m.z - gz);
    if (!s)
      s = open[m.id] = {
        id: m.id,
        t0: t,
        x0: m.x,
        z0: m.z,
        goals: [],
        path: 0,
        n: 0,
        stress: 0,
        uf: 0,
        acc: 0,
        stall8: false
      };
    var g = s.goals[s.goals.length - 1];
    if (!g || Math.hypot(g.x - gx, g.z - gz) > 0.5) {
      g = { x: gx, z: gz, d0: d, d: d, dMin: d, away: 0, hist: [] };
      s.goals.push(g);
    }
    g.d = d;
    if (d < g.dMin) g.dMin = d;
    if (d - g.dMin > g.away) g.away = d - g.dMin;
    g.hist.push({ t: t, d: d });
    while (g.hist.length && t - g.hist[0].t > 8 + 1e-6) g.hist.shift();
    if (g.hist.length && t - g.hist[0].t >= 8 - 1e-6 && g.hist[0].d - d < 1) s.stall8 = true;
    if (s.px !== undefined) s.path += Math.hypot(m.x - s.px, m.z - s.pz);
    s.px = m.x;
    s.pz = m.z;
    s.n++;
    s.stress += f.stress[i];
    s.uf += I.underFire[i] ? 1 : 0;
    var gr = rt.goalResults && rt.goalResults[i];
    if (gr && gr.status === 'accepted') s.acc++;
    s.reach = d < 1.4;
    s.last = t;
  });
}
Object.keys(open).forEach(id => close(open[id], 'over'));
var sum = { spells: spells.length, stall8: 0, away1: 0, reached: 0, seconds: 0, stallSeconds: 0 };
spells.forEach(q => {
  sum.seconds += q.dur;
  if (q.stall8) {
    sum.stall8++;
    sum.stallSeconds += q.dur;
  }
  if (q.away >= 1) sum.away1++;
  if (q.end === 'reached') sum.reached++;
});
sum.seconds = r1(sum.seconds);
sum.stallSeconds = r1(sum.stallSeconds);
console.log(JSON.stringify({ label: label + (seed ? '-s' + seed : ''), summary: sum, spells: spells }));
