#!/usr/bin/env node
'use strict';
/* Spec 004 S2 (T014): an adopted order is a direction, not a leash. In the skills lab a sergeant in
   contact takes cover, then personally adopts a movement order (he is his own sender, so Command
   Reception delivers it). Checked:
   1. the envelope names an area (data.area, from the formation layout) and ?orderDirections=0 drops it;
   2. when able he leaves his cover toward the order's area on his own and gets inside it, with no new
      order; on the S1 baseline (and under ?orderDirections=0) he stays parked in the cover forever;
   3. while he is not able (reloading) he waits, and when he is able again he goes, on the same order;
   4. when his cover is already inside the area he keeps it rather than shuffling to the exact point.
   The controller carries no lab squad, so the order is republished each step under one key, as the
   Squad Leader's persistent order would be. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { range } = require('./fixtures/soldier-skills-lab-fixture');

const COVER_SETTLE = 30; // lab steps (about 0.15 s each)

function run(query, target, opts) {
  opts = opts || {};
  const w = range('labMode=soldier&labRole=sergeant' + (query || ''));
  const man = w.sim.rosterOf('us')[0];
  w.lab.advance(COVER_SETTLE);
  assert.ok(man.eng.ownCover, 'fixture: he holds his own cover before the order');
  const cover = { x: man.root.position.x, z: man.root.position.z };
  /* opts.holdingTask: the controller holds him in a fire drill every tick, as the live lab's controller does
     (Kit, #907: recognize, then fire, parked him at 0.00 m after follow-direction fired once). */
  if (opts.holdingTask) {
    const E = w.root.BattleEngagement,
      real = w.root.BattleTacticalController;
    w.root.BattleTacticalController = Object.assign(Object.create(real || null), {
      controls: (b, q) => q === man.squad || !!(real && real.controls(b, q)),
      dispatch: (b, q, kind, s) => {
        if (q !== man.squad) return !!(real && real.dispatch(b, q, kind, s));
        if (kind !== 'engagement' || s !== man) return false;
        E.controllerCombat.start(s, b, opts.holdingTask);
        return true;
      }
    });
  }
  const Q = w.root.BattleSquadStability,
    CR = w.root.BattleCommandReception;
  const track = [];
  for (let i = 0; i < (opts.steps || 120); i++) {
    if (opts.busyUntil && i < opts.busyUntil) man.reloading = true;
    else if (opts.busyUntil && i === opts.busyUntil) man.reloading = false;
    Q.controllerMovement.publish(man.squad, w.sim, man, target, 'order-directions-check');
    w.lab.advance(1);
    track.push({ x: man.root.position.x, z: man.root.position.z, key: man._fireteamPublishKey });
  }
  const rec = CR.adoptedView(man, w.sim, 'movement', 'soldier:' + String(man.id));
  return {
    man,
    cover,
    track,
    rec,
    last: track[track.length - 1],
    formationFor: sq => w.root.SquadAI.formationFor(sq)
  };
}
const gap = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

/* #879: start just past his slot centre, still occupying it. The direction now puts the
   adjacent slot ahead of him. Capture the actual reservation findCover made before S2
   accepts or declines the hop, so dropping and re-reserving cannot pass. */
