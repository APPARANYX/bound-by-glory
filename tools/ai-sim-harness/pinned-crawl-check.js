#!/usr/bin/env node
'use strict';
/* #879 (#1041 belief-case count, Kit run 50056330549: being pinned held the most men under fire who had a usable slot
   and never started a move). With ?pinnedCrawl on (default), a pinned man in the open with a usable cover slot within
   6 m crawls to it; ?pinnedCrawl=0 holds him where he lies, as before. Under the real tactical controller. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}

/* The single-soldier lab, the wall level with his start (coverOffsetM 0), the man `back` metres behind it, his
   target 35 m off. `pin` re-pins him every step (suppressedUntil 1.5 s ahead, a long rifle pin). */
function staged(flag, back, pin, setup) {
  const w = range('labMode=soldier&labRole=rifleman' + flag, { controller: true });
  w.lab.configure({ targetDistanceM: 35, coverOffsetM: 0 });
  w.lab.reset();
  const man = w.sim.rosterOf('us')[0];
  if (!w.root.BattleTacticalController.controls(w.sim, man.squad))
    w.root.BattleModules.runHook('onBattleStart', w.sim, {});
  man.root.position.z -= back;
  // setup may return a per-step hook, run before each step (after the pin).
  const each = setup ? setup(w, man) : null;
  const start = { x: man.root.position.x, z: man.root.position.z },
    frames = [];
  let firstCover = null,
    crawl = null,
    crawling = 0,
    slot = null;
  for (let i = 0; i < 120; i++) {
    if (pin) man.suppressedUntil = w.sim.time + 1.5;
    if (typeof each === 'function') each(w, man);
    w.lab.advance(1);
    const p = man.root.position;
    if (firstCover == null && w.root.BattleObstacleField.coverPotentialAt(w.sim.obstacles, p.x, p.z) <= 0.88)
      firstCover = w.sim.time;
    if (man.crawling) crawling++;
    if (!crawl && /pinned-crawl/.test(man.eng.moveReason || '') && man.eng.state === 'bound') {
      crawl = man.eng.moveReason;
      slot = { x: man.eng.cover.x, z: man.eng.cover.z, d: man.eng.cover.distance };
    }
    if (i % 5 === 0)
      frames.push([
        +man.root.position.x.toFixed(4),
        +man.root.position.z.toFixed(4),
        man.eng.state,
        (man.eng.ownCover && man.eng.ownCover.slotId) || null
      ]);
  }
  const p = man.root.position,
    F = w.root.BattleObstacleField;
  const claim = w.root.BattleCoverPositions.current(man, w.sim);
  return {
    claimed: claim && claim.slot ? claim.slot.id : null,
    crawl,
    crawling,
    firstCover,
    slot,
    moved: Math.hypot(p.x - start.x, p.z - start.z),
    atSlot: slot ? Math.hypot(p.x - slot.x, p.z - slot.z) : null,
    covered: F.coverPotentialAt(w.sim.obstacles, p.x, p.z) <= 0.88,
    state: man.eng.state,
    hash: crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex').slice(0, 16)
  };
}
/* The squad lab, end state hashed. */
function squad(flag) {
  const w = range('labMode=squad' + flag, { controller: true });
  for (let i = 0; i < 600; i++) w.lab.advance(1);
  const end = w.sim._roster.us
    .concat(w.sim._roster.ge)
    .map(m => [
      m.id,
      +m.root.position.x.toFixed(6),
      +m.root.position.z.toFixed(6),
      m.eng && m.eng.state,
      m.hp
    ]);
  return crypto.createHash('sha256').update(JSON.stringify(end)).digest('hex').slice(0, 16);
}

test('pinned 4 m behind a wall, he crawls to it and lies in cover (fails on main)', () => {
  const r = staged('', 4, true);
  assert.equal(r.crawl, 'soldier-skill:take-cover pinned-crawl', 'he starts a crawl');
  assert.ok(r.slot.d <= 6, 'to a slot within 6 m');
  assert.ok(r.crawling >= 10, 'crawling, not running: ' + r.crawling + ' steps');
  assert.ok(r.atSlot <= 0.5, 'reaches the slot: ' + r.atSlot);
  assert.ok(r.covered, 'and lies in cover');
});
/* Kiro (#1058): his own cover record must not keep him from the search. The two slots past crawl reach in this lab
   are cover:0:5 (8 m) and cover:0:6 (11 m); cover:0:3 lies 3.8 m off. */
const threatOf = (w, man) => w.sim.rosterOf('ge')[0];
function ownRecord(slotId, live) {
  return (w, man) => {
    const C = w.root.BattleCoverPositions,
      E = w.root.BattleEngagement,
      far = (C.candidates(man, w.sim, threatOf(w, man), 50) || []).find(c => c.slotId === slotId);
    assert.ok(far && far.distance > 6, 'fixture: ' + slotId + ' lies past crawl reach');
    const e = E.stateOf(man);
    e.cover = e.ownCover = far;
    if (live) {
      assert.ok(C.reserve(man, w.sim, far.slot, 'engagement'), 'fixture: his live claim');
      e.state = 'bound';
      e.until = w.sim.time + 30;
    }
  };
}
test('a stale own-cover record (claim dropped) does not stop the crawl (fails on 37312e80)', () => {
  const r = staged('', 4, true, ownRecord('cover:0:6', false));
  assert.equal(r.crawl, 'soldier-skill:take-cover pinned-crawl');
  assert.ok(r.slot.d <= 6, 'to a slot within 6 m: ' + r.slot.d);
  assert.ok(r.atSlot <= 0.5 && r.covered, 'and lies in cover');
});
test('his own live claim past 6 m: he crawls to a nearer slot, which replaces it (fails on 37312e80)', () => {
  const r = staged('', 4, true, ownRecord('cover:0:6', true));
  assert.equal(r.crawl, 'soldier-skill:take-cover pinned-crawl');
  assert.ok(r.slot.d <= 6, 'to a slot within 6 m: ' + r.slot.d);
  assert.notEqual(r.claimed, 'cover:0:6', 'the far claim is gone');
  assert.ok(r.atSlot <= 0.5 && r.covered, 'and lies in cover');
});
/* The normal search prefers a similar-scoring incumbent. A live claim just beyond crawl range
   used to beat the only in-range choice even after the pinned drill had ruled the incumbent out. */
