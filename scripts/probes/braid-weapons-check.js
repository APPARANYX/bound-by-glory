#!/usr/bin/env node
/* BRAID weapons: each man fires his side's real arm for his role.
 *
 *   node scripts/probes/braid-weapons-check.js
 *
 * 1. braid/weapons.js is the main game's table: battle/weapons.js STATS and
 *    PROFILES with the ranges and combat groups of
 *    battle/modules/10-effective-ranges.js, loaded here with Babylon stubbed.
 * 2. A round's worth against the rifle's (hitScale): 1 for the rifle at any
 *    range; an SMG near a rifle close in and well under it at 100 m; a gunner
 *    on his bipod tighter than one standing.
 * 3. In a battle (onShot, the audits' hook), every weapon keeps its own rate,
 *    burst, magazine and reload; weapons:false keeps the old rifle for all.
 * 4. A burst stops on the man it puts down (burstStop): no round of it goes
 *    to a body that went down or died since the tick began.
 * 5. Every death is one kill: an enemy's (his side's count) or his own
 *    side's (friendlyKills), whatever killed him.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..', '..');
const Weapons = require(path.join(root, 'braid/weapons.js'));
const W = require(path.join(root, 'braid/world.js'));

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + ': ' + (e && e.message));
  }
}

// The main game's table, as the battle loads it.
function mainGameTable() {
  function Color3(r, g, b) {
    this.r = r;
    this.g = g;
    this.b = b;
  }
  const ctx = {
    BABYLON: { Color3 },
    SquadAI: {},
    GTLog() {},
    location: { search: '' }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'battle/weapons.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'battle/modules/10-effective-ranges.js'), 'utf8'), ctx);
  return ctx.BattleWeapons;
}
const plain = o => JSON.parse(JSON.stringify(o));

check(
  "braid/weapons.js is the main game's table (kinds after effective ranges, both sides' profiles)",
  () => {
    const main = mainGameTable();
    for (const kind of ['rifle', 'carbine', 'smg', 'lmg']) {
      const mine = Object.assign({}, Weapons.STATS[kind], Weapons.EFFECTIVE[kind]);
      assert.deepEqual(mine, plain(main.STATS[kind]), kind);
    }
    for (const side of ['us', 'ge'])
      for (const kind of ['rifle', 'carbine', 'smg', 'lmg'])
        assert.deepEqual(
          plain(Weapons.PROFILES[side][kind]),
          plain(main.PROFILES[side][kind]),
          side + ' ' + kind
        );
  }
);

check("each role carries its side's arm; the medic none", () => {
  const want = [
    ['m1-garand', 'm1919a6', 'm1-carbine', 'thompson'],
    ['kar98k', 'mg42', 'fg42', 'mp40']
  ];
  for (const side of [0, 1])
    for (const role of [0, 1, 2, 3]) assert.equal(Weapons.issue(side, role).model, want[side][role]);
  assert.equal(Weapons.issue(0, 4), null);
  assert.equal(Weapons.issue(0, 1).magazine, 250);
  assert.equal(Weapons.issue(1, 0).magazine, 5);
});

check('BRAID issues the agreed RPMs and only overrides cadence from the shared profiles', () => {
  const main = mainGameTable();
  const targets = [
    [
      [50, null],
      [204, 480],
      [60, null],
      [144, 700]
    ],
    [
      [15, null],
      [204, 1200],
      [54, 750],
      [144, 550]
    ]
  ];
  for (const side of [0, 1])
    for (const role of [0, 1, 2, 3]) {
      const mine = Weapons.issue(side, role);
      const shared = main.profileStats(Weapons.ROLE_KIND[role], side ? 'ge' : 'us');
      const [aimed, cyclic] = targets[side][role];
      assert.ok(Math.abs(mine.rof * 60 - aimed) < 1e-9, mine.model + ' aimed');
      if (cyclic === null) assert.equal(mine.cyclic, undefined, mine.model + ' not automatic');
      else assert.ok(Math.abs(mine.cyclic * 60 - cyclic) < 1e-9, mine.model + ' automatic');
      for (const field in shared) {
        if (!['rof', 'cyclic'].includes(field))
          assert.deepEqual(mine[field], plain(shared[field]), mine.model + ' ' + field);
      }
    }
});

check(
  'hitScale: the rifle is 1; an SMG near it close in, far under it at 100 m; a bipod tightens the MG',
  () => {
    const rifle = Weapons.issue(0, 0),
      smg = Weapons.issue(1, 3),
      mg = Weapons.issue(1, 1);
    for (const d of [5, 30, 60, 115]) assert.ok(Math.abs(Weapons.hitScale(rifle, d, 0, false) - 1) < 1e-9);
    assert.ok(Weapons.hitScale(smg, 20, 0, false) > 0.95);
    assert.ok(Weapons.hitScale(smg, 100, 0, false) < 0.45);
    assert.ok(Weapons.hitScale(mg, 80, 0, true) > Weapons.hitScale(mg, 80, 0, false));
    // Later rounds of a burst land wider.
    assert.ok(Weapons.hitScale(smg, 50, 4, false) < Weapons.hitScale(smg, 50, 0, false));
    assert.ok(
      Weapons.burstAt(Weapons.issue(1, 2), 40) && !Weapons.burstAt(Weapons.issue(1, 2), 60),
      'FG 42 bursts only inside 50 m'
    );
  }
);

// Every round of a battle, by shooter: when, and his rounds left before it.
function fired(opts, seconds) {
  const shots = new Map();
  let battle = null;
  battle = W.createBattle(
    Object.assign(
      {
        seed: 7,
        scenario: 'meeting',
        duration: seconds,
        onShot(b) {
          if (!shots.has(b.id)) shots.set(b.id, { b, at: [], left: [] });
          const e = shots.get(b.id);
          e.at.push(battle.time);
          e.left.push(b.ammo);
        }
      },
      opts
    )
  );
  while (!battle.ended && battle.time < seconds - 1e-9) battle.step();
  return { battle, shots };
}
const DT = 0.1,
  EPS = 1e-6;

check('in battle: each weapon keeps its own rate, bursts, magazine and reload', () => {
  const { shots } = fired({}, 240);
  const seen = {};
  for (const { b, at, left } of shots.values()) {
    const w = b.weapon;
    assert.ok(w, b.id + ' carries a weapon');
    seen[w.model] = (seen[w.model] || 0) + at.length;
    let run = 1; // rounds in the burst so far
    for (let k = 0; k < at.length; k++) {
      assert.ok(left[k] >= 1 && left[k] <= w.magazine, b.id + ' rounds left ' + left[k]);
      if (!k) continue;
      const gap = at[k] - at[k - 1];
      if (left[k - 1] === 1) {
        // That round emptied him: a reload before this one.
        assert.ok(gap >= w.reloadTime - EPS, w.model + ' reload ' + gap.toFixed(2));
        assert.equal(left[k], w.magazine, w.model + ' reloaded full');
        run = 1;
        continue;
      }
      assert.equal(left[k], left[k - 1] - 1, b.id + ' one round each');
      if (w.auto && gap < (w.burstPause || 0) - EPS) {
        // Inside a burst: at the cyclic rate, in whole ticks (the M1919A6's 8 a second: 0.1-0.2 s apart).
        run++;
        const most = Math.ceil(1 / (w.cyclic * DT) - EPS) * DT;
        assert.ok(run <= w.burst[1], w.model + ' burst of ' + run);
        assert.ok(gap <= most + EPS, w.model + ' burst rounds at the cyclic rate: ' + gap.toFixed(2));
      } else {
        // A new trigger pull: after the burst's pause, or 1 / rof for aimed rounds.
        const least = w.auto && Weapons.burstAt(w, 0) && w.autoWithin == null ? w.burstPause : 1 / w.rof;
        assert.ok(
          gap >= Math.min(least, w.burstPause || least) - EPS,
          w.model + ' pull gap ' + gap.toFixed(2)
        );
        run = 1;
      }
    }
  }
  for (const m of ['m1-garand', 'kar98k', 'm1919a6', 'mg42', 'thompson', 'mp40'])
    assert.ok(seen[m] > 0, m + ' fired in the battle');
  // The MG 42 fires two rounds a tick inside a burst; the M1919A6 never more than one.
  let mg42Pairs = 0,
    m1919Pairs = 0;
  for (const { b, at } of shots.values())
    for (let k = 1; k < at.length; k++)
      if (Math.abs(at[k] - at[k - 1]) < EPS) {
        if (b.weapon.model === 'mg42') mg42Pairs++;
        if (b.weapon.model === 'm1919a6') m1919Pairs++;
      }
  assert.ok(mg42Pairs > 0, 'MG 42 doubles up in a tick');
  assert.equal(m1919Pairs, 0, 'M1919A6 at 8 a second: one a tick at most');
});

check('weapons:false: every man the old rifle, 8 rounds, 0.7 s (the gunner 0.2 s)', () => {
  const { shots } = fired({ weapons: false }, 120);
  let n = 0;
  for (const { b, at, left } of shots.values()) {
    assert.equal(b.weapon, null);
    const per = b.role === 1 ? 0.2 : 0.7;
    for (let k = 1; k < at.length; k++) {
      assert.ok(left[k] <= 8);
      if (left[k - 1] === 1) continue;
      assert.ok(at[k] - at[k - 1] >= per - EPS, b.id + ' gap ' + (at[k] - at[k - 1]).toFixed(2));
      assert.ok(at[k] - at[k - 1] > EPS, 'one round a tick');
      n++;
    }
  }
  assert.ok(n > 50, 'rounds compared: ' + n);
});

check('stats.weapons counts rounds, hits and kills by model (both arms)', () => {
  for (const opts of [{}, { weapons: false }]) {
    const { battle } = fired(opts, 120);
    const s = battle.summary().weapons;
    let shots = 0,
      hits = 0;
    for (const k in s) {
      shots += s[k].shots;
      hits += s[k].hits;
    }
    assert.equal(shots, battle.stats.shots);
    assert.ok(hits <= battle.stats.hits);
    assert.ok(s['m1-garand'] && s.kar98k, "keyed by the role's model");
  }
});

// Aimed rounds at a man who went down or died since the tick began (village 3v3 to 170 s).
function burstOnDown(opts) {
  let battle = null,
    down = new Set(),
    aimed = 0;
  const bad = [];
  battle = W.createBattle(
    Object.assign(
      {
        seed: 7,
        scenario: 'village',
        squads: 3,
        enemySquads: 3,
        duration: 170,
        onShot(b, target) {
          if (!target) return;
          aimed++;
          if (!target.alive || (target.downed && !down.has(target.idx)))
            bad.push(b.id + ' at ' + battle.time.toFixed(1) + ' s');
        }
      },
      opts
    )
  );
  const men = battle.order.map(id => battle.bodies[id]);
  while (!battle.ended && battle.time < 170 - 1e-9) {
    down = new Set(men.filter(m => m.downed).map(m => m.idx));
    battle.step();
  }
  return { aimed, bad };
}

check('burstStop: a burst fires no round at a man its earlier rounds put down', () => {
  // Seed 1 reproduces the original symptom at the #973 rates. Hold everything
  // but the stop rule fixed so the negative control actually exercises it
  // (medicProtect off too: sparing medics changes this seed's battle).
  const opts = { seed: 1, sightReact: false, aimSettle: false, medicProtect: false };
  const on = burstOnDown({ ...opts, burstStop: true });
  const off = burstOnDown({ ...opts, burstStop: false });
  assert.ok(on.aimed > 100 && off.aimed > 100, 'both arms fired aimed rounds');
  assert.deepEqual(on.bad, [], 'rounds at a man just down');
  assert.ok(off.bad.length > 0, 'burstStop:false keeps firing');
  // And with the default protected medic, the stop rule still holds.
  const onProtected = burstOnDown({ seed: 1, sightReact: false, aimSettle: false, burstStop: true });
  assert.deepEqual(onProtected.bad, [], 'rounds at a man just down, medics protected');
});

check('every death is one kill: an enemy kill or a friendly kill, never both', () => {
  for (const opts of [{}, { weapons: false }]) {
    const { battle } = fired(opts, 240);
    const dead = battle.order.filter(id => !battle.bodies[id].alive).length;
    const st = battle.stats;
    assert.ok(dead > 0, 'deaths in the battle');
    assert.equal(
      st.kills.us + st.kills.ge + (st.friendlyKills || 0),
      dead,
      'kills + friendly kills = deaths'
    );
  }
});

console.log(failures + ' weapons contract failures');
process.exitCode = failures ? 1 : 0;
