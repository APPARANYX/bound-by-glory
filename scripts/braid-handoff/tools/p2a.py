def edit(p, pairs):
    s = open(p, encoding='utf-8').read()
    for a, b in pairs:
        assert s.count(a) == 1, (p, a[:100])
        s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s)
edit('braid/world.js', [
("""      MEDIC_ROUTE = CARE && opts.medicRoute !== false;
    rt.flags.care = CARE;""", """      MEDIC_ROUTE = CARE && opts.medicRoute !== false,
      /* getUpClean:false: a man who gets back up acts on the intents he had
         before he went down (a pending throw, his old stance) until his
         first think. On: he gets up with none, lying where he lay. */
      GET_UP_CLEAN = RECOVER && opts.getUpClean !== false,
      /* dragFixes:false: a dragged man may be pulled into another man down,
         and a man who dragged a casualty once never drags him again. */
      DRAG_FIXES = CARE && opts.dragFixes !== false;
    rt.flags.care = CARE;"""),
("""    rt.flags.medicRoute = MEDIC_ROUTE;
""", """    rt.flags.medicRoute = MEDIC_ROUTE;
    rt.flags.getUpClean = GET_UP_CLEAN;
    rt.flags.dragFixes = DRAG_FIXES;
"""),
# (a) spare hp: 20 hp or less is down (care) or dead (no care) either way
("""          spare = friendAtBurst.hp - (friendAtBurst.downed || !CARE ? 0 : INCAPACITATED);""",
"""          // What he can take: down to 20 hp (down with care, dead without); a man already down, nothing.
          spare = friendAtBurst.hp - (friendAtBurst.downed ? 0 : INCAPACITATED);"""),
# (d) a dragged man not pulled into another man down
("""          canStep(c.x, c.z, c.x + sx, c.z + sz) &&
          friendlyGrenadeSafe(c, c.x + sx, c.z + sz)
        ) {""", """          canStep(c.x, c.z, c.x + sx, c.z + sz) &&
          friendlyGrenadeSafe(c, c.x + sx, c.z + sz) &&
          (!DRAG_FIXES || clearOfOtherDown(c, c.x + sx, c.z + sz))
        ) {"""),
("""    /* A dressed man gets back up (RECOVER): no longer down, a fighter""", """    /* DRAG_FIXES: no man down within a body gap of where a dragged man would
       be pulled (separation leaves pairs of men down alone). */
    function clearOfOtherDown(c, x, z) {
      for (var k = 0; k < downedNear.length; k++) {
        var o = downedNear[k];
        if (o !== c && o.alive && o.downed && dist(o.x, o.z, x, z) < BODY_GAP && dist(o.x, o.z, c.x, c.z) >= dist(o.x, o.z, x, z))
          return false;
      }
      return true;
    }
    /* A dressed man gets back up (RECOVER): no longer down, a fighter"""),
# #2 player round: sprinting men do not fire; a round does not cross a room
("""      if (it.fire === 3) {
        playerRound(b, it);
        return;
      }""", """      if (it.fire === 3) {
        // BRAID's rule for every man: sprinting, he does not fire.
        if (it.move && it.mode === 'dash') return;
        playerRound(b, it);
        return;
      }"""),
("""      for (var r = 1; r <= PLAYER_RANGE; r += 1)
        if (!terrain.los(b.x, b.z, b.x + ux * r, b.z + uz * r, eye, eye)) {
          stop = r - 0.5;
          break;
        }""", """      /* ... or where it would cross a room and leave it (throughHouse: the
         world's rule for every sight line and shot; smoke does not stop it). */
      for (var r = 1; r <= PLAYER_RANGE; r += 1)
        if (
          !terrain.los(b.x, b.z, b.x + ux * r, b.z + uz * r, eye, eye) ||
          throughHouse(b.x, b.z, b.x + ux * r, b.z + uz * r)
        ) {
          stop = r - 0.5;
          break;
        }"""),
])
edit('braid/braid.js', [
# (b) one place for flag defaults
("""    this.flags = { care: true, estimate: true, recover: true, finishOff: true, medicNerve: true };""",
"""    /* Every flag the tactics read, defaulted on in one place (the world sets
       each from its options; another adapter gets the same defaults). */
    this.flags = {
      care: true,
      estimate: true,
      recover: true,
      finishOff: true,
      medicNerve: true,
      windowPosts: true,
      variety: true,
      medicKit: true,
      selfAid: true,
      patchUp: true,
      medicSmoke: true,
      medicRoute: true,
      getUpClean: true,
      dragFixes: true
    };"""),
# #1 recovered: no stale intents
("""      if (I.alive[i] || this.actionName[i] !== 'down') return;
      I.alive[i] = 1;
      I.action[i] = 0;
      this.actionName[i] = 'idle';""", """      if (I.alive[i] || this.actionName[i] !== 'down') return;
      I.alive[i] = 1;
      I.action[i] = 0;
      this.actionName[i] = 'idle';
      if (this.flags.getUpClean !== false) {
        /* He gets up with no intent from before he went down: no move,
           fire, throw, smoke or aim, lying where he lay until he decides. */
        I.move[i] = 0;
        I.fire[i] = 0;
        I.target[i] = -1;
        I.throw[i] = 0;
        I.smoke[i] = 0;
        this.smokeIntents[i] = null;
        I.hasAim[i] = 0;
        I.stance[i] = 2;
        I.desiredStance[i] = -1;
        I.treat[i] = -1;
        I.drag[i] = -1;
        this.avoidPts[i] = null;
      }
      // (e) Whoever dragged him to shelter may drag him again if he goes down again.
      if (this.flags.dragFixes !== false)
        for (var dj = 0; dj < this.n; dj++) if (I.dragDone[dj] === i) I.dragDone[dj] = -1;"""),
# (f) reset clears care, drag and player state
("""      this.i.alive[i] = 1;
      this.i.action[i] = 0;
      this.actionName[i] = 'idle';
    }
  };""", """      this.i.alive[i] = 1;
      this.i.action[i] = 0;
      this.actionName[i] = 'idle';
      this.i.casSub[i] = -1;
      this.i.treat[i] = -1;
      this.i.drag[i] = -1;
      this.i.dragDone[i] = -1;
      this.avoidPts[i] = null;
      if (this.downEnemy) this.downEnemy[i] = null;
    }
    this.player = -1;
    this.playerThrow = null;
    this.playerSteady = false;
  };"""),
])
# (c) off spellings for the lab's URL levers
for p in ['braid/mobile.js', 'braid/lab.js']:
    s = open(p).read()
    s = s.replace("/[?&]player=0(&|$)/.test(location.search)", "/[?&]player=(0|false|off)(&|$)/i.test(location.search)")
    open(p, 'w').write(s)
print('ok')
