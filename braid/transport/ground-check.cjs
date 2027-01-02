// Single deterministic fixture. BASE_BRAID_ROOT may point to a clean control checkout.
const assert = require('node:assert/strict');
const path = require('node:path');
function sample(root, observedAim) {
  const world = require(path.join(root, 'braid/world.js')).createBattle({
    seed: 7,
    scenario: 'meeting',
    observedAim
  });
  const seen = new Set();
  let aimed = 0,
    corrected = 0;
  for (let n = 0; n < 1100; n++) {
    world.step();
    for (const f of world.effects) {
      if (f.kind !== 'shot' || seen.has(f)) continue;
      seen.add(f);
      if (Number.isFinite(f.elevation)) aimed++;
      if (f.corrections > 0) corrected++;
    }
    if (corrected >= 4) break;
  }
  return { shots: seen.size, aimed, corrected, positions: world.bodyList().map(m => [m.x, m.z, m.hp]) };
}
const head = path.resolve(__dirname, '../..');
const off = sample(head, false),
  on = sample(head, true);
assert(off.shots > 0 && off.aimed === 0 && off.corrected === 0);
assert(on.aimed > 0 && on.corrected > 0);
if (process.env.BASE_BRAID_ROOT)
  assert.deepEqual(off, sample(path.resolve(process.env.BASE_BRAID_ROOT), false));
console.log({
  defaultShots: off.shots,
  aimed: on.aimed,
  corrected: on.corrected,
  controlCompared: !!process.env.BASE_BRAID_ROOT
});