function directionHop(flag, point) {
  const w = range('labMode=soldier&labRole=sergeant' + flag),
    man = w.sim.rosterOf('us')[0],
    C = w.root.BattleCoverPositions,
    Q = w.root.BattleSquadStability;
  w.lab.advance(COVER_SETTLE);
  const old = C.current(man, w.sim).slot;
  assert.equal(old.id, 'cover:0:3');
  man.root.position.x = old.x + 0.2;
  man.root.position.z = old.z;
  let selected;
  w.root.BattleCausalInaction = {
    coverDecision(s, b, kind, code) {
      if (s === man && code === 'selected' && !selected) selected = C.current(s, b);
    }
  };
  const frames = [];
  for (let i = 0; i < 30; i++) {
    Q.controllerMovement.publish(man.squad, w.sim, man, point, 'order-directions-check');
    w.lab.advance(1);
    if (!selected) continue;
    const claim = C.current(man, w.sim);
    frames.push({
      state: man.eng.state,
      reason: man.eng.transition.reason,
      own: man.eng.ownCover?.slotId,
      active: claim?.slot.id,
      same: claim === selected,
      distance: +gap(man.root.position, selected.slot).toFixed(6)
    });
  }
  assert.equal(selected?.slot.id, 'cover:0:4', 'fixture: the search reserved the next slot');
  const slots = C.snapshot(w.sim);
  assert.equal(slots.find(s => s.id === old.id).status, 'free', 'the previous slot is released');
  return { frames, status: slots.find(s => s.id === selected.slot.id).status };
}
{
  const along = { x: 8, z: -13.825 };
  const prior = directionHop('&directionClaim=0', along);
  assert.equal(prior.frames[0].own, 'cover:0:4');
  assert.equal(prior.frames[0].active, undefined, 'rollback: loses the new claim in the selection tick');
  assert.equal(prior.frames[1].own, undefined, 'rollback: loses the bound on the next tick');
  assert.equal(prior.status, 'free');
  assert.equal(
    crypto.createHash('sha256').update(JSON.stringify(prior.frames)).digest('hex'),
    'ecaba29943c4ce027f40620901a986afd7768dfa9cfd059a403c6d2a65507ddc',
    '?directionClaim=0 diverged from main ab73af57'
  );
  const declined = directionHop('', { x: 6, z: -8 });
  assert.equal(declined.frames[0].state, 'advance', 'too little gain: follow the order across open ground');
  assert.equal(declined.frames[0].active, undefined, 'declined slot is released immediately');
  assert.equal(declined.status, 'free');
  const hop = directionHop('', along);
  assert.equal(hop.frames[0].reason, 'soldier-skill:follow-direction');
  assert.ok(
    hop.frames.every(f => f.same && f.own === 'cover:0:4'),
    'retain the new claim through arrival'
  );
  assert.ok(
    hop.frames.some(f => f.reason === 'reached cover' && f.distance <= 0.35),
    'physical arrival'
  );
  assert.equal(hop.status, 'occupied');
}

/* The order point lies across the open ground from his cover. */
const FAR = { x: 0, z: 5 };
/* The radius is half the smallest gap between fireteam anchors (15g TEAM_OFFSETS), pinned per formation. */
const RADIUS = { wedge: 3.5, line: 3, column: 3 };
const on = run('', FAR);
{
  const w = range('labMode=soldier&labRole=sergeant'),
    sq = w.sim.rosterOf('us')[0].squad,
    F = w.root.BattleSquadStability;
  for (const f of Object.keys(RADIUS)) assert.equal(F.orderArea(sq, f), RADIUS[f], f + ' order area');
}
const formation = on.man.squad.formation || on.formationFor(on.man.squad);
assert.ok(on.rec && on.rec.data, 'envelope carries data');
assert.equal(on.rec.data.area, RADIUS[formation], 'envelope names the ' + formation + ' area');
const area = on.rec.data.area;
assert.ok(gap(on.cover, FAR) > area * 2, 'fixture: his cover is well outside the area');
assert.ok(
  gap(on.last, FAR) <= area,
  'he leaves his cover toward the area on his own and gets inside it (ended ' +
    gap(on.last, FAR).toFixed(1) +
    ' m from the point, area ' +
    area.toFixed(1) +
    ' m)'
);
assert.ok(
  on.track.every(t => t.key === undefined || t.key === 'controller:order-directions-check'),
  'one order the whole time (adopted from the second step): no new order moved him'
);

/* Under a controller holding task each tick (the live lab), he still crosses the open ground: the leg he
   started is his until he is inside the area (Kit's #907 MIXED; fails on 511b38e, parked at 0.00 m). */
for (const drill of ['fire', 'watch']) {
  const held = run('', FAR, { holdingTask: drill, steps: 160 });
  assert.ok(
    gap(held.last, FAR) <= area,
    drill + ' task: he crosses to the area (ended ' + gap(held.last, FAR).toFixed(2) + ' m from the point)'
  );
}

