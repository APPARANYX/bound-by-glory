p = 'braid/mobile.js'
s = open(p, encoding='utf-8').read()
i0 = s.index("  function stepPlayer(c, pad, dt, now) {")
i1 = s.index("\n  requestAnimationFrame(frame);\n", i0)
new = r'''  /* ---- one input frame for player mode ----
     The pad and the desktop (keyboard and mouse, main's desktop player
     controls) both fill the same frame; both may be used at once. Edges
     are presses this frame; axes are -1..1; turn and range are this
     frame's mouse deltas (radians, metres). */
  function blankInput() {
    return {
      exit: false,
      next: false,
      skip: false,
      prone: false,
      crouch: false,
      selector: false,
      grenade: false,
      care: false,
      reach: 0,
      aiming: false,
      firing: false,
      run: false,
      mx: 0,
      mz: 0,
      turnRate: 0,
      turn: 0,
      rx: 0,
      rz: 0,
      range: 0,
      pad: null
    };
  }
  function padInput(pad, now) {
    var ax = pad.axes || [],
      inp = blankInput();
    inp.pad = pad;
    inp.exit = pressed(pad, 8);
    inp.next = menuTap(pad, now);
    inp.skip = inp.prone = pressed(pad, 0);
    inp.crouch = pressed(pad, 1);
    inp.selector = pressed(pad, 3);
    inp.grenade = pressed(pad, 5);
    inp.care = pressed(pad, 2);
    inp.reach = (pressed(pad, 12) ? 1 : 0) - (pressed(pad, 13) ? 1 : 0);
    inp.aiming = value(pad, 6) > 0.35;
    inp.firing = value(pad, 7) > 0.35;
    inp.run = value(pad, 10) > 0.5;
    inp.mx = shaped(ax[0]);
    inp.mz = -shaped(ax[1]);
    inp.turnRate = shaped(ax[2]);
    inp.rx = shaped(ax[2]);
    inp.rz = -shaped(ax[3]);
    return inp;
  }
  function mergeInput(a, b) {
    if (!a) return b;
    if (!b) return a;
    var out = blankInput();
    for (var k in out) {
      if (k === 'pad') out.pad = a.pad || b.pad;
      else if (typeof out[k] === 'boolean') out[k] = a[k] || b[k];
      else out[k] = a[k] + b[k];
    }
    out.mx = Math.max(-1, Math.min(1, out.mx));
    out.mz = Math.max(-1, Math.min(1, out.mz));
    out.turnRate = Math.max(-1, Math.min(1, out.turnRate));
    return out;
  }

  function stepPlayer(c, inp, dt, now) {
    var P = c.player(),
      pad = inp.pad;
    // A new battle (Reset, another scenario): nobody of the old one to play.
    if (!P && pl.battle && isNewBattle(pl.battle)) {
      stopPlayer(c, 'New battle · camera · Menu or P to play a soldier');
      return;
    }
    if (inp.exit) {
      stopPlayer(c, 'Camera · he is himself again');
      return;
    }
    if (inp.next) {
      var nx = c.next(pl.side);
      if (nx) {
        if (pl.adsZoomed) c.zoom(1 / ADS_ZOOM);
        var keep = pl.battle;
        pl = freshPlayer(pl.side);
        pl.battle = keep;
        toast(nx + ' · yours', 1200);
      } else toast('Nobody else on his feet', 1200);
      return;
    }
    if (!P) {
      /* His man is down or dead: another of his side in 3 s, or at once
         with A or Space (main game: the death sequence, A skips it). */
      if (pl.lostAt == null) {
        pl.lostAt = now;
        if (pl.adsZoomed) {
          c.zoom(1 / ADS_ZOOM);
          pl.adsZoomed = false;
          pl.ads = false;
        }
        toast('Your man is down · another soldier in 3 s · A or Space now', 2600);
      }
      if (inp.skip || now - pl.lostAt > 3000) {
        var side = pl.side,
          got = c.next(side);
        if (got) {
          var kept = pl.battle;
          pl = freshPlayer(side);
          pl.battle = kept;
          toast(got + ' · yours', 1400);
        } else stopPlayer(c, 'Nobody left on his feet · camera');
      }
      return;
    }
    var m = P.body,
      rt = P.battle.rt,
      aiming = inp.aiming,
      firing = inp.firing,
      run = inp.run && !aiming;
    if (pl.hp != null && m.hp < pl.hp - 0.5) rumble(pad, 230, 0.85, 0.65); // hit
    pl.hp = m.hp;

    // Stance: A / Z prone, B / C crouch, each a toggle back to standing (main game).
    if (inp.prone) pl.stance = pl.stance === 2 ? 0 : 2;
    if (inp.crouch) pl.stance = pl.stance === 1 ? 0 : 1;
    if (inp.selector) toast('No fire selector on this weapon', 900);
    // RB / G: a grenade ready, or put back. A trigger held when it is chosen must be let go first.
    if (inp.grenade) {
      if (pl.grenade) pl.grenade = false;
      else if (rt.f.grenades[P.idx] > 0) {
        pl.grenade = true;
        pl.fireHeld = firing;
        toast(
          fpsCam(c)
            ? 'Grenade ready · RS up / down or the mouse sets the range · RT / click throws · RB / G puts it back'
            : 'Grenade ready · RS sets the throw · RT throws · RB puts it back',
          1800
        );
      } else toast('No grenades left', 900);
    }
    // X / F: dress or drag the man beside him, until pressed again or nobody is there.
    if (inp.care) {
      pl.care = !pl.care;
      if (pl.care && !c.casualtyNear()) {
        pl.care = false;
        toast('Nobody beside him to help', 900);
      }
    }
    var fps = fpsCam(c);
    /* LT / right mouse steadies the aim: the view closes in on him (main
       game: aiming down the sights). The FPS view closes in by itself; on
       the map view the zoom is applied once and taken back once. */
    pl.ads = aiming;
    var wantZoom = aiming && !fps;
    if (wantZoom !== !!pl.adsZoomed) {
      c.zoom(wantZoom ? ADS_ZOOM : 1 / ADS_ZOOM);
      pl.adsZoomed = wantZoom;
    }
    // D-pad up / down or the wheel in the FPS view: how far ahead he looks.
    if (fps && inp.reach) toast('View ' + c.viewAhead(inp.reach > 0 ? 1 : -1) + ' m ahead', 900);
    /* Turning in the FPS view: RS x at 2.2 rad/s, or the mouse (main game:
       0.0022 rad a pixel), both 18% while steadying; the world turns with
       him. His turn may lead his body by half a radian at most. */
    var sens = aiming ? PLAYER_ADS_SENSITIVITY : 1;
    if (fps) {
      if (pl.yaw == null) pl.yaw = m.heading || 0;
      pl.yaw += (inp.turnRate * PLAYER_LOOK_RATE * dt + inp.turn) * sens;
      var lead = wrap(pl.yaw - (m.heading || 0));
      if (lead > TURN_LEAD) pl.yaw = (m.heading || 0) + TURN_LEAD;
      else if (lead < -TURN_LEAD) pl.yaw = (m.heading || 0) - TURN_LEAD;
      pl.yaw = wrap(pl.yaw);
    }

    /* LS / WASD: where he goes, 6 m ahead (main game). In the FPS view
       relative to his facing (forward, back, strafe, as main's camera-
       relative move); on the map view up the screen is up the map. */
    var mx = inp.mx,
      mz = inp.mz,
      ml = Math.sqrt(mx * mx + mz * mz),
      move = null;
    if (ml > 0.05) {
      var k = PLAYER_MOVE_AHEAD / Math.max(ml, 1e-6),
        wx = mx,
        wz = mz;
      if (fps) {
        var fy = pl.yaw;
        wx = Math.sin(fy) * mz + Math.cos(fy) * mx;
        wz = Math.cos(fy) * mz - Math.sin(fy) * mx;
      }
      move = {
        x: m.x + wx * k,
        z: m.z + wz * k,
        mode: pl.stance === 2 ? 'crawl' : run ? 'dash' : 'walk'
      };
    }

    /* Where he aims. FPS view: where he turned; with a grenade ready RS up
       / down or the mouse sets the range (main: pitch). Map view: RS points
       the way (twin stick), LT turns it slowly; the mouse turns it. */
    var rx = inp.rx,
      rz = inp.rz,
      rl = Math.sqrt(rx * rx + rz * rz);
    if (fps) {
      pl.aim = pl.yaw;
      if (pl.grenade) pl.grenadeDist = Math.max(5, Math.min(40, pl.grenadeDist + rz * 18 * dt + inp.range));
    } else if (pl.grenade && rl > 0.2) {
      pl.aim = Math.atan2(rx, rz);
      pl.grenadeDist = 5 + 35 * Math.min(1, rl);
    } else if (inp.turn) {
      pl.aim = wrap((pl.aim != null ? pl.aim : m.heading || 0) + inp.turn * sens);
      if (pl.grenade) pl.grenadeDist = Math.max(5, Math.min(40, pl.grenadeDist + inp.range));
    } else if (aiming) {
      if (pl.aim == null) pl.aim = m.heading || 0;
      pl.aim += rx * PLAYER_LOOK_RATE * PLAYER_ADS_SENSITIVITY * dt;
    } else if (rl > 0) pl.aim = Math.atan2(rx, rz);
    else if (!firing && !pl.grenade && !pl.mouseAim) pl.aim = null; // he faces the way he goes
    if (inp.turn) pl.mouseAim = true; // the mouse keeps the facing it set
    else if (rl > 0) pl.mouseAim = false;
    var aim = pl.aim != null ? pl.aim : firing || pl.grenade ? m.heading || 0 : null;

    var p = { move: move, aim: aim, stance: pl.stance, fire: 0, treat: -1, drag: -1 },
      view = { aim: aim, long: aiming, grenade: null };
    if (pl.grenade) {
      var gh = aim != null ? aim : m.heading || 0;
      view.grenade = { x: m.x + Math.sin(gh) * pl.grenadeDist, z: m.z + Math.cos(gh) * pl.grenadeDist };
      if (firing && !pl.fireHeld) {
        // One press, one throw; never a rifle round on the press that threw.
        p.throwAt = view.grenade;
        pl.grenade = false;
        pl.spent = true;
        pl.thrown = { n: rt.f.grenades[P.idx], at: now };
        rumble(pad, 90, 0.25, 0.4);
      }
    }
    pl.fireHeld = firing;
    if (!firing) pl.spent = false;
    // The world keeps a grenade that would strike a wall beside him, or one out of reach: say so.
    if (pl.thrown && rt.f.grenades[P.idx] < pl.thrown.n) pl.thrown = null;
    else if (pl.thrown && now - pl.thrown.at > 1700) {
      pl.thrown = null;
      toast('Not thrown: a wall beside him, or 5-40 m only · RB / G to try again', 1600);
    }
    /* RT / left mouse: a real trigger (main game playerFireRay). Held, the
       rifle fires as fast as it cycles (0.7 s; the gunner's 0.2 s) until
       the magazine is out; each round goes down the bore, where his body
       faces, and hits what is on that line. Nothing picks a target for
       him. Steadying halves the spread. A medic carries no rifle. */
    p.steady = aiming;
    if (firing && !pl.grenade && !pl.spent) {
      if (m.role === 4) {
        if (!pl.toldUnarmed) toast('A medic carries no rifle', 900);
        pl.toldUnarmed = true;
      } else p.fire = 3;
    }
    if (pl.care) {
      var cas = c.casualtyNear();
      if (!cas) pl.care = false;
      else if (cas.treat) p.treat = cas.idx;
      else p.drag = cas.idx;
    }
    c.playerInput(p, view);
    // A shot fired: a short buzz, at most one every 80 ms (main game).
    var shots = rt.f.shotsFired[P.idx];
    if (pl.shots != null && shots > pl.shots && now - pl.pulseAt >= 80) {
      rumble(pad, 45, 0.28, 0.52);
      pl.pulseAt = now;
    }
    pl.shots = shots;
  }

  /* ---- desktop player controls (keyboard and mouse), as main's ----
     P plays a soldier (the selected one, else one at random) and takes the
     mouse; in play P is the next soldier. WASD move, Shift runs, the mouse
     turns him (pointer lock: click the map to take the mouse, Esc gives it
     back), left button fires, right button steadies, the wheel sets the
     view's reach, G a grenade, C crouch, Z prone, B the selector, F dress
     or drag, V back to the camera, Space the next man when his is down.
     Off with ?player=0, as the pad's player mode. */
  var desk = {
      keys: Object.create(null),
      edges: Object.create(null),
      fire: false,
      aim: false,
      turn: 0,
      range: 0,
      wheel: 0
    },
    LOOK_X = 0.0022, // main game: rad of turn per pixel of mouse
    RANGE_Y = 0.06; // m of grenade range per pixel of mouse (main: pitch 0.0018 rad a pixel)
  var viewEl = el('view');
  function locked() {
    return !!viewEl && document.pointerLockElement === viewEl;
  }
  function takeMouse() {
    if (viewEl && viewEl.requestPointerLock && !locked())
      try {
        var r = viewEl.requestPointerLock();
        if (r && r.catch) r.catch(function () {});
      } catch (e) {
        /* the browser refused: the mouse buttons still work over the map */
      }
  }
  function typingIn(ev) {
    var t = ev.target && ev.target.tagName;
    return t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA';
  }
  function deskInput() {
    var inp = blankInput(),
      k = desk.keys,
      e = desk.edges;
    inp.exit = !!e.v;
    inp.next = !!e.p;
    inp.skip = !!e[' '];
    inp.prone = !!e.z;
    inp.crouch = !!e.c;
    inp.selector = !!e.b;
    inp.grenade = !!e.g;
    inp.care = !!e.f;
    inp.reach = desk.wheel;
    inp.aiming = desk.aim;
    inp.firing = desk.fire;
    inp.run = !!k.shift;
    inp.mx = (k.d ? 1 : 0) - (k.a ? 1 : 0);
    inp.mz = (k.w ? 1 : 0) - (k.s ? 1 : 0);
    inp.turn = desk.turn * LOOK_X;
    inp.range = desk.range;
    return inp;
  }
  function deskClear() {
    desk.edges = Object.create(null);
    desk.turn = 0;
    desk.range = 0;
    desk.wheel = 0;
  }
  if (PLAYER) {
    window.addEventListener(
      'keydown',
      function (ev) {
        if (typingIn(ev) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        var key = ev.key === ' ' ? ' ' : (ev.key || '').toLowerCase(),
          c = lab();
        if (!c) return;
        if (key === 'p' && !playing) {
          if (!ev.repeat && startPlayer(c, null)) takeMouse();
          ev.preventDefault();
          return;
        }
        if (!playing) return;
        if ('wasd'.indexOf(key) >= 0 && key.length === 1) desk.keys[key] = true;
        else if (key === 'shift') desk.keys.shift = true;
        else if ('pvzcbgf '.indexOf(key) >= 0 && key.length === 1) {
          if (!ev.repeat) desk.edges[key] = true;
        } else return;
        ev.preventDefault();
      },
      { passive: false }
    );
    window.addEventListener('keyup', function (ev) {
      var key = (ev.key || '').toLowerCase();
      delete desk.keys[key];
    });
    window.addEventListener('blur', function () {
      desk.keys = Object.create(null);
      desk.fire = desk.aim = false;
    });
    document.addEventListener('pointerlockchange', function () {
      if (!locked()) {
        // Esc gave the mouse back: nothing stays held.
        desk.fire = desk.aim = false;
      }
    });
    document.addEventListener('mousemove', function (ev) {
      if (!playing || !locked()) return;
      desk.turn += ev.movementX || 0;
      desk.range -= (ev.movementY || 0) * RANGE_Y;
    });
    if (viewEl) {
      viewEl.addEventListener('mousedown', function (ev) {
        if (!playing) return;
        if (!locked()) takeMouse();
        if (ev.button === 0) desk.fire = true;
        else if (ev.button === 2) desk.aim = true;
        else return;
        ev.preventDefault();
      });
      viewEl.addEventListener('contextmenu', function (ev) {
        if (playing) ev.preventDefault();
      });
      viewEl.addEventListener(
        'wheel',
        function (ev) {
          if (!playing) return;
          ev.preventDefault();
          ev.stopPropagation();
          if (ev.deltaY) desk.wheel += ev.deltaY < 0 ? 1 : -1;
        },
        { passive: false, capture: true }
      );
    }
    window.addEventListener('mouseup', function (ev) {
      if (ev.button === 0) desk.fire = false;
      else if (ev.button === 2) desk.aim = false;
    });
  }
'''
s = s[:i0] + new + s[i1:]
# stepPad: no longer calls stepPlayer; the frame does
a = """  function stepPad(c, pad, dt, now) {
    if (PLAYER && playing) {
      stepPlayer(c, pad, dt, now);
      return;
    }
"""
assert s.count(a) == 1
s = s.replace(a, """  function stepPad(c, pad, dt, now) {
""")
a = """    var c = lab(),
      pad = activePad();
    if (c && pad) {
      if (pad.id !== padId) {
        // Seen by polling before (or without) the connect event.
        padId = pad.id;
        prev = [];
        toast(CAMERA_HINT, 3200);
      }
      showCross(!playing);
      placeCross();
      stepPad(c, pad, dt, now);
      remember(pad);
    }
    requestAnimationFrame(frame);"""
