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
    blasts = -1;
  const indexOf = new Map(units.map((u, i) => [u, i + 1]));
  /* The battle's impacts on the ground, in order, for the game to pass to the painter's own copy of the
     battle (paint below): terrain.impact is deterministic, so replaying them gives the same ruins. */
  const impacts = [],
    impact = b.terrain.impact;
  b.terrain.impact = function (x, z, time) {
    impacts.push([x, z, time]);
    return impact.apply(this, arguments);
  };

  // lab.js player view constants (perception's numbers).
  const FOCUS_COS = Math.cos((80 * Math.PI) / 180), // playerCone: his cone is 160 degrees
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
  function sees(m, x, z, stance) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < 0.5) return true;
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
    return Math.hypot(o.x - m.x, o.z - m.z) < FRIEND_HEARD || sees(m, o.x, o.z, o.stance);
  }
  function knows(m, o) {
    if (o === m) return true;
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
  function seesEffect(m, fx) {
    if (fx.kind === 'shot') {
      const sh = b.bodies[fx.from];
      if (!sh) return false;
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
     settle 0-1 (-1 living), muzzle x, muzzle y (sheet px, only while his muzzle flashes)]. */
  const sheetIndex = new Map((SHEETS || []).map((k, i) => [k, i + 1])),
    STANCE = { stand: 0, crouch: 1, prone: 2 };
  function draw(entry, fr, corpse, out) {
    if (!fr) return out.push(entry.concat([0, 0, 0, 1, 0, 0, 0, -1, null, null]));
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
        mz ? mz[1] : null
      ])
    );
  }
  /* The Lab draws a man down (or dragged) with its procedural figure, which has no baked sheet: here he lies
     as his own baked prone idle, still, at the size and facing atlas.js gives a prone man. */
  function lyingFrame(ps) {
    return BraidAtlas.frame(
      Object.assign({}, ps, {
        downed: false,
        dragging: false,
        stance: 'prone',
        stanceFrom: null,
        moving: false,
        reload: 0,
        flash: 0,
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
  let fogLists = null;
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
    return { v, p, t, d };
  }
  /* One render moment: the draw list (m) and, while he is played, the camera on him (c: x, z, his drawn
     facing, which points up the screen, and his heading, where his focus cone points). */
  function view(alpha, known, withFog) {
    const out = [];
    for (const i of b.order) {
      const u = b.bodies[i];
      if (known && !known.has(u)) continue;
      const n = indexOf.get(u);
      if (!u.alive) draw([n, 0, u.x, u.z], BraidAtlas.corpse(u, b.time), true, out);
      else {
        const ps = BraidPresentation.pose(u, alpha),
          lying = u.downed || u.dragging,
          fr = lying ? lyingFrame(ps) : BraidAtlas.frame(ps, b.time);
        if (fr && !(ps.flash > 0)) fr.muzzle = null;
        draw([n, lying ? 1 : 2, ps.x, ps.z], fr, false, out);
      }
    }
    const m = viewer();
    let c = null;
    if (m) {
      const ps = BraidPresentation.pose(m, alpha);
      c = [ps.x, ps.z, !m.moving && ps.aimHeading != null ? ps.aimHeading : ps.heading || 0, ps.heading || 0];
    }
    return { m: out, c, f: m && withFog ? fogShade(m, c[0], c[1], withFog) : null };
  }

  function frame(input) {
    const m = viewer(),
      played = rt.player >= 0 ? b.bodies[rt.ext[rt.player]] : null;
    let known = null;
    if (m) {
      known = new Set();
      for (const i of b.order) if (knows(m, b.bodies[i])) known.add(b.bodies[i]);
    }
    const damage = b.terrain.damage;
    const effects = [];
    for (const e of b.effects) {
      if (m && !seesEffect(m, e)) continue;
      if (e.kind === 'shot') effects.push([1, e.x, e.z, e.tx, e.tz]);
      if (e.kind === 'explosion') effects.push([2, e.x, e.z, e.life, e.r]);
    }
    for (const g of b.grenades) effects.push([3, g.x, g.z, g.h]);
    for (const s of b.smokes) effects.push([4, s.x, s.z, s.r, s.life]);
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
      effects,
      objectives: b.objectives.map(o => [o.id, o.x, o.z, o.owner]),
      men: units.map(u =>
        !known || known.has(u)
          ? [
              u.x,
              u.z,
              u.heading,
              u.stance,
              u.moving ? u.gait || 'walk' : '',
              u.travel || 0,
              u.alive ? (u.downed ? 1 : 2) : 0,
              u.reload > 0,
              u.flash > 0,
              u.hp,
              u.ammo
            ]
          : false
      )
    };
    if (impacts.length) data.impacts = impacts.splice(0);
    if (revision !== damage.revision || blasts !== b.stats.explosions) {
      blasts = b.stats.explosions;
      revision = damage.revision;
      data.scars = damage.scars.map(s => [s.x, s.z, s.a, s.size, s.broken]);
      data.ruins = b.covers
        .filter(f => f.type === 'building' && f.collapsed)
        .map(f => [f.x, f.z, f.a || 0, f.hw, f.hd]);
    }
    if (played) {
      const weapon = played.weapon || played.sidearm,
        pv = ctl.view(),
        st = ctl.state();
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
          kind: weapon && !played.sidearm ? weapon.kind : played.sidearm ? 'pistol' : 'rifle'
        };
    }
    const t = ctl.toast();
    if (t) data.toast = t;
    if (input.views > 0) {
      data.views = [];
      // The fog shade (input.fog: how far the screen reaches from his eye, metres) at the middle and last
      // moments; the game draws the nearer one (lab.js draws it from his eye every frame).
      for (let k = 0; k <= input.views; k++)
        data.views.push(
          view(k / input.views, known, (k === input.views || 2 * k === input.views) && input.fog)
        );
    }
    return data;
  }
  /* The ground, painted by the Lab's own painter (terrain-art.js tiles(): its overview and paintTile),
     for the game's tile cache. q: {layer: 'ground' or 'over', and either overview: px a metre, or L (px a
     metre, a power of two), tx, tz (the 512 px tile's column and row from the map's lower left)}; or
     impacts: the battle's impacts since the last (frame.impacts), replayed first. Natively the pixels go to
     braid_ext (canvas_ext.cpp) and this returns their size ({w, h}); in the browser, a PNG data URL.
     Returns '' while the Normandy sheets are still loading, and '{}' for impacts alone. */
  const TILE = 512;
  function paint(json) {
    const q = JSON.parse(json),
      Art = globalThis.BraidTerrainArt,
      T = b.terrain,
      size = T.size;
    if (q.impacts) for (const i of q.impacts) T.impact(i[0], i[1], i[2]);
    if (!q.overview && !q.L) return '{}';
    if (!Art || !Art.furnished || !__host.ready()) return '';
    const c = document.createElement('canvas');
    let xy, L, region;
    if (q.overview) {
      L = q.overview;
      c.width = c.height = Math.ceil(size * L);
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
    Art.paintRegion(
      c.getContext('2d'),
      xy,
      L,
      region,
      T.features,
      T.roads,
      c.width,
      c.height,
      q.layer,
      T.scenery
    );
    if (typeof __cv !== 'undefined') {
      __cv.output(c.__id);
      c.release();
      return JSON.stringify({ w: c.width, h: c.height });
    }
    return c.toDataURL('image/png');
  }
  function tick(json) {
    const input = JSON.parse(json);
    if (!input.peek && !b.ended) {
      if (input.pl) ctl.step(input.pl, b.dt);
      b.step();
    }
    return JSON.stringify(frame(input));
  }
  tick.paint = paint;
  return tick;
}
