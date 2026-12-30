// Exercise the actual room and snapshot codec without opening a listening port.
import assert from 'node:assert/strict';
import { Room, validInput } from './room.mjs';
import { decode } from './public/snapshot.mjs';

const frame = (tick, key) => decode(tick.frames.find(f => f.key === key).bytes);
const command = (seq, extra) => ({ type: 'input', seq, x: 0, z: 0, aim: 0, stance: 0, ...extra });
const body = (r, key) => r.seats.get(key).body;

// Stage positions or a casualty only. Visibility, control, treatment and all
// subsequent movement are decided by the real world on its normal clock.
function place(r, m, x, z) {
  r.world.rt.f.x[m.idx] = m.x = x;
  r.world.rt.f.z[m.idx] = m.z = z;
}
function down(r, m) {
  m.downed = true;
  m.hp = 14;
  r.world.rt.signal(m.idx, 'incapacitated');
}

{
  for (const squads of [0, 1.5, 26]) assert.throws(() => new Room({ squads }), /squads/);
  const r = new Room();
  assert.equal(r.deploy('invalid', 'other'), null);
  const ids = new Set();
  for (let k = 0; k < 400; k++) {
    const s = r.deploy(k, 'auto');
    assert.equal(s.team, k % 2);
    assert.equal(s.squad, 1 + Math.floor(k / 16));
    assert.ok(s.weapon);
    ids.add(s.id);
  }
  assert.equal(ids.size, 400);
  assert.equal(r.info.capacity, 400);
  assert.equal(r.deploy(400, 'auto'), null);
  assert.equal(r.deploy(0, 'ge'), null);
  const tick = r.tick(0);
  assert.equal(tick.frames.length, 400);
  const last = frame(tick, 399);
  assert.equal(last.players, 400);
  assert.deepEqual(last.alive, [200, 200]);
  const id = body(r, 399).idx;
  assert.ok(id > 255 && last.bodies.some(b => b.id === id && b.human && b.squad === 25));
  r.leave(399);
  assert.equal(r.world.rt.isRemote(id), false);
  assert.equal(r.deploy(400, 'us'), null);
  assert.equal(r.deploy(400, 'auto').id, id);
}

{
  const r = new Room({ squads: 1 });
  assert.equal(r.input('unknown', command(1), 0), false);
  const p = r.deploy('a', 'us');
  const m = body(r, 'a'),
    rt = r.world.rt;
  for (const invalid of [
    null,
    {},
    ...[
      { type: 'state' },
      { seq: -1 },
      { seq: 1.1 },
      { seq: 2 ** 53 },
      { x: NaN },
      { z: -1.01 },
      { aim: Infinity },
      { aim: 7 },
      { stance: 3 },
      { sprint: 1 },
      { fire: 'yes' },
      { treat: 2 },
      { id: p.id },
      { hp: 77 },
      { team: 1 },
      { target: 3 }
    ].map(v => command(1, v))
  ]) {
    assert.equal(validInput(invalid), false);
    assert.equal(r.input('a', invalid, 0), false);
  }
  const { x, z } = m;
  assert.ok(r.input('a', command(2, { x: 1, z: 1, steady: true, treat: true }), 0));
  assert.equal(r.input('a', command(2), 100), false);
  assert.equal(r.input('a', command(1), 200), false);
  r.tick(300);
  const it = rt.intent(m.idx);
  assert.equal(it.mode, 'slow');
  assert.equal(it.treat, -1);
  assert.ok(it.steady && it.move);
  assert.ok(Math.abs(Math.hypot(it.x - x, it.z - z) - 5) < 1e-6);
  r.tick(351);
  assert.equal(rt.intent(m.idx).move, false);
  assert.equal(rt.intent(m.idx).steady, false);
  // A brief click between steps survives once, a stale press never fires.
  assert.ok(r.input('a', command(3, { fire: true }), 400));
  r.tick(800);
  assert.equal(rt.intent(m.idx).fire, 0);
  assert.ok(r.input('a', command(4, { fire: true }), 850));
  assert.ok(r.input('a', command(5), 890));
  r.tick(900);
  assert.equal(rt.intent(m.idx).fire, 3);
  r.tick(1000);
  assert.equal(rt.intent(m.idx).fire, 0);
  r.leave('a');
  assert.equal(r.input('a', command(6), 1100), false);
  r.tick(1100);
  assert.equal(rt.intent(p.id).direct, false);
  assert.notEqual(rt.actionName[p.id], 'player');
}

