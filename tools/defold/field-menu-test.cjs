// Offline deployment checks against the same factory the Defold worker runs.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');
const options = {
  ...exported.labOptions(),
  ...exported.scenarios().get('meeting'),
  scenario: 'meeting',
  seed: 7,
  destruction: true,
  trueFlight: true
};

// Fixture access stays here. No debug command or mutable world reference ships in the protocol.
const source = bundle(options);
assert.equal(source.match(/return tick;/g)?.length, 1);
const make = vm.runInNewContext(source.replace('return tick;', 'tick.testBattle=b;return tick;'));
function battle() {
  const tick = make('{}');
  const b = tick.testBattle;
  const send = input => JSON.parse(tick(JSON.stringify(input)));
  const field = (side, id, group) => {
    const before = b.time;
    const data = send({ field: { side, id, group }, packet: 2, views: 6 });
    assert.equal(b.time, before, 'a menu request cannot advance the battle');
    for (const key of ['men', 'views', 'setup', 'pools', 'effects', 'living', 'squads'])
      assert.ok(!(key in data), 'spectator field leaked into menu: ' + key);
    return data;
  };
  function reject(side, id, group) {
    const previous = b.rt.player;
    const result = field(side, id, group);
    assert.ok(!result.ok && typeof result.error === 'string' && result.error.length, id);
    assert.equal(b.rt.player, previous, 'failed request must preserve control');
    assert.ok(result.groups.length, 'rejection refreshes the roster');
    return result;
  }
  return { b, send, field, reject };
}
const men = data => data.groups.flatMap(g => g.men);
const state = (data, id) => men(data).find(m => m.id === id).state;
const us = battle();
const ge = battle();

// Inspecting both rosters cannot consume a one-shot packet, alter the seed or acquire a soldier.
for (const [side, prefix] of ['us', 'ge'].entries()) {
  const data = us.field(side);
  assert.equal(data.side, side);
  assert.equal(data.time, 0);
  assert.equal(data.size, us.b.size);
  assert.equal(data.groups.length, 5);
  assert.equal(new Set(men(data).map(m => m.id)).size, 40);
  for (const group of data.groups) {
    assert.ok(group.id.startsWith(prefix + '-'));
    assert.equal(group.men.length, 8);
    for (const m of group.men) {
      assert.ok(m.id.startsWith(group.id + '-'));
      assert.equal(m.state, 'ai');
      assert.equal(m.role, us.b.bodies[m.id].role);
      assert.ok(m.weapon, 'missing issued weapon or kit for ' + m.id);
    }
  }
  assert.deepEqual(data.contacts, []);
  assert.equal(us.b.rt.player, -1);
}
for (const request of [
  { peek: true, packet: 2, views: 2 },
  { packet: 2, views: 2 }
]) {
  const packet = us.send(request);
  assert.ok(!('field' in packet));
  assert.deepEqual(packet, ge.send(request), 'menu reads changed the normal packet');
}

