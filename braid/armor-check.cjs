// Run with node braid/armor-check.cjs: the battle's tanks (armor.js, opts.armor) through the world's own rules.
const assert = require('node:assert/strict');
const World = require('./world.js');
const Armor = require('./armor.js');
const PI = Math.PI;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

// A quiet field: one squad a side far off, its men taken out of the way of what is being tried.
function field(armor, more) {
  const b = World.createBattle({
    seed: 5,
    squads: 1,
    enemySquads: 1,
    perSquad: 6,
    destruction: true,
    armor: { us: ['M4A3 Sherman'], ge: ['Panzer IV H'] },
    ...more,
    ...(armor && { armor })
  });
  const men = b.bodyList(null, true);
  men.forEach((m, i) => put(b, m, 20 + i * 4, m.side ? 480 : 20));
  return b;
}
function put(b, m, x, z, stance) {
  m.x = x;
  m.z = z;
  m.previous = null;
  if (stance) m.stance = stance;
  b.rt.f.x[m.idx] = x;
  b.rt.f.z[m.idx] = z;
}
const of = (b, side) => b.bodyList(side, true);
// Only the tanks' tick, so that nobody walks off: the men's is in the seeded battles below.
function ticks(b, n, each) {
  for (let i = 0; i < n; i++) {
    b.armor.step((b.armor.now = (b.armor.now || 0) + 0.1));
    if (each) each(i);
  }
}
// A tank that only stands there.
function still(k) {
  k.tracks = k.gun = false;
  k.goal = { id: 'none', x: k.x, z: k.z };
  k.arrived = true;
  k.mgNext = Infinity;
  k.traverse = 0;
}
const shellsOf = b => b.armor.events.filter(e => e.kind === 'shell');
const OPEN = [40, 60]; // open ground on this field, 60 m either way along x

{
  // Off: nothing of it is there. On: every kind can stand on the map, once each, on clear ground.
  const off = field(null, { armor: undefined });
  assert.equal(off.armor, null);
  assert.equal(off.terrain.solids.length, 0);
  assert.equal(off.summary().armor, undefined);
  const all = World.createBattle({ seed: 5, armor: 3 });
  assert.equal(all.armor.tanks.length, 6);
  assert.deepEqual(all.armor.tanks.map(k => k.kind).sort(), Object.keys(Armor.KINDS).sort());
  for (const k of all.armor.tanks) {
    const [L, W] = k.spec.half;
    for (const m of all.bodyList(null, true)) assert.ok(Math.hypot(m.x - k.x, m.z - k.z) > 4, 'on a man');
    assert.ok(L > W && !all.terrain.free(k.x, k.z, 0), 'solid to a man');
  }
  assert.throws(() => field({ us: ['Tiger I'] }), /no us tank/);
  console.log('Tanks: none unless asked for; six kinds, each solid, clear of men');
}

{
  // High explosive: a man in the open is hurt, one with a wall between is spared most of it, and what the burst
  // breaks shields nobody the next time.
  const b = field(),
    [us, ge] = b.armor.tanks,
    T = b.terrain;
  still(us);
  still(ge);
  b.armor.place(ge, 300, 460, PI);
  const wall = T.features.find(f => f.type === 'cwall' && f.hw > 6 && !(f.a % PI)),
    z = wall.z,
    x = wall.x;
  b.armor.place(us, x, z - 60, 0);
  const [behind, open] = of(b, 1);
  behind.maxHp = behind.hp = open.maxHp = open.hp = 1000; // to read what one burst takes
  put(b, behind, x + 0.5, z + 2.2, 'crouch');
  put(b, open, x + 4, z - 3.2, 'crouch');
  assert.ok(!b.los(x, z - 20, x, z + 20, 'crouch', 'crouch'));
  b.armor.send(us, 'he', 0, 75);
  ticks(b, 3);
  const [e] = shellsOf(b);
  assert.equal(e.on, 'solid');
  near(e.z, z - wall.hd, 0.02, 'it goes off on the near face');
  const spared = 1000 - behind.hp,
    took = 1000 - open.hp;
  assert.ok(took > 45 && spared < 0.75 * took, `behind the wall ${spared}, in the open ${took}`);
  assert.equal(b.stats.grenadeHits, 0, 'a shell is not a grenade');
  assert.equal(b.armor.stats.burstHits, 2);
  // Through the new breach: sight, a man's step, and the next shell.
  assert.ok(b.los(x, z - 20, x, z + 20, 'crouch', 'crouch'), 'seen through');
  assert.ok(!T.segmentBlocked(x, z - 4, x, z + 4, 0.3), 'walked through');
  const revision = T.damage.revision;
  b.armor.send(us, 'he', 0, 75);
  ticks(b, 3);
  const next = shellsOf(b)[1];
  assert.equal(next.on, 'ground');
  near(next.z, z + 15, 0.02, 'it lands where it was sent');
  assert.equal(T.damage.revision, revision, 'open ground breaks nothing');
  assert.equal(b.armor.shells.length, 0, 'a spent shell is gone');
  console.log('Shells: burst against the cover that stood, then break it; the next goes through the breach');
}

{
  // Solid shot: no blast; it wears only the wall it strikes, goes through what is thin, and stops on what is not.
  const b = field(),
    [us, ge] = b.armor.tanks,
    T = b.terrain;
  still(us);
  still(ge);
  b.armor.place(ge, 300, 460, PI);
  const wall = T.features.find(f => f.type === 'cwall' && f.hw > 6 && !(f.a % PI));
  b.armor.place(us, wall.x, wall.z - 50, 0);
  const by = of(b, 1)[0];
  put(b, by, wall.x + 1.2, wall.z - 2, 'stand');
  const houses = JSON.stringify(
    T.features.filter(f => f.type === 'building').map(f => [f.damageVersion, f.holes])
  );
  b.armor.send(us, 'ap', 0, 30);
  ticks(b, 10);
  const [e, on] = shellsOf(b);
  assert.deepEqual([e.on, e.result, e.solid], ['solid', 'through', 'cwall']);
  assert.ok(
    on && on.id.split('/')[0] === e.id.split('/')[0] && on.id !== e.id,
    'each contact has its own id'
  );
  assert.equal(by.hp, by.maxHp, 'no blast beside it');
  assert.ok(T.features.includes(wall) && wall.type === 'cwall', 'one round leaves it standing');
  b.armor.send(us, 'ap', 0, 30);
  ticks(b, 10);
  assert.equal(wall.type, 'breach', 'the second brings that stretch down');
  assert.equal(
    JSON.stringify(T.features.filter(f => f.type === 'building').map(f => [f.damageVersion, f.holes])),
    houses,
    'and no roof near'
  );
  console.log('Solid shot: local, no blast, through a wall with a contact of its own on each thing it meets');
}