const off = run('&orderDirections=0', FAR);
assert.ok(
  off.rec && off.rec.data && !('area' in off.rec.data),
  '?orderDirections=0 publishes the bare point'
);
assert.ok(gap(off.last, off.cover) < 0.5, '?orderDirections=0: he stays in his cover as before');

/* Not able (reloading) for 40 lab steps (about 6 s): he waits; able again: he goes, on the same order. */
const busy = run('', FAR, { busyUntil: 40, steps: 160 });
assert.ok(gap(busy.track[36], busy.cover) < 0.5, 'while reloading he does not start the move');
assert.ok(gap(busy.last, FAR) <= area, 'able again, he goes on the same order without a new one');

/* His cover is already inside the area: no shuffle to the exact point. */
const NEAR = { x: on.cover.x + area * 0.6, z: on.cover.z };
const near = run('', NEAR);
assert.ok(
  near.track.every(t => gap(t, near.cover) < 0.5),
  'inside the area he keeps his cover rather than shuffling to the exact point'
);

/* Skill facts are pure (Kiro, #907): with a committed grenade not yet released, follow-direction is not ready
   and reading the fact changes nothing on him (the throwing() executor once ran here: throw stance, hold, face
   hint). Checked with the feature on and under ?soldierCover=0, where the fact is still read. */
for (const q of ['', '&soldierCover=0']) {
  const w = range('labMode=soldier&labRole=sergeant' + q),
    man = w.sim.rosterOf('us')[0],
    Q = w.root.BattleSquadStability,
    E = w.root.BattleEngagement,
    G = w.root.BattleGrenades;
  w.lab.advance(COVER_SETTLE);
  /* Reloading keeps him in his cover while he adopts the order; then he is able again. */
  for (let i = 0; i < 10; i++) {
    man.reloading = true;
    Q.controllerMovement.publish(man.squad, w.sim, man, FAR, 'order-directions-check');
    w.lab.advance(1);
  }
  man.reloading = false;
  /* Under ?soldierCover=0 nothing claims his own cover; give him the claim so the fact read reaches the
     able-to-move test, the path that once ran the executor. */
  if (q) man.eng.ownCover = { x: man.root.position.x, z: man.root.position.z };
  assert.ok(
    man.eng.ownCover && man._fireteamPublishKey,
    'fixture: in his cover with the order adopted ' +
      JSON.stringify([!!man.eng.ownCover, man._fireteamPublishKey, q])
  );
  assert.equal(E.orderAhead(man, w.sim), true, 'fixture: without a grenade he is ready to follow');
  const real = G.pendingOf;
  G.pendingOf = (s, b) => (s === man ? { aim: { x: 1, z: 2 } } : real(s, b));
  const look = () =>
    JSON.stringify({
      state: man.state,
      eng: man.eng.state,
      setUp: man.setUp,
      face: man._faceHint || null,
      dest: man.destination || null,
      resolver: man._movementResolver && man._movementResolver.last
    });
  const before = look(),
    ready = E.orderAhead(man, w.sim);
  G.pendingOf = real;
  assert.equal(ready, false, (q || 'on') + ': a pending grenade makes him not able to move');
  assert.equal(look(), before, (q || 'on') + ': reading the skill fact changes nothing on him');
}

/* The live controller's contact drill for the lab man, as 13k picks it: `pinned` while his pin clock runs,
   otherwise `fire`. The task is retasked (ended, then started) when the drill changes, as 13b's adapter does. */
function contactPolicy(w, man) {
  const E = w.root.BattleEngagement,
    real = w.root.BattleTacticalController;
  let task = null;
  w.root.BattleTacticalController = Object.assign(Object.create(real || null), {
    controls: (b, q) => q === man.squad || !!(real && real.controls(b, q)),
    dispatch: (b, q, kind, s) => {
      if (q !== man.squad) return !!(real && real.dispatch(b, q, kind, s));
      if (kind !== 'engagement' || s !== man) return false;
      const drill = s.suppressedUntil > b.time ? 'pinned' : 'fire';
      if (task && task.drill !== drill) {
        E.controllerCombat.end(s, b, task);
        task = null;
      }
      if (!task) task = E.controllerCombat.start(s, b, drill);
      return true;
    }
  });
}

