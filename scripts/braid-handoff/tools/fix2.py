def edit(p, pairs):
    s = open(p, encoding='utf-8').read()
    for a, b in pairs:
        assert s.count(a) == 1, (p, a[:100])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s)
edit('braid/lab.js', [
# 1 objectives: up the chain
("""      if (fps) {
        var sqb = b.rt.objBelief[b.rt.i.parent[fps.m.idx]],
          ob1 = sqb && sqb[ob.id];
        owner = ob1 ? ob1.owner : null;
      }""", """      if (fps) {
        /* A capture is reported by voice to the squad and by radio to the
           force, and only the force keeps it: the first of him, his squad
           and his force that holds a belief about it. */
        owner = null;
        for (var oi = fps.m.idx, hops = 0; oi >= 0 && hops < 4; oi = b.rt.i.parent[oi], hops++) {
          var obl = b.rt.objBelief[oi] && b.rt.objBelief[oi][ob.id];
          if (obl) {
            owner = obl.owner;
            break;
          }
        }
      }"""),
# 2 tile budget, heading-independent, real tile level
("""      var tw = Math.ceil(bx1 - bx0) + 4,
        th = Math.ceil(by1 - by0) + 4,
        tdpr = RATIO;
      while (tdpr > 0.5 && (Math.ceil((tw * tdpr) / 512) + 1) * (Math.ceil((th * tdpr) / 512) + 1) > 50)
        tdpr /= 2;""",
"""      var tw = Math.ceil(bx1 - bx0) + 4,
        th = Math.ceil(by1 - by0) + 4,
        tdpr = RATIO,
        // The budget is counted for the square about him at any heading, so it never flips as he turns.
        side = 2 * Math.hypot(Math.max(fps.ax, VW - fps.ax), Math.max(fps.ay, VH - fps.ay)) / cam.ppm;
      function tilesFor(d) {
        // terrain-art draw: the tile level is ppm x dpr rounded to a power of two; a tile is 512 px of it.
        var L = Math.pow(2, Math.round(Math.log(Math.max(0.25, Math.min(64, cam.ppm * d))) / Math.LN2)),
          n = Math.ceil(side / (512 / L)) + 1;
        return n * n;
      }
      while (tdpr > 0.25 && tilesFor(tdpr) > 56) tdpr /= 2;"""),
# 3 enemy grenades he has noticed
("""      if (
        fps &&
        g.from !== fps.m.id &&
        !fpsSees(g.x, g.z, 'prone') &&
        !(g.side === fps.m.side && g.t >= 0.3 && Math.hypot(g.tx - fps.m.x, g.tz - fps.m.z) < 16)
      )
        continue;""", """      if (fps && g.from !== fps.m.id && !fpsSees(g.x, g.z, 'prone') && !fpsNoticed(g)) continue;"""),
("""  function fpsKnowsQuiet(o) {""", """  /* A grenade he has noticed, by perception's rule (noticedGrenade): his
     side's from the shout 0.3 s after it is thrown, an enemy's once it has
     landed, within 16 m, and an enemy's beyond 7 m only in his sight. */
  function fpsNoticed(g) {
    if (g.kind === 'smoke') return false;
    var own = g.side === fps.m.side,
      d = Math.hypot(g.tx - fps.m.x, g.tz - fps.m.z);
    if (g.t < (own ? 0.3 : g.flight + 0.35) || d >= 16) return false;
    return own || d <= 7 || fps.b.los(fps.m.x, fps.m.z, g.tx, g.tz, fps.m.stance, 'prone');
  }
  function fpsKnowsQuiet(o) {"""),
# 4 comment
("""  /* Outside his focus cone the ground is dark: he cannot look there
     without turning. Drawn over the ground and under the men (only men he
     knows of are drawn at all). */""", """  /* Outside his focus cone the ground is dark: he cannot look there
     without turning. Drawn over everything but his own place, so a friend
     he only hears behind him, or a man within 12 m out of the cone, shows
     dimmed (only men he knows of are drawn at all). */"""),
# 7 hit mist at the man's stance
("""    if (fx.kind === 'hit' || fx.kind === 'dust') return fpsSees(fx.x, fx.z, 'crouch');""",
"""    if (fx.kind === 'hit' || fx.kind === 'dust') return fpsSees(fx.x, fx.z, fx.stance || 'crouch');"""),
# 8 follow after release
("""    release: function () {
      var b = state.a;
      state.playerView = null;
      state.playerSession = false;
      if (!b || b.rt.player < 0) return false;""", """    release: function () {
      var b = state.a;
      state.playerView = null;
      state.playerSession = false;
      if (!b || b.rt.player < 0) return false;
      state.follow = b.rt.ext[b.rt.player]; // the map camera goes on following him"""),
# 9 stick-aim line from the smoothed place
("""        xy(m.x + Math.sin(v.aim) * 1.2, m.z + Math.cos(v.aim) * 1.2),
        xy(m.x + Math.sin(v.aim) * 12, m.z + Math.cos(v.aim) * 12),""", """        xy(px + Math.sin(v.aim) * 1.2, pz + Math.cos(v.aim) * 1.2),
        xy(px + Math.sin(v.aim) * 12, pz + Math.cos(v.aim) * 12),"""),
# 5 taps during the down screen
("""  function selectAt(sx, sy) {
    var b = battle();
    if (!b) return null;""", """  function selectAt(sx, sy) {
    var b = battle();
    if (!b) return null;
    // His man is down (the dark screen): nobody to pick.
    if (PLAYER_CAM && state.playerSession && !fps && b === state.a) return null;"""),
])
edit('braid/world.js', [("""          kind: 'hit',
          x: target.x,
          z: target.z,""", """          kind: 'hit',
          x: target.x,
          z: target.z,
          stance: target.downed ? 'prone' : target.stance, // presentation: how high the mist shows""")])
