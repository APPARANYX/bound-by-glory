// Called inside the generated game. No timers, DOM or Node dependencies.
/* One battle and its played man (player.js, the Lab's mobile.js controls). Each tick takes one input frame,
   steps the world and returns what the game shows: the HUD's numbers, the effects, and the draw lists for the
   render moments up to the next tick (views). While he is played the screen shows what he believes, by the
   Lab's rules (lab.js fpsKnows, fpsSees, fpsEffect, seenOnce). */
function startBattle(options) {
  const b = BraidWorld.createBattle(options);
  const units = b.bodyList(),
    rt = b.rt,
    ctl = createPlayer(b);
  let revision = -1,
    blasts = -1,
    lastInside = null,
    profileSections = null,
    lastSections = null,
    cleanPacket = false;
  const indexOf = new Map(units.map((u, i) => [u, i + 1]));
  /* The played man's memory this tick (mem,
     null in the map view) and what he remembers but cannot see now (memList: the dead and the men down where
     he saw them lie, and the old pictures where one was dragged from, the last `stale` of them). */
  const observerView = BraidPlayerView.createObserverView();
  let disclosure = null;
  const memory = BraidPlayerView.createMemory(sees, (x, z) => [x, z], BraidFog),
    MEM = memory.numbers;
  let mem = null,
    memList = [],
    stale = 0;
  /* What each step's effects did to the played man,
     for the game to shake, grey and mark his view (view.script, fx/composite.fp). */
  const feel = createFeel(options.blastFeel !== false, viewer);
  // lab.js drawElevDial: the elevation last shown, and when it changed (battle time).
  let dialElev = 0,
    dialAt = -1e9;
  // lab.js drawSquadIcons: the symbols the game has been given (fx.js squadSymbol).
  const symbolsSent = new Set();
  // The Lab's battle effects (fx.js), by the player view's rules below.
  const fxArt = createFx(
    b,
    {
      viewer: () => viewer(),
      sees: (m, x, z, st) => sees(m, x, z, st),
      seesEffect: (m, e) => seesEffect(m, e),
      memo: () => mem,
      decalTiles: options.decalTiles === true,
      smokeArt: options.smokeArt !== false,
      memory: MEM
    },
    typeof BraidClimate !== 'undefined' ? BraidClimate : null
  );
  /* The battle's impacts on the ground, in order, for the game to pass to the painter's own copy of the
     battle (paint below): terrain.impact is deterministic, so replaying them gives the same ruins. */
  const impacts = [],
    impact = b.terrain.impact;
  b.terrain.impact = function (...args) {
    // Include the optional support core so the painter opens the same gap.
    impacts.push(args);
    return impact.apply(this, args);
  };

  // lab.js player view constants (perception's numbers).
  const FOCUS_COS = rt.flags?.g8Visibility ? 0.38 : Math.cos((80 * Math.PI) / 180), // playerCone: his cone is 160 degrees
    NEAR_ALL = 12,
    SIGHT = 112,
    FRIEND_HEARD = 45,
    NEAR_MISS = 3; // world.js crack-past distance (lab.js tracerUnseen)
  // The man the player view is on: played, alive and on his feet (lab.js playerCamera), or null.
  function viewer() {
    if (rt.player < 0) return null;
    const m = b.bodies[rt.ext[rt.player]];
    return m && m.alive && !m.downed ? m : null;
  }
  function stateOf(u) {
    return u.alive ? (u.downed ? 1 : 2) : 0;
  }
  // blendkorper: he is blinded (world.js blindLeft). Fog of war: he sees nobody and nothing but his own place.
  const isBlind = m => b.blindLeft(m) > 0;
  function sees(m, x, z, stance) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < 0.5) return true;
    if (isBlind(m)) return false;
    if (d > SIGHT * (stance === 'prone' ? 0.5 : stance === 'crouch' ? 0.75 : 1)) return false;
    if (d > NEAR_ALL) {
      const dot = ((x - m.x) * Math.sin(m.heading || 0) + (z - m.z) * Math.cos(m.heading || 0)) / d;
      if (dot < FOCUS_COS) return false;
    }
    return b.los(m.x, m.z, x, z, m.stance, stance || 'stand');
  }
  // seenOnce: a dead man he has seen once stays seen (the dead lie still).
  let seenOnce = null;
  function seenOnceSees(m, o) {
    if (!seenOnce || seenOnce.who !== m.id) seenOnce = { who: m.id, at: new Map() };
    const v = seenOnce.at.get(o);
    if (v === true) return true;
    if (v === b.time) return false;
    const yes = sees(m, o.x, o.z, 'prone');
    seenOnce.at.set(o, yes ? true : b.time);
    return yes;
  }
  function knowsQuiet(m, o) {
    return (!isBlind(m) && Math.hypot(o.x - m.x, o.z - m.z) < FRIEND_HEARD) || sees(m, o.x, o.z, o.stance);
  }
  function knows(m, o) {
    if (o === m) return true;
    if (disclosure && o.side !== m.side) return disclosure.allows(o);
    if (!o.alive) return seenOnceSees(m, o);
    if (o.downed) return sees(m, o.x, o.z, 'prone');
    if (o.side !== m.side) return !!(m.visible && m.visible.has(o.idx));
    return knowsQuiet(m, o);
  }
  function roundNear(fx, m) {
    const dx = fx.tx - fx.x,
      dz = fx.tz - fx.z,
      L = dx * dx + dz * dz;
    if (!L) return false;
    const t = Math.max(0, Math.min(1, ((m.x - fx.x) * dx + (m.z - fx.z) * dz) / L));
    return Math.hypot(fx.x + dx * t - m.x, fx.z + dz * t - m.z) < NEAR_MISS;
  }
  /* The battle's tanks (braid/armor.js; none unless options.armor). His own side's within earshot he knows of;
     another he sees over the same ground as a man, from farther, being larger. A wreck he has seen stays. */
  const TANK_SIGHT = 135;
  let wrecksSeen = null;
  function knowsTank(m, k) {
    if (!wrecksSeen || wrecksSeen.who !== m.id) wrecksSeen = { who: m.id, at: new Set() };
    if (wrecksSeen.at.has(k)) return true;
    if (k.side === m.side && Math.hypot(k.x - m.x, k.z - m.z) < FRIEND_HEARD) return true;
    if (!seesTank(m, k)) return false;
    if (k.wreck) wrecksSeen.at.add(k);
    return true;
  }
  // Would he see it where it stands (or, a copy of it put elsewhere, there)?
  function seesTank(m, k) {
    const dx = k.x - m.x,
      dz = k.z - m.z,
      d = Math.hypot(dx, dz);
    if (d > TANK_SIGHT) return false;
    if (d > NEAR_ALL && (dx * Math.sin(m.heading || 0) + dz * Math.cos(m.heading || 0)) / d < FOCUS_COS)
      return false;
    return b.armor.shows(m, k);
  }
  /* The enemy tanks he saw and has lost (as beliefWarps does men): each where and as he last saw it, dim, fading
     over GHOST_LIFE; gone at once when he sees it again, or sees that it is no longer there. */
  let tanksLost = null;
  function tankGhosts(m) {
    if (!tanksLost || tanksLost.who !== m.id) tanksLost = { who: m.id, last: new Map() };
    const last = tanksLost.last,
      out = [];
    for (const k of b.armor.tanks) {
      if (k.side === m.side) continue;
      if (knowsTank(m, k)) {
        last.set(k, { x: k.x, z: k.z, heading: k.heading, turret: k.turret, t: b.time });
        continue;
      }
      const at = last.get(k);
      if (!at) continue;
      const left = 1 - (b.time - at.t) / MEM.GHOST_LIFE;
      if (left <= 0 || seesTank(m, Object.assign(Object.create(k), at))) last.delete(k);
      else
        out.push([
          k.id,
          k.kind,
          r2(at.x),
          r2(at.z),
          r2(at.heading),
          r2(at.turret),
          r2(MEM.GHOST_ALPHA * left)
        ]);
    }
    return out;
  }
  /* What the game draws and plays of them: each tank as it stands (tank_battle.lua's order; the last field 0 if he
     only hears it), what their rounds did since the last tick (each once, with whether he sees where). */
  /* The machine guns in their nests (braid/nests.js; nests.lua's order): the nest is part of the map, but which way its
     gun points and whether it is wrecked he knows only as he last saw it. */
  let nestsKnown = null;
  function nestsSeen(m) {
    if (!b.nests) return null;
    const who = m ? m.id : null;
    if (!nestsKnown || nestsKnown.who !== who) nestsKnown = { who, at: new Map() };
    return b.nests.guns.map(g => {
      if (!m || Math.hypot(g.x - m.x, g.z - m.z) < NEAR_ALL || sees(m, g.x, g.z, 'crouch'))
        nestsKnown.at.set(g, [r2(g.heading), g.wreck ? 1 : 0]);
      return [g.id, r2(g.x), r2(g.z), r2(g.a), g.side, ...(nestsKnown.at.get(g) || [r2(g.a), 0])];
    });
  }
  /* The troop trucks (braid/trucks.js; none unless options.trucks; trucks.lua's order): each as it stands, who sits
     on its benches (a bit a seat), and whether he sees it: his own side's within earshot, another over the same
     ground as a man standing. A wreck he has seen stays. */
  let truckWrecks = null;
  function knowsTruck(m, k) {
    if (!truckWrecks || truckWrecks.who !== m.id) truckWrecks = { who: m.id, at: new Set() };
    if (truckWrecks.at.has(k) || m.aboard === k.id) return true;
    if (k.side === m.side && Math.hypot(k.x - m.x, k.z - m.z) < FRIEND_HEARD * 2) return true;
    if (!sees(m, k.x, k.z, 'stand')) return false;
    if (k.wreck) truckWrecks.at.add(k);
    return true;
  }
  function trucksFrame(m) {
    const r3 = v => Math.round(v * 1000) / 1000;
    function occupied(id) {
      const u = b.bodies[id];
      return id && (!disclosure || (u && (u.side === m.side || disclosure.allows(u))));
    }
    return {
      t: b.trucks.trucks.map(k => [
        k.id,
        k.side,
        r3(k.x),
        r3(k.z),
        r3(k.heading),
        r3(k.steer),
        r3(k.roll),
        r3(k.v),
        k.wreck ? 1 : 0,
        k.destroyedAt || 0,
        k.seats.reduce((n, id, i) => (occupied(id) ? n | (1 << i) : n), 0),
        !m || knowsTruck(m, k) ? 1 : 0,
        // Who sits on each bench seat, by role (atlas.js: 0 rifleman, 1 gunner, 2 scout, 3 sergeant, 4 medic), '-' none.
        k.seats.map(id => (occupied(id) && b.bodies[id] ? String(b.bodies[id].role || 0) : '-')).join('')
      ])
    };
  }
  // Keep visible satchels only, using the existing armor event visibility bit.
  // Engineer objectives already retain their own completion time. Neither needs
  // an independent clock or a second simulation event.
  const satchelArt = [];
  function demolitionFrame(data) {
    for (const e of data.armor?.e || []) {
      if (e[9] && e[7]) satchelArt.push({ x: e[2], z: e[3], at: e[1] });
    }
    while (satchelArt.length > 8 || (satchelArt.length && data.time - satchelArt[0].at >= 2))
      satchelArt.shift();
    for (const s of b.engineers?.sites || []) {
      if (s.blastAt == null || !s.done || data.time - s.blastAt >= 2.6) continue;
      (data.demolition ||= []).push({
        x: s.x,
        z: s.z,
        age: data.time - s.blastAt,
        lane: s.skin === 'teeth' ? Number(s.flag) : 0
      });
    }
    for (const s of satchelArt) (data.demolition ||= []).push({ x: s.x, z: s.z, age: data.time - s.at });
  }

  let armorTold = 0;
  function armorFrame(m) {
    const r3 = v => Math.round(v * 1000) / 1000,
      A = b.armor,
      out = {
        t: A.tanks.map(k => [
          k.id,
          k.kind,
          r3(k.x),
          r3(k.z),
          r3(k.heading),
          r3(k.turret),
          r3(k.left),
          r3(k.right),
          k.cannon,
          k.strikes,
          k.wreck ? 1 : 0,
          k.loss || '',
          k.destroyedAt || 0,
          k.throwSide,
          k.land ? r3(k.land.x) : 0,
          k.land ? r3(k.land.z) : 0,
          k.crew.crew,
          k.crew.exposed ? 1 : 0,
          k.crew.role,
          k.crew.down ? 1 : 0,
          r3(k.crew.look),
          r3(k.crew.aim),
          k.crew.shots,
          k.mg,
          !m || knowsTank(m, k) ? 1 : 0
        ])
      },
      guns = nestsSeen(m),
      fresh = A.events.filter(e => e.n > armorTold && e.kind === 'shell');
    if (m) {
      const lost = tankGhosts(m);
      if (lost.length) out.g = lost;
    }
    if (guns) out.n = guns;
    if (A.events.length) armorTold = A.events[A.events.length - 1].n;
    if (fresh.length)
      out.e = fresh.map(e => [
        e.n,
        r3(e.t + (e.u || 0) * b.dt), // when its shell gets there
        r3(e.x),
        r3(e.z),
        e.ammo,
        r3(e.heading),
        e.on,
        !m || Math.hypot(e.x - m.x, e.z - m.z) < NEAR_ALL || sees(m, e.x, e.z, 'stand') ? 1 : 0,
        r3(e.reach / 15),
        ...(e.satchel ? [1] : [])
      ]);
    /* The shells in flight, for their tracers: from, to (metres) and when in this tick (0 to 1), the side and the
       round, and a rifle grenade's height at each. He sees one from a tank he knows of, one that passes close, or one that goes where he
       looks. */
    const flown = A.paths.filter(
      p =>
        !m ||
        seesEffect(m, { kind: 'shot', ...p }) ||
        sees(m, p.tx, p.tz, 'stand') ||
        sees(m, (p.x + p.tx) / 2, (p.z + p.tz) / 2, 'stand')
    );
    if (flown.length)
      out.s = flown.map(p => [
        r3(p.x),
        r3(p.z),
        r3(p.tx),
        r3(p.tz),
        r3(p.u),
        r3(p.v),
        p.side,
        p.ammo,
        r3(p.h || 0),
        r3(p.th || 0)
      ]);
    return out;
  }
  function seesEffect(m, fx) {
    if (fx.kind === 'shot') {
      if (fx.air) return sees(m, fx.tx, fx.tz, 'prone');
      const sh = b.bodies[fx.from];
      if (!sh) {
        const k = b.armor && b.armor.tanks.find(t => t.id === fx.from);
        return !!k && (knowsTank(m, k) || (k.side !== m.side && roundNear(fx, m)));
      }
      if (sh === m || (sh.side === m.side ? knowsQuiet(m, sh) : m.visible.has(sh.idx))) return true;
      return sh.side !== m.side && roundNear(fx, m);
    }
    if (fx.kind === 'hit' || fx.kind === 'dust') return sees(m, fx.x, fx.z, fx.stance || 'crouch');
    return true;
  }

  /* What the Lab would draw this render moment: every man in the Lab's draw order, at his pose between the
     last two ticks (BraidPresentation), with the sheet and frame atlas.js picks for him (or his corpse). The
     game draws exactly these; it chooses no clip or frame itself. Entry: [index (1-based), kind (0 dead, 1 down
     or dragged, 2 on his feet), x, z, sheet (1-based in SHEETS, 0 none), frame (0-based), facing, mul, root x,
     root y (sheet px), shadow stance (0 stand, 1 crouch, 2 prone; a corpse: the stance he fell from), corpse
     settle 0-1 (-1 living), muzzle x, muzzle y (sheet px, only while his muzzle flashes), alpha (fogMemory:
     dimmed or still being made out), his shadow's share of that (0: none)]. */
  const sheetIndex = new Map((SHEETS || []).map((k, i) => [k, i + 1])),
    STANCE = { stand: 0, crouch: 1, prone: 2 };
  const GHOST_KEY = 100000,
    STALE_KEY = 200000;
  /* Packet v2 reuses full render-pose objects without changing their fields. The public presentation helper keeps
     its fresh-copy default for the Lab; only this negotiated adapter path supplies scratch objects. */
  const poseScratch = new Map(),
    lyingScratch = new Map();
  function renderPose(body, alpha) {
    let out;
    if (cleanPacket) {
      out = poseScratch.get(body);
      if (!out) poseScratch.set(body, (out = {}));
    }
    const sample = disclosure ? disclosure.sample(body, alpha) : alpha;
    const ps = BraidPresentation.soldier(b, body, sample, out, alpha === 0);
    // ctl.step stamps the roll before b.step, while the world stamps stance changes
    // inside it. Align only the rendered roll with the first interval of hip travel.
    if (ps.poseTick != null && ps.rollAt != null) ps.rollAt += b.dt;
    return ps;
  }
  function copyScratch(source, key, clean) {
    let out = lyingScratch.get(key);
    if (!out) lyingScratch.set(key, (out = {}));
    if (clean)
      for (const name in out) if (!Object.prototype.hasOwnProperty.call(source, name)) delete out[name];
    return Object.assign(out, source);
  }
  function draw(entry, fr, corpse, out, alpha = 1, shadow = 1) {
    if (!fr) return out.push(entry.concat([0, 0, 0, 1, 0, 0, 0, -1, null, null, alpha, shadow]));
    const root = fr.root || [0, 0],
      mz = fr.muzzle;
    out.push(
      entry.concat([
        sheetIndex.get(fr.book + '/' + fr.file) || 0,
        fr.k,
        fr.facing,
        fr.mul,
        root[0],
        root[1],
        STANCE[corpse ? fr.was : fr.stance] || 0,
        corpse ? fr.p : -1,
        mz ? mz[0] : null,
        mz ? mz[1] : null,
        alpha,
        shadow
      ])
    );
  }
  /* The Lab draws a man down (or dragged) with its procedural figure, which has no baked sheet: here he lies
     as his own baked prone idle, still, at the size and facing atlas.js gives a prone man. */
  function lyingFrame(ps, key, alpha) {
    const at = cleanPacket ? copyScratch(ps, key, alpha === 0) : Object.assign({}, ps);
    return BraidAtlas.frame(
      Object.assign(at, {
        downed: false,
        dragging: false,
        stance: 'prone',
        stanceFrom: null,
        moving: false,
        reload: 0,
        flash: 0,
        poseFiredAt: 0,
        poseTick: null,
        treatingAt: null,
        rollAt: null,
        climb: null
      }),
      0
    );
  }
  /* The fog shade and the hole he is dug into, for the player view with his eye at (ex, ez) (lab.js
     drawFogShade, dugInHole; fog.js owns the shapes). As triangle fans in metres, for the game to fill by
     winding (the Lab's nonzero fill): v, inside a room, what he sees of it and out of it (all else is dark);
     p, the houses' shadows less the parts of rooms he sees into (wound the other way) and the objects' shades;
     t, the short shades that fade along their length ([x, z, along] a corner); d, his hole. */
  const FOG_STEP = 0.4; // metres between roomSeen's samples (the Lab's 1.5 px; finer than the feather)
  let fogLists = null,
    fogKey = null; // where he was, and out of what, for the fog shade last sent (view)
  const r2 = v => Math.round(v * 100) / 100;
  function fan(poly, out) {
    for (let i = 1; i + 1 < poly.length; i++)
      out.push(
        r2(poly[0][0]),
        r2(poly[0][1]),
        r2(poly[i][0]),
        r2(poly[i][1]),
        r2(poly[i + 1][0]),
        r2(poly[i + 1][1])
      );
  }
  function signedArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a / 2;
  }
  function fogShade(m, ex, ez, reach) {
    const profileAt = profileSections ? Date.now() : 0;
    // lab.js: out past the screen's far corner (reach, metres, from the game) by 40 m.
    const FOG_FAR = reach + 40;
    const rev = b.terrain.damage ? b.terrain.damage.revision : 0;
    if (!fogLists || fogLists.rev !== rev)
      fogLists = {
        rev,
        houses: BraidFog.houses(b.terrain.features),
        casters: BraidFog.shadeCasters(b.terrain.features)
      };
    const p = [],
      t = [];
    let v = null;
    for (const B of fogLists.houses) {
      if (Math.hypot(B.x - ex, B.z - ez) > reach + Math.hypot(B.hw, B.hd)) continue;
      if (BraidFog.inRoom(B, ex, ez)) {
        v = [];
        // One way round, so overlapping parts of what he sees add up (their union).
        for (const q of BraidFog.roomView(B, ex, ez, FOG_FAR, true) || [])
          fan(signedArea(q) < 0 ? q.slice().reverse() : q, v);
      } else {
        for (const q of BraidFog.shadow(B, ex, ez, FOG_FAR)) fan(q, p);
        for (const q of BraidFog.roomSeen(B, ex, ez, true, FOG_STEP)) fan(q, p);
      }
    }
    const eye = b.terrain.eye ? b.terrain.eye(ex, ez, m.stance) : null;
    for (const f of fogLists.casters) {
      if (Math.hypot(f.x - ex, f.z - ez) > reach + (f.hw != null ? Math.hypot(f.hw, f.hd) : f.r)) continue;
      const sh = BraidFog.shade(f, ex, ez, FOG_FAR, eye);
      if (!sh) continue;
      if (!sh.tail) {
        fan(sh, p);
        continue;
      }
      // Along the tail, 0 at the midline's middle to 1 at the far end (lab.js shadeTail's gradient).
      const [a, z] = sh.tail,
        dx = z[0] - a[0],
        dz = z[1] - a[1],
        L2 = dx * dx + dz * dz || 1;
      const along = q => [q[0], q[1], ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L2];
      for (let i = 1; i + 1 < sh.length; i++)
        for (const q of [sh[0], sh[i], sh[i + 1]]) {
          const g = along(q);
          t.push(r2(g[0]), r2(g[1]), Math.round(g[2] * 1000) / 1000);
        }
    }
    // lab.js dugInHole: lying in a foxhole or crater, or down in a trench, he sees out of it only blurred.
    let d = null;
    const h = b.terrain.featureAt ? b.terrain.featureAt(m.x, m.z) : null;
    if (h && (h.type === 'foxhole' || h.type === 'crater') && m.stance === 'prone') d = [1, h.x, h.z, h.r];
    if (h && h.type === 'trench' && (m.stance === 'prone' || m.stance === 'crouch'))
      d = [2, h.x, h.z, h.w, h.x2, h.z2];
    if (isBlind(m)) d = blindHole(ex, ez);
    const out = { v, p, t, d };
    if (profileSections) profileSections.fog += Date.now() - profileAt;
    return out;
  }
  /* ?fogGpu (input.fogGpu; ?fogGpu=0: fogShade's triangles every moment, as before): the game works the shade out
     itself from his eye every frame (fogpu.lua, fx/fogshadow.vp) on the geometry sent once a damage revision
     (fogGeometry). A moment then carries only what that geometry does not: his eye's height over it (fog.js
     shade, for the shades of what he sees over) and the hole he is down in (lab.js dugInHole). */
  let fogGpu = false,
    fogGeoRev = null;
  // Blinded: the blur round a man deep in a hole, closed in to arm's length.
  const blindHole = (x, z) => [1, r2(x), r2(z), 1.2];
  function fogLight(m, ex, ez) {
    const eye = b.terrain.eye ? b.terrain.eye(ex, ez, m.stance) : null;
    let d = null;
    const h = b.terrain.featureAt ? b.terrain.featureAt(m.x, m.z) : null;
    if (h && (h.type === 'foxhole' || h.type === 'crater') && m.stance === 'prone') d = [1, h.x, h.z, h.r];
    if (h && h.type === 'trench' && (m.stance === 'prone' || m.stance === 'crouch'))
      d = [2, h.x, h.z, h.w, h.x2, h.z2];
    if (isBlind(m)) d = blindHole(ex, ez);
    return { g: 1, e: eye, d };
  }
  /* The houses the world counts for sight (fog.js houses: x, z, turn, half width, half depth, wall) and the shade
     casters (fog.js shadeCasters: 0 a rectangle, x, z, turn, half width, half depth, height or -1; 1 a round one,
     x, z, 0, its radius as fog.js outline makes it, -1, height or -1), as they stand at this damage revision. */
  function fogGeometry(rev) {
    const T = b.terrain;
    return {
      rev,
      h: BraidFog.houses(T.features).map(B => [B.x, B.z, B.a || 0, B.hw, B.hd, B.t || 0.55]),
      c: BraidFog.shadeCasters(T.features).map(f =>
        f.hw != null
          ? [0, f.x, f.z, f.a || 0, f.hw, f.hd, f.h > 0 ? f.h : -1]
          : [1, f.x, f.z, 0, f.r * (f.type === 'hedge' ? 0.82 : 0.9), -1, f.h > 0 ? f.h : -1]
      )
    };
  }
  /* One render moment: the draw list (m) and, while he is played, the camera on him (c: x, z, his drawn
     facing, which points up the screen, and his heading, where his focus cone points). */
  function view(alpha, known, withFog, keepFog, mid, rest) {
    const poseTime = BraidPresentation.actionTime(b, alpha),
      out = [],
      warps = [];
    if (mem) {
      // Battle time as drawn, between ticks: the spotting flutter runs on it (lab.js drawFrame).
      const tr = b.time + alpha * b.dt;
      mem.dtr = mem.tr == null ? 0 : Math.max(0, Math.min(0.25, tr - mem.tr));
      mem.tr = tr;
      // fogMemory: the dead and the men down he remembers, where he saw them, dimmed, with no shadow (under
      // the dead in view). Their numbers: his own, or past STALE_KEY for an old picture left behind.
      memList.forEach((r, k) => {
        const n = k >= memList.length - stale ? STALE_KEY + k : indexOf.get(b.bodies[r.id]);
        if (!r.alive) draw([n, 0, r.x, r.z], BraidAtlas.corpse(r, r.seenT), true, out, MEM.MEM_ALPHA, 0);
        else draw([n, 1, r.x, r.z], lyingFrame(r, r, alpha), false, out, MEM.MEM_ALPHA, 0);
      });
    }
    for (const i of b.order) {
      const u = b.bodies[i];
      if (known && !known.has(u)) continue;
      if (u.aboard && u.alive) continue; // on a truck's bench: trucks.lua draws him there
      const n = indexOf.get(u);
      if (!u.alive) {
        if (rest && rest.ids.has(n)) continue;
        // He may have moved before falling this tick. Only interpolate that
        // last interval, never replay it while the body is at rest.
        const p = u.diedAt === b.time && u.fallFrom;
        const x = p ? p.x + (u.x - p.x) * alpha : u.x;
        const z = p ? p.z + (u.z - p.z) * alpha : u.z;
        const pose = BraidAtlas.corpse(u, poseTime);
        draw([n, 0, x, z], pose, true, out);
        // Only a final, motionless map pose can be shared across all samples.
        // Publish one complete snapshot per tick so skipped ticks and resets
        // cannot strand a missing or stale body. Preserve the living Z order.
        if (rest && alpha === 0 && !p && pose?.p === 1 && out[out.length - 1][4]) {
          const row = out.pop();
          row.push(out.length + rest.rows.length + 1);
          rest.ids.add(n);
          rest.rows.push(row);
        }
      } else {
        const ps = renderPose(u, alpha);
        fxArt.holeLook(u, ps); // lab.js holeLook: low in a foxhole or crater, climbing in or out
        const lying = u.downed || u.dragging,
          fr = lying ? lyingFrame(ps, u, alpha) : BraidAtlas.frame(ps, poseTime);
        if (fr && !(ps.flash > 0)) fr.muzzle = null;
        // fogMemory: an enemy he is still making out: the warp, and the man firming up in it (his shadow
        // casts as much as shows).
        const made = memory.madeOut(mem, u);
        if (made < 1) {
          const fl = memory.flutter(mem, u.id, ps.x, ps.z, memory.spottingHz(mem, u.id)),
            at = mem.flutterAt[u.id] || ps;
          if ((1 - made) * fl >= 0.02) warps.push([0, at.x, at.z, (1 - made) * fl, mem.tr]);
        }
        if (made > 0) draw([n, lying ? 1 : 2, ps.x, ps.z], fr, false, out, made, made);
      }
    }
    const m = viewer();
    if (m && mem && !disclosure) beliefWarps(m, out, warps);
    blastWarps(alpha, m, warps);
    let c = null;
    if (m) {
      const ps = renderPose(m, alpha);
      c = [ps.x, ps.z, !m.moving && ps.aimHeading != null ? ps.aimHeading : ps.heading || 0, ps.heading || 0];
    }
    let f = null;
    if (m && withFog) {
      /* The shade changes only with his place, stance, what stands and how far the screen reaches. The same as
         the one before it, it is sent as 1 and the game keeps the one it has; with two a tick (fogEach off), the
         last the same as the middle one is sent as 'mid'. The eye is never rounded. */
      if (mid && mid.f && c[0] === mid.c[0] && c[1] === mid.c[1]) return { m: out, c, f: 'mid', w: warps };
      if (fogGpu) {
        const light = fogLight(m, c[0], c[1]),
          key = JSON.stringify(light);
        f = keepFog && key === fogKey ? 1 : light;
        fogKey = key;
        return { m: out, c, f, w: warps };
      }
      const key =
        [c[0], c[1], m.stance, withFog, b.terrain.damage ? b.terrain.damage.revision : 0].join() + isBlind(m);
      f = keepFog && key === fogKey ? 1 : fogShade(m, c[0], c[1], withFog);
      fogKey = key;
    }
    return { m: out, c, f, w: warps };
  }
  /* lab.js drawBeliefWarps (fogMemory, beliefWarp): each enemy he believes in but does not see now, as the
     warp where his belief puts him, fading over BELIEF_LIFE; one he saw and lost also as a dim "last seen"
     figure, which fades over GHOST_LIFE as the warp takes over. Warps: the plainest first; the game draws the
     first WARP_MAX on its screen. A ghost's number is past GHOST_KEY. */
  function beliefWarps(m, out, warps) {
    const list = rt.beliefs(m.idx),
      mine = [];
    for (const t of list) {
      const id = rt.ext[t.sub];
      if (t.source === 'seen' && t.age < 0.5 && m.visible.has(t.sub)) continue;
      if (mem.inSight[id] === mem.frame) continue; // drawn as a man this tick
      const life = Math.max(0, 1 - t.age / MEM.BELIEF_LIFE);
      if (!(life > 0)) continue;
      const kind = t.source === 'seen' ? 'seen' : 'other',
        ghost = kind === 'seen' ? mem.last[id] : null,
        g = ghost ? Math.max(0, 1 - t.age / MEM.GHOST_LIFE) : 0;
      if (g > 0) {
        const at = Object.assign({}, ghost, { x: t.x, z: t.z }),
          fr = BraidAtlas.frame(at, ghost.seenT);
        if (fr) fr.muzzle = null;
        draw([GHOST_KEY + indexOf.get(b.bodies[id]), 2, t.x, t.z], fr, false, out, MEM.GHOST_ALPHA * g, 0);
      }
      const fl = memory.flutter(mem, id, t.x, t.z, MEM.BELIEF_HZ[kind] * (0.4 + 0.6 * life)),
        w = MEM.BELIEF_W[kind] * life * (1 - g),
        at = mem.flutterAt[id];
      if (w * fl >= 0.02) mine.push([0, at.x, at.z, w * fl, mem.tr, 1]);
    }
    mine.sort((p, q) => q[3] - p[3]);
    for (const w of mine) warps.push(w);
  }
  /* lab.js drawBlastWarp (blastWarp): a grenade burst's shock ring over its first BLAST_T, for the game's
     screen pass: [1, x, z, its bend, how far through (0-1), the burst radius (m)]. */
  function blastWarps(alpha, m, warps) {
    for (const e of b.effects) {
      if (e.kind !== 'explosion' || (m && !seesEffect(m, e))) continue;
      const age = (e.max || 0.7) - e.life + alpha * b.dt;
      if (age < 0 || age > MEM.BLAST_T) continue;
      const p = age / MEM.BLAST_T,
        amp = MEM.BLAST_BEND * (1 - p) * (1 - p);
      if (amp >= 0.005) warps.push([1, e.x, e.z, amp, p, e.r || 4]);
    }
  }

  /* lab.js updateHud (playerHud, #1040): the one line along the bottom, only what the played man knows. Each
     part is [full text, its class ('on', 'dim', 'warn', 'warn on', 'warn dim' or ''), compact form]; the game
     lays it out as hudFitLine does (full words, then the compact forms, then without the stance). */
  const HUD_ARM = {
    'M1 Garand': 'Garand',
    'Thompson M1A1': 'Thompson',
    'Browning M1919A6': 'M1919',
    'Browning M1919A4': 'M1919A4',
    'M1 Carbine': 'Carbine',
    'Karabiner 98k': 'Kar98k',
    'Walther P38': 'P38',
    'M1-pattern rifle': 'rifle',
    'submachine gun': 'SMG',
    'light machine gun': 'LMG'
  };
  const armOf = m => (m.sidearm ? m.sidearm.w : m.weapon),
    ammoOf = m => (m.sidearm ? m.sidearm.ammo : m.ammo),
    armed = m => m.role !== 4 || !!m.sidearm,
    magOf = m => {
      const w = armOf(m);
      return (w && w.magazine) || 8;
    },
    hudArm = w => {
      const label = w && w.label ? String(w.label) : 'rifle';
      return HUD_ARM[label] || label;
    };
  function hudClock(t) {
    t = Math.max(0, Math.floor(t));
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }
  function hudLine(played, fps, drop) {
    const part = (text, cls, short) => [text, cls || '', text ? short || text : ''],
      out = {};
    out.time = part(hudClock(b.time) + (b.ended ? ' ended' : ''));
    if (drop) {
      out.fog = part(
        drop.phase === 'touchdown' ? 'Touchdown' : 'Airborne · steer with WASD or stick · V / View to exit',
        '',
        'Airborne · WASD / stick'
      );
      return out;
    }
    if (!played) {
      out.fog = part('map view', 'dim');
      return out;
    }
    const v = ctl.view(),
      nades = rt.f.grenades ? rt.f.grenades[played.idx] || 0 : 0,
      readied = !!(v && v.grenade),
      bagged = readied && !!(ctl.state() && ctl.state().bag),
      lobbed = readied && !!(ctl.state() && ctl.state().lob),
      smoking = readied && !!(ctl.state() && ctl.state().smoke),
      glass = readied && !!(ctl.state() && ctl.state().glass),
      bottles = b.playerSmoke ? rt.f.bottles[played.idx] || 0 : 0,
      blind = Math.ceil(b.blindLeft(played)),
      smokes = b.playerSmoke ? rt.f.smokes[played.idx] || 0 : 0,
      kind = smokes && b.smokeType(played.idx).label; // 'M15', 'AN-M8', 'Nb 39B', or plain 'smoke'
    if (armed(played)) {
      const w = armOf(played),
        empty = played.reload > 0 || ammoOf(played) === 0;
      out.weapon = part(
        hudArm(w) + ' ' + (played.reload > 0 ? 'reload' : ammoOf(played) + '/' + magOf(played)),
        readied ? 'dim' : empty ? 'warn on' : 'on'
      );
    } else out.weapon = part('unarmed', readied ? 'dim' : 'on');
    out.grenade = part(
      played.role === 4 && !nades ? '' : 'gren ' + nades,
      readied && !bagged && !lobbed && !smoking && !glass ? 'on' : 'dim',
      'G' + nades
    );
    if (played.satchels > 0) {
      const [text, cls, short] = out.grenade;
      out.grenade = part(
        (text ? text + ' · ' : '') +
          (bagged ? 'SATCHEL ' : 'satchel ') +
          played.satchels +
          (bagged && b.charges ? (ctl.state().place ? ' PLACE' : ' THROW') : ''),
        bagged ? 'on' : cls,
        (short ? short + ' ' : '') + 'S' + played.satchels
      );
    }
    if (played.rifleGrenades > 0) {
      const [text, cls, short] = out.grenade;
      out.grenade = part(
        (text ? text + ' · ' : '') + (lobbed ? 'RIFLE GREN ' : 'rifle gren ') + played.rifleGrenades,
        lobbed ? 'on' : cls,
        (short ? short + ' ' : '') + 'R' + played.rifleGrenades
      );
    }
    if (smokes > 0) {
      const [text, cls, short] = out.grenade;
      out.grenade = part(
        (text ? text + ' · ' : '') +
          (kind === 'smoke' ? '' : kind + ' ') +
          (smoking ? 'SMOKE ' : 'smoke ') +
          smokes,
        smoking ? 'on' : cls,
        (short ? short + ' ' : '') + 'SM' + smokes
      );
    }
    if (bottles > 0) {
      const [text, cls, short] = out.grenade;
      out.grenade = part(
        (text ? text + ' · ' : '') + (glass ? 'BLENDKÖRPER ' : 'Blendkörper ') + bottles,
        glass ? 'on' : cls,
        (short ? short + ' ' : '') + 'B' + bottles
      );
    }
    const stance = !played.alive
      ? 'dead'
      : played.downed
        ? 'down'
        : played.stance === 'prone'
          ? 'prone'
          : played.stance === 'crouch'
            ? 'crouch'
            : 'stand';
    out.stance = part(
      stance,
      played.alive && !played.downed ? '' : 'warn',
      { stand: 'st', crouch: 'cr', prone: 'pr' }[stance] || stance
    );
    const hp = played.alive ? Math.max(0, Math.round((100 * played.hp) / (played.maxHp || 100))) : 0,
      breath = played.stamina == null ? 1 : played.stamina,
      alert = played.alive && !played.downed;
    out.breath = part(
      !alert ? '' : breath <= 0.02 ? 'blown' : 'breath ' + Math.round(100 * breath),
      breath <= 0.02 ? 'warn' : breath < 0.35 ? 'warn dim' : '',
      breath <= 0.02 ? 'blown' : 'B' + Math.round(100 * breath)
    );
    const bleeding = played.alive && (played.bleedMinor || 0) + (played.bleedMajor || 0) > 0;
    out.health = part(
      '♥ ' + hp + (bleeding ? ' bleeding' : ''),
      hp < 40 || bleeding ? 'warn' : '',
      '♥' + hp + (bleeding ? '!' : '')
    );
    if (fps) {
      const contacts = rt.beliefs(played.idx).length;
      if (blind && alert) out.fog = part('BLINDED ' + blind + ' s', 'warn on', 'BLIND ' + blind);
      else out.fog = part(contacts + ' seen', '', '◉' + contacts);
    } else out.fog = part('map view', 'dim');
    return out;
  }
  // lab.html's order: weapon, grenade, stance, breath, health, fog, time.
  const HUD_KEYS = ['weapon', 'grenade', 'stance', 'breath', 'health', 'fog', 'time'];

  /* lab.js drawElevDial (elevDial): for 1.6 s after the wheel sets his round's elevation, its degrees, where
     the round meets the ground, the ladder's far end (metres) and his weapon; 1 last on the tick it changed. */
  function elevDial(m) {
    const e = rt.playerElev || 0,
      changed = Math.abs(e - dialElev) > 1e-9,
      W = typeof BraidWeapons !== 'undefined' ? BraidWeapons : null;
    if (changed) {
      dialElev = e;
      dialAt = b.time;
    }
    if (!W || b.time - dialAt > 1.65) return null;
    const w = armOf(m),
      model = (w && w.model) || W.model(m.side, m.role),
      st = m.stance === 'prone' ? 'prone' : m.stance === 'crouch' ? 'crouch' : 'stand',
      trueFlight = !!options.trueFlight,
      reach = a => (trueFlight ? W.reach(model, st, a) : W.groundHit(model, st, a));
    return [
      Math.max(-45, Math.min(45, (e * 180) / Math.PI)),
      Math.round(reach(e) * 10) / 10,
      Math.round(reach(trueFlight ? (32 * Math.PI) / 180 : Math.PI / 4) * 10) / 10,
      (w && w.label) || 'rifle',
      changed ? 1 : 0
    ];
  }
  /* lab.js drawSquadIcons (squadIcons, map view): each squad with men still fighting, [squad, symbol, side, x,
     z] at their centre. */
  function squadIcons() {
    const squads = new Map();
    for (const i of b.order) {
      const m = b.bodies[i];
      if (!m.alive || m.downed) continue;
      let e = squads.get(m.squad);
      if (!e) squads.set(m.squad, (e = { x: 0, z: 0, n: 0, side: m.side, id: m.squadSymbol || 'infantry' }));
      e.x += m.x;
      e.z += m.z;
      e.n++;
    }
    return [...squads].map(([k, e]) => [String(k), e.id, e.side, r2(e.x / e.n), r2(e.z / e.n)]);
  }

  /* Reinforcements (world.js respawn, on in the Lab) add men during the battle: each newcomer gets the next
     number, and the frame tells the game their sides (joined) so its roster grows with them. */
  function joined() {
    const sides = [];
    for (const i of b.order) {
      const u = b.bodies[i];
      if (indexOf.has(u)) continue;
      units.push(u);
      indexOf.set(u, units.length);
      sides.push(u.side);
    }
    return sides;
  }

  /* lab.js's sound: audio.js hears the battle from the listener (lab.js listener(): the screen's centre,
     raised by 12% of the view's width) at the Lab's speed 1, while sound is on. In the player view its centre is
     the man himself (clampCam), so rounds passing him crack: s.onHim. */
  const soundHost = typeof __sound !== 'undefined' ? __sound : null,
    audio =
      soundHost && globalThis.BraidAudio ? globalThis.BraidAudio.create({ base: soundHost.base }) : null;
  let audioOn = null;
  // The site may answer a successful request with a maintenance page. Validate
  // before sound.js caches the first manifest for the lifetime of this battle.
  function audioManifest(raw) {
    const record = v => v && typeof v === 'object' && !Array.isArray(v);
    const clips = v => Array.isArray(v) && v.every(path => typeof path === 'string');
    const group = v => record(v) && Object.values(v).every(clips);
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!record(data?.categories) || !Object.values(data.categories).every(group)) return null;
    if (data.callouts && ['us', 'ge'].some(k => data.callouts[k]?.events && !group(data.callouts[k].events)))
      return null;
    return data;
  }
  const handFoley = soundHost && audio ? createHandFoley(b, globalThis.BraidAudio.groundAt) : null;
  // One cue per crossed second on the simulation clock. Never queue missed
  // ticks after a pause or mute. Coalesce simultaneous cues to the nearest.
  const heardBags = new WeakMap();
  function countdown(s, m) {
    const eye = viewer();
    let cue;
    function sample(bag, left) {
      const second = Math.ceil(left - 1e-6);
      if (second < 1 || second > 10 || heardBags.get(bag) === second) return;
      heardBags.set(bag, second);
      if (!s.on) return;
      const distance = Math.hypot(bag.x - (m ? m.x : s.x), bag.z - (m ? m.z : s.z));
      const level = 1 - distance / 38;
      if (level > 0 && (!cue || level > cue[1])) cue = [second, level];
    }
    for (const site of b.engineers?.sites || [])
      if (site.armedUntil != null && site.charge) sample(site.charge, site.armedUntil - b.time);
    for (const gr of b.grenades)
      if (gr.kind === 'satchel' && (!eye || gr.from === eye.id || sees(eye, gr.x, gr.z, 'prone')))
        sample(gr, gr.fuse - gr.t);
    return cue;
  }
  function hear(s, m) {
    if (!audio) return null;
    const manifest = s.manifest ? audioManifest(s.manifest) : null;
    soundHost.input(s.at, manifest, s.loaded, s.ended);
    const on = !!s.on && soundHost.hasManifest();
    if (on !== audioOn) {
      audioOn = on;
      audio.setEnabled(on, b);
    }
    if (s.foley != null) audio.setFoley(s.foley, s.foleyFalloff); // listen.lua: ?foley=0 off, ?foleyFalloff=linear
    if (on) audio.update(b, { x: m ? m.x : s.x, z: m ? m.z : s.z, alt: s.alt, handSound: s.handSound }, 1);
    const out = soundHost.drain();
    if (s.manifest && !manifest) out.invalidManifest = true;
    out.tick = countdown(s, m);
    if (s.handSound) out.hand = handFoley(s, m);
    out.status = audio.status();
    return out;
  }

  function frame(input) {
    cleanPacket = input.packet === 2;
    const measured = input.perf ? { core: 0, views: 0, fog: 0, fx: 0 } : null,
      frameAt = measured ? Date.now() : 0;
    profileSections = measured;
    const fresh = joined();
    // No empty render packets or atlas uploads while both sides still have their sortie.
    const air = b.airRequested?.() ? b.stats.airSupport : null;
    const drop = rt.steerDrop ? ctl.syncDrop(air) : null;
    const m = viewer(),
      played = rt.player >= 0 ? b.bodies[rt.ext[rt.player]] : null;
    disclosure = observerView(b, m);
    let known = !m && rt.flags?.g8Visibility && ctl.playing() && !b.ended ? new Set() : null;
    if (m) {
      known = new Set();
      for (const i of b.order) if (knows(m, b.bodies[i])) known.add(b.bodies[i]);
    }
    // lab.js drawFrame's men loop: what he knows goes into his memory, what he does not is recalled.
    mem = memory.tick(b, m);
    memList = [];
    stale = 0;
    if (mem) {
      for (const i of b.order) {
        const who = b.bodies[i];
        if (!known.has(who)) memory.recall(b, mem, who, memList);
        else memory.remember(b, mem, who);
      }
      const recalled = memList.length;
      memory.recallStale(b, mem, memList);
      stale = memList.length - recalled;
    }
    const damage = b.terrain.damage;
    let effects = null;
    if (!cleanPacket) {
      effects = [];
      for (const e of b.effects) {
        if (m && !seesEffect(m, e)) continue;
        if (e.kind === 'shot') effects.push([1, e.x, e.z, e.tx, e.tz]);
        if (e.kind === 'explosion') effects.push([2, e.x, e.z, e.life, e.r]);
      }
      for (const g of b.grenades) effects.push([3, g.x, g.z, g.h]);
      for (const s of b.smokes) effects.push([4, s.x, s.z, s.r, s.life]);
    }
    const data = {
      time: b.time,
      ended: b.ended,
      winner: b.winner || '',
      player: played ? indexOf.get(played) : 0,
      living: [b.fightingList(0).length, b.fightingList(1).length],
      shots: b.stats.shots,
      thrown: b.stats.grenadesThrown,
      explosions: b.stats.explosions,
      revision: damage.revision,
      men: units.map(u =>
        !known || known.has(u)
          ? cleanPacket
            ? [u.x, u.z, stateOf(u)]
            : [
                u.x,
                u.z,
                u.heading,
                u.stance,
                u.moving ? u.gait || 'walk' : '',
                u.travel || 0,
                stateOf(u),
                u.reload > 0,
                u.flash > 0,
                u.hp,
                u.ammo
              ]
          : false
      )
    };
    // Packet v1 remains available to probes and other consumers. The game explicitly negotiates v2 because it
    // renders these semantics through fx/line/pv and never reads these duplicate top-level records.
    if (!cleanPacket) {
      data.effects = effects;
      data.objectives = b.objectives.map(o => [o.id, o.x, o.z, o.owner]);
    }
    if (fresh.length) data.joined = fresh;
    if (b.armor) data.armor = armorFrame(m);
    if (b.engineers || data.armor?.e || satchelArt.length) demolitionFrame(data);
    // Only resolved impacts. World expires them at two seconds and owns the clock.
    if (b.mortar?.bursts.length)
      data.mortars = b.mortar.bursts.map(({ x, z, t, variant }) => ({ x, z, age: data.time - t, variant }));
    if (b.trucks) data.trucks = trucksFrame(m);
    // The effects for the game's view (input.view: its centre, scale, turn and screen), as the Lab draws them.
    if (input && input.view) {
      const at = measured ? Date.now() : 0;
      data.fx = fxArt.frame(input.view, known, u => indexOf.get(u));
      if (measured) measured.fx += Date.now() - at;
    }
    /* lab.js map view (not his): forward posts (id, x, z, side, built, progress %) and each side's pool of
       men at its HQ (x, z, side, pool, seconds to the next squad or -1). */
    if (b.reinforce && !known) {
      data.posts = b.reinforce.posts
        .filter(p => p.state !== 'destroyed')
        .map(p => [p.id, p.x, p.z, p.side, p.state === 'built', Math.min(99, Math.round(p.progress * 5))]);
      data.pools = [];
      b.reinforce.sides.forEach((r, side) => {
        const hq = rt.idOf((side === 0 ? 'us' : 'ge') + '-hq');
        if (hq >= 0)
          data.pools.push([
            rt.f.x[hq],
            rt.f.z[hq],
            side,
            r.pool,
            r.due != null ? Math.max(0, Math.ceil(r.due - b.time)) : -1
          ]);
      });
    }
    // lab.js squadIcons, and each new symbol's drawing once.
    if (!known) {
      data.squads = squadIcons();
      if (!drop && !ctl.playing()) {
        for (const k of b.armor?.tanks || [])
          if (!k.wreck) data.squads.push([k.id, 'armor', k.side, r2(k.x), r2(k.z)]);
        // Keep warnings and radii at HQ. A confirmed symbol belongs to the site, not the observer.
        if (b.aaReports)
          for (const hq of [0, 1])
            for (const r of b.aaReports(hq))
              if (r.status === 'confirmed')
                data.squads.push([
                  'aa-' + r.owner + '-' + r.x + '-' + r.z,
                  'aa-site',
                  r.owner === 'us' ? 0 : 1,
                  r.x,
                  r.z
                ]);
      }
      for (const [, id, side] of data.squads) {
        const key = id + '|' + side;
        if (symbolsSent.has(key)) continue;
        symbolsSent.add(key);
        (data.symbols || (data.symbols = [])).push([key, squadSymbol(id, side)]);
      }
    }
    // lab.js drawFrame: his man is down and the next is not yet his, so nothing is shown (it would be the truth).
    if (!m && ctl.playing() && !b.ended) data.lost = 1;
    if (impacts.length) data.impacts = impacts.splice(0);
    // lab.js drawBuildingTops: a roof fades while anyone drawn (in his view, whom he knows) is inside.
    const inside = new Set();
    for (const u of units)
      if (u.alive && (!known || known.has(u))) {
        const k = houseIndex.get(b.terrain.buildingAt(u.x, u.z));
        if (k != null) inside.add(k);
      }
    const insideKey = [...inside].sort((x, y) => x - y).join(',');
    if (insideKey !== lastInside) {
      lastInside = insideKey;
      data.inside = insideKey ? insideKey.split(',').map(Number) : [];
    }
    if (revision !== damage.revision || blasts !== b.stats.explosions) {
      blasts = b.stats.explosions;
      revision = damage.revision;
      data.scars = damage.scars.map(s => [s.x, s.z, s.a, s.size, s.broken]);
      data.ruins = b.covers
        .filter(f => f.type === 'building' && f.collapsed)
        .map(f => [f.x, f.z, f.a || 0, f.hw, f.hd]);
      // Each roof: 0 gone (collapsed), 1 whole, 2 open to the sky (the Lab's 52%); and its damage, which
      // the painter's copy has too once the impacts reach it (the game paints the roof again).
      data.roofs = houses.map(f => [f.collapsed ? 0 : f.exposed ? 2 : 1, f.damageVersion || 0]);
    }
    {
      const parts = hudLine(played, !!m, drop);
      data.line = HUD_KEYS.map(k => parts[k] || ['', '', '']).map((p, i) => [HUD_KEYS[i], ...p]);
    }
    if (played) {
      const weapon = played.weapon || played.sidearm,
        pv = ctl.view(),
        st = ctl.state();
      if (!cleanPacket)
        data.hud = {
          id: played.id,
          weapon: weapon ? weapon.label : 'Medic',
          ammo: played.ammo || 0,
          hp: played.hp,
          grenades: rt.f.grenades[played.idx],
          stamina: Math.round(100 * played.stamina),
          stance: played.stance,
          down: !played.alive ? 'dead' : played.downed ? 'down' : '',
          ready: st && st.grenade ? 1 : 0,
          elev: st && st.elev ? st.elev : 0
        };
      // The player view: how far it reaches and the steady looks (lab.js playerCamera), the grenade's mark.
      if (pv)
        data.pv = {
          ahead: pv.ahead,
          long: !!pv.long,
          close: !!pv.close,
          grenade: pv.grenade,
          // Where he turns to and how far he would throw (lab.js drawPlayer), whether he carries a weapon, and
          // the played medic's range edge (drawMedicRange): metres to his nearest man, 1 out of range.
          aim: pv.aim,
          dist:
            st && st.grenade
              ? st.lob
                ? st.lobDist
                : st.bag
                  ? st.place
                    ? 1.1
                    : st.bagDist
                  : st.grenadeDist
              : null,
          armed: armed(played),
          medic: m && m.protectedMedic && m.allyDist != null ? [r2(m.allyDist), m.medicOut ? 1 : 0] : null,
          kind: weapon && !played.sidearm ? weapon.kind : played.sidearm ? 'pistol' : 'rifle'
        };
    }
    if (m) {
      const dial = elevDial(m);
      if (dial) data.dial = dial;
    }
    const hits = feel.take();
    if (m && hits) data.feel = hits;
    const t = ctl.toast();
    if (t) data.toast = t;
    // The Lab's sound (audio.js on sound.js's host): input.sound {at, on, manifest, loaded, ended, x, z, alt}.
    if (input.sound) data.sound = hear(input.sound, input.sound.onHim ? m : null);
    if (input.views > 0) {
      const viewsAt = measured ? Date.now() : 0,
        fogBefore = measured ? measured.fog : 0;
      data.views = [];
      // Player view and its fog memory always use the original actor path.
      const rest = options.corpseBatch && !m && !mem ? { ids: new Set(), rows: [] } : null;
      /* The fog shade (input.fog: how far the screen reaches from his eye, metres) at every moment
         (input.fogEach: lab.js draws it from his eye every frame), each only when it changed; else at the
         middle and last ones. The game draws the nearest. */
      if (!m || !input.fog) fogKey = null;
      if (!!input.fogGpu !== fogGpu) {
        fogGpu = !!input.fogGpu;
        fogKey = null;
        fogGeoRev = null;
      }
      const rev = b.terrain.damage ? b.terrain.damage.revision : 0;
      if (fogGpu && m && input.fog && rev !== fogGeoRev) {
        data.fogGeo = fogGeometry(rev);
        fogGeoRev = rev;
      }
      for (let k = 0; k <= input.views; k++)
        data.views.push(
          view(
            k / input.views,
            known,
            (input.fogEach || k === input.views || 2 * k === input.views) && input.fog,
            input.fogEach && input.fogReuse !== false,
            !input.fogEach && input.fogReuse && k === input.views && data.views[input.views / 2],
            rest
          )
        );
      if (rest?.rows.length) data.views[0].settled = rest.rows;
      if (measured) measured.views += Date.now() - viewsAt - (measured.fog - fogBefore);
    }
    if (measured) {
      measured.core = Math.max(0, Date.now() - frameAt - measured.views - measured.fog - measured.fx);
      lastSections = measured;
    } else lastSections = null;
    profileSections = null;
    if (air) {
      const sight =
        (air.jumpers?.length || air.silks?.length) && (m || data.lost)
          ? (x, z, stance) => m && sees(m, x, z, stance)
          : null;
      data.air = globalThis.BraidAirArt.sampleBattle(AIR_MANIFEST, air, sight, true);
      if (drop) {
        // Keep the camera and the marker on the drawn man, above his shadow.
        const drawn = data.air.soldier?.find(row => row[0] === drop.x && row[2] > 0);
        data.drop = { x: drop.x, z: drop.z, y: drawn ? drawn[1] : drop.z, h: drop.h, ahead: drop.ahead };
      }
    }
    // Optional observer readout. The ordinary pool only accounts for troop replacements.
    // Read the same HQ ledger after each tick, without issuing a request or consulting live units.
    if (options.supportPoints === true && !m && !data.lost && !drop && !ctl.playing())
      data.supportPoints = b.stats.supportPoints;
    if (options.airAudit === true && !m && !data.lost && !drop) {
      const mode = options.airDemo ? 'DEMO' : rt.adapter.considerAir ? 'ON' : 'OFF';
      const receipts = ['us', 'ge'].map((side, index) => {
        const name = side.toUpperCase();
        const mission = rt.ledgers?.[rt.idOf(side + '-hq')]?.air;
        if (!mission || mission.epoch !== rt.epoch || mission.side !== side) return name + ' --';
        const spent =
          options.supportPoints === true
            ? data.supportPoints?.[index].purchases[mission.kind] > 0
            : air?.budget?.[index] === 0;
        const status =
          mission.status === 'scheduled' && !spent ? 'UNCONFIRMED' : mission.status.toUpperCase();
        const context = mission.response ? mission.response.toUpperCase() + ' ' + mission.axis.id + ' ' : '';
        return (
          name + ' ' + context + mission.kind.toUpperCase() + ' ' + mission.at.toFixed(1) + 's ' + status
        );
      });
      data.airAudit = 'AIR ' + mode + '   ' + receipts.join('   ');
    }
    return data;
  }
  /* The ground, painted by the Lab's own painter (terrain-art.js tiles(): its overview and paintTile),
     for the game's tile cache. q: {layer: 'ground' or 'over', and either overview: px a metre, or L (px a
     metre, a power of two), tx, tz (the 512 px tile's column and row from the map's lower left)}; or
     impacts: the battle's impacts since the last (frame.impacts), replayed first. Natively the pixels go to
     braid_ext (canvas_ext.cpp) and this returns their size and the art's revision ({w, h, rev}); in the
     browser, the same with the PNG as a data URL (url). Returns {need: [sheet names]} while the Normandy
     sheets it uses are still loading (natively the game gives them: braid_sim.image), so a tile is only
     painted when its art is all there, as the Lab's tiles are once they settle; and {} for impacts alone.
     rev: climate.js's material revision; the Lab paints its tiles again when it moves, and so does the game. */
  const TILE = 512;
  /* In the browser, q.blob: the PNG made off the page's thread (canvas.toBlob) and handed over as a blob:
     URL the game fetches (ground.lua), rather than a data URL decoded in Lua; {blob: id} now, and blobs()
     gives the [id, url]s made since (url '' when the browser could not). */
  let blobFailed = false,
    blobWanted = false,
    blobCount = 0;
  const blobsMade = [];
  function blobs() {
    // Create each URL only at handoff to ground.lua. The previous battle
    // may disappear with completed or still-encoding images in its queue.
    return JSON.stringify(
      blobsMade.splice(0).map(([id, blob]) => {
        // Each reply belongs to its own Lua request. A failed URL must
        // not strand the other IDs or leak an earlier URL in this batch.
        if (blob) {
          try {
            return [id, URL.createObjectURL(blob)];
          } catch {
            // Return the existing retry signal and use data URLs below.
          }
        }
        blobFailed = true;
        return [id, ''];
      })
    );
  }
  function paint(json) {
    const q = JSON.parse(json),
      Art = globalThis.BraidTerrainArt,
      T = b.terrain,
      size = T.size;
    blobWanted = !!q.blob;
    // A replay originates in the simulation. Never queue it for transmission back to the painter.
    if (q.impacts) for (const i of q.impacts) impact.apply(T, i);
    if (!q.overview && !q.L && q.roof == null && !q.art && !q.water && !q.crops) return '{}';
    if (__host.poll) __host.poll();
    const climate = globalThis.BraidClimate,
      wait = () => JSON.stringify({ need: __host.needs ? __host.needs() : [] });
    if (q.art) return artSheet(q.art, wait);
    if (q.water) return waterMaterial(q.water, wait);
    if (!Art || Art.regionPending || !__host.ready()) return wait();
    if (q.crops && q.crops.runs) return JSON.stringify({ cropRuns: Art.cropRuns(T, q.crops.px) });
    const c = document.createElement('canvas');
    if (q.crops) {
      // Where the moving stalks grow (crops.lua), a px a metre.
      c.width = c.height = q.crops.px;
      Art.cropMask(c.getContext('2d'), T, q.crops.px);
      return finish(c);
    }
    let xy, L, region;
    if (q.roof != null) {
      // One house's roof, in its own frame (the game turns and places it), q.L px a metre.
      const B = houses[q.roof],
        hw = (B.hw + 0.45) * q.L,
        hd = (B.hd + 0.45) * q.L;
      const cw = Math.max(1, Math.ceil(2 * hw)),
        ch = Math.max(1, Math.ceil(2 * hd)),
        pot = n => 2 ** Math.ceil(Math.log2(n));
      // q.pot: a power of two a side, the roof stretched to it (the game places it by its house's size).
      c.width = q.pot ? pot(cw) : cw;
      c.height = q.pot ? pot(ch) : ch;
      const g = c.getContext('2d');
      g.translate(c.width / 2, c.height / 2);
      if (q.pot) g.scale(c.width / cw, c.height / ch);
      if (!Art.roof(g, B, hw, hd)) plainRoof(g, B, hw, hd, q.L);
      return finish(c);
    }
    if (q.overview) {
      L = q.overview;
      c.width = c.height = q.px || Math.ceil(size * L); // q.px: a power of two (ground.lua)
      xy = (x, z) => [x * L, (size - z) * L];
      region = { x0: 0, x1: size, z0: 0, z1: size };
    } else {
      L = q.L;
      const span = TILE / L,
        ox = q.tx * span,
        top = (q.tz + 1) * span;
      c.width = c.height = TILE;
      xy = (x, z) => [(x - ox) * L, (top - z) * L];
      region = { x0: ox, x1: ox + span, z0: top - span, z1: top };
    }
    const g = c.getContext('2d');
    if (q.layer === 'tops') {
      Art.buildingTops(g, xy, L, region, b);
      return finish(c, q);
    }
    Art.paintRegion(g, xy, L, region, T.features, T.roads, c.width, c.height, q.layer, T.scenery);
    /* lab.js draws its scenery (climate.js: a watercourse's banks, bridges and quays, a town's streets and
       harbour) over the ground tiles and under the 'over' ones, each frame; here it goes into the ground
       tile, still (its rain rings and moving boats at time 0). */
    if (q.layer === 'ground' && climate) {
      const view = { x0: region.x0, z1: region.z1, ppm: L, w: c.width, h: c.height, dpr: 1 };
      // The game's own moving water shows through a hole (water.lua): in the overview half a metre wider, for
      // its coarse edge not to show beside a tile's.
      if (q.cut) view.cut = q.overview ? 1.5 : 1;
      if (T.watercourse) climate.course(g, xy, view, T, 0);
      climate.district(g, xy, view, T, 0);
    }
    return finish(c, q);
  }
  /* A sprite sheet the battle's scenery draws (fx.js artCanvasHost: its name, and a grade by climate.js's own
     seasonalProps or foliage), whole, for the game's texture of it. */
  const artSources = new Map(),
    artRetried = new Set();
  function artSheet(a, wait) {
    let img = artSources.get(a.name);
    if (!img) {
      img = new Image();
      img.src = 'sprites/terrain/' + a.name + '.webp?v=1';
      artSources.set(a.name, img);
    }
    if (!img.complete || !__host.ready()) return wait();
    // A broken image can be complete. Never send its 1x1 stand-in to
    // the persistent atlas. Retry once per sheet and painter, then leave
    // its slot unresolved until a new battle can request fresh artwork.
    if (!img.naturalWidth || !img.naturalHeight) {
      if (!artRetried.has(a.name)) {
        artRetried.add(a.name);
        img.src = 'sprites/terrain/' + a.name + '.webp?v=1&r=1';
      }
      return wait();
    }
    const climate = globalThis.BraidClimate;
    let src = img;
    if (climate && a.grade === 'seasonal') src = climate.seasonalProps(img, a.args[0]);
    else if (climate && a.grade === 'foliage') src = climate.foliage(img, a.args[0], a.args[1]);
    // At most a.size a side (fx.lua's slot in its shared texture), its shape kept.
    const k = Math.min(1, (a.size || Infinity) / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return finish(c);
  }
  /* One of climate.js's water materials (a.k its number) with its mips, for the moving water's textures
     (water.lua): 512 px at the left, and beside it 256 over 128 over 64 and so on, each halved from the last. */
  function waterMaterial(a, wait) {
    const image = BraidClimate.waterTexture(a.k);
    if (!image || !__host.ready()) return wait();
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    if (!__host.output) {
      webWaterMips(c, image);
      return finish(c);
    }
    // The desktop bridge has a separate snapshot and filtering contract.
    const g = c.getContext('2d');
    let from = image;
    for (let size = 512; size >= 1; size /= 2) {
      const mip = document.createElement('canvas');
      mip.width = mip.height = size;
      mip.getContext('2d').drawImage(from, 0, 0, size, size);
      if (from !== image && from.release) from.release();
      g.drawImage(mip, size === 512 ? 0 : 512, size === 512 ? 0 : 512 - 2 * size);
      from = mip;
    }
    if (from.release) from.release();
    return finish(c);
  }
  /* Where the tank range stands: the open ground (not dug either) nearest the map's middle, 36 m by 30 m. Read from the map alone. */
  function tankRange() {
    const T = b.terrain,
      w = T.watercourse,
      mid = T.size / 2;
    const open = (x, z) => {
      for (let i = -18; i <= 18; i += 3)
        for (let j = -15; j <= 15; j += 3) {
          if (!T.free(x + i, z + j, 1.5) || T.featureAt(x + i, z + j)) return false;
          if (w && z + j < w.north(x + i) + 1 && (w.sea || z + j > w.south(x + i) - 1)) return false;
        }
      return true;
    };
    let best = null,
      near = Infinity;
    for (let x = 22; x <= T.size - 22; x += 4)
      for (let z = 20; z <= T.size - 20; z += 4) {
        const d = (x - mid) ** 2 + (z - mid) ** 2;
        if (d < near && open(x, z)) {
          best = [x, z];
          near = d;
        }
      }
    return best || [mid, mid];
  }
  /* What moves on the ground (water.lua), in metres: the water's banks a quarter metre apart (x from 0), its
     piers, the rain rings [x, z, radius, turn, phase, rate] and the mooring ropes' posts. */
  function movingWater() {
    const T = b.terrain,
      climate = globalThis.BraidClimate,
      w = T.watercourse;
    if (!climate || !climate.enabled) return null;
    const r3 = v => Math.round(v * 1000) / 1000,
      raining = ['rain', 'storm'].includes(climate.options.weather) && !climate.still,
      out = { rings: [], ropes: [], rain: raining };
    if (w) {
      const north = [],
        south = [];
      for (let x = 0; x <= T.size; x += 0.25) {
        north.push(r3(w.north(x)));
        south.push(w.sea ? -1 : r3(w.south(x)));
      }
      Object.assign(out, {
        sea: w.sea,
        deep: w.deepEdge,
        north,
        south,
        piers: w.piers.map(p => [p.x, p.hw])
      });
    }
    // The menu's water, on a map without its own (climate.js shore): north of it.
    else if (climate.options.water !== 'inland')
      out.shore = {
        river: climate.options.water === 'river',
        winter: climate.options.season === 'winter',
        size: T.size
      };
    if (T.scenery && T.scenery.posts) out.ropes = T.scenery.posts;
    if (T.scenery && raining) out.rings = climate.moving(T).map(r => r.map(r3));
    return w || out.shore || out.rings.length || out.ropes.length ? out : null;
  }
  // The painted canvas to the game, or wait for a picture first asked for while painting (the Lab loads
  // some only when one is drawn): painted again then.
  function finish(c, tile) {
    const climate = globalThis.BraidClimate;
    if (!__host.ready()) {
      if (c.release) c.release();
      return JSON.stringify({ need: __host.needs ? __host.needs() : [] });
    }
    const out = { w: c.width, h: c.height, rev: (climate && climate.materialRevision()) || 0 };
    if (__host.output) {
      __host.output(c);
    } else if (blobWanted && !blobFailed && c.toBlob) {
      const id = ++blobCount;
      try {
        c.toBlob(b => blobsMade.push([id, b]), 'image/png');
        out.blob = id;
      } catch {
        blobFailed = true;
        out.url = c.toDataURL('image/png');
      }
    } else if (c.convertToBlob) {
      if (tile && tile.trim && tick.trimOverlay) c = tick.trimOverlay(c, tile, out);
      // In a worker of the page's (page-paint.js): the PNG itself, for the page to make its URL.
      const id = ++blobCount;
      out.blob = id;
      c.convertToBlob({ type: 'image/png' }).then(
        b => tick.made(id, b),
        () => tick.made(id, null)
      );
    } else out.url = c.toDataURL('image/png');
    return JSON.stringify(out);
  }

  // Fixed wall, sill and lintel tiles use the shared building pass.
  // Defold owns one texture and fade state per roof.
  const houses = b.terrain.features.filter(f => f.type === 'building'),
    houseIndex = new Map(houses.map((f, i) => [f, i]));
  const plainRoof = globalThis.BraidTerrainArt.plainRoof;
  function utf8Bytes(text) {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c < 0x80) bytes++;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
        bytes += 4;
        i++;
      } else bytes += 3;
    }
    return bytes;
  }
  function serializeObject(value, field) {
    const parts = [];
    for (const key of Object.keys(value)) {
      const encoded = JSON.stringify(value[key]);
      if (encoded === undefined) continue;
      if (field) field(key, encoded);
      parts.push(JSON.stringify(key) + ':' + encoded);
    }
    return '{' + parts.join(',') + '}';
  }
  /* Serialize once while retaining the already encoded strings for the four large sections. This avoids a second
     stringify of a 400+ KB metropolitan packet merely to attribute it. The byte scan below is timed separately. */
  function profiledJson(data) {
    const fields = [],
      actors = [],
      fog = [];
    let fx = null,
      men = null;
    for (const key of Object.keys(data)) {
      let encoded;
      if (key === 'views')
        encoded =
          '[' +
          data.views
            .map(v =>
              serializeObject(v, (name, text) => {
                if (name === 'm' || name === 'settled') actors.push(text);
                if (name === 'f') fog.push(text);
              })
            )
            .join(',') +
          ']';
      else encoded = JSON.stringify(data[key]);
      if (encoded === undefined) continue;
      if (key === 'fx') fx = encoded;
      if (key === 'men') men = encoded;
      fields.push(JSON.stringify(key) + ':' + encoded);
    }
    return { text: '{' + fields.join(',') + '}', actors, fog, fx, men };
  }
  function sectionBytes(encoded) {
    const sum = list => list.reduce((n, text) => n + utf8Bytes(text), 0),
      actors = sum(encoded.actors),
      fog = sum(encoded.fog),
      fx = encoded.fx ? utf8Bytes(encoded.fx) : 0,
      men = encoded.men ? utf8Bytes(encoded.men) : 0,
      total = utf8Bytes(encoded.text),
      other = Math.max(0, total - actors - fog - fx - men);
    return [actors, fog, fx, men, other];
  }
  let menu;
  function tick(json) {
    const input = JSON.parse(json),
      t0 = input.perf ? Date.now() : 0;
    // An out-of-band request while the local clock is stopped. Even peek
    // would drain joined soldiers and impacts from the next rendered frame.
    if (input.field) {
      if (!menu) menu = fieldMenu(b, ctl, MEM.BELIEF_LIFE);
      return JSON.stringify(menu(input.field));
    }
    if (!input.peek && !b.ended) {
      if (input.pl) ctl.step(input.pl, b.dt);
      b.step();
      feel.scan(b);
    }
    const t1 = input.perf ? Date.now() : 0;
    const data = frame(input);
    // The first look at a new battle: what the game needs to know about it (its map's size, who is who).
    if (input.peek)
      data.setup = {
        scenario: options.scenario,
        seed: options.seed,
        size: b.size,
        sides: units.map(u => u.side),
        // Each house (lab.js drawBuildingTops' roofs): centre, turn and the roof's half sizes, metres.
        houses: houses.map(f => [f.x, f.z, f.a || 0, f.hw + 0.45, f.hd + 0.45]),
        // climate.js's choices for this battle (the sky's passes in the game: fx.lua, the render's finish).
        climate:
          typeof BraidClimate !== 'undefined' && BraidClimate && BraidClimate.enabled
            ? Object.assign({ still: !!BraidClimate.still }, BraidClimate.options)
            : null,
        // What moves on the ground (water.lua).
        water: movingWater(),
        // Open ground for the tank range (tank_range.lua).
        range: tankRange(),
        crops: !b.terrain.scenery, // drawCrops keeps off the authored maps (crops.lua)
        // lab.js's warps (drawSpotted, drawBlastWarp): the game's screen pass draws them (views' w).
        warp: {
          max: MEM.WARP_MAX,
          rings: MEM.SPOT_RINGS,
          bulge: MEM.SPOT_BULGE,
          ripple: MEM.SPOT_RIPPLE,
          band: MEM.BLAST_BAND,
          last: MEM.BLAST_T,
          bend: MEM.BLAST_BEND
        }
      };
    if (!input.perf) return JSON.stringify(data);
    /* ?perf=1 (perf.lua): this tick's own ms in its runtime and exact packet value bytes. `ms` remains step,
       frame/views and full JSON; `sec` is [bytes: actors, fog, fx, men, other], then generation ms for core,
       non-fog views, fog and fx, plus the section profiler's own ms. The text measured excludes these fields. */
    const t2 = Date.now(),
      encoded = profiledJson(data),
      text = encoded.text,
      t3 = Date.now(),
      profileAt = Date.now(),
      bytes = sectionBytes(encoded),
      profileMs = Date.now() - profileAt,
      made = lastSections || { core: 0, views: 0, fog: 0, fx: 0 };
    return (
      text.slice(0, -1) +
      ',"ms":[' +
      [t1 - t0, t2 - t1, t3 - t2].join(',') +
      '],"sec":[' +
      JSON.stringify(bytes) +
      ',' +
      JSON.stringify([made.core, made.views, made.fog, made.fx, profileMs]) +
      ']}'
    );
  }
  tick.paint = paint;
  tick.blobs = blobs;
  return tick;
}

