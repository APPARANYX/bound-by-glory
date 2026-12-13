#!/usr/bin/env node
/* Observe-only BRAID combat audit.
 *
 * The fixed matrix is the PR #905 combat contract. It records attack quality,
 * grenade outcomes and the shot/geometry invariants without consuming either
 * simulation RNG stream. Use --report-only while collecting a failing baseline.
 */
'use strict';

var path = require('path');
var root = process.env.BRAID_ROOT
  ? path.resolve(process.env.BRAID_ROOT)
  : path.resolve(__dirname, '..', '..');
var World = require(path.join(root, 'braid', 'world.js'));
var Braid = require(path.join(root, 'braid', 'braid.js'));

var args = process.argv.slice(2);
function value(name, fallback) {
  var at = args.indexOf('--' + name);
  return at >= 0 && args[at + 1] != null ? args[at + 1] : fallback;
}
function flag(name) {
  return args.indexOf('--' + name) >= 0;
}

var duration = +value('seconds', 600);
var only = value('case', '');
var json = flag('json');
var reportOnly = flag('report-only');
var skipMeta = flag('skip-meta');

var CASES = [
  ['countryside-1', { scenario: 'countryside', seed: 1, squads: 5, enemySquads: 5 }],
  ['countryside-7', { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }],
  ['countryside-11', { scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }],
  ['countryside-42', { scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }],
  ['meeting-3', { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }],
  ['meeting-7', { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 }],
  ['defense-7-5v5', { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 }],
  ['village-7-3v3', { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 }],
  ['strongpoint-7-3v3', { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 }],
  ['trench-7-2v2', { scenario: 'trench', seed: 7, squads: 2, enemySquads: 2 }],
  ['duel-7-1v1', { scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }],
  ['open-cover-7-1v1', { scenario: 'open-cover', seed: 7, squads: 1, enemySquads: 1 }],
  ['cutoff-7-1v2', { scenario: 'cutoff', seed: 7, squads: 1, enemySquads: 2 }]
];