{
  // Armor: the front stops what the side does not; along the plate it glances off. Every kind can be lost each way.
  const b = field({ us: ['M4A3 Sherman'], ge: ['Tiger I'] }),
    [us, ge] = b.armor.tanks;
  still(us);
  still(ge);
  const [x, z] = OPEN;
  const shoot = (facing, off = 0) => {
    b.armor.place(us, x, z + off, PI / 2);
    b.armor.place(ge, x + 50, z, facing);
    ge.wreck = false;
    ge.holed = 0;
    const n = b.armor.events.length;
    b.armor.send(us, 'ap', PI / 2, 50);
    ticks(b, 3);
    return b.armor.events.slice(n).find(e => e.kind === 'shell' && e.on === 'armor');
  };
  assert.equal(shoot(-PI / 2).result, 'stop', 'a Tiger from the front');
  assert.equal(ge.holed, 0);
  assert.equal(ge.strikes, 1);
  const glances = [-3, -2.5, -2, -1.5, 1.5, 2, 2.5, 3].map(o => shoot(-PI / 2 + 1.3, o)).filter(Boolean);
  assert.ok(
    glances.some(e => e.result === 'ricochet'),
    'along its front plate it glances off'
  );
  ge.spec = { ...ge.spec, armor: [104, 30, 30] };
  const e = shoot(0);
  assert.equal(e.result, 'through');
  assert.equal(ge.holed, 1);
  // The shooter's own hull, and a man under the shell's path, are not in its way.
  assert.equal(us.strikes, 0);
  ge.spec = { ...ge.spec, armor: [104, 8, 8] };
  const n = b.armor.events.length;
  shoot(0);
  assert.ok(
    b.armor.events.slice(n).filter(q => q.kind === 'shell').length > 1,
    'thin sides: in one and out of the other, and on'
  );
  const lost = new Set();
  for (let seed = 1; seed < 40 && lost.size < 3; seed++) {
    const c = field(null, { seed }),
      [a, k] = c.armor.tanks;
    still(a);
    still(k);
    c.armor.place(a, x, z, PI / 2);
    c.armor.place(k, x + 50, z, 0);
    for (let i = 0; i < 6 && !k.wreck; i++) {
      c.armor.send(a, 'ap', PI / 2, 50);
      ticks(c, 2);
    }
    if (!k.wreck) continue;
    lost.add(k.loss);
    const was = [k.x, k.z, k.heading, k.turret, k.destroyedAt, JSON.stringify(k.land)];
    assert.equal(c.armor.events.filter(q => q.kind === 'lost').length, 1);
    assert.equal(c.armor.stats.lost.ge, 1);
    c.armor.send(a, 'ap', PI / 2, 50);
    ticks(c, 20);
    assert.deepEqual(
      [k.x, k.z, k.heading, k.turret, k.destroyedAt, JSON.stringify(k.land)],
      was,
      'a wreck stays'
    );
    assert.equal(c.armor.events.filter(q => q.kind === 'lost').length, 1, 'and is lost once');
    assert.ok(!c.terrain.free(k.x, k.z, 0) && !c.terrain.los(k.x, k.z - 9, k.x, k.z + 9, 1.65, 1.65));
    if (k.loss === 'cookoff')
      assert.ok(c.terrain.free(k.land.x, k.land.z, 1.2), 'its turret lies on open ground');
    else assert.equal(k.land, null, 'only a cook-off throws the turret');
  }
  assert.equal(lost.size, 3, [...lost].join());
  console.log(
    'Armor: stops, glances, goes in, out of the far side; cold, burning and cooked-off wrecks stay put'
  );
}

{
  // Smoke: the battle's own cloud. It harms and breaks nothing, and shuts off a crew's sight and a man's alike,
  // until it has gone.
  const b = field({ us: ['M4A3 Sherman'], ge: ['Panzer IV H'] }),
    [us, ge] = b.armor.tanks,
    [x, z] = OPEN;
  still(us);
  still(ge);
  b.armor.place(us, x, z, PI / 2);
  b.armor.place(ge, x + 70, z, -PI / 2);
  const [m] = of(b, 1);
  put(b, m, x + 66, z + 3, 'stand');
  assert.ok(b.armor.shows(m, us), 'he sees it');
  ticks(b, 5);
  assert.ok(us.known.has(ge.id) && us.known.has(m.id), 'it sees them');
  const hp = of(b, null).map(q => q.hp),
    rev = b.terrain.damage.revision;
  b.armor.send(us, 'smoke', PI / 2, 35);
  ticks(b, 1);
  assert.equal(b.smokes.length, 1);
  b.smokes[0].r = 8; // grown
  assert.deepEqual(
    of(b, null).map(q => q.hp),
    hp
  );
  assert.equal(b.terrain.damage.revision, rev);
  assert.ok(!b.armor.shows(m, us) && !b.los(m.x, m.z, x + 6, z, 'stand', 'stand'), 'neither sees through it');
  const last = us.known.get(ge.id).t;
  ticks(b, 20);
  assert.equal(us.known.get(ge.id).t, last, 'the crew only remembers');
  b.smokes.length = 0;
  ticks(b, 5);
  assert.ok(us.known.get(ge.id).t > last && b.armor.shows(m, us), 'and sees again once it has gone');
  console.log('Smoke: no harm, no damage; crews and men blinded alike, and seeing again after');
}

{
  // The tracks. One man each time, lying where he is told, and the tank driven over or past him.
  const v = (prev, next) => ({ prev, next, offset: 1.53, halfWidth: 0.48, halfLength: 2.75 }),
    man = (x, z, px, pz) => ({ x, z, r: 0.12, prev: { x: px ?? x, z: pz ?? z } }),
    p = (z, heading, x) => ({ x: x || 0, z, heading: heading || 0 });
  assert.equal(Armor.sweptTracks(v(p(0), p(0.4)), man(1.5, 3)).side, 1, 'under the right track');
  assert.equal(Armor.sweptTracks(v(p(0), p(0.4)), man(-1.5, 3)).side, -1);
  assert.equal(Armor.sweptTracks(v(p(0), p(0.4)), man(0, 1)), null, 'between them');
  assert.equal(Armor.sweptTracks(v(p(0), p(0.4)), man(2.4, 1)), null, 'beside them');
  assert.ok(Armor.sweptTracks(v(p(-20), p(20)), man(1.5, 0)), 'however fast, not stepped over');
  assert.ok(Armor.sweptTracks(v(p(0), p(0)), man(1.5, 0, 6, 0)), 'or he runs under');
  assert.ok(Armor.sweptTracks(v(p(0), p(0, 0.6)), man(2.4, 1.4)), 'a turn on the spot sweeps out');
  assert.equal(
    Armor.sweptTracks(v(p(0, PI - 0.05), p(0, -PI + 0.05)), man(4, 0)),
    null,
    'the short way round'
  );

  const run = (dx, more) => {
    const b = field(),
      [us, ge] = b.armor.tanks,
      [x, z] = OPEN;
    still(ge);
    b.armor.place(ge, 300, 460, PI);
    b.armor.place(us, x, z, PI / 2);
    us.gun = false;
    us.mgNext = Infinity;
    us.goal = { id: 'x', x: x + 60, z, near: 2 };
    us.way = [[x + 60, z]];
    us.hunt = { until: Infinity }; // his own way, not the objectives’
    of(b, 0).forEach((m, i) => put(b, m, x - 12, z + 10 + i * 3));
    const m = of(b, 1)[0];
    put(b, m, x + 25, z + dx, 'prone');
    if (more) more(b, us, m);
    ticks(b, 160);
    return [b, us, m];
  };
  let [b, k, m] = run(1.5);
  assert.ok(k.x > OPEN[0] + 32, 'it drove over: ' + k.x);
  assert.ok(!m.alive && m.downedBy === 'track');
  assert.equal(b.stats.kills.us, 1, 'credited once');
  assert.equal(b.armor.events.filter(e => e.kind === 'runover').length, 1);
  assert.equal(b.stats.weapons['tank-track'].kills, 1);
  assert.ok(b.bodies[m.id], 'his body is the battle’s, as any other');
  [, k, m] = run(0);
  assert.ok(k.x > OPEN[0] + 32 && m.alive, 'lying between the tracks he lives');
  [, k, m] = run(1.5, (c, t, q) => (q.side = 0));
  assert.ok(k.x < OPEN[0] + 24 || m.alive, 'a friend is not driven over');
  assert.ok(m.alive);
  // Clear of a wreck's tracks, whoever lies there.
  [, k, m] = run(1.5, (c, t) => (t.wreck = true));
  assert.ok(m.alive && k.x === OPEN[0]);
  console.log('Tracks: swept both ways, the gap spared, once a man, friends waited for');
}

