// Run with node braid/trucks-check.cjs: the troop trucks (trucks.js, opts.trucks) through the world's own rules.
const assert = require('node:assert/strict');
const World = require('./world.js');
const Trucks = require('./trucks.js');
const hypot = Math.hypot;

const battle = more => World.createBattle({ seed: 3, destruction: true, trucks: 2, ...more });
const run = (b, s, each) => {
  for (let i = 0; i < s * 10 && b.step(); i++) if (each && each(i / 10) === true) return true;
  return false;
};
// The trucks' own tick alone, so that nobody walks off.
function ticks(b, n) {
  for (let i = 0; i < n; i++) b.trucks.step((b.trucks.now = (b.trucks.now || b.summary().time) + 0.1));
}

{
  // Off: nothing of it is there, and the battle is as it was.
  const off = World.createBattle({ seed: 3 });
  assert.equal(off.trucks, null);
  assert.equal(off.summary().trucks, undefined);
  // On: so many a side in their park behind the start line, each on clear ground, none on another.
  const b = battle({ trucks: 3 });
  assert.equal(b.trucks.trucks.length, 6);
  for (const k of b.trucks.trucks) {
    const line = k.side ? 'ge' : 'us';
    assert.ok(k.id.startsWith(line + '-truck'), k.id);
    assert.equal(k.mission, 'park');
    for (const o of b.trucks.trucks)
      if (o !== k) assert.ok(hypot(o.x - k.x, o.z - k.z) > 6, `${k.id} on ${o.id}`);
  }
  assert.equal(Trucks.count(true), 2);
  assert.equal(Trucks.count(9), 4);
}

{
  /* A lift: a truck fetches a squad with far to go, its men climb up and sit on the benches (where its seats put
     them, and nowhere near an objective's count), it drives them and they get down about 50 m short of their ground. */
  const b = battle();
  let seen = null,
    dropped = null;
  run(b, 90, () => {
    for (const k of b.trucks.trucks) {
      const on = k.seats.filter(Boolean).map(id => b.bodies[id]);
      if (k.mission === 'drive' && on.length >= 6 && !seen) {
        seen = { k, n: on.length };
        for (let i = 0; i < k.seats.length; i++) {
          const m = k.seats[i] && b.bodies[k.seats[i]];
          if (!m) continue;
          assert.equal(m.aboard, k.id);
          assert.equal(b.rt.actionName[m.idx] === 'ride' || b.rt.actionName[m.idx] === 'board', true);
          assert.ok(hypot(m.x - k.x, m.z - k.z) < 3.2, 'on the bench');
        }
      }
      if (seen && seen.k === k && k.mission === 'return' && k.why === 'dropped' && !dropped)
        dropped = { x: k.x, z: k.z, dest: seen.k.dest || null };
    }
    return !!dropped;
  });
  assert.ok(seen, 'a squad was lifted');
  assert.ok(b.trucks.stats.lifts >= 1 && b.trucks.stats.riders.carried >= 6);
  assert.ok(dropped, 'and put down');
  // Nobody is left on it, and its men are on their feet beside it.
  assert.equal(seen.k.seats.filter(Boolean).length, 0);
  const off = b
    .bodyList(seen.k.side, true)
    .filter(m => !m.aboard && hypot(m.x - dropped.x, m.z - dropped.z) < 12);
  assert.ok(off.length >= 4, 'its men got down by it');
  const o = b.objectives.find(q => hypot(q.x - dropped.x, q.z - dropped.z) < 80);
  assert.ok(o, 'short of the ground it was sent to');
  const d = hypot(o.x - dropped.x, o.z - dropped.z);
  assert.ok(d > 35 && d < 62, `put down ${d.toFixed(0)} m from it`);
}