/* Ivan's #907 Q3: the Skills Lab stages the order and the pin itself (labOrder, labPin, labPinAt), so Kit can
   show these live. The staged order is published by the lab each step; the check publishes nothing here. */
function staged(query, steps) {
  const w = range('labMode=soldier&labRole=sergeant' + query);
  const man = w.sim.rosterOf('us')[0];
  contactPolicy(w, man);
  const track = [];
  for (let i = 0; i < steps; i++) {
    w.lab.advance(1);
    track.push({
      t: w.sim.time,
      x: man.root.position.x,
      z: man.root.position.z,
      own: !!man.eng.ownCover,
      pinned: man.suppressedUntil > w.sim.time
    });
  }
  return { man, track, last: track[track.length - 1], staged: w.lab.snapshot().soldier.staged };
}
{
  /* 1. labOrder=across: the lab's own order carries him across the open ground (fails on 5f178bd: the param
     did not exist and he stayed 19.17 m out). */
  const across = staged('&labOrder=across', 160);
  assert.equal(
    across.staged && across.staged.order && across.staged.order.kind,
    'across',
    'lab staged the order'
  );
  assert.ok(
    gap(across.last, FAR) <= area,
    'labOrder=across: he reaches the area (ended ' + gap(across.last, FAR).toFixed(2) + ' m)'
  );
  /* 2. Pinned when the order reaches him: he waits in his cover, keeping the claim, and goes once the pin lapses,
     on the same order (fails on 5f178bd: entering `pinned` dropped his cover claim, and he ended 16.02 m out). */
  const pinned = staged('&labOrder=across&labPin=8', 200),
    pin = pinned.staged.pin,
    cover = pinned.track.find(t => t.t >= pin.at - 1e-6),
    during = pinned.track.filter(t => t.t >= pin.at && t.t < pin.until);
  assert.ok(pin && pin.until > pin.at, 'lab staged the pin ' + JSON.stringify(pin));
  assert.ok(
    during.length > 20 && during.every(t => t.pinned && gap(t, cover) < 0.5 && t.own),
    'pinned: he waits in his cover and keeps the claim'
  );
  assert.ok(
    gap(pinned.last, FAR) <= area,
    'pin lapsed: he goes to the area on the same order (ended ' + gap(pinned.last, FAR).toFixed(2) + ' m)'
  );
  assert.ok(
    pinned.man._fireteamPublishKey === 'controller:skills-lab-order',
    'one order the whole time: ' + pinned.man._fireteamPublishKey
  );
  /* 3. Pinned halfway across: the leg pauses and resumes (fails on 5f178bd: the pin ended the leg and he
     stayed 14.98 m out in the open). */
  const mid = staged('&labOrder=across&labPin=4&labPinAt=8', 200),
    midPin = mid.staged.pin,
    held = mid.track.filter(t => t.t >= midPin.at + 0.5 && t.t < midPin.until),
    start = mid.track.find(t => t.t >= midPin.at + 0.5);
  assert.ok(gap(start, mid.track[0]) > 3, 'fixture: the pin catches him on the open-ground leg');
  assert.ok(
    held.every(t => gap(t, start) < 0.5),
    'pinned on the leg: he stops where the pin caught him'
  );
  assert.ok(
    gap(mid.last, FAR) <= area,
    'pin lapsed: the paused leg resumes to the area (ended ' + gap(mid.last, FAR).toFixed(2) + ' m)'
  );
  /* 4. labOrder=inside: his cover is already inside the staged order's area, and he keeps it. */
  const w = range('labMode=soldier&labRole=sergeant&labOrder=inside'),
    man = w.sim.rosterOf('us')[0];
  w.lab.advance(COVER_SETTLE);
  const c = { x: man.root.position.x, z: man.root.position.z },
    kept = [];
  for (let i = 0; i < 120; i++) {
    w.lab.advance(1);
    kept.push(gap(man.root.position, c));
  }
  const s = w.lab.snapshot().soldier.staged;
  assert.equal(s.gate, 'cover-inside-area', 'labOrder=inside: the order area contains his cover');
  assert.ok(Math.max(...kept) < 0.5, 'labOrder=inside: he keeps his cover');
}