{
  // The commander: hit in his hatch he is down, and another takes his place, a new crew number.
  const b = field(),
    [us, ge] = b.armor.tanks,
    [x, z] = OPEN;
  still(us);
  still(ge);
  b.armor.place(ge, 300, 460, PI);
  b.armor.place(us, x, z, 0);
  us.crew.exposed = true;
  const hx = x + us.spec.hatch[0];
  near(
    b.armor.round(hx, z + 30, 0, -1, 100),
    30 - (us.spec.half[0] - us.spec.aft),
    0.01,
    'a rifle round stops on the hull'
  );
  assert.ok(us.crew.down && b.armor.stats.commanders === 1);
  assert.equal(b.armor.round(x + 5, z + 30, 0, -1, 100), null, 'past it, it flies on');
  ticks(b, 60);
  assert.ok(us.crew.down);
  ticks(b, 80);
  assert.ok(!us.crew.down && us.crew.crew === 2);
  console.log('Commander: hit in the hatch, replaced; rifle rounds stop on the hull');
}

{
  // Satchel charges: a rifleman near an enemy tank goes for it, throws, the bag rides on the deck and finishes it.
  const set = (more, to) => {
    const b = field(null, { rifleGrenades: false, ...more }),
      [us, ge] = b.armor.tanks,
      [x, z] = OPEN;
    still(us);
    still(ge);
    b.armor.place(us, 300, 460, PI);
    b.armor.place(ge, x, z, PI / 2);
    const men = of(b, 0),
      man = men.find(m => m.satchels) || men.find(m => m.role === 0);
    put(b, man, x - (to || 28), z, 'stand');
    return { b, us, ge, man, bags: () => b.grenades.filter(g => g.kind === 'satchel') };
  };
  let { b, ge, man, bags } = set();
  const had = b.rt.f.grenades[man.idx];
  assert.deepEqual([...new Set(b.bodyList(null, true).map(m => m.satchels || 0))].sort(), [0, 1]);
  for (const side of [0, 1]) assert.equal(of(b, side).filter(m => m.satchels).length, 2, 'two a squad');
  let thrown = null,
    wind = 0,
    ran = false;
  for (let i = 0; i < 250 && !ge.wreck; i++) {
    b.step();
    ran = ran || man.satchelRun;
    if (man.toss && !man.toss.gone) wind++;
    const [g] = bags();
    if (g && !thrown) thrown = { at: b.time, stood: Math.hypot(man.x - ge.x, man.z - ge.z), g };
    if (g && g.on) {
      assert.equal(g.on, ge);
      ge.x += 0.1; // it drives on: the bag goes with it
      const was = g.x;
      b.armor.place(ge, ge.x, ge.z, ge.heading);
      b.step();
      if (bags().length) near(g.x - was, 0.1, 1e-6, 'it rides along');
    }
  }
  assert.ok(ran && thrown, 'he ran in and threw it');
  assert.ok(thrown.stood < 15, 'from close by: ' + thrown.stood);
  near(wind, 13, 1, 'the wind-up, ticks');
  assert.equal(man.satchels, 0);
  assert.ok(ge.wreck && thrown.g.on === ge, 'on its deck it burns');
  near(b.time - thrown.at, 10, 0.25, 'the fuse');
  assert.deepEqual(b.armor.stats.satchels, { thrown: 1, on: 1, lost: 1 });
  assert.ok(man.alive && Math.hypot(man.x - thrown.g.tx, man.z - thrown.g.tz) > 8, 'he got away from it');
  assert.equal(b.rt.f.grenades[man.idx], had, 'not one of his grenades');

  // ?satchel=0: nobody carries one or goes. The same with none left.
  ({ b, ge, man } = set({ satchel: false }));
  assert.ok(!b.bodyList(null, true).some(m => m.satchels) && !b.rt.adapter.satchelFor);
  ({ b, ge, man } = set());
  assert.ok(b.rt.adapter.satchelFor(man.id));
  man.satchels = 0;
  assert.equal(b.rt.adapter.satchelFor(man.id), null);
  // Not for a tank of his own, a wreck, or one that another is already seeing to.
  ({ b, ge, man } = set());
  ge.wreck = true;
  assert.equal(b.rt.adapter.satchelFor(man.id), null);
  ge.wreck = false;
  b.grenades.push({ kind: 'satchel', x: ge.x, z: ge.z });
  assert.equal(b.rt.adapter.satchelFor(man.id), null);

  // What one does, by where it lies: on the deck, against the side, and well away.
  const blow = (kind, gap, on) => {
    const n = { lost: 0, tracks: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const c = field({ us: ['M4A3 Sherman'], ge: [kind] }, { seed }),
        k = c.armor.tanks[1];
      still(k);
      k.tracks = true;
      c.armor.place(k, OPEN[0], OPEN[1], 0);
      c.armor.satchel.charge(OPEN[0] + k.spec.half[1] + gap, OPEN[1], 0, on ? k : null);
      if (k.wreck) n.lost++;
      else if (!k.tracks) n.tracks++;
    }
    return n;
  };
  assert.deepEqual(blow('Panzer IV H', 0, true), { lost: 40, tracks: 0 });
  const tiger = blow('Tiger I', 0, true),
    side = blow('Panzer IV H', 0.8);
  assert.ok(tiger.lost > 22 && tiger.tracks > 2 && tiger.lost + tiger.tracks === 40, JSON.stringify(tiger));
  assert.ok(side.lost > 4 && side.lost < 22 && side.lost + side.tracks === 40, JSON.stringify(side));
  assert.deepEqual(blow('Panzer IV H', 2), { lost: 0, tracks: 40 });
  assert.deepEqual(blow('Panzer IV H', 4), { lost: 0, tracks: 0 });

  // The played man: one to try whoever he is, where he points it; a friend beside it does not stop him.
  ({ b, ge, man, bags } = set({}, 12));
  const nco = of(b, 0).find(m => !m.satchels && m.role !== 4);
  put(b, nco, OPEN[0] - 12, OPEN[1] + 3, 'stand');
  put(b, man, 20, 20);
  b.rt.possess(nco.idx);
  b.step();
  assert.equal(nco.satchels, 1);
  b.rt.playerInput({ stance: 0, aim: PI / 2, satchelAt: { x: OPEN[0], z: OPEN[1] } });
  for (let i = 0; i < 20 && !bags().length; i++) b.step();
  assert.ok(bags().length === 1 && nco.satchels === 0, 'thrown on his word');
  // Or sets it down before him: two seconds on his knees, seven to get clear, and it takes the tank beside it too.
  for (const charges of [true, false]) {
    ({ b, ge } = set({ charges }, 12));
    const him = of(b, 0).find(m => !m.satchels && m.role !== 4),
      side = ge.x - ge.spec.half[1] - 0.3;
    put(b, him, side - 1.1, ge.z);
    b.rt.possess(him.idx);
    b.step();
    b.rt.playerInput({ stance: 0, aim: PI / 2, satchelAt: { x: him.x + 1.1, z: him.z, place: true } });
    let n = 0;
    while (n < 40 && !b.grenades.length) b.step(), n++;
    if (!charges) {
      assert.ok(!b.grenades.length && him.satchels === 1, 'only thrown, then');
      continue;
    }
    const [g] = b.grenades;
    assert.ok(n >= 19 && n <= 23 && g.placed && him.satchels === 0, 'set down in ' + n);
    assert.ok(Math.hypot(g.x - him.x, g.z - him.z) < 1.3 && g.x < ge.x - ge.spec.half[1] + 0.1);
    put(b, him, him.x - 30, him.z);
    for (n = 0; n < 115 && b.grenades.includes(g); n++) b.step();
    near(n * b.dt, 10, 0.3, 'its fuse');
    assert.ok(ge.wreck || !ge.tracks);
  }
  /* Downed in mid-wind-up: it was primed, so it falls at his feet and goes off when it would have (the rest of the
     wind-up and its ten seconds) while he is still down; nothing more when he gets up. ?tossLive=0: he lies there
     holding it, and throws it the tick he gets up. */
  for (const tossLive of [true, false]) {
    ({ b, man, bags } = set({ tossLive }));
    for (let i = 0; i < 100 && !(man.toss && !man.toss.gone); i++) b.step();
    assert.ok(man.toss && !man.toss.gone && man.satchels === 1, 'winding up');
    const due = man.toss.at + 1.3 + 10;
    man.downed = man.stabilized = true;
    man.stance = 'prone';
    b.step();
    const his = () => bags().filter(g => g.from === man.id);
    assert.equal(man.satchels, tossLive ? 0 : 1, 'the charge as he goes down');
    assert.equal(his().length, tossLive ? 1 : 0, 'his bags as he goes down');
    if (tossLive) {
      const [g] = his();
      assert.ok(
        g.dropped && !g.placed && Math.hypot(g.x - man.x, g.z - man.z) < 0.1 && !man.toss,
        'at his feet'
      );
      let n = 0;
      while (n < 200 && b.grenades.includes(g)) b.step(), n++;
      near(b.time, due, 0.15, 'on its time');
    } else for (let i = 0; i < 30; i++) b.step();
    assert.equal(his().length, 0, 'nothing while he is down');
    man.downed = man.stabilized = false;
    if (!man.alive) continue;
    b.step();
    assert.equal(man.satchels, 0, 'none left on getting up');
    assert.equal(his().length, tossLive ? 0 : 1, 'his bags on getting up');
  }
  // The same for one he was setting down: it lies where he is, set, on the rest of his two seconds and its ten.
  {
    let him;
    ({ b, ge } = set({}, 12));
    him = of(b, 0).find(m => !m.satchels && m.role !== 4);
    put(b, him, ge.x - ge.spec.half[1] - 1.4, ge.z);
    b.rt.possess(him.idx);
    b.step();
    b.rt.playerInput({ stance: 0, aim: PI / 2, satchelAt: { x: him.x + 1.1, z: him.z, place: true } });
    for (let i = 0; i < 10; i++) b.step();
    assert.ok(him.toss && him.toss.place && !him.toss.gone, 'setting it');
    const due = him.toss.at + 2 + 10;
    him.downed = him.stabilized = true;
    b.step();
    const [g] = b.grenades;
    assert.ok(g && g.placed && g.dropped && him.satchels === 0 && !him.toss, 'set where he lies');
    assert.equal(g.a, him.heading, 'and faces the way he did');
    while (b.grenades.includes(g)) b.step();
    near(b.time, due, 0.15, 'on its time');
  }
  console.log(
    'Satchels: ten-second timers for thrown, placed and dropped bags, plus player and off-flag checks'
  );
}