{
  /* Shot at: a round that the truck's side takes hurts the truck and stops it, and its men get down. A grenade beside
     it, or a shell, destroys it with whoever is on it hurt as by a burst; it stays as a wreck that blocks and gives
     cover, and another comes up from the park RESPAWN_S later. */
  const b = battle();
  run(b, 60, () => b.trucks.trucks.some(k => k.mission === 'drive' && k.seats.filter(Boolean).length >= 6));
  const k = b.trucks.trucks.find(t => t.mission === 'drive');
  assert.ok(k, 'one on its way');
  const hp = k.hp;
  b.trucks.struck(k.id, false);
  assert.equal(k.hp, hp - Trucks.HARM.round);
  ticks(b, 1);
  assert.equal(k.mission, 'halt');
  ticks(b, 60);
  assert.equal(k.seats.filter(Boolean).length, 0, 'they got down');
  assert.equal(k.mission, 'wait');
  // Back on and away it goes once all is quiet: here, on its own tick, nobody fights.
  const riders = b.bodyList(k.side, true).filter(m => b.rt.idOf(m.squad) === k.squad);
  assert.ok(riders.length >= 6);
  // A grenade on it.
  const solids = b.terrain.solids.length;
  b.trucks.blast(k.x + 0.5, k.z, false);
  assert.ok(k.hp <= Trucks.TRUCK.HP - Trucks.HARM.nearHit);
  b.trucks.blast(k.x, k.z, true, 4);
  assert.equal(k.wreck, true);
  assert.equal(k.mission, 'wreck');
  assert.equal(b.terrain.solids.length, solids + 1, 'its wreck stands there');
  assert.ok(!b.terrain.free(k.x, k.z, 0.05), 'and blocks');
  assert.equal(b.trucks.stats.lost[k.side ? 'ge' : 'us'], 1);
  const n = b.trucks.trucks.length;
  ticks(b, Trucks.MISSION.RESPAWN_S * 10 - 20);
  assert.equal(b.trucks.trucks.length, n, 'not yet');
  ticks(b, 30);
  assert.equal(b.trucks.trucks.length, n + 1, 'another came up');
  const fresh = b.trucks.trucks[n];
  assert.equal(fresh.side, k.side);
  assert.ok(fresh.mission === 'park' || fresh.mission === 'fetch', fresh.mission);
  assert.equal(b.trucks.stats.respawned, 1);
}

{
  // Destroyed with men on it: they are hurt as by the burst it makes, and the living get down.
  const b = battle();
  run(b, 60, () => b.trucks.trucks.some(k => k.mission === 'drive' && k.seats.filter(Boolean).length >= 6));
  const k = b.trucks.trucks.find(t => t.mission === 'drive'),
    on = k.seats.filter(Boolean).map(id => b.bodies[id]),
    hp = on.map(m => m.hp);
  b.trucks.blast(k.x, k.z, true, 4);
  assert.equal(k.wreck, true);
  assert.ok(
    on.some((m, i) => !m.alive || m.hp < hp[i]),
    'its men were hurt'
  );
  for (const m of on) assert.ok(!m.aboard, `${m.id} is off it`);
}

{
  // Fast only for a relief: the reserve sent in, or fresh men come up.
  const b = battle({ respawn: true });
  let relief = null;
  run(b, 300, () => {
    const k = b.trucks.trucks.find(t => t.mission === 'drive' && t.fast);
    if (k) relief = { k, sq: b.rt.ext[k.squad] };
    return !!relief;
  });
  assert.ok(relief, 'a relief went by truck');
  assert.ok(b.rt.i.role[relief.k.squad] === 1 || /-r\d+$/.test(relief.sq), relief.sq);
  assert.equal(Trucks.TRUCK.FAST[0] > Trucks.TRUCK.CRUISE[0], true);
}

{
  // The played man gets on a truck waiting in the park (F / X), rides, and jumps down when he lets go.
  const b = battle({ trucks: 3 });
  run(b, 1);
  const k = b.trucks.trucks.find(t => t.side === 0 && t.mission === 'park'),
    m = b
      .bodyList(0, true)
      .find(o => !o.aboard && b.trucks.trucks.every(t => t.squad !== b.rt.idOf(o.squad)));
  assert.ok(k && m);
  assert.ok(b.rt.possess(m.idx));
  const tail = [k.x - Math.sin(k.heading) * 3.9, k.z - Math.cos(k.heading) * 3.9];
  m.x = tail[0];
  m.z = tail[1];
  b.rt.f.x[m.idx] = m.x;
  b.rt.f.z[m.idx] = m.z;
  assert.equal(b.trucks.rideNear(m), k);
  m.wantsRide = k.id;
  assert.equal(b.trucks.climbIn(m, k), true);
  assert.equal(m.aboard, k.id);
  ticks(b, 2);
  assert.equal(m.aboard, k.id, k.mission + ' ' + k.why + ' ' + JSON.stringify(k.dest));
  m.wantsRide = null;
  ticks(b, 1);
  assert.equal(m.aboard, null);
}