// An unseen man and true ownership can move without changing anything on the player's map.
{
  const { b, field, reject } = us;
  const { rt } = b;
  const other = b.bodies['ge-s0-m1'];
  const before = field(0);
  other.x = 391.5;
  other.z = 398.5;
  b.objectives[0].owner = 'ge';
  rt.objective('A').owner = 'ge';
  assert.deepEqual(field(0), before);
  assert.equal(before.objectives.find(o => o.id === 'A').owner, null);
  rt.objBelief[rt.idOf('us-hq')] = { A: { owner: 'us', t: rt.t } };
  assert.equal(field(0).objectives.find(o => o.id === 'A').owner, 'us');
  assert.equal(field(1).objectives.find(o => o.id === 'A').owner, null);

  reject(0, 'us-s0-m999', 'us-s0');
  reject(0, 'constructor', 'us-s0');
  reject(0, 'us-s0-m1');
  reject(0, 'ge-s0-m1', 'ge-s0');
  assert.equal(field(0, 'us-s0-m1', 'us-s0').ok, true);
  assert.equal(rt.player, b.bodies['us-s0-m1'].idx);
  reject(0, 'us-s0-m1', 'us-s0');
  reject(0, 'us-s1-m1', 'us-s0');
  reject(1, 'ge-s0-m1', 'ge-s0');
  assert.equal(field(1).side, 0, 'cannot scout by changing sides');

  // The field map shows the report, even though its subject now stands elsewhere.
  rt.upsertTrack(rt.player, other.idx, 117, 289, 0, 0, 0.8, 1, rt.t);
  const contact = field(0).contacts.find(c => c.x === 117 && c.z === 289);
  assert.ok(contact && contact.source === 'told' && contact.age === 0, 'no relayed contact');
  assert.ok(!('id' in contact) && !('sub' in contact), 'a report revealed its subject');
  other.x = 245;
  assert.deepEqual(field(0).contacts, [contact]);
  assert.equal(field(0, 'us-s1-m2', 'us-s1').ok, true);
  const after = field(0);
  assert.equal(state(after, 'us-s0-m1'), 'ai');
  assert.equal(state(after, 'us-s1-m2'), 'you');
  assert.equal(men(after).filter(m => m.state === 'you').length, 1);
  assert.equal(rt.ext[rt.player], 'us-s1-m2');
  assert.ok(rt.actionName[b.bodies['us-s0-m1'].idx] !== 'player');
  const frame = us.send({ pl: { now: 200 }, views: 2, packet: 2 });
  assert.ok(frame.player > 0 && frame.views.every(v => v.c), 'no player camera after handoff');

  // A newly delivered situation report must not renew an expired or undated sighting.
  // Advance only the fixture's evidence clock. No further simulation ticks follow.
  rt.t = 40;
  const fix = { x: 188, z: 133, t: 39, src: 38 };
  const contactAt = observedAt => ({ ...fix, contact: { x: 170, z: 207, observedAt } });
  rt.reports[rt.idOf('us-hq')] = {
    'us-s0': contactAt(34),
    'us-s2': contactAt(4),
    'us-s3': contactAt(undefined),
    'us-s4': contactAt(39)
  };
  const reported = field(0);
  assert.deepEqual(reported.groups.find(g => g.id === 'us-s0').at, [188, 133, 2]);
  assert.deepEqual(reported.contacts, [{ x: 170, z: 207, source: 'report', age: 6 }]);
  rt.t += 31;
  assert.deepEqual(field(0).contacts, []);
}

// A casualty clears rt.player. The faction must remain locked until the battle is replaced.
{
  const { b, field, reject } = ge;
  const { rt } = b;
  const down = b.bodies['ge-s0-m1'],
    dead = b.bodies['ge-s0-m2'];
  assert.equal(field(1, down.id, 'ge-s0').ok, true);
  assert.equal(rt.player, down.idx);
  down.downed = true;
  rt.signal(down.idx, 'incapacitated');
  dead.alive = false;
  rt.signal(dead.idx, 'death');
  assert.equal(rt.player, -1);
  assert.equal(state(reject(1, down.id, 'ge-s0'), down.id), 'down');
  assert.equal(state(reject(1, dead.id, 'ge-s0'), dead.id), 'dead');
  reject(0, 'us-s0-m1', 'us-s0');
  assert.equal(field(0).side, 1);
  // A survivor reassigned after selection is no longer in the original squad.
  rt.reparent(b.bodies['ge-s1-m3'].idx, rt.idOf('ge-s2'));
  reject(1, 'ge-s1-m3', 'ge-s1');
  assert.equal(field(1, 'ge-s1-m3', 'ge-s2').ok, true);
  assert.equal(rt.ext[rt.player], 'ge-s1-m3');
  Object.defineProperty(b, 'ended', { value: true });
  reject(1, 'ge-s1-m4', 'ge-s1');
}
console.log(
  'Meeting 7 field menu passed: packet parity, both rosters, reports, takeover, casualties and side lock'
);