{
  // Rifle grenades (Ivan 2026-12-24): who has them, a man's own shot at a tank's side, what one goes through, and the
  // flag.
  const set = (more, to, heading) => {
    const b = field({ us: [], ge: ['Panzer IV H'] }, { perSquad: 10, ...more }),
      ge = b.armor.tanks[0];
    still(ge);
    b.armor.place(ge, OPEN[0], OPEN[1], heading || 0);
    const man = of(b, 0).find(m => (more.rifleGrenades === false ? m.role === 0 : m.rifleGrenades));
    put(b, man, OPEN[0] + to, OPEN[1], 'stand');
    man.heading = man.aimHeading = -PI / 2;
    return { b, ge, man };
  };
  let { b, ge, man } = set({}, 45);
  assert.deepEqual(
    [0, 1].map(side =>
      of(b, side)
        .map(m => m.rifleGrenades)
        .filter(Boolean)
    ),
    [[3, 3, 3], [5]]
  );
  const shot = b.rt.adapter.rifleGrenadeFor(man.id);
  assert.ok(shot && shot.fireNow, 'its side is open to him');
  // Nose on it is no use to him: he goes round.
  b.armor.place(ge, OPEN[0], OPEN[1], PI / 2);
  const round = b.rt.adapter.rifleGrenadeFor(man.id);
  assert.ok(!round || !round.fireNow);
  ({ b, ge, man } = set({ satchel: false }, 45));
  for (const m of of(b, 0)) if (m !== man) m.rifleGrenades = 0;
  let began = null,
    left = null;
  for (let i = 0; i < 150 && left == null; i++) {
    b.step();
    if (man.lob && began == null) began = b.time;
    if (b.armor.stats.rifleGrenades.fired) left = b.time;
  }
  assert.ok(left != null && man.rifleGrenades === 2, 'he fires on his own');
  near(left - began, 3.6, 0.5, 'fitting it and laying it');

  // The flight: it takes its time and comes down on what it was aimed at.
  const from = { id: 'x', x: OPEN[0] + 60, z: OPEN[1], stance: 'stand' };
  const fly = (kind, face, seeds) => {
    const n = { hit: 0, through: 0, lost: 0 };
    for (let seed = 1; seed <= seeds; seed++) {
      const f = field({ us: [], ge: [], [Armor.KINDS[kind].side]: [kind] }, { seed }),
        t = f.armor.tanks[0],
        side = Armor.KINDS[kind].side === 'us' ? 1 : 0;
      still(t);
      f.armor.place(t, OPEN[0], OPEN[1], face);
      f.armor.rifle.fire({ ...from, side }, { x: OPEN[0], z: OPEN[1] }, 1.2, 0);
      for (let i = 1; i < 30 && f.armor.shells.length; i++) f.armor.step(i * 0.1);
      const S = f.armor.stats.rifleGrenades;
      for (const key in n) n[key] += S[key];
    }
    return n;
  };
  const side = fly('Panzer IV H', 0, 40);
  assert.ok(side.hit >= 34 && side.through === side.hit, 'its side: ' + JSON.stringify(side));
  assert.ok(side.lost > 4 && side.lost < 22, 'the first hole seldom finishes it: ' + side.lost);
  assert.equal(fly('Panzer IV H', PI / 2, 20).through, 0, 'not its front');
  assert.equal(fly('Tiger I', 0, 20).through, 0, 'nor a Tiger');
  const sherman = fly('M4A3 Sherman', 0, 20);
  assert.ok(sherman.hit > 15 && sherman.through === sherman.hit, 'a Sherman from the side');

  // ?rifleGrenades=0.
  ({ b, man } = set({ rifleGrenades: false }, 45));
  assert.ok(!b.rt.adapter.rifleGrenadeFor && !b.bodyList(null, true).some(m => m.rifleGrenades));
  console.log('Rifle grenades: carriers, his own shot at the side, the flight, armor by side, off flag');
}

{
  // Tanks and infantry together (Ivan 2026-12-24). In the open: men sent the way a tank goes walk behind it, apart, at
  // its pace, and not when the enemy is off to its side; one that backs wants them out of its way.
  const b = field(null, { perSquad: 10 }),
    [us, ge] = b.armor.tanks,
    men = of(b, 0);
  b.armor.place(ge, 480, 480, PI);
  b.armor.place(us, OPEN[0], OPEN[1], 0);
  us.goal = { id: 'x', x: OPEN[0], z: 300 };
  us.way = [[OPEN[0], 300]];
  us.arrived = us.town = false;
  men.forEach((m, i) => put(b, m, OPEN[0] - 9 + 2 * i, OPEN[1] - 14, 'stand'));
  const ask = (m, foe) => b.rt.adapter.tankScreenFor(m.id, OPEN[0], 300, foe),
    got = men.map(m => ask(m)).filter(Boolean);
  assert.equal(got.length, 5, 'so many and no more');
  for (const [i, p] of got.entries()) {
    assert.ok(p.z < us.z - us.spec.half[0] - 2 && Math.abs(p.x - us.x) < us.spec.half[1], 'behind the hull');
    for (const q of got.slice(0, i)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 2.5, 'apart');
  }
  assert.ok(ask(men[0], { x: OPEN[0], z: 200 }), 'the enemy ahead: the hull is between');
  assert.equal(ask(men[0], { x: OPEN[0] + 100, z: OPEN[1] - 5 }), null, 'the enemy on the flank: it is not');
  assert.equal(b.rt.adapter.tankScreenFor(men[0].id, OPEN[0], 5), null, 'sent the other way');
  us.backUntil = Infinity;
  put(b, men[0], us.x + 0.5, us.z - 9);
  const p = b.rt.adapter.tankScreenFor(men[0].id, null, null);
  assert.ok(p.aside && Math.abs(p.x - us.x) > us.spec.half[1] + 1, 'out of its way');
  assert.equal(field(null, { tankScreen: false, hedgerows: false }).rt.adapter.tankScreenFor, undefined);
  // In a battle they do it by themselves, and with the flag off nobody does.
  const walk = more => {
    const c = World.createBattle({ seed: 7, armor: 1, scenario: 'meeting', ...more });
    let n = 0;
    for (let i = 0; i < 400; i++) {
      c.step();
      n += c.bodyList(null, true).filter(m => c.rt.actionName[m.idx] === 'with-tank').length;
    }
    return n / 400;
  };
  assert.ok(walk({}) > 2);
  assert.equal(walk({ tankScreen: false }), 0);
  console.log(
    'With a tank: five behind its hull, apart, only with the enemy ahead; clear of it backing; off flag'
  );
}

