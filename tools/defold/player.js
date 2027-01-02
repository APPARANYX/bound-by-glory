/* The played man's controls in the Defold client: braid/mobile.js stepPlayer (desktop keys and mouse, and the
   Xbox pad) ported for one input frame a tick, with the Lab's player calls (lab.js controls.possess, next,
   release, casualtyNear, playerInput, viewAhead) on this battle. The world executes his intent exactly as in
   the Lab (Runtime.playerInput); BraidRunGesture is the Lab's own module. Read mobile.js for the reasons
   behind each rule: this keeps its rules and numbers, and drops only what has no meaning here (DOM, rumble,
   drawers, the map camera's zoom). Input (one frame, Lua builds it): edges exit, next, skip, prone, crouch,
   rollLeft, rollRight, selector, swap (right mouse), grenade, care; reach (wheel or D-pad steps); aiming, aimIn, firing; mx, mz
   (-1..1); turnRate (stick, -1..1); turn (radians from the mouse); rx, rz (right stick); range (metres from
   the mouse); run: [[ms, 1 press | 0 release], ...] in order; now (ms, the game's clock); pad (a pad is in use). */
function createPlayer(b) {
  const PLAYER_GAIT = true,
    PRONE_ROLL = true,
    ELEV_WHEEL = true,
    PAD_ELEV = true,
    RISE_RATE = 1.5,
    RISE = { crouch: 1.1 / 1.5 / RISE_RATE, prone: (1.8 / 1.35 + 1.1 / 1.5) / RISE_RATE },
    ROLL = {
      right: {
        dur: 1,
        lat: [
          0.01, 0.02, 0.04, 0.09, 0.17, 0.26, 0.35, 0.42, 0.48, 0.52, 0.57, 0.62, 0.68, 0.74, 0.82, 0.89,
          0.96, 1.01, 1.03, 1.03, 1.03, 1.02, 1.02, 1.02
        ]
      },
      left: {
        dur: 1,
        lat: [
          0.01, 0.06, 0.14, 0.23, 0.31, 0.38, 0.45, 0.5, 0.55, 0.61, 0.7, 0.82, 0.93, 1.0, 1.04, 1.09, 1.14,
          1.17, 1.17, 1.16, 1.14, 1.12, 1.11, 1.12
        ]
      }
    },
    PLAYER_LOOK_RATE = 2.2,
    PLAYER_ADS_SENSITIVITY = 0.18,
    DEG = 180 / Math.PI,
    PLAYER_MOVE_AHEAD = 6,
    TURN_LEAD = 0.5,
    // lab.js: the player view's reach ahead (view75) and the steady views
    FPS_AHEAD = [40, 60, 75, 90, 130, 180],
    PHONE_AHEAD = [25].concat(FPS_AHEAD), // a phone's: one nearer
    DESK_HINT =
      'WASD walk · hold Shift run · tap then hold Shift sprint · mouse turn · left fire · right steady · wheel bullet elevation · G grenade, then satchel, smoke · C crouch · Z prone · F dress / drag / man a gun / ride a truck · Q / E roll (prone) · P next · V exit',
    PAD_HINT =
      'Xbox: LS forward / strafe · hold L3 run · tap then hold L3 sprint · RS turn · LT steady out · LB steady in · RT fire · RB grenade, then satchel, smoke (RS up / down: range) · A prone · B crouch · X dress / drag / man a gun / ride a truck · D-pad up / down bullet elevation · Menu next · View exit · D-pad left / right roll (prone)';
  const rt = b.rt;
  let pl = null,
    jumping = false,
    ahead = 75, // metres
    aheadSet = false, // he has chosen his view's reach; until then inp.startAhead (a phone's) may
    toast = null,
    view = null;
  function say(text, ms) {
    toast = { text, ms };
  }
  function wrap(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ---- lab.js controls (player mode) on this battle ----
  function randomMan(side, not) {
    const men = b.order.filter(id => {
      const m = b.bodies[id];
      return m.alive && !m.downed && m.side === side && id !== not;
    });
    return men.length ? b.bodies[men[Math.floor(Math.random() * men.length)]] : null;
  }
  function possess(id) {
    if (b.ended) return null;
    let man = id ? b.bodies[id] : null;
    if (!man || !man.alive || man.downed) man = randomMan(0, null);
    if (!man || !rt.possess(man.idx)) return null;
    man.wantsGun = man.gun ? { id: man.gun.id, role: man.gun.role } : null; // at a machine gun, he stays at it
    return man.id;
  }
  function player() {
    if (rt.player < 0) return null;
    const id = rt.ext[rt.player];
    return b.bodies[id] ? { id, idx: rt.player, body: b.bodies[id] } : null;
  }
  function next(side) {
    const cur = player();
    const man = randomMan(cur ? cur.body.side : side || 0, cur ? cur.id : null);
    return man ? possess(man.id) : null;
  }
  function release() {
    view = null;
    if (rt.player < 0) return false;
    b.bodies[rt.ext[rt.player]].wantsGun = null;
    rt.release();
    return true;
  }
  function casualtyNear() {
    const P = player();
    if (!P) return null;
    const m = P.body,
      medic = m.role === 4;
    let best = null,
      bu = Infinity;
    b.order.forEach(id => {
      const o = b.bodies[id];
      if (!o.alive || o === m || o.side !== m.side) return;
      const d = Math.hypot(o.x - m.x, o.z - m.z);
      if (d > 1.6) return;
      const hurt = o.bleedMinor + o.bleedMajor > 0 || o.hp < (o.maxHp || 100) * 0.8;
      if (o.downed ? o.stabilized : !medic || !hurt) return;
      const u = (o.downed ? 0 : 10) + d;
      if (u < bu) {
        bu = u;
        best = o;
      }
    });
    if (!best && medic && (m.bleedMinor + m.bleedMajor > 0 || m.hp < (m.maxHp || 100) * 0.8)) best = m;
    return best ? { idx: best.idx, id: best.id, treat: medic } : null;
  }

  // ---- mobile.js player state ----
  function freshPlayer(side) {
    return {
      side,
      stance: 0,
      aim: null,
      ads: false,
      grenade: false,
      grenadeDist: 20,
      // The grenade readied is his satchel charge, and how far he would throw that.
      bag: false,
      bagDist: 9,
      // Or a smoke grenade, thrown as far as the other.
      smoke: false,
      // Or his Blendkoerper (blendkorper).
      glass: false,
      // He sets it down before him instead of throwing it.
      place: false,
      // Or it is his rifle grenade: how far he aims it, and whether he has pulled the trigger (it goes once fitted).
      lob: false,
      lobDist: 60,
      lobFire: false,
      fireHeld: false,
      spent: false,
      care: false,
      lostAt: null,
      gesture: PLAYER_GAIT ? BraidRunGesture.create() : null
    };
  }
  function endRoll(m) {
    if (pl) pl.roll = null;
    if (m) m.rollAt = m.rollDur = m.rollSide = m.rollHeading = undefined;
  }
  function endRise(m) {
    if (pl) pl.rise = null;
    if (m) m.riseAt = m.riseDur = undefined;
  }
  function letGo() {
    if (pl && pl.body) {
      endRise(pl.body);
      endRoll(pl.body);
      pl.body = null;
    }
  }
  function start(pad, id) {
    const got = possess(id);
    if (!got) {
      say('Nobody to play here (the battle is over)', 1600);
      return false;
    }
    const P = player();
    pl = freshPlayer(P ? P.body.side : 0);
    say(got + ' · ' + (pad ? PAD_HINT : DESK_HINT), 4200);
    return true;
  }
  // Exact deployment is separate from the old random P / next shortcut.
  // Runtime validates before it releases the previous soldier.
  function deploy(man) {
    const previous = player();
    if (!rt.possess(man.idx)) return false;
    if (previous) previous.body.wantsGun = previous.body.wantsRide = null;
    letGo();
    man.wantsGun = man.gun ? { id: man.gun.id, role: man.gun.role } : null;
    man.wantsRide = man.aboard || null;
    view = toast = null;
    pl = freshPlayer(man.side);
    return true;
  }
  function stop(why) {
    letGo();
    release();
    pl = null;
    say(why || 'Camera · P or Menu to play a soldier again', 1600);
  }

  // The world holds the passenger until the whole squad can land. Only it
  // can possess the new body. Adopt that exact soldier without another pick.
  function syncDrop(air) {
    jumping = !!air?.playerDrop && rt.player < 0;
    if (jumping && pl) {
      letGo();
      pl = view = null;
    }
    if (!pl && air?.landedPlayer && rt.player >= 0 && rt.ext[rt.player] === air.landedPlayer) {
      const man = player();
      pl = freshPlayer(man.body.side);
      // Require a fresh trigger press after the airborne handoff.
      pl.spent = pl.fireHeld = true;
      view = { aim: man.body.heading || 0, long: false, close: false, grenade: null, ahead };
      say(man.id + ' · on foot', 1400);
    }
    return jumping ? { ...air.playerDrop, ahead } : null;
  }

  function blank() {
    return {
      exit: false,
      next: false,
      skip: false,
      prone: false,
      crouch: false,
      rollLeft: false,
      rollRight: false,
      selector: false,
      swap: false,
      grenade: false,
      care: false,
      reach: 0,
      viewReach: 0,
      aiming: false,
      aimIn: false,
      firing: false,
      mx: 0,
      mz: 0,
      turnRate: 0,
      turn: 0,
      rx: 0,
      rz: 0,
      range: 0,
      run: [],
      now: 0,
      pad: false,
      id: null
    };
  }
  function step(input, dt) {
    const inp = Object.assign(blank(), input);
    toast = null;
    const now = inp.now;
    if (jumping) {
      // North stays up. The left stick, WASD and touch stick share mx/mz.
      // No switching bodies, firing or interacting during the descent.
      if (!aheadSet) ahead = inp.startAhead || 75;
      rt.steerDrop(inp.mx, inp.mz, !!inp.exit);
      return;
    }
    if (!pl) {
      if (inp.next) start(inp.pad, inp.id);
      return;
    }
    // The Run gesture's own press and release edges, on the game clock.
    // (Lua's JSON writes an empty list as {}.)
    if (pl.gesture && Array.isArray(inp.run))
      for (const [t, down] of inp.run) down ? pl.gesture.press(t) : pl.gesture.release(t);
    if (inp.cancelRun && pl.gesture) pl.gesture.cancel();
    const P = player();
    if (inp.exit) return stop('Camera · he is himself again');
    if (inp.next) {
      const nx = next(pl.side);
      if (nx) {
        letGo();
        pl = freshPlayer(pl.side);
        say(nx + ' · yours', 1200);
      } else say('Nobody else on his feet', 1200);
      return;
    }
    if (!P) {
      if (pl.lostAt == null) {
        pl.lostAt = now;
        say('Your man is down · another soldier in 3 s · A or Space now', 2600);
      }
      if (inp.skip || now - pl.lostAt > 3000) {
        const side = pl.side,
          got = next(side);
        if (got) {
          letGo();
          pl = freshPlayer(side);
          say(got + ' · yours', 1400);
        } else stop('Nobody left on his feet · camera');
      }
      return;
    }
    const m = P.body;
    // Blinded: whatever he had ready goes back, and he is told once.
    const blind = b.blindLeft(m) > 0;
    if (blind && !pl.blind) say('BLINDED · the glass smoke is in your eyes · 45 seconds', 3500);
    pl.blind = blind;
    if (blind) {
      pl.grenade = pl.bag = pl.lob = pl.lobFire = pl.smoke = pl.glass = false;
      inp.grenade = false;
    }
    // With the charge in hand the right mouse button and Y change between throwing it and setting it down.
    const bagUp = pl.grenade && pl.bag && b.charges;
    if (bagUp && (inp.swap || inp.selector)) {
      pl.place = !pl.place;
      say(
        pl.place
          ? 'Set it down · click / RT · 7 second fuse · then run'
          : 'Throw it · click / RT · 5 second fuse · then run',
        2200
      );
      inp.selector = false;
    }
    const aiming = inp.aiming && !(bagUp && !inp.pad),
      aimIn = aiming && !!inp.aimIn;
    let firing = inp.firing,
      run = false,
      gait = run ? 'sprint' : 'run';
    if (pl.gesture) gait = pl.gesture.gait(m.stamina, aiming);
    const mode = pl.gesture ? pl.gesture.state() : null;
    let freshSprint = mode === 'sprint' && pl.modeWas !== 'sprint';
    pl.modeWas = mode;
    pl.body = m;

    const bt = b.time;
    if (pl.roll && (m.stance !== 'prone' || bt < pl.roll.at || bt >= pl.roll.at + pl.roll.dur)) endRoll(m);
    if (
      !pl.roll &&
      PRONE_ROLL &&
      inp.rollLeft !== inp.rollRight &&
      pl.stance === 2 &&
      m.stance === 'prone' &&
      !pl.rise &&
      (m.stanceAt == null || bt - m.stanceAt >= 0.65)
    ) {
      const side = inp.rollRight ? 'right' : 'left',
        h = m.heading || 0;
      pl.roll = {
        at: bt,
        dur: ROLL[side].dur,
        lat: ROLL[side].lat,
        ux: Math.cos(h) * (side === 'right' ? 1 : -1),
        uz: -Math.sin(h) * (side === 'right' ? 1 : -1),
        x0: m.x,
        z0: m.z,
        h
      };
      m.rollAt = bt;
      m.rollDur = pl.roll.dur;
      m.rollSide = side;
      m.rollHeading = h;
    }
    const rolling = !!pl.roll;
    if (rolling) {
      inp.prone = inp.crouch = inp.grenade = false;
      freshSprint = false;
      firing = false;
    }
    if (inp.prone) pl.stance = pl.stance === 2 ? 0 : 2;
    if (inp.crouch) pl.stance = pl.stance === 1 ? 0 : 1;
    if (pl.rise && (pl.stance !== 0 || bt < pl.rise.at)) endRise(m);
    if (!pl.rise && PLAYER_GAIT && freshSprint && gait === 'sprint' && pl.stance !== 0) {
      const riseDur = RISE[pl.stance === 2 ? 'prone' : 'crouch'];
      pl.rise = { at: bt, dur: riseDur };
      m.riseAt = bt;
      m.riseDur = riseDur;
      pl.stance = 0;
    }
    let rising = false;
    if (pl.rise) {
      rising =
        m.stance !== 'stand' || m.stanceAt == null || bt < Math.max(m.stanceAt, pl.rise.at) + pl.rise.dur;
      if (!rising) endRise(m);
      else gait = 'walk';
    }
    if (inp.selector) say('No fire selector on this weapon', 900);
    if (inp.grenade) {
      // In a battle with tanks a satchel charge and a rifle grenade, if he has them, come after the grenade, and his
      // smoke after those: G again for the next he has, and again after the last to put it away.
      const has = [
          rt.f.grenades[P.idx] > 0,
          m.satchels > 0,
          m.rifleGrenades > 0,
          b.playerSmoke && rt.f.smokes[P.idx] > 0,
          b.playerSmoke && rt.f.bottles[P.idx] > 0
        ],
        next = has.indexOf(
          true,
          pl.grenade ? (pl.glass ? 5 : pl.smoke ? 4 : pl.lob ? 3 : pl.bag ? 2 : 1) : 0
        ),
        was = pl.grenade;
      pl.grenade = pl.bag = pl.lob = pl.lobFire = pl.smoke = pl.glass = false;
      if (next === 2) {
        pl.grenade = pl.lob = true;
        pl.fireHeld = firing;
        say('Rifle grenade · 2.5 s to fit · mouse or RS up / down: range · click / RT fires', 3200);
      } else if (next === 1) {
        pl.grenade = pl.bag = true;
        pl.place = false;
        pl.fireHeld = firing;
        say(
          'Satchel charge · RT / click throws, 14 m at most' +
            (b.charges ? ' · Y / right click: set it down instead' : '') +
            ' · then run',
          3200
        );
      } else if (next === 4) {
        pl.grenade = pl.glass = true;
        pl.fireHeld = firing;
        say(
          'Blendkörper ready · breaks where it lands, blinds for 45 s · stay out of the cloud · RT / click throws',
          2600
        );
      } else if (next === 3) {
        pl.grenade = pl.smoke = true;
        pl.fireHeld = firing;
        const kind = b.smokeType(P.idx);
        say(
          (kind.label === 'smoke' ? 'Smoke' : kind.label + ' smoke') +
            (kind.label === 'M15' && rt.flags.m15Weapon ? ' ready · burns whoever is within 7 m' : ' ready') +
            ` · about ${Math.round((kind.burn[0] + kind.burn[1]) / 20) * 10} s · RS up / down or the mouse sets the range · RT / click throws`,
          2200
        );
      } else if (next === 0) {
        pl.grenade = true;
        pl.fireHeld = firing;
        say(
          'Grenade ready · RS up / down or the mouse sets the range · RT / click throws · RB / G puts it back',
          1800
        );
      } else if (!was) say('No grenades left', 900);
    }
    /* The troop trucks (braid/trucks.js): at the tailboard of one of his side's that waits for men, F / X gets him on
       it; on it, F / X or the stick and he jumps down as soon as it is slow enough. A man to help comes first. */
    const truck = b.trucks && !m.aboard ? b.trucks.rideNear(m) : null;
    if (m.aboard) {
      if (m.wantsRide && (inp.care || Math.hypot(inp.mx, inp.mz) > 0.4)) {
        m.wantsRide = null;
        say('Jumping down', 900);
      }
      inp.care = false;
    } else if (truck && !casualtyNear()) {
      if (inp.care) {
        m.wantsRide = truck.id;
        if (b.trucks.climbIn(m, truck)) say('On the truck · F / X or walk to jump down', 2600);
        inp.care = false;
      } else if (pl.truckTold !== truck.id) {
        pl.truckTold = truck.id;
        say('F / X: get on the truck', 2200);
      }
    } else if (!truck) pl.truckTold = null;
    /* The machine guns in their nests (braid/nests.js): F / X takes one, or the place beside its gunner; again, or a
       step away, and he leaves it. Beside a gunner who goes, he takes the gun over. A man to help comes first. */
    const nest = b.nests ? b.nests.near(m) : null;
    if (m.wantsGun) {
      if (inp.care || Math.hypot(inp.mx, inp.mz) > 0.4) {
        m.wantsGun = null;
        say('Left the gun', 900);
        inp.care = false;
      } else if (!nest || nest.id !== m.wantsGun.id) m.wantsGun = null;
      else m.wantsGun = nest;
    } else if (nest && !casualtyNear()) {
      if (inp.care) {
        m.wantsGun = nest;
        pl.stance = 1;
        pl.grenade = pl.bag = pl.lob = pl.smoke = pl.glass = false;
        say(
          nest.role === 'gunner'
            ? 'Machine gun · yours · F / X or walk to leave it'
            : 'Loading for him · F / X or walk to leave',
          2600
        );
        inp.care = false;
      } else if (pl.nestTold !== nest.id) {
        pl.nestTold = nest.id;
        say(nest.role === 'gunner' ? 'F / X: man the machine gun' : 'F / X: load for the gunner', 2200);
      }
    } else if (!nest) pl.nestTold = null;
    if (inp.care) {
      pl.care = !pl.care;
      if (pl.care && !casualtyNear()) {
        pl.care = false;
        say('Nobody beside him to help', 900);
      }
    }
    pl.ads = aiming;
    // elevWheel: the wheel (and the pad's D-pad, padElev) sets the bullet's elevation in the player view.
    if (ELEV_WHEEL && inp.reach && (!inp.pad || PAD_ELEV)) {
      const e0 = (pl.elev || 0) * DEG,
        stp =
          Math.abs(e0) < 3 - 1e-9 || (Math.abs(e0) <= 3 + 1e-9 && inp.reach > 0 !== e0 > 0)
            ? 0.25
            : Math.abs(e0) < 10 - 1e-9 || (Math.abs(e0) <= 10 + 1e-9 && inp.reach > 0 !== e0 > 0)
              ? 1
              : 5;
      pl.elev = Math.max(-45, Math.min(45, Math.round((e0 + (inp.reach > 0 ? stp : -stp)) * 4) / 4)) / DEG;
      say('Elevation ' + (pl.elev * DEG).toFixed(2) + '°', 700);
    }
    if (!aheadSet) ahead = inp.startAhead || 75;
    if (inp.viewReach) {
      aheadSet = true;
      const steps = inp.startAhead ? PHONE_AHEAD : FPS_AHEAD,
        at = Math.max(0, steps.indexOf(ahead));
      ahead = steps[Math.max(0, Math.min(steps.length - 1, at + inp.viewReach))];
      say('View ' + ahead + ' m ahead', 900);
    }
    // Turning: the stick at 2.2 rad/s, the mouse exactly; 18% while steadying; his turn leads his body by 0.5 rad.
    const sens = aiming ? PLAYER_ADS_SENSITIVITY : 1;
    if (pl.yaw == null) pl.yaw = m.heading || 0;
    pl.owed = (pl.owed || 0) + inp.turn * sens;
    pl.yaw += inp.turnRate * PLAYER_LOOK_RATE * dt * sens + pl.owed;
    pl.owed = 0;
    const lead = wrap(pl.yaw - (m.heading || 0));
    if (lead > TURN_LEAD) {
      if (inp.turn || pl.paying) pl.owed = lead - TURN_LEAD;
      pl.yaw = (m.heading || 0) + TURN_LEAD;
    } else if (lead < -TURN_LEAD) {
      if (inp.turn || pl.paying) pl.owed = lead + TURN_LEAD;
      pl.yaw = (m.heading || 0) - TURN_LEAD;
    }
    pl.paying = Math.abs(pl.owed) > 1e-9;
    pl.yaw = wrap(pl.yaw);

    // Where he goes, 6 m ahead, relative to his facing (forward, back, strafe).
    const mx = inp.mx,
      mz = inp.mz,
      ml = Math.sqrt(mx * mx + mz * mz);
    let move = null;
    if (ml > 0.05 && !rising) {
      const k = PLAYER_MOVE_AHEAD / Math.max(ml, 1e-6),
        fy = pl.yaw,
        wx = Math.sin(fy) * mz + Math.cos(fy) * mx,
        wz = Math.cos(fy) * mz - Math.sin(fy) * mx;
      move = {
        x: m.x + wx * k,
        z: m.z + wz * k,
        mode: pl.stance === 2 ? 'crawl' : gait === 'sprint' ? 'dash' : gait === 'run' ? 'walk' : 'slow'
      };
    }
    pl.aim = pl.yaw;
    if (pl.grenade && pl.lob)
      pl.lobDist = Math.max(15, Math.min(200, pl.lobDist + inp.rz * 45 * dt + inp.range * 4));
    else if (pl.grenade && pl.bag)
      pl.bagDist = Math.max(4, Math.min(14, pl.bagDist + inp.rz * 8 * dt + inp.range * 0.5));
    else if (pl.grenade)
      pl.grenadeDist = Math.max(
        5,
        Math.min(
          pl.glass ? b.bottleRange : pl.smoke ? Math.min(40, b.smokeType(P.idx).range) : 40,
          pl.grenadeDist + inp.rz * 18 * dt + inp.range
        )
      );
    let aim = pl.aim;
    let rollTo = null;
    if (rolling) {
      const R = pl.roll,
        lat = t => {
          const f = (Math.max(0, Math.min(R.dur, t)) / R.dur) * R.lat.length - 1;
          if (f < 0) return R.lat[0] * (f + 1);
          const i = Math.min(R.lat.length - 2, Math.floor(f));
          return R.lat[i] + (R.lat[i + 1] - R.lat[i]) * Math.min(1, f - i);
        },
        to = lat(bt - R.at + 0.1);
      rollTo = { x: R.x0 + R.ux * to, z: R.z0 + R.uz * to, ux: R.ux, uz: R.uz };
      aim = R.h;
      move = { x: m.x + R.ux * PLAYER_MOVE_AHEAD, z: m.z + R.uz * PLAYER_MOVE_AHEAD, mode: 'crawl' };
    }
    const fast =
      PLAYER_GAIT &&
      !!move &&
      !rolling &&
      pl.stance === 2 &&
      !rising &&
      (gait === 'run' || gait === 'sprint');
    const evenCrawl = PLAYER_GAIT && !!move && !rolling && pl.stance === 2;
    const p = {
      move,
      aim,
      stance: pl.stance,
      fire: 0,
      treat: -1,
      drag: -1,
      fast,
      roll: rollTo,
      evenCrawl
    };
    view = { aim, long: aiming, close: aimIn, grenade: null, ahead };
    if (pl.grenade) {
      const gh = aim != null ? aim : m.heading || 0;
      const far = pl.lob ? pl.lobDist : pl.bag ? (pl.place ? 1.1 : pl.bagDist) : pl.grenadeDist;
      view.grenade = { x: m.x + Math.sin(gh) * far, z: m.z + Math.cos(gh) * far };
      if (pl.lob) {
        // On his muzzle for as long as it is readied (world.js lobbing); the trigger is remembered while he fits it.
        if (firing && !pl.fireHeld) pl.lobFire = true;
        if (m.lob && m.lob.fired != null) {
          pl.grenade = pl.lob = pl.lobFire = false;
          pl.spent = true;
        } else p.rifleGrenadeAt = { x: view.grenade.x, z: view.grenade.z, fire: pl.lobFire };
      } else if (firing && !pl.fireHeld && pl.bag) {
        p.satchelAt = { x: view.grenade.x, z: view.grenade.z, place: pl.place };
        pl.grenade = pl.bag = false;
        pl.spent = true;
      } else if (firing && !pl.fireHeld) {
        const of = pl.glass ? rt.f.bottles : pl.smoke ? rt.f.smokes : rt.f.grenades;
        p[pl.glass ? 'bottleAt' : pl.smoke ? 'smokeAt' : 'throwAt'] = view.grenade;
        pl.grenade = pl.smoke = pl.glass = false;
        pl.spent = true;
        pl.thrown = { of, n: of[P.idx], at: now };
      }
    }
    pl.fireHeld = firing;
    if (!firing) pl.spent = false;
    if (pl.thrown && pl.thrown.of[P.idx] < pl.thrown.n) pl.thrown = null;
    else if (pl.thrown && now - pl.thrown.at > 1700) {
      pl.thrown = null;
      say('Not thrown: a wall beside him, or 5-40 m only · RB / G to try again', 1600);
    }
    p.steady = aiming;
    if (firing && !pl.grenade && !pl.spent) {
      if (m.role === 4 && !m.sidearm) {
        if (!pl.toldUnarmed) say('A medic carries no rifle', 900);
        pl.toldUnarmed = true;
      } else p.fire = 3;
    }
    if (pl.care) {
      const cas = casualtyNear();
      if (!cas) pl.care = false;
      else if (cas.treat) p.treat = cas.idx;
      else p.drag = cas.idx;
    }
    if (ELEV_WHEEL) p.elev = pl.elev || 0;
    rt.playerInput(p);
  }
  return {
    step,
    syncDrop,
    deploy,
    playing: () => !!pl,
    view: () => (pl && rt.player >= 0 ? view : null),
    toast: () => toast,
    state: () => pl,
    stop
  };
}