{
  const r = new Room({ squads: 2 });
  const us = r.deploy('a', 'us'),
    squad = r.deploy('b', 'us'),
    ge = r.deploy('e', 'ge');
  const me = body(r, 'a'),
    them = body(r, 'e'),
    other = r.world.bodies['us-s1-m0'];
  place(r, body(r, 'b'), 255, 30);
  place(r, other, 270, 30);
  const first = r.tick(0);
  const opening = frame(first, 'a');
  assert.deepEqual(
    opening.owners,
    r.world.objectives.map(o => o.owner)
  );
  assert.equal(opening.ammo, me.ammo);
  assert.equal(opening.hp, me.hp);
  assert.ok(opening.bodies.some(m => m.id === squad.id && m.squad === us.squad && m.human));
  assert.ok(!opening.bodies.some(m => m.side === 1 || m.id === other.idx));
  assert.throws(() => decode(first.frames[0].bytes.slice(0, -1)));
  place(r, them, me.x, me.z + 10);
  const contact = r.tick(100);
  const enemy = frame(contact, 'a').bodies.find(m => m.id === ge.id);
  assert.ok(me.visible.has(ge.id));
  assert.equal(enemy.squad, 0);
  assert.equal(enemy.human, false);
  assert.equal(enemy.hp, undefined);
  assert.equal(enemy.ammo, undefined);
  assert.ok(!frame(contact, 'b').bodies.some(m => m.id === ge.id));
  down(r, them);
  const seen = r.tick(200);
  assert.ok(frame(seen, 'a').bodies.some(m => m.id === ge.id && m.downed));
  assert.deepEqual(
    frame(seen, 'e').bodies.map(m => m.id),
    [ge.id]
  );
  place(r, them, me.x, me.z + 90);
  assert.ok(!frame(r.tick(300), 'a').bodies.some(m => m.id === ge.id));
  // A casualty can take a free ally, never swap sides or reuse an old command.
  assert.equal(r.input('e', command(1), 350), false);
  assert.ok(r.input('a', command(12, { fire: true }), 350));
  down(r, me);
  const replacement = r.deploy('a', 'ge');
  assert.equal(replacement.team, us.team);
  assert.equal(replacement.squad, us.squad);
  assert.notEqual(replacement.id, us.id);
  assert.equal(r.status().players, 3);
  assert.equal(r.world.rt.isRemote(us.id), false);
  assert.equal(r.world.rt.isRemote(replacement.id), true);
  assert.equal(r.input('a', command(12, { fire: true }), 360), false);
  r.tick(400);
  assert.equal(r.world.rt.intent(replacement.id).fire, 0);
}

{
  const r = new Room({ squads: 1 });
  for (let k = 0; k < 8; k++) r.deploy(k, 'us');
  const patient = body(r, 0),
    medic = body(r, 7);
  assert.equal(medic.role, 4);
  place(r, patient, medic.x + 1.2, medic.z);
  assert.ok(r.input(0, command(1, { fire: true }), 0));
  down(r, patient);
  assert.equal(r.deploy(0, 'auto'), null);
  assert.equal(r.deploy('new', 'us'), null);
  for (let t = 0; t < 85; t++) {
    assert.ok(r.input(7, command(t, { treat: true }), 100 * t));
    const tick = r.tick(t * 100);
    if (t === 0) {
      assert.equal(frame(tick, 7).ammo, medic.sidearm.ammo);
      assert.equal(r.world.rt.intent(medic.idx).treat, patient.idx);
      assert.equal(r.world.rt.isRemote(patient.idx), false);
    }
  }
  assert.equal(r.world.stats.care.returned.us, 1);
  assert.equal(patient.downed, false);
  // A dressed soldier may still be below full health. He must not
  // monopolize the medic if another nearby comrade needs aid.
  assert.equal(r.world.rt.intent(medic.idx).treat, -1);
  const next = body(r, 2);
  place(r, next, medic.x - 1.5, medic.z);
  down(r, next);
  r.tick(8500);
  assert.equal(r.world.rt.intent(medic.idx).treat, next.idx);
  assert.equal(body(r, 0), patient);
  assert.equal(r.world.rt.isRemote(patient.idx), true);
  assert.equal(r.world.rt.intent(patient.idx).fire, 0);
  assert.equal(r.input(0, command(1), 8600), false);
  assert.ok(r.input(0, command(2), 8600));
}

{
  const r = new Room({ squads: 1, duration: 0.2 });
  r.deploy(0, 'auto');
  assert.equal(r.tick(0).state.ended, false);
  const end = r.tick(100);
  assert.equal(end.state.ended, true);
  assert.equal(end.winner, 'draw');
  assert.equal(r.deploy(1, 'auto'), null);
  assert.equal(r.input(0, command(1), 200), false);
  assert.equal(r.tick(200).state.time, 0.2);
}
console.log('BRAID room passed (200v200, input expiry, personal views, handoff, revive, round end)');