{
  // Men close about it and none of its own: it backs the way it came, front to them. Not with its own men by it, nor
  // with the flag off.
  const run = (more, guards) => {
    const b = field({ us: [], ge: ['Panzer IV H'] }, more),
      k = b.armor.tanks[0];
    b.armor.place(k, OPEN[0], OPEN[1] + 40, PI);
    k.trail = [
      [OPEN[0], 160],
      [OPEN[0], 140],
      [OPEN[0], 120],
      [OPEN[0], 108]
    ];
    k.goal = { id: 'x', x: k.x, z: k.z };
    k.arrived = true;
    k.gun = false;
    k.mgNext = Infinity;
    of(b, 0)
      .slice(0, 4)
      .forEach((m, i) => put(b, m, OPEN[0] - 6 + 4 * i, OPEN[1] + 15, 'stand'));
    if (guards)
      of(b, 1)
        .slice(0, 5)
        .forEach((m, i) => put(b, m, OPEN[0] - 10 + 5 * i, OPEN[1] + 52, 'stand'));
    ticks(b, 150);
    return { b, k, back: b.armor.stats.tactics.fellBack };
  };
  const one = run({});
  assert.equal(one.back, 1);
  assert.ok(one.k.z > OPEN[1] + 50, 'back: ' + one.k.z);
  assert.ok(Math.cos(one.k.heading - PI) > 0.9, 'its front to them');
  assert.ok(one.k.standBy > one.b.armor.now - 15, 'and it waits');
  assert.equal(run({}, true).back, 0, 'its own are by it');
  const off = run({ tankFallback: false });
  assert.ok(off.back === 0 && off.k.z === OPEN[1] + 40);
  console.log('Too many men about it: it backs off, front to them, unless its own are there; off flag');
}

{
  /* What a tank touches does not hold it (tankApart): two of a side whose ways met, as they stood in a battle; one with a
     truck shot to a wreck under it; one with the end of a wall in its flank, between two points of its outline; one with a
     wall right behind it and a shell hole ahead. Each drives on, and no deeper into the other hull than it stood. Flag off:
     held there. */
  const hull = k => ({ x: k.solid.x, z: k.solid.z, q: PI / 2 - k.solid.a, L: k.solid.hw, W: k.solid.hd });
  // How deep the outline of one stands in the other, m, by points along it: 0 when they are clear of each other.
  const into = (a, b) => {
    let deep = 0;
    for (let f = -1; f <= 1; f += 0.1)
      for (let r = -1; r <= 1; r += 0.1) {
        const x = a.x + f * a.L * Math.sin(a.q) + r * a.W * Math.cos(a.q) - b.x,
          z = a.z + f * a.L * Math.cos(a.q) - r * a.W * Math.sin(a.q) - b.z,
          along = b.L - Math.abs(x * Math.sin(b.q) + z * Math.cos(b.q)),
          across = b.W - Math.abs(x * Math.cos(b.q) - z * Math.sin(b.q));
        deep = Math.max(deep, Math.min(along, across));
      }
    return deep;
  };
  const drive = (more, second) => {
    const b = field(
        { us: [], ge: second ? ['Panzer IV H'] : ['Panzer IV H', 'Tiger I'] },
        { hedgerows: false, ...more }
      ),
      [k, o] = b.armor.tanks,
      [x, z] = [OPEN[0] + 1.8, OPEN[1] + 2.8];
    // Its own men by it, or it waits for them. Nobody to fight.
    of(b, 1).forEach((m, i) => put(b, m, x - 8 + 3 * i, z + 16, 'stand'));
    of(b, 0).forEach((m, i) => put(b, m, 480, 20 + 4 * i));
    b.armor.place(k, x + 3.1, z + 3.1, 2.66);
    if (o) b.armor.place(o, x, z, 2.78);
    const thing = second && { h: 1.6, off: false, reach: 3.5, ...second(k) };
    const ahead = { x: k.x + 5 * Math.sin(k.heading), z: k.z + 5 * Math.cos(k.heading) };
    if (thing) b.terrain.solids.push(thing, { type: 'crater', ...ahead, r: 3, depth: 0.7, reach: 3 });
    const at = b.armor.tanks.map(t => [t.x, t.z]),
      other = () => (o ? hull(o) : { x: thing.x, z: thing.z, q: PI / 2 - thing.a, L: thing.hw, W: thing.hd }),
      start = into(hull(k), other());
    let worst = 0;
    ticks(b, 250, () => (worst = Math.max(worst, into(hull(k), other()))));
    return {
      went: b.armor.tanks.map((t, i) => Math.hypot(t.x - at[i][0], t.z - at[i][1])),
      shut: b.armor.tanks.flatMap(t => Object.keys(t.shut)),
      start,
      worst
    };
  };
  // As trucks.js leaves one lying.
  const wreck = k => {
    const f = { type: 'hull', x: k.x - 0.1, z: k.z + 0.9, a: -1.2, hw: 3.1, hd: 1.25 };
    return { ...f, end: { ...f, hw: f.hd, hd: f.hw, a: f.a - PI / 2, h: 1.6 } };
  };
  // Its end 0.3 m inside the flank, halfway between the middle of the hull and the next point behind it.
  const wall = k => {
    const [s, c] = [Math.sin(k.heading), Math.cos(k.heading)],
      back = 0.25 * k.spec.half[0],
      out = k.spec.half[1] - 0.3 + 3;
    return {
      type: 'cwall',
      x: k.solid.x - back * s + out * c,
      z: k.solid.z - back * c - out * s,
      a: -k.heading,
      hw: 3,
      hd: 0.4
    };
  };
  // Across right behind it, 2 cm off: no way back and no room to turn, so it has to go forward first.
  const behind = k => {
    const off = k.spec.half[0] + 0.42;
    return {
      type: 'cwall',
      x: k.solid.x - off * Math.sin(k.heading),
      z: k.solid.z - off * Math.cos(k.heading),
      a: -k.heading,
      hw: 6,
      hd: 0.4,
      reach: 6
    };
  };
  for (const second of [undefined, wreck, wall, behind]) {
    const on = drive({}, second),
      off = drive({ tankApart: false }, second);
    assert.ok((on.start > 0 || second === behind) && Math.min(...on.went) > 5, `drives on: ${on.went}`);
    if (second !== wall) assert.ok(on.worst < on.start + 0.05, `not into it: ${on.worst}, from ${on.start}`);
    assert.deepEqual(on.shut, [], 'a way from beside it: no objective given up');
    assert.ok(Math.max(...off.went) < 2, `?tankApart=0, held there: ${off.went}`);
  }
  // Pushed on all the same, it stops at a wall, a hedge, a hull and the edge of the map.
  const [x, z] = OPEN;
  for (const [what, thing] of Object.entries({
    wall: { type: 'cwall', hw: 6, hd: 0.4 },
    hedge: { type: 'hedge', r: 3 },
    hull: { type: 'hull', hw: 3, hd: 1.5 },
    edge: null
  })) {
    const b = field({ us: [], ge: ['Panzer IV H'] }, { hedgerows: false, tankFallback: false }),
      [k] = b.armor.tanks,
      way = thing ? 1 : -1; // toward higher z, or to the edge at z 0
    b.armor.place(k, x, thing ? z : 12, thing ? 0 : PI);
    const nose = () => k.solid.z + way * k.spec.half[0],
      face = thing ? nose() + 1 : 2,
      other = { x, z: face + (thing?.hd || 3), a: 0, h: 1.6, off: false, reach: 6, ...thing };
    if (thing) b.terrain.solids.push({ ...other, end: { ...other, hw: other.hd, hd: other.hw, a: -PI / 2 } });
    ticks(b, 100, () => (k.outUntil = b.armor.now + 1));
    const left = way * (face - nose());
    assert.ok(left > -0.01 && left < 0.5, `${what}: ${left} m short of it`);
  }
  // In a lane shut behind it, what it is to go round lies on the only way out: that way once more, not another objective.
  for (const on of [true, false]) {
    const b = field({ us: [], ge: ['Panzer IV H'] }, { hedgerows: false, tankApart: on }),
      [k] = b.armor.tanks;
    of(b, 1).forEach((m, i) => put(b, m, x - 8 + 3 * i, z + 30, 'stand'));
    of(b, 0).forEach((m, i) => put(b, m, 480, 20 + 4 * i));
    b.armor.place(k, x, z, 0);
    for (const [dx, dz, a, hw] of [
      [-5, 4, PI / 2, 12],
      [5, 4, PI / 2, 12],
      [0, -7, 0, 5]
    ])
      b.terrain.solids.push({
        type: 'cwall',
        x: x + dx,
        z: z + dz,
        a,
        hw,
        hd: 0.4,
        h: 1.6,
        off: false,
        reach: hw
      });
    k.avoid = [[x, z + 5]];
    ticks(b, 200);
    const went = Math.hypot(k.x - x, k.z - z);
    assert.ok(on ? went > 10 && !Object.keys(k.shut).length : went < 1, `out of the lane: ${went} m`);
  }
  // A round hedge is not a square: clear of its corner, a tank must not drive into it.
  for (const on of [true, false]) {
    const b = field({ us: ['M4A3 Sherman'], ge: [] }, { hedgerows: false, tankApart: on }),
      [k] = b.armor.tanks,
      [L, W] = k.spec.half,
      r = 3.1,
      t = 0.8,
      x = 40,
      z = 60,
      hedge = { type: 'hedge', x: x + W + r - t, z: z + L + r - t, r, h: 2, off: false, reach: r };
    b.terrain.solids.push(hedge);
    b.armor.place(k, x, z, 0);
    const depth = () => {
      const m = [k.x - k.spec.aft * Math.sin(k.heading), k.z - k.spec.aft * Math.cos(k.heading)],
        [L, W] = k.spec.half,
        s = Math.sin(k.heading),
        c = Math.cos(k.heading);
      let closest = Infinity;
      for (let f = -1; f <= 1; f += 0.1)
        for (let r = -1; r <= 1; r += 0.1) {
          const px = m[0] + f * L * s + r * W * c,
            pz = m[1] + f * L * c - r * W * s;
          closest = Math.min(closest, Math.hypot(px - hedge.x, pz - hedge.z) - hedge.r);
        }
      return -closest;
    };
    const start = depth();
    let worst = start;
    k.outUntil = (b.armor.now || 0) + 1;
    ticks(b, 80, () => {
      k.outUntil = b.armor.now + 1;
      worst = Math.max(worst, depth());
    });
    assert.ok(start < 0, `starts clear of the hedge: ${start}`);
    assert.ok(k.z > z + 0.1, `pushed on: ${k.z - z}`);
    assert.ok(worst < 0, `round hedge: ${worst} m into it (tankApart=${on})`);
  }
  console.log(
    'What a tank touches: two tanks part, one drives off a wreck, off the end of a wall, out from before one, out of a lane; into nothing; off flag'
  );
}

