// The smoke grenades of the man you play (Ivan 2026-12-31: "none of my soldiers actually had smoke grenades in their
// gear?"): counted in the gear line, readied with G after the grenade, thrown where the range is set.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');

const play = (id, more) => {
  const tick = vm.runInNewContext(
    bundle({
      ...exported.labOptions(''),
      ...exported.scenarios().get('meeting'),
      scenario: 'meeting',
      seed: 7,
      destruction: true,
      ...more
    })
  )('{}');
  let i = 0;
  return (pl = {}, render = false) => {
    const at = i++;
    if (!at) Object.assign(pl, { next: true, id });
    const view = render ? {
      cx: 0, cz: 0, s: 13.6, rot: 0, ax: 512, ay: 205,
      x0: -200, y0: 0, x1: 1224, y1: 1024, reach: 90, pack: true
    } : undefined;
    return JSON.parse(tick(JSON.stringify({ pl: { now: at * 100, ...pl }, views: 6, view, sound: { on: true, handSound: true, onHim: true, at: at / 10, x: 0, z: 0, alt: 2 } })));
  };
};
const gear = f => f.line.find(p => p[0] === 'grenade');
const clouds = f => (f.effects || []).filter(e => e[0] === 4).length;

function throwOne(id, presses, more) {
  const step = play(id, more);
  let f;
  for (let k = 0; k < 3; k++) f = step();
  const start = gear(f);
  for (let k = 0; k < presses; k++) {
    f = step({ grenade: true });
    f = step();
  }
  const ready = gear(f);
  const cues = [];
  function heard(frame) {
    for (const [key, clip] of frame.sound?.hand || []) if (!key) cues.push(clip);
    return frame;
  }
  f = heard(step({ firing: true }));
  for (let k = 0; k < 4; k++) f = heard(step());
  const after = gear(f);
  let seen = 0;
  let records;
  for (let k = 0; k < 70; k++) {
    const frame = heard(step({}, seen > 0 && !records));
    if (seen && !records) records = frame.fx.s;
    seen = Math.max(seen, clouds(frame));
  }

  if (seen) {
    if (presses === 3) assert.deepEqual(cues, ['glass']);
    else {
      const opening = more?.smokeTypes === false ? 'pop' : id.startsWith('ge') ? 'knock' : id.endsWith('m0') ? 'snap' : 'pop';
      assert.deepEqual(cues, ['toss', 'can-grass', opening]);
    }
    if (more && (more.smokeTypes === false || more.smokeArt === false)) {
      assert.equal(records.filter(r => r[0] === 1).length, 7);
    } else {
      const kind = presses === 3 ? 3 : id.startsWith('ge') ? 4 : id.endsWith('m0') ? 1 : 2;
      const plumes = records.filter(r => r[0] === 10);
      assert.deepEqual(plumes.map(r => r[4]), [kind]);
      assert.equal(plumes[0][6] < 0, kind === 2, 'only full AN-M8 carries the dense rim');
    }
  }
  if (presses === 1 && !more) {
    const prefix = id.startsWith('ge') ? 'stick-' : 'steel-';
    assert.equal(cues.length, 1);
    assert(cues[0].startsWith(prefix), id + ' missing its contact sound: ' + cues);
  }
  return { start: start[1], ready: ready.slice(1, 3), after: after[1], seen };
}

// A rifleman has his one, the sergeant two. G once readies the grenade, twice the smoke.
const rifle = throwOne('us-s0-m3', 2);
assert.match(rifle.start, /^gren 2 · AN-M8 smoke 1/);
assert.match(rifle.ready[0], /^gren 2 · AN-M8 SMOKE 1/);
assert.equal(rifle.ready[1], 'on');
assert.match(rifle.after, /^gren 2(?!.*smoke)/i, 'thrown, and the grenades are all still there');
assert.equal(rifle.seen, 1, 'one cloud');
assert.deepEqual(throwOne('us-s0-m3', 2, { smokeArt: false }), rifle);
assert.match(throwOne('us-s0-m0', 2).after, /^gren 3 · M15 smoke 1/);

// The first G is still the grenade.
const frag = throwOne('us-s0-m3', 1);
assert.match(frag.after, /^gren 1 · AN-M8 smoke 1/);
assert.equal(frag.seen, 0);

// Every German carries the 39B; with ?smokeTypes=0 it is plain smoke for all.
assert.match(throwOne('ge-s0-m0', 2).ready[0], /^gren 3 · Nb 39B SMOKE 2/);
assert.match(throwOne('us-s0-m0', 2, { smokeTypes: false }).ready[0], /^gren 3 · SMOKE 2/);