// Accumulate feedback between render packets. Defold owns the presentation clock.
// Presentation only. Both event rings are produced even with playback muted.
// Consume while observing too, so entering a body never replays an old burst.
// Only a bounded scalar crosses the bridge, never a source, direction or position.
function createBlastFeel() {
  let sound = 0,
    armor = 0;
  const grenade = [0.58, 24],
    charge = [0.82, 36],
    mortar = [1.1, 52],
    bomb = [1.5, 76];
  function pulse(m, e, [peak, extent]) {
    const q = Math.max(0, 1 - Math.hypot(m.x - e.x, m.z - e.z) / extent);
    return peak * q * q * (3 - 2 * q);
  }
  return (b, m) => {
    let value = 0;
    const cues = b.sounds,
      events = b.armor?.events;
    if (cues?.length) {
      for (let i = cues.length - 1; m && i >= 0 && cues[i].seq > sound; i--) {
        const e = cues[i];
        if (e.kind !== 'explosion') continue;
        const shape = e.frag
          ? grenade
          : e.demolition
            ? charge
            : e.mortar
              ? mortar
              : e.air === 'bombExplosion'
                ? bomb
                : null;
        if (shape) value += pulse(m, e, shape);
      }
      sound = cues[cues.length - 1].seq;
    }
    if (events?.length) {
      for (let i = events.length - 1; m && i >= 0 && events[i].n > armor; i--) {
        const e = events[i];
        if (e.kind === 'shell' && e.satchel) value += pulse(m, e, charge);
      }
      armor = events[events.length - 1].n;
    }
    return Math.min(1.5, value);
  };
}

function createFeel(enabled, viewer) {
  const scanBlast = enabled && createBlastFeel();
  let blast = 0;
  const feel = { b: null, seen: new WeakSet(), hitAt: null, marks: [] };
  const clock = { now: () => 0 };
  let who = -1,
    kicks = [];
  const kick = (shake, grey) => kicks.push([shake, grey]);
  return {
    scan(b) {
      if (b.rt.player !== who) {
        who = b.rt.player;
        feel.b = null;
        blast = 0;
      }
      if (scanBlast) blast = Math.min(1.5, blast + scanBlast(b, viewer()));
      BraidPlayerView.scanFeedback(b, feel, kick, clock);
    },
    take() {
      const m = feel.marks.map(mark => [mark.dx, mark.dz]);
      const k = kicks;
      feel.marks = [];
      kicks = [];
      if (blast > 0) {
        const b = blast;
        blast = 0;
        return { k, m, b };
      }
      return k.length || m.length ? { k, m } : null;
    }
  };
}