{
  // Among houses it takes a place with a long view toward the enemy and turns its front there; with the flag off it
  // stays where it stopped. And between houses it lets the men go first.
  const run = (more, pocket) => {
    const b = World.createBattle({
        seed: 4,
        armor: 1,
        scenario: 'urban-village',
        mapType: 'urban-village',
        tankInside: false, // any angle about it: with that it would look for one inside the objective alone
        ...more
      }),
      k = b.armor.tanks[0],
      o = b.objectives[1];
    b.bodyList(null, true).forEach((m, i) => put(b, m, 6 + i * 2, m.side ? 494 : 6));
    b.armor.place(b.armor.tanks[1], 480, 480, PI);
    still(b.armor.tanks[1]);
    let spot = null;
    for (let r = 0; r < 40 && !spot; r += 3)
      for (let j = 0; j < 12 && !spot; j++) {
        const x = o.x + r * Math.sin(j / 2),
          z = o.z + r * Math.cos(j / 2);
        if (b.terrain.free(x, z, 3.5)) spot = [x, z];
      }
    b.armor.place(k, spot[0], spot[1], 0);
    k.goal = { id: o.id, x: o.x, z: o.z };
    k.arrived = true;
    k.huntAt = Infinity;
    // A place walled in all round, and how much of the map one tick's search for a way there looks at.
    const { free, onRoad } = b.terrain;
    let looked = 0,
      most = 0;
    if (pocket) {
      b.terrain.free = function (x, z) {
        const d = Math.hypot(x - pocket.x, z - pocket.z);
        return !(d > 4 && d < 11) && free.apply(this, arguments);
      };
      b.terrain.onRoad = function () {
        looked++;
        return onRoad.apply(this, arguments);
      };
    }
    ticks(b, 500, () => {
      most = Math.max(most, looked);
      looked = 0;
    });
    return { b, k, most };
  };
  const { b, k } = run({}),
    H = b.terrain.features.filter(f => f.type === 'building').length;
  assert.ok(H > 10, 'a town');
  assert.ok(k.post, 'an angle taken');
  near(Math.cos(k.heading - k.post.a), 1, 0.02, 'its front down it');
  near(Math.hypot(k.x - k.post.x, k.z - k.post.z), 0, 3.5, 'at its place');
  assert.equal(run({ tankAngles: false }).k.post, null);
  // No way there: it holds where it is, and has not gone over the whole map for that (0.6 s, countryside seed 124).
  const shut = run({}, k.post);
  assert.ok(Math.hypot(shut.k.post.x - k.post.x, shut.k.post.z - k.post.z) > 11, 'another place');
  assert.ok(shut.most > 0 && shut.most < 30000, `one search looked at ${shut.most} neighbours`);
  assert.ok(run({ tankNear: false }, k.post).most > 100000, '?tankNear=0: over the whole map');
  console.log('Among houses: a long view held, front to it; off flag');
}

