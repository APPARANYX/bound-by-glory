/* BRAID Lab — a workbench, not a test suite.
 *
 * Same seed, same scenario, two doctrines or communication models side by
 * side. Every number comes from the decision path or the world's physical
 * observations; there is no hidden evaluator. */
(function () {
  'use strict';

  var SCENARIOS = {
    'urban-village': {
      label: 'Village',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Detached rows and gardens. Change seed for new streets, landmarks and damage.'
    },
    'urban-town': {
      label: 'Town',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Mixed blocks, workshops and a tram avenue. Change seed for new streets, landmarks and damage.'
    },
    'metropolitan': {
      label: 'Metropolitan',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Diagonal boulevards, tram tracks and narrow passages. Change seed for new streets, landmarks and damage.'
    },
    ardennes: {
      label: 'Ardennes',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Snowy spruce woods and scattered lodges. Select winter for deep snow. Change the seed to relocate landmarks.'
    },
    polders: {
      label: 'Dutch polders',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Windmills along a straight canal with three bridges. Change the seed to relocate landmarks.'
    },
    tuscany: {
      label: 'Tuscan village',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Terracotta roofs, olive groves and terraced hillsides. Change the seed to relocate landmarks.'
    },
    desert: {
      label: 'North Africa',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Sandstone outcrops, date palms and adobe courtyards. Change the seed to relocate landmarks.'
    },
    port: {
      label: 'Fishing port',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'A fishing village with two walkable piers, a lighthouse, church, apple orchard and vineyard. Try dusk or night.'
    },
    crossing: {
      label: 'River crossing',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Cross on one of three timber bridges or wade anywhere along the slower shallows.'
    },
    landing: {
      label: 'Beach landing',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Start in the surf and walk inland across wet sand. Dark offshore water is out of bounds.'
    },
    station: {
      label: 'Railway town',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'A stationary train, stone streets, a fountain square and damaged houses. Go around the ends of the train.'
    },
    'twin-valleys': {
      label: 'Twin Valleys',
      squads: 8,
      enemySquads: 8,
      perSquad: 8,
      note: '1.2 km square, 64 per side. Six villages (A–F) and two capturable bases (US and GE). Roads run directly to junction B or through the farms and junction E. Base labels show the starting side.'
    },
    countryside: {
      label: 'Countryside',
      squads: 5,
      enemySquads: 5,
      perSquad: 8,
      note: 'A 1.2 km map generated from the seed: bocage fields, dirt roads, three villages on the road (A, B at the crossroads, C), copses and shell holes. 40 vs 40 start 700 m apart. Big enough that distance matters for sight and sound: turn sound on and zoom to listen from where you look.'
    },
    bocage: {
      label: 'Bocage',
      squads: 4,
      enemySquads: 4,
      perSquad: 8,
      note: 'Small Norman fields shut in by hedge banks, one gate each, and a sunken lane up the middle. Men have gaps and firing slots; tanks do not. Best with tanks. Change the seed to move the gates.'
    },
    meeting: {
      label: 'Meeting engagement',
      squads: 5,
      enemySquads: 5,
      perSquad: 8,
      note: 'Symmetric 40 vs 40. Both forces allocate objectives, approach, make contact and fight for three points. Use this to inspect the whole stack.'
    },
    defense: {
      label: 'Deliberate attack vs prepared defense',
      squads: 5,
      enemySquads: 5,
      perSquad: 8,
      note: 'GE begins on the objectives and believes it owns them; US attacks from the south. Watch whether the attacker establishes a base of fire before bounding.'
    },
    trench: {
      label: 'Trench line',
      squads: 2,
      enemySquads: 2,
      perSquad: 8,
      note: 'Both sides begin inside opposing trenches. Low walls, foxholes and craters sit between them. Watch grenade use, suppression and movement along the trench.'
    },
    village: {
      label: 'Village assault',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'GE garrisons both farmhouses and the concrete-walled yard; three US squads attack from the south. Windows are sills you crouch behind and stand to fire over; doors are the only way in.'
    },
    strongpoint: {
      label: 'Strongpoint assault',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Three GE squads hold the central trench and both flank positions; three US squads attack from the south. Grenades, suppression and cover are the point.'
    },
    cutoff: {
      label: 'Cut-off man',
      squads: 1,
      enemySquads: 2,
      perSquad: 8,
      note: 'One US rifleman is placed beyond every link with a last rally point. He must discover isolation by unanswered callouts, then fall back cover to cover.'
    },
    'open-cover': {
      label: 'Mixed cover / trench drill',
      squads: 1,
      enemySquads: 1,
      perSquad: 8,
      note: 'Two squads meet among hedges, low walls, trenches, foxholes and craters. Exposed-in-contact and sheltered-in-contact are sampled twice per simulated second.'
    },
    'command-delay': {
      label: 'Command delay',
      squads: 3,
      enemySquads: 3,
      perSquad: 8,
      note: 'Radio takes 4.5 s and voice is slow. Compare order latency, stale tasks and whether squads keep fighting their last order.'
    },
    duel: {
      label: 'Single-squad duel',
      squads: 1,
      enemySquads: 1,
      perSquad: 4,
      note: 'Four men per side. Useful for reading individual decisions without the rest of the battle in the way.'
    }
  };

  var DOCTRINES = {
    balanced: { label: 'balanced', doctrine: null },
    cautious: {
      label: 'cautious',
      doctrine: {
        caution: 0.78,
        aggression: 0.32,
        coverBase: 0.64,
        coverUnderFire: 0.42,
        boundBase: 0.7,
        defendBase: 0.76,
        advanceBase: 0.38,
        withdrawStress: 0.74
      }
    },
    aggressive: {
      label: 'aggressive',
      doctrine: {
        caution: 0.26,
        aggression: 0.84,
        coverBase: 0.43,
        coverUnderFire: 0.28,
        boundBase: 0.98,
        defendBase: 0.48,
        advanceBase: 0.54,
        withdrawStress: 0.9
      }
    }
  };

  var canvas = document.getElementById('view');
  var ctx = canvas.getContext('2d');
  /* ?webgl=1 (gl-layer.js): each frame is drawn through a Pixi-backed context in place of this canvas's own,
     onto a WebGL canvas under this one (which stays the input surface). Off (the default): Canvas2D as before. */
  var labCtx = ctx,
    GL = typeof BraidGL !== 'undefined' && BraidGL.ON ? BraidGL : null,
    // Under FXAA small particles are drawn a little bigger so the smoothing does not wash them out (gl-layer;
    // the line weight slider changes it live).
    fine = function () {
      return (GL && GL.FINE) || 1;
    };
  if (GL) GL.init(canvas);
  /* ---- camera ----
     The canvas is the size of the stage (any shape) and shows the map
     through a camera: a centre in world metres and a zoom in CSS pixels per
     metre. Everything is drawn in CSS pixels under a device-pixel-ratio
     transform, so it is sharp on any screen. "Fit" shows the whole map;
     zoom multiplies that, up to 20 px per metre. Nothing scrolls. */
  canvas.dataset.camera = '1';
  var viewport = document.getElementById('mapViewport');
  var MAP = 500; // metres across; set from the battle on reset
  var VW = 800,
    VH = 800,
    RATIO = 1, // device pixels per CSS pixel
    MAX_PPM = 20,
    MAX_BACKING = 8192;
  var cam = { x: 250, z: 250, mul: 1, ppm: 1.6 };
  var scale = cam.ppm; // CSS px per metre, read by all the drawing code
  /* ---- the player's camera: top-down FPS (Ivan, #905 2026-12-12) ----
     While a soldier is played (battle A), the view is his eyes. He stands
     80% of the way down the view and always faces up the screen; when he
     turns, the world turns. How far ahead the view reaches is bought like
     an FPS field of view: farther shows more, smaller (D-pad); steadying
     the aim (LT) closes in. The screen shows what he believes, not the
     truth (fpsKnows, fpsSees, fpsEffect): enemies he sees, the tracks he holds as markers,
     friends he sees or hears; outside the world's focus cone (perception:
     about 68 degrees each side) is dark. ?playerCam=map keeps the
     north-up camera that follows him. */
  var NO_PLAYER = /[?&]player=(0|false|off)(&|$)/i.test(location.search), // mobile.js: no player mode
    PLAYER_CAM = !/[?&]playerCam=map(&|$)/.test(location.search),
    FPS_ANCHOR = 0.8,
    /* view75 (Ivan 2026-12-19, #905): the view looks 75 m ahead unzoomed (state.ahead 2), 90 m one step out.
       ?view75=0: 90 m by default, as before. */
    VIEW75 = !/[?&]view75=(0|false|off)(&|$)/i.test(location.search),
    FPS_AHEAD = VIEW75 ? [40, 60, 75, 90, 130, 180] : [40, 60, 90, 130, 180], // metres of view ahead of him
    FPS_ADS = 1.6,
    /* adsOut (Ivan 2026-12-18, #905 7850796628): steadying (the long look) draws the view OUT by his weapon's
       reach, so he sees a little further, instead of closing in 1.6x; the turn stays slowed (mobile.js).
       ?adsOut=0: as before. */
    ADS_OUT = !/[?&]adsOut=(0|false|off)(&|$)/i.test(location.search),
    ADS_SCALE = { rifle: 0.72, lmg: 0.74, carbine: 0.8, smg: 0.88, pistol: 0.94 },
    /* lbAhead (Ivan 2026-12-19, #905): LB's steady (steadySwap, view.close) shows LB_AHEAD m ahead of him,
       whatever the view's reach (from the 90 m default that is about 2.57x). ?lbAhead=0: LB closes in
       FPS_ADS (1.6x), as #1067. */
    LB_AHEAD = /[?&]lbAhead=(0|false|off)(&|$)/i.test(location.search) ? 0 : 35,
    /* LT's steady (adsOut) keeps the same absolute reach per weapon whatever the unzoomed view (Ivan
       2026-12-19): LT_BASE_M / ADS_SCALE, what it drew out to from the old 90 m default (rifle 125 m,
       LMG 122, carbine 113, SMG 102, pistol 96). */
    LT_BASE_M = 90,
    // playerCone (Ivan 2026-12-14): his focus cone is 160 degrees (world.js focusCos); ?playerCone=0: ~136 as every man's.
    PLAYER_CONE = !/[?&]playerCone=(0|false|off)(&|$)/i.test(location.search),
    FOCUS_COS = PLAYER_CONE ? Math.cos((80 * Math.PI) / 180) : 0.38,
    FOCUS_HALF = Math.acos(FOCUS_COS),
    NEAR_ALL = 12, // within 12 m he knows a man all round (perception)
    SIGHT = 112, // m: the farthest he sees a man standing (perception; x0.75 crouched, x0.5 lying)
    FRIEND_HEARD = 45; // friends within 45 m he knows of (perception)
  var fps = null, // this frame's player view (playerCamera), or null
    mapCam = null; // the map camera's zoom, kept while the player view has the camera
  /* ---- fog of war (#905 punch list 1, Ivan 2026-12-13) ----
     What the played man has seen stays on his screen as he last saw it:
     the dead and the men down where he saw them lie, and the blood and
     scorch on the ground, dimmed while out of his sight (fogMemory). It is
     memory, not truth (Kit 7680245029): a body dragged off or a mark the
     world has dropped stays as he saw it until he looks at the spot again.
     An enemy he spots is first only "something moved there", a shimmer
     where he is, that firms up into the man as he makes him out: as fast
     as the sighting is solid (fog.js sightQuality: how deep in his sight
     range, how much shows over cover) and as the man gives himself away
     (fog.js activity: moving at the full rate, still at half, a still man
     lying slowest). One he loses after making him out leaves a fading
     "last seen" figure where his belief puts him; one lost before that,
     the marker. Houses darken what they hide from him, by the world's own
     rule of sight (houseShadow, fog.js). Presentation only: the battle
     never reads any of it. A new man played or a new battle starts the
     memory empty. ?fogMemory=0 and ?houseShadow=0 each restore the view
     as it was. */
  var FOG_MEMORY = !/[?&]fogMemory=(0|false|off)(&|$)/i.test(location.search),
    HOUSE_SHADOW = !/[?&]houseShadow=(0|false|off)(&|$)/i.test(location.search),
    /* fogShade (Ivan, 2026-12-14): every object he cannot see through
       (walls, hedgerows, hedges, trees, rubble; not holes or trenches) and
       every house hides what is behind it from him, opaque, with feathered
       edges, all round him. ?fogShade=0: houses only, half dark, in his
       cone only, hard edged (houseShadow as it was). */
    FOG_SHADE = !/[?&]fogShade=(0|false|off)(&|$)/i.test(location.search),
    /* coneBlur (Ivan, 2026-12-14): the ground outside his focus cone
       (behind him) is blurred, not darkened, fading in outward from the
       cone's edge. ?coneBlur=0: a hard-edged dark wedge, nothing blurred. */
    CONE_BLUR = !/[?&]coneBlur=(0|false|off)(&|$)/i.test(location.search),
    // coneGrey (Ivan 2026-12-14): outside the cone the colour drains with distance from its edge. ?coneGrey=0: colour kept.
    DESATURATE = !/[?&]coneGrey=(0|false|off)(&|$)/i.test(location.search),
    // shadeLook (Ivan 2026-12-14): the fog shade shows what is behind it blurred, grey, 90% black. ?shadeLook=0: opaque.
    SHADE_LOOK = !/[?&]shadeLook=(0|false|off)(&|$)/i.test(location.search),
    SHADE_BLACK = 0.9,
    /* shadeFog (Ivan 2026-12-14): mist drifts through the fog shade: two
       layers of soft cloud lying on the ground, moving with the wind at
       different speeds. ?shadeFog=0: the shade without it. */
    SHADE_FOG = !/[?&]shadeFog=(0|false|off)(&|$)/i.test(location.search),
    /* shadeWisp (Ivan 2026-12-14): ground coming into view is not uncovered
       at once: the shade there thins away in wisps, the thin mist first and
       the thick banks last, over about a second. ?shadeWisp=0: at once. */
    SHADE_WISP = !/[?&]shadeWisp=(0|false|off)(&|$)/i.test(location.search),
    CLOUD_EDGE = !/[?&]cloudEdge=(0|false|off)(&|$)/i.test(location.search),
    // mistAlpha (Ivan 2026-12-14): the shade half see-through in the mist's gaps. ?mistAlpha=0: opaque throughout.
    MIST_ALPHA = !/[?&]mistAlpha=(0|false|off)(&|$)/i.test(location.search),
    MIST_OPACITY = 0.9,
    MIST_BLUR = !/[?&]mistBlur=(0|false|off)(&|$)/i.test(location.search),
    MIST_GAP = 0.5,
    /* shadeHeight (Ivan 2026-12-14): an object lower than his eye (by
       stance) casts a shade that ends where his line over it comes down to
       a man lying behind it, so it shortens as he comes up to it.
       ?shadeHeight=0: every object's shade runs to the edge of sight. */
    SHADE_HEIGHT = !/[?&]shadeHeight=(0|false|off)(&|$)/i.test(location.search),
    // shadeTail (Ivan 2026-12-14): short shades fade out gradually along their length. ?shadeTail=0: a feathered edge only.
    SHADE_TAIL = !/[?&]shadeTail=(0|false|off)(&|$)/i.test(location.search),
    /* dugIn (Ivan 2026-12-14): lying in a foxhole, or crouched or lying in
       a trench, he cannot see out of it: all round outside it the ground
       is blurred and half black (his other shades kept). ?dugIn=0: off. */
    DUG_IN = !/[?&]dugIn=(0|false|off)(&|$)/i.test(location.search),
    DUG_BLACK = 0.5,
    /* holeLook (Ivan 2026-12-14): a man going down into a foxhole or shell
       crater, or coming out, gets the trench's edge: dust off the lip, the
       drop (0.6 s) and haul-out (1.0 s), drawn 10% smaller inside. Drawn
       only: the battle does not slow him or tire him as a trench does.
       ?holeLook=0: off. */
    HOLE_LOOK = !/[?&]holeLook=(0|false|off)(&|$)/i.test(location.search),
    /* markCull (Ivan 2026-12-19, end-of-battle lag): blood, drips, scorch and the dead off the screen are not
       drawn, and drips past their 90 s soak are not walked at all. Marks pile up (world.js MAX_MARKS 900) and
       were all drawn every frame, map view included. ?markCull=0: every mark and corpse drawn every frame. */
    MARK_CULL = !/[?&]markCull=(0|false|off)(&|$)/i.test(location.search),
    /* seenOnce (same ask): in the player view a mark or a dead man, once he has seen it, stays seen (they do
       not move), and one he has not seen yet is looked at once a world tick, not every frame.
       ?seenOnce=0: a line-of-sight check for each of them every frame, as before. */
    SEEN_ONCE = !/[?&]seenOnce=(0|false|off)(&|$)/i.test(location.search),
    /* playerHud (#905 punch list, 2026-12-17): a compact HUD that the eye
       button never hides: weapon slots with rounds and grenades, stance,
       health, fog-of-war status and the battle timer. The eye button then
       hides only the slide-outs; his aim line, magazine and contacts stay
       drawn, and the touch stick and Run stay while he is played. Display
       only. ?playerHud=0: the old eye button (hides everything) and no HUD. */
    PLAYER_HUD = !/[?&]playerHud=(0|false|off)(&|$)/i.test(location.search),
    HOLE_DUST = 0.6,
    /* blastWarp (Ivan, 2026-12-14): a grenade bursting throws a ring of
       warped air out from it, the ground seen through it bent, for its
       first half second. ?blastWarp=0: the flash and ring only. */
    BLAST_WARP = !/[?&]blastWarp=(0|false|off)(&|$)/i.test(location.search),
    /* hitFeel (Ivan, 2026-12-14): a round cracking past his man (an enemy
       shot whose line runs within NEAR_MISS of him, the world's own
       crack-past distance) gives a quick camera shake and a flash of
       full-screen grey; a hit on him a harder one, plus a red marker on
       the viewport's edge in one of 8 directions toward the shooter.
       Presentation only. ?hitFeel=0: none of it. */
    HIT_FEEL = !/[?&]hitFeel=(0|false|off)(&|$)/i.test(location.search),
    /* smokeOver (Ivan, 2026-12-17): smoke-grenade smoke is drawn over the
       men and bodies in it (they were drawn on top of it), under the
       markers over men down and the HUD. His own man in smoke is drawn
       again through it at OWN_IN_SMOKE so he is never lost. Drawing only:
       smoke already blocks sight in the battle. ?smokeOver=0: smoke under
       the men, as before. */
    SMOKE_OVER = !/[?&]smokeOver=(0|false|off)(&|$)/i.test(location.search),
    OWN_IN_SMOKE = 0.55,
    NEAR_MISS = 3, // m (world.js: an enemy within 3 m of a round's path is pinned)
    // beliefWarp: enemies he believes in but cannot see show as the warp, not a red ring and "?".
    BELIEF_WARP = !/[?&]beliefWarp=(0|false|off)(&|$)/i.test(location.search),
    MEM_ALPHA = 0.5, // how a remembered thing out of his sight is drawn
    IDENT_HOLD = 2, // s: an enemy back in sight within this long is still made out
    MEM_RECHECK = 0.25, // s: how often a remembered body's spot is looked at again
    FIRE_SHOWS = 1, // s: a man who fired this lately is made out as if moving (Kit 7680575934)
    MEM_MARKS = 900, // marks he remembers after the world has dropped them: the world's own cap (world.js MAX_MARKS)
    memo = null; // this man's memory (fogMemo)
  function fogMemo(b) {
    var who = fps ? fps.m.id : null;
    if (!fps || !FOG_MEMORY) return null;
    if (!memo || memo.b !== b || memo.who !== who || b.time < memo.t)
      memo = {
        b: b,
        who: who,
        t: b.time,
        bodies: Object.create(null), // id -> what he last saw of a man dead or down
        stale: [], // where he saw a man lie who has since been seen elsewhere (dragged, up)
        dropped: [], // marks he remembers that the world has dropped, oldest first (MEM_MARKS)
        marks: new Map(), // mark -> when he last saw it (seenT), whether it is still in the world
        ident: Object.create(null), // enemy id -> how far he has made him out (0 to 1)
        rate: Object.create(null), // enemy id -> how fast he is making him out (fog.js rate)
        flutter: Object.create(null), // enemy id -> the spotting flutter's phase
        flutterAt: Object.create(null), // enemy id -> where this flutter was dropped (it does not follow him)
        tr: null, // battle time as last drawn (between ticks)
        dtr: 0,
        seenAt: Object.create(null), // enemy id -> when he last had him in sight
        last: Object.create(null), // enemy id -> how he last saw him on his feet, once made out
        checkAt: Object.create(null), // id -> when his remembered spot is next looked at
        inSight: Object.create(null), // enemy id -> the last frame he was on his screen
        frame: 0,
        dt: 0
      };
    memo.dt = Math.max(0, b.time - memo.t);
    memo.t = b.time;
    memo.frame++;
    return memo;
  }
  function fitPpm() {
    return Math.min(VW, VH) / MAP;
  }
  function clampCam() {
    if (fps) {
      // The player's eyes: wherever he is, even at the map's edge.
      cam.ppm = fps.ppm;
      cam.mul = cam.ppm / fitPpm();
      cam.x = fps.x;
      cam.z = fps.z;
      scale = cam.ppm;
      return;
    }
    cam.ppm = Math.max(fitPpm(), Math.min(MAX_PPM, fitPpm() * cam.mul));
    cam.mul = cam.ppm / fitPpm();
    var hx = VW / 2 / cam.ppm,
      hz = VH / 2 / cam.ppm;
    cam.x = 2 * hx >= MAP ? MAP / 2 : Math.max(hx, Math.min(MAP - hx, cam.x));
    cam.z = 2 * hz >= MAP ? MAP / 2 : Math.max(hz, Math.min(MAP - hz, cam.z));
    scale = cam.ppm;
  }
  function toWorld(sx, sy) {
    if (fps) {
      // Undo the player view: about his place on the screen, by his facing.
      var dx = sx - fps.ax,
        dy = sy - fps.ay,
        c = Math.cos(-fps.rot),
        s = Math.sin(-fps.rot);
      sx = VW / 2 + dx * c - dy * s;
      sy = VH / 2 + dx * s + dy * c;
    }
    return { x: cam.x + (sx - VW / 2) / cam.ppm, z: cam.z - (sy - VH / 2) / cam.ppm };
  }
  // Where a world point is on the screen, in CSS px (xy, then the player view).
  function toScreen(x, z) {
    var p = xy(x, z);
    if (!fps) return p;
    var dx = p[0] - VW / 2,
      dy = p[1] - VH / 2,
      c = Math.cos(fps.rot),
      s = Math.sin(fps.rot);
    return [fps.ax + dx * c - dy * s, fps.ay + dx * s + dy * c];
  }
  /* The drawing transform: CSS px, and in the player view turned about
     his place so that he faces up the screen. Everything drawn through xy
     follows it. */
  function applyView(c) {
    c.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    if (!fps) return;
    c.translate(fps.ax, fps.ay);
    c.rotate(fps.rot);
    c.translate(-VW / 2, -VH / 2);
  }
  // Zoom to mul x fit, keeping the world point under (sx, sy) where it is.
  function zoomTo(mul, sx, sy) {
    if (sx == null) {
      sx = VW / 2;
      sy = VH / 2;
    }
    var before = toWorld(sx, sy);
    cam.mul = mul;
    clampCam();
    var after = toWorld(sx, sy);
    cam.x += before.x - after.x;
    cam.z += before.z - after.z;
    clampCam();
    syncZoomSelect();
  }
  function fitBacking() {
    var r = (viewport || canvas).getBoundingClientRect(),
      dpr = Math.min(scenery && scenery.mobile ? 1.25 : Infinity, window.devicePixelRatio || 1),
      w = Math.max(1, r.width),
      h = Math.max(1, r.height),
      pw = Math.min(MAX_BACKING, Math.round(w * dpr)),
      ph = Math.min(MAX_BACKING, Math.round(h * dpr));
    VW = w;
    VH = h;
    RATIO = pw / w;
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    clampCam();
  }
  var zoomSelect = document.getElementById('mapZoom');
  function syncZoomSelect() {
    if (!zoomSelect) return;
    var best = 0,
      bd = Infinity;
    for (var k = 0; k < zoomSelect.options.length; k++) {
      var d = Math.abs(Math.log(+zoomSelect.options[k].value / cam.mul));
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    zoomSelect.selectedIndex = best;
  }
  if (zoomSelect)
    zoomSelect.addEventListener('change', function () {
      zoomTo(+zoomSelect.value || 1);
    });
  /* As in the main game (battle_sim.html): iOS fires resize and
     orientationchange before it reports the rotated size, so the backing
     is fitted again on the next two frames and at 300 ms, on
     visualViewport resize, and whenever the map's box changes. */
  function settleBacking() {
    fitBacking();
    requestAnimationFrame(function () {
      fitBacking();
      requestAnimationFrame(fitBacking);
    });
    setTimeout(fitBacking, 300);
  }
  window.addEventListener('resize', settleBacking);
  window.addEventListener('orientationchange', settleBacking);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', settleBacking);
  if (window.ResizeObserver && viewport) new ResizeObserver(fitBacking).observe(viewport);
  // Wheel zooms about the cursor; drag pans. A drag is not a click.
  var drag = null;
  if (viewport) {
    viewport.addEventListener(
      'wheel',
      function (ev) {
        ev.preventDefault();
        if (state.playerSession) return; // the player's wheel is his view's reach (mobile.js)
        var r = canvas.getBoundingClientRect();
        // Ctrl+wheel and trackpad pinch (which arrives as ctrl+wheel) zoom
        // about the cursor; plain wheel or two-finger scroll pans the map.
        if (ev.ctrlKey || ev.metaKey) {
          zoomTo(cam.mul * Math.pow(1.01, -ev.deltaY), ev.clientX - r.left, ev.clientY - r.top);
          return;
        }
        var k = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? VH : 1;
        state.follow = null;
        cam.x += (ev.deltaX * k) / cam.ppm;
        cam.z -= (ev.deltaY * k) / cam.ppm;
        clampCam();
      },
      { passive: false }
    );
    /* One finger (or the mouse) drags the map. Two fingers pinch: the
       zoom follows the change in their spread, about their midpoint, and
       the midpoint drags the map. A drag or pinch is not a tap. */
    var touches = Object.create(null),
      pinch = null;
    function pinchState() {
      var ids = Object.keys(touches);
      if (ids.length < 2) return null;
      var a = touches[ids[0]],
        c = touches[ids[1]],
        r = canvas.getBoundingClientRect();
      return {
        d: Math.max(10, Math.hypot(a.x - c.x, a.y - c.y)),
        mx: (a.x + c.x) / 2 - r.left,
        my: (a.y + c.y) / 2 - r.top
      };
    }
    viewport.addEventListener('pointerdown', function (ev) {
      if (state.playerSession && ev.pointerType === 'mouse') return; // the mouse fires and turns him
      touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (Object.keys(touches).length >= 2) {
        drag = null;
        pinch = pinchState();
        pinch.mul = cam.mul;
        suppressClick = performance.now() + 350;
        return;
      }
      drag = { x: ev.clientX, y: ev.clientY, cx: cam.x, cz: cam.z, moved: false, id: ev.pointerId };
    });
    window.addEventListener('pointermove', function (ev) {
      if (touches[ev.pointerId]) touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (pinch) {
        var now = pinchState();
        if (!now) return;
        state.follow = null;
        // Keep the world point under the old midpoint under the new one.
        var before = toWorld(pinch.mx, pinch.my);
        zoomTo(pinch.mul * (now.d / pinch.d), now.mx, now.my);
        var after = toWorld(now.mx, now.my);
        cam.x += before.x - after.x;
        cam.z += before.z - after.z;
        clampCam();
        pinch.mx = now.mx;
        pinch.my = now.my;
        return;
      }
      if (!drag || ev.pointerId !== drag.id) return;
      var dx = ev.clientX - drag.x,
        dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      state.follow = null;
      viewport.classList.add('dragging');
      cam.x = drag.cx - dx / cam.ppm;
      cam.z = drag.cz + dy / cam.ppm;
      clampCam();
    });
    function lift(ev) {
      delete touches[ev.pointerId];
      if (pinch && Object.keys(touches).length < 2) {
        pinch = null;
        drag = null;
        suppressClick = performance.now() + 350;
      }
      if (drag && drag.moved) suppressClick = performance.now() + 350;
      if (drag && drag.id === ev.pointerId) drag = null;
      viewport.classList.remove('dragging');
    }
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
  }
  // A click within 350 ms of the end of a drag or pinch is part of it, not a tap.
  var suppressClick = 0;
  var state = {
    a: null,
    b: null,
    view: 'A',
    running: false,
    selected: null,
    speed: 1,
    accumulator: 0,
    last: performance.now(),
    lastPanel: 0,
    follow: null, // the soldier the camera follows (controller selection)
    ahead: 2 // the player view's reach, an index into FPS_AHEAD
  };

  function el(id) {
    return document.getElementById(id);
  }
  function scenario() {
    return SCENARIOS[el('scenario').value];
  }
  function seed() {
    return +el('seed').value || 1;
  }
  function battle() {
    return state.view === 'B' && state.b ? state.b : state.a;
  }
  function other() {
    return state.view === 'B' ? state.a : state.b;
  }

  function makeBattle(which, comparing) {
    var sc = scenario();
    var doctrine = DOCTRINES[el('doctrine').value].doctrine;
    var config = null,
      flags = {
        care: true,
        estimate: true,
        recover: true,
        fewWindows: true,
        indoors: true,
        windowPosts: true,
        finishOff: true,
        medicNerve: true,
        postsOnly: true,
        variety: true,
        medicKit: true,
        selfAid: true,
        patchUp: true,
        medicSmoke: true,
        medicRoute: true,
        cornerWait: true,
        pressOn: true,
        breakDrop: true,
        boundOnFire: true,
        windowThrow: true,
        wallGrenade: true,
        intention: true,
        downedClear: true,
        arrivedHold: true,
        dropNotBack: true,
        roomEdge: true,
        rushKneel: true,
        medicOnWay: true,
        contactClock: true,
        isolatedDrop: true,
        clearOfCasualty: true,
        trackBack: true,
        // ?trackBackAside=0 (or the token no-track-back-aside): trackBack sees only cover near his old place, as before.
        trackBackAside: !/[?&]trackBackAside=(0|false|off)(&|$)/i.test(location.search),
        settleSafe: true,
        dragFollow: true,
        casualtyKeep: true,
        haulDone: true,
        roomOne: true,
        careCommit: true,
        patchQuiet: true,
        nadeWait: true,
        towardHeld: true,
        haulStraight: true,
        boundPast: true,
        hopTest: true,
        haulClear: true,
        boundLateral: true,
        moveOwner: true,
        routeShout: true,
        goToGround: true,
        // ?panic=0 (or the token no-panic): no panic under fire.
        panic: !/[?&]panic=(0|false|off)(&|$)/i.test(location.search),
        // ?cornerSqueeze=0 (or the token no-corner-squeeze): a man standing in a door or at a corner pushes passers back.
        cornerSqueeze: !/[?&]cornerSqueeze=(0|false|off)(&|$)/i.test(location.search),
        // ?playerCone=0: the player's man sees in the same ~136 degree cone as every soldier, not 160.
        playerCone: PLAYER_CONE,
        // ?stepPast=0 (or the token no-step-past): a clearer steps off a fallen friend on his own side.
        stepPast: !/[?&]stepPast=(0|false|off)(&|$)/i.test(location.search),
        // ?clearNerve=0 (or the token no-clear-nerve): a man who broke off a house goes straight back in.
        clearNerve: !/[?&]clearNerve=(0|false|off)(&|$)/i.test(location.search),
        // ?weapons=0: every man fires the old rifle (world.js weapons).
        weapons: !/[?&]weapons=(0|false|off)(&|$)/i.test(location.search),
        // ?medicProtect=0 (or the token no-medic-protect): the medic as before, unarmed and a target like anyone.
        medicProtect: !/[?&]medicProtect=(0|false|off)(&|$)/i.test(location.search),
        /* ?medicRange=0 (or the token no-medic-range): a protected medic stays protected however far he goes
           from his side (world.js medicRange). On: out of range (50 m, back at 45 m) he is a combatant, and
           the played medic sees the orange range edge (drawMedicRange). */
        medicRange: !/[?&]medicRange=(0|false|off)(&|$)/i.test(location.search),
        /* ?downedMedicSight=0 (or the token no-downed-medic-sight): a medic first seen lying wounded cannot be
           made out, as before (world.js downedMedicSight, #1056). */
        downedMedicSight: !/[?&]downedMedicSight=(0|false|off)(&|$)/i.test(location.search),
        // ?ballistics=0: the played man's round flies a flat 200 m, as before (world.js ballistics).
        ballistics: !/[?&]ballistics=(0|false|off)(&|$)/i.test(location.search),
        // ?trueFlight=0: the played man's raised round stops at 2.5x his level range and hits at his target's middle.
        trueFlight: TRUE_FLIGHT,
        // ?burstStop=0 (or the token no-burst-stop): a burst keeps firing at the man it put down.
        burstStop: !/[?&]burstStop=(0|false|off)(&|$)/i.test(location.search),
        // ?breakReach=0 (or the token no-break-reach): a man on break crawls round a wall to cover behind it.
        breakReach: !/[?&]breakReach=(0|false|off)(&|$)/i.test(location.search),
        // ?sightReact=0 (or the token no-sight-react): a man fires at an enemy the tick he first sees him.
        sightReact: !/[?&]sightReact=(0|false|off)(&|$)/i.test(location.search),
        // ?sightFloor=0 (or the token no-sight-floor): a man seen before is made out in ~0.1 s, as before.
        sightFloor: !/[?&]sightFloor=(0|false|off)(&|$)/i.test(location.search),
        // ?observedAim=1 opts the Lab into the transport preview's observed correction.
        observedAim: /[?&]observedAim=1(&|$)/.test(location.search),
        // ?aiSpread=0: show the original centre line for every AI round.
        aiSpread: !/[?&]aiSpread=(0|false|off)(&|$)/i.test(location.search),
        // ?aimSettle=0 (or the token no-aim-settle): a man fires the tick he swings onto his aim.
        aimSettle: !/[?&]aimSettle=(0|false|off)(&|$)/i.test(location.search),
        // ?respawn=0 (or the token no-respawn): no reinforcements or forward posts; a side out of men loses.
        respawn: !/[?&]respawn=(0|false|off)(&|$)/i.test(location.search),
        // ?claimIndex=0 (or the token no-claim-index): every cover claim question scans the roster (same battle, slower).
        claimIndex: !/[?&]claimIndex=(0|false|off)(&|$)/i.test(location.search),
        // ?trenchSpots=0 (or the token no-trench-spots): trench cover only at four fixed places along it.
        trenchSpots: !/[?&]trenchSpots=(0|false|off)(&|$)/i.test(location.search),
        // ?wayBack=0 (or the token no-way-back): cover is "behind him" only along his task's straight line.
        wayBack: !/[?&]wayBack=(0|false|off)(&|$)/i.test(location.search),
        // ?stayHere=0 (or the token no-stay-here): "stay where you are" is the place he was when it was sent.
        stayHere: !/[?&]stayHere=(0|false|off)(&|$)/i.test(location.search),
        // ?scoutSearch=0 (or the token no-scout-search): a squad in a building sends its scout and one more man.
        scoutSearch: !/[?&]scoutSearch=(0|false|off)(&|$)/i.test(location.search),
        // ?scoutHold=0 (or the token no-scout-hold): a search that meets the enemy walks its searchers back.
        scoutHold: !/[?&]scoutHold=(0|false|off)(&|$)/i.test(location.search),
        // ?trenchAhead=0 (or the token no-trench-ahead): a man out of a trench may run back into it for cover.
        trenchAhead: !/[?&]trenchAhead=(0|false|off)(&|$)/i.test(location.search),
        // ?reacquire=0 (or the token no-reacquire): a break in sight under 1 s keeps the sighting (no wait).
        reacquire: !/[?&]reacquire=(0|false|off)(&|$)/i.test(location.search),
        // ?popSettle=0 (or the token no-pop-settle): a man fires the tick he makes out a man who pops up.
        popSettle: !/[?&]popSettle=(0|false|off)(&|$)/i.test(location.search),
        // The new general (#1238, ?general=g4b) is on by default (Ivan 2026-12-28): his whole stack below,
        // axis ledger through objectiveSight. ?general=off rolls back to the shipping general; ?<option>=0 drops one.
        evidenceAge: !/[?&](general|evidenceAge)=(0|false|off)(&|$)/i.test(location.search),
        ownForceReports: !/[?&](general|ownForceReports)=(0|false|off)(&|$)/i.test(location.search),
        shiftTies: !/[?&](general|shiftTies)=(0|false|off)(&|$)/i.test(location.search),
        etaSources: !/[?&](general|etaSources)=(0|false|off)(&|$)/i.test(location.search),
        reportedPower: !/[?&](general|reportedPower)=(0|false|off)(&|$)/i.test(location.search),
        singleAssault: !/[?&](general|singleAssault)=(0|false|off)(&|$)/i.test(location.search),
        courseChoice: !/[?&](general|courseChoice)=(0|false|off)(&|$)/i.test(location.search),
        reactionConfidence: !/[?&](general|reactionConfidence)=(0|false|off)(&|$)/i.test(location.search),
        jointRendezvous: !/[?&](general|jointRendezvous)=(0|false|off)(&|$)/i.test(location.search),
        boundedProbe: !/[?&](general|boundedProbe)=(0|false|off)(&|$)/i.test(location.search),
        openingCommitment: !/[?&](general|openingCommitment)=(0|false|off)(&|$)/i.test(location.search),
        measuredProximity: !/[?&](general|measuredProximity)=(0|false|off)(&|$)/i.test(location.search),
        coordinatedAssault: !/[?&](general|coordinatedAssault)=(0|false|off)(&|$)/i.test(location.search),
        haltedCourse: !/[?&](general|haltedCourse)=(0|false|off)(&|$)/i.test(location.search),
        contactAssault: !/[?&](general|contactAssault)=(0|false|off)(&|$)/i.test(location.search),
        resumedAssault: !/[?&](general|resumedAssault)=(0|false|off)(&|$)/i.test(location.search),
        nextObjective: !/[?&](general|nextObjective)=(0|false|off)(&|$)/i.test(location.search),
        clearObjective: !/[?&](general|clearObjective)=(0|false|off)(&|$)/i.test(location.search),
        approachBarrage: !/[?&](general|approachBarrage)=(0|false|off)(&|$)/i.test(location.search),
        freeMarch: !/[?&](general|freeMarch)=(0|false|off)(&|$)/i.test(location.search),
        tankEffort: !/[?&](general|tankEffort)=(0|false|off)(&|$)/i.test(location.search),
        freeObjective: !/[?&](general|freeObjective)=(0|false|off)(&|$)/i.test(location.search),
        renewedAttack: !/[?&](general|renewedAttack)=(0|false|off)(&|$)/i.test(location.search),
        objectiveSight: !/[?&](general|objectiveSight)=(0|false|off)(&|$)/i.test(location.search),
        recoveryBarrage: !/[?&](general|recoveryBarrage)=(0|false|off)(&|$)/i.test(location.search),
        assemblyIntel: !/[?&](general|assemblyIntel)=(0|false|off)(&|$)/i.test(location.search),
        selectiveCommitment: !/[?&](general|selectiveCommitment)=(0|false|off)(&|$)/i.test(location.search),
        mutualSupport: !/[?&](general|mutualSupport)=(0|false|off)(&|$)/i.test(location.search),
        holderRelease: !/[?&](general|holderRelease)=(0|false|off)(&|$)/i.test(location.search),
        footEta: !/[?&](general|footEta)=(0|false|off)(&|$)/i.test(location.search),
        shiftAccess: !/[?&](general|shiftAccess)=(0|false|off)(&|$)/i.test(location.search),
        footExposure: !/[?&](general|footExposure)=(0|false|off)(&|$)/i.test(location.search),
        terrainIntel: !/[?&](general|terrainIntel)=(0|false|off)(&|$)/i.test(location.search),
        routeCover: !/[?&](general|routeCover)=(0|false|off)(&|$)/i.test(location.search),
        axisLedger: !/[?&](general|axisLedger)=(0|false|off)(&|$)/i.test(location.search),
        // defendObserve/pullBackObserve: the generals' distress missions (G2a, G2b; #905), part of the stack above.
        defendObserve: !/[?&](general|defendObserve)=(0|false|off)(&|$)/i.test(location.search),
        pullBackObserve: !/[?&](general|pullBackObserve)=(0|false|off)(&|$)/i.test(location.search),
        strongpointComparison: /[?&]strongpointComparison=(1|true|on)(&|$)/i.test(location.search),
        strongpointCosts: /[?&]strongpointCosts=(1|true|on)(&|$)/i.test(location.search),
        strongpointShelter: /[?&]strongpointShelter=(1|true|on)(&|$)/i.test(location.search),
        strongpointLinks: /[?&]strongpointLinks=(1|true|on)(&|$)/i.test(location.search),
        strongpointCourses: /[?&]strongpointCourses=(1|true|on)(&|$)/i.test(location.search),
        strongpointEvidence: /[?&]strongpointEvidence=(1|true|on)(&|$)/i.test(location.search)
      };
    if (which === 'B') {
      var v = el('variant').value;
      if (v === 'cautious') doctrine = DOCTRINES.cautious.doctrine;
      else if (v === 'aggressive') doctrine = DOCTRINES.aggressive.doctrine;
      else if (v === 'slow-comms') config = { radioDelay: 4.5, voiceBase: 0.5, voicePerMetre: 0.03 };
      else if (v === 'no-care') flags.care = false;
      else if (v === 'no-estimate') flags.estimate = false;
      else if (v === 'no-recover') flags.recover = false;
      else if (v === 'all-windows') flags.fewWindows = false;
      else if (v === 'outdoors') flags.indoors = false;
      else if (v === 'no-window-posts') flags.windowPosts = false;
      else if (v === 'no-finish-off') flags.finishOff = false;
      else if (v === 'no-medic-nerve') flags.medicNerve = false;
      else if (v === 'no-posts-only') flags.postsOnly = false;
      else if (v === 'no-variety') flags.variety = false;
      else if (v === 'no-medic-kit') flags.medicKit = false;
      else if (v === 'no-self-aid') flags.selfAid = false;
      else if (v === 'no-patch-up') flags.patchUp = false;
      else if (v === 'no-medic-smoke') flags.medicSmoke = false;
      else if (v === 'no-medic-route') flags.medicRoute = false;
      else if (v === 'no-corner-wait') flags.cornerWait = false;
      else if (v === 'no-press-on') flags.pressOn = false;
      else if (v === 'no-break-drop') flags.breakDrop = false;
      else if (v === 'no-bound-on-fire') flags.boundOnFire = false;
      else if (v === 'no-window-throw') flags.windowThrow = false;
      else if (v === 'no-wall-grenade') flags.wallGrenade = false;
      else if (v === 'no-intention') flags.intention = false;
      else if (v === 'axis-ledger') flags.axisLedger = true;
      else if (v === 'defend-observe') {
        flags.axisLedger = true;
        flags.defendObserve = true;
      } else if (v === 'pull-back-observe') {
        flags.axisLedger = true;
        flags.defendObserve = true;
        flags.pullBackObserve = true;
      } else if (v === 'no-downed-clear') flags.downedClear = false;
      else if (v === 'no-arrived-hold') flags.arrivedHold = false;
      else if (v === 'no-drop-not-back') flags.dropNotBack = false;
      else if (v === 'no-room-edge') flags.roomEdge = false;
      else if (v === 'no-rush-kneel') flags.rushKneel = false;
      else if (v === 'no-medic-on-way') flags.medicOnWay = false;
      else if (v === 'no-contact-clock') flags.contactClock = false;
      else if (v === 'no-isolated-drop') flags.isolatedDrop = false;
      else if (v === 'no-clear-of-casualty') flags.clearOfCasualty = false;
      else if (v === 'no-track-back') flags.trackBack = false;
      else if (v === 'no-track-back-aside') flags.trackBackAside = false;
      else if (v === 'no-settle-safe') flags.settleSafe = false;
      else if (v === 'no-drag-follow') flags.dragFollow = false;
      else if (v === 'no-casualty-keep') flags.casualtyKeep = false;
      else if (v === 'no-haul-done') flags.haulDone = false;
      else if (v === 'no-room-one') flags.roomOne = false;
      else if (v === 'no-care-commit') flags.careCommit = false;
      else if (v === 'no-patch-quiet') flags.patchQuiet = false;
      else if (v === 'no-nade-wait') flags.nadeWait = false;
      else if (v === 'no-toward-held') flags.towardHeld = false;
      else if (v === 'no-haul-straight') flags.haulStraight = false;
      else if (v === 'no-bound-past') flags.boundPast = false;
      else if (v === 'no-hop-test') flags.hopTest = false;
      else if (v === 'no-haul-clear') flags.haulClear = false;
      else if (v === 'no-bound-lateral') flags.boundLateral = false;
      else if (v === 'no-move-owner') flags.moveOwner = false;
      else if (v === 'no-route-shout') flags.routeShout = false;
      else if (v === 'no-go-to-ground') flags.goToGround = false;
      else if (v === 'no-panic') flags.panic = false;
      else if (v === 'no-corner-squeeze') flags.cornerSqueeze = false;
      else if (v === 'no-step-past') flags.stepPast = false;
      else if (v === 'no-clear-nerve') flags.clearNerve = false;
      else if (v === 'no-weapons') flags.weapons = false;
      else if (v === 'no-burst-stop') flags.burstStop = false;
      else if (v === 'no-medic-protect') flags.medicProtect = false;
      else if (v === 'no-medic-range') flags.medicRange = false;
      else if (v === 'no-downed-medic-sight') flags.downedMedicSight = false;
      else if (v === 'no-break-reach') flags.breakReach = false;
      else if (v === 'no-sight-react') flags.sightReact = false;
      else if (v === 'no-sight-floor') flags.sightFloor = false;
      else if (v === 'no-aim-settle') flags.aimSettle = false;
      else if (v === 'no-respawn') flags.respawn = false;
      else if (v === 'no-claim-index') flags.claimIndex = false;
      else if (v === 'no-trench-spots') flags.trenchSpots = false;
      else if (v === 'no-way-back') flags.wayBack = false;
      else if (v === 'no-stay-here') flags.stayHere = false;
      else if (v === 'no-scout-search') flags.scoutSearch = false;
      else if (v === 'no-scout-hold') flags.scoutHold = false;
      else if (v === 'no-trench-ahead') flags.trenchAhead = false;
      else if (v === 'no-reacquire') flags.reacquire = false;
      else if (v === 'no-pop-settle') flags.popSettle = false;
      else if (v === 'instant-comms') config = { radioDelay: 0.1, voiceBase: 0.02, voicePerMetre: 0 };
    }
    var made = {
      seed: seed(),
      duration: 1200,
      scenario: el('scenario').value,
      squads: sc.squads,
      enemySquads: sc.enemySquads,
      perSquad: sc.perSquad,
      doctrine: doctrine,
      config: config,
      care: flags.care,
      estimate: flags.estimate,
      recover: flags.recover,
      fewWindows: flags.fewWindows,
      indoors: flags.indoors,
      windowPosts: flags.windowPosts,
      finishOff: flags.finishOff,
      medicNerve: flags.medicNerve,
      postsOnly: flags.postsOnly,
      variety: flags.variety,
      medicKit: flags.medicKit,
      selfAid: flags.selfAid,
      patchUp: flags.patchUp,
      medicSmoke: flags.medicSmoke,
      medicProtect: flags.medicProtect,
      medicRange: flags.medicRange,
      downedMedicSight: flags.downedMedicSight,
      ballistics: flags.ballistics,
      trueFlight: flags.trueFlight,
      medicRoute: flags.medicRoute,
      cornerWait: flags.cornerWait,
      pressOn: flags.pressOn,
      breakDrop: flags.breakDrop,
      boundOnFire: flags.boundOnFire,
      windowThrow: flags.windowThrow,
      wallGrenade: flags.wallGrenade,
      intention: flags.intention,
      evidenceAge: flags.evidenceAge,
      ownForceReports: flags.ownForceReports,
      shiftTies: flags.shiftTies,
      etaSources: flags.etaSources,
      reportedPower: flags.reportedPower,
      singleAssault: flags.singleAssault,
      courseChoice: flags.courseChoice,
      reactionConfidence: flags.reactionConfidence,
      jointRendezvous: flags.jointRendezvous,
      holderRelease: flags.holderRelease,
      mutualSupport: flags.mutualSupport,
      selectiveCommitment: flags.selectiveCommitment,
      assemblyIntel: flags.assemblyIntel,
      boundedProbe: flags.boundedProbe,
      openingCommitment: flags.openingCommitment,
      measuredProximity: flags.measuredProximity,
      coordinatedAssault: flags.coordinatedAssault,
      haltedCourse: flags.haltedCourse,
      contactAssault: flags.contactAssault,
      resumedAssault: flags.resumedAssault,
      nextObjective: flags.nextObjective,
      clearObjective: flags.clearObjective,
      approachBarrage: flags.approachBarrage,
      freeMarch: flags.freeMarch,
      tankEffort: flags.tankEffort,
      freeObjective: flags.freeObjective,
      renewedAttack: flags.renewedAttack,
      objectiveSight: flags.objectiveSight,
      strongpointEvidence: flags.strongpointEvidence,
      strongpointCourses: flags.strongpointCourses,
      strongpointLinks: flags.strongpointLinks,
      strongpointComparison: flags.strongpointComparison,
      strongpointShelter: flags.strongpointShelter,
      strongpointCosts: flags.strongpointCosts,
      recoveryBarrage: flags.recoveryBarrage,
      footEta: flags.footEta,
      shiftAccess: flags.shiftAccess,
      footExposure: flags.footExposure,
      terrainIntel: flags.terrainIntel,
      routeCover: flags.routeCover,
      axisLedger: flags.axisLedger,
      defendObserve: flags.defendObserve,
      pullBackObserve: flags.pullBackObserve,
      downedClear: flags.downedClear,
      arrivedHold: flags.arrivedHold,
      dropNotBack: flags.dropNotBack,
      roomEdge: flags.roomEdge,
      rushKneel: flags.rushKneel,
      medicOnWay: flags.medicOnWay,
      contactClock: flags.contactClock,
      isolatedDrop: flags.isolatedDrop,
      clearOfCasualty: flags.clearOfCasualty,
      trackBack: flags.trackBack,
      trackBackAside: flags.trackBackAside,
      settleSafe: flags.settleSafe,
      dragFollow: flags.dragFollow,
      casualtyKeep: flags.casualtyKeep,
      haulDone: flags.haulDone,
      roomOne: flags.roomOne,
      careCommit: flags.careCommit,
      patchQuiet: flags.patchQuiet,
      nadeWait: flags.nadeWait,
      towardHeld: flags.towardHeld,
      haulStraight: flags.haulStraight,
      boundPast: flags.boundPast,
      hopTest: flags.hopTest,
      haulClear: flags.haulClear,
      boundLateral: flags.boundLateral,
      moveOwner: flags.moveOwner,
      routeShout: flags.routeShout,
      goToGround: flags.goToGround,
      panic: flags.panic,
      cornerSqueeze: flags.cornerSqueeze,
      playerCone: flags.playerCone,
      stepPast: flags.stepPast,
      clearNerve: flags.clearNerve,
      weapons: flags.weapons,
      burstStop: flags.burstStop,
      breakReach: flags.breakReach,
      sightReact: flags.sightReact,
      sightFloor: flags.sightFloor,
      observedAim: flags.observedAim,
      aiSpread: flags.aiSpread,
      aimSettle: flags.aimSettle,
      respawn: flags.respawn,
      claimIndex: flags.claimIndex,
      trenchSpots: flags.trenchSpots,
      wayBack: flags.wayBack,
      stayHere: flags.stayHere,
      scoutSearch: flags.scoutSearch,
      scoutHold: flags.scoutHold,
      trenchAhead: flags.trenchAhead,
      reacquire: flags.reacquire,
      popSettle: flags.popSettle
    };
    made.destruction = /[?&]destruction=1(&|$)/.test(location.search);
    // Normal play offers all missions. An explicit selection isolates a preview or a subset of tools.
    const airOff = key => new RegExp('[?&]' + key + '=(0|false|off)(&|$)', 'i').test(location.search);
    const airOn = key => new RegExp('[?&]' + key + '=1(&|$)').test(location.search);
    const scene = /[?&]supportScene=(T[123])(&|$)/.exec(location.search);
    made.supportPoints = !airOff('supportPoints');
    if (airOn('g5Opportunity')) made.g5Opportunity = true;
    if (airOn('mortarFX') && !airOff('mortarFX')) made.mortarFX = true;
    const kinds = ['airBombing', 'airDrop', 'airStrafe'];
    const selected = kinds.some(airOn);
    made.airSupport = !airOff('airSupport');
    for (const key of kinds) made[key] = made.airSupport && !airOff(key) && (!selected || airOn(key));
    if (!made.respawn) made.airDrop = false;
    made.airBattery = made.airStrafe && !airOff('airBattery');
    if (selected && kinds.some(key => made[key]) && airOn('airDemo')) made.airDemo = true;
    if (scene) {
      made.supportScene = scene[1];
      made.airBombing = scene[1] === 'T1' && made.airSupport && !airOff('airBombing');
      made.airStrafe = scene[1] === 'T2' && made.airSupport && !airOff('airStrafe');
      made.airDrop = false;
      made.airBattery = made.airStrafe && !airOff('airBattery');
      made.airDemo = true;
    }
    made.airGeneral =
      made.airSupport &&
      !made.airDemo &&
      !airOff('airGeneral') &&
      made.axisLedger &&
      made.evidenceAge &&
      made.ownForceReports &&
      kinds.some(key => made[key]);
    made.airBearing = made.airGeneral;
    if (made.airGeneral && made.supportPoints && airOn('airResponse')) made.airResponse = true;
    if (made.airGeneral && made.supportPoints && airOn('airRecon')) made.airRecon = true;
    if (made.airSupport && made.airDrop && made.airDemo) {
      const altitude = /[?&]airDropAltitudeFt=([0-9]+)(&|$)/.exec(location.search);
      if (altitude && +altitude[1] >= 300 && +altitude[1] <= 1000) made.airDropAltitudeFt = +altitude[1];
    }
    // A/B comparisons stay autonomous, as does a camera-only Lab.
    if (
      !comparing &&
      made.airSupport &&
      made.airDrop &&
      made.respawn &&
      /[?&]airDropPlayer=1(&|$)/.test(location.search) &&
      !NO_PLAYER
    )
      made.airDropPlayer = true;
    var built = BraidWorld.createBattle(made);
    built.__opts = made; // simWorker: the worker builds the same battle from these
    return built;
  }

  function reset() {
    // A new battle ends the player's session: nobody of the old one is played.
    endDropView();
    fps = null;
    state.playerSession = false;
    if (mapCam) {
      cam.mul = mapCam.mul;
      mapCam = null;
    }
    var previous = state.a;
    state.a = makeBattle('A');
    // The old battle's roof pictures and baked scars (canvases, and textures under ?webgl=1) go with it.
    if (previous && previous !== state.a && previous.terrain && typeof BraidTerrainArt !== 'undefined')
      BraidTerrainArt.release(previous.terrain);
    if (MAP !== (state.a.size || 500)) {
      MAP = state.a.size || 500;
      cam.x = cam.z = MAP / 2;
      cam.mul = 1;
    }
    fitBacking();
    /* On a phone the map starts filling the screen (a portrait screen
       showing the whole square map would be two-thirds empty); pinch out
       or Y on the controller for the whole map. */
    if (document.documentElement.classList.contains('mobile') && cam.mul === 1)
      zoomTo(Math.max(VW, VH) / Math.min(VW, VH));
    syncZoomSelect();
    el('compareResults').textContent = '';
    state.b = null;
    state.view = 'A';
    state.selected = null;
    state.accumulator = 0;
    state.running = false;
    el('run').textContent = 'Run';
    el('pause').textContent = 'Pause';
    el('compare').textContent = 'A/B compare';
    el('badge').textContent = 'A · ' + DOCTRINES[el('doctrine').value].label;
    el('compareNote').textContent =
      'Run A/B to compare two complete battles on one seed. Change doctrine or the variant, then read the tactical metrics.';
    // A new battle: the generals brief first (intention). showTab is set up once the page has its tabs.
    briefSeen = [0, 0];
    if (
      showTabFn &&
      state.a.rt.plans &&
      state.a.rt.plans.length &&
      !el('tab-compareTab').classList.contains('active')
    )
      showTabFn('brief');
    updatePanel(true);
  }

  function xy(x, z) {
    return [(x - cam.x) * cam.ppm + VW / 2, (cam.z - z) * cam.ppm + VH / 2];
  }
  function color(side, a) {
    return side === 0
      ? 'rgba(115,175,255,' + (a == null ? 1 : a) + ')'
      : 'rgba(255,120,105,' + (a == null ? 1 : a) + ')';
  }
  function line(a, b, stroke, width, dash) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width || 1;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function ring(x, z, r, stroke, width, dash) {
    var p = xy(x, z);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width || 1;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    ctx.arc(p[0], p[1], r * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function text(s, x, z, fill, font) {
    var p = xy(x, z);
    ctx.fillStyle = fill;
    ctx.font = font || '10px monospace';
    ctx.fillText(s, p[0] + 5, p[1] - 5);
  }

  /* Ground marks from the world: blood spatter, drips, grenade scorch.
     Fresh blood is bright; it darkens over a minute as it soaks in. In the
     player view, only the marks he can see on the ground (a scorch from
     farther off). fogMemory: the ones he has seen stay as he last saw them
     (their age then), dimmed while he cannot see them, also after the
     world has dropped them (its 900-mark cap), until he looks at the spot
     again and they are not there (Kit 7680245029: memory, not truth). */
  // markCull: is this spot (and reach rm metres round it) off the screen?
  function offView(x, z, rm) {
    var p = xy(x, z),
      edge = 40 + rm * scale;
    return p[0] < -edge || p[0] > VW + edge || p[1] < -edge || p[1] > VH + edge;
  }
  /* seenOnce: what the played man has seen of the things that never move (marks, the dead). true once seen;
     otherwise the battle time he last looked, so he looks once a tick. A new battle or man starts it afresh. */
  var seenOnce = null;
  function seenOnceSees(b, o, x, z, stance) {
    if (!seenOnce || seenOnce.b !== b || seenOnce.who !== fps.m.id)
      seenOnce = { b: b, who: fps.m.id, at: new WeakMap() };
    var v = seenOnce.at.get(o);
    if (v === true) return true;
    if (v === b.time) return false;
    var yes = fpsSees(x, z, stance);
    seenOnce.at.set(o, yes ? true : b.time);
    return yes;
  }
  /* groundBake: per battle, two layers of tiles (marks; the dead with their shadows), and what is in them. */
  var bake = null,
    bakeCount = 0, // items baked so far (hitchLog reads it)
    bakeTileUps = 0; // bake tiles drawn after new paint, so re-uploaded under Pixi (hitchLog)
  function bakeNow(b) {
    if (!GROUND_BAKE || fps || scale > BAKE_MAX_PPM) return null;
    if (bake && bake.b !== b) freeBake(bake); // a new battle: the old tiles' canvases and textures go
    if (!bake || bake.b !== b)
      bake = {
        b: b,
        marks: Object.create(null),
        dead: Object.create(null),
        done: new WeakSet(),
        budget: 0,
        at: Object.create(null), // bakeSmooth: when each tile last took paint (performance.now)
        tile: null,
        until: 0
      };
    /* Under Pixi the baked men are KTX2 sheets that only the WebGL context can draw: a dead man cannot be painted
       onto a 2D tile there, so he stays live (Ivan's phone froze, #1073 7878092165). */
    bake.gl = !!ctx.braidGL;
    return bake;
  }
  function freeBake(bk) {
    [bk.marks, bk.dead].forEach(function (layer) {
      for (var key in layer) {
        if (typeof BraidGL !== 'undefined' && BraidGL.release) BraidGL.release(layer[key].c);
        layer[key].c.width = layer[key].c.height = 0;
      }
    });
  }
  // Paint into every tile of the layer that the square of reach rm round (x, z) touches.
  function bakeInto(layer, x, z, rm, paint) {
    var T = BAKE_TILE_M,
      px = T * BAKE_PPM;
    for (var tx = Math.floor((x - rm) / T); tx <= Math.floor((x + rm) / T); tx++)
      for (var tz = Math.floor((z - rm) / T); tz <= Math.floor((z + rm) / T); tz++) {
        var key = tx + ',' + tz,
          t = layer[key];
        if (!t) {
          var c = document.createElement('canvas');
          c.width = c.height = px;
          t = layer[key] = { c: c, g: c.getContext('2d'), x0: tx * T, z1: (tz + 1) * T };
        }
        paint(t.g, (x - t.x0) * BAKE_PPM, (t.z1 - z) * BAKE_PPM);
        t.dirty = true;
      }
  }
  /* bakeSmooth: may this frame paint something at (x, z) into the layer? One tile a frame, BAKE_MS of painting,
     and each tile at most once every BAKE_TILE_GAP_MS. */
  function bakeSlot(bk, layer, x, z) {
    if (!BAKE_SMOOTH) return true;
    var key =
        (layer === bk.marks ? 'm' : 'd') + Math.floor(x / BAKE_TILE_M) + ',' + Math.floor(z / BAKE_TILE_M),
      t = performance.now();
    if (bk.tile) return bk.tile === key && t < bk.until;
    if (t - (bk.at[key] || -1e9) < BAKE_TILE_GAP_MS) return false;
    bk.tile = key;
    bk.at[key] = t;
    bk.until = t + BAKE_MS;
    return true;
  }
  function drawBaked(layer) {
    var T = BAKE_TILE_M;
    for (var key in layer) {
      var t = layer[key],
        a = xy(t.x0, t.z1),
        w = T * scale;
      if (a[0] > VW || a[1] > VH || a[0] + w < 0 || a[1] + w < 0) continue;
      if (t.dirty) {
        t.dirty = false;
        bakeTileUps++; // its texture goes up again with this draw (hitchLog)
      }
      ctx.drawImage(t.c, a[0], a[1], w, w);
    }
  }
  // A settled mark into the marks layer (true: it is there now, or soaked away to nothing).
  function bakeMark(bk, m, now) {
    if (bk.done.has(m)) return true;
    if (bk.marksOff) return false;
    var age = now - m.t;
    if (age < BAKE_MARK_AGE || bk.budget <= 0) return false;
    if (m.kind === 'drip') {
      bk.done.add(m);
      return true; // soaked in: nothing left to paint
    }
    if (!bakeSlot(bk, bk.marks, m.x, m.z)) return false;
    bk.budget--;
    bk.done.add(m);
    bakeCount++;
    var ss = scale,
      sc = ctx;
    scale = BAKE_PPM;
    try {
      bakeInto(bk.marks, m.x, m.z, Math.max(m.r || 0, 3 * (m.s || 1)) + 1, function (g, x, y) {
        ctx = g;
        drawMark(m, age, [x, y]);
      });
    } catch (err) {
      // A paint that fails must not stop the frame loop: marks go back to live drawing for this battle.
      bk.marksOff = true;
      bk.done.delete(m);
      if (typeof console !== 'undefined') console.warn('groundBake: marks off', err);
      return false;
    } finally {
      scale = ss;
      ctx = sc;
    }
    return true;
  }
  var bakeShade = null; // groundBake: one dead man's shadow, solid, before it goes on a tile at 0.37
  function bakeDead(bk, who, now) {
    if (bk.done.has(who)) return true;
    if (bk.gl || bk.deadOff) return false;
    if (now - (who.diedAt || 0) < BAKE_DEAD_AGE || bk.budget <= 0) return false;
    if (typeof BraidAtlas !== 'undefined' && BraidAtlas.on) {
      if (!BraidAtlas.ready()) return false;
      // A fall can be longer than the map cache's minimum age. Only stamp its
      // settled pose and shadow into the ground, never a mid-fall frame.
      var fall = BraidPresentation.smooth && BraidAtlas.corpse(who, now);
      if (fall && fall.p < 1) return false;
    }
    if (!bakeSlot(bk, bk.dead, who.x, who.z)) return false;
    bk.budget--;
    bk.done.add(who);
    bakeCount++;
    var R = 8,
      S = Math.ceil(2 * R * BAKE_PPM);
    if (!bakeShade) {
      bakeShade = document.createElement('canvas');
      bakeShade.width = bakeShade.height = S;
    }
    var sg = bakeShade.getContext('2d');
    try {
      sg.setTransform(1, 0, 0, 1, 0, 0);
      sg.clearRect(0, 0, S, S);
      BraidSprites.setShadowLayer(true);
      BraidSprites.drawCorpse(sg, who, S / 2, S / 2, BAKE_PPM, now, 'shadow');
      BraidSprites.setShadowLayer(false);
      bakeInto(bk.dead, who.x, who.z, R, function (g, x, y) {
        g.save();
        g.globalAlpha = 0.37;
        g.drawImage(bakeShade, x - S / 2, y - S / 2);
        g.restore();
        BraidSprites.drawCorpse(g, who, x, y, BAKE_PPM, now, 'body');
      });
    } catch (err) {
      // As for marks: the dead go back to live drawing for this battle, and the frame goes on.
      BraidSprites.setShadowLayer(false);
      bk.deadOff = true;
      bk.done.delete(who);
      if (typeof console !== 'undefined') console.warn('groundBake: dead off', err);
      return false;
    }
    return true;
  }
  function drawMarks(b) {
    var marks = b.marks || [],
      mem = fps && FOG_MEMORY && memo ? memo : null,
      bk = bakeNow(b);
    ctx.globalAlpha = 1;
    if (bk) {
      bk.budget = BAKE_PER_FRAME;
      bk.tile = null;
      drawBaked(bk.marks);
    }
    for (var k = 0; k < marks.length; k++) {
      var m = marks[k],
        e = mem ? mem.marks.get(m) : null;
      if (e) e.live = mem.frame;
      if (bk && bakeMark(bk, m, b.time)) continue; // groundBake: drawn from its tile
      if (MARK_CULL) {
        if (m.kind === 'drip' && b.time - m.t >= 90) continue; // soaked in: nothing left to draw
        if (offView(m.x, m.z, Math.max(m.r || 0, 3 * (m.s || 1)))) continue;
      }
      var mst = m.kind === 'scorch' ? 'crouch' : 'prone';
      if (fps && !(SEEN_ONCE ? seenOnceSees(b, m, m.x, m.z, mst) : fpsSees(m.x, m.z, mst))) continue;
      if (mem) {
        if (!e) mem.marks.set(m, (e = {}));
        e.seenT = b.time;
        e.live = e.inSight = mem.frame;
      }
      drawMark(m, b.time - m.t);
    }
    if (mem) {
      ctx.globalAlpha = MEM_ALPHA;
      mem.marks.forEach(function (e, m) {
        if (e.inSight === mem.frame) return;
        var gone = e.live !== mem.frame;
        if (gone && !e.dropped) {
          e.dropped = true;
          mem.dropped.push(m);
        }
        var sp = unbobbed(toScreen(m.x, m.z)),
          edge = 40 + (m.r || 1) * scale;
        // Off his screen: not drawn, and not looked at again until it is on it (reviewer 7680658727).
        if (sp[0] < -edge || sp[0] > VW + edge || sp[1] < -edge || sp[1] > VH + edge) return;
        if (gone && !(e.checkAt > b.time)) {
          e.checkAt = b.time + MEM_RECHECK;
          if (fpsSees(m.x, m.z, m.kind === 'scorch' ? 'crouch' : 'prone')) {
            mem.marks.delete(m); // he looks, and it is gone
            return;
          }
        }
        drawMark(m, e.seenT - m.t);
      });
      // Bounded as the world's marks are: past MEM_MARKS dropped ones, the oldest are forgotten.
      while (mem.dropped.length > MEM_MARKS) mem.marks.delete(mem.dropped.shift());
    }
    ctx.globalAlpha = 1;
  }
  function drawMark(m, age, at) {
    var p = at || xy(m.x, m.z); // groundBake: at is the spot on a bake tile
    if (m.kind === 'scorch') {
      var r = Math.max(4, m.r * scale),
        g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
      g.addColorStop(0, 'rgba(18,16,12,.7)');
      g.addColorStop(0.6, 'rgba(30,26,18,.45)');
      g.addColorStop(1, 'rgba(40,34,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (combatArt && combatArt.mark(ctx, m, p, scale, age)) return;
    var fresh = Math.max(0, 1 - age / 60),
      col = 'rgba(' + Math.round(70 + 50 * fresh) + ',' + Math.round(9 + 6 * fresh) + ',10,.8)';
    ctx.fillStyle = col;
    if (m.kind === 'drip') {
      // Drops soak in and are gone in about a minute and a half.
      var dripFade = 1 - age / 90;
      if (dripFade <= 0) return;
      ctx.fillStyle =
        'rgba(' +
        Math.round(70 + 50 * fresh) +
        ',' +
        Math.round(9 + 6 * fresh) +
        ',10,' +
        (0.8 * dripFade).toFixed(3) +
        ')';
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(0.8, (0.08 + 0.08 * m.s) * scale), 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Spatter: a streak along the shot, then droplets fanning out past it.
    var ang = m.ang || 0,
      sx = Math.sin(ang),
      sy = -Math.cos(ang),
      len = Math.max(2.5, 0.45 * m.s * scale);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(sy, sx));
    ctx.beginPath();
    ctx.ellipse(0, 0, len, len * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    for (var d = 0; d < 5; d++) {
      var h = (m.h * (d + 3) * 7.13) % 1;
      ctx.beginPath();
      ctx.arc(
        len * (1 + h * 1.4),
        (h - 0.5) * len * 1.3,
        Math.max(0.7, len * (0.14 + 0.1 * ((h * 5) % 1))),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  /* A man down: the blood pool spreads under him while he bleeds, and
     stops when a medic has dressed him. On the ground, under walls and
     shadows. (A man down moves only when he is dragged.) */
  function drawPools(b) {
    var all = b.bodyList(null, true);
    if (combatArt) combatArt.drag(ctx, b, all, xy, scale, fps && fps.m, fps ? fpsSees : null);
    for (var dw = 0; dw < all.length; dw++) {
      var dn2 = all[dw];
      if (!dn2.downed) continue;
      if (fps && !fpsSees(dn2.x, dn2.z, 'prone')) continue; // a man down he cannot see: no pool
      drawPool(dn2, b.time);
    }
    // fogMemory: the pool under a man he saw lie, as it was when he last saw it, dimmed.
    var mem = fps && FOG_MEMORY ? memo : null;
    if (!mem) return;
    ctx.globalAlpha = MEM_ALPHA;
    for (var id in mem.bodies) {
      var r = mem.bodies[id];
      if (!r.inSight && r.downed && r.alive) drawPool(r, r.seenT);
    }
    // And under the old pictures left where a man was dragged from (leaveStale), as it was then.
    for (var st = 0; st < mem.stale.length; st++) {
      var sr = mem.stale[st];
      if (sr.downed && sr.alive) drawPool(sr, sr.seenT);
    }
    ctx.globalAlpha = 1;
  }
  function drawPool(dn2, now) {
    var pp = xy(dn2.x, dn2.z),
      poolAge = Math.min(1, ((dn2.stabilized ? dn2.downedAt + 20 : now) - dn2.downedAt) / 60),
      pr2 = Math.max(2.5, (0.4 + 0.8 * Math.max(0, poolAge)) * scale);
    if (combatArt && combatArt.pool(ctx, pp, pr2, dn2)) return;
    ctx.fillStyle = 'rgba(96,10,10,.72)';
    ctx.beginPath();
    ctx.ellipse(pp[0] + pr2 * 0.2, pp[1] + pr2 * 0.3, pr2, pr2 * 0.75, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  /* Building tops, drawn over the men: the house walls, window frames and
     a lintel over every door at full opacity, so a man at a window or in a
     doorway is framed by the wall rather than drawn on top of it. Then the
     roof: solid while nobody is inside, fading to 50% while anyone is, so
     you can watch the room fight. */
  // Building indices are assigned lazily and can repeat across scenarios.
  var roofAlpha = new WeakMap();
  function rectPath(f, grow) {
    var p = xy(f.x, f.z),
      hw = (f.hw + (grow || 0)) * scale,
      hd = (f.hd + (grow || 0)) * scale;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(-(f.a || 0));
    return { hw: hw, hd: hd };
  }
  function drawBuildingTops(b, liveList, time, view) {
    var occupied = new Set();
    for (var j = 0; j < liveList.length; j++) {
      var body = liveList[j].body;
      occupied.add(b.terrain.buildingAt(body.x, body.z));
    }
    var feats = b.terrain.features,
      blds = [];
    for (var k = 0; k < feats.length; k++) {
      var f = feats[k];
      if (view && view.ppm < 8 && b.terrain.scenery && b.terrain.scenery.urban && f.type !== 'building')
        continue;
      if (view && f.hw != null) {
        var reach = f.hw + f.hd + 2;
        if (
          f.x + reach < view.x0 ||
          f.x - reach > view.x0 + view.w / view.ppm ||
          f.z - reach > view.z1 ||
          f.z + reach < view.z1 - view.h / view.ppm
        )
          continue;
      }
      if (f.type === 'bwall') {
        var r = rectPath(f);
        if (BraidTerrainArt.masonry(ctx, f, r.hw, r.hd)) {
          ctx.restore();
          continue;
        }
        ctx.fillStyle = '#6b5547';
        ctx.fillRect(-r.hw, -r.hd, r.hw * 2, r.hd * 2);
        ctx.fillStyle = '#b39f8a';
        ctx.fillRect(-r.hw, -r.hd, r.hw * 2, r.hd * 0.8);
        ctx.strokeStyle = '#2b2018';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-r.hw, -r.hd, r.hw * 2, r.hd * 2);
        ctx.restore();
      } else if (f.type === 'sill') {
        // The window: frame and sill, glass line across the middle.
        var s = rectPath(f);
        ctx.fillStyle = '#8f8572';
        ctx.fillRect(-s.hw, -s.hd, s.hw * 2, s.hd * 2);
        ctx.fillStyle = 'rgba(150,180,195,.8)';
        ctx.fillRect(-s.hw + 1.5, -Math.max(0.6, s.hd * 0.22), s.hw * 2 - 3, Math.max(1.2, s.hd * 0.44));
        ctx.strokeStyle = '#3b2c20';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-s.hw, -s.hd, s.hw * 2, s.hd * 2);
        ctx.restore();
      } else if (f.type === 'building') blds.push(f);
    }
    blds.forEach(function (B) {
      // Door lintels: a timber beam across each doorway, in the wall's line.
      (B.doors || []).forEach(function (d) {
        if (d.broken || d.breach) return;
        var l = rectPath({ x: d.x, z: d.z, hw: 1.7, hd: 0.55, a: B.a || 0 });
        ctx.fillStyle = '#4b3826';
        ctx.fillRect(-l.hw, -l.hd, l.hw * 2, l.hd * 2);
        ctx.strokeStyle = '#21160d';
        ctx.lineWidth = 1;
        ctx.strokeRect(-l.hw, -l.hd, l.hw * 2, l.hd * 2);
        ctx.restore();
      });
      if (B.collapsed) return;
      // Roof: fades while anyone, of either side, is inside.
      var inside = occupied.has(B);
      var want = inside ? (BraidTerrainArt.furnished ? 0.14 : 0.5) : 1,
        prev = roofAlpha.get(B),
        dt = prev && time != null ? time - prev.time : 1 / 60,
        cur =
          !prev || dt < 0 || (want !== prev.want && dt === 0)
            ? want
            : want + (prev.value - want) * Math.pow(0.85, 60 * dt);
      roofAlpha.set(B, { value: cur, time: time, want: want });
      var shed = B.hw * B.hd < 50,
        rr = rectPath(B, 0.45);
      ctx.globalAlpha = B.exposed ? cur * 0.52 : cur;
      if (BraidTerrainArt.roof(ctx, B, rr.hw, rr.hd)) {
        ctx.restore();
        return;
      }
      ctx.fillStyle = shed ? '#5d5c55' : '#7b4433';
      ctx.fillRect(-rr.hw, -rr.hd, rr.hw * 2, rr.hd * 2);
      // Two pitches meeting on a ridge along the long side; tile courses.
      var along = rr.hw >= rr.hd;
      ctx.fillStyle = shed ? 'rgba(255,255,255,.07)' : 'rgba(255,220,190,.08)';
      if (along) ctx.fillRect(-rr.hw, -rr.hd, rr.hw * 2, rr.hd);
      else ctx.fillRect(-rr.hw, -rr.hd, rr.hw, rr.hd * 2);
      ctx.strokeStyle = shed ? 'rgba(30,30,28,.45)' : 'rgba(60,25,18,.5)';
      ctx.lineWidth = 1;
      var step = Math.max(2.5, 0.8 * scale);
      ctx.beginPath();
      if (along)
        for (var y = -rr.hd + step; y < rr.hd; y += step) {
          ctx.moveTo(-rr.hw, y);
          ctx.lineTo(rr.hw, y);
        }
      else
        for (var x = -rr.hw + step; x < rr.hw; x += step) {
          ctx.moveTo(x, -rr.hd);
          ctx.lineTo(x, rr.hd);
        }
      ctx.stroke();
      ctx.strokeStyle = shed ? '#3a3a35' : '#4a2419';
      ctx.lineWidth = Math.max(1.5, 0.25 * scale);
      ctx.beginPath();
      if (along) {
        ctx.moveTo(-rr.hw, 0);
        ctx.lineTo(rr.hw, 0);
      } else {
        ctx.moveTo(0, -rr.hd);
        ctx.lineTo(0, rr.hd);
      }
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-rr.hw, -rr.hd, rr.hw * 2, rr.hd * 2);
      ctx.globalAlpha = 1;
      ctx.restore();
    });
  }

  /* Every shadow, living and dead, goes into one opaque layer that is laid
     on the ground once at 37%. Overlapping shadows merge instead of stacking
     darker, and no shadow is ever painted over a neighbour's body. */
  var shadowCanvas = null;
  function drawShadows(poseTime, deadList, liveList) {
    if (!ctx.braidGL) {
      if (!shadowCanvas) shadowCanvas = document.createElement('canvas');
      if (shadowCanvas.width !== canvas.width || shadowCanvas.height !== canvas.height) {
        shadowCanvas.width = canvas.width;
        shadowCanvas.height = canvas.height;
      }
    }
    var sc;
    if (ctx.braidGL) {
      // webgl: the shadows go into a Pixi group shown at the same 0.37 as a whole (no shadow canvas).
      sc = ctx;
      sc.save();
      sc.braidGroup();
    } else {
      sc = shadowCanvas.getContext('2d');
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.clearRect(0, 0, shadowCanvas.width, shadowCanvas.height);
    }
    applyView(sc);
    BraidSprites.setShadowLayer(true);
    for (var k = 0; k < deadList.length; k++)
      BraidSprites.drawCorpse(
        sc,
        deadList[k].body,
        deadList[k].p[0],
        deadList[k].p[1],
        scale,
        poseTime,
        'shadow'
      );
    for (var j = 0; j < liveList.length; j++) {
      var made = liveList[j].made == null ? 1 : liveList[j].made; // fogMemory: a man not yet made out casts as much as shows
      if (made <= 0) continue;
      sc.globalAlpha = made;
      BraidSprites.draw(
        sc,
        liveList[j].pose,
        liveList[j].p[0],
        liveList[j].p[1],
        scale,
        false,
        poseTime,
        'shadow'
      );
      sc.globalAlpha = 1;
    }
    BraidSprites.setShadowLayer(false);
    if (sc.braidGL) {
      sc.braidGroupEnd(0.37);
      sc.restore();
      return;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.37;
    ctx.drawImage(shadowCanvas, 0, 0);
    ctx.restore();
  }

  var scenery = typeof BraidClimate !== 'undefined' ? BraidClimate : null;
  var lensMode = el('lensMode'),
    lens =
      typeof BraidCamera === 'function'
        ? BraidCamera({
            mobile:
              !!(scenery && scenery.mobile) ||
              (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches),
            still: !!(scenery && scenery.still),
            film: scenery ? scenery.options.film : 'off'
          })
        : null;
  if (lensMode) {
    var requestedLens = new URLSearchParams(location.search).get('bodycam');
    // Off unless asked for (Ivan 2026-12-18): ?bodycam=player (or 1) or ?bodycam=all, or the Metrics select.
    lensMode.value =
      requestedLens === 'all'
        ? 'all'
        : requestedLens === 'player' || requestedLens === '1'
          ? 'player'
          : 'off';
    lensMode.onchange = function () {
      if (lens) lens.reset();
      if (bodyBob) bodyBob.reset();
    };
  }
  // ?webgl=1: the lens draws with the Lab's GPU layers and Pixi's own copy of the frame (camera.js opticsGL).
  var lensIO = {
    gl: function () {
      return !!(GL && GL.active());
    },
    layer: function (name, w, h) {
      return lowCanvas(name, w, h);
    },
    blur: function (src, tmp, dst, r) {
      return blurLow(src, tmp, dst, r);
    },
    scene: function (scale) {
      return GL.snapshot(scale);
    },
    meter: function (w, h) {
      return GL.meter(w, h);
    }
  };
  /* Body-camera bob and sway (camera-bob.js): the player view's anchor moves by a few px with his steps while the
     world, fog and lens are drawn, and is back where it was before the HUD and any input. ?bodybob=0 or the
     Metrics checkbox turn it off; the Body camera "Off" setting and reduced motion do too. */
  var lensBob = el('lensBob'),
    bodyBob =
      typeof BraidCameraBob === 'function'
        ? BraidCameraBob({
            still:
              !!(scenery && scenery.still) ||
              (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
          })
        : null,
    bob = { x: 0, y: 0 }; // this frame's offset (CSS px), zero outside the world drawing
  if (lensBob) {
    if (/[?&]bodybob=(0|off|false)(&|$)/i.test(location.search)) lensBob.checked = false;
    lensBob.onchange = function () {
      if (bodyBob) bodyBob.reset();
    };
  }
  // A screen point without this frame's bob: for the on-screen tests that decide what fog memory keeps.
  function unbobbed(sp) {
    return bob.x || bob.y ? [sp[0] - bob.x, sp[1] - bob.y] : sp;
  }
  var grenadeSheet = /[?&]grenadeArt=(0|false|off)(&|$)/i.test(location.search)
    ? null
    : BraidGrenadeArt.load();
  var combatArt =
    typeof BraidCombatArt === 'function'
      ? BraidCombatArt(
          new URLSearchParams(location.search),
          scenery && scenery.mobile,
          scenery && scenery.still
        )
      : null;
  var woodland =
    scenery &&
    scenery.enabled &&
    typeof BraidWoodland === 'function' &&
    !/[?&]undergrowth=0(&|$)/.test(location.search)
      ? BraidWoodland(scenery)
      : null;
  var streetLife =
    scenery && scenery.enabled && scenery.options.life === 'on' && typeof BraidStreetLife === 'function'
      ? BraidStreetLife(scenery)
      : null;
  var traces =
    scenery &&
    typeof BraidFieldTraces === 'function' &&
    /[?&]terrainArt=normandy(&|$)/.test(location.search) &&
    !/[?&]traces=0(&|$)/.test(location.search)
      ? BraidFieldTraces(scenery.options, scenery.still)
      : null;
  if (scenery && el('climatePanel')) {
    el('climatePanel').hidden = false;
    var climateControls = {};
    var painted = /[?&]terrainArt=normandy(&|$)/.test(location.search);
    var climateLabels = { art: 'painted art', light: 'time of day', life: 'street life', film: 'film look' };
    var climateOrder = ['art', 'season', 'light', 'weather', 'water', 'life', 'detail', 'film'];
    var climateChoices = Object.assign({ art: ['off', 'on'] }, scenery.choices);
    climateOrder
      .concat(
        Object.keys(scenery.choices).filter(function (key) {
          return climateOrder.indexOf(key) < 0;
        })
      )
      .forEach(function (key) {
        if (!climateChoices[key]) return;
        var label = document.createElement('label');
        label.textContent = (climateLabels[key] || key) + ' ';
        var select = document.createElement('select');
        climateChoices[key].forEach(function (value) {
          select.add(new Option(value, value));
        });
        select.value = key === 'art' ? (painted ? 'on' : 'off') : scenery.options[key];
        // Weather, season and light only show on the painted art.
        if (key !== 'art')
          select.addEventListener('change', function () {
            climateControls.art.value = 'on';
          });
        climateControls[key] = select;
        label.appendChild(select);
        el('climateOptions').appendChild(label);
      });
    el('climateApply').onclick = function () {
      var url = new URL(location.href);
      var on = climateControls.art.value === 'on';
      if (on) url.searchParams.set('terrainArt', 'normandy');
      else url.searchParams.set('terrainArt', 'off');
      if (lensMode) url.searchParams.set('bodycam', lensMode.value);
      url.searchParams.set('scenario', el('scenario').value);
      url.searchParams.set('seed', seed());
      Object.keys(climateControls).forEach(function (key) {
        if (key === 'art') return;
        if (on) url.searchParams.set(key, climateControls[key].value);
        else url.searchParams.delete(key);
      });
      location.assign(url.href);
    };
  }

  function draw(b) {
    ctx = labCtx;
    if (HITCH_LOG) hitchPh = { at: performance.now() };
    if (!GL || !GL.begin()) {
      drawFrame(b);
      hitchMark('rest');
      return;
    }
    hitchMark('begin');
    ctx = GL.ctx();
    try {
      drawFrame(b);
      hitchMark('rest');
    } finally {
      GL.end();
      hitchMark('submit');
      ctx = labCtx;
    }
  }
  /* Smoke: a cluster of overlapping puffs that grows from the canister,
     drifts with the wind and thins out at the end. */
  function drawSmokes(b) {
    for (var si = 0; si < b.smokes.length; si++) {
      var sm = b.smokes[si];
      var sp = xy(sm.x, sm.z),
        build = Math.min(1, (sm.age || 99) / 6.5),
        fade = Math.min(1, sm.life / 8),
        alpha = 0.62 * Math.min(1, 0.35 + build) * fade,
        R = sm.r * scale;
      for (var pf = 0; pf < 7; pf++) {
        var ang = pf * 2.39996 + si,
          rr = pf === 0 ? 0 : R * (0.35 + 0.08 * (pf % 3)),
          px = sp[0] + Math.cos(ang + (sm.age || 0) * 0.05) * rr,
          py = sp[1] + Math.sin(ang + (sm.age || 0) * 0.05) * rr,
          pr = R * (pf === 0 ? 0.75 : 0.55);
        var grd = ctx.createRadialGradient(px, py, pr * 0.1, px, py, Math.max(1, pr));
        grd.addColorStop(0, 'rgba(214,217,208,' + alpha.toFixed(3) + ')');
        grd.addColorStop(0.7, 'rgba(196,200,190,' + (alpha * 0.7).toFixed(3) + ')');
        grd.addColorStop(1, 'rgba(190,195,185,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1, pr), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // The marks over a live man: over a man down, and his health bar.
  function drawManMarks(b, item, clean) {
    if (clean) return;
    var body = item.body,
      bp = item.p;
    if (body.downed) {
      /* Over a man down: a red X while he waits for help (blinking), a
         white cross once he is dressed, and the medic's progress. Never
         a red cross: that emblem is protected. */
      var mk = Math.max(3, Math.min(6, 0.9 * scale)),
        my = bp[1] - Math.max(9, 1.6 * scale);
      if (!body.stabilized && body.treatT > 0) {
        ctx.strokeStyle = '#f1efe6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bp[0], my, mk + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, body.treatT / 8));
        ctx.stroke();
      }
      if (body.stabilized) {
        ctx.fillStyle = '#f1efe6';
        ctx.fillRect(bp[0] - mk, my - mk / 3, mk * 2, (mk * 2) / 3);
        ctx.fillRect(bp[0] - mk / 3, my - mk, (mk * 2) / 3, mk * 2);
      } else if (Math.floor(b.time * 2) % 2 === 0) {
        var xk = mk * 0.8;
        ctx.save();
        ctx.strokeStyle = '#d23a2f';
        ctx.lineWidth = Math.max(2, (mk * 2) / 3);
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(bp[0] - xk, my - xk);
        ctx.lineTo(bp[0] + xk, my + xk);
        ctx.moveTo(bp[0] + xk, my - xk);
        ctx.lineTo(bp[0] - xk, my + xk);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (body.hp < 70 && !(fps && body.side !== fps.m.side)) {
      ctx.fillStyle = '#3a2020';
      ctx.fillRect(bp[0] - 7, bp[1] + 11, 14, 2);
      ctx.fillStyle = '#e6b36a';
      ctx.fillRect(bp[0] - 7, bp[1] + 11, 14 * Math.max(0, body.hp / (body.maxHp || 100)), 2);
    }
  }

  // smokeOver: his own man inside a smoke cloud, drawn again faintly through it.
  function inSmoke(b, x, z) {
    for (var i = 0; i < b.smokes.length; i++) {
      var sm = b.smokes[i];
      if ((sm.x - x) * (sm.x - x) + (sm.z - z) * (sm.z - z) < sm.r * sm.r) return true;
    }
    return false;
  }

  /* iconSpread: push overlapping icon boxes apart, half each, along the axis that frees them soonest.
     Box: the 54 x 32 frame plus its dot above (about 44 units tall), scaled to SQUAD_ICON_PX, 4 px apart. */
  function spreadIcons(pts) {
    var W = SQUAD_ICON_PX + 4,
      H = (SQUAD_ICON_PX * 44) / 54 + 4;
    for (var pass = 0; pass < 12; pass++) {
      var moved = false;
      for (var i = 0; i < pts.length; i++)
        for (var j = i + 1; j < pts.length; j++) {
          var A = pts[i].p,
            B = pts[j].p,
            dx = B[0] - A[0],
            dy = B[1] - A[1],
            ox = W - Math.abs(dx),
            oy = H - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          if (ox < oy) {
            var sx = (dx > 0 || (dx === 0 && j > i) ? 1 : -1) * (ox * 0.5 + 0.25);
            A[0] -= sx;
            B[0] += sx;
          } else {
            var sy = (dy > 0 || (dy === 0 && j > i) ? 1 : -1) * (oy * 0.5 + 0.25);
            A[1] -= sy;
            B[1] += sy;
          }
        }
      if (!moved) break;
    }
  }
  // squadIcons: one tactical symbol per squad with men still fighting, at their centre.
  function drawSquadIcons(b) {
    var a = Math.max(0, Math.min(1, (SQUAD_ICON_FADE - scale) / (SQUAD_ICON_FADE - SQUAD_ICON_FULL)));
    if (a <= 0) return;
    var sq = Object.create(null),
      keys = [];
    for (var k = 0; k < b.order.length; k++) {
      var m = b.bodies[b.order[k]];
      if (!m.alive || m.downed) continue;
      var e = sq[m.squad];
      if (!e) {
        e = sq[m.squad] = { x: 0, z: 0, n: 0, side: m.side, id: m.squadSymbol || 'infantry' };
        keys.push(m.squad);
      }
      e.x += m.x;
      e.z += m.z;
      e.n++;
    }
    var pts = [];
    for (var q = 0; q < keys.length; q++) {
      var s = sq[keys[q]];
      pts.push({ s: s, p: xy(s.x / s.n, s.z / s.n) });
    }
    if (ICON_SPREAD) spreadIcons(pts);
    for (var r = 0; r < pts.length; r++) {
      var pp = pts[r].p;
      if (
        pp[0] < -SQUAD_ICON_PX ||
        pp[0] > VW + SQUAD_ICON_PX ||
        pp[1] < -SQUAD_ICON_PX ||
        pp[1] > VH + SQUAD_ICON_PX
      )
        continue;
      BraidSquadSymbols.draw(ctx, pts[r].s.id, pp[0], pp[1], SQUAD_ICON_PX, pts[r].s.side, a);
    }
  }

  /* Ground tiles on a phone (Ivan 2026-12-20, #1077, his options 2 and 3): painted at most at 2 device px per
     screen px (a 3x screen's ground is a little softer close up, and needs up to 3/4 fewer tile pixels), and the
     tilted player view fits 30 tiles a layer, half the cache (terrain-art keeps 64 on a touch screen, 112
     otherwise). ?tileDpr=N and ?tileKeep=N set them. */
  var TILE_TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    TILE_DPR = (function () {
      var q = /[?&]tileDpr=([\d.]+)(&|$)/.exec(location.search);
      return q ? Math.max(0.5, +q[1]) : TILE_TOUCH ? 2 : Infinity;
    })(),
    TILE_LAYER_MAX = (function () {
      var q = /[?&]tileKeep=(\d+)(&|$)/.exec(location.search);
      return q ? Math.max(8, Math.floor(+q[1] / 2) - 2) : TILE_TOUCH ? 30 : 56;
    })();
  // Load the art once, when the first mission is reserved, ahead of takeoff. The worker
  // mirrors the world snapshot; neither renderer advances a mission.
  var airImages = null,
    airLoading = false;
  function airDraw(packet, layer) {
    if (!packet || !packet[layer] || !airImages) return;
    const image = airImages[layer];
    if (!image) return;
    for (const [x, z, heading, w, h, alpha, sx, sy, sw, sh] of packet[layer]) {
      const p = xy(x, z);
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(heading);
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, sx, sy, sw, sh, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
      ctx.restore();
    }
  }
  function airPacket(b) {
    if (!b.airRequested?.()) return null;
    const state = b.stats.airSupport;
    if (!airLoading) {
      airLoading = true;
      const base = 'sprites/air/';
      const load = name =>
        new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = reject;
          image.src = base + name + '?v=4';
        });
      fetch(base + 'air.json?v=4')
        .then(r => {
          if (!r.ok) throw new Error('Air art manifest ' + r.status);
          return r.json();
        })
        .then(async manifest => {
          const drops = b.__opts.airDrop && b.__opts.respawn;
          const [aircraft, bomb, jumpers, parachutes] = await Promise.all([
            load(manifest.atlases.aircraft.file),
            b.__opts.airBombing && load(manifest.atlases.bomb.file),
            drops && load(manifest.atlases.jumpers.file),
            drops && load(manifest.atlases.parachutes.file)
          ]);
          function shadowOf(art) {
            const shadow = document.createElement('canvas');
            shadow.width = art.width;
            shadow.height = art.height;
            const g = shadow.getContext('2d');
            g.drawImage(art, 0, 0);
            g.globalCompositeOperation = 'source-in';
            g.fillStyle = '#000';
            g.fillRect(0, 0, shadow.width, shadow.height);
            return shadow;
          }
          airImages = {
            manifest,
            flight: aircraft,
            blast: bomb,
            shadow: shadowOf(aircraft),
            soldier: jumpers,
            straps: parachutes,
            canopy: parachutes,
            chuteShadow: drops && shadowOf(parachutes)
          };
        })
        .catch(err => {
          console.warn('BRAID air art unavailable', err);
        });
    }
    return airImages ? BraidAirArt.sampleBattle(airImages.manifest, state, fps ? fpsSees : null) : null;
  }
  function drawFrame(b) {
    var clean = document.documentElement.classList.contains('clean-screen');
    var view = playerCamera(b);
    if (view && !fps && !mapCam) mapCam = { mul: cam.mul };
    fps = view;
    if (PLAYER_HUD) updateHud(b);
    var mem = fogMemo(b);
    hitchMark('setup');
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
      canvas.style.transform = ''; // no hitFeel shake left on
      ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
      ctx.fillStyle = '#070906';
      ctx.fillRect(0, 0, VW, VH);
      ctx.fillStyle = 'rgba(240,200,110,.9)';
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (!clean) ctx.fillText('Your man is down', VW / 2, VH / 2);
      ctx.textAlign = 'left';
      return;
    }
    clampCam();
    bob = { x: 0, y: 0 };
    if (fps && bodyBob) {
      var bobOn = lensBob && lensBob.checked && lens && lensMode && lensMode.value !== 'off',
        bobTime = b.time + (b.ended ? 0 : Math.min(b.dt, state.accumulator));
      if (bobOn) {
        bob = bodyBob.offset(
          b,
          fps,
          fps,
          Math.min(VW, VH),
          bobTime,
          !!(state.playerView && state.playerView.long)
        );
        fps.ax += bob.x;
        fps.ay += bob.y;
      } else bodyBob.reset();
    }
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    applyView(ctx);
    /* The ground, then what lies on it (blood, scorch, the pools under
       men down), then what stands on it: wall shadows, walls, hedges and
       trees. Marks used to be painted over walls and hedges. */
    var tileView = {
        x0: cam.x - VW / 2 / cam.ppm,
        z1: cam.z + VH / 2 / cam.ppm,
        ppm: cam.ppm,
        w: VW,
        h: VH,
        dpr: Math.min(RATIO, TILE_DPR)
      },
      tileShift = null;
    if (fps) {
      /* Turned, the screen covers a tilted rectangle of ground: its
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
        tdpr = Math.min(RATIO, TILE_DPR),
        // The budget is counted for the square about him at any heading, so it never flips as he turns (or bobs:
        // the true anchor, without camera-bob's few px).
        tax = fps.ax - bob.x,
        tay = fps.ay - bob.y,
        side = (2 * Math.hypot(Math.max(tax, VW - tax), Math.max(tay, VH - tay))) / cam.ppm;
      function tilesFor(d) {
        // terrain-art draw: the tile level is ppm x dpr rounded to a power of two; a tile is 512 px of it.
        var L = Math.pow(2, Math.round(Math.log(Math.max(0.25, Math.min(64, cam.ppm * d))) / Math.LN2)),
          n = Math.ceil(side / (512 / L)) + 1;
        return n * n;
      }
      while (tdpr > 0.25 && tilesFor(tdpr) > TILE_LAYER_MAX) tdpr /= 2;
      tileView = {
        x0: cam.x + (bx0 - 2) / cam.ppm,
        z1: cam.z - (by0 - 2) / cam.ppm,
        ppm: cam.ppm,
        w: tw,
        h: th,
        dpr: tdpr
      };
      tileShift = [VW / 2 + bx0 - 2, VH / 2 + by0 - 2];
    }
    function tiles(layer) {
      if (!tileShift) return b.terrain.drawView(ctx, tileView, layer);
      ctx.save();
      ctx.translate(tileShift[0], tileShift[1]);
      b.terrain.drawView(ctx, tileView, layer);
      ctx.restore();
    }
    var sceneryTime = b.time + (b.ended ? 0 : Math.min(b.dt, state.accumulator));
    if (ctx.braidPhase) ctx.braidPhase('ground');
    tiles('ground');
    hitchMark('ground');
    if (ctx.braidPhase) ctx.braidPhase('scenery');
    if (scenery) {
      if (b.terrain.watercourse) scenery.course(ctx, xy, tileView, b.terrain, sceneryTime);
      else scenery.shore(ctx, xy, tileView, MAP, sceneryTime);
      scenery.district(ctx, xy, tileView, b.terrain, sceneryTime);
      if (streetLife) streetLife.paint(ctx, xy, tileView, b.terrain, sceneryTime);
    }
    if (traces) traces.sample(b, fps ? fps.m : null);
    if (woodland) woodland.paint(ctx, xy, tileView, b.terrain, sceneryTime, traces);
    if (traces) traces.paint(ctx, xy, tileView, sceneryTime);
    if (combatArt) combatArt.strikes(ctx, b, xy, tileView, fps ? fpsSees : null, false);
    hitchMark('scenery');
    drawMarks(b);
    drawPools(b);
    const air = airPacket(b);
    airDraw(air, 'shadow');
    airDraw(air, 'chuteShadow');
    hitchMark('marks');
    if (ctx.braidPhase) ctx.braidPhase('over');
    tiles('over');
    if (b.terrain.damage)
      BraidTerrainArt.wreckage(ctx, xy, tileView, b.terrain.damage, sceneryTime, false, null);
    if (ctx.braidPhase) ctx.braidPhase('');
    if (traces && !scenery.still) BraidTerrainArt.breeze(ctx, xy, tileView, b.terrain, sceneryTime);
    for (var o = 0; !clean && o < b.objectives.length; o++) {
      var ob = b.objectives[o];
      /* In the player view the colour is who his squad was last told holds
         it (its objective beliefs), grey if nobody said; no garrison label. */
      var owner = ob.owner;
      if (fps) {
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
      var op = xy(ob.x, ob.z);
      ctx.fillStyle = oc;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(ob.id, op[0] - 4, op[1] + 4);
      var ro = b.rt.objective(ob.id);
      if (ro && ro.garrison >= 0 && b.rt.i.alive[ro.garrison])
        text('held ' + b.rt.ext[ro.garrison], ob.x, ob.z, oc, '9px monospace');
    }
    /* respawn (#905 7862220739), map view: forward posts (a filled square in the
       side's colour once built, hollow with its progress while building) and each
       side's pool of men at its HQ. */
    if (b.reinforce && !fps) {
      for (var pk = 0; pk < b.reinforce.posts.length; pk++) {
        var po = b.reinforce.posts[pk];
        if (po.state === 'destroyed') continue;
        var pc = po.side === 0 ? '#73afff' : '#ff7869',
          pp = xy(po.x, po.z);
        ctx.strokeStyle = ctx.fillStyle = pc;
        ctx.lineWidth = 2;
        if (po.state === 'built') ctx.fillRect(pp[0] - 4, pp[1] - 4, 8, 8);
        else ctx.strokeRect(pp[0] - 4, pp[1] - 4, 8, 8);
        text(
          po.state === 'built' ? po.id : po.id + ' ' + Math.min(99, Math.round(po.progress * 5)) + '%',
          po.x,
          po.z,
          pc,
          '9px monospace'
        );
      }
      for (var ps = 0; ps < b.reinforce.sides.length; ps++) {
        var hqI = b.rt.idOf((ps === 0 ? 'us' : 'ge') + '-hq'),
          rs = b.reinforce.sides[ps];
        if (hqI < 0) continue;
        text(
          'pool ' +
            (b.__opts?.airDrop && b.__summary?.reinforce
              ? b.__summary.reinforce.pool[ps === 0 ? 'us' : 'ge']
              : rs.pool) +
            (rs.due != null ? ', squad in ' + Math.max(0, Math.ceil(rs.due - b.time)) + ' s' : ''),
          b.rt.f.x[hqI],
          b.rt.f.z[hqI],
          ps === 0 ? '#73afff' : '#ff7869',
          '9px monospace'
        );
      }
    }

    var showOrders = !clean && el('showOrders').checked && !fps;
    if (showOrders) {
      for (var s = 0; s < b.rt.n; s++) {
        if (b.rt.i.kind[s] !== Braid.KIND.SQUAD || !b.rt.i.alive[s]) continue;
        var order = b.rt.orders[s];
        if (!order) continue;
        var side = b.rt.i.side[s];
        ring(order.x, order.z, order.r || 30, color(side, 0.32), 1, [5, 5]);
        line(xy(b.rt.f.x[s], b.rt.f.z[s]), xy(order.x, order.z), color(side, 0.3), 1, [4, 4]);
        var label = b.rt.ext[s] + ' ' + b.rt.actionName[s];
        if (b.rt.i.boundState[s]) label += ' token=' + b.rt.i.boundTeam[s];
        text(label, b.rt.f.x[s], b.rt.f.z[s], color(side, 0.85), '9px monospace');
      }
    }

    if (!clean && el('showLinks').checked && !fps) {
      var mail = b.rt.mailHeap.a;
      for (var m = 0; m < mail.length && m < 160; m++) {
        var msg = mail[m];
        if (msg.from < 0 || msg.to < 0) continue;
        var mc =
          msg.kind === 'contact'
            ? 'rgba(255,130,110,.35)'
            : msg.kind === 'directive'
              ? 'rgba(255,220,120,.4)'
              : 'rgba(140,200,255,.3)';
        line(
          xy(b.rt.f.x[msg.from], b.rt.f.z[msg.from]),
          xy(b.rt.f.x[msg.to], b.rt.f.z[msg.to]),
          mc,
          1,
          [2, 4]
        );
      }
    }

    hitchMark('over');
    if ((b.mortar || b.supportScene) && globalThis.BraidMortar)
      globalThis.BraidMortar.paint(ctx, xy, scale, b, !fps);
    var blasts = null;
    for (var e = 0; e < b.effects.length; e++) {
      var fx = b.effects[e];
      if (fps && !fpsEffect(fx)) continue;
      if (fx.kind === 'shot') {
        if (TRACER_FLY) {
          launchTracer(b, fx, sceneryTime);
          continue;
        }
        var start = xy(fx.x, fx.z),
          end = xy(fx.tx, fx.tz);
        if (!combatArt || !combatArt.tracer(ctx, fx, start, end, scale, sceneryTime - b.time))
          line(start, end, color(fx.side, 0.42), 1);
      } else if (fx.kind === 'smokePuff') {
        var ep = xy(fx.x, fx.z);
        ctx.fillStyle = 'rgba(220,220,210,' + (0.35 * (fx.life / fx.max)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(ep[0], ep[1], 10 * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.mortar && globalThis.BraidMortar) {
        if (BLAST_WARP) (blasts || (blasts = [])).push(fx);
      } else if (fx.kind === 'explosion') {
        var ep = xy(fx.x, fx.z);
        var progress = 1 - fx.life / (fx.max || 0.7);
        ctx.fillStyle = 'rgba(255,150,60,' + (0.45 * (1 - progress)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(ep[0], ep[1], fx.r * scale * (0.35 + progress * 0.65), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,50,40,' + (0.6 * (1 - progress)).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ep[0], ep[1], fx.r * scale * (0.5 + progress * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        if (BLAST_WARP) (blasts || (blasts = [])).push(fx);
      } else if (fx.kind === 'dust') {
        // Earth kicked off the trench lip as he drops in or hauls out.
        var dp0 = xy(fx.x, fx.z),
          dpr = 1 - fx.life / (fx.max || 0.6);
        ctx.fillStyle = 'rgba(150,128,90,' + (0.45 * (1 - dpr)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(dp0[0], dp0[1], Math.max(3, (0.6 + dpr * 1.2) * scale), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.kind === 'hit') {
        if (combatArt && combatArt.hit(ctx, fx, xy(fx.x, fx.z), scale)) continue;
        // A red mist thrown out behind him along the line of the shot.
        var ep = xy(fx.x, fx.z),
          pr = 1 - fx.life / (fx.max || 0.3),
          ang = fx.ang || 0,
          sx = Math.sin(ang),
          sy = -Math.cos(ang),
          reach = Math.max(6, 1.2 * scale) * (0.4 + pr),
          big = fx.part === 'head' || fx.part === 'torso';
        ctx.fillStyle = 'rgba(150,18,18,' + (0.75 * (1 - pr)).toFixed(3) + ')';
        for (var dp = 0; dp < (big ? 7 : 4); dp++) {
          var spread = ((dp * 0.618) % 1) - 0.5,
            along = reach * (0.35 + ((dp * 0.37) % 0.65)),
            px = ep[0] + sx * along - sy * spread * reach * 0.6,
            py = ep[1] + sy * along + sx * spread * reach * 0.6;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1, (big ? 0.16 : 0.11) * scale) * fine(), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (TRACER_FLY) drawTracers(b, sceneryTime);

    // holeLook: earth kicked off a foxhole's or crater's lip.
    if (HOLE_LOOK && holes && holes.b === b) {
      holes.dust = holes.dust.filter(function (d) {
        return b.time - d.t < HOLE_DUST;
      });
      for (var hd = 0; hd < holes.dust.length; hd++) {
        var du = holes.dust[hd],
          hp = xy(du.x, du.z),
          hpr = (b.time - du.t) / HOLE_DUST;
        ctx.fillStyle = 'rgba(150,128,90,' + (0.45 * (1 - hpr)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(hp[0], hp[1], Math.max(3, (0.6 + hpr * 1.2) * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // blastWarp: over the flash, so the flash bends with the ground.
    for (var bw = 0; blasts && bw < blasts.length; bw++) drawBlastWarp(blasts[bw]);
    for (var gi = 0; gi < b.grenades.length; gi++) {
      var g = b.grenades[gi];
      /* His own; any he sees; a friend's he hears called within 16 m once
         it is thrown (perception: "Fire in the hole!" after 0.3 s). */
      if (fps && g.from !== fps.m.id && !fpsSees(g.x, g.z, 'prone') && !fpsNoticed(g)) continue;
      var gp = xy(g.x, g.z);
      BraidGrenadeArt.draw(
        ctx,
        grenadeSheet && grenadeSheet.naturalWidth ? grenadeSheet : null,
        g,
        gp[0],
        gp[1],
        scale
      );
    }

    if (!SMOKE_OVER) drawSmokes(b);
    hitchMark('effects');

    var selected = clean ? null : state.selected;
    var selectedIdx = selected ? b.rt.idOf(selected) : -1;
    var alpha = state.running && !b.ended ? state.accumulator / b.dt : 1,
      poseTime = BraidPresentation.actionTime(b, alpha),
      deadList = [],
      liveList = [],
      memList = [],
      deadBake = bakeNow(b); // groundBake (map view only)
    if (mem) {
      // Battle time as drawn, between ticks: the spotting flutter runs on it (still while paused).
      var tr = b.time + alpha * b.dt;
      mem.dtr = mem.tr == null ? 0 : Math.max(0, Math.min(0.25, tr - mem.tr));
      mem.tr = tr;
    }
    for (var dn = 0; dn < b.order.length; dn++) {
      var who = b.bodies[b.order[dn]];
      if (fps && !fpsKnows(who)) {
        if (mem) recall(b, mem, who, memList);
        continue;
      }
      if (mem) remember(b, mem, who);
      if (!who.alive) {
        if (deadBake && bakeDead(deadBake, who, poseTime)) continue; // groundBake: drawn from its tile
        // markCull: a dead man off the screen is not drawn (nor his shadow).
        if (!(MARK_CULL && offView(who.x, who.z, 2))) deadList.push({ body: who, p: xy(who.x, who.z) });
      } else {
        var ps = BraidPresentation.soldier(b, who, alpha);
        if (HOLE_LOOK) holeLook(b, who, ps);
        liveList.push({ body: who, pose: ps, p: xy(ps.x, ps.z), made: madeOut(mem, who) });
      }
    }
    if (mem) recallStale(b, mem, memList);
    hitchMark('lists');
    tileView.cropArea = (VW * VH) / (scale * scale);
    BraidTerrainArt.drawCrops(
      ctx,
      xy,
      tileView,
      b.terrain,
      liveList,
      b.time + (b.ended ? 0 : Math.min(b.dt, state.accumulator))
    );
    if (ctx.braidPhase) ctx.braidPhase('shadows');
    drawShadows(poseTime, deadList, liveList);
    hitchMark('crops+shadows');
    if (ctx.braidPhase) ctx.braidPhase('fallen');
    // fogMemory: the dead and the men down he remembers, where he saw them, dimmed.
    for (var mr = 0; mr < memList.length; mr++) {
      var rb = memList[mr];
      ctx.globalAlpha = MEM_ALPHA;
      if (!rb.alive) BraidSprites.drawCorpse(ctx, rb, rb.p[0], rb.p[1], scale, rb.seenT, 'body');
      else BraidSprites.draw(ctx, rb, rb.p[0], rb.p[1], scale, false, rb.seenT, 'body');
      ctx.globalAlpha = 1;
    }
    if (deadBake) drawBaked(deadBake.dead); // groundBake: the settled dead and their shadows
    // The dead stay where they fell, under the living.
    for (var dd = 0; dd < deadList.length; dd++)
      BraidSprites.drawCorpse(
        ctx,
        deadList[dd].body,
        deadList[dd].p[0],
        deadList[dd].p[1],
        scale,
        poseTime,
        'body'
      );
    hitchMark('dead');
    for (var n = 0; n < liveList.length; n++) {
      var body = liveList[n].body,
        pose = liveList[n].pose;
      var bp = liveList[n].p,
        it = b.rt.intent(body.idx);
      // fogMemory: an enemy he is still making out: the shimmer, and the man firming up in it.
      var made = liveList[n].made;
      if (made < 1) {
        var fl = flutter(mem, body.id, pose.x, pose.z, spottingHz(mem, body.id));
        drawSpotted(mem.tr, mem.flutterAt[body.id] || pose, 1 - made, fl);
        ctx.globalAlpha = made;
      }
      if (ctx.braidPhase) ctx.braidPhase('actor:' + body.id);
      if (made > 0) BraidSprites.draw(ctx, pose, bp[0], bp[1], scale, body.id === selected, poseTime, 'body');
      if (ctx.braidPhase) ctx.braidPhase('');
      ctx.globalAlpha = 1;
      if (!SMOKE_OVER) drawManMarks(b, liveList[n], clean);
    }
    if (SMOKE_OVER) {
      if (ctx.braidPhase) ctx.braidPhase('smoke');
      drawSmokes(b);
      if (ctx.braidPhase) ctx.braidPhase('');
      for (var on = 0; fps && b.smokes.length && on < liveList.length; on++) {
        var own = liveList[on];
        if (own.body !== fps.m || !inSmoke(b, own.pose.x, own.pose.z)) continue;
        ctx.globalAlpha = OWN_IN_SMOKE;
        if (ctx.braidPhase) ctx.braidPhase('ownInSmoke');
        BraidSprites.draw(ctx, own.pose, own.p[0], own.p[1], scale, false, poseTime, 'body');
        if (ctx.braidPhase) ctx.braidPhase('');
        ctx.globalAlpha = 1;
      }
      for (var mn = 0; mn < liveList.length; mn++) drawManMarks(b, liveList[mn], clean);
    }
    if (ctx.braidPhase) ctx.braidPhase('');
    hitchMark('live');
    if (fps && FOG_SHADE) drawFogShade(b);
    else if (fps && HOUSE_SHADOW) drawHouseShadows(b);
    if (ctx.braidPhase) ctx.braidPhase('roofs');
    drawBuildingTops(b, liveList, sceneryTime, tileView);
    if (b.terrain.damage)
      BraidTerrainArt.wreckage(ctx, xy, tileView, b.terrain.damage, sceneryTime, true, fps ? fpsSees : null);
    hitchMark('roofs');
    if (ctx.braidPhase) ctx.braidPhase('');
    if (combatArt) combatArt.strikes(ctx, b, xy, tileView, fps ? fpsSees : null, true);
    airDraw(air, 'blast');
    airDraw(air, 'soldier');
    airDraw(air, 'straps');
    airDraw(air, 'canopy');
    airDraw(air, 'flight');
    if (!scenery || (scenery.options.light !== 'night' && scenery.options.weather === 'clear'))
      drawDaylight(sceneryTime);
    if (scenery) {
      if (traces) traces.birds(ctx, xy, tileView, sceneryTime);
      scenery.air(ctx, xy, tileView, b.terrain, sceneryTime);
      scenery.atmosphere(ctx, VW, VH, sceneryTime, RATIO);
      scenery.panes(ctx, xy, tileView, b.terrain, sceneryTime);
    }
    if (scenery && b.terrain.scenery && b.terrain.scenery.port)
      scenery.harborLights(ctx, xy, tileView, b.terrain, sceneryTime);
    if (scenery) scenery.finish(ctx, VW, VH, sceneryTime, RATIO);
    if (SQUAD_ICONS && !fps && !clean) drawSquadIcons(b);
    if (fps && DUG_IN) drawDugIn(b);
    if (fps) {
      if (CONE_BLUR) drawBlindSoft();
      else drawBlind();
    }
    if (lens && lensMode && (lensMode.value === 'all' || (fps && lensMode.value === 'player')))
      lens.paint(ctx, b, fps, sceneryTime, !!(fps && state.playerView && state.playerView.long), lensIO);
    if (fps && (bob.x || bob.y)) {
      // The HUD, hit indicators and input keep the player view's true anchor.
      fps.ax -= bob.x;
      fps.ay -= bob.y;
    }
    bob = { x: 0, y: 0 };
    if (HIT_FEEL) drawFeel();
    if (fps) drawMedicRange();
    if (!fps && dropView && b === dropView.battle) {
      const j = dropView.pilot;
      // Match the airborne sprite's height. A second, smaller ring tracks its shadow on the ground.
      ring(j.x, j.z + 12 * j.h, 2.2, '#ffe094', 2);
      if (j.h > 0.24) ring(j.x, j.z, 0.85, '#ffe094', 1.5, [3, 3]);
    }

    if (clean) {
      // Keep the battlefield and fog, skip selection. playerHud: his aim line and HUD stay.
      if (PLAYER_HUD) {
        drawPlayer(b);
        if (fps) drawPlayerHud(b);
      }
      return;
    }
    if (selectedIdx >= 0 && b.rt.i.alive[selectedIdx] && !fps) {
      var rt = b.rt,
        f = rt.f;
      if (el('showBeliefs').checked) {
        var beliefs = rt.beliefs(selectedIdx),
          sp = xy(f.x[selectedIdx], f.z[selectedIdx]);
        for (var q = 0; q < beliefs.length; q++) {
          var bc =
            beliefs[q].source === 'seen'
              ? 'rgba(255,220,120,.7)'
              : beliefs[q].source === 'told'
                ? 'rgba(160,210,255,.55)'
                : 'rgba(200,160,255,.45)';
          line(sp, xy(beliefs[q].x, beliefs[q].z), bc, 1, [2, 3]);
        }
      }
      if (el('showCover').checked && rt.coverState && rt.coverState[selectedIdx]) {
        var cs = rt.coverState[selectedIdx];
        for (var c = 0; c < cs.spots.length; c++) {
          var cp = xy(cs.spots[c].x, cs.spots[c].z);
          ctx.strokeStyle = c === 0 ? '#a8e6b0' : '#5f8c6b';
          ctx.beginPath();
          ctx.moveTo(cp[0] - 4, cp[1] - 4);
          ctx.lineTo(cp[0] + 4, cp[1] + 4);
          ctx.moveTo(cp[0] + 4, cp[1] - 4);
          ctx.lineTo(cp[0] - 4, cp[1] + 4);
          ctx.stroke();
        }
        if (cs.sheltered) ring(f.x[selectedIdx], f.z[selectedIdx], 6, '#a8e6b0', 1);
      }
      if (el('showVision').checked && rt.i.kind[selectedIdx] === Braid.KIND.SOLDIER) {
        var vp = xy(f.x[selectedIdx], f.z[selectedIdx]),
          h = f.heading[selectedIdx];
        ctx.fillStyle = 'rgba(190,230,200,.055)';
        ctx.beginPath();
        ctx.moveTo(vp[0], vp[1]);
        ctx.arc(vp[0], vp[1], 112 * scale, h - Math.PI / 2 - 1.18, h - Math.PI / 2 + 1.18);
        ctx.closePath();
        ctx.fill();
      }
      var task = rt.tasks[selectedIdx];
      if (task && rt.i.kind[selectedIdx] === Braid.KIND.SOLDIER && rt.player !== selectedIdx)
        ring(task.x, task.z, task.r || 22, 'rgba(255,220,120,.35)', 1, [3, 3]);
    }
    drawPlayer(b);
    if (fps) drawPlayerHud(b);
    if (!fps && !dropView && b.rt.player < 0 && b.__opts?.supportPoints) drawAccounts(b.stats.supportPoints);
  }

  function drawAccounts(rows) {
    const width = Math.min(304, (VW - 28) / 2);
    if (!rows || width < 120) return;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    rows.forEach((row, i) => {
      ctx.font = 'bold ' + Math.min(12, width / 22) + 'px monospace';
      const x = VW / 2 + (i ? 4 : -width - 4);
      const clocks = Object.entries(row.cooldown)
        .map(([name, sec]) => name.toUpperCase() + ' ' + sec + 's')
        .join('  ');
      ctx.fillStyle = 'rgba(12,18,16,0.92)';
      ctx.fillRect(x, 8, width, clocks ? 68 : 48);
      ctx.fillStyle = i ? '#ff7869' : '#73afff';
      ctx.fillRect(x, 8, 3, 48);
      function meter(y, title, n, cap, color) {
        ctx.fillStyle = color;
        ctx.fillText((i ? 'GE ' : 'US ') + title + (cap ? ' ' + n + '/' + cap : ' OFF'), x + 8, y);
        const len = width * 0.24;
        ctx.fillStyle = '#35433e';
        ctx.fillRect(x + width - len - 8, y - 3, len, 6);
        ctx.fillStyle = color;
        if (cap) ctx.fillRect(x + width - len - 8, y - 3, (len * n) / cap, 6);
      }
      meter(22, 'Reinforcements', row.men, row.menCap, '#a6d98c');
      meter(43, 'Support Points', row.points, row.cap, '#fcbb50');
      if (clocks) {
        ctx.fillStyle = '#f4f0d2';
        ctx.font = Math.min(11, (width - 16) / (clocks.length * 0.62)) + 'px monospace';
        ctx.fillText(clocks, x + 8, 63);
      }
    });
    ctx.restore();
  }

  // This frame's player view, or null: he is played, on his feet, in battle A.
  /* tracerFly (Ivan 2026-12-18, #905 7850623638 / 7850692859 / 7851214735 / 7851228039): presentation only.
     Each round is a tracer that flies its whole way: to the man it struck, the wall that stopped it, or where
     it meets the ground (the player's round: the world's ballistics; an AI round that missed: on along its
     line to his weapon's level-bore ground hit, Weapons.groundHit, cut by the first wall). The camera trick:
     the part of the way on the screen takes a readable time (0.1-0.45 s, by its length on screen), the
     parts off it none, so a long shot crosses the view and leaves it at the moment it lands, and one coming
     in crosses from the view's edge to its target (the played man too). It is drawn in screen space, one
     unbroken stroke at sub-pixel positions with a 1.2 px floor, so a long tracer stays whole. Where it lands
     on the screen, a puff of earth (ground) or a chip (wall). The world's hit is unchanged; the drawn one
     lags it by the flight. ?tracerFly=0: the old one-tick tracer. */
  /* trueFlight (Ivan 2026-12-21; world.js trueFlight): the played man's round flies its real distance at
     every elevation and hits only where its real height reaches a man; the dial shows that reach, and his
     tracer grows with the round's height above the ground (TRUE_TRACER_MAX x at most, log scale, so a lob
     reads as rising and falling). ?trueFlight=0: the 2.5x cap and the middle-of-the-man hit, as before. */
  var TRUE_FLIGHT = !/[?&]trueFlight=(0|false|off)(&|$)/i.test(location.search),
    TRUE_TRACER_MAX = 3.5;
  var TRACER_FLY = !/[?&]tracerFly=(0|false|off)(&|$)/i.test(location.search),
    /* Phone check follow-up (Ivan 2026-12-18, #905 7859432157), presentation only, each with its off flag.
       tracerStep: every shot is taken for a tracer right after the world step that fired it, so a frame that
       ran two steps (a phone hitch, a faster speed) still flies the first step's rounds; a tracer's flight
       starts on the frame that first draws it. ?tracerStep=0: shots are taken only when a frame is drawn.
       tracerUnseen: in the player view a round that cracks past him (within NEAR_MISS of its line, or
       strikes him) flies even from a man he has not spotted, the same rounds that shake his view.
       ?tracerUnseen=0: only rounds from men he knows of. tracerFine: one width at every zoom (1.4 px core,
       a narrower, fainter glow) and nothing drawn until a stroke is 3 px long, so rounds just leaving his
       rifle are not round blobs and bursts do not pile up into a thick bar. ?tracerFine=0: the width
       follows the zoom, as before. */
    TRACER_STEP = !/[?&]tracerStep=(0|false|off)(&|$)/i.test(location.search),
    TRACER_UNSEEN = !/[?&]tracerUnseen=(0|false|off)(&|$)/i.test(location.search),
    TRACER_FINE = !/[?&]tracerFine=(0|false|off)(&|$)/i.test(location.search),
    /* tracerZoom (Ivan 2026-12-19): zoomed out past the point where a man is drawn at his true 2.6 m (sprites.js
       FLOOR_PX 11 px), the streak, its width and the ground puff shrink with the zoom instead of keeping their
       close-up pixel size (streak at least 6 px, width at least 0.6 of its own). ?tracerZoom=0: fixed sizes. */
    TRACER_ZOOM = !/[?&]tracerZoom=(0|false|off)(&|$)/i.test(location.search),
    TRACER_TRUE_PPM = 11 / 2.6,
    /* squadIcons (Ivan 2026-12-19): zoomed out in the map view (the general's view), each squad is drawn as
       the main game's tactical symbol (squad-symbols.js, from battle/modules/40), about 30 px wide, at its
       fighting men's centre. It fades in from SQUAD_ICON_FADE px/m to full at SQUAD_ICON_FULL.
       ?squadIcons=0: no icons. */
    SQUAD_ICONS =
      typeof BraidSquadSymbols !== 'undefined' && !/[?&]squadIcons=(0|false|off)(&|$)/i.test(location.search),
    SQUAD_ICON_PX = 30,
    /* groundBake (Ivan 2026-12-19): in the map view, a mark once it has settled (90 s: drips soaked in,
       spatter at its final colour) and a dead man once he has fallen (3 s) are painted once into ground tiles
       (BAKE_TILE_M square, BAKE_PPM px/m, made only where something lies) and drawn from there, not one by one
       every frame. Needs trueSize (the dead are then true size at every zoom). Closer than BAKE_MAX_PPM, and in
       the player view, everything is drawn live as before. ?groundBake=0: no tiles. */
    GROUND_BAKE =
      !/[?&]groundBake=(0|false|off)(&|$)/i.test(location.search) &&
      !/[?&]trueSize=(0|false|off)(&|$)/i.test(location.search),
    BAKE_PPM = 4,
    BAKE_TILE_M = /[?&]bakeSmooth=(0|false|off)(&|$)/i.test(location.search) ? 160 : 80,
    BAKE_MAX_PPM = 6,
    BAKE_PER_FRAME = 40,
    /* bakeSmooth (Ivan's phone, #1073 7878700513): each baked mark or man re-uploads his whole tile to the GPU on
       the next frame it is drawn. So tiles are 80 m (320 px, a quarter of the upload of a 160 m tile), a frame
       bakes into one tile only and for at most BAKE_MS, and a tile takes new paint at most once a second (what
       waits is drawn live meanwhile). ?bakeSmooth=0: 160 m tiles and the count budget alone, as before. */
    BAKE_SMOOTH = !/[?&]bakeSmooth=(0|false|off)(&|$)/i.test(location.search),
    BAKE_MS = 2,
    BAKE_TILE_GAP_MS = 1000,
    BAKE_MARK_AGE = 90,
    BAKE_DEAD_AGE = 3,
    /* iconSpread (Ivan 2026-12-19): squad icons that would overlap (squads bunched at an objective) are nudged
       apart on screen until each frame and its echelon dot stand clear, a few passes, nearest way out.
       ?iconSpread=0: each icon exactly at its squad's centre, piling up where squads bunch. */
    ICON_SPREAD = !/[?&]iconSpread=(0|false|off)(&|$)/i.test(location.search),
    SQUAD_ICON_FADE = 3,
    SQUAD_ICON_FULL = 2,
    flying = [],
    puffs = [],
    tracerSeen = typeof WeakSet === 'function' ? new WeakSet() : null,
    tracerBattle = null;
  function clipFrac(a, c) {
    // Liang-Barsky: the [u0, u1] of segment a->c inside the view (CSS px, 24 px margin); null if none.
    var x0 = -24,
      y0 = -24,
      x1 = VW + 24,
      y1 = VH + 24,
      dx = c[0] - a[0],
      dy = c[1] - a[1],
      u0 = 0,
      u1 = 1,
      P = [-dx, dx, -dy, dy],
      Q = [a[0] - x0, x1 - a[0], a[1] - y0, y1 - a[1]];
    for (var k = 0; k < 4; k++) {
      if (P[k] === 0) {
        if (Q[k] < 0) return null;
        continue;
      }
      var r = Q[k] / P[k];
      if (P[k] < 0) u0 = Math.max(u0, r);
      else u1 = Math.min(u1, r);
      if (u0 > u1) return null;
    }
    return [u0, u1];
  }
  function launchTracer(b, fx, now) {
    if (tracerBattle !== b) {
      flying = [];
      puffs = [];
      tracerBattle = b;
    }
    if (tracerSeen) {
      if (tracerSeen.has(fx)) return;
      tracerSeen.add(fx);
    } else if (fx.flown) return;
    fx.flown = true;
    var ex = fx.tx,
      ez = fx.tz,
      land = fx.player || fx.air ? (fx.hit ? 'hit' : fx.ground ? 'ground' : 'wall') : fx.hit ? 'hit' : null;
    if (!fx.player && !fx.air && !fx.hit && typeof BraidWeapons !== 'undefined') {
      // An AI round that missed: on along its line to where it meets the ground, or the first wall.
      var d = Math.hypot(fx.tx - fx.x, fx.tz - fx.z) || 1,
        ux = (fx.tx - fx.x) / d,
        uz = (fx.tz - fx.z) / d,
        D = BraidWeapons.groundHit(fx.model, fx.stance || 'stand', 0),
        st = fx.stance || 'stand';
      land = 'ground';
      if (D > d + 1) {
        var n = Math.min(16, Math.ceil((D - d) / 12)),
          reach = D;
        for (var q = 1; q <= n; q++) {
          var r = d + ((D - d) * q) / n;
          if (!b.los(fx.x, fx.z, fx.x + ux * r, fx.z + uz * r, st, 'prone')) {
            reach = d + ((D - d) * (q - 1)) / n;
            land = 'wall';
            break;
          }
        }
        ex = fx.x + ux * reach;
        ez = fx.z + uz * reach;
      }
    }
    var a = toScreen(fx.x, fx.z),
      c = toScreen(ex, ez),
      u = clipFrac(a, c);
    if (!u) return;
    var px = Math.hypot(c[0] - a[0], c[1] - a[1]) * (u[1] - u[0]);
    flying.push({
      x0: fx.x,
      z0: fx.z,
      x1: ex,
      z1: ez,
      u0: u[0],
      u1: u[1],
      t0: now,
      T: Math.max(0.1, Math.min(0.45, 0.06 + px / 2400)),
      side: fx.side,
      land: u[1] > 0.999 ? land : null,
      tracer: fx.tracer,
      cannon: fx.cannon,
      arc: fx.arc || null, // trueFlight: the round's height along its way, for its width
      lenM: Math.hypot(ex - fx.x, ez - fx.z)
    });
    if (flying.length > 240) flying.shift();
  }
  // tracerStep: after each world step, the shots it fired (the drawn battle's, by the drawn view's rule).
  // Above 2x speed (many steps a frame) it stands aside, so a fast run does not launch them all at once.
  function tracerScan(b) {
    if (!TRACER_FLY || !TRACER_STEP || state.speed > 2 || b !== battle() || (fps && fps.b !== b)) return;
    for (var e = 0; e < b.effects.length; e++) {
      var fx = b.effects[e];
      if (fx.kind !== 'shot' || (fps && !fpsEffect(fx))) continue;
      launchTracer(b, fx, null);
    }
  }
  function drawTracers(b, now) {
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var keep = [],
      zf = TRACER_ZOOM ? Math.min(1, scale / TRACER_TRUE_PPM) : 1, // tracerZoom: 1 close in, less zoomed out
      tMin = TRACER_ZOOM ? Math.max(6, 26 * zf) : 26,
      tMax = TRACER_ZOOM ? Math.max(tMin, 160 * zf) : 160;
    for (var k = 0; k < flying.length; k++) {
      var t = flying[k];
      if (t.t0 == null) t.t0 = now; // tracerStep: its flight starts on the frame that first draws it
      var p = (now - t.t0) / t.T;
      if (p < 0) p = 0;
      if (p >= 1) {
        if (t.land === 'ground' || t.land === 'wall')
          puffs.push({ x: t.x1, z: t.z1, t0: now, kind: t.land, cannon: t.cannon });
        continue;
      }
      keep.push(t);
      if (t.tracer !== undefined && t.u0 === 0 && now - t.t0 < 0.055) {
        const origin = toScreen(t.x0, t.z0);
        ctx.fillStyle = 'rgba(255,197,96,.85)';
        ctx.beginPath();
        ctx.arc(origin[0], origin[1], Math.max(1.5, scale * (t.cannon ? 0.34 : 0.19)), 0, Math.PI * 2);
        ctx.fill();
      }
      if (t.tracer === false) continue;
      var a = toScreen(t.x0, t.z0),
        c = toScreen(t.x1, t.z1),
        f = t.u0 + (t.u1 - t.u0) * p,
        len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1,
        tail = Math.min(f * len, Math.max(tMin, Math.min(tMax, len * 0.22))),
        hx = a[0] + (c[0] - a[0]) * f,
        hy = a[1] + (c[1] - a[1]) * f,
        tx = hx - ((c[0] - a[0]) / len) * tail,
        ty = hy - ((c[1] - a[1]) / len) * tail,
        w = (TRACER_FINE ? 1.4 : Math.max(1.2, Math.min(2.2, scale * 0.06))) * Math.max(0.6, zf),
        warm = t.side === 0 ? '255,214,140' : '255,180,120';
      if (t.cannon) w *= 1.75;
      if (t.arc && typeof BraidWeapons !== 'undefined') {
        var hM = BraidWeapons.roundHeight(t.arc.model, t.arc.st, t.arc.elev, t.arc.bore, f * t.lenM);
        w *= Math.min(TRUE_TRACER_MAX, 1 + 0.8 * Math.log1p(Math.max(0, hM) / 10));
      }
      if (TRACER_FINE && Math.hypot(hx - tx, hy - ty) < 3) continue; // not yet a stroke: no round-cap blob
      var g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, 'rgba(' + warm + ',0)');
      g.addColorStop(1, 'rgba(' + warm + ',0.95)');
      ctx.strokeStyle = 'rgba(' + warm + (TRACER_FINE ? ',0.13)' : ',0.18)');
      ctx.lineWidth = w * (TRACER_FINE ? 2.2 : 3);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = g;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    }
    flying = keep;
    ctx.globalCompositeOperation = 'source-over';
    var keepP = [];
    for (var j = 0; j < puffs.length; j++) {
      var pf = puffs[j],
        q = (now - pf.t0) / 0.4;
      if (q >= 1 || q < 0) continue;
      keepP.push(pf);
      var sp = toScreen(pf.x, pf.z),
        rr = Math.max(2.5 * Math.max(0.4, zf), 0.35 * scale) * (0.5 + q);
      if (sp[0] < -20 || sp[0] > VW + 20 || sp[1] < -20 || sp[1] > VH + 20) continue;
      if (pf.cannon) rr *= 2;
      ctx.fillStyle =
        pf.cannon && q < 0.2
          ? 'rgba(255,185,76,.92)'
          : (pf.kind === 'wall' ? 'rgba(170,160,145,' : 'rgba(132,110,78,') +
            (0.6 * (1 - q)).toFixed(3) +
            ')';
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(90,72,48,' + (0.5 * (1 - q)).toFixed(3) + ')';
      for (var s2 = 0; s2 < 3; s2++) {
        var an = s2 * 2.1 + pf.x;
        ctx.fillRect(sp[0] + Math.cos(an) * rr * 1.3 - 1, sp[1] + Math.sin(an) * rr * 1.3 - 1, 2, 2);
      }
    }
    puffs = keepP.slice(-120);
    ctx.restore();
  }
  /* elevDial (Ivan 2026-12-18, #905 7850856165 / 7850858197): when the wheel sets the bullet's elevation, a
     small dial shows for 1.6 s and fades: a degree arc each side (+-45, amber needle, 0 is level) and a
     range ladder between them up to where the round meets the ground at this elevation. */
  var dial = { elev: 0, at: -1e9 };
  function drawElevDial(b, m) {
    var e = b.rt.playerElev || 0,
      nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (Math.abs(e - dial.elev) > 1e-9) {
      dial.elev = e;
      dial.at = nowMs;
    }
    var age = (nowMs - dial.at) / 1000;
    if (age > 1.6 || typeof BraidWeapons === 'undefined') return;
    var a = age < 1.1 ? 1 : 1 - (age - 1.1) / 0.5,
      model =
        (m.sidearm && m.sidearm.w && m.sidearm.w.model) ||
        (m.weapon && m.weapon.model) ||
        BraidWeapons.model(m.side, m.role),
      st = m.stance === 'prone' ? 'prone' : m.stance === 'crouch' ? 'crouch' : 'stand',
      reachM = TRUE_FLIGHT ? BraidWeapons.reach(model, st, e) : BraidWeapons.groundHit(model, st, e),
      maxM = TRUE_FLIGHT
        ? BraidWeapons.reach(model, st, (32 * Math.PI) / 180)
        : BraidWeapons.groundHit(model, st, Math.PI / 4),
      label = (m.sidearm && m.sidearm.w && m.sidearm.w.label) || (m.weapon && m.weapon.label) || 'rifle',
      cx = VW / 2,
      cy = VH * 0.42,
      R = 46,
      amber = 'rgba(240,200,110,';
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.globalAlpha = a;
    ctx.lineWidth = 1;
    ctx.font = '10px system-ui, sans-serif';
    for (var side = -1; side <= 1; side += 2) {
      var ox = cx + side * 70;
      ctx.strokeStyle = amber + '.55)';
      ctx.beginPath();
      // A quarter arc facing out: +45 at the top, -45 at the bottom.
      for (var d = -45; d <= 45; d += 3) {
        var an = (d * Math.PI) / 180,
          px = ox + side * Math.cos(an) * R * 0.4,
          py = cy - Math.sin(an) * R;
        if (d === -45) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      for (var t = -45; t <= 45; t += 15) {
        var at = (t * Math.PI) / 180,
          tx = ox + side * Math.cos(at) * R * 0.4,
          ty = cy - Math.sin(at) * R;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + side * (t ? 5 : 9), ty);
        ctx.stroke();
        if (side < 0 && t % 45 === 0) {
          ctx.fillStyle = amber + '.7)';
          ctx.textAlign = 'right';
          ctx.fillText((t > 0 ? '+' : '') + t, tx - 8, ty + 3);
        }
      }
      var ne = Math.max(-45, Math.min(45, (e * 180) / Math.PI)),
        nr = (ne * Math.PI) / 180,
        nx = ox + side * Math.cos(nr) * R * 0.4,
        ny = cy - Math.sin(nr) * R;
      ctx.strokeStyle = amber + '.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox - side * 6, cy);
      ctx.lineTo(nx + side * 6, ny);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    // The range ladder: 0 at the bottom, where a 45 deg round lands at the top; a bar where this one lands.
    var top = cy - R,
      bot = cy + R,
      yAt = function (v) {
        return bot - (bot - top) * Math.sqrt(Math.max(0, v) / maxM);
      };
    ctx.strokeStyle = amber + '.5)';
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx, bot);
    ctx.stroke();
    var steps = [50, 100, 200, 300, 400, 600, 800];
    ctx.fillStyle = amber + '.7)';
    ctx.textAlign = 'left';
    for (var si = 0; si < steps.length; si++) {
      if (steps[si] > maxM) break;
      var ly = yAt(steps[si]);
      ctx.beginPath();
      ctx.moveTo(cx - 4, ly);
      ctx.lineTo(cx + 4, ly);
      ctx.stroke();
      ctx.fillText(String(steps[si]), cx + 7, ly + 3);
    }
    var ry = yAt(reachM);
    ctx.strokeStyle = amber + '.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, ry);
    ctx.lineTo(cx + 12, ry);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = amber + '.95)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(
      label + ' · ' + (ne > 0 ? '+' : '') + ne.toFixed(ne % 1 ? 2 : 0) + '° · ' + Math.round(reachM) + ' m',
      cx,
      bot + 18
    );
    ctx.restore();
  }
  function playerCamera(b) {
    if (!PLAYER_CAM || !b || b !== state.a || b.rt.player < 0 || state.view !== 'A') return null;
    var m = b.bodies[b.rt.ext[b.rt.player]];
    if (!m || !m.alive || m.downed) return null;
    var alpha = state.running && !b.ended ? state.accumulator / b.dt : 1,
      ps = BraidPresentation.pose(m, alpha),
      // His drawn facing (the sprite's rule): that is what points up the screen.
      face = !m.moving && ps.aimHeading != null ? ps.aimHeading : ps.heading || 0,
      pv = state.playerView,
      long = !!(pv && pv.long),
      close = long && !!pv.close, // steadySwap (mobile.js): LB's steady; LT's is long without close
      /* A steady view in metres ahead, whatever the view's reach: LB LB_AHEAD (lbAhead), LT his weapon's
         fixed reach (adsOut). Either flag off: that button closes in FPS_ADS (1.6x) from the reach. */
      steadyAhead = close
        ? LB_AHEAD
        : long && ADS_OUT
          ? Math.round(
              LT_BASE_M /
                (ADS_SCALE[(m.sidearm && 'pistol') || (m.weapon && m.weapon.kind) || 'rifle'] || 0.8)
            )
          : 0,
      ahead = steadyAhead || FPS_AHEAD[Math.max(0, Math.min(FPS_AHEAD.length - 1, state.ahead))],
      ppm = ((VH * FPS_ANCHOR) / ahead) * (!steadyAhead && long ? FPS_ADS : 1);
    return {
      b: b,
      m: m,
      x: ps.x,
      z: ps.z,
      face: face,
      rot: -face,
      travel: ps.travel || 0, // the drawn distance he has walked (camera-bob.js steps by it)
      ax: VW / 2,
      ay: VH * FPS_ANCHOR,
      ahead: ahead,
      ppm: Math.max(0.3, Math.min(MAX_PPM * FPS_ADS, ppm)),
      drawn: []
    };
  }
  /* Does he see this point (a man there lying, crouched or standing): in
     the world's focus cone (or within 12 m, all round) and in his sight,
     smoke and houses included. The same rule as his perception. */
  function fpsSees(x, z, stance) {
    var m = fps.m,
      d = Math.hypot(x - m.x, z - m.z);
    if (d < 0.5) return true;
    if (d > SIGHT * (stance === 'prone' ? 0.5 : stance === 'crouch' ? 0.75 : 1)) return false;
    if (d > NEAR_ALL) {
      var dot = ((x - m.x) * Math.sin(m.heading || 0) + (z - m.z) * Math.cos(m.heading || 0)) / d;
      if (dot < FOCUS_COS) return false;
    }
    return fps.b.los(m.x, m.z, x, z, m.stance, stance || 'stand');
  }
  /* Is this man on his screen: himself; an enemy on his feet only as the
     world says he sees him (his perception this tick); a man down or dead
     where he can see him lie; a friend he sees, or one within 45 m (he
     hears him, and the world tells him of friends that near). */
  function fpsKnows(o) {
    var m = fps.m,
      yes;
    if (o === m) yes = true;
    else if (!o.alive && SEEN_ONCE)
      yes = seenOnceSees(fps.b, o, o.x, o.z, 'prone'); // seenOnce: the dead lie still
    else if (!o.alive || o.downed) yes = fpsSees(o.x, o.z, 'prone');
    else if (o.side !== m.side) yes = !!(m.visible && m.visible.has(o.idx));
    else yes = Math.hypot(o.x - m.x, o.z - m.z) < FRIEND_HEARD || fpsSees(o.x, o.z, o.stance);
    if (yes) fps.drawn.push(o.id);
    return yes;
  }
  // An effect he can see: shots from men he knows of, strikes and dust where he looks.
  function fpsEffect(fx) {
    if (fx.kind === 'shot') {
      if (fx.air) return fpsSees(fx.tx, fx.tz, 'prone');
      var sh = fps.b.bodies[fx.from];
      if (!sh) return false;
      if (sh === fps.m || (sh.side === fps.m.side ? fpsKnowsQuiet(sh) : fps.m.visible.has(sh.idx)))
        return true;
      // tracerUnseen: a round cracking past him is seen, whoever fired it.
      return TRACER_UNSEEN && sh.side !== fps.m.side && roundNear(fx, fps.m, NEAR_MISS);
    }
    if (fx.kind === 'hit' || fx.kind === 'dust') return fpsSees(fx.x, fx.z, fx.stance || 'crouch');
    return true; // explosions and smoke: seen or heard from anywhere
  }
  /* A grenade he has noticed, by perception's rule (noticedGrenade): his
     side's from the shout 0.3 s after it is thrown, an enemy's once it has
     landed, within 16 m, and an enemy's beyond 7 m only in his sight. */
  function fpsNoticed(g) {
    if (g.kind === 'smoke') return false;
    var own = g.side === fps.m.side,
      d = Math.hypot(g.tx - fps.m.x, g.tz - fps.m.z);
    if (g.t < (own ? 0.3 : g.flight + 0.35) || d >= 16) return false;
    return own || d <= 7 || fps.b.los(fps.m.x, fps.m.z, g.tx, g.tz, fps.m.stance, 'prone');
  }
  function fpsKnowsQuiet(o) {
    return Math.hypot(o.x - fps.m.x, o.z - fps.m.z) < FRIEND_HEARD || fpsSees(o.x, o.z, o.stance);
  }
  /* fogMemory: a man on his screen now goes into his memory. Dead or
     down: as he lies (place, state, when). An enemy on his feet: how far
     he has made him out (built while he stays in sight, by how solid the
     sighting is; back to nothing if he was out of sight longer than
     IDENT_HOLD) and, once made out, how he looked (the "last seen" figure
     once he is lost), kept every MEM_RECHECK. */
  function remember(b, mem, who) {
    if (who === fps.m) return;
    if (!who.alive || who.downed) {
      var r = mem.bodies[who.id];
      if (
        !r ||
        r.x !== who.x ||
        r.z !== who.z ||
        r.alive !== who.alive ||
        r.downed !== who.downed ||
        r.stabilized !== who.stabilized
      ) {
        if (r) leaveStale(mem, r, who);
        r = mem.bodies[who.id] = Object.assign({}, who);
      }
      r.inSight = true;
      r.seenT = b.time;
      return;
    }
    if (mem.bodies[who.id]) {
      leaveStale(mem, mem.bodies[who.id], who); // on his feet again
      delete mem.bodies[who.id];
    }
    if (who.side === fps.m.side) return;
    var id = who.id,
      m = fps.m;
    if (mem.inSight[id] !== mem.frame - 1) {
      if (!(b.time - mem.seenAt[id] <= IDENT_HOLD)) {
        mem.ident[id] = typeof BraidFog !== 'undefined' ? 0 : 1; // no fog.js: as before, at once
        mem.flutter[id] = Math.PI / 2; // the first flutter comes the moment he is spotted, where he is
        mem.flutterAt[id] = { x: who.x, z: who.z };
        delete mem.last[id];
      }
    } else if (mem.ident[id] < 1) {
      // Kit 7680575934: a man firing gives himself away as a moving one does (flash, tracers):
      // the still rate (activity) is lifted; how deep in sight range he is stays the world's rule.
      var fired = b.rt ? b.rt.f.lastFiredAt[who.idx] : 0,
        shows = who.moving || (fired > 0 && b.time - fired <= FIRE_SHOWS),
        q = BraidFog.sightQuality(b.terrain, m.x, m.z, m.stance, who.x, who.z, who.stance, who.moving),
        act = BraidFog.activity(who.stance, shows);
      mem.rate[id] = BraidFog.rate(q, act);
      mem.ident[id] = BraidFog.identify(mem.ident[id], mem.dt, q, act);
    }
    mem.inSight[id] = mem.frame;
    mem.seenAt[id] = b.time;
    if (mem.ident[id] < 1) return;
    var l = mem.last[id];
    if (!l || b.time - l.seenT >= MEM_RECHECK) {
      l = mem.last[who.id] = Object.assign({}, who);
      l.seenT = b.time;
    }
  }
  /* fogMemory: memory, not truth (Kit 7680245029). A man he remembers
     lying at a spot he cannot see now, seen again somewhere else (dragged
     off, or up and away): the old picture stays where it was until he
     looks at that spot again. Seen moving from a spot he can still see,
     nothing is left behind. STALE_MOVE: more than a man's width. */
  var STALE_MOVE = 0.5;
  function leaveStale(mem, r, who) {
    if (Math.hypot(r.x - who.x, r.z - who.z) <= STALE_MOVE || fpsSees(r.x, r.z, 'prone')) return;
    r.inSight = false;
    mem.stale.push(r);
  }
  function recallStale(b, mem, memList) {
    for (var k = mem.stale.length - 1; k >= 0; k--) {
      var r = mem.stale[k];
      if (!(r.checkAt > b.time)) {
        r.checkAt = b.time + MEM_RECHECK;
        if (fpsSees(r.x, r.z, 'prone')) {
          mem.stale.splice(k, 1);
          continue;
        }
      }
      r.p = xy(r.x, r.z);
      memList.push(r);
    }
  }
  /* fogMemory: a man dead or down he saw but cannot see now: drawn as he
     last saw him, until he looks at that spot again and the man is not
     there (dragged off), when the memory goes. */
  function recall(b, mem, who, memList) {
    var r = mem.bodies[who.id];
    if (!r) return;
    r.inSight = false;
    if (!(mem.checkAt[who.id] > b.time)) {
      mem.checkAt[who.id] = b.time + MEM_RECHECK;
      if (fpsSees(r.x, r.z, 'prone')) {
        delete mem.bodies[who.id];
        return;
      }
    }
    r.p = xy(r.x, r.z);
    memList.push(r);
  }
  /* fogMemory: how much of an enemy on his screen shows, 0 to 1: his
     making-out eased in (smoothstep), 1 for everyone else. */
  function madeOut(mem, who) {
    if (!mem || who === fps.m || who.side === fps.m.side || who.downed) return 1;
    var k = mem.ident[who.id];
    if (k == null || k >= 1) return 1;
    return k * k * (3 - 2 * k);
  }
  /* fogMemory: "something moved there" (Ivan, 2026-12-13: a warp of the
     ground around him, not a constant thing; a flutter for a moment that
     quickens the closer and plainer he is, until he starts to fade in).
     Brief flutters, one per cycle of a phase that runs FLUTTER_MIN times a
     second, more as he is easier to make out (fog.js rate: near, in the
     open, moving) and as he is being made out. Each flutter is dropped
     where he is as it starts and stays there (Ivan: not a tracker): a
     moving man leaves a trail of them, not one that follows him. The same
     phase runs on once he is lost (drawBeliefWarps), so one man never has
     two flutters at once. hz: flutters a second; (x, z): where the next one
     is dropped. 0 to 1 this frame. */
  var FLUTTER_MIN = 0.8,
    FLUTTER_SEEN = 2.5,
    FLUTTER_MADE = 3,
    FLUTTER_PEAK = 6; // the higher, the shorter each flutter within its cycle
  function spottingHz(mem, id) {
    return FLUTTER_MIN + FLUTTER_SEEN * (mem.rate[id] || 0) + FLUTTER_MADE * (mem.ident[id] || 0);
  }
  function flutter(mem, id, x, z, hz) {
    var ph = (mem.flutter[id] || 0) + 2 * Math.PI * hz * mem.dtr;
    if (ph >= 2 * Math.PI || !mem.flutterAt[id]) {
      ph %= 2 * Math.PI;
      mem.flutterAt[id] = { x: x, z: z }; // a new flutter: dropped here, and it stays here
    }
    mem.flutter[id] = ph;
    var sn = Math.sin(ph);
    return sn > 0 ? Math.pow(sn, FLUTTER_PEAK) : 0;
  }
  /* The warp: the ground about him (2.2 m, at least 14 px) seen as through
     a lens, bulged at the middle and rippling while it flutters. No outline
     (Ivan, 2026-12-13: just the warp), no colour of his side, no shape of
     him: drawn before his figure, from what is already on the canvas. Rings
     from the rim in, each magnified more than the one outside it (SPOT_BULGE
     at the middle). w: how much is still not made out (1 - made); fl: the
     flutter now. t: battle time as drawn. */
  var spotCanvas = null,
    SPOT_RINGS = 12,
    SPOT_BULGE = 1.1,
    SPOT_RIPPLE = 0.18;
  function drawSpotted(t, pose, w, fl) {
    var a = w * fl;
    if (a < 0.02) return;
    var sp = toScreen(pose.x, pose.z),
      cx = sp[0] * RATIO,
      cy = sp[1] * RATIO,
      R = Math.max(14, 2.2 * scale) * RATIO,
      n = Math.ceil(2 * R),
      x0 = Math.round(cx - R),
      y0 = Math.round(cy - R);
    if (!spotCanvas) spotCanvas = document.createElement('canvas');
    if (spotCanvas.width < n || spotCanvas.height < n) spotCanvas.width = spotCanvas.height = n;
    var g = spotCanvas.getContext('2d'),
      sx = Math.max(0, x0),
      sy = Math.max(0, y0),
      sw = Math.min(canvas.width, x0 + n) - sx,
      sh = Math.min(canvas.height, y0 + n) - sy;
    if (sw <= 0 || sh <= 0) return;
    var src = sceneSrc(spotCanvas, g, x0, y0, n, sx, sy, sw, sh);
    if (GL && GL.shaderWarp(src, cx, cy, R, [a, t, 0, 0], [R / n, SPOT_BULGE, SPOT_RIPPLE, SPOT_RINGS]))
      return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (var i = 0; i < SPOT_RINGS; i++) {
      var f = 1 - i / SPOT_RINGS,
        m = 1 + a * (SPOT_BULGE * (1 - f * f) + SPOT_RIPPLE * Math.sin(t * 26 + i * 1.1)),
        ox = a * R * 0.06 * Math.sin(t * 19 + i * 0.7),
        oy = a * R * 0.06 * Math.cos(t * 23 + i * 1.3);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(src, 0, 0, n, n, cx - R * m + ox, cy - R * m + oy, n * m, n * m);
      ctx.restore();
    }
    ctx.restore();
  }
  /* blastWarp: the shock ring of a grenade burst. The screen about the
     burst out to the ring's reach is copied, then laid back in rings from
     the rim in (as drawSpotted), each magnified by how near it is to the
     shock front (a bump BLAST_BAND of the blast radius wide), so the ground
     just inside the front is pushed out over it. The front runs from a
     third of the burst radius to 1.6 of it in BLAST_T, the bend dying as
     it goes. */
  var BLAST_T = 0.45,
    BLAST_RINGS = 10,
    BLAST_BEND = 0.3,
    BLAST_BAND = 0.35,
    blastCanvas = null;
  /* hitFeel: what each tick's rounds did to his man, read from the
     world's own effects after every step (a shot's effect lives one tick).
     shake and grey are 0..1 kicks that fade in real time; marks hold the
     world direction to each shooter who hit him, so the marker turns as
     he turns. */
  var feel = { b: null, seen: new WeakSet(), hitAt: null, shake: 0, grey: 0, at: 0, marks: [] };
  function feelKick(shake, grey) {
    var now = performance.now() / 1000;
    feelDecay(now);
    feel.shake = Math.min(1, feel.shake + shake);
    feel.grey = Math.min(1, feel.grey + grey);
  }
  function feelDecay(now) {
    var dt = Math.max(0, now - (feel.at || now));
    feel.at = now;
    feel.shake *= Math.exp(-dt / 0.09);
    feel.grey *= Math.exp(-dt / 0.22);
  }
  // A round's line, from the rifle to where it ended, passes within r m of man m.
  function roundNear(fx, m, r) {
    var lx = fx.tx - fx.x,
      lz = fx.tz - fx.z,
      L2 = lx * lx + lz * lz || 1e-9,
      u = Math.max(0, Math.min(1, ((m.x - fx.x) * lx + (m.z - fx.z) * lz) / L2)),
      qx = fx.x + lx * u - m.x,
      qz = fx.z + lz * u - m.z;
    return qx * qx + qz * qz <= r * r;
  }
  function feelScan(b) {
    if (!PLAYER_CAM || b !== state.a || b.rt.player < 0) return;
    var m = b.bodies[b.rt.ext[b.rt.player]];
    if (!m || !m.alive) return;
    if (feel.b !== b) {
      feel.b = b;
      feel.seen = new WeakSet();
      feel.hitAt = m.hitAt;
      feel.marks = [];
    }
    var hit = m.hitAt != null && m.hitAt !== feel.hitAt,
      near = false;
    feel.hitAt = m.hitAt;
    for (var e = 0; e < b.effects.length; e++) {
      var fx = b.effects[e];
      if (feel.seen.has(fx)) continue;
      feel.seen.add(fx);
      if (fx.kind === 'shot' && fx.side !== m.side) {
        // The round's line, from his rifle to where it ended: how close to him.
        if (roundNear(fx, m, NEAR_MISS)) near = true;
      } else if (hit && fx.kind === 'hit' && Math.hypot(fx.x - m.x, fx.z - m.z) < 0.5) {
        // fx.ang points from the shooter to him: the marker points back up it.
        feel.marks.push({ dx: -Math.sin(fx.ang), dz: -Math.cos(fx.ang), at: performance.now() / 1000 });
        if (feel.marks.length > 8) feel.marks.shift();
      }
    }
    if (hit) feelKick(0.9, 0.85);
    else if (near) feelKick(0.4, 0.45);
  }
  var MARK_LIFE = 1.2; // s a hit marker shows
  function drawFeel() {
    var now = performance.now() / 1000;
    feelDecay(now);
    var on = !!(fps && feel.b === fps.b),
      sh = on ? feel.shake : 0;
    canvas.style.transform =
      sh > 0.02
        ? 'translate(' +
          ((Math.random() * 2 - 1) * 9 * sh).toFixed(1) +
          'px,' +
          ((Math.random() * 2 - 1) * 9 * sh).toFixed(1) +
          'px) scale(' +
          (1 + 0.025 * sh).toFixed(4) +
          ')'
        : '';
    if (!on) return;
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    if (feel.grey > 0.02) {
      ctx.globalCompositeOperation = 'saturation';
      ctx.globalAlpha = Math.min(1, feel.grey);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, VW, VH);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    var o = toScreen(fps.m.x, fps.m.z),
      R = 0.42 * Math.min(VW, VH);
    for (var i = feel.marks.length - 1; i >= 0; i--) {
      var mk = feel.marks[i],
        age = now - mk.at;
      if (age > MARK_LIFE) {
        feel.marks.splice(i, 1);
        continue;
      }
      // The shooter's side on his screen now, in one of 8 directions.
      var p = toScreen(fps.m.x + mk.dx * 10, fps.m.z + mk.dz * 10),
        sector = ((Math.round(Math.atan2(p[1] - o[1], p[0] - o[0]) / (Math.PI / 4)) % 8) + 8) % 8,
        cx = VW / 2 + [1, 1, 0, -1, -1, -1, 0, 1][sector] * (VW / 2),
        cy = VH / 2 + [0, 1, 1, 1, 0, -1, -1, -1][sector] * (VH / 2),
        a = 0.75 * (1 - age / MARK_LIFE),
        g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'rgba(200,16,16,' + a.toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(170,10,10,' + (a * 0.45).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(150,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    }
    ctx.restore();
  }
  /* medicRange (Ivan 2026-12-17): the played medic's range edge. From RANGE_WARN m off the nearest man of his
     side an orange vignette pulses, faster and stronger toward the world's 50 m; out of range (no longer
     protected) it is solid, and it clears once he is back within 45 m and under RANGE_WARN. Nothing shows
     unless the world measures him (allyDist: medicRange on, he is a protected medic). 40 flat rects, no
     canvas filter. */
  var RANGE_WARN = 40,
    RANGE_LIMIT = 50,
    rangePulse = { phase: 0, at: 0 };
  function drawMedicRange() {
    var m = fps.m;
    if (!m.protectedMedic || m.allyDist == null) return;
    var out = !!m.medicOut,
      k = Math.max(0, Math.min(1, (m.allyDist - RANGE_WARN) / (RANGE_LIMIT - RANGE_WARN))),
      now = performance.now() / 1000,
      dt = Math.min(0.1, Math.max(0, now - rangePulse.at));
    rangePulse.at = now;
    if (!out && k <= 0) return;
    rangePulse.phase += dt * 2 * Math.PI * (0.8 + 2.4 * k);
    var a = out ? 0.55 : (0.12 + 0.38 * k) * (0.55 + 0.45 * Math.sin(rangePulse.phase)),
      depth = 0.2 * Math.min(VW, VH),
      bands = 10,
      w = depth / bands;
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    /* Bands of flat colour stepping in from each edge (no gradient: the Pixi painter's large radial
       gradients do not match Canvas2D's), the outermost strongest. */
    for (var n = 0; n < bands; n++) {
      var t = 1 - n / bands,
        o = n * w;
      ctx.fillStyle = 'rgba(255,128,16,' + (a * t * t).toFixed(3) + ')';
      ctx.fillRect(o, o, VW - 2 * o, w); // top
      ctx.fillRect(o, VH - o - w, VW - 2 * o, w); // bottom
      ctx.fillRect(o, o + w, w, VH - 2 * o - 2 * w); // left
      ctx.fillRect(VW - o - w, o + w, w, VH - 2 * o - 2 * w); // right
    }
    ctx.restore();
  }
  function drawBlastWarp(fx) {
    var age = (fx.max || 0.7) - fx.life;
    if (age < 0 || age > BLAST_T) return;
    var p = age / BLAST_T,
      amp = BLAST_BEND * (1 - p) * (1 - p),
      sp = toScreen(fx.x, fx.z),
      cx = sp[0] * RATIO,
      cy = sp[1] * RATIO,
      rb = Math.max(4, (fx.r || 4) * scale) * RATIO, // the burst radius, device px
      front = rb * (0.33 + 1.27 * p),
      band = rb * BLAST_BAND,
      R = front + band * 2,
      n = Math.ceil(2 * R),
      x0 = Math.round(cx - R),
      y0 = Math.round(cy - R);
    if (amp < 0.005 || R < 4) return;
    if (!blastCanvas) blastCanvas = document.createElement('canvas');
    if (blastCanvas.width < n || blastCanvas.height < n) blastCanvas.width = blastCanvas.height = n;
    var g = blastCanvas.getContext('2d'),
      sx = Math.max(0, x0),
      sy = Math.max(0, y0),
      sw = Math.min(canvas.width, x0 + n) - sx,
      sh = Math.min(canvas.height, y0 + n) - sy;
    if (sw <= 0 || sh <= 0) return;
    var src = sceneSrc(blastCanvas, g, x0, y0, n, sx, sy, sw, sh);
    if (GL && GL.shaderWarp(src, cx, cy, R, [amp, front / R, band / R, 1], [R / n, 0, 0, 0])) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (var i = 0; i < BLAST_RINGS; i++) {
      var rr = R * (1 - i / BLAST_RINGS),
        d = (rr - front) / band,
        m = 1 + amp * Math.exp(-d * d);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(src, 0, 0, n, n, cx - R * m, cy - R * m, n * m, n * m);
      ctx.restore();
    }
    ctx.restore();
  }
  /* houseShadow: the ground the houses hide from him, darkened like the
     ground outside his focus cone, by the world's rule of sight through
     houses (fog.js). Within his cone only (outside it, drawBlind already
     has it dark). In a room, everything but the room and the wedge he
     sees out of the wall he is posted at. */
  var fogCanvas = null,
    fogHouses = null;
  function drawHouseShadows(b) {
    var Fog = typeof BraidFog !== 'undefined' ? BraidFog : null;
    if (!Fog) return;
    if (!fogHouses || fogHouses.b !== b || fogHouses.rev !== b.terrain.damage?.revision)
      fogHouses = { b: b, rev: b.terrain.damage?.revision, list: Fog.houses(b.terrain.features) };
    var ex = fps.x,
      ez = fps.z,
      far = Math.max(SIGHT, Math.hypot(VW, VH) / fps.ppm) + 40,
      polys = [],
      inside = null;
    for (var k = 0; k < fogHouses.list.length; k++) {
      var B = fogHouses.list[k];
      if (Math.hypot(B.x - ex, B.z - ez) > far) continue;
      // The battle's window posts are on in battle A (the played battle's defaults).
      if (Fog.inRoom(B, ex, ez)) inside = Fog.roomView(B, ex, ez, far, true);
      else {
        polys.push.apply(polys, Fog.shadow(B, ex, ez, far));
        /* Less the part of the room he sees into (a man posted at the wall
           toward him), wound the other way: it comes out of this house's
           darkness, not out of another house's in front of it. Its curved
           edge to 1.5 screen pixels. */
        polys.push.apply(polys, Fog.roomSeen(B, ex, ez, true, Math.max(0.05, 1.5 / fps.ppm)));
      }
    }
    if (!polys.length && !inside) return;
    if (!fogCanvas) fogCanvas = document.createElement('canvas');
    if (fogCanvas.width !== canvas.width || fogCanvas.height !== canvas.height) {
      fogCanvas.width = canvas.width;
      fogCanvas.height = canvas.height;
    }
    var g = fogCanvas.getContext('2d');
    function path(list) {
      g.beginPath();
      for (var q = 0; q < list.length; q++)
        for (var i = 0; i < list[q].length; i++) {
          var sp = toScreen(list[q][i][0], list[q][i][1]);
          if (i) g.lineTo(sp[0], sp[1]);
          else g.moveTo(sp[0], sp[1]);
        }
      g.closePath();
    }
    g.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, VW, VH);
    g.fillStyle = '#060805';
    if (inside) {
      g.fillRect(0, 0, VW, VH);
      g.globalCompositeOperation = 'destination-out';
      for (var w = 0; w < inside.length; w++) {
        path([inside[w]]);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    if (polys.length) {
      /* One path, nonzero: every shadow quad wound the same way (their
         union, darkened once), the rooms' seen parts the other way. */
      g.beginPath();
      for (var q2 = 0; q2 < polys.length; q2++)
        for (var j = 0; j < polys[q2].length; j++) {
          var s2 = toScreen(polys[q2][j][0], polys[q2][j][1]);
          if (j) g.lineTo(s2[0], s2[1]);
          else g.moveTo(s2[0], s2[1]);
        }
      g.fill('nonzero');
    }
    // Only within his focus cone (drawBlind's), so the dark is not doubled outside it.
    g.globalCompositeOperation = 'destination-in';
    g.beginPath();
    g.moveTo(fps.ax, fps.ay);
    g.arc(fps.ax, fps.ay, Math.hypot(VW, VH) * 2, -Math.PI / 2 - FOCUS_HALF, -Math.PI / 2 + FOCUS_HALF);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.58;
    ctx.drawImage(fogCanvas, 0, 0);
    ctx.restore();
  }
  /* ---- fog shade and the soft cone (Ivan, 2026-12-14) ----
     Both are drawn as a hard mask at a quarter of the screen's CSS
     resolution (LOW), blurred there (two box passes, additive, so the
     alpha falls off evenly), then stretched over the screen, which
     smooths it once more. Canvas filter and shadowBlur are not used: a
     plain drawImage works the same in every browser, iPhone Safari too. */
  var LOW = 0.25,
    SHADE_FILL = '#0a0c09', // the fog shade: opaque, the darkness's own colour
    lowCanvases = Object.create(null);
  // A piece of the scene drawn so far (device px) into g at (dx, dy): from Pixi under ?webgl=1.
  function copyScene(g, sx, sy, sw, sh, dx, dy) {
    if (GL && GL.active()) g.drawImage(GL.snapshot(1, sx, sy, sw, sh), 0, 0, sw, sh, dx, dy, sw, sh);
    else g.drawImage(canvas, sx, sy, sw, sh, dx, dy, sw, sh);
  }
  /* The n x n square of the scene at (x0, y0), device px, to draw from: under ?webgl=1 Pixi's own copy
     (on the GPU unless ?webglFx=0), otherwise copied into c (its context g; on-screen part sx, sy, sw, sh). */
  function sceneSrc(c, g, x0, y0, n, sx, sy, sw, sh) {
    if (GL && GL.active()) {
      var s = GL.snapshot(1, x0, y0, n, n);
      if (s && s.__glLayer) return s;
      g.clearRect(0, 0, n, n);
      g.drawImage(s, 0, 0);
      return c;
    }
    g.clearRect(0, 0, n, n);
    copyScene(g, sx, sy, sw, sh, sx - x0, sy - y0);
    return c;
  }
  function lowCanvas(name, w, h) {
    var c = lowCanvases[name];
    /* ?webgl=1: a GPU layer of Pixi's (no readback, no upload); ?webglFx=0 or Canvas2D: a canvas. */
    var L = GL && GL.layer(name, w, h);
    if (L) {
      lowCanvases[name] = L;
      var lg = L.getContext('2d');
      lg.reset();
      lg.clearRect(0, 0, w, h);
      return L;
    }
    if (!c || c.__glLayer) c = lowCanvases[name] = document.createElement('canvas');
    var g = c.getContext('2d');
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    return c;
  }
  // src blurred by about r of its own pixels into dst (same size), by way of tmp.
  function blurLow(src, tmp, dst, r) {
    if (GL && GL.shaderBlur(src, tmp, dst, r)) return dst;
    var taps = Math.max(1, Math.min(8, Math.ceil(r))),
      stepPx = r / taps,
      n = taps * 2 + 1;
    [
      [src, tmp, 1, 0],
      [tmp, dst, 0, 1]
    ].forEach(function (pass) {
      var g = pass[1].getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pass[1].width, pass[1].height);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 1 / n;
      for (var k = -taps; k <= taps; k++) g.drawImage(pass[0], k * stepPx * pass[2], k * stepPx * pass[3]);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    });
    return dst;
  }
  // The feather, in CSS px: about a metre on the ground, 6 to 18 px.
  function featherPx() {
    return Math.max(6, Math.min(18, 1.2 * scale));
  }
  // The cone's soft edge, wider (Ivan 2026-12-14): about four metres, 18 to 56 px.
  function coneFeatherPx() {
    return Math.max(18, Math.min(56, 4 * scale));
  }
  /* shadeFog: a tileable cloud texture, made once: fractal value noise
     (6 octaves on a lattice that wraps), so it repeats without a seam.
     White, its alpha the cloud's density, soft-thresholded so it has gaps
     and thick banks rather than an even haze. */
  var fogTile = null;
  function cloudTile() {
    if (fogTile) return fogTile;
    var N = 128,
      c = document.createElement('canvas');
    c.width = c.height = N;
    var g = c.getContext('2d'),
      img = g.createImageData(N, N),
      seed = 9137;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    var octaves = [],
      sum = 0;
    for (var o = 0, cells = 4, amp = 1; o < 6; o++, cells *= 2, amp *= 0.42) {
      var lat = new Float32Array(cells * cells);
      for (var i = 0; i < lat.length; i++) lat[i] = rnd();
      octaves.push({ cells: cells, amp: amp, lat: lat });
      sum += amp;
    }
    function smooth(t) {
      return t * t * (3 - 2 * t);
    }
    for (var y = 0; y < N; y++)
      for (var x = 0; x < N; x++) {
        var v = 0;
        for (var k = 0; k < octaves.length; k++) {
          var O = octaves[k],
            fx = (x / N) * O.cells,
            fy = (y / N) * O.cells,
            x0 = Math.floor(fx),
            y0 = Math.floor(fy),
            tx = smooth(fx - x0),
            ty = smooth(fy - y0),
            x1 = (x0 + 1) % O.cells,
            y1 = (y0 + 1) % O.cells,
            a = O.lat[y0 * O.cells + x0],
            bb = O.lat[y0 * O.cells + x1],
            cc = O.lat[y1 * O.cells + x0],
            d = O.lat[y1 * O.cells + x1];
          v += O.amp * (a + (bb - a) * tx + (cc - a) * ty + (a - bb - cc + d) * tx * ty);
        }
        v /= sum;
        var dens = Math.max(0, Math.min(1, (v - 0.3) / 0.45)),
          q = (y * N + x) * 4;
        img.data[q] = 168;
        img.data[q + 1] = 172;
        img.data[q + 2] = 176;
        img.data[q + 3] = Math.round(255 * dens * dens * (3 - 2 * dens));
      }
    g.putImageData(img, 0, 0);
    return (fogTile = c);
  }
  // Bake the existing seamless cloud noise into a single repeating light map.
  // The alpha curve passes through clear air between warm sun and cool shade.
  var daylightOn =
    typeof location !== 'undefined' &&
    /[?&]terrainArt=normandy(&|$)/.test(location.search) &&
    !/[?&]daylight=0(&|$)/.test(location.search);
  var sunlight = null,
    sunTile = null;
  function makeDaylight() {
    var tile = document.createElement('canvas'),
      size = 512;
    tile.width = tile.height = size;
    var g = tile.getContext('2d'),
      noise = cloudTile();
    g.globalCompositeOperation = 'lighter';
    // Integer repeats keep opposite edges continuous. Offset each octave.
    [1, 4, 8].forEach(function (repeat, i) {
      var span = size / repeat,
        offset = i * 13;
      g.globalAlpha = [0.24, 0.56, 0.2][i];
      for (var y = -1; y < repeat; y++)
        for (var x = -1; x < repeat; x++)
          g.drawImage(noise, x * span + offset, y * span + offset, span, span);
    });
    var image = g.getImageData(0, 0, size, size),
      data = image.data;
    for (var k = 0; k < data.length; k += 4) {
      var density = Math.max(-1, Math.min(1, (data[k + 3] / 255 - 0.45) * 2.25));
      var shade = density > 0;
      data[k] = shade ? 13 : 255;
      data[k + 1] = shade ? 25 : 218;
      data[k + 2] = shade ? 40 : 145;
      data[k + 3] = Math.round(Math.abs(density) * (shade ? 98 : 32));
    }
    g.putImageData(image, 0, 0);
    sunTile = tile;
    return tile;
  }
  // The view already includes camera rotation and screen pixel ratio. Move
  // only the pattern in metres. No terrain cache invalidation or HUD tint.
  function drawDaylight(time) {
    if (!daylightOn) return;
    if (!sunTile) makeDaylight();
    if (!ctx.painters && !sunlight) sunlight = ctx.createPattern(sunTile, 'repeat');
    if (!ctx.painters && !sunlight) return;
    var span = 416,
      unit = (span * scale) / 512,
      start = xy(0, MAP),
      dx = ((time * 1.65) % span) * scale,
      dy = -((time * 0.62) % span) * scale;
    if (ctx.painters)
      return ctx.painters.daylight(ctx, sunTile, start[0], start[1], MAP * scale, span * scale, dx, dy);
    ctx.save();
    ctx.translate(start[0] + dx, start[1] + dy);
    ctx.scale(unit, unit);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = sunlight;
    ctx.fillRect(-dx / unit, -dy / unit, (MAP * scale) / unit, (MAP * scale) / unit);
    ctx.restore();
  }
  /* The two layers, laid on the ground (so they keep their place as he
     turns and walks) and drifting with the wind: a broad bank (96 m a tile,
     0.9 m/s) and finer wisps over it (41 m, 1.6 m/s, a little across).
     g: a low-resolution layer with M css px of margin. */
  var FOG_LAYERS = [
    { tile: 96, vx: 0.9, vz: 0.35, alpha: 0.3 },
    { tile: 41, vx: 1.6, vz: -0.25, alpha: 0.16 }
  ];
  // gain: times each layer's alpha (1 for the mist itself; more for mistAlpha's mask, where 0.46 is the two layers' full sum).
  function drawDriftFog(g, M, gain, layers) {
    layers = layers || FOG_LAYERS;
    if (g.painters && g.layer) {
      g.painters.fog(g, cloudTile(), invert(groundMap(M)), performance.now() / 1000, gain || 1, layers);
      return;
    }
    var tile = cloudTile(),
      N = tile.width,
      p0 = toScreen(0, 0),
      px = toScreen(1, 0),
      pz = toScreen(0, 1),
      t = performance.now() / 1000,
      reach = Math.hypot(VW, VH) / fps.ppm + 20,
      pat = g.createPattern(tile, 'repeat');
    g.save();
    g.imageSmoothingEnabled = true;
    g.fillStyle = pat;
    for (var k = 0; k < layers.length; k++) {
      var L = layers[k],
        dx = (L.vx * t) % L.tile,
        dz = (L.vz * t) % L.tile,
        u = L.tile / N; // metres a texel
      // world (x, z) to the layer's pixels: LOW x (css of toScreen + margin)
      g.setTransform(
        LOW * (px[0] - p0[0]),
        LOW * (px[1] - p0[1]),
        LOW * (pz[0] - p0[0]),
        LOW * (pz[1] - p0[1]),
        LOW * (p0[0] + M),
        LOW * (p0[1] + M)
      );
      g.translate(dx, dz);
      g.scale(u, u);
      g.globalAlpha = Math.min(1, L.alpha * (gain || 1));
      var cx = (fps.x - dx) / u,
        cz = (fps.z - dz) / u,
        r = reach / u;
      g.fillRect(cx - r, cz - r, 2 * r, 2 * r);
    }
    g.restore();
  }
  // A broken fringe outside the soft mask. Four taps in ground directions,
  // longer downwind, with the same moving cloud banks as the shade. Only
  // add opacity, never punch a hole in the mask or feed the fringe back.
  var EDGE_LAYERS = [
    { tile: 32, vx: 0.9, vz: 0.35, alpha: 1 },
    { tile: 15, vx: 1.6, vz: -0.25, alpha: 0.52 }
  ];
  function cloudEdge(name, soft, M, spread) {
    var w = soft.width,
      h = soft.height,
      fringe = lowCanvas(name + 'Fringe', w, h),
      g = fringe.getContext('2d'),
      angle = fps.rot - Math.atan2(FOG_LAYERS[0].vz, FOG_LAYERS[0].vx),
      dx = Math.cos(angle) * spread * LOW,
      dy = Math.sin(angle) * spread * LOW;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.58;
    g.drawImage(soft, dx, dy);
    g.globalAlpha = 0.46;
    g.drawImage(soft, -dx * 0.75, -dy * 0.75);
    g.drawImage(soft, -dy * 0.65, dx * 0.65);
    g.drawImage(soft, dy * 0.65, -dx * 0.65);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    var clouds = lowCanvas(name + 'Clouds', w, h);
    drawDriftFog(clouds.getContext('2d'), M, 1, EDGE_LAYERS);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(clouds, 0, 0);
    g.drawImage(clouds, 0, 0); // Square the density to break up the fringe between banks.
    g.globalCompositeOperation = 'source-over';
    g.drawImage(soft, 0, 0);
    return fringe;
  }
  /* shadeWisp: last frame's shade, kept on the ground: redrawn where that
     ground is on the screen now (the world-to-screen map of then, undone,
     then this frame's), eaten away by the mist's own gaps (the cloud tile,
     inverted: thin mist goes first) and fading as a whole, then this
     frame's shade laid over it. So what he can see now comes clear in
     wisps, and the shade he turns into is there at once. */
  var wisp = null,
    WISP_LIFE = 1.1, // s: the last of the thick banks gone
    WISP_EAT = 2.4; // how much faster the thin mist goes
  function groundMap(M) {
    var p0 = toScreen(0, 0),
      px = toScreen(1, 0),
      pz = toScreen(0, 1);
    return [
      LOW * (px[0] - p0[0]),
      LOW * (px[1] - p0[1]),
      LOW * (pz[0] - p0[0]),
      LOW * (pz[1] - p0[1]),
      LOW * (p0[0] + M),
      LOW * (p0[1] + M)
    ];
  }
  function invert(m) {
    var det = m[0] * m[3] - m[1] * m[2];
    return [
      m[3] / det,
      -m[1] / det,
      -m[2] / det,
      m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det,
      (m[1] * m[4] - m[0] * m[5]) / det
    ];
  }
  function compose(a, b) {
    // a after b
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5]
    ];
  }
  var gapTile = null;
  function cloudGaps() {
    if (gapTile) return gapTile;
    var src = cloudTile(),
      c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    var g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(src, 0, 0);
    return (gapTile = c);
  }
  function wispMask(soft, w, h, M) {
    var now = performance.now() / 1000,
      map = groundMap(M),
      prev = wisp && wisp.w === w && wisp.h === h ? wisp : null,
      dt = prev ? Math.min(0.25, Math.max(0, now - prev.t)) : 0,
      next = lowCanvas(prev && prev.cur === 'wispA' ? 'wispB' : 'wispA', w, h),
      g = next.getContext('2d');
    if (prev && dt > 0) {
      var back = compose(map, invert(prev.map));
      g.setTransform(back[0], back[1], back[2], back[3], back[4], back[5]);
      g.globalAlpha = Math.max(0, 1 - dt / WISP_LIFE);
      g.drawImage(lowCanvases[prev.cur], 0, 0);
      g.globalAlpha = 1;
      // The gaps in the mist eat it first: the inverted cloud tile, on the ground, drifting with the bank.
      var L = FOG_LAYERS[0],
        u = L.tile / cloudGaps().width,
        tt = now;
      g.setTransform(map[0], map[1], map[2], map[3], map[4], map[5]);
      g.translate((L.vx * tt) % L.tile, (L.vz * tt) % L.tile);
      g.scale(u, u);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = Math.min(1, (dt / WISP_LIFE) * WISP_EAT);
      g.fillStyle = g.createPattern(cloudGaps(), 'repeat');
      var r = (Math.hypot(VW, VH) / fps.ppm + 20) / u,
        cx = (fps.x - ((L.vx * tt) % L.tile)) / u,
        cz = (fps.z - ((L.vz * tt) % L.tile)) / u;
      g.fillRect(cx - r, cz - r, 2 * r, 2 * r);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.drawImage(soft, 0, 0);
    wisp = { w: w, h: h, map: map, t: now, cur: next === lowCanvases.wispA ? 'wispA' : 'wispB' };
    return next;
  }
  var shadeCasters = null;
  /* fogShade: the houses' darkness by the world's rule (as houseShadow),
     and the fog shade of every other object he cannot see through
     (fog.js shade), as one opaque, feathered layer. All round him: behind
     him drawBlindSoft darkens and blurs over it. */
  function drawFogShade(b) {
    var Fog = typeof BraidFog !== 'undefined' ? BraidFog : null;
    if (!Fog || !Fog.shade) return;
    if (!fogHouses || fogHouses.b !== b || fogHouses.rev !== b.terrain.damage?.revision)
      fogHouses = { b: b, rev: b.terrain.damage?.revision, list: Fog.houses(b.terrain.features) };
    if (!shadeCasters || shadeCasters.b !== b || shadeCasters.rev !== b.terrain.damage?.revision)
      shadeCasters = { b: b, rev: b.terrain.damage?.revision, list: Fog.shadeCasters(b.terrain.features) };
    var ex = fps.x,
      ez = fps.z,
      far = Math.max(SIGHT, Math.hypot(VW, VH) / fps.ppm) + 40,
      polys = [],
      inside = null;
    // ?houseShadow=0 still means no house darkness: then only the other objects cast.
    for (var k = 0; HOUSE_SHADOW && k < fogHouses.list.length; k++) {
      var B = fogHouses.list[k];
      if (Math.hypot(B.x - ex, B.z - ez) > far) continue;
      if (Fog.inRoom(B, ex, ez)) inside = Fog.roomView(B, ex, ez, far, true);
      else {
        polys.push.apply(polys, Fog.shadow(B, ex, ez, far));
        polys.push.apply(polys, Fog.roomSeen(B, ex, ez, true, Math.max(0.05, 1.5 / fps.ppm)));
      }
    }
    // shadeHeight: his eye height, so what he sees over casts a shade that shortens as he nears it.
    var eyeH = SHADE_HEIGHT && b.terrain.eye ? b.terrain.eye(ex, ez, fps.m.stance) : null;
    var tails = []; // short shades (shadeHeight), drawn on their own to fade out along their length
    for (var c = 0; c < shadeCasters.list.length; c++) {
      var f = shadeCasters.list[c];
      if (Math.hypot(f.x - ex, f.z - ez) > far) continue;
      var sh = Fog.shade(f, ex, ez, far, eyeH);
      if (sh && sh.tail && SHADE_TAIL) tails.push(sh);
      else if (sh) polys.push(sh);
    }
    if (!polys.length && !inside && !tails.length) return;
    var cloud = CLOUD_EDGE && SHADE_LOOK && SHADE_FOG,
      radius = featherPx() * (cloud ? 1.55 : 1),
      M = radius * (cloud ? 3.5 : 2), // margin past the screen, so the feather does not fade at its edge
      w = Math.ceil((VW + 2 * M) * LOW),
      h = Math.ceil((VH + 2 * M) * LOW),
      mask = lowCanvas('shadeMask', w, h),
      g = mask.getContext('2d');
    g.setTransform(LOW, 0, 0, LOW, M * LOW, M * LOW);
    g.fillStyle = SHADE_FILL;
    if (inside) {
      g.fillRect(-M, -M, VW + 2 * M, VH + 2 * M);
      g.globalCompositeOperation = 'destination-out';
      for (var q = 0; q < inside.length; q++) {
        g.beginPath();
        for (var i = 0; i < inside[q].length; i++) {
          var sp = toScreen(inside[q][i][0], inside[q][i][1]);
          if (i) g.lineTo(sp[0], sp[1]);
          else g.moveTo(sp[0], sp[1]);
        }
        g.closePath();
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    if (polys.length) {
      // One path, nonzero: the shades wound one way, the rooms' seen parts the other (as houseShadow).
      g.beginPath();
      for (var q2 = 0; q2 < polys.length; q2++)
        for (var j = 0; j < polys[q2].length; j++) {
          var s2 = toScreen(polys[q2][j][0], polys[q2][j][1]);
          if (j) g.lineTo(s2[0], s2[1]);
          else g.moveTo(s2[0], s2[1]);
        }
      g.fill('nonzero');
    }
    /* shadeTail (Ivan 2026-12-14): a short shade fades out gradually over
       the far two thirds of its length, not only at the feathered edge. */
    for (var tl = 0; tl < tails.length; tl++) {
      var T = tails[tl],
        t0 = toScreen(T.tail[0][0], T.tail[0][1]),
        t1 = toScreen(T.tail[1][0], T.tail[1][1]),
        grad = g.createLinearGradient(t0[0], t0[1], t1[0], t1[1]);
      grad.addColorStop(0, 'rgba(10,12,9,1)');
      grad.addColorStop(0.33, 'rgba(10,12,9,1)');
      grad.addColorStop(1, 'rgba(10,12,9,0)');
      g.fillStyle = grad;
      g.beginPath();
      for (var tj = 0; tj < T.length; tj++) {
        var ts = toScreen(T[tj][0], T[tj][1]);
        if (tj) g.lineTo(ts[0], ts[1]);
        else g.moveTo(ts[0], ts[1]);
      }
      g.closePath();
      g.fill();
    }
    // Accumulating a blurred mask makes even its faint edge opaque after
    // a few frames. Keep the trail on the ground, then feather exactly once.
    var history = cloud && SHADE_WISP ? wispMask(mask, w, h, M) : mask,
      soft = blurLow(history, lowCanvas('shadeTmp', w, h), lowCanvas('shadeSoft', w, h), radius * LOW),
      out = soft;
    /* shadeLook (Ivan 2026-12-14): in the shade, what is behind shows
       through heavily blurred (about 3 m), fully grey, under 90% black.
       ?shadeLook=0: the opaque shade. */
    if (SHADE_LOOK) {
      out = sceneLow('shade', w, h, M, Math.max(4, 3 * scale * LOW), 3);
      var og = out.getContext('2d');
      /* mistBlur (Ivan 2026-12-14): under the mist's gaps the ground is
         still blurred, never sharp, but keeps its colour: the blurred scene
         is kept as a solid base under the see-through grey, black and mist.
         ?mistBlur=0: the sharp scene shows through the gaps. */
      var base = null;
      if (SHADE_FOG && MIST_ALPHA && MIST_BLUR) {
        base = lowCanvas('shadeBase', w, h);
        base.getContext('2d').drawImage(out, 0, 0);
      }
      og.globalCompositeOperation = 'saturation';
      og.fillStyle = '#808080';
      og.fillRect(0, 0, w, h);
      og.globalCompositeOperation = 'source-over';
      og.fillStyle = 'rgba(0,0,0,' + SHADE_BLACK + ')';
      og.fillRect(0, 0, w, h);
      if (SHADE_FOG) drawDriftFog(og, M, 1);
      /* mistAlpha (Ivan 2026-12-14): the shade is see-through where the
         mist is thin: half (MIST_GAP) in its gaps, near solid in its banks.
         An alpha mask from the same cloud layers, 0.5 + their density. */
      if (SHADE_FOG && MIST_ALPHA) {
        var am = lowCanvas('mistAlpha', w, h),
          ag = am.getContext('2d');
        ag.fillStyle = 'rgba(0,0,0,' + MIST_GAP + ')';
        ag.fillRect(0, 0, w, h);
        drawDriftFog(ag, M, (1 - MIST_GAP) / 0.46);
        /* Ivan 2026-12-14: the whole mist overlay 10% lighter (MIST_OPACITY). */
        og.globalCompositeOperation = 'destination-in';
        og.globalAlpha = MIST_OPACITY;
        og.drawImage(am, 0, 0);
        og.globalAlpha = 1;
      }
      var sm = cloud ? cloudEdge('shade', soft, M, radius * 2.3) : soft;
      if (!cloud && SHADE_FOG && SHADE_WISP) sm = wispMask(soft, w, h, M);
      og.globalCompositeOperation = 'destination-in';
      og.drawImage(sm, 0, 0);
      og.globalCompositeOperation = 'source-over';
      if (base) {
        var bg = base.getContext('2d');
        bg.globalCompositeOperation = 'destination-in';
        bg.drawImage(sm, 0, 0);
        bg.globalCompositeOperation = 'source-over';
        bg.drawImage(out, 0, 0);
        out = base;
      }
    }
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(out, -M, -M, w / LOW, h / LOW);
    ctx.restore();
  }
  /* holeLook: who is in a foxhole or crater, by the lab's own reading of
     the ground (terrain.featureAt), and when each went in or came out. The
     pose (a copy, BraidPresentation.pose) gets the trench's inTrench and
     climb, so the sprite draws the trench's edge for him. */
  var holes = null;
  function holeLook(b, who, ps) {
    if (!holes || holes.b !== b)
      holes = { b: b, in: Object.create(null), climb: Object.create(null), dust: [] };
    if (who.inTrench || !b.terrain.featureAt) return;
    var f = b.terrain.featureAt(who.x, who.z),
      inH = !!(f && (f.type === 'foxhole' || f.type === 'crater')),
      was = holes.in[who.id];
    if (was != null && was !== inH) {
      holes.climb[who.id] = { dir: inH ? 'in' : 'out', from: b.time, until: b.time + (inH ? 0.6 : 1.0) };
      holes.dust.push({ x: who.x, z: who.z, t: b.time });
    }
    holes.in[who.id] = inH;
    if (inH) ps.inTrench = true;
    var c = holes.climb[who.id];
    if (c && b.time < c.until) ps.climb = c;
  }
  /* dugIn: the hole he is down in (a foxhole lying; a trench crouched or
     lying: world.js has his eye under the 0.45 m he needs to see out),
     or null. */
  function dugInHole(b) {
    var m = fps.m,
      f = b.terrain.featureAt ? b.terrain.featureAt(m.x, m.z) : null;
    if (!f) return null;
    // A shell crater too (Ivan 2026-12-14: holes): lying in one, his eye is 0.25 m, under the 0.45 he needs.
    if ((f.type === 'foxhole' || f.type === 'crater') && m.stance === 'prone') return f;
    if (f.type === 'trench' && (m.stance === 'prone' || m.stance === 'crouch')) return f;
    return null;
  }
  /* Everything outside his hole, blurred and half black, the hole's edge
     feathered (a foxhole's ring, a trench's sides and ends). */
  function drawDugIn(b) {
    var f = dugInHole(b);
    if (!f) return;
    var fr = featherPx(),
      M = fr * 2,
      w = Math.ceil((VW + 2 * M) * LOW),
      h = Math.ceil((VH + 2 * M) * LOW),
      mask = lowCanvas('dugMask', w, h),
      g = mask.getContext('2d');
    g.setTransform(LOW, 0, 0, LOW, M * LOW, M * LOW);
    g.fillStyle = '#000';
    g.fillRect(-M, -M, VW + 2 * M, VH + 2 * M);
    g.globalCompositeOperation = 'destination-out';
    if (f.type !== 'trench') {
      var c = toScreen(f.x, f.z);
      g.beginPath();
      g.arc(c[0], c[1], f.r * scale, 0, Math.PI * 2);
      g.fill();
    } else {
      var p0 = toScreen(f.x, f.z),
        p1 = toScreen(f.x2, f.z2);
      g.lineCap = 'round';
      g.lineWidth = 2 * f.w * scale;
      g.beginPath();
      g.moveTo(p0[0], p0[1]);
      g.lineTo(p1[0], p1[1]);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    var soft = blurLow(mask, lowCanvas('dugTmp', w, h), lowCanvas('dugSoft', w, h), fr * LOW),
      out = sceneLow('dug', w, h, M, Math.max(4, 3 * scale * LOW), 3),
      og = out.getContext('2d');
    og.fillStyle = 'rgba(0,0,0,' + DUG_BLACK + ')';
    og.fillRect(0, 0, w, h);
    og.globalCompositeOperation = 'destination-in';
    og.drawImage(soft, 0, 0);
    og.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(out, -M, -M, w / LOW, h / LOW);
    ctx.restore();
  }
  /* coneBlur: outside his focus cone the ground is blurred: the screen
     as drawn so far, shrunk by halves to an eighth and blurred once more,
     laid over it through a feathered mask of the ground outside his cone
     (less his own place, 2.5 m) that starts at the cone's edge and is full
     a feather out. In the cone past 112 m: dimmer, as drawBlind. */
  /* The screen as drawn so far at the low resolution (w x h, M px of
     margin each side), blurred by about r low px (rounds times): shrunk by
     halves first (each step averages, so the last is a fair blur). Past
     the screen's edge the screen is stretched over it, so the blur does
     not darken the edges. */
  function sceneLow(name, w, h, M, r, rounds) {
    var src = canvas,
      sw = canvas.width,
      shh = canvas.height,
      lvl = 0;
    if (GL && GL.active()) {
      // webgl: Pixi draws the scene so far straight at the low resolution (no halving chain needed).
      src = GL.snapshot(LOW / RATIO);
      sw = src.width;
      shh = src.height;
    }
    while (sw / 2 > w && lvl < 4) {
      var half = lowCanvas('sceneHalf' + lvl, Math.ceil(sw / 2), Math.ceil(shh / 2));
      half.getContext('2d').drawImage(src, 0, 0, sw, shh, 0, 0, half.width, half.height);
      src = half;
      sw = half.width;
      shh = half.height;
      lvl++;
    }
    var layer = lowCanvas(name + 'Layer', w, h),
      lg = layer.getContext('2d');
    lg.drawImage(src, 0, 0, sw, shh, 0, 0, w, h);
    lg.drawImage(src, 0, 0, sw, shh, M * LOW, M * LOW, VW * LOW, VH * LOW);
    var tmp = lowCanvas(name + 'BlurTmp', w, h),
      a = lowCanvas(name + 'BlurA', w, h),
      b = lowCanvas(name + 'BlurB', w, h),
      out = layer,
      per = r / Math.sqrt(rounds || 1);
    for (var q = 0; q < (rounds || 1); q++) {
      var dst = q % 2 ? b : a;
      blurLow(out, tmp, dst, per);
      out = dst;
    }
    return out;
  }
  /* The ground outside his cone and his own place, at low resolution: the
     wedge's sides moved out by off px (its point moved back by off /
     sin(half angle)) and the circle about him grown by off, then blurred by
     about r px (rounds times). So it starts at the cone's edge plus off - r
     and is full at off + r. */
  function outsideCone(name, w, h, M, off, r, rounds, k) {
    k = k || 1; // a fraction of LOW: a wide, soft mask needs no more
    var far = Math.hypot(VW, VH) * 2,
      a0 = -Math.PI / 2 - FOCUS_HALF,
      a1 = -Math.PI / 2 + FOCUS_HALF,
      ay2 = fps.ay + off / Math.sin(FOCUS_HALF),
      mask = lowCanvas(name + 'Mask', w, h),
      g = mask.getContext('2d');
    g.setTransform(LOW * k, 0, 0, LOW * k, M * LOW * k, M * LOW * k);
    g.fillStyle = '#000';
    g.fillRect(-M, -M, VW + 2 * M, VH + 2 * M);
    g.globalCompositeOperation = 'destination-out';
    /* Cut out the cone, out to his sight (112 m) plus off (Ivan 2026-12-14:
       the far edge gets the same fade as the sides). */
    g.save();
    g.beginPath();
    g.arc(fps.ax, fps.ay, SIGHT * scale + off, 0, Math.PI * 2);
    g.clip();
    g.beginPath();
    g.moveTo(fps.ax, ay2);
    g.arc(fps.ax, ay2, far, a0, a1);
    g.closePath();
    g.fill();
    g.restore();
    g.beginPath();
    g.arc(fps.ax, fps.ay, 2.5 * scale + off, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    var tmp = lowCanvas(name + 'Tmp', w, h),
      a = lowCanvas(name + 'SoftA', w, h),
      b = lowCanvas(name + 'SoftB', w, h),
      src = mask,
      per = (r * LOW * k) / Math.sqrt(rounds || 1);
    for (var q = 0; q < (rounds || 1); q++) {
      var dst = q % 2 ? b : a;
      blurLow(src, tmp, dst, per);
      src = dst;
    }
    return src;
  }
  /* coneBlur: outside his focus cone the ground is blurred: the screen
     as drawn so far, shrunk by halves to an eighth and blurred once more,
     laid over it through a feathered mask of the ground outside his cone
     (less his own place, 2.5 m) that starts at the cone's edge and is full
     a feather (about 4 m) out. And it loses its colour (Ivan 2026-12-14:
     desaturates as it goes further out): grey from the cone's edge, full
     grey about six feathers (some 24 m) out. Past his sight (112 m) the
     same, from that arc outward (no dark band). */
  function drawBlindSoft() {
    var fr = coneFeatherPx(),
      M = fr * 4,
      w = Math.ceil((VW + 2 * M) * LOW),
      h = Math.ceil((VH + 2 * M) * LOW),
      soft = outsideCone('blind', w, h, M, fr, fr, 1),
      gw = Math.ceil(w / 2),
      gh = Math.ceil(h / 2),
      grey = DESATURATE ? outsideCone('grey', gw, gh, M, fr * 3, fr * 3, 2, 0.5) : null;
    var blurred = sceneLow('blind', w, h, M, 1.5, 1),
      bg = blurred.getContext('2d');
    if (grey) {
      // The blurred scene in grey (its saturation taken to nothing), laid over it through the wider mask.
      var gc = lowCanvas('greyLayer', w, h),
        gg = gc.getContext('2d');
      gg.drawImage(blurred, 0, 0);
      gg.globalCompositeOperation = 'saturation';
      gg.fillStyle = '#808080';
      gg.fillRect(0, 0, w, h);
      gg.globalCompositeOperation = 'destination-in';
      gg.drawImage(grey, 0, 0, gw, gh, 0, 0, w, h);
      gg.globalCompositeOperation = 'source-over';
      bg.drawImage(gc, 0, 0);
    }
    // Blur only, no tint (Ivan 2026-12-14): kept only where the soft mask is.
    bg.globalCompositeOperation = 'destination-in';
    if (CLOUD_EDGE && FOG_SHADE && SHADE_FOG) soft = cloudEdge('blind', soft, M, Math.min(fr, scale * 2));
    bg.drawImage(soft, 0, 0);
    bg.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(blurred, -M, -M, w / LOW, h / LOW);
    ctx.restore();
  }

  /* Outside his focus cone the ground is dark: he cannot look there
     without turning. Drawn over everything but his own place, so a friend
     he only hears behind him, or a man within 12 m out of the cone, shows
     dimmed (only men he knows of are drawn at all). */
  function drawBlind() {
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
  }
  /* beliefWarp (Ivan, 2026-12-13, via Kit 7681477043: the warp replaces the
     "?" markers, too arcadey). Each track he holds on a man he cannot see
     now flutters the ground where he believes him, slower and fainter as
     the belief ages over its BELIEF_LIFE, fainter still when he was only
     told or heard. A man he had made out first shows as his dim last-seen
     figure, which fades over GHOST_LIFE as the warp takes over. One phase
     per man (flutter): a man in sight this frame flutters only as spotted.
     At most WARP_MAX flutters a frame on his screen, the plainest first
     (reviewer 7680868737: each is a canvas copy and 12 clipped draws). */
  var BELIEF_LIFE = 30,
    GHOST_LIFE = 15,
    GHOST_ALPHA = 0.45,
    BELIEF_HZ = { seen: 0.6, other: 0.4 },
    BELIEF_W = { seen: 0.7, other: 0.45 },
    WARP_MAX = 6;
  function drawBeliefWarps(b, m, list) {
    var warps = [];
    for (var k = 0; k < list.length; k++) {
      var t = list[k],
        id = b.rt.ext[t.sub];
      if (t.source === 'seen' && t.age < 0.5 && m.visible.has(t.sub)) continue;
      if (memo.inSight[id] === memo.frame) continue; // drawn as a man this frame
      var life = Math.max(0, 1 - t.age / BELIEF_LIFE);
      if (!(life > 0)) continue;
      var kind = t.source === 'seen' ? 'seen' : 'other',
        ghost = kind === 'seen' ? memo.last[id] : null,
        g = ghost ? Math.max(0, 1 - t.age / GHOST_LIFE) : 0;
      if (g > 0) {
        var gp = xy(t.x, t.z);
        ctx.globalAlpha = GHOST_ALPHA * g;
        BraidSprites.draw(ctx, ghost, gp[0], gp[1], scale, false, ghost.seenT, 'body');
        ctx.globalAlpha = 1;
      }
      var fl = flutter(memo, id, t.x, t.z, BELIEF_HZ[kind] * (0.4 + 0.6 * life)),
        w = BELIEF_W[kind] * life * (1 - g),
        at = memo.flutterAt[id];
      if (!(w * fl >= 0.02)) continue;
      // Off his screen: it takes no place under WARP_MAX (reviewer 7681745189); its phase still runs.
      var sp = unbobbed(toScreen(at.x, at.z)),
        R = Math.max(14, 2.2 * scale);
      if (sp[0] < -R || sp[0] > VW + R || sp[1] < -R || sp[1] > VH + R) continue;
      warps.push({ at: at, w: w, fl: fl });
    }
    warps.sort(function (p, q) {
      return q.w * q.fl - p.w * p.fl;
    });
    for (var n = 0; n < warps.length && n < WARP_MAX; n++)
      drawSpotted(memo.tr, warps[n].at, warps[n].w, warps[n].fl);
  }
  /* What he believes beyond what he sees: each track he holds that is not
     a man in sight right now, as a red ring with a question mark, fading
     over its 30 s; told and heard ones dashed. Then the heads-up text:
     magazine, view reach, a compass needle pointing north. */
  function drawPlayerHud(b) {
    var m = fps.m,
      list = b.rt.beliefs(m.idx),
      warp = FOG_MEMORY && BELIEF_WARP && memo && memo.b === b;
    if (warp) drawBeliefWarps(b, m, list);
    for (var k = 0; !warp && k < list.length; k++) {
      var t = list[k];
      if (t.source === 'seen' && t.age < 0.5 && m.visible.has(t.sub)) continue;
      var a = Math.max(0.15, 1 - t.age / 30),
        // fogMemory: a man he saw and lost: a dim figure where he believes him, as he last saw him.
        ghost = FOG_MEMORY && memo && t.source === 'seen' ? memo.last[b.rt.ext[t.sub]] : null;
      if (ghost) {
        var gp = xy(t.x, t.z);
        ctx.globalAlpha = 0.45 * a;
        BraidSprites.draw(ctx, ghost, gp[0], gp[1], scale, false, ghost.seenT, 'body');
        ctx.globalAlpha = 1;
        continue;
      }
      ring(
        t.x,
        t.z,
        1.6,
        'rgba(255,120,105,' + (0.8 * a).toFixed(2) + ')',
        1.5,
        t.source === 'seen' ? null : [3, 3]
      );
    }
    ctx.save();
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (var q = 0; !warp && q < list.length; q++) {
      var tq = list[q];
      if (tq.source === 'seen' && tq.age < 0.5 && m.visible.has(tq.sub)) continue;
      var sp = toScreen(tq.x, tq.z);
      ctx.fillStyle = 'rgba(255,120,105,' + (0.85 * Math.max(0.15, 1 - tq.age / 30)).toFixed(2) + ')';
      ctx.fillText('?', sp[0], sp[1] + 4);
    }
    if (armed(m)) {
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = m.reload > 0 ? 'rgba(255,170,90,.95)' : 'rgba(240,200,110,.95)';
      ctx.fillText(
        m.reload > 0 ? 'reloading' : ammoOf(m) + ' / ' + magOf(m),
        fps.ax,
        fps.ay + 2.2 * scale + 16
      );
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(240,200,110,.85)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(
      'view ' + fps.ahead + ' m' + (state.playerView && state.playerView.long ? ' · steady' : ''),
      VW - 14,
      72
    );
    drawElevDial(b, m);
    // Compass: the needle points to north on the turned map.
    var cx = VW - 34,
      cy = 34,
      nr = fps.rot; // north (0, -1) turned by the view
    ctx.strokeStyle = 'rgba(240,200,110,.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,120,105,.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(nr) * 15, cy - Math.cos(nr) * 15);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240,200,110,.9)';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx + Math.sin(nr) * 26, cy - Math.cos(nr) * 26 + 4);
    ctx.restore();
  }
  /* The player's man (player mode): a gold ring; the line his rounds go
     down (his rifle: where his body faces, to 120 m while he steadies it
     with LT); a fainter line where the stick points while he turns to it;
     his magazine and reload; where a grenade would land. */
  function drawPlayer(b) {
    if (b !== state.a || b.rt.player < 0) return;
    var m = b.bodies[b.rt.ext[b.rt.player]],
      v = state.playerView;
    if (!m || !m.alive) return;
    // In the player view, the drawn (smoothed) place and facing: the bore points straight up.
    var px = fps ? fps.x : m.x,
      pz = fps ? fps.z : m.z;
    ring(px, pz, 2.2, 'rgba(240,200,110,.9)', 1.5);
    var bore = fps ? fps.face : m.heading || 0,
      reach = v && v.long ? 120 : 30,
      muzzle = xy(px + Math.sin(bore) * 1.2, pz + Math.cos(bore) * 1.2);
    if (armed(m))
      line(
        muzzle,
        xy(px + Math.sin(bore) * reach, pz + Math.cos(bore) * reach),
        v && v.long ? 'rgba(240,200,110,.8)' : 'rgba(240,200,110,.5)',
        1
      );
    if (v && v.aim != null && Math.abs(Math.atan2(Math.sin(v.aim - bore), Math.cos(v.aim - bore))) > 0.03)
      line(
        xy(px + Math.sin(v.aim) * 1.2, pz + Math.cos(v.aim) * 1.2),
        xy(px + Math.sin(v.aim) * 12, pz + Math.cos(v.aim) * 12),
        'rgba(240,200,110,.35)',
        1,
        [2, 3]
      );
    if (armed(m) && !fps) {
      var at = xy(m.x, m.z);
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = m.reload > 0 ? 'rgba(255,170,90,.95)' : 'rgba(240,200,110,.95)';
      ctx.fillText(
        m.reload > 0 ? 'reloading' : ammoOf(m) + ' / ' + magOf(m),
        at[0],
        at[1] + 2.2 * scale + 14
      );
    }
    if (v && v.grenade) {
      line(muzzle, xy(v.grenade.x, v.grenade.z), 'rgba(255,170,90,.55)', 1, [2, 4]);
      ring(v.grenade.x, v.grenade.z, 2, 'rgba(255,170,90,.9)', 1.5);
    }
  }

  /* playerHud: one DOM line under the top tab, rewritten only when its text changes. Only what the
     played man knows: his own weapon, rounds, grenades, stance, breath, health and bleeding, and his own
     contacts. Breath is his sprint stamina (world.js breathe): 'blown' at the run gesture's BLOWN, where a
     sprint drops to a run. */
  var hudEl = null,
    hudText = {},
    hudFull = {},
    hudShort = {},
    hudFit = false,
    HUD_MIN_PX = 9, // full words shrink to here, compact forms to HUD_TIGHT_PX, never below
    HUD_TIGHT_PX = 8;
  /* One line always, the clock and ammo never cut (Kit 7794988509: a 320 px phone clipped the clock). Only
     after a text change: the full words, stepped down to HUD_MIN_PX; still too long, the compact forms
     (gren 2 -> G2, stand -> st, breath 100 -> B100, ♥ 100 bleeding -> ♥100!, 3 seen -> ◉3) down to
     HUD_TIGHT_PX; still too long, the stance goes (his body shows it). Layout is read only here. */
  function hudFitLine() {
    if (!hudFit || hudEl.hidden) return;
    hudFit = false;
    var nodes = hudEl.querySelectorAll('[data-hud]'),
      fits = function () {
        return hudEl.scrollWidth <= hudEl.clientWidth + 1;
      },
      write = function (short) {
        for (var i = 0; i < nodes.length; i++) {
          var key = nodes[i].getAttribute('data-hud'),
            text = (short && hudShort[key]) || hudFull[key] || '';
          if (nodes[i].textContent !== text) nodes[i].textContent = text;
          nodes[i].hidden = !text;
        }
      },
      shrink = function (floor) {
        var px = parseFloat(getComputedStyle(hudEl).fontSize) || 11;
        while (!fits() && px > floor) {
          px = Math.max(floor, px - 0.5);
          hudEl.style.fontSize = px + 'px';
        }
      };
    hudEl.style.fontSize = '';
    write(false);
    shrink(HUD_MIN_PX);
    if (fits()) return;
    hudEl.style.fontSize = '';
    write(true);
    shrink(HUD_TIGHT_PX);
    if (fits()) return;
    var st = hudEl.querySelector('[data-hud="stance"]');
    if (st && !/warn/.test(st.className)) st.hidden = true;
  }
  function hudClock(t) {
    t = Math.max(0, Math.floor(t));
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }
  function hudSet(key, text, cls, short) {
    var node = hudEl.querySelector('[data-hud="' + key + '"]');
    if (!node) return;
    var k = text + '|' + (cls || '') + '|' + (short || '');
    if (hudText[key] === k) return;
    hudText[key] = k;
    hudFull[key] = text;
    hudShort[key] = text ? short || text : '';
    hudFit = true;
    node.className = cls || '';
  }
  /* A weapon's short name for the one-line HUD, so it fits a phone held upright ('M1 Garand' -> 'Garand').
     Names already short stay as they are. */
  var HUD_ARM = {
    'M1 Garand': 'Garand',
    'Thompson M1A1': 'Thompson',
    'Browning M1919A6': 'M1919',
    'M1 Carbine': 'Carbine',
    'Karabiner 98k': 'Kar98k',
    'Walther P38': 'P38',
    'M1-pattern rifle': 'rifle',
    'submachine gun': 'SMG',
    'light machine gun': 'LMG'
  };
  function hudArm(w) {
    var label = w && w.label ? String(w.label) : 'rifle';
    return HUD_ARM[label] || label;
  }
  function updateHud(b) {
    if (!hudEl) {
      hudEl = el('playerHud');
      if (!hudEl) return;
      document.documentElement.classList.add('hud-on');
      hudEl.hidden = false;
    }
    if (!b) return;
    // Desktop: just inside the map's bottom edge (the phone CSS places it itself).
    var top =
      viewport && !document.documentElement.classList.contains('mobile')
        ? viewport.offsetTop + viewport.offsetHeight - hudEl.offsetHeight - 6 + 'px'
        : '';
    if (hudEl.style.top !== top) {
      hudEl.style.top = top;
      hudEl.style.bottom = top ? 'auto' : '';
    }
    var played = b === state.a && b.rt.player >= 0 ? b.bodies[b.rt.ext[b.rt.player]] : null;
    hudSet('time', hudClock(b.time) + (b.ended ? ' ended' : ''));
    if (!played) {
      ['weapon', 'grenade', 'stance', 'breath', 'health'].forEach(function (k) {
        hudSet(k, '');
      });
      hudSet('fog', 'map view', 'dim');
      hudFitLine();
      return;
    }
    var v = state.playerView,
      nades = b.rt.f.grenades ? b.rt.f.grenades[played.idx] || 0 : 0,
      readied = !!(v && v.grenade);
    if (armed(played)) {
      var w = armOf(played),
        empty = played.reload > 0 || ammoOf(played) === 0;
      hudSet(
        'weapon',
        hudArm(w) + ' ' + (played.reload > 0 ? 'reload' : ammoOf(played) + '/' + magOf(played)),
        readied ? 'dim' : empty ? 'warn on' : 'on'
      );
    } else hudSet('weapon', 'unarmed', readied ? 'dim' : 'on');
    hudSet(
      'grenade',
      played.role === 4 && !nades ? '' : 'gren ' + nades,
      readied ? 'on' : 'dim',
      'G' + nades
    );
    var stance = !played.alive
      ? 'dead'
      : played.downed
        ? 'down'
        : played.stance === 'prone'
          ? 'prone'
          : played.stance === 'crouch'
            ? 'crouch'
            : 'stand';
    hudSet(
      'stance',
      stance,
      played.alive && !played.downed ? '' : 'warn',
      { stand: 'st', crouch: 'cr', prone: 'pr' }[stance] || stance
    );
    var hp = played.alive ? Math.max(0, Math.round((100 * played.hp) / (played.maxHp || 100))) : 0;
    var breath = played.stamina == null ? 1 : played.stamina,
      alert = played.alive && !played.downed;
    hudSet(
      'breath',
      !alert ? '' : breath <= 0.02 ? 'blown' : 'breath ' + Math.round(100 * breath),
      breath <= 0.02 ? 'warn' : breath < 0.35 ? 'warn dim' : '',
      breath <= 0.02 ? 'blown' : 'B' + Math.round(100 * breath)
    );
    var bleeding = played.alive && (played.bleedMinor || 0) + (played.bleedMajor || 0) > 0;
    hudSet(
      'health',
      '♥ ' + hp + (bleeding ? ' bleeding' : ''),
      hp < 40 || bleeding ? 'warn' : '',
      '♥' + hp + (bleeding ? '!' : '')
    );
    if (fps) {
      var contacts = b.rt.beliefs(played.idx).length;
      hudSet('fog', contacts + ' seen', '', '◉' + contacts);
    } else hudSet('fog', 'map view', 'dim');
    hudFitLine();
  }
  /* A man's arm for the displays: a protected medic's sidearm (the runtime's weapon and ammo stay null and 0 for
     him on purpose), else his weapon. */
  function armOf(m) {
    return m.sidearm ? m.sidearm.w : m.weapon;
  }
  function ammoOf(m) {
    return m.sidearm ? m.sidearm.ammo : m.ammo;
  }
  // Armed for the displays: anyone but a medic, and a medic with a sidearm.
  function armed(m) {
    return m.role !== 4 || !!m.sidearm;
  }
  // A man's magazine: his weapon's (world weapons), else the old rifle's 8.
  function magOf(m) {
    var w = armOf(m);
    return (w && w.magazine) || 8;
  }
  function roleName(m) {
    return m.role === 4
      ? m.sidearm
        ? 'medic (sidearm)'
        : 'medic (unarmed)'
      : ['rifleman', 'gunner', 'scout', 'sergeant'][m.role] || m.role;
  }
  function row(label, value, cls) {
    return (
      '<div class="row"><span>' +
      label +
      '</span><span class="' +
      (cls || '') +
      '">' +
      value +
      '</span></div>'
    );
  }
  function pct(v) {
    return Math.round((v || 0) * 100) + '%';
  }

  /* ---- the pre-mission brief: a general's committed plan (intention) ---- */
  var briefSide = 0,
    briefSeen = [0, 0],
    showTabFn = null;
  function clock(t) {
    var m = Math.floor(t / 60),
      sec = Math.floor(t - m * 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }
  function forceOf(b, side) {
    var rt = b.rt;
    for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 2 && rt.i.side[i] === side) return i;
    return -1;
  }
  function planWords(br) {
    var main = br.main;
    if (br.steps.length > 1) return 'Take ' + br.steps[0] + ' first, then ' + main + ', the main objective.';
    if (br.steps.length && br.steps[0] === main) return 'Take ' + main + ', the main objective, straight.';
    if (br.steps.length) return 'Hold ' + main + ' and take ' + br.steps[0] + '.';
    return 'Hold what we hold' + (br.held.length ? ' (' + br.held.join(', ') + ')' : '') + '.';
  }
  function triggerWords(br) {
    var w =
      br.trigger === 'onFirst'
        ? 'when the main effort is on ' + br.steps[0] + ', down to 60% or held up short of it'
        : br.trigger === 'now'
          ? 'now, to counterattack'
          : 'when the enemy is at an objective we hold';
    return w + ', or at 4:00';
  }
  function termWords(terms) {
    return terms
      .map(function (x) {
        if (x.obj == null)
          return x.time != null ? 'time ' + x.time : 'held +' + x.held + ', threat to it +' + x.threat;
        return (
          x.obj +
          ': value +' +
          x.value +
          ', way ' +
          x.travel +
          ', enemy ' +
          x.threat +
          (x.recon ? ', recon ' + x.recon.toFixed(2) : '') +
          (x.culminated ? ', culminated ' + x.culminated : '')
        );
      })
      .join(' · ');
  }
  // With simWorker the plans are in the worker, and so is the brief it sends (sim-worker.js briefsToSend).
  function briefOf(b, fi) {
    var T = b.tactics;
    return b.__briefs?.[fi] || (T && T.brief && fi >= 0 ? T.brief(b.rt, fi) : null);
  }
  function renderBrief(b) {
    var out = el('brief');
    if (!out) return;
    var fi = forceOf(b, briefSide),
      br = briefOf(b, fi);
    el('briefUs').classList.toggle('active', briefSide === 0);
    el('briefGe').classList.toggle('active', briefSide === 1);
    // A re-brief not yet read on the tab: the tab says so.
    if (br && el('tab-brief').classList.contains('active')) briefSeen[briefSide] = br.rev;
    el('briefTabBtn').textContent = br && br.rev > briefSeen[briefSide] ? 'Brief •' : 'Brief';
    if (!br) {
      out.innerHTML =
        '<span class="muted">No plan: this battle runs objective allocation only (intention off).</span>';
      el('briefPlans').innerHTML = '';
      el('briefLog').innerHTML = '';
      return;
    }
    var barrage = br.barrage,
      cls = br.side,
      groups = {
        'main effort': [],
        supporting: [],
        garrison: [],
        holding: [],
        observe: [],
        'pull back': [],
        'defend in place': [],
        reserve: []
      },
      other = Object.create(null);
    br.orders.forEach(function (o) {
      // Unrecognized missions still belong in the brief, including their squads.
      var role = o.role || 'Unassigned',
        list = Object.prototype.hasOwnProperty.call(groups, role)
          ? groups[role]
          : other[role] || (other[role] = []);
      list.push(o.squad + (o.objective && role !== 'main effort' ? ' (' + o.objective + ')' : ''));
    });
    var extra = Object.keys(other)
      .map(function (role) {
        var label = role.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return '<p><b>' + label + ':</b> ' + other[role].join(', ') + '.</p>';
      })
      .join('');
    var html =
      '<div class="brief"><p><b class="' +
      cls +
      '">' +
      br.side.toUpperCase() +
      ' general</b> · plan since ' +
      clock(br.committedAt) +
      ' (' +
      br.why +
      ')</p><p><b>Intent:</b> ' +
      planWords(br) +
      (br.steps.length > 1 ? ' Now on step ' + (Math.min(br.step, br.steps.length - 1) + 1) + ' of 2.' : '') +
      '</p><p><b>Main effort:</b> ' +
      (groups['main effort'].join(', ') || 'none yet') +
      (br.focus ? ' on ' + br.focus : '') +
      '.</p>' +
      (barrage
        ? (b.mortar ? '<p><b>Mortar support</b> · ' : '<p><b>Artillery</b> · ') +
          barrage.axis +
          ' · requested ' +
          clock(barrage.at) +
          (b.rt.t <= barrage.end
            ? ' · scheduled through ' + clock(barrage.end)
            : barrage.observedAt != null
              ? ' · report reviewed ' + clock(barrage.observedAt)
              : ' · awaiting a fresh report') +
          '.</p>'
        : '') +
      (groups.supporting.length
        ? '<p><b>Supporting:</b> ' + groups.supporting.join(', ') + ', where the allocation needs them.</p>'
        : '') +
      (groups.garrison.length
        ? '<p><b>Holding taken ground:</b> ' + groups.garrison.join(', ') + '.</p>'
        : '') +
      (groups.holding.length ? '<p><b>Holding ground:</b> ' + groups.holding.join(', ') + '.</p>' : '') +
      (groups.observe.length
        ? '<p><b>Observing:</b> ' + groups.observe.join(', ') + ', watching and reporting.</p>'
        : '') +
      (groups['pull back'].length
        ? '<p><b>Pulling back:</b> ' + groups['pull back'].join(', ') + ', bound by bound under cover.</p>'
        : '') +
      (groups['defend in place'].length
        ? '<p><b>Defending in place:</b> ' + groups['defend in place'].join(', ') + '.</p>'
        : '') +
      extra +
      '<p><b>Reserve:</b> ' +
      (!br.reserve
        ? 'none (fewer than four squads).'
        : !br.reserveAlive && !br.reserveOut
          ? br.reserve + ', lost before it was committed.'
          : br.reserveOut
            ? br.reserve + ' committed at ' + clock(br.reserveWhy.t) + ' (' + br.reserveWhy.why + ').'
            : br.reserve + ' by the HQ; it goes in ' + triggerWords(br) + '.') +
      '</p><p><b>Plans again if</b> ' +
      (br.steps.length
        ? 'the main effort culminates or is spent at ' +
          br.focus +
          ', the enemy there proves much stronger than believed, or an objective we hold is lost.'
        : 'an objective we hold is lost, or the enemy masses at another.') +
      '</p></div>';
    if (br.recon) {
      const r = br.recon;
      const axis = String(r.axis).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      html +=
        '<p><b>Air recon</b> · ' +
        axis +
        ' at ' +
        clock(r.observedAt) +
        ' · flag ' +
        r.owner +
        ' · activity ' +
        r.activity +
        ' · confidence ' +
        Math.ceil(r.confidence * 100) +
        '%</p>';
    }
    const review = br.courseChoice?.opportunity;
    if (review) {
      const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const delay = t => (t == null ? 'outside window' : '+' + t + 's');
      const rows = review.rows.map(row => {
        if (row.reason) return esc(row.axis) + ' · ' + esc(row.reason);
        const gain = row.sooner
          .map(r => r.price + ' points at ' + delay(r.via) + ' vs direct ' + delay(r.direct))
          .join(', ');
        return (
          esc(row.axis) +
          ' first · ' +
          (gain || 'no earlier funding') +
          ' · travel difference ' +
          row.extraTravel +
          's · exposure difference ' +
          row.extraExposure +
          's'
        );
      });
      html +=
        '<p><b>Opportunity review</b> · ' +
        review.points +
        ' points at decision · ' +
        review.held +
        ' believed held. Capture and retention odds pending calibration.</p><p>' +
        (review.reason ? esc(review.reason) : rows.join('<br>')) +
        '</p>' +
        '<p>Assumes capture after five clear seconds and no losses or spending for up to two minutes. ' +
        'Earlier funding does not authorize a purchase or change orders.</p>';
    }
    out.innerHTML = html;
    el('briefPlans').innerHTML =
      '<table><tr><th>plan</th><th>score</th><th>on his beliefs</th></tr>' +
      br.considered
        .map(function (p, k) {
          return (
            '<tr><td>' +
            (k === 0 ? '<b>' + p.id + '</b>' : p.id) +
            (p.kept ? ' (kept +0.15)' : '') +
            '</td><td>' +
            p.score.toFixed(2) +
            '</td><td>' +
            termWords(p.terms) +
            '</td></tr>'
          );
        })
        .join('') +
      '</table>';
    el('briefLog').innerHTML = br.history
      .slice()
      .reverse()
      .map(function (h) {
        return row(clock(h.t), h.why + ' → ' + h.id + (h.kept ? '' : ' (new plan)'));
      })
      .join('');
  }
  function objectiveText(s) {
    return s.objectives
      .map(function (o) {
        return o.id + '=' + o.owner;
      })
      .join(' · ');
  }

  var PANEL_IDLE = !/[?&]panelIdle=(0|false|off)(&|$)/i.test(location.search);
  function updatePanel(force) {
    var now = performance.now();
    if (!force && now - state.lastPanel < 200) return;
    state.lastPanel = now;
    var b = battle();
    if (!b) return;
    var s = b.summary(),
      m = b.metrics(),
      r = m.runtime,
      t = m.tactical,
      rates = m.rates;
    el('scenarioNote').textContent = scenario().note;
    el('badge').textContent =
      state.view +
      ' · ' +
      (state.view === 'A'
        ? DOCTRINES[el('doctrine').value].label
        : el('variant').selectedOptions[0].textContent) +
      ' · t=' +
      s.time.toFixed(1) +
      (s.ended ? ' · ' + s.winner.toUpperCase() : '');
    /* panelIdle (Ivan's iPhone, #1077): on a phone with the Panels drawer shut, the panels' HTML is not rebuilt
       five times a second. The shut drawer is still laid out, so each rebuild cost style and layout after the
       frame (hitchLog's `out`). It catches up within 200 ms of opening. ?panelIdle=0 rebuilds always. */
    if (
      !force &&
      PANEL_IDLE &&
      document.documentElement.classList.contains('mobile') &&
      !document.documentElement.classList.contains('open-right')
    )
      return;
    el('battle').innerHTML =
      row('time', s.time.toFixed(1) + ' / ' + (b.duration || 1200) + ' s') +
      row('US alive', '<span class="us">' + s.alive.us + '</span>') +
      row('GE alive', '<span class="ge">' + s.alive.ge + '</span>') +
      row(
        'kills',
        '<span class="us">' + s.kills.us + '</span> / <span class="ge">' + s.kills.ge + '</span>'
      ) +
      row('shots / hits', s.shots + ' / ' + s.hits + ' (' + s.accuracy + '%)') +
      row('grenades thrown / hits / kills', s.grenades + ' / ' + s.grenadeHits + ' / ' + s.grenadeKills) +
      row(
        'rifle hits: head / torso / arm / leg',
        s.hitsBy ? s.hitsBy.head + ' / ' + s.hitsBy.torso + ' / ' + s.hitsBy.arm + ' / ' + s.hitsBy.leg : '-'
      ) +
      row(
        'smoke grenades (medics screening a man down)',
        s.smokes + ' (' + ((s.care && s.care.screens) || 0) + ')'
      ) +
      (s.care
        ? row(
            'down now (wounded, out of the fight)',
            '<span class="us">' + s.down.us + '</span> / <span class="ge">' + s.down.ge + '</span>'
          ) +
          row(
            'went down / died of wounds',
            s.care.downed.us + s.care.downed.ge + ' / ' + (s.care.diedOfWounds.us + s.care.diedOfWounds.ge)
          ) +
          row(
            'saved by medics US / GE',
            '<span class="us">' +
              s.care.saved.us +
              '</span> / <span class="ge">' +
              s.care.saved.ge +
              '</span>'
          ) +
          (s.care.returned
            ? row(
                'dressed and back in the fight US / GE',
                '<span class="us">' +
                  s.care.returned.us +
                  '</span> / <span class="ge">' +
                  s.care.returned.ge +
                  '</span>'
              )
            : '') +
          row('wounds dressed / men dragged to cover', s.care.treated + ' / ' + s.care.drags) +
          row(
            'patched up on their feet / medics self-aid',
            (s.care.patched || 0) + ' / ' + (s.care.selfAid || 0)
          )
        : '') +
      (s.estimate
        ? row(
            'running estimate: repositions / squad replans / culminated',
            s.estimate.displacements + ' / ' + s.estimate.replans + ' / ' + s.estimate.culminations
          )
        : '') +
      row('objectives', objectiveText(s)) +
      row('captures', s.captures.length);
    el('tactical').innerHTML =
      row('first contact', t.firstContactAt == null ? '—' : t.firstContactAt.toFixed(1) + ' s') +
      row('exposed in contact', pct(rates.exposedInContact), rates.exposedInContact > 0.55 ? 'bad' : 'good') +
      row('sheltered in contact', pct(rates.shelteredInContact)) +
      row('suppressed in contact', pct(rates.suppressedInContact)) +
      row('moving in contact', pct(rates.movingInContact)) +
      row('cover action share', pct(rates.coverActionShare)) +
      row('cover selections', r.coverSelections) +
      row('bounds started / done', r.boundsStarted + ' / ' + r.boundsCompleted) +
      row('withdrawals / isolations', r.withdrawals + ' / ' + r.isolations);
    el('cognition').innerHTML =
      row('thinks / switches', s.runtime.thinks + ' / ' + s.runtime.switches) +
      row('messages / reports', s.runtime.messages + ' / ' + r.reports) +
      row('force orders issued / delivered', r.forceOrders + ' / ' + r.forceOrdersDelivered) +
      row('squad tasks issued / delivered', r.tasksIssued + ' / ' + r.tasksDelivered) +
      row('order latency mean / max', rates.orderLatencyMean + ' / ' + r.orderLatencyMax.toFixed(2) + ' s') +
      row('cover queries', s.runtime.coverQueries) +
      row('seen deaths', r.seenDeaths);

    var selected = state.selected;
    var idx = selected ? b.rt.idOf(selected) : -1;
    // Tells the runtime whose decisions to record. Recording never changes one.
    if (b.rt.inspect !== idx) simCall(b, 'inspect', [idx]);
    b.rt.inspect = idx;
    if (idx >= 0) {
      var ex = b.rt.explain(idx),
        snap = b.rt.snapshot(idx),
        it = b.rt.intent(idx);
      if (idx === b.rt.player && b.bodies[selected]) {
        // The player's man decides nothing himself: say who he is and what he has.
        var pm = b.bodies[selected],
          ph = '';
        ph += row('id', selected + ' · soldier');
        ph += row('control', 'yours (player mode) · View hands him back', 'good');
        ph += row('role', roleName(pm));
        ph += row('hp', pm.hp.toFixed(0) + ' of ' + (pm.maxHp || 100));
        if (pm.bleedMinor + pm.bleedMajor > 0)
          ph += row('bleeding', (pm.bleedMinor + pm.bleedMajor).toFixed(2) + ' hp/s', 'bad');
        ph += row(
          'ammo / grenades / smoke',
          ammoOf(pm) + ' / ' + b.rt.f.grenades[idx] + ' / ' + b.rt.f.smokes[idx]
        );
        ph += row('stance / stamina', pm.stance + ' / ' + pct(pm.stamina));
        ph += row('stress', b.rt.f.stress[idx].toFixed(2));
        el('selected').innerHTML = ph;
        el('candidates').innerHTML = '';
      } else if (ex) {
        var html = '';
        html += row('id', ex.id + ' · ' + ex.kind);
        var nowAct = b.rt.actionName[idx];
        html += row(
          'action',
          nowAct === 'down' || nowAct === 'dead'
            ? nowAct
            : ex.action + (ex.commitmentLeft ? ' · commit ' + ex.commitmentLeft + 's' : '')
        );
        html += row('contact / pressure', ex.contact + ' / ' + ex.pressure);
        html += row('strength / morale', ex.strength + ' / ' + ex.morale);
        html += row('stress / friends', ex.stress + ' / ' + ex.friends);
        html += '<div class="bar"><i style="width:' + Math.round(ex.stress * 100) + '%"></i></div>';
        if (ex.threat)
          html += row(
            'threat',
            ex.threat.source +
              ' #' +
              ex.threat.sub +
              ' · ' +
              ex.threat.distance +
              'm · c=' +
              ex.threat.confidence +
              ' · ' +
              ex.threat.age +
              's'
          );
        else html += row('threat', 'none');
        if (ex.order)
          html += row(
            'order',
            (ex.order.objectiveId || 'point') +
              ' · ' +
              ex.order.posture +
              ' · r=' +
              Math.round(ex.order.r || 0)
          );
        if (ex.task)
          html += row(
            'task',
            ['hold', 'advance', 'bound', 'support', 'withdraw', 'regroup', 'scout'][ex.task.roleCode] +
              ' · ' +
              ex.task.posture
          );
        html += row(
          'running estimate',
          ex.estimate || 'effective',
          ex.estimate && ex.estimate !== 'effective' ? 'bad' : ''
        );
        if (ex.kind === 'soldier') {
          var cb = b.bodies[selected];
          if (cb && cb.role === 4) html += row('role', roleName(cb));
          if (cb && cb.downed)
            html += row(
              'condition',
              cb.stabilized
                ? 'down, dressed: out of the fight'
                : 'down, bleeding: ' + cb.hp.toFixed(0) + ' hp left',
              cb.stabilized ? '' : 'bad'
            );
          else if (cb && cb.bleedMinor + cb.bleedMajor > 0)
            html += row('bleeding', (cb.bleedMinor + cb.bleedMajor).toFixed(2) + ' hp/s', 'bad');
          if (ex.casualty)
            html += row(
              'casualty',
              '#' +
                ex.casualty.sub +
                (ex.casualty.downed ? ' down' : ' wounded') +
                ' · ' +
                ex.casualty.distance +
                ' m'
            );
          html += row('hp / ammo', cb.hp.toFixed(0) + ' of ' + (cb.maxHp || 100) + ' / ' + ammoOf(cb));
          /* His build (variety): pace, sprint, aim, nerve and reaction as
             multipliers of the average man, and his drawn size. */
          if (cb.traits || cb.speedMul !== 1)
            html += row(
              'build',
              'pace ×' +
                cb.speedMul.toFixed(2) +
                ' · sprint ×' +
                cb.dashMul.toFixed(2) +
                ' · aim ×' +
                cb.aimMul.toFixed(2) +
                ' · nerve ×' +
                b.rt.f.nerve[idx].toFixed(2) +
                ' · reaction ×' +
                b.rt.f.react[idx].toFixed(2) +
                ' · size ×' +
                (cb.build || 1).toFixed(2)
            );
          html += row('grenades', b.rt.f.grenades[idx]);
          html += row('smoke', b.rt.f.smokes[idx]);
          var wb = b.bodies[selected];
          var wounds = (wb.armHits ? wb.armHits + ' arm ' : '') + (wb.legHits ? wb.legHits + ' leg' : '');
          html += row('wounds', wounds || (wb.hp < 100 ? 'torso' : 'none'));
          var feat = b.terrain.featureAt(b.bodies[selected].x, b.bodies[selected].z);
          html += row('terrain', feat ? feat.type : 'open ground');
          html += row(
            'intent',
            (it.move ? it.mode + ' → ' + it.x.toFixed(0) + ',' + it.z.toFixed(0) : 'hold') + ' · ' + it.stance
          );
          html += row(
            'weapon',
            (armOf(wb) ? armOf(wb).label + ' ' + ammoOf(wb) + '/' + armOf(wb).magazine + ' · ' : '') +
              (it.fire ? (it.fire === 1 ? 'aimed #' + b.rt.idOf(it.target) : 'suppression') : 'hold')
          );
          var bs = snap.beliefs;
          for (var q = 0; q < bs.length; q++)
            html += row(bs[q].source + ' #' + bs[q].sub, bs[q].x + ',' + bs[q].z + ' c=' + bs[q].confidence);
        } else if (ex.kind === 'squad') {
          html += row('token', b.rt.i.token[idx] + ' · moving team ' + b.rt.i.boundTeam[idx]);
          html += row(
            'leaderless until',
            b.rt.f.leaderlessUntil[idx] ? b.rt.f.leaderlessUntil[idx].toFixed(1) : '—'
          );
        }
        el('selected').innerHTML = html;
        var rows = ex.candidates
          .slice(0, 9)
          .map(function (c) {
            return (
              '<tr class="' +
              (c.current ? 'current' : c.eligible ? '' : 'ineligible') +
              '"><td>' +
              c.id +
              (c.current ? ' ◀' : '') +
              '</td><td>' +
              c.score.toFixed(2) +
              '</td><td>' +
              (c.why || '') +
              '</td></tr>'
            );
          })
          .join('');
        el('candidates').innerHTML =
          '<table><tr><th>action</th><th>score</th><th>reason</th></tr>' + rows + '</table>';
      } else if (b.bodies[selected] && (b.bodies[selected].downed || !b.bodies[selected].alive)) {
        /* A man down (or dead) makes no more decisions, so there is none to
           show: say what he is instead of "waiting". */
        var dm = b.bodies[selected],
          dh = '';
        dh += row('id', selected + ' · soldier');
        if (!dm.alive) dh += row('state', 'dead', 'bad');
        else {
          dh += row(
            'state',
            dm.stabilized ? 'down, dressed: out of the fight' : 'down: wounded, out of the fight',
            dm.stabilized ? '' : 'bad'
          );
          dh += row('hp', dm.hp.toFixed(0));
          if (!dm.stabilized)
            dh += row('bleeding', ((dm.bleedMinor || 0) + (dm.bleedMajor || 0)).toFixed(2) + ' hp/s', 'bad');
          dh += row('down for', (b.time - (dm.downedAt || b.time)).toFixed(0) + ' s');
          var medic = null;
          for (var mq = 0; mq < b.rt.n; mq++)
            if (
              b.rt.i.alive[mq] &&
              b.rt.i.casSub[mq] === dm.idx &&
              b.bodies[b.rt.ext[mq]] &&
              b.bodies[b.rt.ext[mq]].role === 4
            )
              medic = b.rt.ext[mq];
          dh += row('helper', dm.helper || '—');
          dh += row(
            'medic coming',
            medic || (dm.medicBy && b.time - (dm.medicAt || 0) < 2 ? dm.medicBy : '—')
          );
        }
        el('selected').innerHTML = dh;
        el('candidates').innerHTML = '';
      } else {
        // Recorded at his next decision (within a second or so).
        el('selected').textContent = selected + ': waiting for his next decision.';
        el('candidates').innerHTML = '';
      }
    } else {
      el('selected').textContent = selected ? selected + ' is gone.' : 'Click a soldier or squad.';
      el('candidates').innerHTML = '';
    }

    renderBrief(b);

    var tr = b.rt.traces.slice(-60).reverse();
    el('trace').innerHTML = tr
      .map(function (r) {
        return (
          '<div class="row"><span>' +
          r.t +
          ' ' +
          r.id +
          '</span><span>' +
          r.action +
          (r.why ? ' · ' + r.why : '') +
          '</span></div>'
        );
      })
      .join('');
    el('captures').innerHTML = s.captures.length
      ? s.captures
          .map(function (c) {
            return row(c.t + 's', c.id + ' → ' + c.owner);
          })
          .join('')
      : '<span class="muted">none yet</span>';

    if (state.b) {
      var sa = state.a.summary(),
        sb = state.b.summary();
      var ma = state.a.metrics(),
        mb = state.b.metrics();
      function cmp(label, a, b) {
        return '<tr><td>' + label + '</td><td>' + a + '</td><td>' + b + '</td></tr>';
      }
      el('compareResults').innerHTML =
        '<div class="note">A = ' +
        DOCTRINES[el('doctrine').value].label +
        ' · B = ' +
        el('variant').selectedOptions[0].textContent +
        '</div>' +
        '<table><tr><th>metric</th><th>A</th><th>B</th></tr>' +
        cmp('alive US', sa.alive.us, sb.alive.us) +
        cmp('alive GE', sa.alive.ge, sb.alive.ge) +
        cmp('kills US/GE', sa.kills.us + '/' + sa.kills.ge, sb.kills.us + '/' + sb.kills.ge) +
        cmp(
          'saved by medics',
          sa.care ? sa.care.saved.us + sa.care.saved.ge : 0,
          sb.care ? sb.care.saved.us + sb.care.saved.ge : 0
        ) +
        cmp(
          'back in the fight',
          sa.care && sa.care.returned ? sa.care.returned.us + sa.care.returned.ge : 0,
          sb.care && sb.care.returned ? sb.care.returned.us + sb.care.returned.ge : 0
        ) +
        cmp(
          'died of wounds',
          sa.care ? sa.care.diedOfWounds.us + sa.care.diedOfWounds.ge : 0,
          sb.care ? sb.care.diedOfWounds.us + sb.care.diedOfWounds.ge : 0
        ) +
        cmp(
          'repositions / culminated',
          sa.estimate.displacements + ' / ' + sa.estimate.culminations,
          sb.estimate.displacements + ' / ' + sb.estimate.culminations
        ) +
        cmp('grenades', sa.grenades, sb.grenades) +
        cmp('smoke', sa.smokes, sb.smokes) +
        cmp(
          'first contact',
          (ma.tactical.firstContactAt || 0).toFixed(1),
          (mb.tactical.firstContactAt || 0).toFixed(1)
        ) +
        cmp('exposed in contact', pct(ma.rates.exposedInContact), pct(mb.rates.exposedInContact)) +
        cmp('sheltered in contact', pct(ma.rates.shelteredInContact), pct(mb.rates.shelteredInContact)) +
        cmp('suppressed in contact', pct(ma.rates.suppressedInContact), pct(mb.rates.suppressedInContact)) +
        cmp('bounds started', ma.runtime.boundsStarted, mb.runtime.boundsStarted) +
        cmp('bounds completed', ma.runtime.boundsCompleted, mb.runtime.boundsCompleted) +
        cmp('cover selections', ma.runtime.coverSelections, mb.runtime.coverSelections) +
        cmp('withdrawals', ma.runtime.withdrawals, mb.runtime.withdrawals) +
        cmp('order latency mean', ma.rates.orderLatencyMean, mb.rates.orderLatencyMean) +
        cmp('messages', sa.runtime.messages, sb.runtime.messages) +
        cmp('thinks', sa.runtime.thinks, sb.runtime.thinks) +
        '</table>';
    }
  }

  canvas.addEventListener('click', function (ev) {
    if (performance.now() < suppressClick) return;
    // In play on the desktop a click takes the mouse or fires; on the phone a tap still picks.
    if (state.playerSession && !document.documentElement.classList.contains('mobile')) return;
    var rect = canvas.getBoundingClientRect();
    selectAt(ev.clientX - rect.left, ev.clientY - rect.top);
  });
  /* Select the soldier (or failing that the squad) nearest a point on the
     screen, within 22 px. Taps, clicks and the controller's A use it. */
  function selectAt(sx, sy) {
    var b = battle();
    if (!b) return null;
    // His man is down (the dark screen): nobody to pick.
    if (PLAYER_CAM && state.playerSession && !fps && b === state.a) return null;
    var wp = toWorld(sx, sy),
      x = wp.x,
      z = wp.z;
    var best = null,
      bd = Math.max(1.5, 22 / cam.ppm),
      // In the player view only the men on his screen can be picked.
      onScreen = fps && b === fps.b ? fps.drawn : null;
    for (var k = 0; k < b.order.length; k++) {
      var body = b.bodies[b.order[k]];
      if (!body.alive) continue;
      if (onScreen && onScreen.indexOf(body.id) < 0) continue;
      var d = Math.hypot(body.x - x, body.z - z);
      if (d < bd) {
        bd = d;
        best = body.id;
      }
    }
    if (!best && !onScreen) {
      bd = Math.max(3, 22 / cam.ppm);
      for (var s = 0; s < b.rt.n; s++) {
        if (b.rt.i.kind[s] !== Braid.KIND.SQUAD || !b.rt.i.alive[s]) continue;
        var d2 = Math.hypot(b.rt.f.x[s] - x, b.rt.f.z[s] - z);
        if (d2 < bd) {
          bd = d2;
          best = b.rt.ext[s];
        }
      }
    }
    state.selected = best;
    updatePanel(true);
    return best;
  }

  el('run').addEventListener('click', function () {
    state.running = !state.running;
    el('run').textContent = state.running ? 'Pause' : 'Run';
  });
  el('pause').addEventListener('click', function () {
    state.running = false;
    el('run').textContent = 'Run';
  });
  el('step').addEventListener('click', function () {
    state.running = false;
    el('run').textContent = 'Run';
    state.a.step();
    if (state.b) state.b.step();
    updatePanel(true);
  });
  el('reset').addEventListener('click', reset);
  el('scenario').addEventListener('change', reset);
  el('doctrine').addEventListener('change', reset);
  el('compare').addEventListener('click', function () {
    if (state.b) {
      state.b = null;
      state.view = 'A';
      el('compare').textContent = 'A/B compare';
      updatePanel(true);
      return;
    }
    endDropView();
    state.a = makeBattle('A', true);
    state.b = makeBattle('B', true);
    state.view = 'A';
    state.selected = null;
    state.accumulator = 0;
    state.running = true;
    el('run').textContent = 'Pause';
    el('compare').textContent = 'Stop A/B';
    el('compareNote').textContent =
      'Both battles now run on the same seed and scenario. Switch views with View A / View B; the table stays paired.';
    updatePanel(true);
  });
  el('viewA').addEventListener('click', function () {
    state.view = 'A';
    updatePanel(true);
  });
  el('viewB').addEventListener('click', function () {
    if (state.b) {
      state.view = 'B';
      updatePanel(true);
    }
  });
  el('speed').addEventListener('change', function () {
    state.speed = +el('speed').value;
  });
  el('export').addEventListener('click', function () {
    var payload = {
      experiment: 'BRAID',
      version: Braid.version,
      scenario: el('scenario').value,
      seed: seed(),
      doctrine: DOCTRINES[el('doctrine').value].label,
      variant: el('variant').value,
      a: { summary: state.a.summary(), metrics: state.a.metrics() },
      b: state.b ? { summary: state.b.summary(), metrics: state.b.metrics() } : null
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'braid-' + el('scenario').value + '-seed' + seed() + '.json';
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 1000);
  });
  el('briefUs').addEventListener('click', function () {
    briefSide = 0;
    updatePanel(true);
  });
  el('briefGe').addEventListener('click', function () {
    briefSide = 1;
    updatePanel(true);
  });
  var tabs = document.querySelectorAll('.tabs button');
  function showTab(name) {
    for (var j = 0; j < tabs.length; j++)
      tabs[j].classList.toggle('active', tabs[j].getAttribute('data-tab') === name);
    var sections = document.querySelectorAll('.tab');
    for (var k = 0; k < sections.length; k++)
      sections[k].classList.toggle('active', sections[k].id === 'tab-' + name);
  }
  showTabFn = showTab;
  for (var i = 0; i < tabs.length; i++) {
    tabs[i].addEventListener('click', function () {
      showTab(this.getAttribute('data-tab'));
      updatePanel(true);
    });
  }

  /* frameGuard (reviewer on #1073 after Ivan's phone freeze; #1075's logging): whatever a frame throws, the next
     frame is still asked for, and the error is logged (the first, then every 120th), so one drawing bug cannot
     stop the Lab for good. ?frameGuard=0: a throw ends the loop, as before. */
  var FRAME_GUARD = !/[?&]frameGuard=(0|false|off)(&|$)/i.test(location.search),
    frameErrors = 0,
    skipping = false, // skipTo: no frame is drawn while the sim runs ahead (Kit's full lag test, 7894434837)
    skipBeat = 0; // worker skip: when its last progress note came; 3 s of silence (a dead worker) brings frames back
  function frame(now) {
    if (skipping && (!skipBeat || now - skipBeat < 3000)) {
      requestAnimationFrame(frame);
      return;
    }
    skipping = false;
    if (!FRAME_GUARD) {
      frameBody(now);
      requestAnimationFrame(frame);
      return;
    }
    try {
      frameBody(now);
    } catch (err) {
      if (frameErrors++ % 120 === 0 && typeof console !== 'undefined')
        console.error('frame failed (' + frameErrors + '), the loop goes on:', err);
    } finally {
      requestAnimationFrame(frame);
    }
  }
  /* hitchLog (Ivan's phone, #1073 7878700513): ?hitchLog=1 notes every frame that came more than HITCH_MS after
     the last, with what that frame did: men who died, canvas uploads to the GPU (bake tiles among them), KTX2
     sheets that finished loading this frame or the one before (they upload on their first draw), marks or men
     baked, sim and draw ms. A box in the corner counts slow frames by cause, so a phone needs no console;
     window.braidHitches() gives the list. */
  var HITCH_LOG = /[?&]hitchLog=(1|true|on)(&|$)/i.test(location.search),
    HITCH_MS = 40,
    hitch = HITCH_LOG
      ? { list: [], last: 0, prev: null, dead: 0, ktxAt: -9, n: 0, box: null, shownAt: 0 }
      : null;
  /* hitchLog phases (hitchMark): a frame's draw time split by what it was drawing (setup, ground, scenery, marks, over,
     effects, lists, crops+shadows, dead, live, roofs, rest; under Pixi also begin and submit, the render call
     whose GPU wait is the gpu figure). A slow frame notes its two longest. */
  var hitchPh = null;
  function hitchMark(name) {
    if (!hitchPh) return;
    var t = performance.now();
    hitchPh[name] = (hitchPh[name] || 0) + t - hitchPh.at;
    hitchPh.at = t;
  }
  function hitchTop() {
    var a = [];
    for (var k in hitchPh) if (k !== 'at' && hitchPh[k] >= 1) a.push([k, hitchPh[k]]);
    a.sort(function (p, q) {
      return q[1] - p[1];
    });
    return a
      .slice(0, 2)
      .map(function (e) {
        return e[0] + ' ' + e[1].toFixed(0);
      })
      .join(', ');
  }
  /* hitchLog memory line (Ivan's phone, #1077: a long battle ended in a white page): what the GPU layer holds,
     so a phone run shows whether it grows. Sheets are KTX2 death and pose sheets; canvases are ground tiles and
     other plain textures; ramps are gradient textures kept (out of their cap). */
  function hitchMem() {
    if (typeof BraidGL === 'undefined' || !BraidGL.stats) return '';
    var g = BraidGL.stats(false);
    if (!g || !g.ktx2) return '';
    return (
      '\nmem: sheets ' +
      g.ktx2.MB +
      ' MB (page copies freed ' +
      (g.ktx2.pageCopiesFreed || 0) +
      ', let go ' +
      (g.ktx2.evicted || 0) +
      ' of budget ' +
      (g.ktx2.budgetMB || 0) +
      ' MB) · canvases ' +
      g.plain.MB +
      ' MB (' +
      g.plain.live +
      ') · ramps ' +
      g.gradientsKept +
      '/' +
      g.gradientsKeep
    );
  }
  function deadCount(b) {
    var n = 0;
    for (var id in b.bodies) if (!b.bodies[id].alive) n++;
    return n;
  }
  function hitchNote(now, simMs, drawMs) {
    var b = battle(),
      c = typeof BraidGL !== 'undefined' && BraidGL.counts ? BraidGL.counts() : [0, 0],
      d = b ? deadCount(b) : 0,
      p = hitch.prev;
    hitch.n++;
    if (p && c[1] !== p.c[1]) hitch.ktxAt = hitch.n;
    if (p && hitch.last) {
      var gap = now - hitch.last;
      hitch.frames = (hitch.frames || 0) + 1;
      hitch.sumGap = (hitch.sumGap || 0) + gap;
      hitch.sumGpu = (hitch.sumGpu || 0) + (c[2] || 0);
      hitch.sumCpu = (hitch.sumCpu || 0) + simMs + drawMs;
      if (gap > HITCH_MS)
        hitch.list.push({
          at: b ? +b.time.toFixed(1) : 0,
          ms: Math.round(gap),
          deaths: Math.max(0, d - hitch.dead),
          uploads: c[0] - p.c[0],
          ktx: hitch.n - hitch.ktxAt <= 1,
          baked: bakeCount - p.baked,
          tiles: bakeTileUps - p.tiles,
          sim: +simMs.toFixed(1),
          gpu: +(c[2] || 0).toFixed(1),
          draw: +drawMs.toFixed(1),
          top: hitchPh ? hitchTop() : '',
          out: Math.max(0, Math.round(gap - simMs - drawMs)) // time between frames spent outside sim and draw
        });
      if (hitch.list.length > 400) hitch.list.shift();
    }
    hitchPh = null;
    hitch.last = now;
    hitch.dead = d;
    hitch.prev = { c: c, baked: bakeCount, tiles: bakeTileUps };
    if (now - hitch.shownAt > 500) {
      hitch.shownAt = now;
      if (!hitch.box) {
        hitch.box = document.createElement('div');
        hitch.box.style.cssText =
          'position:fixed;left:6px;top:6px;z-index:99;font:11px/1.35 monospace;color:#fff;background:rgba(0,0,0,.65);' +
          'padding:4px 6px;pointer-events:none;white-space:pre';
        document.body.appendChild(hitch.box);
      }
      var L = hitch.list,
        k = { deaths: 0, uploads: 0, tiles: 0, ktx: 0, baked: 0, sim: 0, gpu: 0, none: 0 };
      L.forEach(function (h) {
        var any = false;
        if (h.deaths) {
          k.deaths++;
          any = true;
        }
        if (h.uploads) k.uploads++; // canvases redrawn every frame upload too: a count, not a cause
        if (h.tiles) {
          k.tiles++;
          any = true;
        }
        if (h.ktx) {
          k.ktx++;
          any = true;
        }
        if (h.baked) {
          k.baked++;
          any = true;
        }
        if (h.gpu > 25) {
          k.gpu++;
          any = true;
        }
        if (h.sim > 8) {
          k.sim++;
          any = true;
        }
        if (!any) k.none++;
      });
      hitch.box.textContent =
        'all frames: avg ' +
        (hitch.frames ? hitch.sumGap / hitch.frames : 0).toFixed(1) +
        ' ms · gpu ' +
        (hitch.frames ? hitch.sumGpu / hitch.frames : 0).toFixed(1) +
        ' · sim+draw ' +
        (hitch.frames ? hitch.sumCpu / hitch.frames : 0).toFixed(1) +
        '\n' +
        'slow frames (>' +
        HITCH_MS +
        ' ms): ' +
        L.length +
        '\n' +
        'with a death ' +
        k.deaths +
        ' · bake tile up ' +
        k.tiles +
        ' · sheet loaded ' +
        k.ktx +
        '\n' +
        'baked ' +
        k.baked +
        ' · sim >8 ms ' +
        k.sim +
        ' · GPU >25 ms ' +
        k.gpu +
        ' · none of these ' +
        k.none +
        ' · any upload ' +
        k.uploads +
        hitchMem() +
        L.slice(-3)
          .map(function (h) {
            return (
              '\n' +
              h.at +
              's ' +
              h.ms +
              'ms d' +
              h.deaths +
              ' up' +
              h.uploads +
              ' tile' +
              h.tiles +
              (h.ktx ? ' ktx' : '') +
              ' bk' +
              h.baked +
              ' gpu' +
              h.gpu +
              ' sim' +
              h.sim +
              ' draw' +
              h.draw +
              (h.top ? ' (' + h.top + ')' : '') +
              ' out' +
              h.out
            );
          })
          .join('');
    }
  }
  if (HITCH_LOG && typeof window !== 'undefined')
    window.braidHitches = function () {
      return hitch.list.slice();
    };
  /* preloadBar (Ivan 2026-12-20, after the #1073 hitches): before a battle runs, the death sheets of the roles
     and sides in it are loaded and, under Pixi, put on the GPU, most likely first, with a bar; the battle clock
     waits for it (at most PRELOAD_MAX_MS). It stops at a memory cap: Pixi keeps each compressed sheet's data in
     page memory after the upload too, so a sheet counts twice (GPU + page). The first version loaded every
     role's core poses and deaths (354 sheets, ~0.5 GB counted twice on a phone) and Ivan's iPhone reloaded.
     ?preloadMB=N sets the cap (64 on a touch screen, 512 otherwise); ?preload=core adds the core poses,
     ?preload=all every clip (both still capped); ?preload=0: sheets load at first draw, as before. */
  var PRELOAD_Q = (location.search.match(/[?&]preload=([^&]*)/i) || [])[1] || '',
    PRELOAD_MB_Q = Number((location.search.match(/[?&]preloadMB=(\d+)/i) || [])[1]),
    PRELOAD_CAP =
      (PRELOAD_MB_Q > 0
        ? PRELOAD_MB_Q
        : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
          ? 64
          : 512) * 1048576,
    PRELOAD_MAX_MS = 60000,
    preload =
      !/^(0|false|off)$/i.test(PRELOAD_Q) &&
      typeof BraidAtlas !== 'undefined' &&
      BraidAtlas.on &&
      BraidAtlas.warmList
        ? { list: null, next: 0, busy: 0, done: 0, failed: 0, bytes: 0, finished: false, box: null, t0: 0 }
        : null;
  function preloadOne(im) {
    preload.busy++;
    function end(ok, bytes) {
      preload.busy--;
      if (ok) {
        preload.done++;
        preload.bytes += bytes || 0;
      } else preload.failed++;
    }
    if (im.__glSheet && typeof BraidGL !== 'undefined' && BraidGL.warm)
      BraidGL.warm(im, function (ok, bytes, format) {
        if (format) preload.format = format; // the texture format this device uploads (an RGBA one: uncompressed)
        end(ok, 2 * (bytes || 0)); // on the GPU, and Pixi's copy in page memory
      });
    else if (im.decode)
      im.decode().then(
        function () {
          preload.format = 'rgba8 (Canvas2D)';
          end(true, (im.naturalWidth || 0) * (im.naturalHeight || 0) * 4);
        },
        function () {
          end(false);
        }
      );
    else end(!!im.complete, 0);
  }
  function preloadTick(now) {
    var p = preload;
    if (!p.t0) p.t0 = now;
    var b = battle();
    if (!p.list && b) {
      // Men per role and side in this battle (atlas.js bookOf: role 0 rifleman, 1 gunner, 2 scout, 3 sergeant, 4 medic).
      var BOOK = ['rifleman', 'gunner', 'scout', 'sergeant', 'medic'],
        SIDE = ['us', 'ge'],
        want = {};
      for (var id in b.bodies) {
        var m = b.bodies[id],
          key = (BOOK[m.role] || 'rifleman') + '/' + SIDE[m.side];
        want[key] = (want[key] || 0) + 1;
      }
      p.list = BraidAtlas.warmList({
        want: want,
        all: /^all$/i.test(PRELOAD_Q),
        core: /^core$/i.test(PRELOAD_Q)
      });
    }
    /* The cap holds with sheets in flight (Kit, #1074 7879341136: four in flight overshot it): a new load starts
       only while what is in, plus the sheets on their way and this one at the average size so far, stays under
       it. The first sheet goes alone, to learn that size. Past the cap the rest load at first draw. */
    if (p.list)
      while (p.busy < 4 && p.next < p.list.length) {
        var est = p.done ? p.bytes / p.done : 0;
        if (p.busy && (!est || p.bytes + (p.busy + 1) * est > PRELOAD_CAP)) break;
        if (!p.busy && p.done && p.bytes + est > PRELOAD_CAP) {
          p.next = p.list.length;
          break;
        }
        preloadOne(p.list[p.next++]);
      }
    var n = p.list ? Math.min(p.list.length, p.next) : 0,
      got = p.done + p.failed;
    if ((p.list && p.next >= p.list.length && !p.busy) || now - p.t0 > PRELOAD_MAX_MS) {
      p.finished = true;
      if (p.box) {
        // The total stays up a few seconds, so a phone can read it (format: what this device uploads).
        p.box.firstChild.textContent =
          'Loaded ' +
          p.done +
          ' sheets · ' +
          (p.bytes / 1048576).toFixed(0) +
          ' MB (GPU + page copy)' +
          (p.format ? ' · ' + p.format : '');
        var box = p.box;
        setTimeout(function () {
          box.remove();
        }, 5000);
      }
      if (typeof console !== 'undefined')
        console.info(
          'preloadBar: ' +
            p.done +
            ' sheets, ' +
            p.failed +
            ' failed, ' +
            (p.bytes / 1048576).toFixed(0) +
            ' MB, ' +
            (p.format || '') +
            ', ' +
            Math.round(now - p.t0) +
            ' ms'
        );
      return;
    }
    if (!p.box) {
      p.box = document.createElement('div');
      p.box.style.cssText =
        'position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:99;width:min(70vw,360px);' +
        'font:12px/1.4 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.7);padding:8px 10px;border-radius:6px;' +
        'pointer-events:none;text-align:center';
      p.box.innerHTML =
        '<div></div><div style="height:6px;margin-top:6px;background:rgba(255,255,255,.2);border-radius:3px">' +
        '<div style="height:100%;width:0;background:#e8d9a8;border-radius:3px"></div></div>';
      document.body.appendChild(p.box);
    }
    p.box.firstChild.textContent = n
      ? 'Loading soldiers ' +
        got +
        ' / ' +
        n +
        ' · ' +
        (p.bytes / 1048576).toFixed(0) +
        ' MB (GPU + page copy)' +
        (p.format ? ' · ' + p.format : '')
      : 'Loading soldiers…';
    p.box.lastChild.firstChild.style.width =
      Math.min(100, Math.max(n ? (100 * got) / n : 0, (100 * p.bytes) / PRELOAD_CAP)).toFixed(1) + '%';
  }
  /* simWorker (Ivan 2026-12-20: the simulation off the page's thread, #1074 follow-up). Stage 1, ?simWorker=1:
     battle A runs in sim-worker.js; after each tick it posts what the Lab draws from, and this copy of the
     battle (built from the same options, so terrain and roster match) takes it in before the frame is drawn.
     The map view only: no played soldier and no A/B compare (either keeps the old path). Off by default. */
  var SIM_WORKER =
      !/[?&]destruction=1(&|$)/.test(location.search) &&
      /[?&]simWorker=(1|true|on)(&|$)/i.test(location.search) &&
      typeof Worker === 'function',
    SIM_SCRIPTS =
      /\/(braid|tactics|terrain-art|terrain|countryside|weapons|watercourse|landscapes|air-support|air-general|world)\.js(\?|$)|\/tactics\/[a-z]+\/(tactics|route-cover|mutual-support|terrain-intel|terrain-ledger)\.js(\?|$)/,
    // One worker per battle: A, and B while A/B compare runs. { w, b, queue, ready, running, speed, lastAt }
    sims = { A: null, B: null };
  function simStop(slot) {
    var me = sims[slot];
    if (me) {
      var b = me.b;
      me.w.terminate();
      // This copy gets its own step, summary, metrics and clock back (reviewer, #1076: the clock stayed frozen).
      b.step = me.step0;
      if (me.summary0) {
        b.summary = me.summary0;
        b.metrics = me.metrics0;
      }
      for (var key in me.desc) Object.defineProperty(b, key, me.desc[key]);
      b.__clock = b.__briefs = null;
    }
    sims[slot] = null;
  }
  function simStopAll() {
    simStop('A');
    simStop('B');
  }
  /* The worker failed: its battle cannot go on here (this copy's own world state never stepped), so the Lab
     says so and starts the same battle afresh on the page's own path, and the worker is not tried again. */
  function simFail(why) {
    if (typeof console !== 'undefined')
      console.error('simWorker: ' + why + ' (battle restarted on the page)');
    SIM_WORKER = false;
    simStopAll();
    reset();
  }
  function simStart(b, slot) {
    simStop(slot);
    if (!SIM_WORKER || !b || !b.__opts) return;
    var scripts = Array.prototype.map
      .call(document.scripts, function (sc) {
        return sc.src;
      })
      .filter(function (src) {
        return SIM_SCRIPTS.test(src); // in page order: terrain-art.js before terrain.js, which needs it
      });
    var w;
    try {
      w = new Worker('sim-worker.js?v=15');
      w.postMessage({ cmd: 'init', scripts: scripts, opts: b.__opts });
    } catch (err) {
      if (w) w.terminate();
      simFail('could not start: ' + ((err && err.message) || err)); // not tried again every frame
      return;
    }
    var desc = {};
    ['time', 'ended', 'winner'].forEach(function (key) {
      desc[key] = Object.getOwnPropertyDescriptor(b, key);
    });
    var me = (sims[slot] = {
      desc: desc,
      w: w,
      b: b,
      step0: b.step,
      queue: [],
      ready: false,
      running: null,
      speed: null,
      lastAt: 0
    });
    w.onmessage = function (e) {
      var m = e.data || {};
      if (sims[slot] !== me) return;
      if (m.type === 'ready') me.ready = true;
      else if (m.type === 'snap') me.queue.push(m);
      else if (m.type === 'skipping') {
        me.skipAt = m.time;
        skipBeat = performance.now();
      } else if (m.type === 'skipped' && me.skipDone) {
        skipping = false;
        skipBeat = 0;
        var sd = me.skipDone;
        me.skipDone = null;
        sd(m);
      } else if (m.type === 'error') {
        simFail(m.message);
      }
    };
    // This copy never steps itself: its state comes from the worker, and so do its summary and metrics.
    me.summary0 = b.summary;
    me.metrics0 = b.metrics;
    b.step = function () {
      return !b.ended;
    };
    b.summary = function () {
      return b.__summary || me.summary0.apply(b, arguments);
    };
    b.metrics = function () {
      return b.__metrics || me.metrics0.apply(b, arguments);
    };
  }
  /* simWorker stage 2 (played soldier): what changes the battle from the page (possess, release, his intent
     each frame, whose decisions to record) is done on this copy, so the frame shows it at once, and sent to
     the worker, whose battle is the one that ticks. */
  function simCall(b, fn, args) {
    var me = sims.A && sims.A.b === b ? sims.A : sims.B && sims.B.b === b ? sims.B : null;
    if (!me) return;
    try {
      me.w.postMessage({ cmd: 'call', fn: fn, args: args });
    } catch (err) {
      simFail(fn + ': ' + ((err && err.message) || err));
    }
  }
  function setArr(dst, src) {
    if (!dst || !src) return;
    if (dst.set && src.length <= dst.length) dst.set(src);
  }
  // sim-worker.js listDelta: drop from the front, add at the end.
  function listApply(dst, d) {
    if (d.drop) dst.splice(0, d.drop);
    for (var k = 0; k < d.add.length; k++) dst.push(d.add[k]);
  }
  function fill(dst, src) {
    dst.length = 0;
    for (var k = 0; k < src.length; k++) dst.push(src[k]);
  }
  function simApply(b, m) {
    var rt = b.rt,
      firstNew = rt.n,
      k;
    for (k in m.f) setArr(rt.f[k], m.f[k]);
    for (k in m.i) setArr(rt.i[k], m.i[k]);
    for (k in m.rt) rt[k] = m.rt[k];
    // Airborne arrivals were created in the worker only. Make the new ids
    // resolvable on the page before the player camera and inspector attach.
    if (rt.steerDrop) for (k = firstNew; k < rt.n; k++) rt.ids.set(rt.ext[k], k);
    for (var id in m.bodies) {
      var part = m.bodies[id],
        gone = part.__gone;
      if (gone) delete part.__gone;
      if (b.bodies[id]) Object.assign(b.bodies[id], part);
      else b.bodies[id] = part;
      if (gone) for (k = 0; k < gone.length; k++) delete b.bodies[id][gone[k]];
    }
    listApply(b.marks, m.marks);
    if (m.traces) {
      if (!Array.isArray(rt.traces)) rt.traces = [];
      listApply(rt.traces, m.traces);
    }
    if (m.order) fill(b.order, m.order);
    b.__summary = m.summary;
    b.__metrics = m.metrics;
    b.__briefs = Object.assign(b.__briefs || {}, m.briefs);
    fill(b.effects, m.effects);
    fill(b.grenades, m.grenades);
    fill(b.smokes, m.smokes);
    if (m.mortar) b.mortar = m.mortar;
    if (m.airSounds) {
      for (const e of m.airSounds)
        if (!b.sounds.length || e.seq > b.sounds[b.sounds.length - 1].seq) b.sounds.push(e);
      if (b.sounds.length > 800) b.sounds.splice(0, b.sounds.length - 800);
    }
    Object.assign(b.stats, m.stats);
    for (k = 0; k < m.objectives.length && k < b.objectives.length; k++)
      Object.assign(b.objectives[k], m.objectives[k]);
    /* The clock: its getters are put on this copy once, and each tick only changes what they read. Defining
       them anew every tick changed the battle object's shape ten times a second, which costs every function
       that reads it (Ivan's iPhone, #1077: page-side sim 11-15 ms on slow frames). */
    var c = b.__clock;
    if (!c) {
      c = b.__clock = { t: 0, ended: false, winner: null };
      Object.defineProperty(b, 'time', { get: () => c.t, configurable: true });
      Object.defineProperty(b, 'ended', { get: () => c.ended, configurable: true });
      Object.defineProperty(b, 'winner', { get: () => c.winner, configurable: true });
    }
    c.t = m.time;
    c.ended = m.ended;
    c.winner = m.winner;
  }
  // The worker's battle A, this frame: run/pause and speed go to it, its ticks come back and are taken in.
  function simFrame(now) {
    var acc = null;
    ['A', 'B'].forEach(function (slot) {
      var me = sims[slot];
      if (!me) return;
      var a = simFrameOne(me, now);
      if (acc === null) acc = a;
    });
    // Between ticks the Lab draws men part way along (alpha = accumulator / dt), as with its own stepping.
    state.accumulator = acc || 0;
    if (state.running && state.a.ended && (!state.b || state.b.ended)) {
      state.running = false;
      el('run').textContent = 'Run';
    }
  }
  function simFrameOne(me, now) {
    var b = me.b;
    var run = !!(state.running && me.ready && !b.ended),
      sp = state.speed;
    if (run !== me.running || sp !== me.speed) {
      me.running = run;
      me.speed = sp;
      me.w.postMessage({ cmd: 'run', running: run, speed: sp });
    }
    var applied = 0;
    while (me.queue.length) {
      simApply(b, me.queue.shift());
      if (HIT_FEEL) feelScan(b);
      tracerScan(b);
      applied++;
    }
    if (applied) {
      me.lastAt = now;
      me.w.postMessage({ cmd: 'ack', n: applied }); // the worker runs at most two ticks ahead of the page
    }
    return run && me.lastAt ? Math.min(b.dt * 0.999, ((now - me.lastAt) / 1000) * sp) : 0;
  }
  function frameBody(now) {
    if (preload && !preload.finished) preloadTick(now);
    // simWorker: a worker for battle A, and for B while A/B compare runs; a worker whose battle went is stopped.
    if (sims.A && sims.A.b !== state.a) simStop('A');
    if (sims.B && sims.B.b !== state.b) simStop('B');
    if (SIM_WORKER && state.a && !sims.A) simStart(state.a, 'A');
    if (SIM_WORKER && state.b && !sims.B) simStart(state.b, 'B');
    var simAt = HITCH_LOG ? performance.now() : 0,
      simMs = 0,
      drawMs = 0;
    var realDt = Math.min(0.12, (now - state.last) / 1000);
    state.last = now;
    if (sims.A && (!state.b || sims.B)) {
      if (!(preload && !preload.finished)) simFrame(now); // simWorker: the workers step the battles
    } else if (
      state.running &&
      state.a &&
      (!state.a.ended || (state.b && !state.b.ended)) &&
      !(preload && !preload.finished) // preloadBar: the battle clock waits for the sheets
    ) {
      state.accumulator += realDt * state.speed;
      var steps = 0;
      while (
        state.accumulator >= state.a.dt &&
        steps < 100 &&
        (!state.a.ended || (state.b && !state.b.ended))
      ) {
        if (!state.a.ended) {
          state.a.step();
          if (HIT_FEEL) feelScan(state.a);
          tracerScan(state.a);
        }
        if (state.b && !state.b.ended) {
          state.b.step();
          tracerScan(state.b);
        }
        state.accumulator -= state.a.dt;
        steps++;
      }
      if (state.a.ended && (!state.b || state.b.ended)) {
        state.running = false;
        el('run').textContent = 'Run';
      }
    }
    if (HITCH_LOG) simMs = performance.now() - simAt;
    camera(realDt);
    if (state.a) {
      var drawAt = performance.now();
      draw(battle());
      drawMs = performance.now() - drawAt;
      if (typeof BraidGL !== 'undefined') BraidGL.time(drawMs, now); // both flag states
      if (HITCH_LOG) hitchNote(now, simMs, drawMs);
      updatePanel(false);
      if (sound) sound.update(battle(), listener(), state.running ? state.speed : 1);
      if (sound && now - soundNoteAt > 1000) {
        soundNoteAt = now;
        var st = sound.status();
        el('soundNote').textContent =
          (state.speed > 2 && st.indexOf('sound on') === 0 ? 'sound pauses above 2x · ' : st + ' · ') +
          (state.playerSession
            ? 'playing: V or View back to the camera'
            : 'WASD/drag/scroll pan · Q/E/pinch zoom' + (NO_PLAYER ? '' : ' · P play a soldier'));
      }
    }
  }

  /* ---- keys: WASD pans, Q zooms in, E zooms out ---- */
  var keys = Object.create(null);
  function typing(ev) {
    var t = ev.target && ev.target.tagName;
    return t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA';
  }
  window.addEventListener('keydown', function (ev) {
    if (typing(ev) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key.toLowerCase();
    if (state.playerSession || dropView) return; // the keys are the player's (mobile.js)
    if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
      keys[k] = true;
      ev.preventDefault();
    } else if ((k === 'q' || k === 'e') && !ev.repeat) {
      zoomTo(cam.mul * (k === 'q' ? 2 : 0.5));
      ev.preventDefault();
    }
  });
  window.addEventListener('keyup', function (ev) {
    keys[ev.key.toLowerCase()] = false;
  });
  window.addEventListener('blur', function () {
    keys = Object.create(null);
  });
  // The drop is still on the map. Keep the canopy and shadow in the same view.
  var dropView = null;
  function endDropView() {
    if (!dropView) return;
    cam.mul = dropView.mul;
    dropView = null;
    clampCam();
    syncZoomSelect();
  }
  function camera(dt) {
    const b = state.a;
    const air = b?.__opts?.airDropPlayer && !b.__dropDone && !b.ended && b.stats.airSupport;
    if (air && air.playerDrop && b.rt.player < 0) {
      const pilot = air.playerDrop;
      if (!dropView) {
        dropView = { battle: b, mul: cam.mul };
        keys = Object.create(null);
        state.follow = null;
        zoomTo(MAP / 36);
      }
      dropView.pilot = pilot;
      cam.x = pilot.x;
      cam.z = pilot.z + 6 * pilot.h;
      clampCam();
      return;
    }
    endDropView();
    if (air && air.landedPlayer && b.rt.ext[b.rt.player] === air.landedPlayer) {
      // The world already took possession. Only attach the interface to that exact man.
      b.__dropDone = true;
      b.__dropLanded = true;
      state.playerSession = true;
      state.selected = state.follow = air.landedPlayer;
      if (!PLAYER_CAM && cam.mul < 4) zoomTo(4);
      updatePanel(true);
    }
    var dx = (keys.d ? 1 : 0) - (keys.a ? 1 : 0),
      dy = (keys.s ? 1 : 0) - (keys.w ? 1 : 0);
    /* Following a man (picked with the controller): the camera eases onto
       him every frame until the view is panned by hand. */
    if (state.follow && !dx && !dy) {
      var fb = battle(),
        fm = fb && fb.bodies[state.follow];
      if (fm && fm.alive) {
        var ease = 1 - Math.exp(-dt * 6);
        cam.x += (fm.x - cam.x) * ease;
        cam.z += (fm.z - cam.z) * ease;
        clampCam();
      } else state.follow = null;
    }
    if (!dx && !dy) return;
    state.follow = null;
    // About a view width every 1.4 s, whatever the zoom.
    var sp = (VW / 1.4) * dt;
    cam.x += (dx * sp) / cam.ppm;
    cam.z -= (dy * sp) / cam.ppm;
    clampCam();
  }
  /* The listener: the ground point at the camera centre, raised by 12% of
     the view's width. Zoomed out you hear from high above; zoomed in you are
     down among the men. */
  function listener() {
    return { x: cam.x, z: cam.z, alt: (VW / cam.ppm) * 0.12 };
  }

  /* ---- sound ---- */
  var sound = window.BraidAudio ? BraidAudio.create() : null,
    soundNoteAt = 0,
    soundBtn = el('soundToggle'),
    soundVol = el('soundVolume');
  if (soundBtn && sound)
    soundBtn.addEventListener('click', function () {
      var on = soundBtn.getAttribute('aria-pressed') !== 'true';
      soundBtn.textContent = on ? 'Sound on' : 'Sound off';
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      sound.setEnabled(on, battle()).then(function (ok) {
        if (on && !ok) {
          soundBtn.textContent = 'Sound off';
          soundBtn.setAttribute('aria-pressed', 'false');
        }
        el('soundNote').textContent = sound.status() + ' · WASD/drag/scroll pan · Q/E/pinch zoom';
      });
    });
  if (soundVol && sound)
    soundVol.addEventListener('input', function () {
      sound.setVolume(+soundVol.value / 100);
    });
  // Read-only handle for inspection from the console (and automated checks).
  /* Controls for the phone drawers and the controller (mobile.js). Each
     one does what a button, key or tap already does; none of them reaches
     into the battle. */
  function setRunning(on) {
    state.running = !!on;
    el('run').textContent = state.running ? 'Pause' : 'Run';
  }
  var controls = {
    takeDrop: function () {
      const b = state.a;
      if (dropView && dropView.battle === b) return dropView;
      if (!b || !b.__dropLanded) return null;
      delete b.__dropLanded;
      const p = this.player();
      return p ? { battle: b, landed: p.body } : null;
    },
    steerDrop: function (b, x, z, leave) {
      if (b !== state.a || !b.rt.steerDrop) return;
      if (leave) {
        b.__dropDone = true;
        endDropView();
      }
      simCall(b, 'steerDrop', [x, z, !!leave]);
      b.rt.steerDrop(x, z, !!leave);
    },
    // Pan by screen pixels.
    pan: function (dx, dy) {
      state.follow = null;
      cam.x += dx / cam.ppm;
      cam.z -= dy / cam.ppm;
      clampCam();
    },
    // Zoom by a factor about the screen centre.
    zoom: function (factor) {
      zoomTo(cam.mul * factor);
    },
    fit: function () {
      state.follow = null;
      zoomTo(1);
    },
    view: function () {
      return { w: VW, h: VH, ppm: cam.ppm, mul: cam.mul };
    },
    // Select what is under the screen centre and follow it if it is a soldier.
    selectCentre: function () {
      var id = selectAt(VW / 2, VH / 2),
        b = battle();
      state.follow = id && b && b.bodies[id] ? id : null;
      return id;
    },
    // Previous / next living soldier of the selected side (US first), followed.
    cycle: function (dir) {
      var b = battle();
      if (!b) return null;
      var men = b.order.filter(function (id) {
        return b.bodies[id].alive;
      });
      if (!men.length) return null;
      var at = men.indexOf(state.selected),
        next = men[(at < 0 ? (dir > 0 ? 0 : men.length - 1) : at + dir + men.length) % men.length];
      state.selected = next;
      state.follow = next;
      updatePanel(true);
      return next;
    },
    deselect: function () {
      var had = !!state.selected;
      state.selected = null;
      state.follow = null;
      updatePanel(true);
      return had;
    },
    selected: function () {
      return state.selected;
    },
    toggleRun: function () {
      setRunning(!state.running);
      return state.running;
    },
    step: function () {
      setRunning(false);
      state.a.step();
      if (state.b) state.b.step();
      updatePanel(true);
    },
    // One notch faster (+1) or slower (-1) on the speed list.
    speed: function (dir) {
      var sel = el('speed'),
        i = Math.max(0, Math.min(sel.options.length - 1, sel.selectedIndex + dir));
      sel.selectedIndex = i;
      state.speed = +sel.value;
      return state.speed;
    },
    running: function () {
      return state.running;
    },

    /* ---- player mode (the Xbox controller, mobile.js) ----
       The player plays battle A. possess takes the soldier given, else the
       selected man if he is a soldier on his feet, else a man of the US side
       at random (the main game's possessRandom). The battle runs and the
       camera follows him; his own decisions stop until release. */
    possess: function (id) {
      var b = state.a;
      if (!b || b.ended || state.view !== 'A') return null;
      var man = id ? b.bodies[id] : null;
      if (!man && state.selected) man = b.bodies[state.selected];
      if (!man || !man.alive || man.downed) man = randomMan(b, 0, null);
      if (!man || !b.rt.possess(man.idx)) return null;
      simCall(b, 'possess', [man.idx]); // simWorker: the worker's battle takes him too
      state.playerSession = true;
      state.selected = man.id;
      state.follow = man.id;
      if (!PLAYER_CAM && cam.mul < 4) zoomTo(4); // the player view sets its own reach
      setRunning(true);
      updatePanel(true);
      return man.id;
    },
    // Another soldier of his side at random (main game: a Menu tap in player mode).
    next: function (side) {
      var b = state.a,
        cur = this.player();
      if (!b) return null;
      var man = randomMan(b, cur ? cur.body.side : side || 0, cur ? cur.id : null);
      return man ? this.possess(man.id) : null;
    },
    release: function () {
      var b = state.a;
      state.playerView = null;
      state.playerSession = false;
      if (!b || b.rt.player < 0) return false;
      state.follow = b.rt.ext[b.rt.player]; // the map camera goes on following him
      b.rt.release();
      simCall(b, 'release', []);
      updatePanel(true);
      return true;
    },
    // The player camera: 'fps' (top-down FPS, the default) or 'map' (?playerCam=map).
    playerCamera: function () {
      return PLAYER_CAM && state.view === 'A' ? 'fps' : 'map';
    },
    // The player view's reach ahead: one step farther (+1) or nearer (-1). Metres.
    viewAhead: function (dir) {
      state.ahead = Math.max(0, Math.min(FPS_AHEAD.length - 1, state.ahead + (dir || 0)));
      return FPS_AHEAD[state.ahead];
    },
    // For automated checks: this frame's player view and who it drew.
    playerViewInfo: function () {
      return fps
        ? {
            rot: fps.rot,
            face: fps.face,
            ax: fps.ax,
            ay: fps.ay,
            ahead: fps.ahead,
            ppm: fps.ppm,
            drawn: fps.drawn.slice()
          }
        : null;
    },
    player: function () {
      var b = state.a;
      if (!b || b.rt.player < 0) return null;
      var id = b.rt.ext[b.rt.player];
      return b.bodies[id] ? { id: id, idx: b.rt.player, body: b.bodies[id], battle: b } : null;
    },
    /* His intent this frame (Runtime.playerInput) and what to draw for it:
       view = { aim, long, grenade: {x, z} }. */
    playerInput: function (p, view) {
      var b = state.a;
      state.playerView = view || null;
      if (!b) return false;
      simCall(b, 'playerInput', [p]); // simWorker: his intent goes to the worker's battle, which ticks it
      return b.rt.playerInput(p);
    },
    /* A man within reach (1.6 m) to help: for a medic one down, then one
       on his feet who is bleeding or hurt, then himself; for anyone else a
       man down to drag. { idx, id, treat } or null. */
    casualtyNear: function () {
      var P = this.player();
      if (!P) return null;
      var m = P.body,
        b = P.battle,
        medic = m.role === 4,
        best = null,
        bu = Infinity;
      b.order.forEach(function (id) {
        var o = b.bodies[id];
        if (!o.alive || o === m || o.side !== m.side) return;
        var d = Math.hypot(o.x - m.x, o.z - m.z);
        if (d > 1.6) return;
        var hurt = o.bleedMinor + o.bleedMajor > 0 || o.hp < (o.maxHp || 100) * 0.8;
        if (o.downed ? o.stabilized : !medic || !hurt) return;
        var u = (o.downed ? 0 : 10) + d;
        if (u < bu) {
          bu = u;
          best = o;
        }
      });
      if (!best && medic && (m.bleedMinor + m.bleedMajor > 0 || m.hp < (m.maxHp || 100) * 0.8)) best = m;
      return best ? { idx: best.idx, id: best.id, treat: medic } : null;
    }
  };
  // A living soldier on his feet of the given side at random, not the one excluded.
  function randomMan(b, side, not) {
    var men = b.order.filter(function (id) {
      var m = b.bodies[id];
      return m.alive && !m.downed && m.side === side && id !== not;
    });
    return men.length ? b.bodies[men[Math.floor(Math.random() * men.length)]] : null;
  }
  /* skipTo (lagTest, Ivan 2026-12-20): battle A run to battle time `to` as fast as it goes, nothing drawn, the
     Lab paused meanwhile; resolves with { from, time, ms } (battle seconds per real second = the sim's own
     load). In the worker it runs there; on the page in 200 ms chunks with no frame drawn between them (drawing a
     paused battle between 40 ms chunks made a headless 60->600 s skip take over 25 minutes), so the page keeps
     answering. */
  function skipTo(to) {
    var b = state.a;
    if (!b) return Promise.resolve(null);
    if (state.running) controls.toggleRun();
    var me = sims.A && sims.A.b === b ? sims.A : null;
    if (me) {
      return new Promise(function (done) {
        (function go() {
          if (!me.ready) return void setTimeout(go, 100);
          me.skipDone = done;
          skipping = true; // the page draws nothing meanwhile, so the worker has the CPU (Kit 7894911452)
          skipBeat = performance.now();
          me.w.postMessage({ cmd: 'skip', to: to });
        })();
      });
    }
    return new Promise(function (done) {
      var t0 = performance.now(),
        from = b.time;
      skipping = true;
      skipBeat = 0;
      (function chunk() {
        var end = performance.now() + 200;
        try {
          while (!b.ended && b.time < to && performance.now() < end) b.step();
        } catch (err) {
          skipping = false; // a step that throws ends the skip, so frames come back and the test row shows short
          if (typeof console !== 'undefined') console.error('skipTo: step failed', err);
          return void done({ from: from, time: b.time, ms: performance.now() - t0 });
        }
        if (!b.ended && b.time < to) return void setTimeout(chunk, 0);
        skipping = false;
        done({ from: from, time: b.time, ms: performance.now() - t0 });
      })();
    });
  }
  window.braidLab = {
    battle: function () {
      return battle();
    },
    skipTo: skipTo,
    // lagTest: true while the preload bar holds the battle clock (no tick is taken in meanwhile).
    loading: function () {
      return !!(preload && !preload.finished);
    },
    sound: sound,
    listener: listener,
    controls: controls
  };

  var requestedSeed = new URLSearchParams(location.search).get('seed');
  /* randomSeed (Ivan 2026-12-18, #905 7850717628): with no seed in the URL, each load starts a new battle (a
     seed from 1 to 99999, shown in the seed box); ?seed=N pins it, as gates need. */
  if (requestedSeed && /^-?\d+$/.test(requestedSeed)) el('seed').value = Number(requestedSeed) | 0;
  else el('seed').value = 1 + Math.floor(Math.random() * 99999);
  var requestedScenario = new URLSearchParams(location.search).get('scenario');
  if (Object.prototype.hasOwnProperty.call(SCENARIOS, requestedScenario))
    el('scenario').value = requestedScenario;
  reset();
  requestAnimationFrame(frame);
})();