assert s.count(a) == 1
s = s.replace(a, """    var c = lab(),
      pad = activePad();
    if (c && pad) {
      if (pad.id !== padId) {
        // Seen by polling before (or without) the connect event.
        padId = pad.id;
        prev = [];
        toast(CAMERA_HINT, 3200);
      }
      showCross(!playing);
      placeCross();
    }
    // Player mode takes the pad and the desktop together; otherwise the pad drives the camera.
    if (c && PLAYER && playing) stepPlayer(c, mergeInput(pad ? padInput(pad, now) : null, deskInput()), dt, now);
    else if (c && pad) stepPad(c, pad, dt, now);
    if (pad) remember(pad);
    deskClear();
    requestAnimationFrame(frame);""")
# hint strings
a = "    toast(got + ' · ' + (fpsCam(c) ? FPS_PAD_HINT : PLAYER_PAD_HINT), 4200);"
assert s.count(a) == 1
s = s.replace(a, "    toast(got + ' · ' + (activePad() ? (fpsCam(c) ? FPS_PAD_HINT : PLAYER_PAD_HINT) : DESK_HINT), 4200);")
a = "    TURN_LEAD = 0.5; // rad: how far his turn may run ahead of his body (he turns slowest lying down)"
assert s.count(a) == 1
s = s.replace(a, """    DESK_HINT =
      'Keys: WASD move · Shift run · mouse turn (click the map to take it, Esc gives it back) · left fire · right steady · wheel view reach · G grenade · C crouch · Z prone · F dress / drag · P next · V exit',
    TURN_LEAD = 0.5; // rad: how far his turn may run ahead of his body (he turns slowest lying down)""")
# rumble with no pad
a = "  function rumble(pad, ms, strong, weak) {\n    try {"
assert s.count(a) == 1
s = s.replace(a, "  function rumble(pad, ms, strong, weak) {\n    if (!pad) return;\n    try {")
# stopPlayer gives the mouse back
a = "  function stopPlayer(c, why) {"
assert s.count(a) == 1
s = s.replace(a, """  function stopPlayer(c, why) {
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    desk.fire = desk.aim = false;""")
open(p, 'w', encoding='utf-8').write(s)
print('ok')