edit('braid/mobile.js', [
("""    var fps = fpsCam(c);
    /* LT steadies the aim: the view closes in on him (main game: aiming
       down the sights). The top-down FPS view closes in by itself. */
    if (aiming !== pl.ads) {
      if (!fps) c.zoom(aiming ? ADS_ZOOM : 1 / ADS_ZOOM);
      pl.ads = aiming;
    }""", """    var fps = fpsCam(c);
    /* LT steadies the aim: the view closes in on him (main game: aiming
       down the sights). The FPS view closes in by itself; on the map view
       the zoom is applied once and taken back once, whatever view follows. */
    pl.ads = aiming;
    var wantZoom = aiming && !fps;
    if (wantZoom !== !!pl.adsZoomed) {
      c.zoom(wantZoom ? ADS_ZOOM : 1 / ADS_ZOOM);
      pl.adsZoomed = wantZoom;
    }"""),
])
s = open('braid/mobile.js').read()
s = s.replace("if (pl && pl.ads && !fpsCam(c)) c.zoom(1 / ADS_ZOOM);", "if (pl && pl.adsZoomed) c.zoom(1 / ADS_ZOOM);")
s = s.replace("if (pl.ads && !fpsCam(c)) c.zoom(1 / ADS_ZOOM);", "if (pl.adsZoomed) c.zoom(1 / ADS_ZOOM);")
s = s.replace("""        if (pl.ads && !fpsCam(c)) {
          c.zoom(1 / ADS_ZOOM);
          pl.ads = false;""", """        if (pl.adsZoomed) {
          c.zoom(1 / ADS_ZOOM);
          pl.adsZoomed = false;
          pl.ads = false;""")
assert s.count('pl.adsZoomed') >= 6, s.count('pl.adsZoomed')
open('braid/mobile.js','w').write(s)
s = open('braid/README.md').read()
a = "- Playing a soldier (player mode, the main game's `stepPlayer` on a top-down map): LS moves (up the screen is up the map),"
assert s.count(a) == 1
s = s.replace(a, "- Playing a soldier on the north-up map (`?playerCam=map`; the default view is the top-down FPS below), as the main game's `stepPlayer` on a top-down map: LS moves (up the screen is up the map),")
open('braid/README.md','w').write(s)
print('ok')
