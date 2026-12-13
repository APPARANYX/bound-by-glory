def edit(p, pairs):
    s = open(p, encoding='utf-8').read()
    for a, b in pairs:
        assert s.count(a) == 1, (p, a[:100])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s)
# lab.html: the keyboard help shown on the desktop legend, not in the phone drawer
s = open('braid/lab.html').read()
i0 = s.index('            <h2>Playing a soldier on the keyboard and mouse (as the main game)</h2>')
i1 = s.index('            </table>', i0) + len('            </table>\n')
s = s[:i0] + s[i1:]
a = """          tap a soldier to inspect beliefs, terrain and candidate decisions
          <div class="mobile-only">"""
assert s.count(a) == 1
s = s.replace(a, """          tap a soldier to inspect beliefs, terrain and candidate decisions
          <div class="desk-only">
            P plays a soldier (as the main game): WASD move · Shift run · mouse turns (click the map to take it,
            Esc gives it back) · left fire · right steady · wheel view reach · G grenade · C crouch · Z prone · F
            dress or drag · P next · V back to the camera
          </div>
          <div class="mobile-only">""", 1)
a = """      html.mobile .mobile-only {"""
assert s.count(a) == 1
s = s.replace(a, """      html.mobile .desk-only {
        display: none;
      }
      html.mobile .mobile-only {""")
open('braid/lab.html', 'w').write(s)

edit('braid/mobile.js', [
# 1 mouse turn: owed, paid out as his body turns
("""      if (pl.yaw == null) pl.yaw = m.heading || 0;
      pl.yaw += (inp.turnRate * PLAYER_LOOK_RATE * dt + inp.turn) * sens;
      var lead = wrap(pl.yaw - (m.heading || 0));
      if (lead > TURN_LEAD) pl.yaw = (m.heading || 0) + TURN_LEAD;
      else if (lead < -TURN_LEAD) pl.yaw = (m.heading || 0) - TURN_LEAD;
      pl.yaw = wrap(pl.yaw);""", """      if (pl.yaw == null) pl.yaw = m.heading || 0;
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
      pl.yaw = wrap(pl.yaw);"""),
# 6 map view: the wheel zooms; 7 mouse-Y range independent of X
("""    if (fps && inp.reach) toast('View ' + c.viewAhead(inp.reach > 0 ? 1 : -1) + ' m ahead', 900);""",
"""    if (fps && inp.reach) toast('View ' + c.viewAhead(inp.reach > 0 ? 1 : -1) + ' m ahead', 900);
    else if (inp.reach && !inp.pad) c.zoom(inp.reach > 0 ? 1.25 : 0.8); // map view: the wheel zooms"""),
("""    } else if (inp.turn) {
      pl.aim = wrap((pl.aim != null ? pl.aim : m.heading || 0) + inp.turn * sens);
      if (pl.grenade) pl.grenadeDist = Math.max(5, Math.min(40, pl.grenadeDist + inp.range));
    } else if (aiming) {""", """    } else if (inp.turn) {
      pl.aim = wrap((pl.aim != null ? pl.aim : m.heading || 0) + inp.turn * sens);
    } else if (aiming) {"""),
("""    if (inp.turn) pl.mouseAim = true; // the mouse keeps the facing it set
    else if (rl > 0) pl.mouseAim = false;""", """    if (inp.turn) pl.mouseAim = true; // the mouse keeps the facing it set
    else if (rl > 0) pl.mouseAim = false;
    if (!fps && pl.grenade && inp.range) pl.grenadeDist = Math.max(5, Math.min(40, pl.grenadeDist + inp.range));"""),
# 3 pad disconnect: on the phone only
("""    // His last input would stand (walking on, firing): he goes back to himself.
    if (playing && lab()) stopPlayer(lab(), 'Controller disconnected · he is himself again');""",
"""    /* On the phone his last input would stand (walking on, firing): he goes
       back to himself. On the desktop the keyboard and mouse play on. */
    if (playing && lab() && mobile) stopPlayer(lab(), 'Controller disconnected · he is himself again');"""),
# 4 phone tap during play: no "selected" toast
("""        setTimeout(function () {
          var c = lab();
          if (c && c.selected()) {""", """        setTimeout(function () {
          var c = lab();
          if (playing) return; // in play a tap is not a pick
          if (c && c.selected()) {"""),
# 5 trackpad: one step per 100 units of scroll, at most one per 150 ms
("""          if (ev.deltaY) desk.wheel += ev.deltaY < 0 ? 1 : -1;""",
"""          /* One step per notch: a trackpad swipe sends many small events,
             so the scroll is summed and stepped at most every 150 ms. */
          var k = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1,
            t = performance.now();
          desk.wheelSum = (desk.wheelSum || 0) + ev.deltaY * k;
          if (Math.abs(desk.wheelSum) >= 60 && t - (desk.wheelAt || 0) >= 150) {
            desk.wheel += desk.wheelSum < 0 ? 1 : -1;
            desk.wheelSum = 0;
            desk.wheelAt = t;
          }"""),
# 9 unlocking clears held keys
("""      if (!locked()) {
        // Esc gave the mouse back: nothing stays held.
        desk.fire = desk.aim = false;
      }""", """      if (!locked()) {
        // Esc gave the mouse back: nothing stays held (main clears the keys too).
        desk.fire = desk.aim = false;
        desk.keys = Object.create(null);
      }"""),
# 12 Enter skips
("""    inp.skip = !!e[' '];""", """    inp.skip = !!(e[' '] || e.enter);"""),
("""        else if ('pvzcbgf '.indexOf(key) >= 0 && key.length === 1) {
          if (!ev.repeat) desk.edges[key] = true;
        } else return;""", """        else if (('pvzcbgf '.indexOf(key) >= 0 && key.length === 1) || key === 'enter') {
          if (!ev.repeat) desk.edges[key] = true;
        } else return;"""),
# 11 hint by the device that started it
("""  function startPlayer(c, id) {
    var got = id ? c.possess(id) : c.possess();""", """  function startPlayer(c, id, fromDesk) {
    var got = id ? c.possess(id) : c.possess();"""),
("""    toast(got + ' · ' + (activePad() ? (fpsCam(c) ? FPS_PAD_HINT : PLAYER_PAD_HINT) : DESK_HINT), 4200);""",
"""    toast(got + ' · ' + (fromDesk ? DESK_HINT : fpsCam(c) ? FPS_PAD_HINT : PLAYER_PAD_HINT), 4200);"""),
("""          if (!ev.repeat && startPlayer(c, null)) takeMouse();""", """          if (!ev.repeat && startPlayer(c, null, true)) takeMouse();"""),
])
edit('braid/lab.js', [
("""    if (state.playerSession) return; // in play a click takes the mouse or fires""",
"""    // In play on the desktop a click takes the mouse or fires; on the phone a tap still picks.
    if (state.playerSession && !document.documentElement.classList.contains('mobile')) return;"""),
("""          (state.playerSession ? 'playing: V back to the camera' : 'WASD/drag/scroll pan · Q/E/pinch zoom · P play a soldier');""",
"""          (state.playerSession
            ? 'playing: V or View back to the camera'
            : 'WASD/drag/scroll pan · Q/E/pinch zoom' + (NO_PLAYER ? '' : ' · P play a soldier'));"""),
("""  var PLAYER_CAM = !/[?&]playerCam=map(&|$)/.test(location.search),""", """  var NO_PLAYER = /[?&]player=0(&|$)/.test(location.search), // mobile.js: no player mode
    PLAYER_CAM = !/[?&]playerCam=map(&|$)/.test(location.search),"""),
])
print('ok')
