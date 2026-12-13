def edit(p, pairs):
    s = open(p, encoding='utf-8').read()
    for a, b in pairs:
        assert s.count(a) == 1, (p, a[:100])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s)
edit('braid/lab.js', [
("""     truth (see drawFor): enemies he sees,""", """     truth (fpsKnows, fpsSees, fpsEffect): enemies he sees,"""),
("""    NEAR_ALL = 12, // within 12 m he knows a man all round (perception)
    FRIEND_HEARD = 45; // friends within 45 m he knows of (perception)
  var fps = null; // this frame's player view (playerCamera), or null""",
"""    NEAR_ALL = 12, // within 12 m he knows a man all round (perception)
    SIGHT = 112, // m: the farthest he sees a man standing (perception; x0.75 crouched, x0.5 lying)
    FRIEND_HEARD = 45; // friends within 45 m he knows of (perception)
  var fps = null, // this frame's player view (playerCamera), or null
    mapCam = null; // the map camera's zoom, kept while the player view has the camera"""),
("""  function reset() {
    state.a = makeBattle('A');""", """  function reset() {
    // A new battle ends the player's session: nobody of the old one is played.
    fps = null;
    state.playerSession = false;
    if (mapCam) {
      cam.mul = mapCam.mul;
      mapCam = null;
    }
    state.a = makeBattle('A');"""),
("""    release: function () {
      var b = state.a;
      state.playerView = null;
      if (!b || b.rt.player < 0) return false;""", """    release: function () {
      var b = state.a;
      state.playerView = null;
      state.playerSession = false;
      if (!b || b.rt.player < 0) return false;"""),
("""      if (!man || !b.rt.possess(man.idx)) return null;
      state.selected = man.id;""", """      if (!man || !b.rt.possess(man.idx)) return null;
      state.playerSession = true;
      state.selected = man.id;"""),
("""    playerCamera: function () {
      return PLAYER_CAM ? 'fps' : 'map';
    },""", """    playerCamera: function () {
      return PLAYER_CAM && state.view === 'A' ? 'fps' : 'map';
    },"""),
("""  function draw(b) {
    fps = playerCamera(b);
    clampCam();""", """  function draw(b) {
    var view = playerCamera(b);
    if (view && !fps && !mapCam) mapCam = { mul: cam.mul };
    fps = view;
    if (!fps && mapCam) {
      // The player view is over: the map camera gets its zoom back, centred where he was.
      cam.mul = mapCam.mul;
      mapCam = null;
      clampCam();
      syncZoomSelect();
    }
    /* His man is down and the next is not yet his: nothing he could see
       is shown (the whole map would be the truth). */
    if (!fps && PLAYER_CAM && state.playerSession && b === state.a && state.view === 'A' && !b.ended) {
      ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
      ctx.fillStyle = '#070906';
      ctx.fillRect(0, 0, VW, VH);
      ctx.fillStyle = 'rgba(240,200,110,.9)';
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Your man is down', VW / 2, VH / 2);
      ctx.textAlign = 'left';
      return;
    }
    clampCam();"""),
("""      /* Turned, the view takes in a square about him as wide as the
         farthest screen corner; the tiles are drawn for that square. */
      var R = Math.ceil(Math.hypot(Math.max(fps.ax, VW - fps.ax), Math.max(fps.ay, VH - fps.ay))) + 2;
      tileView = {
        x0: cam.x - R / cam.ppm,
        z1: cam.z + R / cam.ppm,
        ppm: cam.ppm,
        w: 2 * R,
        h: 2 * R,
        dpr: RATIO
      };
      tileShift = [VW / 2 - R, VH / 2 - R];""", """      /* Turned, the screen covers a tilted rectangle of ground: its
         bounding box about him, in xy's frame, is what the tiles are drawn
         for. On a large high-DPI screen that can be more tiles than the
         cache keeps (112, both layers): then the tiles are drawn at a
         lower resolution rather than repainted every frame. */
      var cr = Math.cos(fps.rot),
        sr = Math.sin(fps.rot),
        bx0 = Infinity,
        bx1 = -Infinity,
        by0 = Infinity,
        by1 = -Infinity,
        corners = [
          [0, 0],
          [VW, 0],
          [0, VH],
          [VW, VH]
        ];
      for (var cn = 0; cn < 4; cn++) {
        var qx = corners[cn][0] - fps.ax,
          qy = corners[cn][1] - fps.ay,
          // Inverse turn: screen offset from his place -> xy offset from the view centre.
          ux = qx * cr + qy * sr,
          uy = -qx * sr + qy * cr;
        bx0 = Math.min(bx0, ux);
        bx1 = Math.max(bx1, ux);
        by0 = Math.min(by0, uy);
        by1 = Math.max(by1, uy);
      }
      var tw = Math.ceil(bx1 - bx0) + 4,
        th = Math.ceil(by1 - by0) + 4,
        tdpr = RATIO;
      while (tdpr > 0.5 && (Math.ceil((tw * tdpr) / 512) + 1) * (Math.ceil((th * tdpr) / 512) + 1) > 50) tdpr /= 2;
      tileView = {
        x0: cam.x + (bx0 - 2) / cam.ppm,
        z1: cam.z - (by0 - 2) / cam.ppm,
        ppm: cam.ppm,
        w: tw,
        h: th,
        dpr: tdpr
      };
      tileShift = [VW / 2 + bx0 - 2, VH / 2 + by0 - 2];"""),
("""    for (var o = 0; o < b.objectives.length; o++) {
      var ob = b.objectives[o];
      var oc = ob.owner === 'us' ? '#73afff' : ob.owner === 'ge' ? '#ff7869' : '#8a8f88';
      ring(ob.x, ob.z, ob.r, oc, 2);
      var op = xy(ob.x, ob.z);""", """    for (var o = 0; o < b.objectives.length; o++) {
      var ob = b.objectives[o];
      /* In the player view the colour is who his squad was last told holds
         it (its objective beliefs), grey if nobody said; no garrison label. */
      var owner = ob.owner;
      if (fps) {
        var sqb = b.rt.objBelief[b.rt.i.parent[fps.m.idx]],
          ob1 = sqb && sqb[ob.id];
        owner = ob1 ? ob1.owner : null;
      }
      var oc = owner === 'us' ? '#73afff' : owner === 'ge' ? '#ff7869' : '#8a8f88';
      ring(ob.x, ob.z, ob.r, oc, 2);
      if (fps) {
        var osp = toScreen(ob.x, ob.z);
        ctx.save();
        ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
        ctx.fillStyle = oc;
        ctx.font = 'bold 13px monospace';
        ctx.fillText(ob.id, osp[0] - 4, osp[1] + 4);
        ctx.restore();
        continue;
      }
      var op = xy(ob.x, ob.z);"""),
("""      if (fps && g.side !== fps.m.side && !fpsSees(g.x, g.z, 'prone')) continue;""",
"""      /* His own; any he sees; a friend's he hears called within 16 m once
         it is thrown (perception: "Fire in the hole!" after 0.3 s). */
      if (
        fps &&
        g.from !== fps.m.id &&
        !fpsSees(g.x, g.z, 'prone') &&
        !(g.side === fps.m.side && g.t >= 0.3 && Math.hypot(g.tx - fps.m.x, g.tz - fps.m.z) < 16)
      )
        continue;"""),
("""      if (body.hp < 70) {""", """      if (body.hp < 70 && !(fps && body.side !== fps.m.side)) {"""),
("""    if (fps) drawBlind();
    for (var dn = 0; dn < b.order.length; dn++) {""", """    for (var dn = 0; dn < b.order.length; dn++) {"""),
("""    drawBuildingTops(b, liveList);
""", """    drawBuildingTops(b, liveList);
    if (fps) drawBlind();
"""),
("""  function fpsSees(x, z, stance) {
    var m = fps.m,
      d = Math.hypot(x - m.x, z - m.z);
    if (d < 0.5) return true;
    if (d > NEAR_ALL) {""", """  function fpsSees(x, z, stance) {
    var m = fps.m,
      d = Math.hypot(x - m.x, z - m.z);
    if (d < 0.5) return true;
    if (d > SIGHT * (stance === 'prone' ? 0.5 : stance === 'crouch' ? 0.75 : 1)) return false;
    if (d > NEAR_ALL) {"""),
("""  function drawBlind() {
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.fillStyle = 'rgba(6,8,5,.58)';
    ctx.beginPath();
    ctx.rect(0, 0, VW, VH);
    ctx.moveTo(fps.ax, fps.ay);
    ctx.arc(fps.ax, fps.ay, Math.hypot(VW, VH) * 2, -Math.PI / 2 - FOCUS_HALF, -Math.PI / 2 + FOCUS_HALF);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();
  }""", """  function drawBlind() {
    var far = Math.hypot(VW, VH) * 2,
      a0 = -Math.PI / 2 - FOCUS_HALF,
      a1 = -Math.PI / 2 + FOCUS_HALF,
      sight = SIGHT * scale;
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    // His own place stays lit: the darkness is clipped round him (2.5 m).
    ctx.beginPath();
    ctx.rect(0, 0, VW, VH);
    ctx.arc(fps.ax, fps.ay, 2.5 * scale, 0, Math.PI * 2);
    ctx.clip('evenodd');
    ctx.fillStyle = 'rgba(6,8,5,.58)';
    ctx.beginPath();
    ctx.rect(0, 0, VW, VH);
    ctx.moveTo(fps.ax, fps.ay);
    ctx.arc(fps.ax, fps.ay, far, a0, a1);
    ctx.closePath();
    ctx.fill('evenodd');
    // In the cone, past the farthest he sees a man (112 m): dimmer.
    if (sight < far) {
      ctx.fillStyle = 'rgba(6,8,5,.3)';
      ctx.beginPath();
      ctx.arc(fps.ax, fps.ay, far, a0, a1);
      ctx.arc(fps.ax, fps.ay, sight, a1, a0, true);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }"""),
("""    var best = null,
      bd = Math.max(1.5, 22 / cam.ppm);
    for (var k = 0; k < b.order.length; k++) {
      var body = b.bodies[b.order[k]];
      if (!body.alive) continue;""", """    var best = null,
      bd = Math.max(1.5, 22 / cam.ppm),
      // In the player view only the men on his screen can be picked.
      onScreen = fps && b === fps.b ? fps.drawn : null;
    for (var k = 0; k < b.order.length; k++) {
      var body = b.bodies[b.order[k]];
      if (!body.alive) continue;
      if (onScreen && onScreen.indexOf(body.id) < 0) continue;"""),
("""    if (!best) {
      bd = Math.max(3, 22 / cam.ppm);""", """    if (!best && !onScreen) {
      bd = Math.max(3, 22 / cam.ppm);"""),
("""    if (!m || !m.alive) return;
    ring(m.x, m.z, 2.2, 'rgba(240,200,110,.9)', 1.5);
    var bore = m.heading || 0,""", """    if (!m || !m.alive) return;
    // In the player view, the drawn (smoothed) place and facing: the bore points straight up.
    var px = fps ? fps.x : m.x,
      pz = fps ? fps.z : m.z;
    ring(px, pz, 2.2, 'rgba(240,200,110,.9)', 1.5);
    var bore = fps ? fps.face : m.heading || 0,"""),
("""      muzzle = xy(m.x + Math.sin(bore) * 1.2, m.z + Math.cos(bore) * 1.2);""", """      muzzle = xy(px + Math.sin(bore) * 1.2, pz + Math.cos(bore) * 1.2);"""),
("""        xy(m.x + Math.sin(bore) * reach, m.z + Math.cos(bore) * reach),""", """        xy(px + Math.sin(bore) * reach, pz + Math.cos(bore) * reach),"""),
])
print('ok')
