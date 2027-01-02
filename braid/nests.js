/* Machine guns on tripods in sandbagged nests (Ivan 2026-12-24, with the art kit's rules for who mans them): in a battle
 * with tanks, on a map that has places for them (landscapes.js bocage: the corners of the objectives' fields).
 *
 * A gun belongs to nobody. It has two places, a gunner's and an assistant's, and any man but a medic may take
 * either: he keeps his own role, health and arms, and has them in hand again when he leaves. One man can fire it;
 * with an assistant it is reloaded sooner. If the gunner goes, the assistant takes the gun over, and nobody fires it until he is behind it. The gun,
 * its ammunition and its damage stay when the men are gone, and either side may use it next. A big burst by it wrecks it.
 *
 * This file owns the guns. Which man goes to one is his own action (tactics/soldier 'man-gun'), asking gunFor;
 * what his rounds do is the world's ordinary fire (world.js fireBody), with the gun's weapon in his hands. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidNests = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const { sin, cos, hypot, abs, atan2, PI } = Math;
  const wrap = a => atan2(sin(a), cos(a));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /* The pictures are 80 px a metre and a prone man is drawn 1.14 times his size (atlas.js SIZE): the nest, the gun and
     the men's places by it go by the same measure, so hands stay on the gun. */
  const M = 1.14 / 80,
    // From the gun's pivot, px of the art: right, back (the middle of each man's picture).
    PLACE = { gunner: [0, 110], assistant: [-64, 66] },
    MUZZLE = -63 * M, // m behind the pivot (so, before it)
    // The bags' middle line, px from the pivot, left of the embrasure and right of it.
    BAGS = [
      [
        [-34, -42],
        [-130, -12],
        [-190, 66],
        [-198, 168]
      ],
      [
        [20, -42],
        [104, -24],
        [164, 54],
        [182, 114],
        [152, 174]
      ]
    ],
    ARC = 0.61, // rad it swings to each side in the embrasure
    SWING = 1.4, // rad/s
    ROUNDS = 1000, // with each gun: four belts
    TAKE_M = 1.6, // m from his place, and he takes it
    HAND_M = 2, // m from his place, and the played man may
    SHIFT_S = 1.2, // s to take a gun over from the assistant's place, or to settle behind it
    REACH = 60, // m he goes to one
    TASK_M = 60, // m from where his squad is sent
    AGAIN_S = 20, // s before he goes back to one he has left
    CLOSE = 9, // m: an enemy this near, and he takes his own rifle to him
    FEED = 0.6; // an assistant's reload, of a lone gunner's

  // The bags as solids for the map (terrain.js), drawn by the game (art), not by the ground's painter.
  function features(list) {
    const out = [];
    for (const n of list)
      for (const line of BAGS)
        for (let i = 1; i < line.length; i++) {
          const p = at(n, n.a, line[i - 1]),
            q = at(n, n.a, line[i]),
            dx = q.x - p.x,
            dz = q.z - p.z;
          out.push({
            type: 'cwall',
            x: (p.x + q.x) / 2,
            z: (p.z + q.z) / 2,
            hw: hypot(dx, dz) / 2 + 0.1,
            hd: 0.3,
            a: atan2(dz, dx),
            h: 0.75,
            kind: 'nest'
          });
        }
    return out;
  }
  // A point of the art (px right of the pivot, px behind it) on the map, with the gun pointing to a.
  function at(n, a, [right, back]) {
    return {
      x: n.x + (right * cos(a) - back * sin(a)) * M,
      z: n.z - (right * sin(a) + back * cos(a)) * M
    };
  }

  /* w: {places: [{x, z, a (the heading its embrasure faces), side}], weapon(side), time(), body(id), acting(b): is he about it (his action, or the played
     man at it), going(id): the same of a man not there yet} */
  function create(w) {
    const guns = w.places.map((p, i) => ({
      id: 'nest' + i,
      x: p.x,
      z: p.z,
      a: p.a,
      side: p.side, // whose make
      autoFill: p.autoFill === true && w.autoFill !== false,
      heading: p.a,
      weapon: w.weapon(p.side),
      belt: 0,
      rounds: ROUNDS,
      reload: 0,
      wreck: false,
      men: { gunner: null, assistant: null }, // ids
      ready: 0, // when the gunner can fire
      shots: 0
    }));
    for (const g of guns) fill(g);
    const stats = { taken: 0, shifted: 0, captured: 0, wrecked: 0, shots: 0 };
    function fill(g) {
      const n = Math.min(g.weapon.magazine - g.belt, g.rounds);
      g.belt += n;
      g.rounds -= n;
    }
    const manned = g => g.men.gunner || g.men.assistant,
      usable = g => !g.wreck && g.belt + g.rounds > 0,
      gunOf = b => (b.gun ? guns.find(g => g.id === b.gun.id) : null);
    /* Is b at a gun, with the round from (x, z) coming at the nest's front (within 90 degrees of its embrasure)?
       Then its bags stand between (world.js nestShield). */
    function shields(b, x, z) {
      const g = gunOf(b);
      return !!g && !g.wreck && abs(wrap(atan2(x - g.x, z - g.z) - g.a)) < PI / 2;
    }
    // Can it be laid on (x, z)?
    function covers(g, x, z, slack = 0) {
      const d = hypot(x - g.x, z - g.z);
      return d > 3 && d < 115 && abs(wrap(atan2(x - g.x, z - g.z) - g.a)) < ARC + slack;
    }
    function seat(g, b, role) {
      if (role === 'gunner') release(g);
      g.men[role] = b.id;
      const own = b.gun
        ? b.gun.own
        : { weapon: b.weapon, ammo: b.ammo, reload: b.reload, cooldown: b.cooldown };
      b.gun = { id: g.id, role, at: w.time(), own, firedAt: -9, feeding: false };
      b.burstLeft = b.burstDue = b.burstRound = 0;
      b.nav = null;
      if (role === 'gunner') {
        g.ready = w.time() + SHIFT_S;
        if (b.side !== g.side) stats.captured++;
      }
    }
    // He has his own arms again, as he left them.
    function leave(b) {
      const g = gunOf(b);
      if (g) for (const r in g.men) if (g.men[r] === b.id) g.men[r] = null;
      if (!b.gun) return;
      if (b.gun.role === 'gunner' && g) keep(g, b);
      Object.assign(b, b.gun.own);
      b.burstLeft = b.burstDue = b.burstRound = 0;
      b.playerAutoAt = undefined;
      b.gun = null;
      b.gunWait = w.time() + AGAIN_S;
    }
    // The gun's own state, out of the gunner's hands.
    function keep(g, b) {
      g.belt = b.ammo;
      g.reload = b.reload;
    }
    // His place's state: held by a man alive and about it.
    function sweep(g) {
      for (const r in g.men) {
        const b = g.men[r] && w.body(g.men[r]);
        if (g.men[r] && (!b || !b.alive || b.downed || !b.gun || b.gun.id !== g.id || !w.acting(b))) {
          if (b && b.gun && b.gun.id === g.id) leave(b);
          else g.men[r] = null;
        }
      }
    }

    // A reservation is a movement destination, never occupancy. Retain it through
    // interruptions, but offer the seat again immediately if its claimant is lost.
    const posts = guns.filter(g => g.autoFill);
    const assigned = new Map();
    for (const g of posts) g.destination = at(g, g.a, PLACE.gunner);
    function assignment(id) {
      const post = assigned.get(id);
      if (post) return post.destination;
      // An occupied post remains a valid local task between squad orders.
      const b = w.body(id);
      const g = b && gunOf(b);
      return g && g.side === b.side && g.men.gunner === id ? g.destination : null;
    }
    function available(b, g) {
      return (
        b &&
        b.side === g.side &&
        b.alive &&
        !b.downed &&
        b.role !== w.medic &&
        (!b.gun || b.gun.id === g.id) &&
        w.available(b, g.destination)
      );
    }
    function release(g) {
      if (!g.relief) return;
      assigned.delete(g.relief);
      g.relief = null;
    }
    function assign() {
      // First release invalid claims for all posts, then allocate in stable map
      // and roster order. One actor cannot be sent to two vacancies.
      for (const g of posts) {
        if (!g.relief) continue;
        const helper = g.men.assistant && w.body(g.men.assistant);
        if (
          g.men.gunner ||
          !usable(g) ||
          !available(w.body(g.relief), g) ||
          (helper && helper.id !== g.relief && (helper.side !== g.side || available(helper, g)))
        )
          release(g);
      }
      for (const g of posts) {
        if (g.relief || g.men.gunner || !usable(g)) continue;
        const helper = g.men.assistant && w.body(g.men.assistant);
        if (helper && helper.side !== g.side) continue;
        let pick = available(helper, g) ? helper : null;
        if (!pick) {
          const seat = g.destination;
          let best = Infinity;
          for (const id of w.roster) {
            const b = w.body(id);
            if (assigned.has(id) || !available(b, g)) continue;
            const d = hypot(b.x - seat.x, b.z - seat.z);
            if (d < best) {
              best = d;
              pick = b;
            }
          }
        }
        if (pick) {
          g.relief = pick.id;
          assigned.set(pick.id, g);
        }
      }
    }

    /* The gun he should be at, asked by his own action (tactics/soldier 'man-gun'): {x, z: his place, role, seated,
       heading, covers}, or null. to: where his squad sends him; foe: the enemy he believes in, or null.
       Two men on their way to one place: the first asked has it (bid). */
    function gunFor(b, to, foe) {
      const t = w.time();
      const mine = gunOf(b);
      const claim = assigned.get(b.id);
      if (!mine && !claim && t < (b.gunWait || 0)) return null;
      let best = null;
      for (const g of mine ? [mine] : claim ? [claim] : guns) {
        const filling = g.autoFill && g.side === b.side && (claim === g || g.men.gunner === b.id);
        if (!usable(g) || (!filling && hypot(to.x - g.x, to.z - g.z) > TASK_M)) continue;
        // Turned the wrong way for the ground his squad is sent to, and for the enemy he knows of.
        const foeIn = foe && covers(g, foe.x, foe.z);
        if (!filling && foe && !foeIn && (foe.d < 45 || !covers(g, to.x, to.z, 0.35))) continue;
        if (!filling && !foe && !covers(g, to.x, to.z, 0.35)) continue;
        if (foe && foe.d < CLOSE) continue;
        const d = hypot(b.x - g.x, b.z - g.z);
        if (!mine && !filling && d > REACH) continue;
        // A known opponent at the destination leaves the ordinary contact
        // decisions in charge. Do not inspect enemies outside this actor's beliefs.
        if (
          filling &&
          !g.men.gunner &&
          foe &&
          hypot(foe.x - g.destination.x, foe.z - g.destination.z) < CLOSE
        )
          continue;
        const bid = g.bid || (g.bid = {});
        const free = r => {
          const m = g.men[r] && w.body(g.men[r]);
          if (m && m !== b) return false;
          if (r === 'gunner' && g.autoFill && b.side === g.side) return filling;
          const o = bid[r];
          return !(o && o.id !== b.id && t - o.t < 1.5 && w.going(o.id));
        };
        // Not beside a man of the other side.
        const other = ['gunner', 'assistant'].some(
          r => g.men[r] && g.men[r] !== b.id && w.body(g.men[r]).side !== b.side
        );
        if (other) continue;
        const role = mine
          ? free('gunner')
            ? 'gunner'
            : b.gun.role
          : free('gunner')
            ? 'gunner'
            : free('assistant')
              ? 'assistant'
              : null;
        if (!role) continue;
        // A second man only from close by.
        if (!mine && role === 'assistant' && d > 30) continue;
        const cost = d - (foeIn ? 25 : 0);
        if (!best || cost < best.cost) best = { g, role, cost };
      }
      if (!best) return null;
      const { g, role } = best,
        p = at(g, g.heading, PLACE[role]);
      g.bid[role] = { id: b.id, t };
      return {
        id: g.id,
        x: p.x,
        z: p.z,
        role,
        seated: !!mine && b.gun.role === role,
        heading: g.a,
        gx: g.x,
        gz: g.z,
        covers: (x, z) => covers(g, x, z)
      };
    }
    // The place a played man could take from where he is, {id, role}, or null: the gun itself, or beside its gunner.
    function near(b) {
      if (b.role === w.medic) return null;
      for (const g of guns) {
        if (!usable(g)) continue;
        const men = [g.men.gunner, g.men.assistant].map(id => id && w.body(id));
        if (men.some(m => m && m !== b && m.side !== b.side)) continue;
        const role = !men[0] || men[0] === b ? 'gunner' : !men[1] || men[1] === b ? 'assistant' : null;
        if (!role) continue;
        const p = at(g, g.heading, PLACE[role]);
        if (hypot(p.x - b.x, p.z - b.z) < HAND_M) return { id: g.id, role, reach: HAND_M };
      }
      return null;
    }

    /* Before his own turn in the tick: does he take his place, shift, or leave it? While he has one his body
       is the gun's: he stays there, kneeling to sight and cover, and turns no farther than the gun does. it: his intent this tick. ask: {id, role}: where he is
       bound, or null. */
    function before(b, it, ask, dt) {
      const t = w.time();
      const g0 = gunOf(b);
      if (b.gun && (!ask || !g0 || ask.id !== g0.id || g0.wreck)) leave(b);
      if (!ask) return;
      const g = guns.find(q => q.id === ask.id);
      if (!g || g.wreck) return;
      sweep(g);
      const p = at(g, g.heading, PLACE[ask.role]);
      if (!b.gun || b.gun.role !== ask.role) {
        const held = g.men[ask.role] && g.men[ask.role] !== b.id;
        if (held || (!b.gun && hypot(p.x - b.x, p.z - b.z) > (ask.reach || TAKE_M))) return;
        if (b.gun) {
          g.men[b.gun.role] = null;
          stats.shifted++;
        } else stats.taken++;
        seat(g, b, ask.role);
      }
      it.move = false;
      it.roll = null;
      it.throw = it.smoke = 0;
      it.treat = it.drag = -1;
      it.stance = 'crouch';
      if (ask.role === 'gunner') {
        const want = it.aim == null ? g.a : it.aim,
          to = g.a + clamp(wrap(want - g.a), -ARC, ARC);
        g.heading = wrap(g.heading + clamp(wrap(to - g.heading), -SWING * dt, SWING * dt));
        it.aim = to;
        b.weapon = g.weapon;
        b.ammo = g.belt;
        b.reload = g.reload;
        if (t < g.ready) it.fire = 0;
        else if (g.belt <= 0 && g.reload <= 0 && g.rounds <= 0) it.fire = 0;
      } else it.fire = 0;
    }
    // After he has turned and stood: on his place, facing the gun's way.
    function settle(b, dt) {
      const g = gunOf(b);
      if (!g) return;
      const p = at(g, g.heading, PLACE[b.gun.role]),
        d = hypot(p.x - b.x, p.z - b.z),
        k = Math.min(1, (3.5 * dt) / (d || 1));
      b.x += (p.x - b.x) * k;
      b.z += (p.z - b.z) * k;
      b.vx = b.vz = 0;
      b.moving = false;
      b.heading = b.aimHeading = g.heading;
    }
    // After he has fired: the gun has what is left of the belt; at its end the next is laid in.
    function after(b, dt) {
      const g = gunOf(b);
      if (!g || b.gun.role !== 'gunner') return;
      const t = w.time(),
        mate = g.men.assistant && w.body(g.men.assistant);
      if (b.ammo < g.belt) {
        g.shots += g.belt - b.ammo;
        stats.shots += g.belt - b.ammo;
        b.gun.firedAt = t;
      }
      // (world.js fills his magazine when a reload ends: of a gun only what lies by it.)
      if (g.reload > 0 && b.reload <= 0) {
        g.belt = 0;
        fill(g);
        g.reload = 0;
        b.ammo = g.belt;
        b.reload = 0;
      } else {
        if (b.reload > 0 && g.reload <= 0 && mate) b.reload *= FEED;
        keep(g, b);
      }
      if (g.belt <= 0 && g.rounds <= 0) b.reload = g.reload = 0;
      b.gun.feeding = false;
      if (mate && mate.gun) mate.gun.feeding = g.reload > 0 || t - b.gun.firedAt < 0.5;
    }
    /* Every tick, before the men: places left by the dead and the gone; and a man at a gun has his own arms while
       everyone else reads him (his gun's while he is at it). */
    function step() {
      for (const g of guns) sweep(g);
      if (posts.length) assign();
    }
    // A burst by it: r m within which it is wrecked.
    function blast(x, z, r) {
      for (const g of guns) {
        if (g.wreck || hypot(x - g.x, z - g.z) > r) continue;
        g.wreck = true;
        release(g);
        stats.wrecked++;
        for (const role in g.men) {
          const b = g.men[role] && w.body(g.men[role]);
          if (b) leave(b);
          g.men[role] = null;
        }
      }
    }
    // Who is at a gun: neither of two men at one is in the other's way.
    const pair = (a, b) => !!(a.gun && b.gun);
    return {
      guns,
      stats,
      assignment: posts.length ? assignment : null,
      gunFor,
      near,
      before,
      settle,
      after,
      step,
      blast,
      leave,
      pair,
      manned,
      covers,
      shields
    };
  }
  return { create, features, at, PLACE, MUZZLE, M, ARC };
});