{
  // Into the objective (Ivan 2026-12-28: they stopped short of it). STAND_OFF from the middle of a town's small circle is outside
  // it. Once a tank knows of nobody in there it drives in, hull and all, and looks for its angle only inside. While it knows of
  // an enemy in there it covers from where it is, and with the flag off always.
  const run = (more, enemy) => {
    const b = World.createBattle({
        seed: 4,
        armor: 1,
        scenario: 'urban-village',
        mapType: 'urban-village',
        ...more
      }),
      [k, other] = b.armor.tanks,
      o = b.objectives[1],
      men = b.bodyList(null, true);
    men.forEach((m, i) => put(b, m, 6 + i * 2, m.side ? 494 : 6));
    b.armor.place(other, 480, 480, PI);
    still(other);
    let spot = null;
    for (let j = 0; j < 40 && !spot; j++) {
      const x = o.x + 32 * Math.sin(j / 6),
        z = o.z + 32 * Math.cos(j / 6);
      if (b.terrain.free(x, z, 3.5)) spot = [x, z];
    }
    b.armor.place(k, spot[0], spot[1], 0);
    k.goal = { id: o.id, x: o.x, z: o.z };
    k.arrived = true;
    k.huntAt = Infinity;
    k.gun = false;
    k.mgNext = Infinity;
    const from = () => Math.hypot(k.x - o.x, k.z - o.z),
      way = [from()],
      he = men.find(m => m.side !== k.side),
      seen = () => enemy && k.known.set('he', { key: 'he', x: o.x, z: o.z, t: b.armor.now || 0, man: he });
    seen();
    ticks(b, 600, () => {
      seen();
      way.push(from());
    });
    return { b, k, o, way, last: way.at(-1), in: o.r - k.spec.half[0] };
  };
  const { b, k, o, way, last, in: hull } = run({ tankInside: true });
  assert.equal(b.armor.stats.tactics.entered, 1);
  assert.ok(way[0] > o.r, `it begins outside: ${way[0]} m of ${o.r}`);
  assert.ok(last <= hull, `all of it inside: ${last} m, not ${hull}`);
  const first = way.findIndex(d => d <= hull);
  assert.ok(Math.max(...way.slice(first)) <= hull + 0.5, 'and it stays inside');
  assert.equal(k.goal.id, o.id);
  const kept = run({ tankInside: true }, true),
    off = run({ tankInside: false }, true);
  assert.equal(
    kept.b.armor.stats.tactics.entered,
    undefined,
    'an enemy in there: it covers from where it is'
  );
  assert.equal(run({ tankInside: false }).b.armor.stats.tactics.entered, undefined, '?tankInside=0');
  assert.deepEqual(kept.way, off.way, 'with an enemy in there it does what it did before');
  // A wreck must not be counted as driving into the objective.
  const wreck = run({ tankInside: true });
  wreck.b.armor.place(wreck.k, wreck.o.x + 32, wreck.o.z, 0);
  wreck.k.goal = { id: wreck.o.id, x: wreck.o.x, z: wreck.o.z };
  wreck.k.arrived = true;
  wreck.k.enterAt = 0;
  wreck.k.wreck = true;
  wreck.k.known.clear();
  const entered = wreck.b.armor.stats.tactics.entered;
  wreck.b.armor.step(0.1);
  assert.equal(wreck.b.armor.stats.tactics.entered, entered, 'a wreck does not enter');
  console.log(
    'Into the objective: once it knows of nobody there, inside from then on; an enemy in there; off flag'
  );
}

{
  // The roof gun (Ivan 2026-12-24: it does not wait for the turret): onto a man off to the side while the turret has
  // hardly begun, steady on him with the hull and turret turning under it, and he stays at it between men.
  const b = field({ us: ['M4A3 Sherman'], ge: [] }, { hedgerows: false }),
    k = b.armor.tanks[0],
    m = of(b, 1)[0];
  b.armor.place(k, OPEN[0], OPEN[1], 0);
  k.crew.aim = 0;
  k.goal = { id: 'none', x: k.x, z: k.z };
  k.arrived = true;
  k.gun = false;
  put(b, m, OPEN[0] + 60, OPEN[1], 'stand');
  m.hp = 1e6;
  let first = null,
    off = 0;
  const told = new Set();
  ticks(b, 30, i => {
    if (first == null && k.crew.shots) first = { i, aim: k.crew.aim, turret: k.turret };
    // Each round from the gun's own muzzle, not from where the turret points.
    for (const e of b.effects) {
      if (e.kind !== 'shot' || e.from !== k.id || told.has(e)) continue;
      told.add(e);
      const [r, f] = k.spec.hatch,
        x = k.x + r * Math.cos(k.turret) + f * Math.sin(k.turret) + k.spec.reach * Math.sin(k.crew.aim),
        z = k.z - r * Math.sin(k.turret) + f * Math.cos(k.turret) + k.spec.reach * Math.cos(k.crew.aim);
      off = Math.max(off, Math.hypot(e.x - x, e.z - z));
    }
  });
  assert.ok(first && first.i < 20, 'it fires within 2 s');
  assert.ok(off < 0.25, 'from its muzzle: ' + off);
  near(first.aim, PI / 2, 0.07, 'on him');
  assert.ok(first.turret < 0.9, 'the turret still far off him: ' + first.turret);
  // Turned under him, it stays on the man.
  ticks(b, 20, () => {
    k.heading += 0.05;
    k.turret += 0.05;
  });
  near(k.crew.aim, PI / 2, 0.07, 'still on him');
  put(b, m, 480, 480);
  const seen = new Set();
  ticks(b, 150, i => {
    if (i > 90) seen.add(k.crew.role), seen.add(Math.round(k.crew.aim * 5));
  });
  assert.ok(seen.has('gun') && seen.size > 3, 'and he stays at it, looking about');
  // Off: as it was.
  const c = field({ us: ['M4A3 Sherman'], ge: [] }, { roofGun: false, hedgerows: false });
  ticks(c, 20);
  assert.equal(c.armor.tanks[0].crew.free, undefined);
  console.log('Roof gun: on a man while the turret turns, steady over a turning hull, kept manned; off flag');
}