function round(v, places) {
  var m = Math.pow(10, places == null ? 2 : places);
  return Math.round(v * m) / m;
}
function distanceToSegment(ax, az, bx, bz, px, pz) {
  var dx = bx - ax;
  var dz = bz - az;
  var l2 = dx * dx + dz * dz || 1e-9;
  var t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return {
    distance: Math.hypot(ax + dx * t - px, az + dz * t - pz),
    along: t * Math.sqrt(l2),
    length: Math.sqrt(l2)
  };
}
function localPoint(feature, x, z) {
  var dx = x - feature.x;
  var dz = z - feature.z;
  var co = Math.cos(feature.a || 0);
  var si = Math.sin(feature.a || 0);
  return { x: dx * co + dz * si, z: -dx * si + dz * co };
}
function insideHouse(feature, x, z) {
  var p = localPoint(feature, x, z);
  return Math.abs(p.x) <= feature.hw - 0.6 && Math.abs(p.z) <= feature.hd - 0.6;
}
function segmentCrossesHouse(feature, ax, az, bx, bz) {
  if (insideHouse(feature, ax, az) || insideHouse(feature, bx, bz)) return false;
  var p = localPoint(feature, ax, az);
  var q = localPoint(feature, bx, bz);
  var hw = feature.hw - 0.6;
  var hd = feature.hd - 0.6;
  var dx = q.x - p.x;
  var dz = q.z - p.z;
  var t0 = 0;
  var t1 = 1;
  var tests = [
    [-dx, p.x + hw],
    [dx, hw - p.x],
    [-dz, p.z + hd],
    [dz, hd - p.z]
  ];
  for (var i = 0; i < tests.length; i++) {
    var den = tests[i][0];
    var num = tests[i][1];
    if (Math.abs(den) < 1e-9) {
      if (num < 0) return false;
      continue;
    }
    var t = num / den;
    if (den < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}
function emptyInvariants() {
  return {
    aimedWithoutVisible: 0,
    reciprocalLos: 0,
    friendlyLane: 0,
    crossHouse: 0,
    bodyInSolid: 0,
    moveOver047: 0,
    grenadeNearThrower: 0,
    deadFiring: 0,
    sprintFiring: 0
  };
}
function nearestEnemyRange(battle, body) {
  var foes = battle.bodyList(1 - body.side, true);
  var best = Infinity;
  for (var i = 0; i < foes.length; i++)
    best = Math.min(best, Math.hypot(body.x - foes[i].x, body.z - foes[i].z));
  return best;
}
function blankDeathBreakdown() {
  return {
    total: 0,
    open: 0,
    cover: 0,
    moving: 0,
    still: 0,
    rangeUnder30: 0,
    range30To60: 0,
    rangeOver60: 0,
    rangeSum: 0,
    actions: Object.create(null)
  };
}

function runCase(label, options, opts) {
  opts = opts || {};
  var battle;
  var invariants = emptyInvariants();
  var shots = [
    {
      aimed: 0,
      suppression: 0,
      suppressionOnTarget: 0,
      peekOpportunities: 0,
      suppressionPinned: 0
    },
    {
      aimed: 0,
      suppression: 0,
      suppressionOnTarget: 0,
      peekOpportunities: 0,
      suppressionPinned: 0
    }
  ];
  var pendingSuppression = [];
  var houses;
  var shotSerial = 0;
  var shotEvents = Object.create(null);
  var lastFiredAt = Object.create(null);
  var battleOptions = Object.assign({}, options, {
    duration: opts.duration == null ? duration : opts.duration,
    onShot: function (shooter, target, tx, tz) {
      var sideShots = shots[shooter.side];
      var intent = battle.rt.intent(shooter.idx);
      lastFiredAt[shooter.idx] = battle.time;
      if (!shooter.alive) invariants.deadFiring++;
      if (intent.move && intent.mode === 'dash') invariants.sprintFiring++;
      if (target) {
        sideShots.aimed++;
        /* A man down is never in visible: aimed fire at him is legal only as
           the one this look saw lying within 25 m (finishOff, downSeen). */
        if (
          target.downed
            ? shooter.downSeen !== target.idx
            : !shooter.visible || !shooter.visible.has(target.idx)
        )
          invariants.aimedWithoutVisible++;
        if (!battle.los(target.x, target.z, shooter.x, shooter.z, target.stance, shooter.stance))
          invariants.reciprocalLos++;
      } else {
        sideShots.suppression++;
        var recipients = [];
        var foes = battle.bodyList(1 - shooter.side, true);
        for (var f = 0; f < foes.length; f++) {
          if (Math.hypot(foes[f].x - tx, foes[f].z - tz) < 7) recipients.push(foes[f].idx);
        }
        if (recipients.length) {
          sideShots.suppressionOnTarget++;
          var peeking = recipients.filter(function (idx) {
            return !!battle.rt.i.peekUp[idx];
          });
          if (peeking.length) {
            sideShots.peekOpportunities++;
            var serial = ++shotSerial;
            shotEvents[serial] = { side: shooter.side, pinned: false };
            for (var r = 0; r < peeking.length; r++)
              pendingSuppression.push({ serial: serial, idx: peeking[r], until: battle.time + 0.8 });
          }
        }
      }
      var friends = battle.bodyList(shooter.side, true);
      for (var i = 0; i < friends.length; i++) {
        var friend = friends[i];
        if (friend === shooter) continue;
        var lane = distanceToSegment(shooter.x, shooter.z, tx, tz, friend.x, friend.z);
        if (lane.along >= 1.5 && lane.along <= lane.length - 1 && lane.distance < 0.6) {
          invariants.friendlyLane++;
          break;
        }
      }
      for (var h = 0; h < houses.length; h++) {
        if (segmentCrossesHouse(houses[h], shooter.x, shooter.z, tx, tz)) {
          invariants.crossHouse++;
          break;
        }
      }
    }
  });
  battle = World.createBattle(battleOptions);
  houses = battle.covers.filter(function (f) {
    return f.type === 'building';
  });
  if (opts.inspect) battle.rt.inspect = battle.rt.idOf('us-s0-m0');

  var deaths = [blankDeathBreakdown(), blankDeathBreakdown()];
  var aliveBefore = Object.create(null);
  var before = Object.create(null);
  var grenadeBefore = [];
  var boundState = Object.create(null);
  var bounds = [
    { started: 0, finished: 0 },
    { started: 0, finished: 0 }
  ];
  var breakTicks = [0, 0];
  var aliveTicks = [0, 0];
  var grenadeTracks = new Map();
  var grenadeSafety = { unsafeAtRelease: 0, postThrowIngress: 0, unsafeGoalSamples: 0 };
  var boundFire = [
    { starts: 0, startsWithFire: 0, movingTicks: 0, movingWithFireTicks: 0 },
    { starts: 0, startsWithFire: 0, movingTicks: 0, movingWithFireTicks: 0 }
  ];

  battle.order.forEach(function (id) {
    aliveBefore[id] = true;
  });
  for (var a = 0; a < battle.rt.n; a++) {
    if (battle.rt.i.kind[a] === Braid.KIND.SQUAD) boundState[a] = battle.rt.i.boundState[a];
  }

  while (!battle.ended) {
    var liveBefore = battle.bodyList(null, true);
    for (var p = 0; p < liveBefore.length; p++) {
      var body = liveBefore[p];
      var cs = battle.rt.coverState && battle.rt.coverState[body.idx];
      before[body.id] = {
        moving: !!body.moving,
        sheltered: !!(cs && battle.time - cs.t < 2 && cs.sheltered),
        range: nearestEnemyRange(battle, body),
        action: battle.rt.actionName[body.idx]
      };
    }
    grenadeBefore = battle.grenades.slice();
    battle.step();

    for (var gl = 0; gl < battle.grenades.length; gl++) {
      var liveGrenade = battle.grenades[gl];
      if (liveGrenade.kind === 'smoke') continue;
      var tracked = grenadeTracks.get(liveGrenade);
      if (!tracked) {
        tracked = Object.create(null);
        grenadeTracks.set(liveGrenade, tracked);
      }
      var friendlies = battle.bodyList(liveGrenade.side, true);
      for (var gf = 0; gf < friendlies.length; gf++) {
        var friendly = friendlies[gf];
        if (friendly.id === liveGrenade.from) continue;
        var inside = Math.hypot(friendly.x - liveGrenade.tx, friendly.z - liveGrenade.tz) < 13;
        if (tracked[friendly.id] == null) {
          tracked[friendly.id] = inside;
          if (inside) grenadeSafety.unsafeAtRelease++;
        } else {
          if (!tracked[friendly.id] && inside) grenadeSafety.postThrowIngress++;
          tracked[friendly.id] = inside;
        }
        var friendlyIntent = battle.rt.intent(friendly.idx);
        if (
          friendlyIntent.move &&
          Math.hypot(friendly.x - liveGrenade.tx, friendly.z - liveGrenade.tz) >= 13 &&
          distanceToSegment(
            friendly.x,
            friendly.z,
            friendlyIntent.x,
            friendlyIntent.z,
            liveGrenade.tx,
            liveGrenade.tz
          ).distance < 13
        )
          grenadeSafety.unsafeGoalSamples++;
      }
    }

    for (var ps = pendingSuppression.length - 1; ps >= 0; ps--) {
      var pending = pendingSuppression[ps];
      var event = shotEvents[pending.serial];
      if (
        event &&
        !event.pinned &&
        battle.rt.i.alive[pending.idx] &&
        battle.rt.i.underFire[pending.idx] &&
        !battle.rt.i.peekUp[pending.idx]
      ) {
        event.pinned = true;
        shots[event.side].suppressionPinned++;
      }
      if (!event || event.pinned || battle.time >= pending.until) pendingSuppression.splice(ps, 1);
    }

    for (var g = 0; g < grenadeBefore.length; g++) {
      var grenade = grenadeBefore[g];
      if (grenade.kind === 'smoke' || battle.grenades.indexOf(grenade) >= 0) continue;
      if (Math.hypot(grenade.tx - grenade.sx, grenade.tz - grenade.sz) < 6) invariants.grenadeNearThrower++;
    }

    for (var bi = 0; bi < battle.order.length; bi++) {
      var id = battle.order[bi];
      var current = battle.bodies[id];
      if (current.alive) {
        if (!battle.terrain.free(current.x, current.z, 0.6)) invariants.bodyInSolid++;
        if (
          current.previous &&
          Math.hypot(current.x - current.previous.x, current.z - current.previous.z) >
            0.47 * Math.max(1, current.dashMul || 1) + 1e-7
        )
          invariants.moveOver047++;
        aliveTicks[current.side]++;
        if (battle.rt.actionName[current.idx] === 'break') breakTicks[current.side]++;
      }
      if (aliveBefore[id] && !current.alive) {
        var d = deaths[current.side];
        var prior = before[id] || { moving: false, sheltered: false, range: Infinity, action: 'unknown' };
        d.total++;
        d[prior.sheltered ? 'cover' : 'open']++;
        d[prior.moving ? 'moving' : 'still']++;
        if (prior.range < 30) d.rangeUnder30++;
        else if (prior.range < 60) d.range30To60++;
        else d.rangeOver60++;
        if (Number.isFinite(prior.range)) d.rangeSum += prior.range;
        d.actions[prior.action] = (d.actions[prior.action] || 0) + 1;
      }
      aliveBefore[id] = current.alive;
    }

    for (var sq = 0; sq < battle.rt.n; sq++) {
      if (battle.rt.i.kind[sq] !== Braid.KIND.SQUAD) continue;
      var old = boundState[sq] || 0;
      var now = battle.rt.i.boundState[sq] || 0;
      var side = battle.rt.i.side[sq];
      var movingTeam = battle.rt.i.boundTeam[sq];
      var baseFiring = false;
      var children = battle.rt.children[sq];
      if (now && movingTeam >= 0) {
        for (var ch = 0; ch < children.length; ch++) {
          var member = children[ch];
          if (
            battle.rt.i.alive[member] &&
            battle.rt.i.team[member] !== movingTeam &&
            battle.time - (lastFiredAt[member] == null ? -Infinity : lastFiredAt[member]) <= 1
          ) {
            baseFiring = true;
            break;
          }
        }
        /* The squad's own rule for a crossing without fire: its delivered
           smoke, ready and not yet gone, within 8 m of the bound. */
        var smokeRes = battle.rt.smokeResults[sq],
          F = battle.rt.f,
          smoked = false;
        if (
          smokeRes &&
          smokeRes.status === 'landed' &&
          battle.time >= smokeRes.readyAt &&
          battle.time < smokeRes.expiresAt
        ) {
          var ax = F.boundFromX[sq],
            az = F.boundFromZ[sq],
            sdx = F.boundX[sq] - ax,
            sdz = F.boundZ[sq] - az,
            sl2 = sdx * sdx + sdz * sdz || 1,
            su = Math.max(0, Math.min(1, ((smokeRes.x - ax) * sdx + (smokeRes.z - az) * sdz) / sl2));
          smoked = Math.hypot(ax + sdx * su - smokeRes.x, az + sdz * su - smokeRes.z) <= 8;
        }
        for (var mv = 0; mv < children.length; mv++) {
          var mover = children[mv];
          if (
            !battle.rt.i.alive[mover] ||
            battle.rt.i.team[mover] !== movingTeam ||
            battle.rt.actionName[mover] !== 'bound' ||
            !battle.rt.i.move[mover]
          )
            continue;
          boundFire[side].movingTicks++;
          if (baseFiring) boundFire[side].movingWithFireTicks++;
          // Contact bounds (rushes) apart from overwatch walks before contact, where there is nobody to fire at.
          var mtask = battle.rt.tasks[mover];
          if (mtask && mtask.rush) {
            boundFire[side].contactMovingTicks = (boundFire[side].contactMovingTicks || 0) + 1;
            if (baseFiring)
              boundFire[side].contactMovingWithFireTicks =
                (boundFire[side].contactMovingWithFireTicks || 0) + 1;
            if (baseFiring || smoked)
              boundFire[side].contactMovingCoveredTicks =
                (boundFire[side].contactMovingCoveredTicks || 0) + 1;
          }
        }
      }
      if (!old && now) {
        bounds[side].started++;
        boundFire[side].starts++;
        if (baseFiring) boundFire[side].startsWithFire++;
      }
      if (old && !now) bounds[side].finished++;
      boundState[sq] = now;
    }
  }

  for (var s = 0; s < 2; s++) {
    deaths[s].meanRange = deaths[s].total ? round(deaths[s].rangeSum / deaths[s].total, 1) : 0;
    delete deaths[s].rangeSum;
    shots[s].suppressionSharePct = round(
      (100 * shots[s].suppression) / Math.max(1, shots[s].aimed + shots[s].suppression),
      1
    );
    shots[s].suppressionOnTargetPct = round(
      (100 * shots[s].suppressionOnTarget) / Math.max(1, shots[s].suppression),
      1
    );
    shots[s].suppressionPinnedPct = round(
      (100 * shots[s].suppressionPinned) / Math.max(1, shots[s].peekOpportunities),
      1
    );
    shots[s].suppressionPinnedAllPct = round(
      (100 * shots[s].suppressionPinned) / Math.max(1, shots[s].suppression),
      1
    );
    boundFire[s].startsWithFirePct = round(
      (100 * boundFire[s].startsWithFire) / Math.max(1, boundFire[s].starts),
      1
    );
    boundFire[s].contactMovingWithFirePct = round(
      (100 * (boundFire[s].contactMovingWithFireTicks || 0)) /
        Math.max(1, boundFire[s].contactMovingTicks || 0),
      1
    );
    // Moving with a base-team shot in the last 1 s, or under the squad's smoke.
    boundFire[s].contactMovingCoveredPct = round(
      (100 * (boundFire[s].contactMovingCoveredTicks || 0)) /
        Math.max(1, boundFire[s].contactMovingTicks || 0),
      1
    );
    boundFire[s].movingWithFirePct = round(
      (100 * boundFire[s].movingWithFireTicks) / Math.max(1, boundFire[s].movingTicks),
      1
    );
  }
  var summary = battle.summary();
  var captures = [0, 0];
  for (var c = 0; c < summary.captures.length; c++) captures[summary.captures[c].owner === 'us' ? 0 : 1]++;
  return {
    label: label,
    options: options,
    time: summary.time,
    winner: summary.winner,
    kills: summary.kills,
    captures: { us: captures[0], ge: captures[1] },
    bounds: { us: bounds[0], ge: bounds[1] },
    fireMovement: { us: boundFire[0], ge: boundFire[1] },
    breakSharePct: {
      us: round((100 * breakTicks[0]) / Math.max(1, aliveTicks[0]), 2),
      ge: round((100 * breakTicks[1]) / Math.max(1, aliveTicks[1]), 2)
    },
    fire: { us: shots[0], ge: shots[1] },
    deaths: { us: deaths[0], ge: deaths[1] },
    grenades: summary.grenades,
    grenadeKills: summary.grenadeKills,
    friendlyKills: battle.stats.friendlyKills || 0,
    grenadeSafety: grenadeSafety,
    invariants: invariants,
    fingerprint: opts.fingerprint ? fingerprint(battle) : undefined
  };
}

function fingerprint(battle) {
  var bodies = battle.order.map(function (id) {
    var b = battle.bodies[id];
    return [
      id,
      b.alive ? 1 : 0,
      round(b.x, 6),
      round(b.z, 6),
      round(b.hp, 6),
      b.stance,
      battle.rt.actionName[b.idx],
      battle.rt.i.move[b.idx],
      round(battle.rt.f.intentX[b.idx], 6),
      round(battle.rt.f.intentZ[b.idx], 6)
    ];
  });
  return JSON.stringify({
    summary: battle.summary(),
    bodies: bodies,
    objectives: battle.objectives.map(function (o) {
      return [o.id, o.owner, round(o.progress.us, 6), round(o.progress.ge, 6)];
    }),
    runtimeRng: battle.rt.rng.s,
    sequence: battle.rt.seq
  });
}

function losSymmetry() {
  var battle = World.createBattle({ scenario: 'countryside', seed: 7, duration: 1 });
  var rng = new Braid.Rng(0x905bda1d);
  var stances = ['stand', 'crouch', 'prone'];
  var mismatches = 0;
  var total = 400000;
  var first = null;
  for (var i = 0; i < total; i++) {
    var ax = 2 + rng.next() * (battle.size - 4);
    var az = 2 + rng.next() * (battle.size - 4);
    var bx = 2 + rng.next() * (battle.size - 4);
    var bz = 2 + rng.next() * (battle.size - 4);
    var sa = stances[(rng.next() * stances.length) | 0];
    var sb = stances[(rng.next() * stances.length) | 0];
    var forward = battle.los(ax, az, bx, bz, sa, sb);
    var reverse = battle.los(bx, bz, ax, az, sb, sa);
    if (forward !== reverse) {
      mismatches++;
      if (!first)
        first = { ax: ax, az: az, bx: bx, bz: bz, sa: sa, sb: sb, forward: forward, reverse: reverse };
    }
  }
  return { pairs: total, mismatches: mismatches, first: first };
}

function friendlyGrenadeFixture() {
  var battle = World.createBattle({ scenario: 'duel', seed: 905, squads: 1, enemySquads: 1, duration: 5 });
  var mover = battle.bodies['us-s0-m7'];
  var thrower = battle.bodies['us-s0-m0'];
  var gx = mover.x + 10;
  var gz = mover.z;
  var startDistance = Math.hypot(mover.x - gx, mover.z - gz);
  battle.rt.thinkHeap = new Braid.Heap();
  for (var i = 0; i < battle.rt.n; i++) battle.rt.f.thinkAt[i] = Infinity;
  battle.rt.move(mover.idx, mover.x + 20, mover.z, 'walk');
  battle.grenades.push({
    fuse: 4.5,
    side: mover.side,
    from: thrower.id,
    x: gx,
    z: gz,
    sx: thrower.x,
    sz: thrower.z,
    ix: gx,
    iz: gz,
    tx: gx,
    tz: gz,
    H: 0,
    s1: 1,
    h: 0,
    bounced: false,
    flightA: 0,
    flight: 0,
    landed: true,
    t: 0.4
  });
  battle.step();
  var afterFirst = Math.hypot(mover.x - gx, mover.z - gz);
  for (var step = 0; step < 6; step++) battle.step();
  return {
    blockedBeforeReaction: afterFirst >= startDistance - 1e-6,
    urgentAction: battle.rt.actionName[mover.idx] === 'grenade',
    startDistance: round(startDistance, 3),
    afterFirst: round(afterFirst, 3),
    afterReaction: round(Math.hypot(mover.x - gx, mover.z - gz), 3)
  };
}

function metaChecks() {
  var base = { scenario: 'meeting', seed: 7, squads: 5, enemySquads: 5 };
  var replayA = runCase('replay-a', base, { duration: 180, fingerprint: true });
  var replayB = runCase('replay-b', base, { duration: 180, fingerprint: true });
  var inspectOff = runCase('inspect-off', base, { duration: 180, fingerprint: true });
  var inspectOn = runCase('inspect-on', base, { duration: 180, fingerprint: true, inspect: true });
  return {
    los: losSymmetry(),
    replay: { seconds: 180, identical: replayA.fingerprint === replayB.fingerprint },
    inspector: { seconds: 180, identical: inspectOff.fingerprint === inspectOn.fingerprint },
    friendlyGrenade: friendlyGrenadeFixture()
  };
}

var selected = CASES.filter(function (entry) {
  return !only || entry[0] === only;
});
if (!selected.length) {
  console.error('Unknown --case ' + only);
  process.exit(2);
}

var results = selected.map(function (entry) {
  return runCase(entry[0], entry[1]);
});
var totals = {
  cases: results.length,
  kills: { us: 0, ge: 0 },
  captures: { us: 0, ge: 0 },
  grenades: 0,
  grenadeKills: 0,
  friendlyKills: 0,
  grenadeSafety: { unsafeAtRelease: 0, postThrowIngress: 0, unsafeGoalSamples: 0 },
  invariants: emptyInvariants()
};
results.forEach(function (result) {
  totals.kills.us += result.kills.us;
  totals.kills.ge += result.kills.ge;
  totals.captures.us += result.captures.us;
  totals.captures.ge += result.captures.ge;
  totals.grenades += result.grenades;
  totals.grenadeKills += result.grenadeKills;
  totals.friendlyKills += result.friendlyKills;
  Object.keys(totals.grenadeSafety).forEach(function (key) {
    totals.grenadeSafety[key] += result.grenadeSafety[key];
  });
  Object.keys(totals.invariants).forEach(function (key) {
    totals.invariants[key] += result.invariants[key];
  });
});
var meta = skipMeta ? null : metaChecks();
var output = {
  duration: duration,
  revision: process.env.BRAID_SHA || null,
  results: results,
  totals: totals,
  meta: meta
};

if (json) console.log(JSON.stringify(output, null, 2));
else {
  console.log('BRAID combat audit: ' + duration + ' s, ' + results.length + ' battle(s)');
  results.forEach(function (r) {
    console.log(
      [
        r.label.padEnd(22),
        ('K ' + r.kills.us + '/' + r.kills.ge).padEnd(10),
        ('C ' + r.captures.us + '/' + r.captures.ge).padEnd(8),
        ('B ' + r.bounds.us.started + '/' + r.bounds.us.finished).padEnd(10),
        ('bof ' + r.fireMovement.us.movingWithFirePct + '%').padEnd(11),
        ('break ' + r.breakSharePct.us + '%').padEnd(13),
        ('supp ' + r.fire.us.suppressionSharePct + '%').padEnd(12),
        ('pin ' + r.fire.us.suppressionPinnedPct + '%').padEnd(11),
        'FF ' + r.friendlyKills
      ].join(' ')
    );
  });
  console.log('TOTAL ' + JSON.stringify(totals));
  if (meta) console.log('META ' + JSON.stringify(meta));
}

var invariantFailures = Object.keys(totals.invariants).reduce(function (sum, key) {
  return sum + totals.invariants[key];
}, 0);
var metaFailures =
  meta &&
  (meta.los.mismatches ||
    !meta.replay.identical ||
    !meta.inspector.identical ||
    !meta.friendlyGrenade.blockedBeforeReaction ||
    !meta.friendlyGrenade.urgentAction)
    ? 1
    : 0;
if (
  !reportOnly &&
  (invariantFailures || totals.friendlyKills || totals.grenadeSafety.postThrowIngress || metaFailures)
)
  process.exitCode = 1;