const legacy = '&pinnedClaim=0';
for (const [back, far, oldHash] of [
  [5.5, 'cover:0:5', '82fa7d695527bce9'],
  [6.6, 'cover:0:4', '75482427b410c12a']
])
  test('pinned, a live ' + far + ' outside 6 m cannot win the replacement search', () => {
    const off = staged(legacy, back, true, ownRecord(far, true)),
      on = staged('', back, true, ownRecord(far, true));
    assert.equal(off.hash, oldHash, 'main ab73af57');
    assert.ok(off.slot.d > 6 && off.firstCover > 10);
    assert.equal(off.claimed, far);
    assert.ok(on.slot.d <= 6, 'crawl starts within range: ' + on.slot.d);
    assert.equal(on.claimed, 'cover:0:3');
    assert.ok(on.firstCover != null && on.firstCover <= 10, 'first shelter at ' + on.firstCover);
    assert.ok(on.covered && on.atSlot <= 0.35);
    console.log('First cover (s)', off.firstCover.toFixed(2), '->', on.firstCover.toFixed(2));
  });
test('a pin on the last metre of a real bound finishes the same slot under sustained fire', () => {
  function pinLate(w, man) {
    let step = 0;
    return () => {
      if (step++ < 12) return;
      const claim = w.root.BattleCoverPositions.current(man, w.sim);
      assert.equal(claim && claim.slot.id, 'cover:0:3', 'retain the live personal reservation');
      man.suppressedUntil = w.sim.time + 1.5;
    };
  }
  const off = staged(legacy, 4, false, pinLate),
    on = staged('', 4, false, pinLate);
  assert.equal(off.firstCover, null, 'main stays in the open');
  assert.ok(on.crawling > 0 && on.firstCover != null && on.firstCover <= 4.5);
  assert.ok(on.covered && on.state === 'pinned');
  console.log('Late pin, first cover (s)', off.firstCover, '->', on.firstCover.toFixed(2));
});
test('no nearby alternative: a far claim does not permit an over-range crawl', () => {
  const on = staged('', 14, true, ownRecord('cover:0:4', true));
  assert.equal(on.crawl, null);
  assert.equal(on.hash, staged(legacy, 14, true, ownRecord('cover:0:4', true)).hash);
});
/* #1058 census (Kit 7856183449): a man pinned by fire whose target is no combat threat (or who has none) had no
   threat for take-cover's search, so the crawl never searched on most pinned ticks. The pin is the evidence: he
   shelters from the fire's known source. Here his target is declared no combat threat every step and the fire is
   known only from his last sighting. Fails on beebf6c2. */
test('pinned with no combat-threat target: he still crawls, sheltering from the known fire (fails on beebf6c2)', () => {
  const r = staged('', 4, true, (w, man) => {
    const foe = threatOf(w, man),
      E = w.root.BattleEngagement;
    return () => {
      // His target is the enemy in front of him, declared no combat threat; the fire pinning him is known only.
      foe.combatThreat = false;
      man.target = foe;
      E.stateOf(man).lastSeen = { x: foe.root.position.x, z: foe.root.position.z };
    };
  });
  assert.equal(r.crawl, 'soldier-skill:take-cover pinned-crawl', 'he starts a crawl');
  assert.ok(r.slot.d <= 6, 'to a slot within 6 m');
  assert.ok(r.atSlot <= 0.5 && r.covered, 'and lies in cover');
});
test('flag off: pinned, he stays where he lies', () => {
  const r = staged('&pinnedCrawl=0', 4, true);
  assert.equal(r.crawl, null);
  assert.ok(r.moved < 0.25, 'moved ' + r.moved);
  assert.equal(r.covered, false);
});
test('pinned 14 m behind the wall, no slot in crawl reach: he stays where he lies', () => {
  const r = staged('', 14, true);
  assert.equal(r.crawl, null);
  assert.ok(r.moved < 0.25, 'moved ' + r.moved);
});
test('not pinned: his take-cover is unchanged by the flag', () => {
  const on = staged('', 4, false),
    off = staged('&pinnedCrawl=0', 4, false);
  assert.equal(on.crawl, null, 'no crawl unpinned');
  assert.equal(on.hash, off.hash);
});
/* sha256 (16 hex) on main d09c3463 (before this change): pinned near, pinned far, unpinned near, and the squad lab.
   The flag off must reproduce them. */
const MAIN = {
  near: '4becfbcae643f55d',
  far: '7dbaf2f50587510f',
  free: 'f3a343baf5dc10bd',
  squad: 'd8dec43f81a34758'
};
test('same-seed equivalence: ?pinnedCrawl=0 is main d09c3463', () => {
  const off = {
    near: staged('&pinnedCrawl=0', 4, true).hash,
    far: staged('&pinnedCrawl=0', 14, true).hash,
    free: staged('&pinnedCrawl=0', 4, false).hash,
    squad: squad('&pinnedCrawl=0')
  };
  if (process.env.PRINT_MAIN) console.log(JSON.stringify(off));
  assert.deepEqual(off, MAIN);
});
console.log('pinned-crawl-check: ' + n + ' tests passed');
