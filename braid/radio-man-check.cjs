'use strict';
// radioMan (Ivan 2026-12-31, logic review item 12): a squad's radio is its sergeant's.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');

function rig(radioMan) {
  const b = createBattle({ scenario: 'meeting', seed: 3, ...(radioMan == null ? {} : { radioMan }) });
  const rt = b.rt;
  const sarge = Object.values(b.bodies).find(m => m.side === 0 && m.role === 3);
  const squad = rt.i.parent[sarge.idx],
    hq = rt.i.parent[squad];
  const last = () => rt.mailHeap.a.reduce((x, m) => (!x || m.seq > x.seq ? m : x), null);
  const sendAt = () => {
    const n = rt.stats.messages;
    rt.send(hq, squad, 'note', { x: 1 }, 'radio');
    return rt.stats.messages > n ? last().at - rt.t : null;
  };
  return { b, rt, sarge, squad, hq, sendAt };
}

// Off: radio whoever is left.
{
  const { rt, sarge, sendAt } = rig(false);
  assert.equal(rt.flags.radioMan, undefined);
  const before = sendAt();
  rt.signal(sarge.idx, 'death', {});
  const after = sendAt();
  assert.ok(before >= 1.4 && before <= 1.8 && after >= 1.4 && after <= 1.8, 'off: radio either way');
}
// On: radio while the sergeant lives; then a runner or voice, by distance, or nothing past runner range.
{
  const { rt, sarge, squad, hq, sendAt } = rig(true);
  assert.equal(rt.flags.radioMan, true);
  assert.ok(rt.hasRadio(squad) && rt.hasRadio(hq));
  let sent = 0;
  for (let k = 0; k < 200; k++) {
    const d = sendAt();
    if (d != null) {
      sent++;
      assert.ok(d >= 1.4 && d <= 1.8, 'on, sergeant alive: radio');
    }
  }
  console.log('on: 200 radio messages, delivered', sent, 'lost', rt.stats.radioLost || 0);
  assert.ok(sent > 170 && sent < 200, 'on: about one in twenty is lost');
  rt.signal(sarge.idx, 'death', {});
  assert.equal(rt.hasRadio(squad), false, 'on: his set went with him');
  const d = Math.hypot(rt.f.x[hq] - rt.f.x[squad], rt.f.z[hq] - rt.f.z[squad]);
  const after = sendAt();
  console.log('on, sergeant dead:', d.toFixed(0), 'm from HQ, delay', after);
  if (d > 180) assert.equal(after, null, 'past runner range: it does not arrive');
  else
    assert.ok(
      after !== null && Math.abs(after - (d > 90 ? Math.min(16, 2 + d / 12) : 0.25 + d * 0.012)) < 0.1
    );
  assert.ok(rt.stats.radioless >= 1);
}
// Off is the battle without it.
{
  const bare = battleOptions({ scenario: 'meeting', seed: 3, search: '' });
  delete bare.radioMan;
  const a = createBattle({ ...bare, duration: 120 }),
    o = createBattle({ ...bare, radioMan: false, duration: 120 }),
    on = createBattle({ ...bare, radioMan: true, duration: 120 });
  for (let t = 0; t < 1200; t++) {
    a.step();
    o.step();
    on.step();
  }
  assert.deepEqual(o.summary(), a.summary(), 'radioMan false is the battle without it');
  console.log('120 s on: radio lost', on.rt.stats.radioLost || 0, 'radioless', on.rt.stats.radioless || 0);
  assert.ok((on.rt.stats.radioLost || 0) > 0);
}
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).radioMan, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?radioMan=0' }).radioMan, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-radio-man' }).radioMan, false);
console.log('radio-man-check ok');
