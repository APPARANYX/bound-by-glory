/* Phone drawers and Xbox controller for the BRAID lab.
 *
 * Drawers (phone layout only: html.mobile, set in lab.html's head): the
 * controls, the panels, the map tools and help slide in from the top,
 * right, bottom and left edges. All start closed, one is open at a time,
 * and tapping the map (the scrim) or B closes it.
 *
 * Controller (any layout): the main game's pad conventions where they
 * carry over to a 2D map: standard mapping preferred, 0.16 deadzone with
 * the rest of the stick rescaled, RB fast and LB precision, Menu tap/hold,
 * and a toast when a pad connects or goes. Polled every animation frame,
 * because iOS/WebKit hides a Bluetooth pad until it is used.
 *
 * Player mode (the main game's, battle/camera-controls.js stepPlayer): a
 * Menu tap takes control of a soldier and the pad plays him, in main's
 * mapping carried to a top-down map: LS moves (up is up the screen), L3
 * runs, RS aims where it points (with LT held it steadies: slow fine aim,
 * a long sight line, no running), RT fires, RB readies a grenade (RS then
 * sets the throw, RT throws), A prone, B crouch, Y the fire selector (none
 * on these weapons), Menu tap another man / hold the controls, View hands
 * him back. X, unused in main, dresses or drags the man beside him.
 * Rumble as main: a shot, a throw, a wound. ?player=0 keeps the camera-only
 * controller (Menu tap runs or pauses, X steps).
 *
 * Everything here goes through window.braidLab.controls or the page's own
 * buttons: the battle is only ever touched through those controls.
 */