/* The same lab cases under the real tactical controller (13a-13j, the General tick every 0.45 s), as the live
   page runs it (Kit, #907 round 2). Case (b) failed live and here on de31904: when the pin lapsed he was still
   in the `pinned` state, so he read as not able; the controller's march drill took him (advance), dropping his
   cover claim, and he ended 18.5 m out, as under ?orderDirections=0. */
function live(query, steps) {
  const w = range('labMode=soldier&labRole=sergeant' + query, { controller: true });
  const man = w.sim.rosterOf('us')[0];
  assert.ok(
    w.root.BattleTacticalController.controls(w.sim, man.squad),
    'fixture: the controller has the lab squad'
  );
  const track = [];
  for (let i = 0; i < steps; i++) {
    w.lab.advance(1);
    track.push({
      t: w.sim.time,
      x: man.root.position.x,
      z: man.root.position.z,
      own: !!man.eng.ownCover,
      pinned: man.suppressedUntil > w.sim.time
    });
  }
  return { man, track, last: track[track.length - 1], staged: w.lab.snapshot().soldier.staged };
}
{
  const a = live('&labOrder=across', 160);
  assert.ok(gap(a.last, FAR) <= area, 'controller, (a) across: ended ' + gap(a.last, FAR).toFixed(2) + ' m');
  const b = live('&labOrder=across&labPin=8', 200),
    pin = b.staged.pin,
    at = b.track.find(t => t.t >= pin.at - 1e-6),
    during = b.track.filter(t => t.t >= pin.at + 0.3 && t.t < pin.until);
  assert.ok(
    during.length > 20 && during.every(t => t.pinned && gap(t, at) < 0.5 && t.own),
    'controller, (b) pinned: he waits in his cover and keeps the claim'
  );
  assert.ok(
    gap(b.last, FAR) <= area,
    'controller, (b) pin lapsed: he goes on the same order (ended ' + gap(b.last, FAR).toFixed(2) + ' m)'
  );
  assert.equal(
    b.man._fireteamPublishKey,
    'controller:skills-lab-order',
    'controller, (b) one order the whole time'
  );
  const c = live('&labOrder=across&labPin=4&labPinAt=8', 200);
  assert.ok(
    gap(c.last, FAR) <= area,
    'controller, (c) mid-crossing pin: ended ' + gap(c.last, FAR).toFixed(2) + ' m'
  );
  const d = live('&labOrder=inside', 160),
    start = d.track.find(t => t.t >= 4.5 - 1e-6);
  assert.ok(
    d.track.filter(t => t.t >= 4.5).every(t => gap(t, start) < 0.5),
    'controller, (d) inside: he stays at his cover'
  );
  /* (e) The same order delivered again mid-crossing: a new envelope under the same publish key (live round 3,
     cmd-13 -> cmd-15 when contact was tracked). Here one off-point publish under the lab key, then the lab's own
     point again. He keeps his leg (fails on 51e389d: the new envelope ended it and he stayed 14.97 m out). */
  {
    const w = range('labMode=soldier&labRole=sergeant&labOrder=across', { controller: true }),
      man = w.sim.rosterOf('us')[0],
      envelopes = new Set();
    for (let i = 0; i < 160; i++) {
      if (i === 50)
        w.root.BattleSquadStability.controllerMovement.publish(
          man.squad,
          w.sim,
          man,
          { x: 0, z: 5.2 },
          'skills-lab-order'
        );
      w.lab.advance(1);
      envelopes.add(man._fireteamAdoptedEnvelope);
    }
    assert.ok(envelopes.size >= 3, 'fixture: the order was delivered again mid-crossing ' + [...envelopes]);
    const end = gap(man.root.position, FAR);
    assert.ok(
      end <= area,
      'controller, (e) re-delivered order: he keeps his leg (ended ' + end.toFixed(2) + ' m)'
    );
  }
  /* (f) S2 widened (Ivan, #907 round 4): in the open-ground drill he has no cover of his own. Held by the fire
     drill, he still goes to the order's area when able (fails on 51e389d: no-own-cover, 22.50 m out), waits while
     pinned, keeps his place inside the area, and ?orderDirectionsOpen=0 keeps him held as before. */
  const open = live('&labDrill=open-ground&labOrder=across', 200);
  assert.ok(
    gap(open.last, FAR) <= area,
    'controller, (f) no own cover: he goes to the area (ended ' + gap(open.last, FAR).toFixed(2) + ' m)'
  );
  const openPin = live('&labDrill=open-ground&labOrder=across&labPin=8', 200),
    openFrom = openPin.track.find(t => t.t >= openPin.staged.pin.at - 1e-6);
  assert.ok(
    openPin.track
      .filter(t => t.t >= openPin.staged.pin.at + 0.3 && t.t < openPin.staged.pin.until)
      .every(t => gap(t, openFrom) < 0.5),
    'controller, (f) no own cover, pinned: he waits'
  );
  assert.ok(gap(openPin.last, FAR) <= area, 'controller, (f) no own cover: he goes when the pin lapses');
  const openInside = live('&labDrill=open-ground&labOrder=inside', 160),
    insideFrom = openInside.track.find(t => t.t >= 4.5 - 1e-6);
  assert.ok(
    openInside.track.filter(t => t.t >= 4.5).every(t => gap(t, insideFrom) < 0.5),
    'controller, (f) no own cover, inside the area: he keeps his place'
  );
  /* The read-only export reads the fact with his current controller drill (Kiro, #907 round 4): held by the fire
     drill with no cover of his own and able again after a reload, the export says the order is ahead. */
  {
    const w = range('labMode=soldier&labRole=sergeant&labDrill=open-ground&labOrder=across', {
        controller: true
      }),
      man = w.sim.rosterOf('us')[0],
      E = w.root.BattleEngagement;
    for (let i = 0; i < 50; i++) {
      man.reloading = true;
      w.lab.advance(1);
    }
    man.reloading = false;
    assert.ok(!man.eng.ownCover && !man.eng.followLeg, 'fixture: no cover of his own and no leg yet');
    assert.equal(E.orderAhead(man, w.sim), true, 'export: held with no own cover, the order is ahead');
  }
  /* No combat task: the adopted order itself carries him (squad intent), so the widened path stays out of it and
     both arms reach the point the same way. */
  for (const q of ['', '&orderDirectionsOpen=0']) {
    const w = range('labMode=soldier&labRole=sergeant&labDrill=open-ground&labOrder=across' + q),
      man = w.sim.rosterOf('us')[0];
    w.lab.advance(200);
    assert.ok(gap(man.root.position, FAR) < 0.5, 'no combat task' + q + ': the order carries him');
  }
  const openOff = live('&labDrill=open-ground&labOrder=across&orderDirectionsOpen=0', 200);
  assert.ok(
    gap(openOff.last, openOff.track[0]) < 0.5,
    '?orderDirectionsOpen=0: without own cover he is held as before'
  );
  const off = live('&labOrder=across&labPin=8&orderDirections=0', 200);
  assert.ok(
    gap(off.last, FAR) > area * 3,
    '?orderDirections=0 under the controller: he does not follow the order'
  );
}