// The German sergeant's Blendkoerper (?blendkorper=0 off) comes after his smoke. A rifleman has none.
const bulb = throwOne('ge-s0-m0', 3);
assert.match(bulb.start, /^gren 3 · Nb 39B smoke 2 · Blendkörper 1$/);
assert.equal(bulb.ready[1], 'on');
assert.match(bulb.ready[0], /^gren 3 · Nb 39B smoke 2 · BLENDKÖRPER 1$/);
assert.match(bulb.after, /^gren 3 · Nb 39B smoke 2$/);
assert.equal(bulb.seen, 1);
assert.doesNotMatch(throwOne('ge-s0-m3', 1).start, /Blend/);
assert.doesNotMatch(throwOne('ge-s0-m0', 1, { blendkorper: false }).start, /Blend/);

// Thrown as short as it goes, or farther and walked into: he is blinded, told so, and the fog of war closes in to
// arm's length. The general's men keep out of their own side's cloud; the man you play goes where you steer him.
for (const range of [-20, -6]) {
  const step = play('ge-s0-m0'),
    line = (f, k) => f.line.find(p => p[0] === k),
    blind = f => /^BLINDED/.test(line(f, 'fog')[1]);
  let f;
  for (let k = 0; k < 3; k++) f = step();
  assert.ok(f.men.filter(Boolean).length > 1, 'he sees the men about him');
  for (let k = 0; k < 3; k++) {
    step({ grenade: true });
    step();
  }
  step({ range });
  step({ firing: true });
  for (let k = 0; k < 10; k++) f = step();
  if (range === -6) assert.ok(!blind(f), 'it broke well ahead of him');
  for (let k = 0; k < 90 && !blind(f); k++) f = step({ mz: 1 });
  assert.match(line(f, 'fog')[1], /^BLINDED 4[45] s$/);
  f = step();
  assert.match(f.toast.text, /^BLINDED/);
  assert.equal(f.men.filter(Boolean).length, 1, 'nobody but himself');
  f = step({ grenade: true, firing: true });
  assert.equal(line(f, 'stance')[1], 'prone');
  for (let k = 0; k < 455 && blind(f); k++) f = step();
  assert.match(line(f, 'fog')[1], /seen$/, 'and he sees again');
}

// Without the retreat smoke a rifleman has none to show; ?playerSmoke=0 shows and throws nobody's.
assert.doesNotMatch(throwOne('us-s0-m3', 1, { retreatSmoke: false }).start, /smoke/i);
const off = throwOne('us-s0-m0', 2, { playerSmoke: false });
assert.doesNotMatch(off.start + off.ready[0] + off.after, /smoke/i);
assert.equal(off.seen, 0);

// On screen an AN-M8's cloud is one full body to its rim; an M15's thins out from its middle, as the first smoke did.
// Keep the full legacy gradient check on its actual path. The default shader tag is asserted above.
function rim(id) {
  const tick = vm.runInNewContext(
    bundle({
      ...exported.labOptions(''),
      ...exported.scenarios().get('meeting'),
      scenario: 'meeting',
      seed: 7,
      smokeArt: false,
      destruction: true
    })
  )('{}');
  const view = { cx: 250, cz: 250, s: 4, rot: 0, ax: 500, ay: 500, x0: 0, y0: 0, x1: 1000, y1: 1000 };
  const step = (k, pl) => JSON.parse(tick(JSON.stringify({ pl: { now: k * 100, ...pl }, views: 1, view })));
  let f;
  for (let k = 0; k < 220; k++)
    f = step(k, k ? { grenade: k === 3 || k === 5, firing: k === 8 } : { next: true, id });
  const [cloud] = f.effects.filter(e => e[0] === 4),
    middle = f.fx.s.find(d => Math.hypot(d[1] - cloud[1], d[2] - cloud[2]) < 0.05);
  return { reach: middle[3] / cloud[3], inside: middle[10], at70: middle[15] };
}
const thick = rim('us-s0-m3'),
  thin = rim('us-s0-m0');
assert.ok(thick.reach > 1 && thick.at70 === thick.inside && thick.inside === 0.85, JSON.stringify(thick));
assert.ok(thin.reach === 0.75 && thin.at70 < 0.45 && thin.inside === 0.62, JSON.stringify(thin));

console.log('player smoke: ok');