{
  /* Empty trucks are shot at (Ivan 2026-12-25; ?truckTargets=0 off): an enemy who sees one in front of him, with nobody
     to aim at, makes it his mark; rounds into it strike it. */
  const b = battle();
  run(b, 1);
  const k = b.trucks.trucks.find(t => t.side === 0 && t.mission === 'park'),
    m = b.bodyList(1, true)[0];
  // Him 40 m in front of it, facing it, nothing between.
  m.x = k.x + 40;
  m.z = k.z;
  b.rt.f.x[m.idx] = m.x;
  b.rt.f.z[m.idx] = m.z;
  m.heading = Math.atan2(k.x - m.x, k.z - m.z);
  m.truckMark = null;
  const mark = b.rt.adapter.truckMark(m.id);
  if (mark) assert.equal(mark.side, 0);
  // Behind him it is no mark (beyond 30 m), and a wreck never is.
  m.heading += Math.PI;
  m.truckMark = null;
  assert.equal(b.rt.adapter.truckMark(m.id) === k, false);
  const near = b.trucks.markFor(m, () => true);
  assert.ok(
    near && near.side === 0 && hypot(near.x - m.x, near.z - m.z) <= 40.01,
    'the nearest enemy truck seen'
  );
  const hp = k.hp;
  let hits = 0;
  for (let i = 0; i < 60; i++) if (b.trucks.shotAt(k.x, k.z, 40, false) === k) hits++;
  assert.equal(hits, 60, 'every round at it lands in its box');
  assert.ok(k.hp < hp && k.hp > 0, 'struck, not lost to a few rounds: ' + k.hp);
  assert.equal(b.trucks.shotAt(k.x + 30, k.z, 40, false), null, 'beside it: nothing');
  const off = World.createBattle({ seed: 3, destruction: true, trucks: 2, truckTargets: false });
  assert.equal(off.rt.adapter.truckMark, undefined, '?truckTargets=0: no mark');
}

{
  /* Tanks go after trucks (Ivan 2026-12-25, after enemy tanks; ?tankTrucks=0 off): one that sees a truck in reach of
     its machine gun rakes it; one farther off gets a high-explosive shell, which wrecks it. */
  const strike = (more, d) => {
    const b = World.createBattle({
      seed: 3,
      trucks: 2,
      destruction: true,
      scenario: 'crossing',
      armor: 1,
      ...more
    });
    run(b, 0.5);
    for (const o of b.armor.tanks) if (o.side === 0) o.wreck = true; // no tank of theirs to fight first
    const [a, c] = b.trucks.trucks.filter(t => t.side === 0),
      k = b.armor.tanks.find(o => o.side === 1),
      mx = (a.x + c.x) / 2,
      mz = (a.z + c.z) / 2;
    for (let i = 0; i < 80; i++) {
      k.x = mx;
      k.z = mz + d;
      if (i === 0) k.heading = k.turret = Math.atan2(mx - k.x, mz - k.z);
      k.v = 0;
      k.goal = null;
      b.step();
    }
    return {
      b,
      hurt: [a, c].filter(t => t.hp < Trucks.TRUCK.HP).length,
      lost: [a, c].filter(t => t.wreck).length
    };
  };
  const far = strike({}, 130);
  assert.ok(far.lost >= 1 && far.b.armor.stats.shells.he >= 1, 'a shell at a truck out of machine-gun reach');
  const near = strike({}, 60);
  assert.ok(near.hurt >= 1 && near.b.armor.stats.truckHits > 0, 'raked in reach of its machine gun');
  const off = strike({ tankTrucks: false }, 60);
  assert.equal(off.hurt + off.b.armor.stats.truckRounds, 0, '?tankTrucks=0: left alone');
}