/* Same-seed equivalence: under ?orderDirections=0 every man's position, state, life and target, every
   5 lab steps over 230 steps (the order from step 30), hash as on main e792916c, where the flag does
   not exist. Produced from an e792916c worktree; never regenerate it from a newer head. */
function offSnapshot() {
  const w = range('labMode=soldier&labRole=sergeant&orderDirections=0');
  const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []);
  const man = w.sim.rosterOf('us')[0];
  const frames = [];
  for (let i = 0; i < 230; i++) {
    if (i >= 30) w.root.BattleSquadStability.controllerMovement.publish(man.squad, w.sim, man, FAR, 'eq');
    w.lab.advance(1);
    if (i % 5 === 0)
      frames.push(
        all().map(m => [
          m.id,
          +m.root.position.x.toFixed(4),
          +m.root.position.z.toFixed(4),
          m.eng && m.eng.state,
          m.dead ? 1 : 0,
          m.target ? m.target.id : null
        ])
      );
  }
  return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}
/* The same under the contact policy with an 8 s pin at step 30 (the #907 Q3 pause and cover-keeping), plus each
   man's own-cover claim, hashed as on main d411ac45. Produced from a d411ac45 worktree; never regenerate it from
   a newer head. */
function pinnedOffSnapshot() {
  const w = range('labMode=soldier&labRole=sergeant&orderDirections=0');
  const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []);
  const man = w.sim.rosterOf('us')[0];
  contactPolicy(w, man);
  const frames = [];
  for (let i = 0; i < 230; i++) {
    if (i === 30) w.root.SquadAI.pin(man, w.sim, 8);
    if (i >= 30) w.root.BattleSquadStability.controllerMovement.publish(man.squad, w.sim, man, FAR, 'eq');
    w.lab.advance(1);
    if (i % 5 === 0)
      frames.push(
        all().map(m => [
          m.id,
          +m.root.position.x.toFixed(4),
          +m.root.position.z.toFixed(4),
          m.eng && m.eng.state,
          m.dead ? 1 : 0,
          m.target ? m.target.id : null,
          m.eng && m.eng.ownCover ? 1 : 0
        ])
      );
  }
  return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}