{
  // Bocage: every field shut to a tank but for its gates and the lane, the same for both sides, and men can get
  // everywhere.
  const Landscapes = require('./landscapes.js'),
    map = Landscapes('bocage', 3),
    banks = map.features.filter(f => f.type === 'hedgerow');
  assert.deepEqual(map, Landscapes('bocage', 3), 'by its seed');
  assert.ok(banks.length > 150 && banks.every(f => f.bank));
  for (const f of banks)
    assert.ok(
      banks.some(g => Math.hypot(g.x - 500 + f.x, g.z - 500 + f.z) < 1e-6 && Math.abs(g.hw - f.hw) < 1e-6),
      'its twin across the middle'
    );
  // The drill (his notes of 2026-12-21), a tank with prongs and its men before a field: gun through the near hedge,
  // smoke in both far corners, the men over in line firing, then through the bank after them.
  const run = (more, side = 0) => {
    const b = World.createBattle({
        seed: 3,
        scenario: 'bocage',
        squads: 1,
        enemySquads: 1,
        perSquad: 10,
        destruction: true,
        armor: { us: ['M4A3 Sherman'], ge: ['Panzer IV H'] },
        ...more
      }),
      k = b.armor.tanks[side],
      foe = b.armor.tanks[1 - side],
      bank = map.features.find(
        f => f.type === 'hedgerow' && !f.a && f.hw > 5 && f.z > 130 && f.z < 160 && f.x > 290 && f.x < 330
      ),
      x = bank.x;
    b.armor.place(foe, 480, 480, PI);
    still(foe);
    of(b, 1 - side).forEach((m, i) => put(b, m, 480 - 3 * i, 490));
    b.armor.place(k, x, bank.z - 22, 0);
    k.goal = { id: 'B', x, z: 250 };
    k.way = [
      [x, bank.z + 9],
      [x, 250]
    ];
    k.arrived = false;
    of(b, side).forEach((m, i) => put(b, m, x - 14 + 3 * i, bank.z - 26, 'stand'));
    return { b, k, x, z: bank.z };
  };
  const { b, k, x, z } = run({}),
    states = [],
    line = new Map();
  let nose = null,
    fired = 0,
    held = true;
  for (let i = 0; i < 1300 && !(states.includes('ram') && !k.drill); i++) {
    b.step();
    const s = k.drill;
    if (s && states[states.length - 1] !== s.state) states.push(s.state);
    if (s && s.state === 'fire') nose = k.z + k.spec.half[0] - k.spec.aft;
    // His task, given each tick: over there.
    for (const m of of(b, 0)) {
      const p = b.rt.adapter.tankScreenFor(m.id, x, 250);
      if (!p || !p.line) continue;
      if (p.go) line.set(m.id, p.x);
      if (p.go && b.rt.actionName[m.idx] === 'with-tank' && m.moving && b.rt.i.fire[m.idx]) fired++;
      if (!p.go && p.z > z) held = false;
    }
  }
  assert.deepEqual(states, ['near', 'fire', 'cross', 'back', 'ram']);
  near(nose, z - 1.7, 0.6, 'its bow at the bank');
  assert.ok(held, 'nobody over before the smoke');
  assert.ok(
    b.armor.stats.hedges.smoke >= 2 && b.armor.stats.hedges.raked > 50,
    'smoke, and the far bank raked'
  );
  const xs = [...line.values()].sort((p, q) => p - q);
  assert.ok(xs.length >= 4 && xs.every((v, i) => !i || v - xs[i - 1] > 5), 'in a line, well apart');
  assert.ok(fired > 100, 'firing as they walk: ' + fired);
  assert.ok(k.z - k.spec.half[0] > z, 'through it');
  const at = b.armor.events.find(e => e.kind === 'ram');
  near(at.x, x, 2, 'where it went');
  b.armor.place(k, x, z + 25, 0);
  assert.ok(b.terrain.free(at.x, at.z, 2.6), 'a gap that the next tank fits');
  assert.equal(b.armor.stats.hedges.rammed, 1);
  // One shell does not open a bank, and with the flag off there is no drill.
  const c = run({ hedgerows: false }),
    wall = c.b.terrain.features.find(f => f.type === 'hedgerow' && f.hw > 5 && f.z < 100);
  c.b.terrain.impact(wall.x, wall.z, 1, 'shell');
  assert.ok(!c.b.terrain.free(wall.x, wall.z, 0), 'the bank stands');
  for (let i = 0; i < 300; i++) c.b.step();
  assert.ok(!c.k.drill && c.b.armor.stats.hedges.drills === 0 && c.k.z < z);
  // It was after a tank it had heard, and gives that up at the bank: it goes through, and then where it is wanted. Until then it
  // leads nobody (a man beside it who asked for his place behind it stopped the battle: bocage seed 111, 464 s).
  {
    const { b, k, x, z } = run({});
    k.goal = { id: 'hunt', x, z: 250, near: 3 };
    k.hunt = { until: Infinity };
    let through = false;
    for (let i = 0; i < 900 && !through; i++) {
      b.step();
      for (const m of of(b, 0)) b.rt.adapter.tankScreenFor(m.id, x, 250);
      if (k.drill && k.hunt) k.hunt.until = 0;
      through = !k.drill && k.z - k.spec.half[0] > z && !!k.goal;
    }
    assert.ok(
      through && !k.hunt && b.objectives.some(o => o.id === k.goal.id),
      'through, and on to an objective'
    );
  }
  // With no prongs they do the same and, with nobody to blow them a hole, go round by the gates.
  const d = World.createBattle({
    seed: 2,
    scenario: 'bocage',
    squads: 3,
    enemySquads: 3,
    destruction: true,
    armor: { us: [], ge: ['Panzer IV H', 'Panzer II Luchs'] },
    charges: false
  });
  for (let i = 0; i < 1600; i++) d.step();
  assert.ok(d.armor.stats.hedges.drills > 0, 'drills without prongs');
  assert.equal(d.armor.stats.hedges.rammed, 0);
  assert.ok(Math.min(...d.armor.tanks.map(q => q.z)) < 350, 'and they get through');
  assert.equal(d.armor.stats.hedges.blown, 0);
  // Engineers' work: a German tank waits, backed off; a rifleman sets his charge at the foot of the bank and gets
  // clear; it drives through the hole.
  {
    const { b, k, x, z } = run({}, 1);
    let was = null,
      seen = [],
      lit = null;
    for (let i = 0; i < 1500 && !(seen.includes('ram') && !k.drill); i++) {
      b.step();
      const s = k.drill && k.drill.state;
      if (s && s !== was) seen.push((was = s));
      const g = b.grenades.find(q => q.placed);
      if (g && !lit) lit = { x: g.x, z: g.z, gap: g.z - k.z };
    }
    assert.deepEqual(seen, ['near', 'fire', 'cross', 'back', 'sap', 'ram']);
    near(lit.x, x, 1, 'the charge where the tank stood');
    assert.ok(
      lit.z < z - 1.6 && lit.z > z - 3 && lit.gap > 6,
      'at the foot of the bank, the tank clear of it'
    );
    assert.ok(k.z - k.spec.half[0] > z && k.tracks && !k.wreck, 'through it');
    assert.deepEqual([b.armor.stats.hedges.blown, b.armor.stats.hedges.rammed], [1, 0]);
  }
  console.log('Hedgerows: ' + states.join(', ') + '; ' + xs.length + ' men across in line; off flag');
}

{
  // Whole battles, men and tanks: the same seed gives the same battle, tick for tick; nothing hears from whoever
  // watches; no man ends a tick inside a hull; and what happened is told in order, once.
  const hash = (b, read) => {
    const h = require('node:crypto').createHash('sha1');
    let last = 0;
    for (let i = 0; i < 900 && b.step(); i++) {
      const men = b.bodyList(null, true);
      for (const e of b.armor.events) if (e.n > last) assert.equal(e.n, ++last, 'events in order');
      for (const k of b.armor.tanks) {
        assert.ok([k.x, k.z, k.heading, k.turret, k.v].every(Number.isFinite));
        const [L, W] = k.spec.half,
          cx = k.x - k.spec.aft * Math.sin(k.heading),
          cz = k.z - k.spec.aft * Math.cos(k.heading);
        for (const m of men) {
          const f = (m.x - cx) * Math.sin(k.heading) + (m.z - cz) * Math.cos(k.heading),
            r = (m.x - cx) * Math.cos(k.heading) - (m.z - cz) * Math.sin(k.heading);
          if (!m.downed && m.stance !== 'prone' && Math.abs(f) < L - 0.7 && Math.abs(r) < W - 0.7) inside++;
        }
        if (read) men.slice(0, 5).forEach(m => b.armor.shows(m, k));
      }
      h.update(
        JSON.stringify([
          men.map(m => [m.x, m.z, m.hp]),
          b.armor.tanks.map(k => [k.x, k.z, k.heading, k.loss])
        ])
      );
    }
    return h.digest('hex');
  };
  let inside = 0;
  const make = seed =>
    World.createBattle({ seed, squads: 3, enemySquads: 3, armor: 2, destruction: true, scenario: 'meeting' });
  const one = make(3),
    two = make(3);
  assert.equal(hash(one, false), hash(two, true));
  assert.ok(one.armor.stats.shells.he + one.armor.stats.shells.ap > 0, 'they fire');
  assert.equal(inside, 0, 'men inside hulls');
  console.log('Battles: repeatable, ' + JSON.stringify(one.armor.stats));
}

// A tank that leaves its hedgerow drill must not keep a lay on one of its corners: bocage seed 36 used to crash
// (k.drill or k.drill.lay was gone, and serve fired the stale aim), and seed 14 does the same with nests.
{
  for (const [seed, ticks] of [
    [36, 1600],
    [14, 2500]
  ]) {
    const b = World.createBattle({ scenario: 'bocage', seed, armor: 2, destruction: true, trueFlight: true });
    for (let i = 0; i < ticks && b.step(); i++) {}
    assert.ok(b.time > 100, `bocage ${seed}: the battle runs on past the drill`);
  }
  console.log('Hedgerow drill: a tank that leaves it fires no stale lay');
}
