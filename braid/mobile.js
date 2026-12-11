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
 * Everything here goes through window.braidLab.controls or the page's own
 * buttons: it never touches the battle.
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
    toast('Xbox controller connected · LS pan · triggers zoom · A select · View panels · Menu run', 3200);
  });
  window.addEventListener('gamepaddisconnected', function (e) {
    if (e.gamepad.id !== padId) return;
    padId = null;
    prev = [];
    menuDown = 0;
    menuHeld = false; // a held Menu must not become a phantom tap
    showCross(false);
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
        toast('Xbox controller connected · LS pan · triggers zoom · A select · View panels · Menu run', 3200);
      }
      showCross(true);
      placeCross();
      stepPad(c, pad, dt, now);
      remember(pad);
    }
    requestAnimationFrame(frame);
  }

  function stepPad(c, pad, dt, now) {
    var ax = pad.axes || [],
      panelsOpen = open === 'right',
      v = c.view();

    /* Menu: tap runs or pauses; hold (650 ms) opens the controls drawer.
       The hold fires once and the release after it is not a tap. */
    var menu = value(pad, 9) > 0.5;
    if (menu && !prev[9]) {
      menuDown = now;
      menuHeld = false;
    } else if (menu && !menuHeld && now - menuDown >= MENU_HOLD_MS) {
      menuHeld = true;
      if (mobile) setDrawer('top');
      else toast('Controls are in the header', 1200);
    } else if (!menu && prev[9] && !menuHeld) {
      toast(c.toggleRun() ? 'Running' : 'Paused', 900);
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
    if (pressed(pad, 2)) {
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
    closeDrawer: closeDrawer
  };
})();