const pinnedOffHash = pinnedOffSnapshot();
if (process.env.PRINT_ORDER_DIRECTIONS_SNAPSHOT) console.log('PINNED SNAPSHOT ' + pinnedOffHash);
else
  assert.equal(
    pinnedOffHash,
    'eb3515858ee40f1d0cb1838f0ea4d9ab1337f52f6bff06724c7df8c6be77e469',
    '?orderDirections=0 under a pin diverged from main d411ac45'
  );
/* ?orderDirectionsOpen=0: the open-ground drill under the real controller with the staged order, every man's position,
   state, life, target and own-cover claim every 5 steps over 230, hashed as on 51e389d (S2 before the widening).
   Produced from a 51e389d worktree; never regenerate it from a newer head. */
function openOffSnapshot() {
  const w = range(
    'labMode=soldier&labRole=sergeant&labDrill=open-ground&labOrder=across&orderDirectionsOpen=0',
    {
      controller: true
    }
  );
  const all = () => [].concat(w.sim.rosterOf('us') || [], w.sim.rosterOf('ge') || []);
  const frames = [];
  for (let i = 0; i < 230; i++) {
    w.lab.advance(1);
    if (i % 5 === 0)
      frames.push(
        all().map(m => [
          m.id,
          +m.root.position.x.toFixed(4),
          +m.root.position.z.toFixed(4),
          m.eng && m.eng.state,
          m.dead ? 1 : 0,
          m.target ? m.target.id : null,
          m.eng && m.eng.ownCover ? 1 : 0
        ])
      );
  }
  return crypto.createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}
const openOffHash = openOffSnapshot();
if (process.env.PRINT_ORDER_DIRECTIONS_SNAPSHOT) console.log('OPEN-OFF SNAPSHOT ' + openOffHash);
else
  assert.equal(
    openOffHash,
    'c8d352af75e51992c0d451d2f8d6f6a07e52ab6e534fba27ec569414e7ef2db5',
    '?orderDirectionsOpen=0 diverged from 51e389d'
  );
const offHash = offSnapshot();
if (process.env.PRINT_ORDER_DIRECTIONS_SNAPSHOT) console.log('SNAPSHOT ' + offHash);
else
  assert.equal(
    offHash,
    '79876a0303e87ddbb337730967939987e5b2f182728e0e2839c772335dcb8160',
    '?orderDirections=0 diverged from main e792916c'
  );

console.log(
  'order-directions-check: OK (area ' +
    area.toFixed(2) +
    ' m; on ended ' +
    gap(on.last, FAR).toFixed(2) +
    ' m from the point; off stayed in cover; reloading waited; inside area held; grenade fact pure)'
);
