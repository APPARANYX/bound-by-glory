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
  /* drawerClose (Ivan 2026-12-17): on a desktop the top panels stayed open
     with nothing to close them but their own title, and Esc (which the help
     promises) only worked in the phone layout. Now each drawer has a close
     (x) button where a mouse is present (the phone layout keeps its edge
     tabs and map tap), each open "Scenario & setup" / "Weather" panel of
     the desktop layout has one too, and Esc closes the open drawer or the
     last open panel (not while the mouse is taken by a played man: then
     Esc gives the mouse back, as before). ?drawerClose=0: as before. */
  var DRAWER_CLOSE = !/[?&]drawerClose=(0|false|off)(&|$)/i.test(location.search);
  if (DRAWER_CLOSE) root.classList.add('drawer-close');
  function closeButton(label, onClose) {
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'drawer-x';
    x.setAttribute('aria-label', label);
    x.title = label + ' (Esc)';
    x.textContent = '\u00d7';
    x.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      onClose();
    });
    return x;
  }
  if (DRAWER_CLOSE && !mobile) {
    var panels = Array.prototype.slice.call(document.querySelectorAll('details.setup'));
    panels.forEach(function (d) {
      var sum = d.querySelector('summary');
      d.insertBefore(
        closeButton('Close ' + (sum ? sum.textContent : 'the panel'), function () {
          d.open = false;
          if (sum) sum.focus();
        }),
        sum ? sum.nextSibling : d.firstChild
      );
    });
    // The panels in the order they were opened (Kit 7815198484): Esc closes the one opened last.
    var opened = panels.filter(function (d) {
      return d.open;
    });
    panels.forEach(function (d) {
      d.addEventListener('toggle', function () {
        var at = opened.indexOf(d);
        if (at >= 0) opened.splice(at, 1);
        if (d.open) opened.push(d);
      });
    });
    window.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || document.pointerLockElement) return;
      for (var k = opened.length - 1; k >= 0; k--)
        if (opened[k].open && !opened[k].hidden) {
          opened[k].open = false;
          return;
        }
    });
  }
  var EDGES = { top: 'edgeTop', right: 'edgeRight', bottom: 'edgeBottom', left: 'edgeLeft' },
    open = null;
  function setDrawer(name) {
    if (!mobile || (name && root.classList.contains('clean-screen'))) return;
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
    var cleanScreen = el('cleanScreen');
    cleanScreen.addEventListener('click', function () {
      var hide = !root.classList.contains('clean-screen');
      closeDrawer();
      // playerHud: play goes on (stick and Run stay); without it the eye button ends his touch input.
      if (!root.classList.contains('hud-on')) {
        touchRelease();
        cancelRun();
      }
      root.classList.toggle('clean-screen', hide);
      cleanScreen.setAttribute('aria-label', hide ? 'Show UI' : 'Hide UI');
    });
    var scrim = el('drawerScrim');
    if (scrim) scrim.addEventListener('click', closeDrawer);
    window.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !(DRAWER_CLOSE && document.pointerLockElement)) closeDrawer();
    });
    if (DRAWER_CLOSE) {
      // A x in each drawer: in its tab row (Panels), title row (controls), tool row's start or help's corner.
      var homes = { top: 'labHeader', right: 'labPanels', bottom: 'mapTools', left: 'helpDrawer' };
      Object.keys(homes).forEach(function (k) {
        var d = el(homes[k]);
        if (!d) return;
        var x = closeButton('Close the drawer', closeDrawer);
        if (k === 'top') {
          var tag = d.querySelector('.tag');
          d.insertBefore(x, tag ? tag.nextSibling : d.firstChild);
        } else if (k === 'right') (d.querySelector('.tabs') || d).appendChild(x);
        else d.insertBefore(x, d.firstChild); // map tools: at the left end, clear of Play

        x.classList.add('drawer-x-' + k);
      });
    }
    // Picking a soldier on the map shows him: the panels open on the Inspector.
    var canvas = el('view');
    if (canvas)
      canvas.addEventListener('click', function () {
        setTimeout(function () {
          var c = lab();
          if (playing) return; // in play a tap is not a pick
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
  var PLAYER = !/[?&]player=(0|false|off)(&|$)/i.test(location.search),
    /* playerGait (Ivan 2026-12-15): no Run walks (1.5 m/s), hold Run runs (2.8 m/s, today's pace), tap then
       hold Run sprints (4.7 m/s). Blown in a sprint he settles to a run, and sprints again only from a fresh
       tap-and-hold once he has his breath back (REARM). ?playerGait=0: Run sprints, no Run is 2.8 m/s, as before. */
    PLAYER_GAIT = !/[?&]playerGait=(0|false|off)(&|$)/i.test(location.search) && !!window.BraidRunGesture,
    /* Stand to sprint (Ivan 2026-12-15): a fresh sprint gesture while crouched or prone stands him up first, in
       place, over the battle's own stand-up (battle/core-runtime.js BattlePostureTiming: prone to crouch 1.8 s
       at 1.35x, crouch to stand 1.1 s at 1.5x) played RISE_RATE times faster; he sprints once upright if Run is
       still held and his breath allows. ?riseRate=<x> tunes the speed-up (1.5 to start). */
    RISE_RATE = (function () {
      var m = /[?&]riseRate=([0-9.]+)/.exec(location.search),
        v = m ? +m[1] : 1.5;
      return v >= 0.5 && v <= 4 ? v : 1.5;
    })(),
    RISE = {
      crouch: 1.1 / 1.5 / RISE_RATE,
      prone: (1.8 / 1.35 + 1.1 / 1.5) / RISE_RATE
    },
    /* Prone rolls (Ivan 2026-12-15, proneRoll enabled, player only): Q / D-pad left rolls him left, E / D-pad right
       right, one press one roll, from a settled prone. The clips (tools/sprite-baker/library.js: Rolling Left
       While Aiming Rifle, Rifle Prone Rolling Right) carry his hips sideways along LAT, metres at 24 even steps
       over dur (the US bake; GE within 0.03 m), compressed to 1.0 s: the clip's 24 frames play across it and
       the travel is the clip's own. The world moves him there through its own movement and walls
       (it.roll: the point on that path now), so a wall stops the roll short; the clip plays to its end.
       The roll is drawn only by the sprite atlas (?spriteAtlas=1): with the atlas off the procedural figure
       shows the world's sideways move and no roll. */
    PRONE_ROLL = PLAYER && !/[?&]proneRoll=(0|off|false)(&|$)/i.test(location.search),
    ROLL = {
      right: {
        dur: 1, // Ivan 2026-12-15 (#980): every roll takes exactly 1.0 game second (authored 3.27 s)
        lat: [
          0.01, 0.02, 0.04, 0.09, 0.17, 0.26, 0.35, 0.42, 0.48, 0.52, 0.57, 0.62, 0.68, 0.74, 0.82, 0.89,
          0.96, 1.01, 1.03, 1.03, 1.03, 1.02, 1.02, 1.02
        ]
      },
      left: {
        dur: 1, // authored 2.5 s
        lat: [
          0.01, 0.06, 0.14, 0.23, 0.31, 0.38, 0.45, 0.5, 0.55, 0.61, 0.7, 0.82, 0.93, 1.0, 1.04, 1.09, 1.14,
          1.17, 1.17, 1.16, 1.14, 1.12, 1.11, 1.12
        ]
      }
    },
    PLAYER_LOOK_RATE = 2.2,
    PLAYER_ADS_SENSITIVITY = 0.18,
    ELEV_WHEEL = !/[?&]elevWheel=(0|false|off)(&|$)/i.test(location.search),
    /* padElev (Ivan 2026-12-18, #905 7859432157): with elevWheel on, the Xbox D-pad up / down in the FPS view
       sets the bullet's elevation one wheel step a press, as the wheel does (and shows the dial).
       ?padElev=0: the D-pad keeps the view's reach, as before. */
    PAD_ELEV = ELEV_WHEEL && !/[?&]padElev=(0|false|off)(&|$)/i.test(location.search),
    DEG = 180 / Math.PI,
    PLAYER_MOVE_AHEAD = 6,
    ADS_ZOOM = 1.6,
    /* steadySwap (Ivan 2026-12-18, #905 7860583205): two steady buttons, the same slowed aim either way.
       LT steadies and draws the view out (the long look, lab.js adsOut); LB steadies and closes in
       ADS_ZOOM (1.6x). On the map view LT zooms out 1/ADS_ZOOM and LB in ADS_ZOOM.
       ?steadySwap=0: LT alone steadies, as before (LB unused in play). */
    STEADY_SWAP = !/[?&]steadySwap=(0|false|off)(&|$)/i.test(location.search),
    STEADY_HINT = STEADY_SWAP ? 'LT steady out · LB steady in' : 'LT steady',
    CAMERA_HINT = PLAYER
      ? 'Xbox controller connected · LS pan · triggers zoom · A select · X run / pause · Menu play a soldier'
      : 'Xbox controller connected · LS pan · triggers zoom · A select · View panels · Menu run',
    PLAYER_PAD_HINT =
      'Xbox: LS move · hold L3 run · tap then hold L3 sprint · RS aim · ' +
      STEADY_HINT +
      ' · RT fire · RB grenade · A prone · B crouch · X dress / drag · Menu tap next / hold controls · View exit',
    FPS_PAD_HINT =
      'Xbox: LS forward / strafe · hold L3 run · tap then hold L3 sprint · RS turn · ' +
      STEADY_HINT +
      ' · RT fire · RB grenade (RS up / down: range) · A prone · B crouch · X dress / drag · D-pad view reach · Menu next · View exit',
    DESK_HINT =
      'Keys: WASD walk · hold Shift run · tap then hold Shift sprint · mouse turn (click the map to take it, Esc gives it back) · left fire · right steady · wheel bullet elevation · G grenade · C crouch · Z prone · F dress / drag · P next · V exit',
    TURN_LEAD = 0.5; // rad: how far his turn may run ahead of his body (he turns slowest lying down)
  // proneRoll enabled: the roll keys in the controls toast.
  if (PRONE_ROLL) {
    DESK_HINT += ' · Q / E roll (prone)';
    PLAYER_PAD_HINT += ' · D-pad left / right roll (prone)';
    FPS_PAD_HINT += ' · D-pad left / right roll (prone)';
  }
  if (PAD_ELEV) FPS_PAD_HINT = FPS_PAD_HINT.replace('D-pad view reach', 'D-pad up / down bullet elevation');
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
    /* On the phone his last input would stand (walking on, firing): he goes
       back to himself. On the desktop the keyboard and mouse play on. */
    if (playing && lab() && mobile) stopPlayer(lab(), 'Controller disconnected · he is himself again');
    /* padHidesTouch: the touch controls are back, so the panels come back too (the eye button had hidden
       touch Play with them); a phone left with no pad must never be left with no way to play. */
    if (mobile && PAD_HIDES_TOUCH && root.classList.contains('clean-screen')) {
      root.classList.remove('clean-screen');
      var eye = el('cleanScreen');
      if (eye) eye.setAttribute('aria-label', 'Hide UI');
    }
    toast(mobile ? 'Controller disconnected · touch controls' : 'Controller disconnected', 2200);
  });

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    var c = lab(),
      pad = activePad();
    if (c && PLAYER && c.takeDrop) {
      const jump = c.takeDrop();
      if (jump && (!pl || !pl.dropping || pl.battle !== jump.battle)) {
        letGo();
        touchRelease();
        pl = freshPlayer((jump.pilot || jump.landed).side);
        pl.battle = jump.battle;
        pl.dropping = playing = true;
        showCross(false);
        if (jump.pilot)
          toast(
            pad
              ? 'Steer · left stick · View to exit'
              : TOUCH_PLAYER
                ? 'Steer with the stick'
                : 'Steer · WASD · V to exit',
            3600
          );
      }
      if (pl && pl.dropping) {
        if (!jump) stopPlayer(c, 'Back to the map');
        else if (jump.landed) {
          pl.dropping = false;
          pl.spent = true; // release a held trigger before firing on foot
          toast(
            jump.landed.id + (pad || TOUCH_PLAYER ? ' · on foot' : ' · on foot · click the map to aim'),
            2000
          );
        }
      }
    }
    if (c && pad) {
      if (pad.id !== padId) {
        // Seen by polling before (or without) the connect event.
        padId = pad.id;
        prev = [];
        toast(CAMERA_HINT, 3200);
      }
      showCross(!playing && !root.classList.contains('clean-screen'));
      placeCross();
    }
    // Player mode takes the pad and the desktop together; otherwise the pad drives the camera.
    // The pad is polled: its L3 edges are found here, once a frame.
    if (c && PLAYER && playing && pl && !pl.dropping && pl.gesture) {
      var l3 = !!pad && value(pad, 10) > 0.5;
      if (pl.padHold) {
        // After a cancel an L3 still held stays dead until it is let go (review #970): no new press from it.
        if (!l3) pl.padHold = false;
        pl.padRun = false;
      } else {
        if (l3 && !pl.padRun) runPress();
        else if (!l3 && pl.padRun) runRelease();
        pl.padRun = l3;
      }
    }
    // An airborne player keeps the stick on foot. A View press giving him
    // back must not also switch tabs in the map controls later this frame.
    const dropPad = pl && pl.dropping != null;
    if (c && PLAYER && playing)
      stepPlayer(
        c,
        mergeInput(
          mergeInput(pad ? padInput(pad, now) : null, deskInput()),
          TOUCH_PLAYER ? touchInput() : null
        ),
        dt,
        now
      );
    if (TOUCH_PLAYER) showTouch(pad);
    /* The pad's map controls (Menu plays, pan, zoom, select). padHidesTouch: on the phone too, outside
       play, since the touch Play is gone while a pad is connected; in play stepPlayer has the pad. */
    if (c && pad && !dropPad && (!TOUCH_PLAYER || (PAD_HIDES_TOUCH && !playing))) stepPad(c, pad, dt, now);
    if (pad) remember(pad);
    deskClear();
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
      lostAt: null,
      gesture: PLAYER_GAIT ? window.BraidRunGesture.create() : null,
      padRun: false,
      padHold: false
    };
  }
  function startPlayer(c, id, fromDesk) {
    var got = id ? c.possess(id) : c.possess();
    if (!got) {
      toast('Nobody to play here (battle B, or the battle is over)', 1600);
      return false;
    }
    var P = c.player();
    playing = true;
    touchRelease(); // a new soldier: nothing held over from the last one
    pl = freshPlayer(P ? P.body.side : 0);
    pl.battle = P ? P.battle : null;
    showCross(false);
    toast(
      got +
        ' · ' +
        (fromDesk === 'touch'
          ? TOUCH_HINT
          : fromDesk
            ? DESK_HINT
            : fpsCam(c)
              ? FPS_PAD_HINT
              : PLAYER_PAD_HINT),
      4200
    );
    return true;
  }
  function stopPlayer(c, why) {
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    desk.fire = desk.aim = false;
    if (pl && pl.adsZoomed) c.zoom(1 / pl.adsZoomed);
    letGo();
    if (pl && pl.dropping) c.steerDrop(pl.battle, 0, 0, true);
    else c.release();
    playing = false;
    pl = null;
    touchRelease();
    toast(why || 'Camera · Menu to play a soldier again', 1600);
  }
  // Main game playerRumble: dual-rumble where the pad has it, swallowed where it does not.
  function rumble(pad, ms, strong, weak) {
    if (!pad) return;
    try {
      var act = pad.vibrationActuator || (pad.hapticActuators && pad.hapticActuators[0]);
      if (act && act.playEffect)
        act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      else if (act && act.pulse) act.pulse(Math.max(strong, weak), ms);
    } catch (e) {
      /* no rumble on this pad */
    }
  }
  /* ---- one input frame for player mode ----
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
      rollLeft: false, // proneRoll enabled: Q / D-pad left, a press (not a hold)
      rollRight: false, // E / D-pad right
      selector: false,
      grenade: false,
      care: false,
      reach: 0,
      aiming: false,
      aimIn: false, // steadySwap: LB, steadying with the view closed in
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
    inp.rollLeft = pressed(pad, 14);
    inp.rollRight = pressed(pad, 15);
    inp.selector = pressed(pad, 3);
    inp.grenade = pressed(pad, 5);
    inp.care = pressed(pad, 2);
    inp.reach = (pressed(pad, 12) ? 1 : 0) - (pressed(pad, 13) ? 1 : 0);
    inp.aimIn = STEADY_SWAP && value(pad, 4) > 0.5;
    inp.aiming = value(pad, 6) > 0.35 || inp.aimIn;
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
    if (pl.dropping) {
      // North is up during descent. No ground actions or soldier cycling until the handoff.
      c.steerDrop(pl.battle, inp.mx, inp.mz);
      return;
    }
    if (inp.next) {
      var nx = c.next(pl.side);
      if (nx) {
        if (pl.adsZoomed) c.zoom(1 / pl.adsZoomed);
        var keep = pl.battle;
        letGo();
        touchRelease();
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
          c.zoom(1 / pl.adsZoomed);
          pl.adsZoomed = 0;
          pl.ads = false;
        }
        toast('Your man is down · another soldier in 3 s · A or Space now', 2600);
      }
      if (inp.skip || now - pl.lostAt > 3000) {
        var side = pl.side,
          got = c.next(side);
        if (got) {
          var kept = pl.battle;
          letGo();
          touchRelease();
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
      aimIn = aiming && !!inp.aimIn, // steadySwap: LB closes in, LT draws out
      firing = inp.firing,
      run = inp.run && !aiming,
      gait = run ? 'sprint' : 'run'; // ?playerGait=0: today's two paces
    // The gesture is fed by the press and release events themselves (runPress / runRelease), so a quick tap
    // between two frames still counts.
    if (pl.gesture) gait = pl.gesture.gait(m.stamina, aiming);
    /* The frame a tap-then-hold becomes a sprint (the gesture's own edge, after a blown or not-yet-rearmed
       press has been demoted to a run): the only moment a stand-up to sprint may start. A sprint already held
       never starts one, so C or Z during a sprint, or during the rise, keeps the stance asked for. */
    var mode = pl.gesture ? pl.gesture.state() : null,
      freshSprint = mode === 'sprint' && pl.modeWas !== 'sprint';
    pl.modeWas = mode;
    if (pl.hp != null && m.hp < pl.hp - 0.5) rumble(pad, 230, 0.85, 0.65); // hit
    pl.hp = m.hp;
    pl.body = m; // the body his rise and roll marks are on (letGo clears them when he leaves it)

    /* Prone roll (proneRoll enabled): a press of Q / E (D-pad left / right) from a settled prone rolls him one roll
       sideways, square to the way he faces. While it lasts he keeps his facing, and stance keys, the stand-up
       to a sprint, the trigger and grenades wait; a held key never rolls again (presses only). The body carries
       rollAt / rollDur / rollSide / rollHeading for the renderer only; the world reads only it.roll. */
    var bt = P.battle.time;
    if (pl.roll && (m.stance !== 'prone' || bt < pl.roll.at)) endRoll(m);
    // Input ends on the original tick. The Lab polls between steps, while the last
    // stretch of travel is still being drawn. Let just the visual marker finish.
    if (pl.roll && bt >= pl.roll.at + pl.roll.dur) pl.roll = null;
    if (!pl.roll && m.rollAt != null && (m.stance !== 'prone' || bt >= m.rollAt + m.rollDur - 1e-9))
      endRoll(m);
    if (
      !pl.roll &&
      PRONE_ROLL &&
      inp.rollLeft !== inp.rollRight &&
      pl.stance === 2 &&
      m.stance === 'prone' &&
      !pl.rise &&
      (m.stanceAt == null || bt - m.stanceAt >= 0.65)
    ) {
      var side = inp.rollRight ? 'right' : 'left',
        h = m.heading || 0;
      pl.roll = {
        at: bt,
        dur: ROLL[side].dur,
        lat: ROLL[side].lat,
        // his right, square to his facing (forward is (sin h, cos h)); a left roll goes the other way
        ux: Math.cos(h) * (side === 'right' ? 1 : -1),
        uz: -Math.sin(h) * (side === 'right' ? 1 : -1),
        x0: m.x,
        z0: m.z,
        h: h
      };
      // As in Defold, the first displayed hip movement belongs to the next step.
      m.rollAt = BraidPresentation.actionTime(P.battle, 1);
      m.rollDur = pl.roll.dur;
      m.rollSide = side;
      m.rollHeading = h;
    }
    var rolling = !!pl.roll;
    if (rolling) {
      inp.prone = inp.crouch = inp.grenade = false;
      freshSprint = false;
      firing = false;
    }

    // Stance: A / Z prone, B / C crouch, each a toggle back to standing (main game).
    if (inp.prone) pl.stance = pl.stance === 2 ? 0 : 2;
    if (inp.crouch) pl.stance = pl.stance === 1 ? 0 : 1;
    /* Stand to sprint: on a fresh sprint gesture (freshSprint), from crouched or prone. He holds his place while
       he gets up (the stand-up is drawn in place), then the gesture decides: still held with breath, a sprint;
       let go or cancelled, a walk. Another stance key during the rise ends it there, and he keeps that stance
       until a new tap-then-hold. The body carries riseAt / riseDur for the renderer only (atlas.js,
       sprites.js); the world never reads them. */
    if (pl.rise && (pl.stance !== 0 || bt < pl.rise.at)) endRise(m);
    if (!pl.rise && PLAYER_GAIT && freshSprint && gait === 'sprint' && pl.stance !== 0) {
      var riseDur = RISE[pl.stance === 2 ? 'prone' : 'crouch'];
      pl.rise = { at: bt, dur: riseDur };
      m.riseAt = bt;
      m.riseDur = riseDur;
      pl.stance = 0;
    }
    var rising = false;
    if (pl.rise) {
      // Up once the world has him standing and the stand-up has played from when it took his stance.
      rising =
        m.stance !== 'stand' || m.stanceAt == null || bt < Math.max(m.stanceAt, pl.rise.at) + pl.rise.dur;
      if (!rising) endRise(m);
      else gait = 'walk'; // no sprint until he is upright
    }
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
    // pl.adsZoomed: the zoom applied on the map view (0: none), taken back by dividing it out.
    var wantZoom = aiming && !fps ? (STEADY_SWAP && !aimIn ? 1 / ADS_ZOOM : ADS_ZOOM) : 0;
    if (wantZoom !== (pl.adsZoomed || 0)) {
      if (pl.adsZoomed) c.zoom(1 / pl.adsZoomed);
      if (wantZoom) c.zoom(wantZoom);
      pl.adsZoomed = wantZoom;
    }
    /* elevWheel (Ivan 2026-12-18, #905 7850796628): in the FPS view the mouse wheel sets the bullet's
       elevation, +-45 deg (fine steps near level: 0.25 deg within 3, 1 deg within 10, then 5), for arcing a
       round or shooting lower; the Lab shows a brief dial. ?elevWheel=0: the wheel is the view's reach, as
       before. The D-pad sets it too (padElev), or keeps the view's reach with ?padElev=0. */
    if (ELEV_WHEEL && fps && inp.reach && (!inp.pad || PAD_ELEV)) {
      var e0 = (pl.elev || 0) * DEG,
        stp =
          Math.abs(e0) < 3 - 1e-9 || (Math.abs(e0) <= 3 + 1e-9 && inp.reach > 0 !== e0 > 0)
            ? 0.25
            : Math.abs(e0) < 10 - 1e-9 || (Math.abs(e0) <= 10 + 1e-9 && inp.reach > 0 !== e0 > 0)
              ? 1
              : 5;
      pl.elev = Math.max(-45, Math.min(45, Math.round((e0 + (inp.reach > 0 ? stp : -stp)) * 4) / 4)) / DEG;
    } else if (fps && inp.reach) toast('View ' + c.viewAhead(inp.reach > 0 ? 1 : -1) + ' m ahead', 900);
    else if (inp.reach && !inp.pad) c.zoom(inp.reach > 0 ? 1.25 : 0.8); // map view: the wheel zooms
    /* Turning in the FPS view: RS x at 2.2 rad/s, or the mouse (main game:
       0.0022 rad a pixel), both 18% while steadying; the world turns with
       him. His turn may lead his body by half a radian at most. */
    var sens = aiming ? PLAYER_ADS_SENSITIVITY : 1;
    if (fps) {
      if (pl.yaw == null) pl.yaw = m.heading || 0;
      /* The mouse's turn is exact (0.0022 rad a pixel): what runs past
         the lead is owed and paid out as his body comes round. The
         stick's rate is not owed. */
      pl.owed = (pl.owed || 0) + inp.turn * sens;
      pl.yaw += inp.turnRate * PLAYER_LOOK_RATE * dt * sens + pl.owed;
      pl.owed = 0;
      var lead = wrap(pl.yaw - (m.heading || 0));
      if (lead > TURN_LEAD) {
        if (inp.turn || pl.paying) pl.owed = lead - TURN_LEAD;
        pl.yaw = (m.heading || 0) + TURN_LEAD;
      } else if (lead < -TURN_LEAD) {
        if (inp.turn || pl.paying) pl.owed = lead + TURN_LEAD;
        pl.yaw = (m.heading || 0) - TURN_LEAD;
      }
      pl.paying = Math.abs(pl.owed) > 1e-9;
      pl.yaw = wrap(pl.yaw);
    }

    /* LS / WASD: where he goes, 6 m ahead (main game). In the FPS view
       relative to his facing (forward, back, strafe, as main's camera-
       relative move); on the map view up the screen is up the map. */
    var mx = inp.mx,
      mz = inp.mz,
      ml = Math.sqrt(mx * mx + mz * mz),
      move = null;
    if (ml > 0.05 && !rising) {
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
        mode: pl.stance === 2 ? 'crawl' : gait === 'sprint' ? 'dash' : gait === 'run' ? 'walk' : 'slow'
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
    } else if (aiming) {
      if (pl.aim == null) pl.aim = m.heading || 0;
      pl.aim += rx * PLAYER_LOOK_RATE * PLAYER_ADS_SENSITIVITY * dt;
    } else if (rl > 0) pl.aim = Math.atan2(rx, rz);
    else if (!firing && !pl.grenade && !pl.mouseAim) pl.aim = null; // he faces the way he goes
    if (inp.turn)
      pl.mouseAim = true; // the mouse keeps the facing it set
    else if (rl > 0) pl.mouseAim = false;
    if (!fps && pl.grenade && inp.range)
      pl.grenadeDist = Math.max(5, Math.min(40, pl.grenadeDist + inp.range));
    var aim = pl.aim != null ? pl.aim : firing || pl.grenade ? m.heading || 0 : null;
    /* Rolling: his facing held, and a move square to it toward the point on the clip's path 0.1 s ahead. The
       world takes each tick's pace from what is left to that point (it.roll), so a slow frame never carries
       him past the path; against a wall it stops him, and the clip still plays out. */
    var rollTo = null;
    if (rolling) {
      var R = pl.roll,
        lat = function (t) {
          // the clip's lateral offset at t s (frame k ends at (k + 1) / 24 of the clip), 0 at its start
          var f = (Math.max(0, Math.min(R.dur, t)) / R.dur) * R.lat.length - 1;
          if (f < 0) return R.lat[0] * (f + 1);
          var i = Math.min(R.lat.length - 2, Math.floor(f));
          return R.lat[i] + (R.lat[i + 1] - R.lat[i]) * Math.min(1, f - i);
        },
        to = lat(bt - R.at + 0.1);
      rollTo = { x: R.x0 + R.ux * to, z: R.z0 + R.uz * to, ux: R.ux, uz: R.uz };
      aim = R.h;
      move = { x: m.x + R.ux * PLAYER_MOVE_AHEAD, z: m.z + R.uz * PLAYER_MOVE_AHEAD, mode: 'crawl' };
    }

    /* Fast crawl (Ivan 2026-12-15): prone with Run held (Shift, L3 or touch Run; a held sprint too), he crawls
       1.5x as fast in every direction (world PLAYER_FAST_CRAWL). Steadying his aim, or getting up to a
       sprint, he does not. ?playerGait=0: the crawl as before. */
    var fast =
      PLAYER_GAIT &&
      !!move &&
      !rolling &&
      pl.stance === 2 &&
      !rising &&
      (gait === 'run' || gait === 'sprint');
    /* Backward prone crawl at the forward crawl's pace (Ivan 2026-12-15, #980): the world's facing penalty is
       waived for his straight-back crawl only (it.evenCrawl). ?playerGait=0: the penalty as before. */
    var evenCrawl = PLAYER_GAIT && !!move && !rolling && pl.stance === 2;
    var p = {
        move: move,
        aim: aim,
        stance: pl.stance,
        fire: 0,
        treat: -1,
        drag: -1,
        fast: fast,
        roll: rollTo,
        evenCrawl: evenCrawl
      },
      view = { aim: aim, long: aiming, close: aimIn, grenade: null };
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
      // A medic fires his pistol when he carries one (world medicProtect); firing at an enemy in sight of one
      // costs him his protection.
      if (m.role === 4 && !m.sidearm) {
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
    if (ELEV_WHEEL) p.elev = pl.elev || 0;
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
  /* The Run gesture cleared with no release (focus or pointer lock lost, a touch cancelled): no tap arms a
     sprint, and the next frame starts from nothing held. */
  function cancelRun() {
    if (pl && pl.gesture) {
      pl.gesture.cancel();
      pl.padRun = false;
      pl.padHold = true; // an L3 held through the cancel must be released before it counts again
    }
    touch.run = false;
  }
  /* Leaving his man (exit, the next soldier, his man down): a rise or roll in progress ends with him, so no
     render mark stays on a body the player no longer drives (review #979). */
  function letGo() {
    if (pl && pl.body) {
      endRise(pl.body);
      endRoll(pl.body);
      pl.body = null;
    }
  }
  // The roll is over (played out, or he is no longer prone): the renderer's marks go with it.
  function endRoll(m) {
    if (pl) pl.roll = null;
    if (m) m.rollAt = m.rollDur = m.rollSide = m.rollHeading = undefined;
  }
  // The stand-up to a sprint is over (upright, or another stance asked for): the renderer's marks go with it.
  function endRise(m) {
    if (pl) pl.rise = null;
    if (m) m.riseAt = m.riseDur = undefined;
  }
  /* Run press and release edges, from the events (keydown without repeat, pointerdown / up) or the pad's
     polled L3, on the page clock. */
  function runPress() {
    if (playing && pl && pl.gesture) pl.gesture.press(performance.now());
  }
  function runRelease() {
    if (playing && pl && pl.gesture) pl.gesture.release(performance.now());
  }

  /* ---- touch player (playerGait): Play, a move stick, Run, Exit ----
     On a touch screen (html.mobile, or ?touchPlayer=1 to try it with a mouse) a Play button takes a soldier.
     Playing: drag the stick (left) to move, hold Run (right) to run, tap then hold Run to sprint, the same
     gesture as Shift and L3, fed by the same press edges. A cancelled touch (the system took it), the page
     losing focus or being hidden, Exit and a change of soldier all clear Run without a release. */
  var TOUCH_HINT = 'stick moves · hold Run to run · tap then hold Run to sprint · Exit gives him back';
  var TOUCH_PLAYER = PLAYER && (mobile || /[?&]touchPlayer=1\b/.test(location.search)),
    touch = { run: false, mx: 0, mz: 0, stickId: null, runId: null, ui: null };
  function touchInput() {
    var inp = blankInput();
    inp.run = touch.run;
    inp.mx = touch.mx;
    inp.mz = touch.mz;
    return inp;
  }
  function touchControls() {
    if (!TOUCH_PLAYER || touch.ui) return;
    var mk = function (id, css, text) {
      var b = document.createElement('div');
      b.id = id;
      b.textContent = text || '';
      b.style.cssText =
        'position:fixed;z-index:40;touch-action:none;user-select:none;-webkit-user-select:none;' +
        'display:flex;align-items:center;justify-content:center;font:600 14px sans-serif;color:#f5e6ad;' +
        'background:rgba(20,26,20,.55);border:1px solid rgba(245,230,173,.6);' +
        css;
      document.body.appendChild(b);
      return b;
    };
    var pad = 'env(safe-area-inset-bottom, 0px)';
    var ui = (touch.ui = {
      play: mk(
        'touchPlay',
        'right:16px;bottom:calc(16px + ' + pad + ');padding:10px 16px;border-radius:8px;',
        'Play'
      ),
      exit: mk(
        'touchExit',
        'left:16px;top:calc(12px + env(safe-area-inset-top, 0px));padding:8px 12px;border-radius:8px;',
        'Exit'
      ),
      stick: mk(
        'touchStick',
        'left:18px;bottom:calc(18px + ' + pad + ');width:132px;height:132px;border-radius:50%;'
      ),
      knob: null,
      run: mk(
        'touchRun',
        'right:22px;bottom:calc(30px + ' + pad + ');width:92px;height:92px;border-radius:50%;',
        'Run'
      )
    });
    ui.knob = document.createElement('div');
    ui.knob.style.cssText =
      'position:absolute;left:41px;top:41px;width:50px;height:50px;border-radius:50%;background:rgba(245,230,173,.55);pointer-events:none;';
    ui.stick.appendChild(ui.knob);
    var stop = function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    };
    ui.play.addEventListener('pointerdown', function (ev) {
      stop(ev);
      var c = lab();
      if (c && !playing) startPlayer(c, null, 'touch');
      showTouch();
    });
    ui.exit.addEventListener('pointerdown', function (ev) {
      stop(ev);
      var c = lab();
      if (c && playing) stopPlayer(c);
      showTouch();
    });
    var stickAt = function (ev) {
      var r = ui.stick.getBoundingClientRect(),
        R = r.width / 2,
        dx = (ev.clientX - (r.left + R)) / R,
        dz = (ev.clientY - (r.top + R)) / R,
        l = Math.hypot(dx, dz);
      if (l > 1) {
        dx /= l;
        dz /= l;
      }
      touch.mx = Math.abs(dx) < 0.12 ? 0 : dx;
      touch.mz = Math.abs(dz) < 0.12 ? 0 : -dz;
      ui.knob.style.transform = 'translate(' + dx * 41 + 'px,' + dz * 41 + 'px)';
    };
    var stickEnd = function (ev) {
      if (ev.pointerId !== touch.stickId) return;
      touch.stickId = null;
      touch.mx = touch.mz = 0;
      ui.knob.style.transform = '';
    };
    ui.stick.addEventListener('pointerdown', function (ev) {
      stop(ev);
      if (touch.stickId != null) return;
      touch.stickId = ev.pointerId;
      try {
        ui.stick.setPointerCapture(ev.pointerId);
      } catch (e) {}
      stickAt(ev);
    });
    ui.stick.addEventListener('pointermove', function (ev) {
      if (ev.pointerId === touch.stickId) stickAt(ev);
    });
    ui.stick.addEventListener('pointerup', stickEnd);
    ui.stick.addEventListener('pointercancel', stickEnd);
    ui.stick.addEventListener('lostpointercapture', stickEnd);
    // Run: one finger; up is a release (a tap if short), cancel is a cancel (never a tap).
    ui.run.addEventListener('pointerdown', function (ev) {
      stop(ev);
      if (touch.runId != null) return;
      touch.runId = ev.pointerId;
      try {
        ui.run.setPointerCapture(ev.pointerId);
      } catch (e) {}
      touch.run = true;
      runPress();
      ui.run.style.background = 'rgba(245,230,173,.35)';
    });
    var runOff = function (cancelled) {
      return function (ev) {
        if (ev.pointerId !== touch.runId) return;
        touch.runId = null;
        ui.run.style.background = 'rgba(20,26,20,.55)';
        if (cancelled) cancelRun();
        else {
          touch.run = false;
          runRelease();
        }
      };
    };
    ui.run.addEventListener('pointerup', runOff(false));
    ui.run.addEventListener('pointercancel', runOff(true));
    ui.run.addEventListener('lostpointercapture', function (ev) {
      // Capture lost with the finger still down counts as a cancel; after a normal up it is already off.
      if (ev.pointerId === touch.runId) runOff(true)(ev);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        touchRelease();
        cancelRun();
      }
    });
    showTouch();
  }
  function touchRelease() {
    touch.stickId = touch.runId = null;
    touch.mx = touch.mz = 0;
    touch.run = false;
    if (touch.ui) {
      touch.ui.knob.style.transform = '';
      touch.ui.run.style.background = 'rgba(20,26,20,.55)';
    }
  }
  /* padHidesTouch (Ivan, 2026-12-17): with a controller connected the on-screen Play, Exit, stick and Run
     go (Menu plays, View gives him back); they come back when it disconnects. A finger still on the stick
     or Run is let go, never left held. ?padHidesTouch=0: the touch controls stay with a pad. */
  var PAD_HIDES_TOUCH = !/[?&]padHidesTouch=(0|false|off)(&|$)/i.test(location.search);
  function showTouch(pad) {
    if (!touch.ui) return;
    var hide = PAD_HIDES_TOUCH && !!(pad === undefined ? activePad() : pad);
    if (hide && (touch.stickId != null || touch.runId != null)) {
      touchRelease();
      cancelRun();
    }
    touch.ui.play.style.display = hide || playing ? 'none' : 'flex';
    touch.ui.exit.style.display = touch.ui.stick.style.display = !hide && playing ? 'flex' : 'none';
    touch.ui.run.style.display = pl && pl.dropping ? 'none' : touch.ui.stick.style.display;
  }

  function deskInput() {
    var inp = blankInput(),
      k = desk.keys,
      e = desk.edges;
    inp.exit = !!e.v;
    inp.next = !!e.p;
    inp.skip = !!(e[' '] || e.enter);
    inp.prone = !!e.z;
    inp.crouch = !!e.c;
    inp.rollLeft = !!e.q;
    inp.rollRight = !!e.e;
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
          if (!ev.repeat && startPlayer(c, null, true)) takeMouse();
          ev.preventDefault();
          return;
        }
        if (!playing) return;
        if ('wasd'.indexOf(key) >= 0 && key.length === 1) desk.keys[key] = true;
        else if (pl && pl.dropping && key !== 'v') return;
        else if (key === 'shift') {
          if (!ev.repeat && !desk.keys.shift) runPress();
          desk.keys.shift = true;
        } else if (
          ('pvzcbgf '.indexOf(key) >= 0 && key.length === 1) ||
          key === 'enter' ||
          (PRONE_ROLL && (key === 'q' || key === 'e'))
        ) {
          if (!ev.repeat) desk.edges[key] = true;
        } else return;
        ev.preventDefault();
      },
      { passive: false }
    );
    window.addEventListener('keyup', function (ev) {
      var key = (ev.key || '').toLowerCase();
      if (key === 'shift' && desk.keys.shift) runRelease();
      delete desk.keys[key];
    });
    window.addEventListener('blur', function () {
      if (pl && pl.dropping) lab().steerDrop(pl.battle, 0, 0);
      desk.keys = Object.create(null);
      desk.fire = desk.aim = false;
      touchRelease(); // the stick and Run fingers are let go too, not only Run (review #970)
      cancelRun();
    });
    document.addEventListener('pointerlockchange', function () {
      if (!locked()) {
        // Esc gave the mouse back: nothing stays held (main clears the keys too).
        desk.fire = desk.aim = false;
        desk.keys = Object.create(null);
        touchRelease();
        cancelRun(); // a key held when the pointer went: no release, so no tap arms a sprint
      }
    });
    document.addEventListener('mousemove', function (ev) {
      if (!playing || !locked()) return;
      desk.turn += ev.movementX || 0;
      desk.range -= (ev.movementY || 0) * RANGE_Y;
    });
    if (viewEl) {
      viewEl.addEventListener('mousedown', function (ev) {
        if (!playing || (pl && pl.dropping)) return;
        if (!locked()) takeMouse();
        if (ev.button === 0) desk.fire = true;
        else if (ev.button === 2) desk.aim = true;
        else return;
        ev.preventDefault();
      });
      viewEl.addEventListener('contextmenu', function (ev) {
        if (playing) ev.preventDefault();
      });
      /* The wheel in play: over the map, or anywhere while the mouse is
         taken (a locked pointer sends it to the map). Caught before the
         lab's own wheel (pan and zoom). */
      window.addEventListener(
        'wheel',
        function (ev) {
          if (!playing || !(locked() || viewEl.contains(ev.target))) return;
          ev.preventDefault();
          ev.stopPropagation();
          /* One step per notch: a trackpad swipe sends many small events,
             so the scroll is summed and stepped at most every 150 ms. */
          var k = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1,
            t = performance.now();
          desk.wheelSum = (desk.wheelSum || 0) + ev.deltaY * k;
          if (Math.abs(desk.wheelSum) >= 60 && t - (desk.wheelAt || 0) >= 150) {
            desk.wheel += desk.wheelSum < 0 ? 1 : -1;
            desk.wheelSum = 0;
            desk.wheelAt = t;
          }
        },
        { passive: false, capture: true }
      );
    }
    window.addEventListener('mouseup', function (ev) {
      if (ev.button === 0) desk.fire = false;
      else if (ev.button === 2) desk.aim = false;
    });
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
        ['safe L T R B', v.safe.map(r).join(' ')],
        [
          'sides',
          root.classList.contains('sides-clear') ? 'kept clear by the browser' : 'padded by safe L / R'
        ]
      ];
    t.innerHTML = rows
      .map(function (row) {
        return '<tr><td>' + row[0] + '</td><td>' + row[1] + '</td></tr>';
      })
      .join('');
  }
  /* Chrome on the iPhone keeps the page clear of the notch in landscape
     yet still reports the notch as a safe-area inset. A page narrower than
     the screen across is already clear of the sides, so sides-clear (CSS)
     drops the side insets instead of adding them a second time. */
  function sidesClear() {
    var w = root.clientWidth,
      h = root.clientHeight,
      a = Math.max(screen.width, screen.height),
      b = Math.min(screen.width, screen.height),
      clear = w < (w > h ? a : b) - 1;
    root.classList.toggle('sides-clear', clear);
    return clear;
  }
  if (mobile) {
    sidesClear();
    window.addEventListener('resize', function () {
      sidesClear();
      fillScreenInfo();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () {
        sidesClear();
        fillScreenInfo();
      }, 300);
    });
    var helpTab = el('edgeLeft');
    if (helpTab) helpTab.addEventListener('click', fillScreenInfo);
    setTimeout(fillScreenInfo, 0);
  }

  if (TOUCH_PLAYER) {
    if (document.body) touchControls();
    else document.addEventListener('DOMContentLoaded', touchControls);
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
    },
    touch: function () {
      return { on: TOUCH_PLAYER, run: touch.run, mx: touch.mx, mz: touch.mz };
    }
  };
})();
