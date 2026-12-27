/* Default baked-sprite renderer (?spriteAtlas=0 disables): rifleman, scout, sergeant, gunner and medic libraries from tools/sprite-baker, drawn
 * top-down and rotated to each man's heading. Presentation only: it reads render poses, never writes the
 * world. With it off, or for anything it has no sheet for (another role, a man down,
 * dragging, climbing a trench edge, a sheet not loaded yet), BraidSprites draws the procedural figure as
 * before. ?spriteAtlas=all uses the rifleman sheets for every role (a preview, until the other roles are baked).
 * Locomotion frames follow distance travelled (body.travel / the clip's stride), never wall time. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAtlas = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var search = (typeof location !== 'undefined' && location.search) || '',
    m = /[?&]spriteAtlas=(1|on|true|all)\b/i.exec(search),
    ON = !/[?&]spriteAtlas=(0|off|false)(&|$)/i.test(search),
    ALL_ROLES = !!(m && /all/i.test(m[1])),
    RIFLEMAN = 0,
    SCOUT = 2,
    /* The scout's own sheets (Ivan 2026-12-16: one playable unit per slice; tools/sprite-baker --role scout, the
       playable set). ?spriteScout=0: the scout as before (procedural; the rifleman's sheets under
       ?spriteAtlas=all). */
    SCOUT_ON = !/[?&]spriteScout=(0|false|off)(&|$)/i.test(search),
    SERGEANT = 3,
    /* The sergeant's own sheets (Ivan 2026-12-16, the next playable unit: tools/sprite-baker --role sergeant, the
       playable set, his Thompson / MP40). ?spriteSergeant=0: the sergeant as before. */
    SERGEANT_ON = !/[?&]spriteSergeant=(0|false|off)(&|$)/i.test(search),
    GUNNER = 1,
    /* The gunner's own sheets (Ivan 2026-12-16, the last playable unit: tools/sprite-baker --role gunner, the
       playable set, his M1919A6 / MG 42 with the bipod deployed prone as in the battle). ?spriteGunner=0: the
       gunner as before. */
    GUNNER_ON = !/[?&]spriteGunner=(0|false|off)(&|$)/i.test(search),
    MEDIC = 4,
    /* The medic's own sheets (Ivan 2026-12-16: the rifleman's mesh, his side's pistol, a hip satchel and a white
       cross on his helmet; tools/sprite-baker --role medic, the playable set plus his care poses). ?spriteMedic=0:
       the medic as before (procedural). */
    MEDIC_ON = !/[?&]spriteMedic=(0|false|off)(&|$)/i.test(search),
    /* turnStep (Ivan 2026-12-17): a man turning on the spot, not moving, stepped round with his feet still
       looked like he floated. Now, standing or crouched, he plays a slow side step toward the way he turns
       (walk-left / walk-right, crouch-walk-left / -right), its frames driven by the arc his feet cover
       (TURN_STEP_M per radian); prone he crawls in place. Only while he turns faster than TURN_MIN, held
       TURN_HOLD after, so a slow drift of his aim stays still. Presentation only. ?turnStep=0: as before. */
    TURN_STEP = !/[?&]turnStep=(0|false|off)(&|$)/i.test(search),
    TURN_MIN = 0.5, // rad/s
    TURN_HOLD = 0.2, // s
    TURN_STEP_M = 0.45, // m of stepping per radian turned
    /* medicDiagonals (Ivan 2026-12-17, Braid nit 1): the medic's diagonal walks and runs were copies of his
       straight pistol walk / run (the battle's pistol families are 4-way), so on a diagonal he slid with his legs
       pointing the wrong way and looked frozen. They are rebaked from the library's pistol arc takes (pistol up,
       the arc's yaw removed). ?medicDiagonals=0: the straight sheets on the diagonals, as before (the old
       diagonal files were byte-identical copies of those). */
    MEDIC_DIAG = !/[?&]medicDiagonals=(0|false|off)(&|$)/i.test(search),
    /* medicKneel (Ivan 2026-12-17: pistols only for medics): his stand / crouch changes in the pistol pose
       (the library's Pistol Stand To Kneel / Kneel To Stand), not the rifle's. ?medicKneel=0: the rifle ones. */
    MEDIC_KNEEL = !/[?&]medicKneel=(0|false|off)(&|$)/i.test(search),
    /* pistolStrafe (Ivan 2026-12-18, #905): the medic's strafes (walk, aim-walk and run, left and right) were the
       library's pistol strafe take, which turns him side-on to his travel, so from above he strafed angled. They
       are rebaked as one 3D pose: the rifle strafe's legs with the aimed pistol upper body (tools/sprite-baker
       library.js blends, battle/fbx-strafe-blend.js). ?pistolStrafe=0: the old sheets (pistol-strafe-*). */
    PISTOL_STRAFE = !/[?&]pistolStrafe=(0|false|off)(&|$)/i.test(search),
    /* medicSteps (Ivan 2026-12-23): his diagonals and everything crouched, rebaked the same way (rifle legs, pistol
       upper body). The diagonals were curved arc takes whose legs stepped the wrong way; crouched he was twisted
       behind a rifle he does not carry, his head 40 cm aside. ?medicSteps=0: the old sheets (old-*). */
    MEDIC_STEPS = !/[?&]medicSteps=(0|false|off)(&|$)/i.test(search),
    /* corpseHold (Ivan 2026-12-17, Braid nit 3): a death sheet loads the first time it is needed, and until it
       has, the dead man was drawn as the procedural figure (a flash of the old look at most deaths). Now he
       keeps the last baked frame he showed for up to HOLD_S while it loads. ?corpseHold=0: as before. */
    CORPSE_HOLD = !/[?&]corpseHold=(0|false|off)(&|$)/i.test(search),
    HOLD_S = 1.5,
    HOLD_FRESH = 0.5, // s: the held frame must be from his last moments on his feet
    PRESS_S = 1.9, // the Holding Down press, as long as its clip
    /* ?playerGait=0 restores the old controls, so the renderer goes back to its old reading too: the world's
       body.gait and body.steady (published for the played man) are ignored, and he is drawn from his speed
       and aim like everyone else (review #968, #969). */
    PLAYER_GAIT = !/[?&]playerGait=(0|false|off)(&|$)/i.test(search),
    // the procedural figure's floor (sprites.js FLOOR_PX): 1 px under trueSize (?trueSize=0: 11 px, an icon)
    MIN_PX = /[?&]trueSize=(0|false|off)(&|$)/i.test(search) ? 11 : 1;
  /* One book per baked role: its folder, atlas.json's cache tag (up by one with every export that changes it)
     and the atlas once loaded. The rifleman's book is the one every other role borrows under ?spriteAtlas=all. */
  var GL = typeof BraidGL !== 'undefined' && BraidGL.ON ? BraidGL : null; // ?webgl=1 (gl-layer.js, loaded first)
  var BOOKS = {
      rifleman: { name: 'rifleman', base: 'sprites/rifleman/', rev: 7, a: null, loading: false },
      scout: { name: 'scout', base: 'sprites/scout/', rev: 1, a: null, loading: false },
      sergeant: { name: 'sergeant', base: 'sprites/sergeant/', rev: 1, a: null, loading: false },
      gunner: { name: 'gunner', base: 'sprites/gunner/', rev: 1, a: null, loading: false },
      medic: { name: 'medic', base: 'sprites/medic/', rev: 5, a: null, loading: false }
    },
    atlas = null, // the rifleman's atlas (ready(), the gates)
    images = Object.create(null),
    deathPool = null;
  var FACTION = ['us', 'ge'];
  // Strafe sectors (tools/sprite-baker/library.js SECTOR), and the per-man sector kept for hysteresis.
  var SECTOR_NAME = { 1: 'fwd-right', 2: 'right', 3: 'back-right', 5: 'back-left', 6: 'left', 7: 'fwd-left' },
    HYST = (8 * Math.PI) / 180,
    sectors = Object.create(null);
  /* Why a living man was left to the procedural figure, counted (read by the gates: BraidAtlas.stats). */
  var stats = {
    drawn: 0,
    excluded: 0,
    noAtlas: 0,
    absent: 0,
    pending: 0,
    absentNames: {},
    excludedBy: {},
    fellBack: 0
  };

  function loadBook(bk) {
    if (bk.a || bk.loading) return;
    bk.loading = true;
    fetch(bk.base + 'atlas.json?v=' + bk.rev)
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (a) {
        bk.a = a;
        bk.done = true;
        if (bk === BOOKS.rifleman) atlas = a;
        if (a) preload(bk);
      })
      .catch(function () {
        bk.done = true;
        bk.a = null; // no atlas: the procedural figure stays
      });
  }
  function load() {
    if (!ON || typeof fetch === 'undefined') return;
    loadBook(BOOKS.rifleman);
    if (SCOUT_ON) loadBook(BOOKS.scout);
    if (SERGEANT_ON) loadBook(BOOKS.sergeant);
    if (GUNNER_ON) loadBook(BOOKS.gunner);
    if (MEDIC_ON) loadBook(BOOKS.medic);
  }
  // Whose sheets a living man is drawn from, or null (his role has none, or they are not loaded yet).
  function bookOf(body) {
    if (body.role === SCOUT && SCOUT_ON)
      return BOOKS.scout.a ? BOOKS.scout : ALL_ROLES && atlas ? BOOKS.rifleman : null;
    if (body.role === SERGEANT && SERGEANT_ON)
      return BOOKS.sergeant.a ? BOOKS.sergeant : ALL_ROLES && atlas ? BOOKS.rifleman : null;
    if (body.role === MEDIC) return MEDIC_ON && BOOKS.medic.a ? BOOKS.medic : null; // never the rifleman's
    if (body.role === GUNNER && GUNNER_ON)
      return BOOKS.gunner.a ? BOOKS.gunner : ALL_ROLES && atlas ? BOOKS.rifleman : null;
    return (ALL_ROLES || body.role === RIFLEMAN) && atlas ? BOOKS.rifleman : null;
  }
  function sheet(bk, fac, name) {
    var F = bk && bk.a && bk.a.factions[fac],
      c = F && F.clips[name];
    if (!c) return null;
    var key = bk.name + '/' + fac + '/' + name,
      im = images[key];
    // glLost (Kit on #1078): once the WebGL context is gone the KTX2 stand-ins cannot be drawn; the WebP is fetched.
    if (im && im.__glSheet && GL && !GL.useSheets()) im = images[key] = null;
    if (!im) {
      var url = bk.base + c.file + (c.rev > 1 ? '?v=' + c.rev : ''); // export.mjs: rev goes up when a sheet changes
      if (GL && GL.useSheets()) {
        // ?webgl=1: the sheet's KTX2 is loaded by gl-layer.js; the WebP is never fetched.
        var sw = 0,
          sh = 0;
        c.rects.forEach(function (r) {
          sw = Math.max(sw, r[0] + r[2]);
          sh = Math.max(sh, r[1] + r[3]);
        });
        im = images[key] = GL.sheet(url, sw, sh);
      } else {
        im = images[key] = new Image();
        im.decoding = 'async';
        im.src = url;
      }
    }
    // A KTX2 sheet is drawn only through the WebGL context, and once it has loaded.
    if (im.__glSheet) return GL.active() && GL.ready(im) ? { clip: c, img: im, px: bk.a.pxPerMetre } : null;
    return im.complete && im.naturalWidth ? { clip: c, img: im, px: bk.a.pxPerMetre } : null;
  }
  function frameOf(c, t) {
    var n = c.frames,
      k = Math.floor((t / c.duration) * n);
    return c.loop ? ((k % n) + n) % n : Math.max(0, Math.min(n - 1, k));
  }
  function wrap(a) {
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  /* Prone, the drawn body turns at most PRONE_TURN rad/s: setting off sideways, stopping from a turned crawl or
     going from a backward to a forward crawl, he comes round on the ground instead of in one frame. */
  var proneFacing = Object.create(null),
    PRONE_TURN = 4.5;
  function turnToward(from, want, elapsed) {
    var gap = wrap(want - from),
      max = PRONE_TURN * elapsed;
    return Math.abs(gap) <= max ? want : from + (gap > 0 ? max : -max);
  }
  function proneTurn(id, want, now) {
    var f = proneFacing[id];
    if (!f || now == null || f.at == null || now < f.at || now - f.at > 0.5) {
      proneFacing[id] = { a: want, at: now };
      return want;
    }
    if (now === f.at) return f.a;
    var a = turnToward(f.a, want, now - f.at);
    proneFacing[id] = { a: a, at: now };
    return a;
  }

  /* The played man standing up to sprint (mobile.js riseAt / riseDur): this stance change is drawn over the
     battle's own stand-up time, sped up, not the quick 0.3 / 0.65 s everyone else takes. Only the change the
     world made for that rise (taken within RISE_TAKE s of the request) counts, so a stale mark never slows a
     later one. */
  var RISE_TAKE = 0.3,
    RISE_HOLD = 0.25,
    RISE_SPLIT = 1.8 / 1.35 / (1.8 / 1.35 + 1.1 / 1.5); // prone to stand: the share spent getting to a crouch
  function riseOf(body) {
    return body.riseDur > 0 &&
      body.riseAt != null &&
      body.stance === 'stand' &&
      body.stanceAt >= body.riseAt - 1e-9 &&
      body.stanceAt <= body.riseAt + RISE_TAKE
      ? { dur: body.riseDur }
      : null;
  }

  /* Which clip and frame a living man shows. Null: leave him to the procedural figure. */
  /* turnStep: the turn baseline follows him only while he could step: any draw that does not sample it (moving,
     reloading, firing, a stance change, a roll, care) drops it, so a turn made then never steps him once that
     ends (Kit, #1051). */
  var turnSampled = false;
  // Cover the remaining 90% of the standing fire take in its original 0.24 s.
  // The longer crouched and prone takes share that recovery window. Only flash
  // itself lights the muzzle. A new shot restarts the pose, never the weapon.
  var RECOIL = 0.24;
  // Decimal battle timestamps can straddle an exact cell or action boundary.
  var EPS = 1e-9;
  function choose(body, now) {
    turnSampled = false;
    var ch = chooseNow(body, now);
    if (TURN_STEP && !turnSampled) delete turns[body.id];
    return ch;
  }
  function chooseNow(body, now) {
    /* The medic at work (world careActions: treatingAt, treatFrom), still: a short press on a man down first
       (Holding Down, as long as it lasts), then working on him (Working On Device); on a man on his feet he looks
       him over (Kneeling Inspecting). By time from when he began. */
    if (
      body.role === MEDIC &&
      body.treatingAt != null &&
      now != null &&
      now - body.treatingAt < 0.35 &&
      !body.moving
    ) {
      var since = Math.max(0, now - (body.treatFrom != null ? body.treatFrom : body.treatingAt));
      return {
        name: !body.treatingDowned ? 'treat-check' : since < PRESS_S ? 'treat-press' : 'treat',
        t: !body.treatingDowned || since < PRESS_S ? since : since - PRESS_S
      };
    }
    var eps = body.poseTick == null ? 0 : EPS,
      pivotAt = body.poseTick == null ? now : body.poseTick,
      stance = body.stance || 'stand',
      pre = stance === 'stand' ? '' : stance + '-';
    // Setting one down before him, on his knees: the world lays it there as the clip ends.
    if (body.toss && body.toss.place && now != null && bookOf(body) === BOOKS.rifleman)
      return body.toss.gone
        ? { name: 'crouch-idle', t: now }
        : { name: 'satchel-place', p: Math.min(0.9999, (now - body.toss.at) / 2) };
    /* Throwing a satchel charge (world.js tossing: body.toss): one throw from start to end, let go in the pictures
       when the world lets go (17/24 through standing, 12/24 crouched). Only the rifleman's book has it. */
    if (body.toss && now != null && bookOf(body) === BOOKS.rifleman)
      return {
        name: body.toss.low ? 'satchel-crouch-throw' : 'satchel-throw',
        p: Math.min(0.9999, ((now - body.toss.at) / 1.3) * (body.toss.low ? 12 / 24 : 17 / 24))
      };
    /* A rifle grenade (world.js lobbing: body.lob): he works the bolt on its blank, then it is on his muzzle while he
       aims, and he fires it. Walking with it on (the played man) he has his ordinary walk. */
    if (body.lob && !body.moving && stance !== 'prone' && now != null && bookOf(body) === BOOKS.rifleman) {
      var lob = body.lob,
        shot = lob.fired != null ? now - lob.fired : -1;
      if (shot >= 0) return { name: 'rifle-grenade-' + pre + 'fire', p: Math.min(0.9999, shot / 0.5) };
      if (now - lob.at < 1.6) return { name: pre + 'reload', p: Math.min(0.9999, (now - lob.at) / 1.6) };
      return { name: 'rifle-grenade-' + pre + 'aim', t: now };
    }
    /* The played man rolling prone (mobile.js proneRoll enabled: rollAt / rollDur / rollSide / rollHeading): the roll
       played by time from its start, facing the way he faced. The world carries his body along the roll, so
       the frame is drawn on his hips (hips: true), not on the clip's start point. */
    if (
      stance === 'prone' &&
      body.rollAt != null &&
      body.rollDur > 0 &&
      now != null &&
      now >= body.rollAt - eps &&
      now < body.rollAt + body.rollDur - eps
    )
      return {
        name: 'prone-roll-' + (body.rollSide === 'left' ? 'left' : 'right'),
        p: Math.max(0, (now - body.rollAt) / body.rollDur),
        face: body.rollHeading,
        hips: true
      };
    if (body.stanceFrom && body.stanceAt != null && body.stanceFrom !== stance && now != null) {
      var tname = body.stanceFrom + '-to-' + stance,
        rise = riseOf(body),
        dur = rise ? rise.dur : stance === 'prone' || body.stanceFrom === 'prone' ? 0.65 : 0.3,
        p = (now - body.stanceAt) / dur;
      if (p >= 1 - eps && p < 1) p = 1;
      if (p >= 0 && p < 1) return { name: tname, p: p, rise: !!rise };
      // Up, and the world has not set him off yet (a tick behind): the stand-up's last frame, not a flash of idle.
      if (rise && !body.moving && p >= 1 && (p - 1) * dur < RISE_HOLD)
        return { name: tname, p: 0.9999, rise: true };
      // Don't start a turn baseline halfway through a tick occupied by another
      // action. Its remaining yaw could otherwise trigger a spurious crawl.
      if (pivotAt < body.stanceAt + dur + (rise ? RISE_HOLD : 0) - eps) pivotAt = null;
    }
    if (!body.moving && !(body.reload > 0) && body.poseFiredAt > 0 && now != null) {
      var age = now - body.poseFiredAt;
      if (age >= 0 && age < RECOIL - EPS) return { name: pre + 'fire', p: 0.1 + (0.9 * age) / RECOIL };
      if (pivotAt < body.poseFiredAt + RECOIL - EPS) pivotAt = null;
    }
    if (TURN_STEP && !body.moving && pivotAt != null && !(body.reload > 0) && !(body.flash > 0)) {
      var tn = turnOf(body, pivotAt);
      if (tn)
        return stance === 'prone'
          ? { name: 'prone-crawl', travel: tn.travel }
          : { name: pre + 'walk-' + (tn.dir > 0 ? 'right' : 'left'), travel: tn.travel };
    }
    if (body.moving) {
      /* Which way he steps against the way his body faces (heading: the world turns him toward his aim when
         fighting, toward his way otherwise), in eight 45-degree sectors clockwise from forward. A sector is
         kept until he is 8 degrees past its edge, so a man walking on a sector boundary does not flicker
         between two sheets. */
      var v = Math.hypot(body.vx || 0, body.vz || 0),
        sec = 0;
      if (v > 0.05) {
        var rel = wrap(Math.atan2(body.vx, body.vz) - (body.heading || 0)),
          q = rel / (Math.PI / 4),
          prev = sectors[body.id];
        sec = ((Math.round(q) % 8) + 8) % 8;
        if (prev != null && prev !== sec) {
          var d = Math.abs(wrap(rel - (prev * Math.PI) / 4));
          if (d < Math.PI / 8 + HYST) sec = prev;
        }
        sectors[body.id] = sec;
      }
      /* The played man's gait comes from his input (world body.gait, playerGait), not from his speed, which
         wavers at the edges (terrain, stress, a blown sprint): one sheet for as long as he holds one gait. */
      var gait = PLAYER_GAIT ? body.gait : null,
        fam =
          stance === 'prone'
            ? sec >= 3 && sec <= 5
              ? 'prone-back'
              : 'prone-crawl'
            : stance === 'crouch'
              ? gait
                ? gait === 'sprint' || gait === 'blown'
                  ? 'crouch-run'
                  : 'crouch-walk'
                : v > 2.2
                  ? 'crouch-run'
                  : 'crouch-walk'
              : gait
                ? gait === 'sprint' && sec === 0
                  ? 'sprint'
                  : gait === 'walk'
                    ? 'walk'
                    : 'run'
                : v > 4.6 && sec === 0
                  ? 'sprint'
                  : v > 2.4
                    ? 'run'
                    : 'walk';
      /* The played man steadying his aim while he walks: the rifle shouldered over the walk (aim-walk sheets,
         the 3D battle's own aim-over-walk blend), in his sector. */
      if (PLAYER_GAIT && body.steady && stance !== 'prone' && (fam === 'walk' || fam === 'crouch-walk'))
        fam = stance === 'crouch' ? 'crouch-aim-walk' : 'aim-walk';
      var name =
        stance === 'prone' || fam === 'sprint'
          ? fam
          : sec === 0
            ? fam
            : sec === 4
              ? fam + '-back'
              : fam + '-' + SECTOR_NAME[sec];
      /* Prone there is no sideways crawl: moving to his side he crawls the way he goes, his body turned to it,
         so the sprite never slides sideways under a forward crawl. Backing off on a diagonal he crawls
         backward with his feet the way he goes. */
      var face = null;
      if (stance === 'prone' && v > 0.05 && sec !== 0 && sec !== 4)
        face = sec === 3 || sec === 5 ? Math.atan2(-body.vx, -body.vz) : Math.atan2(body.vx, body.vz);
      // Running at a tank with his charge (world.js satchelFor: he has one and is on his way).
      if (name === 'sprint' && body.satchels > 0 && body.satchelRun && bookOf(body) === BOOKS.rifleman)
        name = 'satchel-sprint';
      return { name: name, travel: body.travel || 0, face: face };
    }
    if (body.reload > 0) {
      if (body.poseTick == null) return { name: pre + 'reload', reload: body.reload };
      // world.fireBody restores a medic's weapon to null after using his sidearm.
      var weapon = body.weapon || (body.sidearm && body.sidearm.w),
        duration = weapon ? weapon.reloadTime : body.role === GUNNER ? 3.4 : 2.5;
      return { name: pre + 'reload', p: 1 - (body.reload - (now - body.poseTick)) / duration };
    }
    if (body.flash > 0) return { name: pre + 'fire', p: 0.1 };
    if (stance === 'prone') return { name: 'prone-idle', t: now || 0 };
    // The played man: his aim pose only while he steadies it (body.steady), his idle otherwise.
    if (PLAYER_GAIT && (body.steady === true || body.steady === false))
      return { name: body.steady ? pre + 'aim' : pre + 'idle', t: now || 0 };
    var aiming = body.aimHeading != null && Math.abs(wrap(body.aimHeading - (body.heading || 0))) < 0.6;
    return { name: aiming ? pre + 'aim' : pre + 'idle', t: now || 0 };
  }
  /* Commit turning speed and distance once per tick. Extra views show the arc
     since that anchor, without adding it again on a redraw or a shadow pass. */
  var turns = Object.create(null);
  function turnOf(body, now) {
    turnSampled = true;
    var f = body.aimHeading != null ? body.aimHeading : body.heading || 0,
      st = turns[body.id];
    if (!st || now < st.t || now - st.t > 1)
      st = turns[body.id] = { f: f, t: now, trav: 0, until: -1, dir: 1 };
    else if (now > st.t) {
      var d = wrap(f - st.f),
        w = d / (now - st.t);
      st.trav += Math.abs(d) * TURN_STEP_M;
      if (Math.abs(w) > TURN_MIN) {
        st.until = now + TURN_HOLD;
        st.dir = d > 0 ? 1 : -1;
      }
      st.f = f;
      st.t = now;
    }
    if (now >= st.until) return null;
    var arc = body.poseTick == null ? 0 : Math.abs(wrap(f - st.f)) * TURN_STEP_M;
    return { dir: st.dir, travel: st.trav + arc };
  }
  function pick(c, ch, sampled) {
    if (ch.travel != null) return Math.floor((ch.travel / (c.strideM || 1)) * c.frames) % c.frames;
    if (ch.p != null)
      return Math.max(0, Math.min(c.frames - 1, Math.floor(ch.p * c.frames + (sampled ? EPS : 0))));
    if (ch.reload != null) {
      // Reload counts down; show the clip over the reload's own length (2.5 s rifle cycle by default).
      var total = Math.max(ch.reload, 2.5);
      return frameOf(c, (1 - ch.reload / total) * c.duration);
    }
    return frameOf(c, ch.t);
  }
  function blit(ctx, s, k, x, y, scale, facing, mul, id, shadow, opacity) {
    var c = s.clip,
      r = c.rects[k],
      px = s.px,
      // Screen px per sheet px; never smaller than the procedural figure's floor (2.6 m wide).
      f = (Math.max(scale, MIN_PX / 2.6) / px) * mul,
      w = r[2] * f,
      root = c.root && c.root[k];
    if (ctx.painters && id != null && !s.half) {
      var dx = -w / 2,
        dy = -w / 2;
      if (root && !s.hips) {
        dx -= root[0] * f;
        dy -= root[1] * f;
      }
      if (
        ctx.painters.soldier(
          ctx,
          id,
          shadow,
          s.img,
          r,
          x,
          y,
          w,
          facing,
          dx,
          dy,
          ctx.alpha * (opacity == null ? 1 : opacity)
        )
      )
        return;
    }
    // A KTX2 stand-in is drawn only through the WebGL context (a held frame from before a lost context is not).
    if (!s.img || (s.img.__glSheet && !ctx.braidGL)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facing);
    if (root && !s.hips) ctx.translate(-root[0] * f, -root[1] * f);
    if (s.half) ctx.drawImage(s.img, r[0] / 2, r[1] / 2, r[2] / 2, r[3] / 2, -w / 2, -w / 2, w, w);
    else ctx.drawImage(s.img, r[0], r[1], r[2], r[3], -w / 2, -w / 2, w, w);
    ctx.restore();
  }
  function usable(body) {
    // The medic has his own sheets now (Ivan 2026-12-16); with ?spriteMedic=0 he is procedural, as before.
    return ON && !!FACTION[body.side] && !!bookOf(body);
  }

  /* Stance changes the library has no single clip for go through crouch: the first half of the change plays
     the move to crouch, the second the move on (stand <-> prone). */
  var CHAIN = {
    'stand-to-prone': ['stand-to-crouch', 'crouch-to-prone'],
    'prone-to-stand': ['prone-to-crouch', 'crouch-to-stand']
  };
  function resolve(fac, ch) {
    var parts = CHAIN[ch.name];
    if (!parts) return { name: ch.name, ch: ch };
    // A stand-up to sprint splits the time as the battle's two clips do; any other change half and half.
    var cut = ch.rise ? RISE_SPLIT : 0.5,
      second = ch.p >= cut;
    return {
      name: parts[second ? 1 : 0],
      ch: { name: parts[second ? 1 : 0], p: second ? (ch.p - cut) / (1 - cut) : ch.p / cut }
    };
  }
  /* Climbing a trench edge (body.climb, 0.6 s in, 1.0 s out): he goes over in a crouch (prone stays prone),
     and grows or shrinks between the trench scale and full size, as the procedural figure does. */
  var TRENCH = 0.9;
  /* On-screen size (Ivan 2026-12-15, #905 7738715061): the baked man is drawn at the procedural figure's
     visible size, not at true metres. Measured at the same scale, stance, facing and unit (tools: body
     pixels after a 6 cm opening, so the rifle barrel does not count; US and GE averaged), the procedural body
     covers 1.53x the baked one's linear size standing, 1.22x crouched and 1.14x prone. ?atlasTrue=1 draws true
     metres for comparison. Pivot, root offset, shadow and muzzle all scale with it; collision and the
     selection ring are untouched. */
  var SIZE = /[?&]atlasTrue=1\b/.test(search)
    ? { stand: 1, crouch: 1, prone: 1 }
    : { stand: 1.53, crouch: 1.22, prone: 1.14 };
  function sizeOf(stance) {
    return SIZE[stance] || SIZE.stand;
  }
  function climbOf(body, now) {
    var c = body.climb;
    if (!c || now == null || now >= c.until || now < c.from) return null;
    var p = (now - c.from) / (c.until - c.from),
      sn = Math.sin(Math.PI * p);
    return c.dir === 'out' ? { mul: TRENCH + (1 - TRENCH) * p + 0.05 * sn } : { mul: 1 - (1 - TRENCH) * p };
  }

  var last = Object.create(null), // body id -> the last baked frame drawn for him
    tinted = Object.create(null); // sheet key -> its dark silhouette (shadow), built once per sheet
  var SHADOW_MODE = /[?&]atlasShadow=contact\b/i.test(search) ? 'contact' : 'silhouette';
  var SH = {
    // Offset toward the low sun (screen right and down, as the procedural shadow) in metres, and alpha.
    stand: { off: 0.34, a: 0.34 },
    crouch: { off: 0.21, a: 0.36 },
    prone: { off: 0.07, a: 0.42 }
  };

  /* The medic's own takes: diagonals (straight sheets with medicDiagonals off), pistol kneel changes and the
     old pistol strafes (pistolStrafe off; the old run strafe was the walk one, the battle's pistol families share
     the take). */
  var DIAG = /^((?:aim-)?walk|run)-(fwd|back)-(left|right)$/,
    STRAFE = /^(?:(aim-)?walk|run)-(left|right)$/,
    STEPS = /^(?:(?:aim-)?walk|run)-(?:fwd|back)-|^crouch-(?:walk|aim-walk|run)(?:-|$)/;
  function medicDiag(body, r) {
    if (body.role !== MEDIC) return r;
    var d = DIAG.exec(r.name);
    if (d && !MEDIC_DIAG) return { name: d[1] + (d[2] === 'back' ? '-back' : ''), ch: r.ch };
    var st = !PISTOL_STRAFE && STRAFE.exec(r.name);
    if (st) return { name: 'pistol-strafe-' + (st[1] || '') + 'walk-' + st[2], ch: r.ch };
    if (!MEDIC_STEPS && STEPS.test(r.name)) return { name: 'old-' + r.name, ch: r.ch };
    if (MEDIC_KNEEL && (r.name === 'stand-to-crouch' || r.name === 'crouch-to-stand'))
      return { name: 'pistol-' + r.name, ch: r.ch };
    return r;
  }
  /* A man at a machine gun in its nest (nests.js: body.gun): his side's gunner or assistant, whatever his own role, as
     big as the nest and the gun are drawn so that his hands are on it. Null until he has got down to it, or while the
     sheet loads. */
  var GUN_SIZE = 1.14,
    GUN_DOWN = 0.35; // s
  function gunFrame(body, now) {
    var g = body.gun;
    if (!g || now == null || now - g.at < GUN_DOWN || !atlas) return null;
    var name =
        g.role === 'gunner'
          ? now - g.firedAt < 0.35
            ? 'gun-fire'
            : 'gun-hold'
          : g.feeding
            ? 'gun-feed'
            : 'gun-wait',
      s = sheet(BOOKS.rifleman, FACTION[body.side], name);
    return (
      s && {
        s: s,
        book: BOOKS.rifleman,
        k: frameOf(s.clip, now),
        facing: body.heading || 0,
        mul: GUN_SIZE,
        size: GUN_SIZE,
        stance: 'prone',
        at: now
      }
    );
  }
  /* What a living man shows now: a ready sheet and frame, or null (leave him to the procedural figure). */
  function frameFor(body, now) {
    var manned = gunFrame(body, now);
    if (manned) return (last[body.id] = manned);
    var fac = FACTION[body.side],
      cl = climbOf(body, now),
      b = cl
        ? Object.assign({}, body, { stance: body.stance === 'prone' ? 'prone' : 'crouch', stanceFrom: null })
        : body,
      ch = choose(b, now),
      r = medicDiag(body, resolve(fac, ch)),
      bk = bookOf(body),
      s = sheet(bk, fac, r.name),
      mul = (body.build || 1) * (cl ? cl.mul : body.inTrench ? TRENCH : 1),
      base = mul,
      facing = !body.moving && body.aimHeading != null ? body.aimHeading : body.heading || 0,
      F = bk.a.factions[fac];
    if (ch && ch.face != null) facing = ch.face;
    if (/^prone-/.test(r.name)) {
      // Only commit the turn at tick time. Extra views and shadow passes may
      // sample the arc, but must never advance its state for the next sample.
      var tick = body.poseTick == null ? now : body.poseTick,
        anchor = proneTurn(body.id, facing, tick);
      facing = now > tick ? turnToward(anchor, facing, now - tick) : anchor;
    } else if (proneFacing[body.id]) delete proneFacing[body.id];
    if (!F.clips[r.name]) {
      stats.absent++;
      stats.absentNames[r.name] = (stats.absentNames[r.name] || 0) + 1;
    }
    if (s) {
      /* The shadow follows the pose: during a stance change, the stance he is nearer to. */
      var tm = /^(?:pistol-)?(\w+)-to-(\w+)$/.exec(r.name),
        st0 = tm ? (r.ch.p < 0.5 ? tm[1] : tm[2]) : b.stance || 'stand';
      var size = tm
        ? sizeOf(tm[1]) + (sizeOf(tm[2]) - sizeOf(tm[1])) * Math.max(0, Math.min(1, r.ch.p))
        : sizeOf(b.stance || 'stand');
      if (ch.hips) s.hips = true;
      var out = {
        s: s,
        book: bk,
        k: pick(s.clip, r.ch, body.poseTick != null),
        facing: facing,
        mul: base * size,
        size: size,
        stance: st0,
        at: now || 0
      };
      last[body.id] = out;
      return out;
    }
    /* Not ready (still loading, or a clip not in the library): his stance's idle if that is ready, else the last
       baked frame he showed, turned to his heading now. Never a flash of the procedural figure in between. */
    stats.pending++;
    var st = b.stance || 'stand',
      idle = sheet(bk, fac, st === 'stand' ? 'idle' : st + '-idle');
    if (idle)
      return { s: idle, book: bk, k: 0, facing: facing, mul: base * sizeOf(st), stance: st, held: true };
    var l = last[body.id];
    // The held frame keeps its stance size, but takes his build, trench and climb scale as they are now.
    if (l)
      return {
        s: l.s,
        book: l.book,
        k: l.k,
        facing: facing,
        mul: base * l.size,
        size: l.size,
        stance: l.stance,
        held: true
      };
    stats.fellBack++; // nothing baked ready for him yet: the procedural figure, this frame only
    return null;
  }
  /* The shadow is his own frame, darkened: built once per sheet at half resolution (a shadow is soft) and
     kept as an ImageBitmap where the browser has one, which draws as fast as a sheet. */
  function silhouette(s) {
    if (s.img.__glSheet) return { img: null }; // a KTX2 stand-in has no pixels here (blit draws nothing)
    var key = s.img.src,
      t = tinted[key];
    if (t) return t;
    var c = document.createElement('canvas');
    c.width = Math.ceil(s.img.naturalWidth / 2);
    c.height = Math.ceil(s.img.naturalHeight / 2);
    var g = c.getContext('2d');
    g.drawImage(s.img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#080d08';
    g.fillRect(0, 0, c.width, c.height);
    t = tinted[key] = { img: c };
    if (typeof createImageBitmap === 'function')
      createImageBitmap(c).then(function (bm) {
        t.img = bm;
      });
    return t;
  }
  /* His muzzle flash at the baked rifle's muzzle (the sheet records it per frame), in the procedural flash's
     colour and size. */
  function flash(ctx, fr, x, y, scale) {
    var c = fr.s.clip,
      m = c.muzzle && c.muzzle[fr.k];
    if (!m) return;
    var f = (Math.max(scale, MIN_PX / 2.6) / fr.s.px) * fr.mul,
      root = (c.root && c.root[fr.k]) || [0, 0],
      u = Math.max(scale, MIN_PX / 2.6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(fr.facing);
    ctx.translate((m[0] - root[0]) * f, (m[1] - root[1]) * f);
    ctx.fillStyle = '#ffe6a1';
    ctx.beginPath();
    ctx.moveTo(-0.07 * u, 0);
    ctx.lineTo(0, -0.42 * u);
    ctx.lineTo(0.07 * u, 0);
    ctx.fill();
    ctx.restore();
  }
  function drawShadow(ctx, fr, x, y, scale, solid, over, id) {
    var sh = over || SH[fr.stance] || SH.stand,
      u = Math.max(scale, MIN_PX / 2.6),
      off = sh.off * u * fr.mul;
    if (ctx.painters && id != null && SHADOW_MODE !== 'contact') {
      blit(ctx, fr.s, fr.k, x + off * 0.8, y + off, scale, fr.facing, fr.mul, id, true, solid ? 1 : sh.a);
      return;
    }
    ctx.save();
    if (!solid) ctx.globalAlpha *= sh.a;
    if (SHADOW_MODE === 'contact') {
      // A small contact shadow at his feet; prone it lies along his body.
      ctx.translate(x + off * 0.4, y + off * 0.5);
      ctx.rotate(fr.stance === 'prone' ? fr.facing : 0);
      ctx.fillStyle = '#080d08';
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        u * (fr.stance === 'prone' ? 0.3 : 0.36) * fr.mul,
        u * (fr.stance === 'prone' ? 0.8 : 0.26) * fr.mul,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else if (ctx.braidGL) {
      // ?webgl=1: his own frame tinted near-black on the GPU (no silhouette canvas, no WebP pixels).
      ctx.braidTint('#080d08');
      blit(ctx, fr.s, fr.k, x + off * 0.8, y + off, scale, fr.facing, fr.mul);
    } else
      blit(
        ctx,
        { clip: fr.s.clip, img: silhouette(fr.s).img, half: true, hips: fr.s.hips, px: fr.s.px },
        fr.k,
        x + off * 0.8,
        y + off,
        scale,
        fr.facing,
        fr.mul
      );
    ctx.restore();
  }

  /* A living man, both layers ('shadow', 'body', or both when layer is unset). True when the atlas drew him
     (the procedural figure, shadow included, must then stay off); false leaves him to BraidSprites. */
  function figure(ctx, body, x, y, scale, now, layer, solid) {
    if (!ON) return false;
    if (!atlas && !BOOKS.scout.a && !BOOKS.sergeant.a && !BOOKS.gunner.a && !BOOKS.medic.a) {
      stats.noAtlas++;
      return false;
    }
    if (!usable(body) || body.downed || body.dragging) {
      var why = !usable(body) ? 'role' : body.downed ? 'downed' : 'dragging';
      stats.excluded++;
      stats.excludedBy[why] = (stats.excludedBy[why] || 0) + 1;
      return false;
    }
    var fr = frameFor(body, now);
    if (!fr) return false;
    if (layer !== 'body') drawShadow(ctx, fr, x, y, scale, solid, null, body.id);
    if (layer !== 'shadow') {
      blit(ctx, fr.s, fr.k, x, y, scale, fr.facing, fr.mul, body.id, false);
      if (body.flash > 0) flash(ctx, fr, x, y, scale);
      stats.drawn++;
    }
    return true;
  }
  function preload(bk) {
    var core = coreNames();
    FACTION.forEach(function (f) {
      core.forEach(function (n) {
        sheet(bk, f, n);
      });
    });
  }
  /* preloadBar (Ivan 2026-12-20): the sheets lab.js loads, and uploads to the GPU, before a battle runs, one
     per file, most likely first. o.want: men per 'book/side' in this battle (only those are listed, each side's
     roles taking turns by how many men they have); o.core adds the core poses, o.all every clip. Null while a
     book still loads. */
  function warmList(o) {
    o = o || {};
    var out = [],
      seen = Object.create(null),
      core = coreNames(),
      buckets = [];
    for (var k in BOOKS) if (BOOKS[k].loading && !BOOKS[k].done) return null;
    for (k in BOOKS) {
      var bk = BOOKS[k];
      if (!bk.a) continue;
      FACTION.forEach(function (f) {
        var F = bk.a.factions[f],
          w = o.want ? o.want[bk.name + '/' + f] || 0 : 1;
        if (!F || !w) return;
        var list = [];
        Object.keys(F.clips).forEach(function (n) {
          var death = n.indexOf('death-') === 0;
          if (!o.all && !death && !(o.core && core.indexOf(n) >= 0)) return;
          sheet(bk, f, n);
          var im = images[bk.name + '/' + f + '/' + n];
          if (im) list.push(im);
        });
        if (list.length) buckets.push({ w: w, list: list, i: 0 });
      });
    }
    for (;;) {
      var best = null;
      buckets.forEach(function (b) {
        if (b.i < b.list.length && (!best || b.i / b.w < best.i / best.w)) best = b;
      });
      if (!best) break;
      var im = best.list[best.i++];
      if (seen[im.src]) continue;
      seen[im.src] = true;
      out.push(im);
    }
    return out;
  }
  function coreNames() {
    // The poses every man reaches in the first seconds: on the screen before he needs them.
    var core = [
      'idle',
      'aim',
      'walk',
      'run',
      'sprint',
      'walk-back',
      'crouch-idle',
      'crouch-aim',
      'crouch-walk',
      'crouch-run',
      'prone-idle',
      'prone-crawl',
      'stand-to-crouch',
      'crouch-to-stand',
      'crouch-to-prone',
      'prone-to-crouch',
      'reload',
      'crouch-reload',
      'prone-reload',
      'fire',
      'crouch-fire',
      'prone-fire'
    ];
    // proneRoll enabled (mobile.js): the two rolls too, so the first press never waits for its sheet.
    if (!/[?&]proneRoll=(0|off|false)(&|$)/i.test(search)) core.push('prone-roll-left', 'prone-roll-right');
    return core;
  }

  /* The dead: a death clip played once from his death, then its last frame. Deaths whose clip carries him
     more than 1.3 m are left out, and with no room to fall (fallRoom 0) he gets the one that moves least. */
  function deaths(bk, fac, stance) {
    if (!deathPool) deathPool = {};
    var key = bk.name + fac + stance;
    if (deathPool[key]) return deathPool[key];
    var F = bk.a.factions[fac],
      out = [];
    Object.keys(F.clips).forEach(function (n) {
      var c = F.clips[n];
      if (n.indexOf('death-') !== 0 || c.stance !== stance) return;
      var r = c.root && c.root[c.frames - 1],
        d = r ? Math.hypot(r[0], r[1]) / bk.a.pxPerMetre : 0;
      if (d <= 1.3) out.push({ name: n, d: d });
    });
    out.sort(function (a, b) {
      return a.d - b.d || (a.name < b.name ? -1 : 1);
    });
    return (deathPool[key] = out);
  }
  /* The shadow of the dead (Ivan 2026-12-16, #905 7783799828): his own death frame, darkened, at the same
     facing, size and anchor as the body, as the living cast. Its sun offset and strength go smoothly from his
     stance when he was hit to lying down over the clip, so it never jumps, and holds once he has settled.
     ?atlasCorpseShadow=0 leaves the dead the procedural shadow, as before. */
  var CORPSE_SHADOW = !/[?&]atlasCorpseShadow=(0|off|false)(&|$)/i.test(search);
  function corpseFrame(body, now) {
    if (!usable(body)) return null;
    var fac = FACTION[body.side],
      bk = bookOf(body),
      was = body.deathStance || 'stand',
      pool = deaths(bk, fac, was);
    if (!pool.length && was !== 'stand') pool = deaths(bk, fac, 'stand');
    if (!pool.length) return null;
    var pickD =
        body.fallRoom === 0 ? pool[0] : pool[Math.floor((body.look || 0) * pool.length) % pool.length],
      s = sheet(bk, fac, pickD.name);
    var age = Math.max(0, (now || 0) - (body.diedAt || 0));
    if (!s) {
      // corpseHold: his last baked frame while his death sheet loads (it was requested just now).
      /* Only a frame drawn as he was hit: a man who went down first lay drawn by other painters since, and
         his last baked frame is the standing man before that (Kit, #1050). */
      var l = CORPSE_HOLD && last[body.id];
      if (
        !l ||
        age > HOLD_S ||
        (body.diedAt || 0) - (l.at || 0) > HOLD_FRESH ||
        (body.downedAt != null && body.downedAt >= (l.at || 0)) // down since that frame, however briefly
      )
        return null;
      return {
        s: l.s,
        book: l.book,
        k: l.k,
        facing: body.heading || 0,
        mul: l.mul,
        was: SH[was] ? was : 'stand',
        p: 0,
        stance: was
      };
    }
    var p = Math.max(0, Math.min(1, age / (s.clip.duration || 1)));
    return {
      s: s,
      book: bk,
      k: frameOf(s.clip, age),
      facing: body.heading || 0,
      mul: (body.build || 1) * (body.inTrench ? 0.9 : 1) * sizeOf('prone'),
      was: SH[was] ? was : 'stand',
      p: p * p * (3 - 2 * p),
      stance: p < 0.5 ? was : 'prone'
    };
  }
  function drawCorpse(ctx, body, x, y, scale, now, layer, solid) {
    load();
    if (layer === 'shadow') {
      if (!CORPSE_SHADOW) return false;
      var cf = corpseFrame(body, now);
      if (!cf) return false;
      var a = SH[cf.was],
        z = SH.prone;
      drawShadow(
        ctx,
        cf,
        x,
        y,
        scale,
        solid,
        {
          off: a.off + (z.off - a.off) * cf.p,
          a: a.a + (z.a - a.a) * cf.p
        },
        body.id
      );
      return true;
    }
    // The body: the same frame, facing, size and anchor its shadow was drawn with.
    var fr = corpseFrame(body, now);
    if (!fr) return false;
    blit(ctx, fr.s, fr.k, x, y, scale, fr.facing, fr.mul, body.id, false);
    return true;
  }

  load(); // fetch the atlas as soon as the page loads, not at the first man drawn

  return {
    on: ON,
    stats: stats,
    /* Read-only, for gates: the sheet name a living man would show now (no draw, no load). */
    clipFor: function (body, now) {
      return atlas ? resolve(FACTION[body.side], choose(body, now)).name : null;
    },
    /* Read-only, for the Defold client (tools/defold, #1087), which draws the frames itself: what figure() and
       drawCorpse() would draw now, without drawing. book/file name the sheet, k its frame, facing and mul as
       blit() takes them, root the frame's root offset in sheet px (null when drawn on the hips), px the sheet's
       px per metre, stance the shadow's stance. Null where they would leave him to the procedural figure. */
    frame: function (body, now) {
      if (!ON || !usable(body) || body.downed || body.dragging) return null;
      var fr = frameFor(body, now);
      if (!fr) return null;
      var c = fr.s.clip;
      return {
        book: fr.book.name,
        file: c.file,
        k: fr.k,
        facing: fr.facing,
        mul: fr.mul,
        px: fr.s.px,
        root: !fr.s.hips && c.root ? c.root[fr.k] || null : null,
        muzzle: c.muzzle ? c.muzzle[fr.k] || null : null,
        stance: fr.stance
      };
    },
    corpse: function (body, now) {
      var fr = ON && corpseFrame(body, now);
      if (!fr) return null;
      var c = fr.s.clip;
      return {
        book: fr.book.name,
        file: c.file,
        k: fr.k,
        facing: fr.facing,
        mul: fr.mul,
        px: fr.s.px,
        root: c.root ? c.root[fr.k] || null : null,
        was: fr.was,
        p: fr.p
      };
    },
    /* The Defold client has no fetch: it hands over each role's atlas.json (all of them before the first frame). */
    adopt: function (name, a) {
      var bk = BOOKS[name];
      if (!bk) return;
      bk.a = a;
      bk.done = true;
      bk.loading = false;
      if (bk === BOOKS.rifleman) atlas = a;
    },
    coreNames: coreNames,
    load: load,
    warmList: warmList,
    figure: figure,
    drawCorpse: drawCorpse,
    ready: function () {
      return !!atlas;
    }
  };
});
