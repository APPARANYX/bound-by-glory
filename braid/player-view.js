// Shared player-view state. Each caller supplies visibility, projection and timing.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidPlayerView = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const NEAR_MISS = 3; // m (world.js: an enemy within 3 m of a round's path is pinned)
  // A round's line, from the rifle to where it ended, passes within r m of man m.
  function roundNear(fx, m, r) {
    var lx = fx.tx - fx.x,
      lz = fx.tz - fx.z,
      L2 = lx * lx + lz * lz || 1e-9,
      u = Math.max(0, Math.min(1, ((m.x - fx.x) * lx + (m.z - fx.z) * lz) / L2)),
      qx = fx.x + lx * u - m.x,
      qz = fx.z + lz * u - m.z;
    return qx * qx + qz * qz <= r * r;
  }
  function scanFeedback(b, feel, feelKick, clock) {
    if (b.rt.player < 0) return;
    var m = b.bodies[b.rt.ext[b.rt.player]];
    if (!m || !m.alive) return;
    if (feel.b !== b) {
      feel.b = b;
      feel.seen = new WeakSet();
      feel.hitAt = m.hitAt;
      feel.marks = [];
    }
    var hit = m.hitAt != null && m.hitAt !== feel.hitAt,
      near = false;
    feel.hitAt = m.hitAt;
    for (var e = 0; e < b.effects.length; e++) {
      var fx = b.effects[e];
      if (feel.seen.has(fx)) continue;
      feel.seen.add(fx);
      if (fx.kind === 'shot' && fx.side !== m.side) {
        // The round's line, from his rifle to where it ended: how close to him.
        if (roundNear(fx, m, NEAR_MISS)) near = true;
      } else if (hit && fx.kind === 'hit' && Math.hypot(fx.x - m.x, fx.z - m.z) < 0.5) {
        // fx.ang points from the shooter to him: the marker points back up it.
        feel.marks.push({ dx: -Math.sin(fx.ang), dz: -Math.cos(fx.ang), at: clock.now() / 1000 });
        if (feel.marks.length > 8) feel.marks.shift();
      }
    }
    if (hit) feelKick(0.9, 0.85);
    else if (near) feelKick(0.4, 0.45);
  }

  // One instance per renderer. Both consume the same frozen World result.
  // No mark has an actor key. Restrict interpolation to consecutive updates
  // of the same observer, subject generation and presentation state.
  function createObserverView() {
    let previous = null;
    return function update(b, me) {
      if (!me || !b.rt.flags?.g8Visibility) return (previous = null);
      const frame = b.observationAt?.(me);
      const valid = frame && frame.epoch === b.rt.epoch && frame.at === b.time;
      if (valid && previous?.frame === frame) return previous;
      const before = previous?.frame;
      const consecutive =
        frame &&
        before &&
        frame.observer === before.observer &&
        frame.epoch === before.epoch &&
        Math.abs(frame.at - before.at - b.dt) < 1e-6;
      const live = new Map(),
        down = new Map(),
        continuous = new Set();
      function accept(rows, target, prior) {
        for (const row of rows) {
          const actor = b.bodies[b.rt.ext[row.idx]];
          if (!actor || !actor.alive || !!actor.downed !== (target === down)) continue;
          target.set(actor, row.generation);
          if (consecutive && prior.get(actor) === row.generation) continuous.add(actor);
        }
      }
      if (valid) {
        accept(frame.live, live, previous?.live);
        accept(frame.downed, down, previous?.down);
      }
      const marks = [];
      if (valid)
        for (const mark of frame.marks) {
          const { x, z, observedAt, expiresAt } = mark;
          if (observedAt < b.time && b.time < expiresAt && Number.isFinite(x) && Number.isFinite(z))
            marks.push([x, z, (expiresAt - b.time) / (expiresAt - observedAt)]);
        }
      return (previous = {
        frame: valid ? frame : null,
        live,
        down,
        marks,
        allows: actor => (actor.downed ? down : live).has(actor),
        sample: (actor, alpha) => (actor.side === me.side || continuous.has(actor) ? alpha : 1)
      });
    };
  }

  function createMemory(sees, xy, BraidFog) {
    let current = null;
    var MEM_ALPHA = 0.5, // how a remembered thing out of his sight is drawn
      IDENT_HOLD = 2, // s: an enemy back in sight within this long is still made out
      MEM_RECHECK = 0.25, // s: how often a remembered body's spot is looked at again
      FIRE_SHOWS = 1, // s: a man who fired this lately is made out as if moving (Kit 7680575934)
      MEM_MARKS = 900, // marks he remembers after the world has dropped them: the world's own cap (world.js MAX_MARKS)
      memo = null;
    const SPOT_RINGS = 12,
      SPOT_BULGE = 1.1,
      SPOT_RIPPLE = 0.18;
    var BLAST_T = 0.45,
      BLAST_BEND = 0.3,
      BLAST_BAND = 0.35;
    var BELIEF_LIFE = 30,
      GHOST_LIFE = 15,
      GHOST_ALPHA = 0.45,
      BELIEF_HZ = { seen: 0.6, other: 0.4 },
      BELIEF_W = { seen: 0.7, other: 0.45 },
      WARP_MAX = 6;
    function tick(b, player) {
      current = player;
      if (!current) {
        if (b.rt?.flags?.g8Visibility) memo = null;
        return null;
      }
      const who = current.id;
      const generation = b.rt?.flags?.g8Visibility ? b.observationAt?.(current)?.observer : null;
      if (!memo || memo.b !== b || memo.who !== who || b.time < memo.t || memo.generation !== generation)
        memo = {
          b: b,
          generation,
          who: who,
          t: b.time,
          bodies: Object.create(null), // id -> what he last saw of a man dead or down
          stale: [], // where he saw a man lie who has since been seen elsewhere (dragged, up)
          dropped: [], // marks he remembers that the world has dropped, oldest first (MEM_MARKS)
          marks: new Map(), // mark -> when he last saw it (seenT), whether it is still in the world
          ident: Object.create(null), // enemy id -> how far he has made him out (0 to 1)
          rate: Object.create(null), // enemy id -> how fast he is making him out (fog.js rate)
          flutter: Object.create(null), // enemy id -> the spotting flutter's phase
          flutterAt: Object.create(null), // enemy id -> where this flutter was dropped (it does not follow him)
          tr: null, // battle time as last drawn (between ticks)
          dtr: 0,
          seenAt: Object.create(null), // enemy id -> when he last had him in sight
          last: Object.create(null), // enemy id -> how he last saw him on his feet, once made out
          checkAt: Object.create(null), // id -> when his remembered spot is next looked at
          inSight: Object.create(null), // enemy id -> the last frame he was on his screen
          frame: 0,
          dt: 0
        };
      memo.dt = Math.max(0, b.time - memo.t);
      memo.t = b.time;
      memo.frame++;
      return memo;
    }
    /* fogMemory: a man on his screen now goes into his memory. Dead or
     down: as he lies (place, state, when). An enemy on his feet: how far
     he has made him out (built while he stays in sight, by how solid the
     sighting is; back to nothing if he was out of sight longer than
     IDENT_HOLD) and, once made out, how he looked (the "last seen" figure
     once he is lost), kept every MEM_RECHECK. */
    function remember(b, mem, who) {
      if (who === current) return;
      if (b.rt?.flags?.g8Visibility && who.side !== current.side && (!who.alive || who.downed)) return;
      if (!who.alive || who.downed) {
        var r = mem.bodies[who.id];
        if (
          !r ||
          r.x !== who.x ||
          r.z !== who.z ||
          r.alive !== who.alive ||
          r.downed !== who.downed ||
          r.stabilized !== who.stabilized
        ) {
          if (r) leaveStale(mem, r, who);
          r = mem.bodies[who.id] = Object.assign({}, who);
        }
        r.inSight = true;
        r.seenT = b.time;
        return;
      }
      if (mem.bodies[who.id]) {
        leaveStale(mem, mem.bodies[who.id], who); // on his feet again
        delete mem.bodies[who.id];
      }
      if (who.side === current.side) return;
      var id = who.id,
        m = current;
      if (mem.inSight[id] !== mem.frame - 1) {
        if (!(b.time - mem.seenAt[id] <= IDENT_HOLD)) {
          mem.ident[id] = typeof BraidFog !== 'undefined' ? 0 : 1; // no fog.js: as before, at once
          mem.flutter[id] = Math.PI / 2; // the first flutter comes the moment he is spotted, where he is
          mem.flutterAt[id] = { x: who.x, z: who.z };
          delete mem.last[id];
        }
      } else if (mem.ident[id] < 1) {
        // Kit 7680575934: a man firing gives himself away as a moving one does (flash, tracers):
        // the still rate (activity) is lifted; how deep in sight range he is stays the world's rule.
        var fired = b.rt ? b.rt.f.lastFiredAt[who.idx] : 0,
          shows = who.moving || (fired > 0 && b.time - fired <= FIRE_SHOWS),
          q = BraidFog.sightQuality(b.terrain, m.x, m.z, m.stance, who.x, who.z, who.stance, who.moving),
          act = BraidFog.activity(who.stance, shows);
        mem.rate[id] = BraidFog.rate(q, act);
        mem.ident[id] = BraidFog.identify(mem.ident[id], mem.dt, q, act);
      }
      mem.inSight[id] = mem.frame;
      mem.seenAt[id] = b.time;
      if (mem.ident[id] < 1) return;
      var l = mem.last[id];
      if (!l || b.time - l.seenT >= MEM_RECHECK) {
        l = mem.last[who.id] = Object.assign({}, who);
        l.seenT = b.time;
      }
    }
    /* fogMemory: memory, not truth (Kit 7680245029). A man he remembers
     lying at a spot he cannot see now, seen again somewhere else (dragged
     off, or up and away): the old picture stays where it was until he
     looks at that spot again. Seen moving from a spot he can still see,
     nothing is left behind. STALE_MOVE: more than a man's width. */
    var STALE_MOVE = 0.5;
    function leaveStale(mem, r, who) {
      if (Math.hypot(r.x - who.x, r.z - who.z) <= STALE_MOVE || sees(current, r.x, r.z, 'prone')) return;
      r.inSight = false;
      mem.stale.push(r);
    }
    function recallStale(b, mem, memList) {
      for (var k = mem.stale.length - 1; k >= 0; k--) {
        var r = mem.stale[k];
        if (!(r.checkAt > b.time)) {
          r.checkAt = b.time + MEM_RECHECK;
          if (sees(current, r.x, r.z, 'prone')) {
            mem.stale.splice(k, 1);
            continue;
          }
        }
        r.p = xy(r.x, r.z);
        memList.push(r);
      }
    }
    /* fogMemory: a man dead or down he saw but cannot see now: drawn as he
     last saw him, until he looks at that spot again and the man is not
     there (dragged off), when the memory goes. */
    function recall(b, mem, who, memList) {
      if (b.rt?.flags?.g8Visibility && who.side !== current.side) {
        if (mem.inSight[who.id] == null) return;
        for (const key of ['bodies', 'seenAt', 'last', 'inSight', 'ident', 'rate', 'flutter', 'flutterAt'])
          delete mem[key][who.id];
        return;
      }
      var r = mem.bodies[who.id];
      if (!r) return;
      r.inSight = false;
      if (!(mem.checkAt[who.id] > b.time)) {
        mem.checkAt[who.id] = b.time + MEM_RECHECK;
        if (sees(current, r.x, r.z, 'prone')) {
          delete mem.bodies[who.id];
          return;
        }
      }
      r.p = xy(r.x, r.z);
      memList.push(r);
    }
    /* fogMemory: how much of an enemy on his screen shows, 0 to 1: his
     making-out eased in (smoothstep), 1 for everyone else. */
    function madeOut(mem, who) {
      if (!mem || who === current || who.side === current.side || who.downed) return 1;
      var k = mem.ident[who.id];
      if (k == null || k >= 1) return 1;
      return k * k * (3 - 2 * k);
    }
    /* fogMemory: "something moved there" (Ivan, 2026-12-13: a warp of the
     ground around him, not a constant thing; a flutter for a moment that
     quickens the closer and plainer he is, until he starts to fade in).
     Brief flutters, one per cycle of a phase that runs FLUTTER_MIN times a
     second, more as he is easier to make out (fog.js rate: near, in the
     open, moving) and as he is being made out. Each flutter is dropped
     where he is as it starts and stays there (Ivan: not a tracker): a
     moving man leaves a trail of them, not one that follows him. The same
     phase runs on once he is lost (drawBeliefWarps), so one man never has
     two flutters at once. hz: flutters a second; (x, z): where the next one
     is dropped. 0 to 1 this frame. */
    var FLUTTER_MIN = 0.8,
      FLUTTER_SEEN = 2.5,
      FLUTTER_MADE = 3,
      FLUTTER_PEAK = 6; // the higher, the shorter each flutter within its cycle
    function spottingHz(mem, id) {
      return FLUTTER_MIN + FLUTTER_SEEN * (mem.rate[id] || 0) + FLUTTER_MADE * (mem.ident[id] || 0);
    }
    function flutter(mem, id, x, z, hz) {
      var ph = (mem.flutter[id] || 0) + 2 * Math.PI * hz * mem.dtr;
      if (ph >= 2 * Math.PI || !mem.flutterAt[id]) {
        ph %= 2 * Math.PI;
        mem.flutterAt[id] = { x: x, z: z }; // a new flutter: dropped here, and it stays here
      }
      mem.flutter[id] = ph;
      var sn = Math.sin(ph);
      return sn > 0 ? Math.pow(sn, FLUTTER_PEAK) : 0;
    }

    return {
      tick,
      remember,
      recall,
      recallStale,
      madeOut,
      spottingHz,
      flutter,
      numbers: {
        MEM_ALPHA,
        IDENT_HOLD,
        MEM_RECHECK,
        FIRE_SHOWS,
        MEM_MARKS,
        STALE_MOVE,
        FLUTTER_MIN,
        FLUTTER_SEEN,
        FLUTTER_MADE,
        FLUTTER_PEAK,
        BELIEF_LIFE,
        GHOST_LIFE,
        GHOST_ALPHA,
        BELIEF_HZ,
        BELIEF_W,
        WARP_MAX,
        SPOT_RINGS,
        SPOT_BULGE,
        SPOT_RIPPLE,
        BLAST_T,
        BLAST_BEND,
        BLAST_BAND
      }
    };
  }
  return { createObserverView, createMemory, scanFeedback, roundNear, NEAR_MISS };
});