{
  // Replan the same trip on flat ground. A truck in the way can leave without terrain damage.
  // Grid sampling must not write to hulls owned by other vehicles.
  const b = battle({ trucks: 1 });
  const [k, other] = b.trucks.trucks;
  const hull = Object.freeze({ type: 'hull', off: false, x: 19, z: 19, reach: 3 });
  b.terrain.solids.push(hull);
  b.terrain.free = () => true;
  b.terrain.onRoad = () => false;
  other.v = 0;
  let turn = 0;
  function plan(x) {
    Object.assign(k, { x: 101, z: 101, park: [141, 101], mission: 'return', way: null, v: 0 });
    other.x = x;
    other.z = 101;
    // Arrange a return replan on this tick.
    k.n = 30 - ++turn;
    ticks(b, 1);
    assert.ok(k.way && k.way.length);
    return k.way;
  }
  const clear = plan(181);
  assert.equal(clear.length, 1);
  assert.ok(plan(121).length > 1, 'drive around a stopped vehicle');
  assert.deepEqual(plan(181), clear, 'remove the old exclusion when replanning');
}

{
  /* A truck rocking against a corner (back off, forward, the same corner) is stuck too (?truckGain=0 off): its men
     get down once it has not made a truck length in GIVE_S. Countryside 29: us-truck1 sat 195 s full before. */
  const stuckFor = more => {
    const b = World.createBattle({
        scenario: 'countryside',
        seed: 29,
        trucks: 2,
        destruction: true,
        ...more
      }),
      mark = {};
    let worst = 0;
    for (let i = 0; i < 3000 && b.step(); i++)
      for (const k of b.trucks.trucks) {
        const going = k.mission === 'drive' && k.seats.some(Boolean) && !k.wreck,
          m = mark[k.id];
        if (!going) mark[k.id] = null;
        else if (!m || hypot(k.x - m.x, k.z - m.z) >= 2 * Trucks.TRUCK.half[0])
          mark[k.id] = { x: k.x, z: k.z, t: i / 10 };
        else worst = Math.max(worst, i / 10 - m.t);
      }
    return { worst, stuck: b.trucks.stats.stuck };
  };
  // (The old routing, which leaves it rocking there: the rule is tried on its own.)
  const on = stuckFor({ truckRoute: false });
  assert.ok(on.worst <= Trucks.MISSION.GIVE_S + 1, 'full and making no ground for ' + on.worst + ' s');
  assert.ok(on.stuck >= 1, 'gave up there: ' + on.stuck);
  assert.ok(stuckFor({ truckRoute: false, truckGain: false }).worst > 60, '?truckGain=0: as it was');
  /* Routing (?truckRoute=0 off): its way keeps its width clear, a caught corner is worked round (backing on the lock
     that sets it up best for its way) and kept off next time; the same truck gets on its way. */
  const routed = stuckFor({});
  assert.equal(routed.stuck, 0, 'routed, it gave up ' + routed.stuck + ' times');
  assert.ok(routed.worst < 25, 'routed, no ground for ' + routed.worst + ' s');
}

{
  /* Grace in the hedges (bocage lanes; ?laneGrace=0 off): poses near a hedgerow bank that only fit by brushing into
     it, none such by a wall, and never into an orchard or forest tree. */
  const on = battle({ scenario: 'bocage', seed: 2 }),
    off = battle({ scenario: 'bocage', seed: 2, laneGrace: false }),
    differ = (type, onB = on, offB = off) => {
      let n = 0,
        tried = 0;
      for (const f of onB.terrain.features.filter(g => g.type === type).slice(0, 40))
        for (let i = 0; i < 40; i++) {
          const a = (i * 2.399) % (2 * Math.PI),
            r = 2 + (i % 5),
            x = f.x + r * Math.sin(a),
            z = f.z + r * Math.cos(a),
            h = (i * 0.7) % (2 * Math.PI);
          tried++;
          const g = onB.trucks.fits(x, z, h),
            o = offB.trucks.fits(x, z, h);
          assert.ok(g || !o, 'grace never takes room away');
          if (g && !o) n++;
        }
      return { n, tried };
    };
  const bank = differ('hedgerow');
  assert.ok(bank.n > 0, 'a corner may brush a bank: ' + JSON.stringify(bank));
  const trees = differ('hedge');
  assert.equal(trees.n, 0, 'never into a tree: ' + JSON.stringify(trees));
  for (const type of ['cwall', 'bwall', 'building']) assert.equal(differ(type).n, 0, 'never into a ' + type);
  const lowOn = battle({ scenario: 'meeting', seed: 2 }),
    lowOff = battle({ scenario: 'meeting', seed: 2, laneGrace: false }),
    low = differ('hedge', lowOn, lowOff);
  assert.ok(low.n > 0, 'a low hedge still brushes: ' + JSON.stringify(low));
}

console.log('trucks-check: ok');