(function () {
  'use strict';
  var root = document.documentElement,
    mobile = root.classList.contains('mobile');
  function el(id) {
    return document.getElementById(id);
  }
  function lab() {
    return window.braidLab && window.braidLab.controls;
  }

  /* ---- toast ---- */
  var toastEl = el('labToast'),
    toastTimer = 0;
  function toast(msg, ms) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, ms || 2200);
  }

  /* ---- drawers ---- */
  var EDGES = { top: 'edgeTop', right: 'edgeRight', bottom: 'edgeBottom', left: 'edgeLeft' },
    open = null;
  function setDrawer(name) {
    if (!mobile) return;
    if (name === open) name = null;
    open = name;
    for (var k in EDGES) {
      root.classList.toggle('open-' + k, k === name);
      var b = el(EDGES[k]);
      if (b) b.setAttribute('aria-expanded', k === name ? 'true' : 'false');
    }
    root.classList.toggle('drawer-open', !!name);
  }
  function closeDrawer() {
    if (!open) return false;
    setDrawer(null);
    return true;
  }
  if (mobile) {
    Object.keys(EDGES).forEach(function (k) {
      var b = el(EDGES[k]);
      if (b)
        b.addEventListener('click', function () {
          setDrawer(k);
        });
    });
    var scrim = el('drawerScrim');
    if (scrim) scrim.addEventListener('click', closeDrawer);
    window.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeDrawer();
    });
    // Picking a soldier on the map shows him: the panels open on the Inspector.
    var canvas = el('view');
    if (canvas)
      canvas.addEventListener('click', function () {
        setTimeout(function () {
          var c = lab();
          if (c && c.selected()) {
            showTab('inspector');
            toast(c.selected() + ' selected · see Panels, Inspector', 1600);
          }
        }, 0);
      });
    toast('Drag to pan · pinch to zoom · tabs on the edges open the tools', 3200);
  }

  /* ---- panel tabs ---- */
  function tabs() {
    return Array.prototype.slice.call(document.querySelectorAll('.tabs button'));
  }
  function showTab(name) {
    var t = tabs();
    for (var k = 0; k < t.length; k++) if (t[k].getAttribute('data-tab') === name) t[k].click();
  }
  function stepTab(dir) {
    var t = tabs(),
      at = 0;
    for (var k = 0; k < t.length; k++) if (t[k].classList.contains('active')) at = k;
    var next = t[(at + dir + t.length) % t.length];
    next.click();
    toast(next.textContent + ' tab', 900);
  }

  /* ---- controller ---- */
  var DEADZONE = 0.16,
    MENU_HOLD_MS = 650,
    PAN_FAST = 2.5,
    PAN_PRECISION = 0.28;
  // Player mode (main game constants): look rate and its share while aiming, the move point ahead.
  var PLAYER = !/[?&]player=0(&|$)/.test(location.search),
    PLAYER_LOOK_RATE = 2.2,
    PLAYER_ADS_SENSITIVITY = 0.18,
    PLAYER_MOVE_AHEAD = 6,
    ADS_ZOOM = 1.6,
    CAMERA_HINT = PLAYER
      ? 'Xbox controller connected · LS pan · triggers zoom · A select · X run / pause · Menu play a soldier'
      : 'Xbox controller connected · LS pan · triggers zoom · A select · View panels · Menu run',
    PLAYER_PAD_HINT =
      'Xbox: LS move · L3 run · RS aim · LT steady · RT fire · RB grenade · A prone · B crouch · X dress / drag · Menu tap next / hold controls · View exit',
    FPS_PAD_HINT =
      'Xbox: LS forward / strafe · L3 run · RS turn · LT steady · RT fire · RB grenade (RS up / down: range) · A prone · B crouch · X dress / drag · D-pad view reach · Menu next · View exit',
    TURN_LEAD = 0.5; // rad: how far his turn may run ahead of his body (he turns slowest lying down)
  // The player camera: the top-down FPS view turns the controls with him (lab.js playerCamera).
  function fpsCam(c) {
    return !!(c.playerCamera && c.playerCamera() === 'fps');
  }
  function wrap(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function shaped(v) {
    var a = Math.abs(v || 0);
    return a <= DEADZONE ? 0 : (Math.sign(v) * (a - DEADZONE)) / (1 - DEADZONE);
  }
  function value(pad, i) {
    var b = pad.buttons[i];
    return b ? Math.max(b.pressed ? 1 : 0, +b.value || 0) : 0;
  }
  function activePad() {
    if (!navigator.getGamepads) return null;
    var list = navigator.getGamepads(),
      first = null;
    for (var k = 0; k < list.length; k++) {
      var p = list[k];
      if (!p || p.connected === false) continue;
      if (p.mapping === 'standard') return p;
      if (!first) first = p;
    }
    return first;
  }
  var prev = [],
    padId = null,
    menuDown = 0,
    menuHeld = false,
    cross = null;
  function pressed(pad, i) {
    var now = value(pad, i) > 0.5,
      was = !!prev[i];
    return now && !was;
  }
  function remember(pad) {
    prev = [];
    for (var k = 0; k < 17; k++) prev[k] = value(pad, k) > 0.5;
  }
  // The aim point for A: a cross at the screen centre while a pad is in use.
  function showCross(on) {
    if (on && !cross) {
      cross = document.createElement('div');
      cross.setAttribute('aria-hidden', 'true');
      cross.style.cssText =
        'position:fixed;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;z-index:25;pointer-events:none;' +
        'background:linear-gradient(#e7c377,#e7c377) center/2px 100% no-repeat,linear-gradient(#e7c377,#e7c377) center/100% 2px no-repeat;' +
        'opacity:.75;filter:drop-shadow(0 0 2px #000)';
      var vp = el('mapViewport');
      // The cross marks the map's centre, which on the desktop is not the window's.
      if (vp && !mobile) {
        var r = vp.getBoundingClientRect();
        cross.style.left = r.left + r.width / 2 + 'px';
        cross.style.top = r.top + r.height / 2 + 'px';
      }
      document.body.appendChild(cross);
    } else if (!on && cross) {
      cross.remove();
      cross = null;
    }
  }
  function placeCross() {
    if (!cross || mobile) return;
    var vp = el('mapViewport');
    if (!vp) return;
    var r = vp.getBoundingClientRect();
    cross.style.left = r.left + r.width / 2 + 'px';
    cross.style.top = r.top + r.height / 2 + 'px';
  }
  window.addEventListener('gamepadconnected', function (e) {
    padId = e.gamepad.id;
    prev = [];
    toast(CAMERA_HINT, 3200);
  });
  window.addEventListener('gamepaddisconnected', function (e) {
    if (e.gamepad.id !== padId) return;
    padId = null;
    prev = [];
    menuDown = 0;
    menuHeld = false; // a held Menu must not become a phantom tap
    showCross(false);
    // His last input would stand (walking on, firing): he goes back to himself.
    if (playing && lab()) stopPlayer(lab(), 'Controller disconnected · he is himself again');
    toast(mobile ? 'Controller disconnected · touch controls' : 'Controller disconnected', 2200);
  });

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    var c = lab(),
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
    requestAnimationFrame(frame);
  }

  /* Menu: tap / hold (650 ms). The hold fires once (the controls drawer)
     and the release after it is not a tap. Returns true on a tap. */
  function menuTap(pad, now) {
    var menu = value(pad, 9) > 0.5;
    if (menu && !prev[9]) {
      menuDown = now;
      menuHeld = false;
    } else if (menu && !menuHeld && now - menuDown >= MENU_HOLD_MS) {
      menuHeld = true;
      if (mobile) setDrawer('top');
      else toast('Controls are in the header', 1200);
    } else if (!menu && prev[9] && !menuHeld) return true;
    return false;
  }

  function stepPad(c, pad, dt, now) {
    if (PLAYER && playing) {
      stepPlayer(c, pad, dt, now);
      return;
    }
    var ax = pad.axes || [],
      panelsOpen = open === 'right',
      v = c.view();

    /* Menu tap: play a soldier (player mode); with ?player=0, run or pause. */
    if (menuTap(pad, now)) {
      if (PLAYER) startPlayer(c, null);
      else toast(c.toggleRun() ? 'Running' : 'Paused', 900);
    }

    // View: the panels drawer (phone); on the desktop the panels are always out, so it cycles tabs.
    if (pressed(pad, 8)) {
      if (mobile) setDrawer('right');
      else stepTab(1);
    }
    // B: close a drawer, else deselect.
    if (pressed(pad, 1)) {
      if (!closeDrawer() && c.deselect()) toast('Deselected', 800);
    }

    if (panelsOpen) {
      // In the panels: LB / RB change tab, the D-pad and left stick scroll.
      if (pressed(pad, 4)) stepTab(-1);
      if (pressed(pad, 5)) stepTab(1);
      var aside = el('labPanels'),
        sc = shaped(ax[1]) + (value(pad, 13) - value(pad, 12));
      if (aside && sc) aside.scrollTop += sc * 900 * dt;
      return;
    }

    // Left stick pans: a view width every 1.4 s at full tilt. RB fast, LB precision.
    var px = shaped(ax[0]),
      py = shaped(ax[1]);
    if (px || py) {
      var k = (v.w / 1.4) * dt * (value(pad, 5) > 0.5 ? PAN_FAST : value(pad, 4) > 0.5 ? PAN_PRECISION : 1);
      c.pan(px * k, py * k);
    }
    // Zoom: RT in, LT out (analog), or the right stick up / down. Two doublings a second at full.
    var z = value(pad, 7) - value(pad, 6) - shaped(ax[3]);
    if (Math.abs(z) > 0.02) c.zoom(Math.pow(4, z * dt));

    if (pressed(pad, 0)) {
      var id = c.selectCentre();
      toast(id ? id + ' selected · following' : 'Nobody under the cross', 1200);
    }
    // X steps (?player=0); in player builds X runs or pauses and RS click steps.
    if (pressed(pad, 2)) {
      if (PLAYER) toast(c.toggleRun() ? 'Running' : 'Paused', 900);
      else {
        c.step();
        toast('Step', 600);
      }
    }
    if (PLAYER && pressed(pad, 11)) {
      c.step();
      toast('Step', 600);
    }
    if (pressed(pad, 3)) {
      c.fit();
      toast('Whole map', 800);
    }
    if (pressed(pad, 14) || pressed(pad, 15)) {
      var who = c.cycle(pressed(pad, 15) ? 1 : -1);
      if (who) toast(who + ' · following', 1000);
    }
    if (pressed(pad, 12) || pressed(pad, 13)) toast('Speed ' + c.speed(pressed(pad, 12) ? 1 : -1) + '×', 900);
  }

  /* ---- player mode ---- */
  var playing = false,
    pl = null;
  function isNewBattle(b) {
    var cur = window.braidLab.battle();
    return !!cur && cur !== b && cur.order !== b.order;
  }
  function freshPlayer(side) {
    return {
      side: side,
      stance: 0, // main game: possession commits a neutral standing stance
      aim: null,
      ads: false,
      grenade: false,
      grenadeDist: 20,
      fireHeld: false,
      spent: false,
      care: false,
      shots: null,
      pulseAt: 0,
      hp: null,
      lostAt: null
    };
  }
  function startPlayer(c, id) {
    var got = id ? c.possess(id) : c.possess();
    if (!got) {
      toast('Nobody to play here (battle B, or the battle is over)', 1600);
      return false;
    }
    var P = c.player();
    playing = true;
    pl = freshPlayer(P ? P.body.side : 0);
    pl.battle = P ? P.battle : null;
    showCross(false);
    toast(got + ' · ' + (fpsCam(c) ? FPS_PAD_HINT : PLAYER_PAD_HINT), 4200);
    return true;
  }
  function stopPlayer(c, why) {
    if (pl && pl.adsZoomed) c.zoom(1 / ADS_ZOOM);
    c.release();
    playing = false;
    pl = null;
    toast(why || 'Camera · Menu to play a soldier again', 1600);
  }
  // Main game playerRumble: dual-rumble where the pad has it, swallowed where it does not.
  function rumble(pad, ms, strong, weak) {
    try {
      var act = pad.vibrationActuator || (pad.hapticActuators && pad.hapticActuators[0]);
      if (act && act.playEffect)
        act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      else if (act && act.pulse) act.pulse(Math.max(strong, weak), ms);
    } catch (e) {
      /* no rumble on this pad */
    }
  }
  function stepPlayer(c, pad, dt, now) {
    var P = c.player(),
      ax = pad.axes || [];
    // A new battle (Reset, another scenario): nobody of the old one to play.
    if (!P && pl.battle && isNewBattle(pl.battle)) {
      stopPlayer(c, 'New battle · camera · Menu to play a soldier');
      return;
    }
    if (pressed(pad, 8)) {
      stopPlayer(c, 'Camera · he is himself again');
      return;
    }
    if (menuTap(pad, now)) {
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
         with A (main game: the death sequence, A skips it). */
      if (pl.lostAt == null) {
        pl.lostAt = now;
        if (pl.adsZoomed) {
          c.zoom(1 / ADS_ZOOM);
          pl.adsZoomed = false;
          pl.ads = false;
        }
        toast('Your man is down · another soldier in 3 s · A now', 2600);
      }
      if (pressed(pad, 0) || now - pl.lostAt > 3000) {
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
      aiming = value(pad, 6) > 0.35,
      firing = value(pad, 7) > 0.35,
      run = value(pad, 10) > 0.5 && !aiming;
    if (pl.hp != null && m.hp < pl.hp - 0.5) rumble(pad, 230, 0.85, 0.65); // hit
    pl.hp = m.hp;

    // Stance: A prone, B crouch, each a toggle back to standing (main game).
    if (pressed(pad, 0)) pl.stance = pl.stance === 2 ? 0 : 2;
    if (pressed(pad, 1)) pl.stance = pl.stance === 1 ? 0 : 1;
    if (pressed(pad, 3)) toast('No fire selector on this weapon', 900);
    // RB: a grenade ready, or put back. A trigger held when it is chosen must be let go first.
    if (pressed(pad, 5)) {
      if (pl.grenade) pl.grenade = false;
      else if (rt.f.grenades[P.idx] > 0) {
        pl.grenade = true;
        pl.fireHeld = firing;
        toast(
          fpsCam(c)
            ? 'Grenade ready · RS up / down sets the range · RT throws · RB puts it back'
            : 'Grenade ready · RS sets the throw · RT throws · RB puts it back',
          1800
        );
      } else toast('No grenades left', 900);
    }
    // X: dress or drag the man beside him, until X again or nobody is there.
    if (pressed(pad, 2)) {
      pl.care = !pl.care;
      if (pl.care && !c.casualtyNear()) {
        pl.care = false;
        toast('Nobody beside him to help', 900);
      }
    }
    var fps = fpsCam(c);
    /* LT steadies the aim: the view closes in on him (main game: aiming
       down the sights). The FPS view closes in by itself; on the map view
       the zoom is applied once and taken back once, whatever view follows. */
    pl.ads = aiming;
    var wantZoom = aiming && !fps;
    if (wantZoom !== !!pl.adsZoomed) {
      c.zoom(wantZoom ? ADS_ZOOM : 1 / ADS_ZOOM);
      pl.adsZoomed = wantZoom;
    }
    // D-pad up / down in the FPS view: how far ahead he looks (a wider field of view, smaller men).
    if (fps && (pressed(pad, 12) || pressed(pad, 13)))
      toast('View ' + c.viewAhead(pressed(pad, 12) ? 1 : -1) + ' m ahead', 900);
    /* RS x in the FPS view turns him (main game: 2.2 rad/s, 18% while
       steadying); the world turns with him. His turn may lead his body by
       half a radian at most. */
    if (fps) {
      if (pl.yaw == null) pl.yaw = m.heading || 0;
      pl.yaw += shaped(ax[2]) * PLAYER_LOOK_RATE * dt * (aiming ? PLAYER_ADS_SENSITIVITY : 1);
      var lead = wrap(pl.yaw - (m.heading || 0));
      if (lead > TURN_LEAD) pl.yaw = (m.heading || 0) + TURN_LEAD;
      else if (lead < -TURN_LEAD) pl.yaw = (m.heading || 0) - TURN_LEAD;
      pl.yaw = wrap(pl.yaw);
    }

    /* LS: where he goes, 6 m ahead (main game). In the FPS view relative
       to his facing (up is forward, sideways strafes, as main's camera-
       relative move); on the map view up the screen is up the map. */
    var mx = shaped(ax[0]),
      mz = -shaped(ax[1]),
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

    /* RS: where he aims. It points the way (top-down twin stick); with LT
       held it turns the aim slowly instead (main game: aiming cuts the
       look rate to 18%). With a grenade ready it is the throw: direction,
       and 5-40 m by how far it is pushed. */
    var rx = shaped(ax[2]),
      rz = -shaped(ax[3]),
      rl = Math.sqrt(rx * rx + rz * rz);
    if (fps) {
      // He faces where he turned; with a grenade ready RS up / down sets the range (main: pitch).
      pl.aim = pl.yaw;
      if (pl.grenade) pl.grenadeDist = Math.max(5, Math.min(40, pl.grenadeDist + rz * 18 * dt));
    } else if (pl.grenade && rl > 0.2) {
      pl.aim = Math.atan2(rx, rz);
      pl.grenadeDist = 5 + 35 * Math.min(1, rl);
    } else if (aiming) {
      if (pl.aim == null) pl.aim = m.heading || 0;
      pl.aim += rx * PLAYER_LOOK_RATE * PLAYER_ADS_SENSITIVITY * dt;
    } else if (rl > 0) pl.aim = Math.atan2(rx, rz);
    else if (!firing && !pl.grenade) pl.aim = null; // he faces the way he goes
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
      toast('Not thrown: a wall beside him, or 5-40 m only · RB to try again', 1600);
    }
    /* RT: a real trigger (main game playerFireRay). Held, the rifle fires
       as fast as it cycles (0.7 s; the gunner's 0.2 s) until the magazine
       is out; each round goes down the bore, where his body faces, and
       hits what is on that line. Nothing picks a target for him. LT
       steadies him: half the spread. A medic carries no rifle. */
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

  requestAnimationFrame(frame);

  /* The browser, from its user-agent token (on iOS every browser is
     WebKit inside a different app). */
  function browserName() {
    var ua = navigator.userAgent || '';
    if (/EdgiOS|EdgA|Edg\//.test(ua)) return 'Edge';
    if (/CriOS|Chrome\//.test(ua)) return 'Chrome';
    if (/FxiOS|Firefox\//.test(ua)) return 'Firefox';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'other';
  }
  /* Safe-area insets in px, read from a probe element: getComputedStyle
     of a custom property returns the unresolved env() text on WebKit. */
  function safeInsets() {
    var p = document.createElement('div');
    p.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) ' +
      'env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(p);
    var s = getComputedStyle(p),
      out = [
        parseFloat(s.paddingLeft) || 0,
        parseFloat(s.paddingTop) || 0,
        parseFloat(s.paddingRight) || 0,
        parseFloat(s.paddingBottom) || 0
      ];
    p.remove();
    return out;
  }
  function viewportInfo() {
    var vp = el('mapViewport'),
      r = vp && vp.getBoundingClientRect(),
      vv = window.visualViewport;
    return {
      browser: browserName(),
      standalone: !!(
        window.navigator.standalone ||
        (window.matchMedia && matchMedia('(display-mode: standalone)').matches)
      ),
      screen: [screen.width, screen.height],
      inner: [window.innerWidth, window.innerHeight],
      client: [root.clientWidth, root.clientHeight],
      visual: vv ? [vv.width, vv.height, vv.offsetLeft, vv.offsetTop] : null,
      map: r ? [r.left, r.top, r.width, r.height] : null,
      // Wider or taller than the window means something hangs off an edge,
      // and iOS shifts the whole page by the notch inset to scroll to it.
      page: [root.scrollWidth, root.scrollHeight, window.scrollX, window.scrollY],
      safe: safeInsets()
    };
  }
  /* What the Help drawer shows under "Screen": one screenshot of it in
     landscape shows where the page, the map and the notch insets lie. */
  function fillScreenInfo() {
    var t = el('screenInfo');
    if (!t) return;
    var v = viewportInfo(),
      r = function (n) {
        return Math.round(n);
      },
      rows = [
        ['browser', v.browser + (v.standalone ? ' (home screen)' : '')],
        ['screen', r(v.screen[0]) + ' × ' + r(v.screen[1])],
        ['window', r(v.inner[0]) + ' × ' + r(v.inner[1])],
        [
          'visual',
          v.visual
            ? r(v.visual[0]) + ' × ' + r(v.visual[1]) + ' at ' + r(v.visual[2]) + ',' + r(v.visual[3])
            : '—'
        ],
        ['map', v.map ? r(v.map[2]) + ' × ' + r(v.map[3]) + ' at ' + r(v.map[0]) + ',' + r(v.map[1]) : '—'],
        ['page', r(v.page[0]) + ' × ' + r(v.page[1]) + ' scrolled ' + r(v.page[2]) + ',' + r(v.page[3])],
        ['safe L T R B', v.safe.map(r).join(' ')]
      ];
    t.innerHTML = rows
      .map(function (row) {
        return '<tr><td>' + row[0] + '</td><td>' + row[1] + '</td></tr>';
      })
      .join('');
  }
  if (mobile) {
    window.addEventListener('resize', fillScreenInfo);
    window.addEventListener('orientationchange', function () {
      setTimeout(fillScreenInfo, 300);
    });
    var helpTab = el('edgeLeft');
    if (helpTab) helpTab.addEventListener('click', fillScreenInfo);
    setTimeout(fillScreenInfo, 0);
  }

  // For automated checks, real-device diagnostics and the console.
  window.braidMobile = {
    mobile: mobile,
    open: function () {
      return open;
    },
    viewport: viewportInfo,
    setDrawer: setDrawer,
    closeDrawer: closeDrawer,
    // Player mode: is a soldier being played, and the input state.
    playing: function () {
      return playing;
    },
    playerState: function () {
      return pl;
    }
  };
})();
