/* BRAID reference world — the smallest honest body for the brain.
 *
 * This is not the shipping battle engine and imports none of it. It exists so
 * the new AI can be watched and measured as a complete system. The contract it
 * implements is the whole integration surface:
 *
 *   world -> runtime : observe(), signal(), noise(), objective truth
 *   runtime -> world : intent(id) = { move, x, z, mode, stance, fire, target }
 *
 * Porting BRAID to the battle means writing one adapter with this shape; no
 * legacy decision module is part of the design.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(
      require('./braid.js'),
      require('./tactics.js'),
      require('./terrain.js'),
      require('./countryside.js'),
      require('./landscapes.js')
    );
  else
    root.BraidWorld = factory(
      root.Braid,
      root.BraidTactics,
      root.BraidTerrain,
      root.BraidCountryside,
      root.BraidLandscapes
    );
})(
  typeof globalThis !== 'undefined' ? globalThis : this,
  function (Braid, Tactics, Terrain, Countryside, Landscapes) {
    'use strict';

    var K = Braid.KIND;
    /* The issued weapons (weapons.js): beside this file under node, else the
     page's global (lab.html and index.html load it first). */
    var Weapons =
      typeof module === 'object' && module.exports ? require('./weapons.js') : globalThis.BraidWeapons;
    // Tanks (opts.armor); a page that does not load armor.js has none.
    var Armor = typeof module === 'object' && module.exports ? require('./armor.js') : globalThis.BraidArmor;
    // The guns on tripods in their nests, in a battle with tanks (opts.nests false: none); likewise.
    var Nests = typeof module === 'object' && module.exports ? require('./nests.js') : globalThis.BraidNests;
    // Troop trucks (opts.trucks); a page that does not load trucks.js has none.
    var Trucks =
      typeof module === 'object' && module.exports ? require('./trucks.js') : globalThis.BraidTrucks;
    const AirGeneral =
      typeof module === 'object' && module.exports ? require('./air-general.js') : globalThis.BraidAirGeneral;
    var Air =
      typeof module === 'object' && module.exports ? require('./air-support.js') : globalThis.BraidAirSupport;
    var R = Braid.ROLE || {};
    var ROLE = Tactics.ROLE;
    var clamp = Braid.clamp;
    var dist = Braid.dist;

    // Retain angular bias, range bias and observation latency separately from weapon scatter.
    function createSight(random) {
      let track;
      const signed = () => random() * 2 - 1;
      function shot(id, time, distance, height, bearing, scatter, visible = true) {
        const elevation = Math.atan2(height, distance);
        if (!visible) track = null;
        if (
          !track ||
          track.id !== id ||
          time - track.time > 3 ||
          time < track.time ||
          Math.abs(distance - track.distance) > 12 ||
          Math.abs(elevation - track.elevation) > 0.15 ||
          Math.cos(bearing - track.bearing) < 0.985
        ) {
          track = {
            id,
            yaw: signed() * 0.004,
            pitch: signed() * 0.003,
            range: signed() * 0.09,
            pending: null,
            count: 0
          };
        }
        const m = track;
        if (m.pending && time >= m.pending.at) {
          const o = m.pending;
          m.yaw -= 0.62 * o.yaw;
          m.pitch -= 0.62 * o.pitch;
          m.range -= 0.62 * o.range;
          m.pending = null;
          m.count++;
        }
        Object.assign(m, { time, distance, elevation, bearing });
        const estimated = distance * (1 + m.range);
        const angle = Math.atan2(height, estimated) + m.pitch + (estimated - distance) * 0.000011;
        const lateral = distance * Math.tan(m.yaw) + scatter * signed();
        const vertical = distance * Math.tan(angle) - height + scatter * signed();
        const revision = m.count;
        return {
          lateral,
          vertical,
          angle,
          estimated,
          revision,
          observe(readable, observedLateral = lateral, observedVertical = vertical) {
            if (!visible || !readable || m !== track || m.pending || revision !== m.count) return;
            const residual =
              observedVertical - distance * (Math.tan(Math.atan2(height, estimated)) - Math.tan(elevation));
            m.pending = {
              at: time + 0.27 + Math.hypot(height, distance) / 740,
              yaw: Math.atan2(observedLateral, distance),
              pitch: Math.atan2(residual, distance),
              range: (estimated - distance) / distance
            };
          }
        };
      }
      return {
        shot,
        reset() {
          track = null;
        }
      };
    }

    function createBattle(opts) {
      opts = opts || {};
      var seed = opts.seed == null ? 7 : opts.seed | 0;
      var duration = opts.duration == null ? 300 : +opts.duration;
      var squadCount = opts.squads == null ? 5 : opts.squads | 0;
      var perSquad = opts.perSquad == null ? 8 : opts.perSquad | 0;
      var enemySquads = opts.enemySquads == null ? squadCount : opts.enemySquads | 0;
      var scenario = opts.scenario || 'meeting';
      // Countryside and Twin Valleys use the large seeded terrain generator.
      /* fewWindows:false: every house wall has windows (front and back two
       each, every gable end one, sheds too): the old 360-degree houses. */
      var FEW_WINDOWS = opts.fewWindows !== false;
      const twinValleys = scenario === 'twin-valleys';
      var country =
        (scenario === 'countryside' || twinValleys) && Countryside
          ? Countryside.generate(seed, twinValleys ? 1200 : opts.size || 1200, {
              fewWindows: FEW_WINDOWS,
              twinValleys
            })
          : Landscapes
            ? Landscapes(scenario, seed, { sunkenLanes: opts.sunkenLanes !== false })
            : null;
      var size = country ? country.size : 500;
      var dt = 0.1;
      var ACCEL = 14, // m/s^2: standstill to a full sprint in a third of a second
        SPACE = 4.5, // m: soft personal space, about the interval soldiers keep
        WALL_MARGIN = 0.65; // m: a body's centre never comes closer than this to a solid

      var rt = new Braid.Runtime({ seed: seed, capacity: 256, config: opts.config });
      /* Off flags, both on by default. care:false restores the old casualty
       model (20 hp or less is dead, no bleeding, no medics); estimate:false
       turns off the running estimate (soldiers and squads checking whether
       they are achieving anything). */
      var CARE = opts.care !== false,
        ESTIMATE = opts.estimate !== false,
        /* recover:false: a man down whom a medic has dressed stays down,
         out of the fight (the first casualty-care model). */
        RECOVER = CARE && opts.recover !== false,
        /* windowPosts:false: anyone in a room sees and shoots out of its
         windows, wherever he stands (see Terrain for the cover side). */
        WINDOW_POSTS = opts.indoors !== false && opts.windowPosts !== false,
        /* finishOff:false: a man down is nobody's target. On: an enemy who
         sees him lying within 25 m, with nobody on his feet to shoot at,
         finishes him. */
        FINISH_OFF = CARE && opts.finishOff !== false,
        /* variety:false: every man the same (100 hp, one speed, one aim, one
         nerve). On: each man has his own build and six stats, as in the
         main game (see manStats). */
        VARIETY = opts.variety !== false,
        /* respawn (Ivan 2026-12-19, #905 7862220739): reinforcements from a pool the
         objectives held feed, and forward posts a holding squad's sergeant builds,
         that the enemy can destroy (see reinforceStep). Off here by default, so
         headless judges and audits are unchanged; on in the Lab (?respawn=0 off). */
        RESPAWN = !!opts.respawn,
        /* trenchSpots (Ivan 2026-12-21, Kit #905 7863400740: 5 of 6 stuck men in the trench battle
         were fresh arrivals): cover in a trench every 2.5 m along it, near him, not at four fixed
         places on it. A fresh squad dropping into a long trench at first contact ran ~25 m along it
         to those places, then back the way it came to leave it. Off here by default, so headless
         judges and audits are unchanged; on in the Lab (?trenchSpots=0 off). */
        TRENCH_SPOTS = !!opts.trenchSpots,
        /* medicKit:false: a medic is as fast and as tough as a rifleman. On:
         no rifle and ammunition to carry, he is 6% faster, and 115 hp. */
        MEDIC_KIT = CARE && opts.medicKit !== false,
        /* selfAid:false: a medic never dresses his own wound. On: he is his
         own casualty, first when he bleeds badly, else after the men down. */
        SELF_AID = CARE && opts.selfAid !== false,
        /* patchUp:false: a medic dresses a man on his feet only while he
         bleeds, and gives him back nothing beyond half his strength. On: a
         man hurt by a wound not yet dressed (under 80% of his hp) is a
         medic's too, and a dressing gives a man on his feet 20 hp. */
        PATCH_UP = CARE && opts.patchUp !== false,
        /* medicSmoke:false: a medic carries no smoke. On: two smoke grenades,
         thrown to screen a man down who lies in the enemy's sight. */
        MEDIC_SMOKE = CARE && opts.medicSmoke !== false,
        /* retreatSmoke:true (?retreatSmoke=0 off; Ivan 2026-12-31: "give everyone else one smoke for retreat only"):
         the gunner and the riflemen carry one smoke grenade each, kept for a retreat, and a squad that breaks off
         under fire puts one between itself and the enemy. Unset: only the sergeant, scout and medic carry smoke. */
        RETREAT_SMOKE = opts.retreatSmoke === true,
        /* smokeTypes:true (?smokeTypes=0 off; Ivan 2026-12-31): each army's own smoke grenades. The American sergeant
         and scout have the M15 (white phosphorus: smoke at once, but it rises and thins out), the men who keep one for
         the retreat and the medics the AN-M8 (HC: a thick screen for two minutes); the Germans the Nebelhandgranate
         39B for everything. Unset: one kind, 32 s, thrown up to 75 m. */
        SMOKE_TYPES = opts.smokeTypes === true,
        /* blendkorper:true (?blendkorper=0 off; Ivan 2026-12-31): the German sergeant and scout carry one
         Blendkoerper 2H each, a glass bulb that breaks where it strikes. Whoever is in its cloud or walks into it
         goes down for 45 s: he sees, fires and reports nothing, and a tank stands still, shut and silent. The
         thrower's side keeps out of it until it is gone. Unset: nobody has one. */
        BLENDKORPER = opts.blendkorper === true,
        /* m15Weapon:true (?m15Weapon=0 off; Ivan 2026-12-31): the M15 is white phosphorus, so the American sergeant
         and scout also throw it at men dug in or in a house. It burns whoever is within a few metres, a hole is no
         shelter from it, and nobody can stay where it burns. Needs smokeTypes. Unset: it only smokes. */
        M15_WEAPON = opts.smokeTypes === true && opts.m15Weapon === true,
        /* smokeCraft:true (?smokeCraft=0 off; Ivan 2027-01-01), how the grenades of smokeTypes are made and used. The
         M15 smokes as long and as thick as the plain one did and the AN-M8 hides the whole width of its cloud ("the
         same amount of smoke we had originally and the an-m8 thicker"). An M15 burns where it is thrown at the enemy,
         or by the played man; one that screens his own side only smokes, since its fire 20 m in front of them stopped
         their own attack in the open. On the sand of a landing nobody smokes his own way up or a squad's lane: he
         keeps it for the ground behind ("infantry saved hand grenades for breaking inland off the sand"); a retreat
         and a medic's screen stay. Where houses, trenches or a beach are attacked the American sergeant and scout carry
         two M15 more (his notes: "scouts, squad leaders ... grabbed extra M15"): those are for the enemy and never for a
         screen. On a beach every American has two AN-M8 ("why not give them all an extra an-m8 for the beach?", "in place
         of their m15 if that's all they had"): gunner and riflemen keep one of them for the retreat, sergeant and scout
         have them in place of their own M15. Needs smokeTypes. Unset: as in #1435 and #1437. */
        SMOKE_CRAFT = opts.smokeTypes === true && opts.smokeCraft === true,
        EXTRA_M15 =
          SMOKE_CRAFT &&
          M15_WEAPON &&
          /^(landing|port|mission|defense|trench|village|strongpoint|urban-village|urban-town|metropolitan|station)$/.test(
            opts.scenario
          )
            ? 2
            : 0,
        BEACH_M8 =
          SMOKE_CRAFT && (opts.scenario === 'landing' || (opts.scenario === 'mission' && opts.road === 1)),
        /* medicProtect:false (Lab ?medicProtect=0): the medic as before, unarmed and a target like any man. On
         (Ivan 2026-12-16): he carries his side's pistol, holstered, and is a protected noncombatant: no
         soldier deliberately shoots at or bombs a medic he has made out (rt.adapter.spares, from his own
         sighting of him). He is not invulnerable: stray rounds, bursts and crossfire still hit him. He loses
         that protection for the rest of the battle the moment he fires a round at an enemy while an enemy
         sees him (playerRound). Only the player fires his pistol; the AI medic never does. */
        MEDIC_PROTECT = CARE && opts.medicProtect !== false,
        /* medicRange:false (Lab ?medicRange=0): protection as medicProtect alone. On (Ivan 2026-12-17): a
         medic is a noncombatant only near his own side, not a protected scout. More than MEDIC_RANGE_M from
         every man of his side (on his feet, down or dead) he is a combatant: no one spares him while he is
         out. Back within MEDIC_REGAIN_M he is protected again (the 5 m gap keeps it from flickering). Unlike
         the firing rule this is not permanent. Each observer's own recognition (spares) is unchanged.
         docs/reference/TUNABLES.md. */
        MEDIC_RANGE = MEDIC_PROTECT && opts.medicRange !== false,
        MEDIC_RANGE_M = opts.medicRangeM > 0 ? +opts.medicRangeM : 50,
        /* ballistics:false (Lab ?ballistics=0): the player's round flies a flat 200 m, as before. On (Ivan
         2026-12-18, #905 7850593428): it falls along his weapon's curve (Weapons.groundHit, Ivan's level-bore
         table) from his bore height, at the elevation he set (rt.playerElev, the wheel, +-45 deg), and stops
         where it meets the ground. Only the played man's round: the AI's fire is unchanged. */
        BALLISTICS = opts.ballistics !== false,
        /* trueFlight (Ivan 2026-12-21, #1080 follow-up; Lab ?trueFlight=0 off, createBattle off by default):
           with ballistics on, the played man's round flies its real distance at every elevation (Weapons.reach,
           no 2.5x cap) and ends at the map edge if it gets there first; and it strikes a man only where its real
           height (Weapons.roundHeight, + his spread) is between his feet and his top, instead of at his middle
           whatever the range. Walls and houses are tested only while it is below TRUE_SKY m. */
        TRUE_FLIGHT = BALLISTICS && opts.trueFlight === true,
        TRUE_SKY = 12,
        /* downedMedicSight:false (Lab ?downedMedicSight=0): a man lying down was never in anyone's sight record,
         so a medic first seen lying wounded could not be made out, and the finish-off scan fired at him (#1056,
         Village seed 5 at 520.4 s). On: an enemy lying down that a soldier can see, by the same sight rule as a
         man on his feet (range for a prone man, focus cone, line of sight), goes into a sight record of his own
         (sightDown). spares reads it for a man lying down, and aimed fire at any man lying down waits until he
         has made him out, as aimed fire at a man on his feet does. Nothing else reads it. */
        DOWNED_SIGHT = MEDIC_PROTECT && opts.downedMedicSight !== false,
        MEDIC_REGAIN_M = MEDIC_RANGE_M - 5,
        /* medicRoute:false: a medic takes the direct way to a man down, at a
         walk when nobody is shooting. On: he runs, and on a way planned to
         keep him out of sight of the enemy he knows of. */
        MEDIC_ROUTE = CARE && opts.medicRoute !== false,
        /* getUpClean:false: a man who gets back up acts on the intents he had
         before he went down (a pending throw, his old stance) until his
         first think. On: he gets up with none, lying where he lay. */
        GET_UP_CLEAN = RECOVER && opts.getUpClean !== false,
        /* dragFixes:false: a dragged man may be pulled into another man down,
         and a man who dragged a casualty once never drags him again. */
        DRAG_FIXES = CARE && opts.dragFixes !== false;
      /* cornerWait:false: a man waiting his turn at a corner walks back to his
       place in the queue, whatever ground he has already made. */
      rt.flags.cornerWait = opts.cornerWait !== false;
      // Opt in to ageing reported contacts from observation, independent of squad status.
      if (opts.evidenceAge === true) rt.flags.evidenceAge = true;
      if (opts.ownForceReports === true) rt.cfg.ownForceReports = true;
      /* pressOn:false: a man on the attack who meets the enemy runs back to
       the nearest cover even when nobody is shooting at him. On: not under
       fire, he goes on from cover to cover, or gets down where he is. */
      rt.flags.pressOn = opts.pressOn !== false;
      /* breakDrop:false: a man whose nerve goes moves off at once (crawl or
       run) from wherever he was going. On: he drops flat for 1.5 s first. */
      rt.flags.breakDrop = opts.breakDrop !== false;
      /* boundOnFire:false: once a contact bound is ordered the moving team
       runs its rushes whether or not its base of fire is shooting. On: a
       man of it moves only while the other team has fired in the last 1 s. */
      rt.flags.boundOnFire = opts.boundOnFire !== false;
      /* windowThrow:false: a lob thrown from inside a house strikes its roof at
       his feet. On: it goes out through a window or a door. */
      var WINDOW_THROW = opts.windowThrow !== false;
      /* wallGrenade:false: a grenade goes only at a man seen, or known with
       confidence over 0.5. On: within 30 m, a man believed behind a wall,
       hedge or tree from the thrower, or in a hole, with confidence over
       0.3 as well. */
      rt.flags.wallGrenade = opts.wallGrenade !== false;
      /* intention:false: the force only allocates squads to objectives, one
       think at a time, its reserve released at 40 s or the first contact.
       On: each general commits a plan over the objectives before the
       battle (a main effort, a reserve held for a named trigger) and plans
       again only when his beliefs break it (tactics: force intention). */
      rt.flags.intention = opts.intention !== false;
      /* axisLedger (G1, #905 8056982906 section 2): each general keeps a 60 s ledger of his axes from his
         squads' reports (men, losses, ground, contact; truck transit left out), calls an axis culminated on
         cost without progress and feeds it no more, consolidates rather than shift to a destination that is
         not fresh, reachable and worth PLAN_MARGIN more, keeps one main effort with no other assault, and
         lets his reserve go only to exploit a gain or plug a collapse (tactics: force axis ledger). Off by
         default here and in the Lab (?axisLedger=1 or the token axis-ledger on): off, the generals plan as
         before, exactly. */
      rt.flags.axisLedger = !!opts.axisLedger;
      // G3a is a report overlay only. Never enable a prerequisite implicitly.
      if (opts.terrainIntel === true && rt.flags.axisLedger && rt.flags.evidenceAge && rt.cfg.ownForceReports)
        rt.flags.terrainIntel = true;
      if (opts.footExposure === true && rt.flags.terrainIntel) rt.flags.footExposure = true;
      /* defendObserve (G2a) and pullBackObserve (G2b), with axisLedger (#905 8068574905): a squad of his in
         distress (pinned, overrun or surrounded, on his fresh reports) is given a defensive mission, intent
         and area and expiry only: observe from an area set back from its contact (G2a), or pull back to a
         safer area he knows the way to, or defend in place with a changed order when there is none (G2b).
         The squad chooses its route, cover and observation point (squad tactics: observe). Off by default
         here and in the Lab (?defendObserve=1, ?pullBackObserve=1, or the tokens defend-observe and
         pull-back-observe on): off, nothing of it runs. */
      rt.flags.defendObserve = !!opts.defendObserve;
      rt.flags.pullBackObserve = !!opts.pullBackObserve;
      if (opts.routeCover === true && rt.flags.axisLedger && rt.flags.pullBackObserve)
        rt.flags.routeCover = true;
      // G3d never enables an upstream capability.
      if (opts.shiftAccess === true && rt.flags.footExposure && rt.flags.routeCover && rt.flags.defendObserve)
        rt.flags.shiftAccess = true;
      if (opts.footEta === true && rt.flags.shiftAccess) rt.flags.footEta = true;
      if (opts.shiftTies === true && rt.flags.footEta) rt.flags.shiftTies = true;
      if (opts.etaSources === true && rt.flags.shiftTies) rt.flags.etaSources = true;
      if (opts.reportedPower === true && rt.flags.etaSources) rt.flags.reportedPower = true;
      // G4b alone failed its outcome gate (#1210). Keep its restriction, but
      // expose it only as part of the explicit G4b2 decision package.
      if (opts.singleAssault === true && opts.courseChoice === true && rt.flags.reportedPower) {
        rt.flags.courseChoice = true;
        rt.flags.singleAssault = true;
        if (opts.reactionConfidence === true) {
          rt.flags.reactionConfidence = true;
          if (opts.jointRendezvous === true) {
            rt.flags.jointRendezvous = true;
            if (opts.holderRelease === true) {
              rt.flags.holderRelease = true;
              if (opts.mutualSupport === true) {
                rt.flags.mutualSupport = true;
                if (opts.selectiveCommitment === true) {
                  rt.flags.selectiveCommitment = true;
                  if (opts.assemblyIntel === true) {
                    rt.flags.assemblyIntel = true;
                    if (opts.boundedProbe === true) {
                      rt.flags.boundedProbe = true;
                      if (opts.openingCommitment === true) {
                        rt.flags.openingCommitment = true;
                        if (opts.measuredProximity === true) {
                          rt.flags.measuredProximity = true;
                          if (opts.recoveryBarrage === true) {
                            rt.flags.recoveryBarrage = true;
                            if (opts.coordinatedAssault === true) {
                              rt.flags.coordinatedAssault = true;
                              if (opts.haltedCourse === true) {
                                rt.flags.haltedCourse = true;
                                if (opts.contactAssault === true) {
                                  rt.flags.contactAssault = true;
                                  if (opts.resumedAssault === true) {
                                    rt.flags.resumedAssault = true;
                                    if (opts.nextObjective === true) {
                                      rt.flags.nextObjective = true;
                                      if (opts.clearObjective === true) {
                                        rt.flags.clearObjective = true;
                                        if (opts.approachBarrage === true) {
                                          rt.flags.approachBarrage = true;
                                          if (opts.freeMarch === true) {
                                            rt.flags.freeMarch = true;
                                            if (opts.tankEffort === true) {
                                              rt.flags.tankEffort = true;
                                              if (opts.freeObjective === true) {
                                                rt.flags.freeObjective = true;
                                                if (opts.renewedAttack === true) {
                                                  rt.flags.renewedAttack = true;
                                                  if (opts.g55 === true) rt.flags.g55 = true;
                                                  // Off by default, everywhere (spec 019).
                                                  if (opts.frontLine === true) {
                                                    rt.flags.frontLine = true;
                                                    if (opts.nextMove === true) rt.flags.nextMove = true; // spec 020
                                                  }
                                                }
                                              }
                                            }
                                          }
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                        // Issued capacity per side. The actual fleet and its riders remain local.
                        rt.cfg.issuedLifts = Trucks ? Trucks.count(opts.trucks) : 0;
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      /* downedClear:false: the throw check passes over a friend lying wounded
       (he is not counted among the living). On: none within 13 m of the
       burst. */
      rt.flags.downedClear = opts.downedClear !== false;
      /* arrivedHold:false: a soldier's move to the spot he already stands on
       stays a move intent (the world stops him on arrival regardless). On:
       it is a hold. */
      rt.flags.arrivedHold = opts.arrivedHold !== false;
      /* dropNotBack:false: a man seen (not under fire) on the attack runs back
       to the nearest cover even when it is behind him. On: with that cover
       more than 3 m behind him he gets down where he is, prone. */
      rt.flags.dropNotBack = opts.dropNotBack !== false;
      /* roomEdge:false: a man clearing a house counts as in its room only
       0.6 m in from its walls. On: anywhere inside them. */
      rt.flags.roomEdge = opts.roomEdge !== false;
      /* roomOne:false: the clear action's stack queue and its name keep
       their own margins (0.6 m, 0.4 m) while the action uses roomEdge's. */
      rt.flags.roomOne = opts.roomOne !== false;
      /* careCommit:false: a man going for or hauling a casualty breaks off
       for cover whenever cover outscores the drag. On: not while he is on it. */
      rt.flags.careCommit = opts.careCommit !== false;
      /* patchQuiet:false: a medic goes to patch a man on his feet whenever he
       is not under fire himself. On: only out of contact. */
      rt.flags.patchQuiet = opts.patchQuiet !== false;
      /* nadeWait:false: a man outside a live grenade's 13 m sets off on a way
       across it (and the grenade action turns him back). On: he waits for
       the burst. */
      rt.flags.nadeWait = opts.nadeWait !== false;
      /* towardHeld:false: going from cover to cover toward a goal, the spot he
       holds is his next hop wherever it lies. On: only if it is on his way. */
      rt.flags.towardHeld = opts.towardHeld !== false;
      /* haulStraight:false: the shelter a casualty is hauled to may lie across
       a wall from him. On: only one he can be hauled to in a straight line. */
      var HAUL_STRAIGHT = opts.haulStraight !== false;
      rt.flags.haulStraight = HAUL_STRAIGHT;
      /* boundPast:false: a man already beyond his place in a bound walks back
       to it. On: he gets down where he is and counts as arrived. */
      rt.flags.boundPast = opts.boundPast !== false;
      /* hopTest:false: a new cover hop toward a goal needs only to be 2 m
       nearer it. On: the held spot's test (2 m plus a quarter of the way to
       it), so the two cannot disagree about the same spot. */
      rt.flags.hopTest = opts.hopTest !== false;
      /* haulClear:false: haulStraight tests the haul line with 0.3 m of
       clearance. On: with a body's (WALL_MARGIN, 0.65 m), as the haul's own
       steps need. */
      rt.flags.haulClear = opts.haulClear !== false;
      /* boundLateral:false: boundPast counts a man as beyond his place in a
       bound from the distance along the bound's direction alone. On: he
       must also be within 13 m of it across that direction. */
      rt.flags.boundLateral = opts.boundLateral !== false;
      /* moveOwner:false: every think any eligible action can take a soldier
       with a better score, whatever move another action has him on. On: the
       action that set his live move owns it until he is there, the goal is
       rejected, it holds or is no longer eligible, his squad gives him a
       new task role, or 6 s have passed (break and fallback: while they
       are eligible); only a higher-tier action (tactics soldier table)
       takes him from it. */
      rt.flags.moveOwner = opts.moveOwner !== false;
      /* routeShout:false: a friendly hears of his own side's grenade only
       within 16 m of where it is going. On: also within 30 m of the thrower
       when his way passes within its 13 m (noticedGrenade); told that way,
       he holds his way until the burst (nadeWait) rather than the grenade
       action taking him. */
      rt.flags.routeShout = opts.routeShout !== false;
      /* goToGround:false: a broken man with no cover in reach crawls to a
       point 6 m straight back from the threat, in the open. On: he goes
       prone where he is and holds until he is calm. */
      rt.flags.goToGround = opts.goToGround !== false;
      /* panic:false: a man pinned under fire (trying to move, no metre made in
       4 s while rounds come in) goes on as before. On: he swears, hits the
       dirt and scrambles to the nearest cover in reach, or stays flat, and
       fights from there (soldier panic action). */
      rt.flags.panic = opts.panic !== false;
      /* cornerSqueeze:false: every comrade within his space pushes a man
       aside, even one standing still in the door or at the wall's end he
       must pass through. On: going through a door or on a way planned
       round a wall, a comrade who is standing still is not given an
       interval; hard separation still keeps them apart. */
      rt.flags.cornerSqueeze = opts.cornerSqueeze !== false;
      /* stepPast:false: a clearer in a room who finds himself on a friend
       lying wounded steps off him on his own side, even when his post or
       corner lies beyond him. On: he steps off on the side he is going
       (soldier clear action, pastBody). */
      rt.flags.stepPast = opts.stepPast !== false;
      /* clearNerve:false: a man who broke while clearing a house goes back in
       as soon as his break is over (stress under 0.6), into the house he
       ran from. On: he does not go back into that house until he is as calm
       as men are when they go in (soldier clear action, CLEAR_NERVE). */
      rt.flags.clearNerve = opts.clearNerve !== false;
      /* playerCone:false: the man the player controls sees in the same focus
       cone as every soldier (cos 0.38, ~136 degrees). On (Ivan 2026-12-14):
       his cone is 160 degrees (cos 80 degrees); every other man's is
       unchanged, so a battle with no player is the same. */
      // Spec 027. One World setting per match, independent of the viewer.
      const sharedView = opts.g8Visibility === true;
      if (sharedView) rt.flags.g8Visibility = true;
      rt.flags.playerCone = !sharedView && opts.playerCone !== false;
      /* breakReach:false: a man on break crawls to his cover spot even when a
       wall stands between him and it, the long way round. On: he takes only
       cover he can crawl to straight; with none, he goes to ground where he
       is (soldier break action, breakAround; adapter wayBlocked). */
      rt.flags.breakReach = opts.breakReach !== false;
      /* rushKneel:false: a man up in a contact rush runs on through a pause
       of up to 2 s in his base's fire, and drops flat as soon as he stops.
       On: he moves only within 1 s of a shot from his base, and stopped
       he kneels for 2 s before he goes flat. */
      rt.flags.rushKneel = opts.rushKneel !== false;
      /* medicOnWay:false: a medic going to a man down, under fire and more
       than 20 m off, takes the nearest cover wherever it is. On: only cover
       no farther from the man than he is. */
      rt.flags.medicOnWay = opts.medicOnWay !== false;
      /* contactClock:false: the reserve's "held up" clock (intention) runs
       from the main effort's first sitrep, in contact or not. On: from its
       first reported contact. */
      rt.flags.contactClock = opts.contactClock !== false;
      /* isolatedDrop:false: breakDrop spares a man cut off from his squad (he
       moves at once). On: he drops flat first like anyone else. */
      rt.flags.isolatedDrop = opts.isolatedDrop !== false;
      /* clearOfCasualty:false: a man clearing a house goes to his corner,
       post or stack place even with a friend lying wounded on it (the world
       lets him step over a man down only when boxed in). On: beside him. */
      rt.flags.clearOfCasualty = opts.clearOfCasualty !== false;
      /* weapons:false: every man fires the old rifle (8 rounds, a round each
       0.7 s, 2.5 s to reload; the gunner a round each 0.2 s, 3.4 s, and a
       0.32 base chance against 0.29). On: each man carries his side's real
       arm for his role (weapons.js, the main game's table): the Garand or
       Kar98k, the Thompson or MP 40 in bursts, the M1 carbine or FG 42, the
       M1919A6 or MG 42 on a 250-round belt in bursts. */
      var WEAPONS = opts.weapons !== false && !!Weapons;
      // A separate stream for the path of each AI round. Never advance the combat or player RNG.
      const observedAim = opts.observedAim === true && WEAPONS;
      let sightTracks = observedAim ? new WeakMap() : null;
      let sightNoise = observedAim ? new Braid.Rng(seed ^ 0x70ea31) : null;
      var spreadRng = WEAPONS && opts.aiSpread !== false ? new Braid.Rng(seed ^ 0x6b3f912d) : null;
      // rt.reset starts a new battle clock: rewind this stream with it. The
      // combat RNG is reset separately by Runtime.prototype.reset.
      rt.resetSpread = function (s) {
        if (observedAim) {
          sightTracks = new WeakMap();
          sightNoise = new Braid.Rng((s == null ? 1 : s) ^ 0x70ea31);
        }
        spreadRng =
          WEAPONS && opts.aiSpread !== false ? new Braid.Rng((s == null ? 1 : s) ^ 0x6b3f912d) : null;
      };
      rt.flags.weapons = WEAPONS;
      /* areaFire (Ivan 2026-12-31): a round fired into a beaten zone (no seen target), and a tank machine gun's sweep,
         can strike a man it actually passes: one within a man's half width of the round's line, short of the zone's
         far edge, with nothing in between, at a height his body shows. The line is the round's own (its weapon's
         group, showRound); the height is the same group about the aim, a standing man's head over the believed spot.
         Before, those rounds only frightened men near the zone and never wounded anyone. Needs weapons and the AI
         spread stream (the group). Off here by default; on in the Lab and the game (?areaFire=0 off). */
      var AREA_FIRE = opts.areaFire === true && WEAPONS && !!spreadRng;
      rt.flags.areaFire = AREA_FIRE;
      /* ammoLoad (Ivan 2026-12-31): a man carries his weapon's basic load, and a reload takes a magazine (a clip, a
         belt) from it. Before, every reload was a full magazine from nowhere and nobody ever ran out. A man with
         his last magazine spent is dry (his ammo stays 0, which every tactic already reads as not able to fire):
         a squadmate near him with the same weapon and two magazines or more to spare passes him one, and he takes
         what is left on a fallen man of his side with the same weapon lying beside him. Fresh men come with a full
         load. A gun in a nest keeps its own belts (nests.js); the medic's pistol is not counted. Needs weapons.
         Off here by default; on in the Lab and the game (?ammoLoad=0 off). */
      var AMMO_LOAD = opts.ammoLoad === true && WEAPONS;
      rt.flags.ammoLoad = AMMO_LOAD;
      /* lossShock (Ivan 2026-12-31): a man who sees a comrade fall near him, or hears him cry out, is shaken: his
         stress rises, most for a man of his own squad close by (lossSeen in braid.js). Before, only rounds at
         himself frightened a man; a squadmate killed beside him changed nothing. Off here by default; on in the Lab
         and the game (?lossShock=0 off). */
      var LOSS_SHOCK = opts.lossShock === true;
      rt.flags.lossShock = LOSS_SHOCK;
      /* nestShield (Ivan 2026-12-31: "tank machine guns / small arms should only suppress mg nests not kill the
         gunner but larger weapons can"): a man at a nest's gun (gunner or assistant) whom a rifle, machine gun or
         pistol round would strike, a tank's machine gun's too, is only pinned by it, while the round comes from in
         front of the nest (within 90 degrees of its embrasure: nests.shields). Grenades, satchels, shells, mortars,
         bombs and an aircraft's guns still kill him, and small arms from his flank or rear. Off here by default; on
         in the Lab and the game (?nestShield=0 off). */
      var NEST_SHIELD = opts.nestShield === true;
      rt.flags.nestShield = NEST_SHIELD;
      /* closeQuarters (Ivan 2026-12-31, logic review item 13): close in, a fight is decided close in.
         - Point blank: an aimed round at a man within CLOSE_M (8 m) hits more often the nearer he is, up to four
           tries' worth at arm's length (1 - (1 - p)^k, k from 1 at 8 m to 5 at 0 m). Before, the roll at 2 m was
           the one at 60 m.
         - Hand to hand: a man with an empty or reloading weapon and an enemy he sees on his feet within MELEE_M
           (2.5 m: two men pressed together stand about 2 m apart) goes for him with the butt or the bayonet, once every 1.2 s: 45% of the time a blow to the body or
           the head (damage as a torso hit, 30-50). He shouts as he goes in.
         The played man's own trigger is left to him. Off here by default; on in the Lab and the game
         (?closeQuarters=0 off). */
      var CLOSE_QUARTERS = opts.closeQuarters === true,
        CLOSE_M = 8,
        MELEE_M = 2.5;
      rt.flags.closeQuarters = CLOSE_QUARTERS;
      function closeOdds(p, d) {
        if (!CLOSE_QUARTERS || !(d < CLOSE_M) || !(p > 0)) return p;
        return 1 - Math.pow(1 - Math.min(p, 1), 1 + 4 * (1 - d / CLOSE_M));
      }
      function melee(b) {
        if (time < (b.meleeAt || 0) || b.idx === rt.player || b.role === ROLE.medic || !b.visible) return;
        var foe = null,
          fd = MELEE_M;
        b.visible.forEach(function (idx) {
          var o = bodyAt(idx);
          if (!o || !o.alive || o.downed || o.side === b.side) return;
          var d = dist(b.x, b.z, o.x, o.z);
          if (d < fd) {
            fd = d;
            foe = o;
          }
        });
        if (!foe) return;
        b.meleeAt = time + 1.2;
        stats.melee = (stats.melee || 0) + 1;
        sound({ kind: 'callout', event: 'melee', x: b.x, z: b.z, side: b.side, from: b.idx });
        if (rng.next() >= 0.45) {
          rt.signal(foe.idx, 'suppressed', { x: b.x, z: b.z });
          return;
        }
        stats.meleeHits = (stats.meleeHits || 0) + 1;
        strike(b, foe, { part: rng.next() < 0.2 ? 'head' : 'torso', damage: 30 + 20 * rng.next() });
      }
      /* radioMan (Ivan 2026-12-31, logic review item 12): a squad's radio is its sergeant's. While the squad has a
         living sergeant on his feet (the one it has, or the man who takes over: braid.js ensureLeader), orders and
         reports go by radio as before; without one they go as a runner or by voice, by distance, and past the
         runner's range (180 m) they do not arrive. A radio message is also lost now and then (5%); orders are sent
         again (core/tactics.js) and reports go on. Before, every squad heard HQ after 1.4 s whoever was left. Off
         here by default; on in the Lab and the game (?radioMan=0 off). */
      if (opts.radioMan === true) rt.flags.radioMan = true;
      /* newCallouts (Ivan 2026-12-31: "We have some voice clips we can use for some of these too"): the men say what
         the logic review's new rules make happen, with the voice set (Assets/audio/manifest.json callouts; audio.js
         plays a world callout, with its own per-man and per-squad spacing). Running dry, the last magazine, passing
         and taking one, taking a fallen man's, a comrade shaken by a fall, the sergeant falling, a nest's gunner
         pinned. A line the manifest has no clip for yet is simply not heard. Presentation only: the battle is the same
         either way. Off here by default; on in the Lab and the game (?newCallouts=0 off). */
      var NEW_CALLOUTS = opts.newCallouts === true;
      rt.flags.newCallouts = NEW_CALLOUTS;
      // newCallouts: he says this line, at most once in gap seconds (6 by default).
      function callout(b, event, gap) {
        if (!NEW_CALLOUTS || !b || !b.alive || b.downed) return;
        var at = b.lineAt || (b.lineAt = {});
        if (at[event] != null && time - at[event] < (gap || 6)) return;
        at[event] = time;
        sound({ kind: 'callout', event: event, x: b.x, z: b.z, side: b.side, from: b.idx });
      }
      /* squadReports (Ivan 2026-12-31, logic review item 8): a squad counts a man lost only once one of its men saw
         him fall, heard him (within 20 m), or came upon him lying (within 20 m, or with a line to him); and it reads a
         man's stress only while he is in touch with a squadmate (sees or hears one), keeping the last it knew
         otherwise (braid.js syncGroup). Before, the squad read every man's true state each think, 150 m off and out
         of sight too, and its withdraw decision ran on that. Off here by default; on in the Lab and the game
         (?squadReports=0 off). */
      var SQUAD_REPORTS = opts.squadReports === true;
      if (SQUAD_REPORTS) rt.flags.squadReports = true;
      var unknownLoss = [];
      // squadReports: does a living man of his squad see or hear him fall (or lie)? The squad then knows.
      function squadSees(victim, stance, cone) {
        var all = bodyList(victim.side, true);
        for (var k = 0; k < all.length; k++) {
          var w = all[k];
          if (w === victim || w.downed || w.squad !== victim.squad || isBlind(w)) continue;
          var d = dist(w.x, w.z, victim.x, victim.z);
          if (d <= 20) return w;
          if (d > 120) continue;
          if (
            cone &&
            d > 12 &&
            ((victim.x - w.x) * Math.sin(w.heading) + (victim.z - w.z) * Math.cos(w.heading)) / (d || 1) <
              focusCos(w)
          )
            continue;
          if (los(w.x, w.z, victim.x, victim.z, w.stance, stance)) return w;
        }
        return null;
      }
      function lossWitnessed(victim, stance) {
        if (squadSees(victim, stance, true)) {
          rt.lossKnown(victim.idx, true);
          var at = unknownLoss.indexOf(victim);
          if (at >= 0) unknownLoss.splice(at, 1);
        } else {
          rt.lossKnown(victim.idx, false);
          if (unknownLoss.indexOf(victim) < 0) unknownLoss.push(victim);
        }
      }
      /* trackMotion (Ivan 2026-12-31, logic review item 10): a man seen moving is seen with his movement, so the track
         of him carries it: his contact report says which way he was going, and the belief of him runs on along it
         for up to 2 s once he is out of sight (bestTrack). Before, every seen track stood still. Off here by default;
         on in the Lab and the game (?trackMotion=0 off). */
      var TRACK_MOTION = opts.trackMotion === true;
      rt.flags.trackMotion = TRACK_MOTION;
      /* friendSight (Ivan 2026-12-31, logic review item 6; his 12-07 rule that a man has to SEE squadmates run): a
         man keeps track of a friend within 45 m only if he hears him (within 20 m) or sees him (within 12 m, or in his
         field of view, with a line to him), and takes him for withdrawing only if he sees him going back on his feet.
         Before, every friend within 45 m was known through walls, with his intent read directly. Feeds the cut-off
         checklist and sawWithdraw. Off here by default; on in the Lab and the game (?friendSight=0 off). */
      var FRIEND_SIGHT = opts.friendSight === true;
      rt.flags.friendSight = FRIEND_SIGHT;
      /* seenFriends (Ivan 2026-12-31, logic review item 5): a man holds his fire, or keeps his grenade, only for the
         friends he knows are there: one within 20 m (he hears him) or one he has a line to. Before, both checks read
         every friend's true position, seen or not, so nobody ever fired through, or threw onto, a friend he could not
         have known about. A friend he has no line to is also out of the round's way (the world's rounds strike only men
         a line reaches), so the honest blue-on-blue this allows is a grenade bursting by a friend he did not know was
         there. Off here by default; on in the Lab and the game (?seenFriends=0 off). */
      var SEEN_FRIENDS = opts.seenFriends === true;
      rt.flags.seenFriends = SEEN_FRIENDS;
      // seenFriends: he says this line (audio.js plays it), at most once in gap seconds. Presentation only.
      function sayFriend(b, event, gap) {
        if (!b || !b.alive || b.downed) return;
        var at = b.lineAt || (b.lineAt = {});
        if (at[event] != null && time - at[event] < gap) return;
        at[event] = time;
        sound({ kind: 'callout', event: event, x: b.x, z: b.z, side: b.side, from: b.idx });
      }
      function knowsFriend(b, m) {
        return dist(b.x, b.z, m.x, m.z) <= 20 || los(b.x, b.z, m.x, m.z, b.stance, m.stance);
      }
      /* fleeSilence (Ivan 2026-12-31, logic review item 7): a man who has broken or panics runs; he no longer calls
         what he sees or hears up to his squad. Before, a man fleeing still sent every contact report. A man falling
         back on an order still reports. Off here by default; on in the Lab and the game (?fleeSilence=0 off). */
      if (opts.fleeSilence === true) rt.flags.fleeSilence = true;
      /* deathSight (Ivan 2026-12-31, logic review item 11): an enemy learns a man is down or dead only if he sees it
         happen: within 12 m, or in his field of view (the perception cone), with a line to him; the man who shot him
         always knows. Before, every enemy within 120 m with a line knew it, whichever way he faced. Off here by
         default; on in the Lab and the game (?deathSight=0 off). */
      var DEATH_SIGHT = opts.deathSight === true;
      rt.flags.deathSight = DEATH_SIGHT;
      // deathSight: he says this line (audio.js plays it), at most once in gap seconds. Presentation only.
      function sayDeath(b, event, gap) {
        if (!b || !b.alive || b.downed) return;
        var at = b.lineAt || (b.lineAt = {});
        if (at[event] != null && time - at[event] < gap) return;
        at[event] = time;
        sound({ kind: 'callout', event: event, x: b.x, z: b.z, side: b.side, from: b.idx });
      }
      function seesFall(w, victim, stance, attacker) {
        if (attacker === w) return true;
        if (isBlind(w)) return false;
        var d = dist(w.x, w.z, victim.x, victim.z);
        if (d >= 120) return false;
        if (
          DEATH_SIGHT &&
          d > 12 &&
          ((victim.x - w.x) * Math.sin(w.heading) + (victim.z - w.z) * Math.cos(w.heading)) / (d || 1) <
            focusCos(w)
        )
          return false;
        return los(w.x, w.z, victim.x, victim.z, w.stance, stance);
      }
      // nestShield: does the nest keep this small-arms round, from (x, z), off him? Counted when it does.
      function nestShields(m, x, z) {
        if (!NEST_SHIELD || !m.gun || !nests || !nests.shields(m, x, z)) return false;
        stats.nestSaves = (stats.nestSaves || 0) + 1;
        callout(m, 'pinned', 8);
        return true;
      }
      if (opts.objectiveSight === true) rt.flags.objectiveSight = true; // seeObjectives(), off by default
      if (opts.lastOrder === true) rt.flags.lastOrder = true; // he goes by the order he last sent, off by default here
      /* burstStop:false: a burst fires all of its tick's rounds at the man it
       began on, even after an earlier round of it puts him down or kills
       him. On: it stops there (fireBody). Only with weapons: the old rifle
       fires one round a tick. */
      var BURST_STOP = opts.burstStop !== false;
      rt.flags.burstStop = BURST_STOP;
      /* sightReact:false: a man fires aimed rounds at an enemy the tick his
       perception first shows him (up from cover, round a corner). On (Ivan
       2026-12-14): he first makes the man out, the main game's recognition
       time (engagement.js REACT: 0.7 s a rifleman, times his own react,
       which carries the role and TAC), and 0.55 of it (PREWARNED_REACT) for
       a man he has seen before. Every soldier, either side; not the
       player's own trigger. */
      var SIGHT_REACT = opts.sightReact !== false;
      rt.flags.sightReact = SIGHT_REACT;
      /* sightFloor:false (Lab ?sightFloor=0): a man he has seen before, back in sight after more than
       SIGHT_LOST s out of it, is made out in SIGHT_REACT_S x react x SIGHT_PREWARNED, about 0.1 s, under one
       tick, so he fires on the next tick (pop-up census, #905 7860017831). On (Ivan 2026-12-19, test for
       Kit): that wait is at least SIGHT_FLOOR_S. Only with sightReact; a fresh sighting is unchanged, and a
       break of SIGHT_LOST s or less still keeps the old sighting (no wait). */
      var SIGHT_FLOOR = SIGHT_REACT && opts.sightFloor !== false;
      rt.flags.sightFloor = SIGHT_FLOOR;
      /* reacquire (Ivan 2026-12-21, pop-up census #905 7860017831 suggestion 2): a man out of his sight for
       REACQ_S s or more is made out again when he comes back (sightDelay for a man seen before, at least
       SIGHT_FLOOR_S with sightFloor), not only after SIGHT_LOST s; a shorter break still keeps the sighting.
       Off here by default, so headless judges and audits are unchanged; on in the Lab (?reacquire=0 off).
       Only with sightReact. */
      var REACQUIRE = SIGHT_REACT && !!opts.reacquire;
      rt.flags.reacquire = REACQUIRE;
      /* popSettle (Ivan 2026-12-21, census suggestion 3): a man new in his sight, or back in it after any
       break, is not where his rifle last pointed (he rose from prone, came round a corner), so once he is
       made out his rifle settles on him POP_SETTLE_S s before an aimed round, even with no swing of the
       body (aimSettle). Off here by default; on in the Lab (?popSettle=0 off). Only with sightReact; not
       the player's own trigger. */
      var POP_SETTLE = SIGHT_REACT && !!opts.popSettle;
      rt.flags.popSettle = POP_SETTLE;
      /* aimSettle:false: a man fires the tick his body comes within ~11
       degrees of his aim, however far he swung to get there. On (Ivan
       2026-12-14): a swing of the rifle onto a new aim takes AIM_SETTLE s a
       radian to settle (a quarter turn ~0.55 s, a man behind him ~1.1 s)
       before he fires, aimed or suppressive. Not the player's own trigger. */
      var AIM_SETTLE_ON = opts.aimSettle !== false;
      rt.flags.aimSettle = AIM_SETTLE_ON;
      /* trackBack:false: dropNotBack and pressOn judge "behind him" only along
       his task's direction. On: also cover back over the ground he made in
       the last 4-8 s (his own track), on any task but a withdrawal. */
      rt.flags.trackBack = opts.trackBack !== false;
      /* trackBackAside:false: trackBack sees only cover nearer his place of 4-8 s ago. On: also cover more than
         3 m back along his own track that turns him back the way he came (soldier tactics undoesGround). */
      rt.flags.trackBackAside = opts.trackBackAside !== false;
      /* wayBack (Ivan 2026-12-21, #1082 census): on the attack, at a far threat and not under fire, dropNotBack
         also judges "behind him" along the way he is actually going (the next point of his planned path), not
         only his task's straight line. A trench's way out can run opposite to the line to the goal: men took
         cover 8-18 m along it, then walked back past where they started to leave it. Off here by default;
         on in the Lab (?wayBack=0 off). */
      rt.flags.wayBack = !!opts.wayBack;
      /* stayHere (Ivan 2026-12-21, #1082 census, meeting-7 us-s2-m0): a squad searching for fire it heard
         tells the men not on the search to stay where they are. Sent by runner, the order arrived 12 s late
         carrying the place each man stood when it was sent, and pulled men back 15 m from where they had since
         gone. On: it is the place he is at when it reaches him. Off here by default; on in the Lab
         (?stayHere=0 off). */
      rt.flags.stayHere = !!opts.stayHere;
      /* scoutSearch (Ivan 2026-12-21, #1082 7911572823): a squad holding a building that searches for fire
         it heard sends only its scout out of the building; the other man of the search pair stays at his post.
         He left his window and was called straight back when the enemy came in sight. Off here by default;
         on in the Lab (?scoutSearch=0 off). */
      rt.flags.scoutSearch = !!opts.scoutSearch;
      /* scoutHold (Ivan 2026-12-21): when a squad's search meets the enemy, a searcher who sees him himself stays
         out as a forward observer, down where he is, while he keeps the enemy in sight and is not under heavy
         fire; then his squad's task brings him back. Before, the end of the search walked him straight back.
         trenchAhead (Ivan 2026-12-21): on the attack at a far threat, a man out of a trench takes cover ahead or
         beside him rather than a trench place behind him (fresh men dashed back into the trench they had just
         left). Both off here by default; on in the Lab (?scoutHold=0, ?trenchAhead=0 off). */
      rt.flags.scoutHold = !!opts.scoutHold;
      rt.flags.trenchAhead = !!opts.trenchAhead;
      rt.flags.downedMedicSight = DOWNED_SIGHT; // read-only, for the Lab and checks
      /* settleSafe:false: a man lying down shuffles clear of a wall (settleProne)
       even into a live friendly grenade's 13 m. On: not into it. */
      var SETTLE_SAFE = opts.settleSafe !== false;
      rt.flags.settleSafe = SETTLE_SAFE;
      /* dragFollow:false: a man hauled into a wall's clearance stops there
       while his dragger walks on, and the dragger goes back to him at
       1.6 m: the two shuffled on the spot. On: the hauled man slides along
       the wall, and the dragger hauls on while he is within 2.2 m. */
      var DRAG_FOLLOW = opts.dragFollow !== false;
      rt.flags.dragFollow = DRAG_FOLLOW;
      /* casualtyKeep:false: who a helper goes to is chosen afresh every tick
       (he turned between two men, and lost a man he went out of sight of).
       On: the man he had in the last 3 s he keeps knowing of and prefers. */
      var CAS_KEEP = opts.casualtyKeep !== false;
      rt.flags.casualtyKeep = CAS_KEEP;
      /* haulDone:false: a man hauling a casualty to shelter hauls on toward a
       point the world cannot take him to (by a wall) until 20 s pass. On:
       at the end of the way he can go, the haul is done. */
      rt.flags.haulDone = opts.haulDone !== false;
      rt.flags.care = CARE;
      rt.flags.estimate = ESTIMATE;
      rt.flags.recover = RECOVER;
      rt.flags.windowPosts = WINDOW_POSTS;
      rt.flags.finishOff = FINISH_OFF;
      rt.flags.variety = VARIETY;
      rt.flags.medicKit = MEDIC_KIT;
      rt.flags.selfAid = SELF_AID;
      rt.flags.patchUp = PATCH_UP;
      rt.flags.medicSmoke = MEDIC_SMOKE;
      if (RETREAT_SMOKE) rt.flags.retreatSmoke = true;
      if (SMOKE_TYPES) rt.flags.smokeTypes = true;
      if (BLENDKORPER) rt.flags.blendkorper = true;
      if (M15_WEAPON) rt.flags.m15Weapon = true;
      if (SMOKE_CRAFT) rt.flags.smokeCraft = true;
      rt.flags.medicRoute = MEDIC_ROUTE;
      rt.flags.getUpClean = GET_UP_CLEAN;
      rt.flags.dragFixes = DRAG_FIXES;
      /* medicNerve:false: a medic breaks under fire like anyone near the end
       of his nerve. On: with a man down within 25 m he keeps going to him
       (he still goes to ground when he is hit badly). */
      rt.flags.medicNerve = CARE && opts.medicNerve !== false;
      rt.tactics = Tactics;
      rt.doctrine = Tactics.doctrine(opts.doctrine);
      var rng = new Braid.Rng((seed ^ 0x51f15e) >>> 0);

      /* Battlefield geometry: tall hedges, low walls, enterable trenches,
   one-man foxholes and craters. Every feature has a tactical consequence. */
      rt.mapSize = size;
      var nestPlaces =
        opts.armor && Nests && opts.nests !== false && country && country.nests ? country.nests : [];
      var terrain = Terrain.create({
        destruction: opts.destruction === true,
        size: size,
        watercourse: country && country.watercourse,
        scenery: country && country.scenery,
        ...(sharedView ? { observationLand: country || {} } : {}),
        roads: country ? country.roads : [],
        features: country
          ? nestPlaces.length
            ? country.features
                // No tree or shell hole where one stands.
                .filter(function (f) {
                  return !(
                    f.r &&
                    nestPlaces.some(function (n) {
                      return dist(f.x, f.z, n.x, n.z) < f.r + 5;
                    })
                  );
                })
                .concat(Nests.features(nestPlaces))
            : country.features
          : [
              { type: 'hedge', x: 60, z: 250, r: 7, h: 2.2 },
              { type: 'hedge', x: 440, z: 250, r: 7, h: 2.2 },
              { type: 'hedge', x: 85, z: 120, r: 5, h: 2.1 },
              { type: 'hedge', x: 415, z: 120, r: 5, h: 2.1 },
              { type: 'hedge', x: 85, z: 380, r: 5, h: 2.1 },
              { type: 'hedge', x: 415, z: 380, r: 5, h: 2.1 },
              { type: 'hedge', x: 250, z: 80, r: 5, h: 2.1 },
              { type: 'hedge', x: 250, z: 420, r: 5, h: 2.1 },
              { type: 'wall', x: 120, z: 205, r: 5, h: 1.15 },
              { type: 'wall', x: 380, z: 205, r: 5, h: 1.15 },
              { type: 'wall', x: 120, z: 295, r: 5, h: 1.15 },
              { type: 'wall', x: 380, z: 295, r: 5, h: 1.15 },
              { type: 'wall', x: 180, z: 250, r: 3.5, h: 1.1 },
              { type: 'wall', x: 320, z: 250, r: 3.5, h: 1.1 },
              { type: 'wall', x: 180, z: 185, r: 3, h: 1.05 },
              { type: 'wall', x: 320, z: 185, r: 3, h: 1.05 },
              { type: 'wall', x: 180, z: 315, r: 3, h: 1.05 },
              { type: 'wall', x: 320, z: 315, r: 3, h: 1.05 },
              { type: 'wall', x: 120, z: 175, r: 3, h: 1.1 },
              { type: 'wall', x: 380, z: 175, r: 3, h: 1.1 },
              { type: 'wall', x: 120, z: 325, r: 3, h: 1.1 },
              { type: 'wall', x: 380, z: 325, r: 3, h: 1.1 },
              { type: 'trench', x: 95, z: 215, x2: 185, z2: 215, w: 2.4, depth: 1.5 },
              { type: 'trench', x: 95, z: 285, x2: 185, z2: 285, w: 2.4, depth: 1.5 },
              { type: 'trench', x: 315, z: 215, x2: 405, z2: 215, w: 2.4, depth: 1.5 },
              { type: 'trench', x: 315, z: 285, x2: 405, z2: 285, w: 2.4, depth: 1.5 },
              { type: 'trench', x: 220, z: 250, x2: 280, z2: 250, w: 2.4, depth: 1.5 },
              { type: 'foxhole', x: 90, z: 215, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 190, z: 215, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 90, z: 285, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 190, z: 285, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 310, z: 215, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 410, z: 215, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 310, z: 285, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 410, z: 285, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 200, z: 250, r: 1.8, depth: 1.4 },
              { type: 'foxhole', x: 300, z: 250, r: 1.8, depth: 1.4 },
              { type: 'crater', x: 140, z: 250, r: 3.2, depth: 0.8 },
              { type: 'crater', x: 360, z: 250, r: 3.2, depth: 0.8 },
              { type: 'crater', x: 250, z: 170, r: 3.2, depth: 0.8 },
              { type: 'crater', x: 250, z: 330, r: 3.2, depth: 0.8 }
            ].concat(mapStructures()),
        isOccupied: isClaimed,
        indoors: opts.indoors !== false,
        windowPosts: WINDOW_POSTS,
        postsOnly: opts.postsOnly !== false
      });

      /* Rectangular terrain: concrete walls, hedgerows, farm buildings. Mirrored
       on both axes so neither side owns the better ground. */
      function mapStructures() {
        var out = [];
        function mirror4(f) {
          [
            [1, 1],
            [-1, 1],
            [1, -1],
            [-1, -1]
          ].forEach(function (m) {
            var g = {};
            for (var k in f) g[k] = f[k];
            g.x = 250 + (f.x - 250) * m[0];
            g.z = 250 + (f.z - 250) * m[1];
            if (m[0] * m[1] < 0) g.a = -(f.a || 0);
            out.push(g);
          });
        }
        /* The farmhouses face both ways alike (two windows and a door on
         each long side, blind gable ends), so the mirrored field stays
         fair; the sheds have doors and no windows. */
        var farmWin = FEW_WINDOWS ? { front: 2, back: 2, ends: 0 } : null,
          shedWin = FEW_WINDOWS ? { front: 0, back: 0, ends: 0 } : null;
        Terrain.building({
          x: 120,
          z: 250,
          w: 22,
          d: 14,
          a: 0,
          doors: ['front', 'back'],
          windows: farmWin
        }).forEach(function (p) {
          out.push(p);
        });
        Terrain.building({
          x: 380,
          z: 250,
          w: 22,
          d: 14,
          a: 0,
          doors: ['front', 'back'],
          windows: farmWin
        }).forEach(function (p) {
          out.push(p);
        });
        [110, 390].forEach(function (z) {
          Terrain.building({
            x: 250,
            z: z,
            w: 11,
            d: 8,
            a: 0,
            doors: ['front', 'back'],
            kind: 'shed',
            windows: shedWin
          }).forEach(function (p) {
            out.push(p);
          });
        });
        // Concrete yard walls flank the central trench; two more pairs screen the lanes.
        out.push({ type: 'cwall', x: 250, z: 234, hw: 12, hd: 0.55, a: 0, h: 1.35 });
        out.push({ type: 'cwall', x: 250, z: 266, hw: 12, hd: 0.55, a: 0, h: 1.35 });
        mirror4({ type: 'cwall', x: 205, z: 198, hw: 7, hd: 0.55, a: 0, h: 1.35 });
        // Field hedgerows with a wide gate in the middle.
        mirror4({ type: 'hedgerow', x: 130, z: 160, hw: 40, hd: 1.7, a: 0, h: 2.0 });
        // Shell holes across the approach fields: the cover a real field gives.
        [
          [140, 130],
          [195, 145],
          [100, 175],
          [165, 190],
          [215, 175],
          [60, 140],
          [235, 130],
          [80, 205]
        ].forEach(function (p) {
          mirror4({ type: 'crater', x: p[0], z: p[1], r: 2.6, depth: 0.7 });
        });
        return out;
      }

      /* Cover claims: every body, and the cover spot each is committed to, is
       a reserved point. Rebuilt once per simulated step. */
      /* 3.8 m: men in cover keep an interval, so one grenade or burst does not
       take two. (2.5 m let neighbours take adjacent wall spots shoulder to
       shoulder.) */
      var CLAIM_R2 = 3.8 * 3.8;
      /* Claims are read live: men and their committed cover spots, as they
       are at the moment of asking. (A list cached per world tick missed a
       spot committed earlier in the same tick, so two men could pick it.)
       `skipMoving` leaves out men who are passing through. */
      function claimedBy(x, z, exceptId, skipMoving) {
        if (claimOpen) return claimedFast(x, z, exceptId, skipMoving);
        var f = rt.f;
        for (var k = 0; k < order.length; k++) {
          var b = bodies[order[k]];
          if (!b.alive || b.downed || b.id === exceptId) continue;
          var dx, dz;
          if (!(skipMoving && b.moving)) {
            dx = b.x - x;
            dz = b.z - z;
            if (dx * dx + dz * dz < CLAIM_R2) return true;
          }
          var i = b.idx;
          if (f.coverSetAt[i] > 0 && time - f.coverSetAt[i] < 10) {
            dx = f.coverX[i] - x;
            dz = f.coverZ[i] - z;
            if (dx * dx + dz * dz < CLAIM_R2) return true;
          }
        }
        return false;
      }
      function isClaimed(x, z, exceptId) {
        return claimedBy(x, z, exceptId, false);
      }
      /* claimIndex (Ivan 2026-12-22, outside profile of #1089 32811dc: in a fight the roster scan above was
       about half the time of every cover search, ~12,000 men read a tick in Meeting). While the runtime
       thinks (rt.step) no man moves, falls or gets up: the world changes bodies only in perception, execute
       and the other steps around it. So for that span the men's positions are copied once into flat arrays
       and every claim question reads those, with the cover spots still read live from the runtime (they
       change while men think). The answer is the same as claimedBy's for every question, and a battle plays
       out the same (braid/claim-index-check.cjs). claimIndex:false: the roster scan for every question. */
      var CLAIM_INDEX = opts.claimIndex !== false,
        claimOpen = false, // inside rt.step: the copy may be used
        claimN = -1, // men in the copy; -1: not taken yet this step
        claimIdx = new Int32Array(0),
        claimX = new Float64Array(0),
        claimZ = new Float64Array(0),
        claimMoving = new Uint8Array(0),
        claimIds = [];
      function claimSnapshot() {
        var n = order.length;
        if (claimIdx.length < n) {
          var cap = Math.max(64, n * 2);
          claimIdx = new Int32Array(cap);
          claimX = new Float64Array(cap);
          claimZ = new Float64Array(cap);
          claimMoving = new Uint8Array(cap);
        }
        var m = 0;
        for (var k = 0; k < n; k++) {
          var b = bodies[order[k]];
          if (!b.alive || b.downed) continue;
          claimIdx[m] = b.idx;
          claimX[m] = b.x;
          claimZ[m] = b.z;
          claimMoving[m] = b.moving ? 1 : 0;
          claimIds[m] = b.id;
          m++;
        }
        claimIds.length = m;
        claimN = m;
      }
      function claimedFast(x, z, exceptId, skipMoving) {
        if (claimN < 0) claimSnapshot();
        var f = rt.f,
          setAt = f.coverSetAt,
          cx = f.coverX,
          cz = f.coverZ;
        for (var k = 0; k < claimN; k++) {
          if (claimIds[k] === exceptId) continue;
          var dx, dz;
          if (!(skipMoving && claimMoving[k])) {
            dx = claimX[k] - x;
            dz = claimZ[k] - z;
            if (dx * dx + dz * dz < CLAIM_R2) return true;
          }
          var i = claimIdx[k];
          if (setAt[i] > 0 && time - setAt[i] < 10) {
            dx = cx[i] - x;
            dz = cz[i] - z;
            if (dx * dx + dz * dz < CLAIM_R2) return true;
          }
        }
        return false;
      }

      var objectives = country
        ? country.objectives
        : [
            { id: 'A', x: 120, z: 250, r: 30 },
            { id: 'B', x: 250, z: 250, r: 34 },
            { id: 'C', x: 380, z: 250, r: 30 }
          ];
      for (var oi = 0; oi < objectives.length; oi++) {
        var o = objectives[oi];
        o.owner = 'neutral';
        if (twinValleys && (o.id === 'S' || o.id === 'N')) {
          o.owner = (o.id === 'N') === !!opts.swap ? 'us' : 'ge';
          o.id = o.owner.toUpperCase();
        }
        rt.defineObjective({
          id: o.id,
          owner: o.owner,
          x: o.x,
          z: o.z,
          r: o.r,
          priority: o.priority || (o.id === 'B' ? 1.35 : 1)
        });
        o.progress = { us: 0, ge: 0 };
      }

      var bodies = Object.create(null);
      var order = [];
      // The roster, authored orders and transport all follow the runtime's
      // parent. The soldier's original id stays stable through a transfer.
      rt.adapter.squadChanged = function (id, squad) {
        var b = bodies[id];
        if (!b) return;
        b.squad = squad;
        b.nav = b.rs = b.sectorBounds = null;
      };
      var effects = [];
      var grenades = [];
      var smokes = [];
      var smokeLaunches = {}; // last physically executed request per squad and place in the wall
      var stats = {
        ammo: { dry: 0, shared: 0, picked: 0 }, // ammoLoad: reloads that found nothing, magazines passed, loads picked up
        shots: 0,
        hits: 0,
        grenadesThrown: 0,
        grenadeKills: 0,
        grenadeHits: 0,
        hitsBy: { head: 0, torso: 0, arm: 0, leg: 0 },
        weapons: {}, // by model: shots, hits, kills, suppressed, hitRange (sum of m), near (hits within 50 m)
        smokes: 0,
        explosions: 0,
        kills: { us: 0, ge: 0 },
        captures: [],
        history: [],
        care: {
          downed: { us: 0, ge: 0 },
          diedOfWounds: { us: 0, ge: 0 },
          saved: { us: 0, ge: 0 },
          returned: { us: 0, ge: 0 },
          treated: 0,
          /* drags: every time a man takes hold of a casualty to drag him (AI or the player; a haul that loses its
             grip and takes it again counts again). dragPlans (summary): AI haul plans, a shelter chosen
             (rt.metrics.dragStarts). Two measures, not one count disagreeing. */
          drags: 0,
          // The played medic's pistol (medicProtect): rounds fired while protected, and how many cost him it.
          medicRounds: 0,
          medicForfeits: 0,
          patched: 0, // men on their feet dressed by a medic, with the boost (PATCH_UP)
          selfAid: 0, // medics who dressed their own wound, with the boost
          screens: 0, // smoke grenades thrown by medics to screen a man down (MEDIC_SMOKE)
          safeRoutes: 0 // ways planned out of the enemy's sight (MEDIC_ROUTE)
        }
      };
      var time = 0;
      var ended = false;
      var winner = null;
      var nextHistory = 30;
      var nextTacSample = 0;
      var tactical = {
        samples: 0,
        contactSamples: 0,
        exposedSamples: 0,
        shelteredSamples: 0,
        suppressedSamples: 0,
        movingContactSamples: 0,
        coverActionSamples: 0,
        firstContactAt: null,
        firstShelteredAt: null
      };

      function sideName(side) {
        return side === 0 ? 'us' : 'ge';
      }
      // Alive and on his feet: not lying wounded. Holds ground, ends battles.
      function fightingList(side) {
        return bodyList(side, true).filter(function (b) {
          return !b.downed;
        });
      }
      function bodyList(side, aliveOnly) {
        var out = [];
        for (var k = 0; k < order.length; k++) {
          var b = bodies[order[k]];
          if (side != null && b.side !== side) continue;
          if (aliveOnly && !b.alive) continue;
          out.push(b);
        }
        return out;
      }
      function segmentHitsCircle(ax, az, bx, bz, cx, cz, r, inclusive) {
        var dx = bx - ax,
          dz = bz - az;
        var len2 = dx * dx + dz * dz || 1e-9;
        var t = clamp(((cx - ax) * dx + (cz - az) * dz) / len2, 0, 1);
        var px = ax + dx * t - cx,
          pz = az + dz * t - cz;
        return inclusive ? Math.sqrt(px * px + pz * pz) <= r : px * px + pz * pz < r * r;
      }
      /* burn: s of smoke, the last 8 thinning out. grow: s to its full 8 m. fuse: s from the throw to the first smoke.
         range: m. hides: how much of the cloud nobody sees through. alpha: how dense it is drawn. */
      const SMOKE = {
        plain: { label: 'smoke', burn: [32, 32], grow: 6.5, fuse: 0, range: 75, hides: 0.85 },
        m15: { label: 'M15', burn: [30, 45], grow: 2, fuse: 4.5, range: 27, hides: 0.65, alpha: 0.42 },
        m8: { label: 'AN-M8', burn: [105, 150], grow: 6.5, fuse: 1.6, range: 27, hides: 0.85, alpha: 0.72 },
        nb39: { label: 'Nb 39B', burn: [90, 150], grow: 6.5, fuse: 4.5, range: 35, hides: 0.85, alpha: 0.72 }
      };
      if (SMOKE_CRAFT) {
        Object.assign(SMOKE.m15, { burn: SMOKE.plain.burn, hides: SMOKE.plain.hides, alpha: 0.62 });
        Object.assign(SMOKE.m8, { hides: 1, alpha: 0.85, full: true });
      }
      /* The Blendkoerper 2H: r: m, its cloud (10 to 15 yards across); burn: s, it hangs; blind: s, what it does to a
         man; weight for a throw of `range` m. */
      const BOTTLE = { r: 6, burn: [15, 20], grow: 0.5, range: 30, hides: 0.95, alpha: 0.95, blind: 45 };
      const stinging = []; // its clouds, while they hang
      /* The M15's phosphorus: as it bursts, hp within `core` m, less out to `reach`; then for `lasts` s hp a second to
         whoever is within `stay` m of it. */
      const PHOS = { damage: 45, core: 1.5, reach: 7, rains: true },
        PHOS_FIRE = { damage: 4, core: 5, reach: 5.01, rains: true, lasts: 15 };
      const burning = []; // where it burns: {x, z, side, until, next}
      const isPhos = g => M15_WEAPON && g.kind === 'smoke' && g.type === SMOKE.m15 && g.burns;
      const isBlind = b => rt.f.blindUntil[b.idx] > time;
      /* Does a cloud at (x, z), in a room or out of doors, get to a man at (mx, mz)? Walls keep it in the room it
         broke in, and out of a house but for a man at the window beside it. A hole keeps nothing out. */
      function breathes(x, z, r, mx, mz) {
        const d = dist(x, z, mx, mz);
        if (d > r) return false;
        const room = terrain.buildingAt(x, z) || null,
          his = terrain.buildingAt(mx, mz) || null;
        return room === his || (d < 2.5 && !terrain.segmentBlocked(x, z, mx, mz, 0.05));
      }
      // The grenade he throws next: `weapon` at the enemy, else to hide somebody.
      function smokeType(i, weapon) {
        if (!SMOKE_TYPES) return SMOKE.plain;
        if (rt.i.side[i] === 1) return SMOKE.nb39;
        // On a beach sergeant and scout hide behind the AN-M8 while they have one. Their M15s are the smokeFire.
        if (BEACH_M8 && (weapon ? !rt.f.smokeFire[i] : rt.f.smokes[i] > rt.f.smokeFire[i])) return SMOKE.m8;
        return rt.f.smokeReserve[i] || rt.i.role[i] === ROLE.medic ? SMOKE.m8 : SMOKE.m15;
      }
      function smokeBlocks(ax, az, bx, bz) {
        for (var k = 0; k < smokes.length; k++) {
          var s = smokes[k];
          if (segmentHitsCircle(ax, az, bx, bz, s.x, s.z, s.r * (s.hides || 0.85))) return true;
        }
        return false;
      }
      /* Through a house: a line that crosses a building, with neither end in
       it or right at its wall (1.5 m), would have to go in one opening and
       out another, across a dark room. That is not a sight line or a shot.
       A man shoots out of a window or doorway by being at it. */
      /* destruction (#1083 review, risk 3): a wall breach opens the room only where the wall is gone. A breached
       building keeps the room rule above for every line except one that crosses a breach opening (the span
       terrain.js recorded on the door: its centre, half width hw and wall angle wa), so a line through the
       intact walls and windows still has to meet the room rule, and a collapsed building (no room left) is the
       one that is skipped whole. */
      function throughBreach(B, ax, az, bx, bz) {
        if (!B.doors) return false;
        for (var k = 0; k < B.doors.length; k++) {
          var d = B.doors[k];
          if (!d.breach || !(d.hw > 0)) continue;
          var ux = Math.cos(d.wa || 0),
            uz = Math.sin(d.wa || 0),
            hw = d.hw + 0.15,
            cx = d.x - ux * hw,
            cz = d.z - uz * hw,
            ex = 2 * ux * hw,
            ez = 2 * uz * hw,
            dx = bx - ax,
            dz = bz - az,
            den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-9) continue; // parallel to the opening
          var t = ((cx - ax) * ez - (cz - az) * ex) / den,
            u = ((cx - ax) * dz - (cz - az) * dx) / den;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
        }
        return false;
      }
      function throughHouse(ax, az, bx, bz) {
        var l = buildings();
        for (var k = 0; k < l.length; k++) {
          var B = l[k],
            R = Math.max(B.hw, B.hd) + 1.5;
          if (B.collapsed) continue;
          // Quick reject: segment bounding box against the building's circle.
          if (Math.max(ax, bx) < B.x - R || Math.min(ax, bx) > B.x + R) continue;
          if (Math.max(az, bz) < B.z - R || Math.min(az, bz) > B.z + R) continue;
          var co = Math.cos(B.a || 0),
            si = Math.sin(B.a || 0);
          function loc(x, z) {
            var dx = x - B.x,
              dz = z - B.z;
            return { x: dx * co + dz * si, z: -dx * si + dz * co };
          }
          /* A man inside the room (clear of its walls by 0.6 m) sees and
           shoots out of it. Otherwise a line that crosses the room, wall
           to wall, goes in one opening and out of another: blocked. That
           includes a man standing in a doorway or pressed to a window from
           outside: he can shoot into the room, not across it and out of the
           far side. (The old rule let any end within 1.5 m of the wall
           through.) */
          var p = loc(ax, az),
            q = loc(bx, bz),
            ihw = B.hw - 0.6,
            ihd = B.hd - 0.6,
            pIn = Math.abs(p.x) <= ihw && Math.abs(p.z) <= ihd,
            qIn = Math.abs(q.x) <= ihw && Math.abs(q.z) <= ihd;
          if (pIn || qIn) {
            if (B.breached && throughBreach(B, ax, az, bx, bz)) continue;
            /* WINDOW_POSTS: a man in the room sees out only from right at a
             window or door, at its post. */
            if (WINDOW_POSTS && ((pIn && !postedOut(B, p, q)) || (qIn && !postedOut(B, q, p)))) return true;
            continue;
          }
          // Slab test: does the segment cross the room inside the walls?
          var t0 = 0,
            t1 = 1,
            ok = true,
            dx2 = q.x - p.x,
            dz2 = q.z - p.z;
          [
            [-dx2, p.x + ihw],
            [dx2, ihw - p.x],
            [-dz2, p.z + ihd],
            [dz2, ihd - p.z]
          ].forEach(function (e) {
            if (!ok) return;
            if (Math.abs(e[0]) < 1e-9) {
              if (e[1] < 0) ok = false;
              return;
            }
            var r = e[1] / e[0];
            if (e[0] < 0) t0 = Math.max(t0, r);
            else t1 = Math.min(t1, r);
            if (t0 > t1) ok = false;
          });
          if (ok) {
            if (B.breached && throughBreach(B, ax, az, bx, bz)) continue;
            return true;
          }
        }
        return false;
      }
      /* From p inside B's room (local coordinates) toward q: does the line
       leave through the wall he is posted at? His centre within 1.2 m of
       that wall's inner face, and the line crossing the face within 1.6 m
       of him along it: the opening he is at, not one across the room or
       along the wall. q in the same room, or in the wall's own line (a man
       in the doorway), always. */
      var POST_REACH = 1.2,
        POST_SPAN = 1.6;
      function postedOut(B, p, q) {
        var T = B.t || 0.55,
          fx = B.hw - T,
          fz = B.hd - T;
        if (Math.abs(q.x) <= B.hw + T && Math.abs(q.z) <= B.hd + T) return true;
        var dx = q.x - p.x,
          dz = q.z - p.z,
          tx = dx > 1e-9 ? (fx - p.x) / dx : dx < -1e-9 ? (-fx - p.x) / dx : Infinity,
          tz = dz > 1e-9 ? (fz - p.z) / dz : dz < -1e-9 ? (-fz - p.z) / dz : Infinity;
        if (tx < tz) return fx - Math.abs(p.x) <= POST_REACH && Math.abs(dz * tx) <= POST_SPAN;
        return fz - Math.abs(p.z) <= POST_REACH && Math.abs(dx * tz) <= POST_SPAN;
      }
      function los(ax, az, bx, bz, stanceA, stanceB) {
        if (smokeBlocks(ax, az, bx, bz)) return false;
        if (throughHouse(ax, az, bx, bz)) return false;
        var ea = terrain.eye(ax, az, stanceA || 'stand');
        var eb = terrain.eye(bx, bz, stanceB || 'stand');
        return terrain.los(ax, az, bx, bz, ea, eb);
      }
      function free(x, z, margin) {
        return terrain.free(x, z, margin);
      }
      function coverInfo(extId, tx, tz, radius, dx, dz, opts) {
        var b = bodies[extId];
        if (!b) return { sheltered: false, spots: [] };
        if (TRENCH_SPOTS) opts = Object.assign({ trenchSpots: true }, opts);
        return terrain.coverInfo(b, tx, tz, radius, dx, dz, opts);
      }
      function norm(x, z) {
        var d = Math.sqrt(x * x + z * z) || 1;
        return { x: x / d, z: z / d };
      }

      rt.adapter.cover = coverInfo;
      // Local queries only. The squad supplies believed threats, never enemy IDs.
      // Reject an obstructed straight proposal rather than assume a safe detour.
      if (rt.flags.routeCover) {
        rt.adapter.boundMember = function (id, x, z) {
          var b = bodies[id];
          return !!(b && b.alive && !b.downed && !b.aboard && !b.dragging && b.x === x && b.z === z);
        };
        if (rt.flags.boundedProbe) {
          // Local observation of a short leg. Check each member's own
          // terrain, sight and limits. This estimates time to the circle,
          // never elapsed passage or protection from an unseen enemy.
          rt.adapter.probeMember = function (id, x, z, point) {
            if (!rt.adapter.boundMember(id, x, z) || !free(point.x, point.z, 0.55)) return null;
            const b = bodies[id],
              dx = point.x - x,
              dz = point.z - z;
            const d = Math.hypot(dx, dz);
            if (
              d > 112 * 0.75 ||
              terrain.segmentBlocked(x, z, point.x, point.z, 0.55) ||
              !los(x, z, point.x, point.z, b.stance, 'crouch')
            )
              return null;
            const visible =
              d <= 12 || (dx * Math.sin(b.heading) + dz * Math.cos(b.heading)) / d >= focusCos(b);
            if (d <= point.r) return { seconds: 0, visible };
            // The existing bound allowance is 1.6 m/s plus 6 s. Never
            // assume a faster pace. Include the slowest sampled surface.
            const n = Math.ceil(d);
            let surface = 1;
            for (let k = 0; k <= n; k++)
              surface = Math.min(surface, terrain.moveCost(x + (dx * k) / n, z + (dz * k) / n));
            let pace = 1.6 * Math.min(1, b.speedMul ?? 1) * surface;
            if (rt.f.stress[b.idx] > 0.75) pace *= 0.82;
            if (b.climb && time < b.climb.until) pace = Math.min(pace, b.climb.dir === 'out' ? 0.9 : 1.4);
            if (b.legHits) pace *= b.legHits > 1 ? 0.35 : 0.6;
            if (!(pace > 0)) return null;
            return { seconds: (d - point.r) / pace + 6, visible };
          };
        }
        if (rt.flags.mutualSupport) {
          // Terrain and smoke against squad-supplied tracks only. Never query
          // a live opponent. A cloud cannot certify the destination as cover.
          const hidden = (x, z, p) =>
            terrain.protectedAt(x, z, 'crouch', p.x, p.z) ||
            throughHouse(p.x, p.z, x, z) ||
            !terrain.los(p.x, p.z, x, z, terrain.eye(p.x, p.z, 'stand'), terrain.eye(x, z, 'stand'));
          rt.adapter.rearShelter = (x, z, points) =>
            free(x, z, 0.55) && points.length > 0 && points.every(p => hidden(x, z, p));
          rt.adapter.screenLeg = (id, x, z, end, points) => {
            if (
              !rt.adapter.boundMember(id, x, z) ||
              !rt.adapter.rearShelter(end.x, end.z, points) ||
              terrain.segmentBlocked(x, z, end.x, end.z, 0.55)
            )
              return false;
            const steps = Math.max(1, Math.ceil(dist(x, z, end.x, end.z)));
            for (let n = 0; n < steps; n++) {
              const px = x + ((end.x - x) * n) / steps,
                pz = z + ((end.z - z) * n) / steps;
              if (!points.every(p => smokeBlocks(p.x, p.z, px, pz) || hidden(px, pz, p))) return false;
            }
            return true;
          };
          rt.adapter.rearFree = (x, z) => free(x, z, 0.55);
          rt.adapter.rearLimit = size * Math.SQRT2;
        }
        rt.adapter.boundProof = function (id, x, z, threat) {
          var b = bodies[id];
          if (!rt.adapter.boundMember(id, x, z) || b.moving) return null;
          return {
            x: b.x,
            z: b.z,
            threat: threat,
            t: rt.t,
            sheltered: threat.every(p => terrain.protectedAt(x, z, b.stance, p.x, p.z))
          };
        };
        rt.adapter.boundLeg = function (id, x, z, dx, dz, threat) {
          if (!rt.adapter.boundMember(id, x, z) || terrain.segmentBlocked(x, z, dx, dz, 0.55)) return null;
          // Sample crouched shelter at both ends and at most one metre apart.
          // This is a local estimate. Soldiers still choose how and whether to move.
          var n = Math.max(1, Math.ceil(dist(x, z, dx, dz)));
          for (var i = 0; i <= n; i++) {
            var px = x + ((dx - x) * i) / n,
              pz = z + ((dz - z) * i) / n;
            if (!threat.every(p => terrain.protectedAt(px, pz, 'crouch', p.x, p.z))) return null;
          }
          return { complete: true, supported: true, coveredEnd: true };
        };
      }
      /* The nearest danger point near his way forward that he cannot already
       see past. Returns where to stop and what to look at. */
      rt.adapter.corner = function (id, gx, gz) {
        var b = bodies[id];
        if (!b) return null;
        var pts = terrain.dangerPoints(),
          best = null,
          bd = 1e9,
          gd = dist(b.x, b.z, gx, gz);
        for (var k = 0; k < pts.length; k++) {
          var p = pts[k],
            d = dist(b.x, b.z, p.x, p.z);
          if (d > 12 || d < 2.5) continue;
          // Only corners between him and where he is going.
          if (dist(p.x, p.z, gx, gz) > gd + 2) continue;
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        if (!best) return null;
        var ux = (best.x - b.x) / bd,
          uz = (best.z - b.z) / bd;
        return { id: best.id, x: best.x, z: best.z, stopX: best.x - ux * 3, stopZ: best.z - uz * 3, d: bd };
      };
      /* A committed spot is lost only to someone else's claim or a man standing
       on it, not to a squadmate jogging past. */
      // wayBack: the next point of his planned path, or null when he walks straight or has none.
      rt.adapter.wayAhead = function (id) {
        var b = bodies[id],
          nv = b && b.nav;
        if (!nv || !nv.pts.length) return null;
        var p = nv.pts[Math.min(nv.i, nv.pts.length - 1)];
        return { x: p.x, z: p.z };
      };
      // wayBack: is he down in a trench (where getting down is real cover)?
      rt.adapter.inTrench = function (id) {
        var b = bodies[id];
        return !!b && b.trenchAxis != null;
      };
      rt.adapter.spotTaken = function (id, x, z) {
        return claimedBy(x, z, id, true);
      };
      /* Buildings, for clearing and occupying: the nearest building with doors
       within r of a point, as plain geometry (centre, half sizes, angle, doors). */
      var buildingList = null;
      function buildings() {
        if (!buildingList)
          buildingList = terrain.features.filter(function (f) {
            return f.type === 'building' && f.doors && f.doors.length;
          });
        return buildingList;
      }
      function buildingInfo(f) {
        return {
          id: f._bi,
          x: f.x,
          z: f.z,
          hw: f.hw,
          hd: f.hd,
          a: f.a || 0,
          doors: f.doors,
          posts: f.posts || []
        };
      }
      // The house a point is in, or null.
      rt.adapter.houseAt = function (x, z) {
        var f = terrain.buildingAt(x, z);
        return f ? buildingInfo(f) : null;
      };
      // The post at (x, z): its kind ('window' or 'door') and outward normal, or null.
      rt.adapter.postAt = function (x, z) {
        var p = WINDOW_POSTS && terrain.postAt ? terrain.postAt(x, z) : null;
        return p ? { kind: p.kind, nx: p.nx, nz: p.nz } : null;
      };
      // From the post at (x, z), standing: can he see the threat point (tx, tz)?
      /* medicProtect: does soldier i spare the man sub, a protected medic he has made out? Recognition is his
         own sighting of him (sightReact's record: he has seen him long enough to make him out, sightDelay, or
         seen him before), not a broadcast: a medic only heard, told of or never seen is not spared. Without
         sightReact, recognition is seeing him now. */
      if (MEDIC_PROTECT)
        rt.adapter.spares = function (i, sub) {
          var o = bodyAt(sub);
          if (!o || !o.protectedMedic || o.medicOut || o.side === (bodyAt(i) || {}).side) return false;
          var me = bodyAt(i);
          if (!me) return false;
          if (!SIGHT_REACT)
            return !!(
              (me.visible && me.visible.has(sub)) ||
              (DOWNED_SIGHT && o.downed && me.visibleDown && me.visibleDown.has(sub))
            );
          if (madeOut(rt.sight[i], me, sub)) return true;
          // downedMedicSight: or made out lying down (his sighting of him on the ground).
          return DOWNED_SIGHT && o.downed && madeOut(sightDown[i], me, sub);
        };
      function madeOut(s, me, sub) {
        if (!s) return false;
        if (s.known.has(sub)) return true;
        var from = s.from.get(sub),
          last = s.last.get(sub);
        return from != null && last != null && last - from >= sightDelay(me, sub) - 1e-9;
      }
      rt.adapter.postSees = function (x, z, tx, tz) {
        return terrain.los(x, z, tx, tz, terrain.eye(x, z, 'stand'), 1.55);
      };
      // For a man at the window or door post (x, z): the wall beside it, out of the threat's sight.
      rt.adapter.windowCover = function (x, z, tx, tz) {
        return WINDOW_POSTS && terrain.windowCover ? terrain.windowCover(x, z, tx, tz) : null;
      };
      rt.adapter.buildingNear = function (x, z, r) {
        var best = null,
          bd = r;
        buildings().forEach(function (f) {
          var d = dist(x, z, f.x, f.z) - Math.min(f.hw, f.hd);
          if (d < bd) {
            bd = d;
            best = f;
          }
        });
        return best ? buildingInfo(best) : null;
      };
      rt.adapter.building = function (id) {
        var l = buildings();
        for (var k = 0; k < l.length; k++) if (l[k]._bi === id) return buildingInfo(l[k]);
        return null;
      };
      /* MEDIC_ROUTE: the cost a medic's way is planned with. A metre where
       one of the enemy positions he knows of (within 160 m) could see him,
       in the posture he moves in, counts as four. Smoke hides him. */
      var ROUTE_WEIGHT = 3;
      function routeCost(b) {
        var pts = b.routeAvoid,
          st = b.routeStance === 'prone' ? 'prone' : b.routeStance === 'stand' ? 'stand' : 'crouch';
        return {
          weight: ROUTE_WEIGHT,
          exposed: function (x, z) {
            for (var k = 0; k < pts.length; k++)
              if (dist(x, z, pts[k].x, pts[k].z) < 160 && los(pts[k].x, pts[k].z, x, z, 'stand', st))
                return true;
            return false;
          }
        };
      }
      /* nextMove (spec 020) and g5Estimates (spec 021): how long a way is by the map. walk: the m of open field that take a man as long; drive: the s a truck
         needs, 7 m/s on a road and 4.5 beside it. Null where there is no way. It reads the ground alone, in squares of TRIP_M m: no
         man, no enemy and no report is in it. Worked out once for each place to go to. */
      const TRIP_M = 20,
        TRIP_N = Math.ceil(size / TRIP_M),
        tripsTo = new Map();
      function ways(to, going) {
        const cost = new Float64Array(TRIP_N * TRIP_N).fill(Infinity),
          open = new Set([to]);
        cost[to] = 0;
        while (open.size) {
          let i = -1;
          for (const k of open) if (i < 0 || cost[k] < cost[i]) i = k;
          open.delete(i);
          const x = i % TRIP_N,
            z = (i - x) / TRIP_N;
          for (let v = Math.max(0, z - 1); v <= Math.min(TRIP_N - 1, z + 1); v++)
            for (let u = Math.max(0, x - 1); u <= Math.min(TRIP_N - 1, x + 1); u++) {
              const k = v * TRIP_N + u;
              if (k === i || !(going[k] > 0)) continue;
              const c = cost[i] + (TRIP_M * Math.hypot(u - x, v - z) * (1 / going[k] + 1 / going[i])) / 2;
              if (c < cost[k] - 1e-9) {
                cost[k] = c;
                open.add(k);
              }
            }
        }
        return cost;
      }
      rt.adapter.trip = function (ax, az, bx, bz) {
        const square = v => Math.max(0, Math.min(TRIP_N - 1, Math.floor(v / TRIP_M))),
          a = square(az) * TRIP_N + square(ax),
          b = square(bz) * TRIP_N + square(bx);
        if (!tripsTo.has(b)) {
          const walk = [],
            drive = [];
          for (let k = 0; k < TRIP_N * TRIP_N; k++) {
            const x = ((k % TRIP_N) + 0.5) * TRIP_M,
              z = (Math.floor(k / TRIP_N) + 0.5) * TRIP_M,
              going = terrain.moveCost(x, z); // 0 where nobody can go
            walk.push(going);
            drive.push(going > 0 ? (terrain.onRoad(x, z) ? 7 : 4.5) : 0);
          }
          // The place itself is one he can be at, whatever is in the middle of its square.
          walk[b] ||= 1;
          drive[b] ||= 4.5;
          tripsTo.set(b, { walk: ways(b, walk), drive: ways(b, drive) });
        }
        const { walk, drive } = tripsTo.get(b);
        return walk[a] < Infinity ? { walk: walk[a], drive: drive[a] } : null;
      };
      /* How many of the given enemy positions could see a crouched man at
       (x, z): the fire lanes a squad leader reads off the ground. */
      rt.adapter.exposure = function (x, z, pts) {
        var n = 0;
        for (var k = 0; k < pts.length; k++)
          if (dist(x, z, pts[k].x, pts[k].z) < 160 && los(pts[k].x, pts[k].z, x, z, 'stand', 'crouch')) n++;
        return n;
      };
      /* For a man down: is he in the open to the given threat, and where is
       the nearest shelter within radius to drag him to (judged lying down,
       away from the threat). */
      rt.adapter.shelterNear = function (casIdx, tx, tz, radius) {
        var c = bodyAt(casIdx);
        if (!c) return null;
        var away = norm(c.x - tx, c.z - tz),
          res = terrain.coverInfo(
            { id: c.id, x: c.x, z: c.z, stance: 'prone' },
            tx,
            tz,
            radius,
            away.x,
            away.z,
            {
              near: true
            }
          );
        /* haulStraight: a shelter he can be hauled to straight, not one on
         the far side of a wall (the haul went out by the door and round the
         house, and stopped half way). */
        var spot = null;
        for (var k = 0; k < res.spots.length && !spot; k++)
          if (
            !HAUL_STRAIGHT ||
            !terrain.segmentBlocked(
              c.x,
              c.z,
              res.spots[k].x,
              res.spots[k].z,
              rt.flags.haulClear !== false ? WALL_MARGIN : 0.3
            )
          )
            spot = res.spots[k];
        return { exposed: !res.sheltered, spot: spot };
      };
      // How far he throws the smoke he carries (smokeTypes), m.
      if (SMOKE_TYPES) rt.adapter.smokeRange = i => smokeType(i).range;
      // How many of his smokes are for the enemy only (smokeCraft).
      if (EXTRA_M15) rt.adapter.smokeKept = i => rt.f.smokeFire[i];
      // He stands in the surf or on the sand of a landing (smokeCraft).
      if (SMOKE_CRAFT && terrain.watercourse?.sea)
        rt.adapter.onBeach = i => /^(surf|sand)$/.test(terrain.watercourse.surface(rt.f.x[i], rt.f.z[i]));
      // Is the line between two points behind a smoke cloud now?
      rt.adapter.screened = function (ax, az, bx, bz) {
        return smokeBlocks(ax, az, bx, bz);
      };
      rt.adapter.coverCount = function (x, z) {
        return terrain.free(x, z, 0.8) && !terrain.featureAt(x, z) ? 0 : 1;
      };
      rt.adapter.grenadeValue = function (id, tx, tz) {
        return terrain.grenadeValue(tx, tz);
      };
      /* Is a man at (tx, tz) behind something from this man: in a hole, or a
       wall, hedge or tree between them close to him? */
      rt.adapter.shieldedFrom = function (id, tx, tz) {
        var b = bodies[id];
        return !!b && terrain.shieldedFrom(tx, tz, b.x, b.z);
      };
      /* How much of a burst at (x, z) would reach him where he is: 1 in the
       open, less in a hole or behind a wall. */
      rt.adapter.blastShield = function (id, x, z) {
        var b = bodies[id];
        return b ? terrain.blastProtection(b.x, b.z, x, z) : 1;
      };
      /* The grenade action owns the destination, while the world owns whether
       it is directly reachable. Search outward rays from the grenade and
       return the farthest legal point the man can reach without routing
       through a wall or first running closer to the burst. */
      /* Is the straight way from man id to (x, z) through a wall? The test the
       world itself uses to plan a path round one (segmentBlocked, 0.55 m). */
      rt.adapter.wayBlocked = function (id, x, z) {
        var b = bodies[id];
        /* Indoors the walls of the rooms are cover and the doors are near: the
         straight-way test is for a man outside, who would crawl round a
         house to a spot behind its wall. (Inside, every spot past a room
         wall failed it and men who broke lay where they were.) */
        return b && !terrain.buildingAt(b.x, b.z) ? terrain.segmentBlocked(b.x, b.z, x, z, 0.55) : false;
      };
      rt.adapter.grenadeEscape = function (id, gx, gz) {
        var b = bodies[id];
        if (!b) return null;
        var away = Math.atan2(b.x - gx, b.z - gz),
          best = null,
          bestDistance = dist(b.x, b.z, gx, gz);
        for (var ray = 0; ray < 16; ray++) {
          var turn = ray ? Math.ceil(ray / 2) * (ray % 2 ? 1 : -1) * (Math.PI / 8) : 0,
            angle = away + turn;
          for (var reach = 0.5; reach <= 15; reach += 0.5) {
            var x = b.x + Math.sin(angle) * reach,
              z = b.z + Math.cos(angle) * reach;
            if (!canStep(b.x, b.z, x, z)) break;
            var safety = dist(x, z, gx, gz);
            if (safety > bestDistance + 1e-6) {
              bestDistance = safety;
              best = { x: x, z: z };
            }
          }
        }
        return best;
      };

      /* ---- the men themselves (VARIETY) ----
       After the main game (battle/modules/10-soldier-stats.js and
       11-soldier-individuality.js). Six stats per man, each the mean of
       three uniform rolls (bell-shaped about 0.5): PHY fitness, MKM
       marksmanship, FOR fortitude, TAC tactical sense, AGI agility, TEC
       technique. A stat scales what it touches by 1 + (stat - 0.5) * 2 *
       span, so an average man is exactly 1 and the extremes 1 +- span.
       Build: height 0.94-1.06 and width 0.88-1.12 of the average, flat.
       The rolls are hashed from the seed and the man's place, never drawn
       from the combat RNG, so variety:false replays the old battles. */
      var STAT_KEYS = ['phy', 'mkm', 'for', 'tac', 'agi', 'tec'];
      function manRoll(side, s, m, salt) {
        return hash01(seed * 0.0137 + side * 101.3 + s * 13.71 + m * 3.17 + salt * 0.731);
      }
      /* A squad's men, dealt to its slots as the main game deals ids to
       roles: the sergeant (m0) gets the best FOR + TAC, the gunner (m1)
       the best PHY + TEC of the rest, the scout (m2) the best AGI + MKM,
       and the others take what is left in order. */
      function manStats(side, s) {
        var pool = [];
        for (var m = 0; m < perSquad; m++) {
          var st = {};
          for (var k = 0; k < STAT_KEYS.length; k++)
            st[STAT_KEYS[k]] =
              (manRoll(side, s, m, k * 3) + manRoll(side, s, m, k * 3 + 1) + manRoll(side, s, m, k * 3 + 2)) /
              3;
          st.height = 0.94 + manRoll(side, s, m, 40) * 0.12;
          st.width = 0.88 + manRoll(side, s, m, 41) * 0.24;
          pool.push(st);
        }
        function take(score) {
          var bi = 0;
          for (var j = 1; j < pool.length; j++) if (score(pool[j]) > score(pool[bi])) bi = j;
          return pool.splice(bi, 1)[0];
        }
        var out = [];
        if (pool.length)
          out.push(
            take(function (t) {
              return t.for + t.tac;
            })
          );
        if (pool.length)
          out.push(
            take(function (t) {
              return t.phy + t.tec;
            })
          );
        if (pool.length)
          out.push(
            take(function (t) {
              return t.agi + t.mkm;
            })
          );
        return out.concat(pool);
      }
      function statScale(v, span) {
        return 1 + (v - 0.5) * 2 * span;
      }
      /* From the main game, relative to a rifleman: hit points (squad-ai.js
       ROLES), running speed (the role gait table: run 4.0 / 3.9 / 3.55 /
       4.4 m/s) and reaction (engagement.js REACT 0.55 / 0.7 / 0.85 / 0.45
       s). The main game has no medic; he is a rifleman there. */
      var ROLE_HP = { 0: 100, 1: 100, 2: 90, 3: 110, 4: 100 },
        ROLE_PACE = { 0: 1, 1: 3.55 / 3.9, 2: 4.4 / 3.9, 3: 4.0 / 3.9, 4: 1 },
        ROLE_REACT = { 0: 1, 1: 0.85 / 0.7, 2: 0.45 / 0.7, 3: 0.55 / 0.7, 4: 1 },
        MEDIC_PACE = 1.06, // MEDIC_KIT: no rifle, ammunition or grenades to carry
        MEDIC_HP = 115;
      function buildFor(role, t) {
        var out = { hp: 100, speedMul: 1, dashMul: 1, aimMul: 1, react: 1, nerve: 1, size: 1, traits: null };
        if (t) {
          /* Fitness (PHY, +-8%) and build set his pace: a broad man is a
           little slower, a tall one a little faster (main game speedFactor,
           0.86-1.14). Agility (AGI, +-8%) adds to the sprint only. */
          var sf = clamp(
            statScale(t.phy, 0.08) * (1 - (t.width - 1) * 0.18) * (1 + (t.height - 1) * 0.06),
            0.86,
            1.14
          );
          out.hp = ROLE_HP[role];
          out.speedMul = ROLE_PACE[role] * sf;
          out.dashMul = out.speedMul * statScale(t.agi, 0.08);
          /* Marksmanship (MKM): the main game tightens or opens his group by
           up to 40%; here his chance of a hit moves the same way, by up to
           40%, the average man unchanged. */
          out.aimMul = statScale(t.mkm, 0.4);
          // Fortitude (FOR, +-24%) divides the stress fire puts on him; a sergeant's is 15% more.
          out.nerve = statScale(t.for, 0.24) * (role === ROLE.sergeant ? 1.15 : 1);
          // Tactical sense (TAC): up to 40% quicker or slower to react.
          out.react = ROLE_REACT[role] * statScale(t.tac, -0.4);
          out.size = (t.height + t.width) / 2;
          out.traits = t;
        }
        if (role === ROLE.medic && MEDIC_KIT) {
          out.hp = MEDIC_HP;
          out.speedMul *= MEDIC_PACE;
          out.dashMul *= MEDIC_PACE;
        }
        return out;
      }

      /* ---- order of battle ---- */
      var startLine = [null, null]; // each side's start-line centre (respawn arrivals)
      function spawnSide(side) {
        var tag = sideName(side);
        var north = opts.swap ? side === 0 : side === 1;
        var sp = country ? country.spawn : null;
        var baseZ = sp ? (north ? sp.geZ : sp.usZ) : north ? 465 : 35;
        var hq = tag + '-hq';
        const slots = rt.flags.assemblyIntel ? [] : null;
        startLine[side] = { x: size / 2, z: baseZ, north: north };
        rt.spawn({
          id: hq,
          kind: K.FORCE,
          side: side,
          x: size / 2,
          z: sp ? (north ? sp.hqGeZ : sp.hqUsZ) : north ? 480 : 20
        });
        var count = side === 0 ? squadCount : enemySquads;
        // Preserve the reference five-squad layout, but fit larger experiments
        // inside the map instead of placing whole squads beyond its boundary.
        var maxSpacing = count > 1 ? Math.max(0, size - 140) / (count - 1) : Infinity;
        var spacing = Math.min(sp ? sp.spacing : 90, maxSpacing);
        for (var s = 0; s < count; s++) {
          var sx = sp ? size / 2 + (s - (count - 1) / 2) * spacing : 70 + s * spacing;
          var sz = baseZ + (s % 2) * 10 * (north ? -1 : 1);
          if (slots) slots.push({ x: sx, z: sz });
          var sqId = tag + '-s' + s;
          rt.spawn({
            id: sqId,
            kind: K.SQUAD,
            side: side,
            role: s === 3 ? 1 : 0, // one reserve squad per side
            parent: hq,
            x: sx,
            z: sz
          });
          spawnMen(side, sqId, sx, sz, north, s);
        }
        if (slots) {
          const force = rt.idOf(hq);
          const areas = rt.assemblyAreas || (rt.assemblyAreas = []);
          areas[force] = Tactics.assemblyMap(side, startLine[side], slots, {
            x: rt.f.safeX[force],
            z: rt.f.safeZ[force]
          });
        }
      }
      /* The men of one squad, sergeant first, in two files behind (sx, sz): the start
       line's, and (respawn) a fresh squad's. statKey picks their dealt stats. */
      function spawnMen(side, sqId, sx, sz, north, statKey, landing) {
        var dealt = VARIETY ? manStats(side, statKey) : null;
        for (var m = 0; m < perSquad; m++) {
          // The last man of a full squad is its medic.
          var role =
            m === 0
              ? ROLE.sergeant
              : m === 1
                ? ROLE.gunner
                : m === 2
                  ? ROLE.scout
                  : CARE && perSquad >= 5 && m === perSquad - 1
                    ? ROLE.medic
                    : ROLE.rifleman;
          var row = Math.floor(m / 2),
            sideOffset = m % 2 ? 1 : -1;
          var x = landing ? landing[m][0] : sx + sideOffset * 4.5;
          var z = landing ? landing[m][1] : sz - row * 4.5 * (north ? -1 : 1);
          var id = sqId + '-m' + m;
          var build = buildFor(role, dealt ? dealt[m] : null);
          var arm = WEAPONS ? Weapons.issue(side, role) : null;
          var reserve = RETREAT_SMOKE && (role === ROLE.gunner || role === ROLE.rifleman);
          const m15s =
            EXTRA_M15 && side === 0 && (role === ROLE.sergeant || role === ROLE.scout)
              ? (role === ROLE.sergeant || BEACH_M8 ? 2 : 1) + EXTRA_M15
              : undefined;
          var idx = rt.spawn({
            id: id,
            kind: K.SOLDIER,
            side: side,
            role: role,
            team: m % 2,
            parent: sqId,
            x: x,
            z: z,
            hp: build.hp,
            react: build.react,
            nerve: build.nerve,
            grenades: role === ROLE.medic ? 0 : undefined,
            smokes:
              role === ROLE.medic && MEDIC_SMOKE ? 2 : reserve ? (BEACH_M8 && side === 0 ? 2 : 1) : m15s,
            smokeReserve: reserve,
            smokeFire: m15s ? EXTRA_M15 : 0,
            bottles: BLENDKORPER && side === 1 && (role === ROLE.sergeant || role === ROLE.scout) ? 1 : 0
          });
          bodies[id] = {
            id: id,
            idx: idx,
            side: side,
            role: role,
            team: m % 2,
            squad: sqId,
            x: x,
            z: z,
            heading: north ? Math.PI : 0,
            hp: build.hp,
            maxHp: build.hp,
            // Per man (buildFor): ground speed and sprint multipliers, hit
            // chance, drawn size, and the stats they come from.
            speedMul: build.speedMul,
            dashMul: build.dashMul,
            aimMul: build.aimMul,
            build: build.size,
            traits: build.traits,
            // The medic is unarmed. weapon: his issued arm (weapons on), or null for the old rifle.
            weapon: arm,
            /* medicProtect: the medic's pistol, apart from weapon and ammo (the runtime's ammo stays 0, so no AI
               rule sees him armed), and his protected status. */
            sidearm:
              MEDIC_PROTECT && role === ROLE.medic
                ? { w: Weapons.sidearm(side), ammo: Weapons.sidearm(side).magazine }
                : undefined,
            protectedMedic: MEDIC_PROTECT && role === ROLE.medic ? true : undefined,
            ammo: role === ROLE.medic ? 0 : arm ? arm.magazine : 8,
            burstLeft: 0, // rounds left in the burst he is firing (weapons)
            burstDue: 0,
            burstRound: 0,
            burstAt: -1,
            stamina: 1,
            alive: true,
            // Casualty state (world-owned): see woundBleed, downBody, careActions.
            downed: false,
            stabilized: false,
            bleedMinor: 0,
            bleedMajor: 0,
            treatT: 0,
            helper: null,
            dragging: null,
            cooldown: rng.range(0, 0.5),
            reload: 0,
            stance: 'stand',
            moving: false,
            visible: new Set(),
            flash: 0,
            hitFlash: 0
          };
          order.push(id);
        }
      }
      if (opts.reverseSpawn) {
        spawnSide(1);
        spawnSide(0);
      } else {
        spawnSide(0);
        spawnSide(1);
      }
      const startingStrength = order.length;

      function moveBodyTo(id, x, z, heading) {
        var b = bodies[id];
        if (!b) return;
        b.x = x;
        b.z = z;
        b.heading = heading == null ? b.heading : heading;
        rt.f.x[b.idx] = x;
        rt.f.z[b.idx] = z;
        rt.f.safeX[b.idx] = x;
        rt.f.safeZ[b.idx] = z;
      }
      function friendlyGrenadeSafe(b, x, z) {
        var SAFE = 13;
        for (var k = 0; k < grenades.length; k++) {
          var g = grenades[k];
          const phos = isPhos(g);
          if ((g.kind === 'smoke' && !phos) || g.kind === 'bottle' || g.side !== b.side || g.t >= g.fuse)
            continue;
          if (phos) SAFE = PHOS.reach + 1;
          else SAFE = 13;
          var from = dist(b.x, b.z, g.tx, g.tz),
            to = dist(x, z, g.tx, g.tz);
          // Outside: never enter. Inside: only a step or goal farther out is legal.
          if (from >= SAFE ? to < SAFE : to <= from + 1e-6) return false;
        }
        // The played man walks where he is steered: into the fire, and into the smoke that blinds him.
        if (b.idx === rt.player) return true;
        // Nobody else walks into burning phosphorus.
        for (const s of burning) {
          const from = dist(b.x, b.z, s.x, s.z),
            to = dist(x, z, s.x, s.z),
            keep = PHOS_FIRE.core + 0.5;
          if (from >= keep ? to < keep : to <= from + 1e-6) return false;
        }
        // Nor into their own Blendkoerper's cloud while it hangs.
        for (const s of stinging) {
          if (s.side !== b.side) continue;
          const from = dist(b.x, b.z, s.x, s.z),
            to = dist(x, z, s.x, s.z),
            keep = BOTTLE.r + 1;
          if (from >= keep ? to < keep : to <= from + 1e-6) return false;
        }
        return true;
      }
      function fixGoal(b, it) {
        /* A goal no body can stand on (inside a wall's clearance: a rush end
         or a stop point picked without looking) is moved to the nearest
         ground he can stand on, within 4 m. Otherwise he walks at it
         forever and never arrives. Cached per goal. */
        if (!b.goalFix || b.goalFix.kx !== it.x || b.goalFix.kz !== it.z) {
          var fx = it.x,
            fz = it.z;
          if (!free(fx, fz, WALL_MARGIN)) {
            var found = false;
            for (var rr = 0.5; rr <= 4 && !found; rr += 0.5)
              for (var ga = 0; ga < 16 && !found; ga++) {
                var qx = it.x + Math.sin((ga / 16) * Math.PI * 2) * rr,
                  qz = it.z + Math.cos((ga / 16) * Math.PI * 2) * rr;
                if (free(qx, qz, WALL_MARGIN)) {
                  fx = qx;
                  fz = qz;
                  found = true;
                }
              }
          }
          b.goalFix = { kx: it.x, kz: it.z, x: fx, z: fz, valid: free(fx, fz, WALL_MARGIN) };
        }
        if (!b.goalFix.valid || !friendlyGrenadeSafe(b, b.goalFix.x, b.goalFix.z)) {
          /* Live friendly grenades are temporary dynamic hazards, so this check
           stays outside the static goal-repair cache. */
          rt.reportGoal(b.idx, it.x, it.z, null);
          return { x: it.x, z: it.z, mode: it.mode, stance: it.stance, move: false };
        }
        rt.reportGoal(b.idx, it.x, it.z, b.goalFix);
        if (b.goalFix.x === it.x && b.goalFix.z === it.z) return it;
        return {
          x: b.goalFix.x,
          z: b.goalFix.z,
          mode: it.mode,
          stance: it.stance,
          move: it.move,
          direct: it.direct,
          // the played man's crawl pace and roll (player-only; false / 0 for everyone else) go with the goal
          fast: it.fast,
          roll: it.roll,
          evenCrawl: it.evenCrawl
        };
      }
      /* Nobody stands inside a wall: settle a body onto the nearest open ground. */
      function settleBody(b) {
        /* The same clearance movement needs (WALL_MARGIN): a man placed
         closer to a wall than that could never take a step (canStep would
         refuse every one), and stood frozen for the whole battle. */
        if (free(b.x, b.z, WALL_MARGIN)) return;
        // Prefer the side he came from, so a wall never becomes a doorway.
        var px = b.previous ? b.previous.x : b.x,
          pz = b.previous ? b.previous.z : b.z;
        for (var r = 0.5; r <= 16; r += 0.5) {
          var best = null,
            bd = 1e9;
          for (var k = 0; k < 24; k++) {
            var ang = (k / 24) * Math.PI * 2;
            var nx = b.x + Math.sin(ang) * r,
              nz = b.z + Math.cos(ang) * r;
            if (!free(nx, nz, WALL_MARGIN)) continue;
            var dd = dist(nx, nz, px, pz) + (isClaimed(nx, nz, b.id) ? 8 : 0);
            if (dd < bd) {
              bd = dd;
              best = [nx, nz];
            }
          }
          if (best) {
            if (rt.footFix) rt.footFix[b.idx] = null;
            b.x = best[0];
            b.z = best[1];
            rt.f.x[b.idx] = b.x;
            rt.f.z[b.idx] = b.z;
            return;
          }
        }
      }
      function moveSquadTo(sqId, x, z) {
        var sq = rt.idOf(sqId);
        if (sq < 0) return;
        var kids = rt.children[sq];
        for (var k = 0; k < kids.length; k++) {
          var j = kids[k];
          var row = Math.floor(k / 2),
            sideOffset = k % 2 ? 1 : -1;
          moveBodyTo(
            rt.ext[j],
            x + sideOffset * 4.5,
            z - row * 4.5 * (rt.i.side[j] === 0 ? 1 : -1),
            rt.i.side[j] === 0 ? 0 : Math.PI
          );
        }
        rt.f.safeX[sq] = x;
        rt.f.safeZ[sq] = z;
      }
      /* Eight men inside a farmhouse: two ranks of four, facing the enemy. */
      function garrison(sqId, bx, bz) {
        var sq = rt.idOf(sqId);
        if (sq < 0) return;
        var kids = rt.children[sq],
          n = 0;
        kids.forEach(function (id) {
          var col = n % 4,
            rank = Math.floor(n / 4);
          moveBodyTo(
            rt.ext[id],
            bx - 6 + col * 4,
            bz + (rank ? 2.8 : -2.8),
            rt.i.side[sq] === 0 ? 0 : Math.PI
          );
          n++;
        });
        rt.f.safeX[sq] = bx;
        rt.f.safeZ[sq] = bz;
      }
      function lineInTrench(sqId, x1, z1, x2, z2) {
        var sq = rt.idOf(sqId);
        if (sq < 0) return;
        var kids = rt.children[sq];
        var n = 0;
        for (var k = 0; k < kids.length; k++) if (rt.i.alive[kids[k]]) n++;
        var idx = 0;
        for (var j = 0; j < kids.length; j++) {
          var id = kids[j];
          if (!rt.i.alive[id]) continue;
          var t = n <= 1 ? 0.5 : idx / (n - 1);
          var x = x1 + (x2 - x1) * t;
          var z = z1 + (z2 - z1) * t;
          var heading = rt.i.side[sq] === 0 ? 0 : Math.PI;
          moveBodyTo(rt.ext[id], x, z, heading);
          idx++;
        }
        rt.f.safeX[sq] = (x1 + x2) / 2;
        rt.f.safeZ[sq] = (z1 + z2) / 2;
      }
      function setupScenario() {
        if (scenario === 'defense') {
          var spots = {
            'ge-s0': [250, 285],
            'ge-s1': [120, 285],
            'ge-s2': [380, 285],
            'ge-s3': [250, 420],
            'ge-s4': [250, 350]
          };
          for (var id in spots) if (rt.idOf(id) >= 0) moveSquadTo(id, spots[id][0], spots[id][1]);
          var hq = rt.idOf('ge-hq');
          rt.objBelief[hq] = rt.objBelief[hq] || Object.create(null);
          for (var k = 0; k < objectives.length; k++) {
            objectives[k].owner = 'ge';
            var ro = rt.objective(objectives[k].id);
            if (ro) ro.owner = 'ge';
            rt.objBelief[hq][objectives[k].id] = { owner: 'ge', t: 0 };
          }
        } else if (scenario === 'cutoff') {
          var lone = 'us-s0-m7';
          if (bodies[lone]) {
            moveBodyTo(lone, 400, 250, Math.PI / 2);
            var li = rt.idOf(lone);
            rt.f.safeX[li] = 250;
            rt.f.safeZ[li] = 150; // last rally he was given before the link broke
          }
          if (rt.idOf('ge-s1') >= 0) moveSquadTo('ge-s1', 440, 400);
        } else if (scenario === 'open-cover') {
          if (rt.idOf('us-s0') >= 0) moveSquadTo('us-s0', 100, 190);
          if (rt.idOf('ge-s0') >= 0) moveSquadTo('ge-s0', 100, 310);
        } else if (scenario === 'trench') {
          terrain.features.push(
            { type: 'trench', x: 95, z: 230, x2: 185, z2: 230, w: 2.4, depth: 1.5 },
            { type: 'trench', x: 95, z: 270, x2: 185, z2: 270, w: 2.4, depth: 1.5 },
            { type: 'trench', x: 315, z: 230, x2: 405, z2: 230, w: 2.4, depth: 1.5 },
            { type: 'trench', x: 315, z: 270, x2: 405, z2: 270, w: 2.4, depth: 1.5 }
          );
          if (rt.idOf('us-s0') >= 0) lineInTrench('us-s0', 100, 230, 180, 230);
          if (rt.idOf('us-s1') >= 0) lineInTrench('us-s1', 320, 230, 400, 230);
          if (rt.idOf('ge-s0') >= 0) lineInTrench('ge-s0', 100, 270, 180, 270);
          if (rt.idOf('ge-s1') >= 0) lineInTrench('ge-s1', 320, 270, 400, 270);
        } else if (scenario === 'strongpoint') {
          if (rt.idOf('ge-s0') >= 0) lineInTrench('ge-s0', 224, 250, 276, 250);
          if (rt.idOf('ge-s1') >= 0) lineInTrench('ge-s1', 320, 285, 400, 285);
          if (rt.idOf('ge-s2') >= 0) lineInTrench('ge-s2', 100, 215, 180, 215);
          if (rt.idOf('us-s0') >= 0) moveSquadTo('us-s0', 180, 140);
          if (rt.idOf('us-s1') >= 0) moveSquadTo('us-s1', 320, 140);
          if (rt.idOf('us-s2') >= 0) moveSquadTo('us-s2', 250, 110);
          var hq2 = rt.idOf('ge-hq');
          rt.objBelief[hq2] = rt.objBelief[hq2] || Object.create(null);
          for (var k2 = 0; k2 < objectives.length; k2++) {
            objectives[k2].owner = 'ge';
            var ro2 = rt.objective(objectives[k2].id);
            if (ro2) ro2.owner = 'ge';
            rt.objBelief[hq2][objectives[k2].id] = { owner: 'ge', t: 0 };
          }
        } else if (scenario === 'village') {
          // GE garrisons both farmhouses and the central yard; US attacks from the south.
          garrison('ge-s0', 120, 250);
          garrison('ge-s1', 380, 250);
          if (rt.idOf('ge-s2') >= 0) lineInTrench('ge-s2', 224, 250, 276, 250);
          if (rt.idOf('us-s0') >= 0) moveSquadTo('us-s0', 150, 120);
          if (rt.idOf('us-s1') >= 0) moveSquadTo('us-s1', 250, 100);
          if (rt.idOf('us-s2') >= 0) moveSquadTo('us-s2', 350, 120);
          var hq3 = rt.idOf('ge-hq');
          rt.objBelief[hq3] = rt.objBelief[hq3] || Object.create(null);
          for (var k3 = 0; k3 < objectives.length; k3++) {
            objectives[k3].owner = 'ge';
            var ro3 = rt.objective(objectives[k3].id);
            if (ro3) ro3.owner = 'ge';
            rt.objBelief[hq3][objectives[k3].id] = { owner: 'ge', t: 0 };
          }
        } else if (scenario === 'command-delay') {
          rt.cfg.radioDelay = 4.5;
          rt.cfg.voicePerMetre = 0.03;
        }
      }
      setupScenario();
      // G5a. Issue only fixed fieldwork geometry, never occupants or dynamic terrain.
      // Keep the original map even if the world later changes.
      if (
        opts.strongpointEvidence === true &&
        rt.flags.tankEffort &&
        rt.flags.intention &&
        opts.axisLedger === true &&
        opts.defendObserve === true &&
        opts.pullBackObserve === true
      ) {
        rt.flags.strongpointEvidence = true;
        if (opts.strongpointCourses === true) {
          rt.flags.strongpointCourses = true;
          if (opts.strongpointLinks === true) {
            rt.flags.strongpointLinks = true;
            if (opts.strongpointComparison === true) {
              rt.flags.strongpointComparison = true;
              if (opts.strongpointShelter === true) {
                rt.flags.strongpointShelter = true;
                if (opts.strongpointCosts === true) rt.flags.strongpointCosts = true;
              }
            }
          }
        }
        const works = terrain.features
          .filter(f => f.type === 'trench' || f.type === 'foxhole')
          .map(({ type, x, z, x2, z2, w, r }) => ({ type, x, z, x2, z2, w, r }));
        const areas = objectives.map(({ id, x, z, r }) => ({ id, x, z, r }));
        rt.workAt = (x, z) => {
          if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
          const axes = areas.filter(o => dist(x, z, o.x, o.z) <= o.r);
          if (axes.length !== 1) return null;
          let found = null;
          for (let site = 0; site < works.length; site++) {
            const f = works[site];
            const inside =
              f.type === 'trench'
                ? segmentHitsCircle(f.x, f.z, f.x2, f.z2, x, z, f.w, true)
                : dist(x, z, f.x, f.z) <= f.r;
            if (!inside) continue;
            if (found) return null;
            found = { site, axis: axes[0].id, epoch: rt.epoch, kind: f.type, x, z };
          }
          return found;
        };
      }
      // freeMarch: both generals start out knowing who holds what. The scenario tells only the defender, and whoever
      // attacks him would take a defended position for an empty one and march straight in.
      // Twin Valleys publishes both starting bases even with the legacy general.
      if (rt.flags.freeMarch || twinValleys)
        for (const hq of [rt.idOf('us-hq'), rt.idOf('ge-hq')]) {
          if (hq < 0) continue;
          const known = (rt.objBelief[hq] = rt.objBelief[hq] || Object.create(null));
          for (const o of objectives) if (o.owner !== 'neutral') known[o.id] = { owner: o.owner, t: 0 };
        }
      // Snapshot scenario knowledge before any reports can arrive.
      rt.initialObjectives = rt.objBelief.map(function (prior) {
        return Object.assign(Object.create(null), prior);
      });
      order.forEach(function (id) {
        settleBody(bodies[id]);
      });
      /* Tanks (Ivan 2026-12-23: "do the rounds exist, can the tanks damage anything?"). opts.armor: how many a side
         (1 to 3), or their names; none by default, and then the battle is as it was. armor.js owns them; what they
         do to men goes through the rules here. */
      var CHARGES = opts.satchel !== false && opts.charges !== false; // a satchel charge may be set down (below)
      var TRUCK_SHOWS = 0.5; // of a man on a truck's bench, over its sides (trucks.js)
      // A man with nobody to aim at fires at an enemy truck he sees, empty or not (trucks.js markFor; ?truckTargets=0).
      var TRUCK_TARGETS = opts.truckTargets !== false;
      /* tossLive:false: a man downed in the middle of a satchel throw or set finishes it the moment he gets up, with
         no wind-up. Otherwise the charge was already primed: it falls at his feet and goes off when it would have. */
      var TOSS_LIVE = opts.tossLive !== false;
      // The first brief precedes reinforcement initialization.
      const incomePeriod = 20;
      const support = opts.supportPoints === true ? createSupport() : null;
      if (support) rt.flags.supportPoints = true;
      if (
        support &&
        opts.vehicleDemand === true &&
        rt.flags.axisLedger &&
        rt.flags.evidenceAge &&
        rt.cfg.ownForceReports &&
        !opts.airDemo
      )
        rt.flags.vehicleDemand = true;
      if (rt.flags.vehicleDemand && opts.supportBudget === true) rt.flags.supportBudget = true;
      // Read-only own account. No demand queries, future purchases or ownership truth.
      if (
        support &&
        rt.flags.strongpointCosts &&
        opts.g5Opportunity === true &&
        !opts.airDemo &&
        !opts.supportScene
      ) {
        rt.flags.g5Opportunity = true;
        // G5h: say why each review found no comparison. A record beside the review, read by nothing in the battle.
        if (opts.g5Diagnostics === true) rt.flags.g5Diagnostics = true;
        if (rt.flags.g5Diagnostics && opts.g5Estimates === true) rt.flags.g5Estimates = true; // spec 021, the same
        rt.adapter.opportunityAccount = hq => {
          for (const side of [0, 1]) {
            if (hq >= 0 && hq === rt.idOf(sideName(side) + '-hq')) return support.snapshot(side);
          }
          return null;
        };
      }
      // G6 (spec 006). Check the configured G5 general, even when this battle cannot spawn a flight.
      // Legacy review links only implied reports when the full opportunity review ran.
      if (
        opts.cohesionReports === true &&
        (rt.flags.g5Opportunity ||
          (!opts.cohesionReviewOnly && opts.sizedDrop === true && rt.flags.renewedAttack)) &&
        !opts.airDemo &&
        !opts.supportScene &&
        rt.flags.axisLedger &&
        (rt.flags.defendObserve || rt.flags.pullBackObserve) &&
        rt.flags.coordinatedAssault &&
        rt.flags.routeCover &&
        rt.flags.haltedCourse
      ) {
        rt.flags.cohesionReports = true;
        if (opts.cohesionHold === true) rt.flags.cohesionHold = true;
      }

      // Air Command applies the scenario restrictions. Only a clearance report can
      // remove a restriction. The renderer reads physical state independently.
      const aa = opts.aaSites === true ? createSites() : null;
      function createSites() {
        const center = objectives[Math.floor(objectives.length / 2)];
        const sites = [],
          radius = 62,
          half = 4;
        if (center)
          for (let row = 0; row < 4; row++) {
            const side = row < 2 ? 1 : 0;
            // Reserve the middle 15% of the map, even when B is off centre.
            // Round toward home on the report grid. Eight covers both the
            // rotated sprite's half diagonal and the confirmed marker.
            const north = startLine[side].north;
            const edge = north
              ? Math.ceil((size * 0.575 + 8) / 10) * 10
              : Math.floor((size * 0.425 - 8) / 10) * 10;
            for (let i = 0; i < 144; i++) {
              const x = center.x + (row % 2 ? 1 : -1) * (16 + (i % 12) * 8);
              const z = edge + (north ? 1 : -1) * Math.floor(i / 12) * 8;
              if (
                x < 8 ||
                z < 8 ||
                x > size - 8 ||
                z > size - 8 ||
                !free(x, z, 6) ||
                terrain.featureAt(x, z) ||
                terrain.buildingAt(x, z) ||
                bodyList(null, true).some(m => dist(x, z, m.x, m.z) < 6)
              )
                continue;
              const angle = hash01(seed * 17 + row) * 2 * Math.PI;
              sites.push({ row, side, x, z, angle, hp: 6, cleared: false });
              break;
            }
          }
        // The game consumes a round at its first site contact. A lob is
        // removed from the grenade queue on detonation. No FX replay writes.
        function damage(site, cost) {
          site.hp = Math.max(0, site.hp - cost);
        }
        function burst(g, cost) {
          for (const s of sites) if (s.hp && dist(g.tx, g.tz, s.x, s.z) <= half) damage(s, cost);
        }
        // Private report books. The command refusal contains only the HQ's own
        // requested point. Site keys never cross into the general's picture.
        const memory = opts.aaMemory === true;
        let books, bookEpoch;
        function book(side) {
          if (bookEpoch !== rt.epoch) {
            books = [new Map(), new Map()];
            bookEpoch = rt.epoch;
          }
          return books[side];
        }
        function reports(side) {
          return Array.from(book(side).values(), r => ({ ...r }));
        }
        function denied(side, x, z) {
          const blocked = sites.some(s => s.side !== side && !s.cleared && dist(x, z, s.x, s.z) <= radius);
          if (blocked && memory) {
            const log = book(side);
            for (const r of log.values())
              if (r.status !== 'cleared' && dist(x, z, r.x, r.z) <= r.radius) return true;
            log.set('area-' + x + '/' + z, {
              side: sideName(side),
              epoch: rt.epoch,
              at: time,
              status: 'suspected',
              source: 'command',
              x,
              z,
              uncertainty: radius,
              radius: radius + 24
            });
          }
          return blocked;
        }
        function report(s, source) {
          const side = 1 - s.side,
            log = book(side);
          const status = s.cleared ? 'cleared' : 'confirmed';
          if (log.get(s.row)?.status === status) return;
          // Round to a map cell. Its half diagonal fits inside 8 game units.
          const x = Math.round(s.x / 10) * 10,
            z = Math.round(s.z / 10) * 10;
          const uncertainty = 8;
          for (const [key, r] of log)
            if (r.status === 'suspected' && dist(x, z, r.x, r.z) <= r.uncertainty + uncertainty)
              log.delete(key);
          log.set(s.row, {
            side: sideName(side),
            owner: sideName(s.side),
            epoch: rt.epoch,
            at: time,
            status,
            source,
            x,
            z,
            uncertainty,
            radius: s.cleared ? 0 : radius + uncertainty
          });
        }
        function overflight(side, x, z) {
          for (const s of sites)
            if (s.side !== side && s.hp && dist(x, z, s.x, s.z) <= 24) report(s, 'aircraft');
        }
        let nextReport = 0,
          phase = 0;
        function update() {
          // Explicit visual fixture only. Each row has a separate timeline.
          if (opts.aaDemo === true && phase < 3 && time >= 4 + 3 * phase) {
            const costs = [
              [6, 0, 0],
              [3, 3, 0],
              [2, 2, 2],
              [3, 2, 2]
            ];
            for (const s of sites) {
              damage(s, costs[s.row][phase]);
              if (!s.hp && !s.cleared) {
                s.cleared = true; // staged HQ acknowledgement
                if (memory) report(s, 'demo');
              }
            }
            phase++;
          }
          if (time < nextReport) return;
          nextReport = time + 1;
          for (const s of sites) {
            if (s.cleared || (s.hp && (!memory || book(1 - s.side).has(s.row)))) continue;
            const seen = fightingList(1 - s.side).some(
              m => dist(m.x, m.z, s.x, s.z) <= 32 && los(m.x, m.z, s.x, s.z, m.stance, 'prone')
            );
            if (!seen) continue;
            if (!s.hp) s.cleared = true;
            if (memory) report(s, 'ground');
          }
        }
        return {
          update,
          burst,
          denied,
          ...(memory ? { reports, overflight } : {}),
          contact(ax, az, bx, bz, take) {
            for (const site of sites)
              if (site.hp) {
                const q = Armor.strikeBox(ax, az, bx, bz, {
                  x: site.x,
                  z: site.z,
                  h: site.angle,
                  hl: half,
                  hw: half
                });
                if (q) take({ t: q.t, rank: 2, on: 'site', site });
              }
          },
          tank: site => damage(site, 3),
          snapshot: () =>
            sites.map(s => ({ ...s, radius, stage: s.hp === 6 ? 0 : s.hp >= 3 ? 1 : s.hp ? 2 : 3 }))
        };
      }
      var armor =
        opts.armor && Armor
          ? Armor.create({
              option: opts.armor,
              aa,
              support,
              seed: seed,
              size: size,
              dt: dt,
              terrain: terrain,
              objectives: objectives,
              sideName: sideName,
              smokeBlocks: smokeBlocks,
              throughHouse: throughHouse,
              start: function (side) {
                return startLine[side];
              },
              men: function () {
                return bodyList(null, true);
              },
              // How tanks and infantry work together: each has its own switch (armor.js SCREEN, SWARM, ANGLE).
              screen: opts.tankScreen !== false,
              fallback: opts.tankFallback !== false,
              angles: opts.tankAngles !== false,
              // An angle close by is worth no long way round (armor.js angle; ?tankNear=0: any way there is).
              near: opts.tankNear !== false,
              // Into an objective it knows of nobody in (armor.js enter; ?tankInside=0: 32 m from its middle, however small it is).
              inside: opts.tankInside !== false,
              // What it touches does not hold it (armor.js nearer; ?tankApart=0: it stands there for good).
              apart: opts.tankApart !== false,
              // The roof gun on its own ring, and the drill at a hedgerow (armor.js ROOF, HEDGE).
              roofGun: opts.roofGun !== false,
              hedges: opts.hedgerows !== false,
              charges: CHARGES,
              gunner: ROLE.gunner,
              // tankEffort: where the general of that side sends his tanks (tanksTo() in force/tactics.js), if anywhere.
              led: function (side) {
                const hq = rt.idOf(sideName(side) + '-hq');
                return (hq >= 0 && rt.i.alive[hq] && rt.plans[hq]?.tanks) || null;
              },
              // Is a man of that side within r m of (x, z) sent to that objective?
              sent: function (side, x, z, r, o) {
                return bodyList(side, true).some(function (m) {
                  var tk = rt.tasks[m.idx];
                  return (
                    !!tk &&
                    !m.downed &&
                    dist(m.x, m.z, x, z) < r &&
                    dist(tk.x, tk.z, o.x, o.z) < (o.r || 32) + 15
                  );
                });
              },
              canStep: function (m, x, z) {
                return shoveOk(m, x, z);
              },
              noise: function (x, z, side, range) {
                rt.noise(x, z, side, range, true);
              },
              // A man who makes out a tank near him keeps down from it, as from fire (imprecisely placed).
              threat: function (m, x, z) {
                rt.signal(m.idx, 'suppressed', { x: x, z: z });
                if (rt.flags.vehicleDemand) {
                  const sq = rt.i.parent[m.idx];
                  if (sq >= 0 && (m.armorEpoch !== rt.epoch || rt.t - m.armorCall >= 5)) {
                    m.armorEpoch = rt.epoch;
                    m.armorCall = rt.t;
                    rt.send(m.idx, sq, 'armor-notice', { epoch: rt.epoch, at: rt.t }, 'voice');
                  }
                }
              },
              burst: shellBurst,
              smoke: smokeAt,
              scorch: function (x, z, r) {
                mark({ kind: 'scorch', x: x, z: z, r: r });
              },
              ground: function (x, z) {
                groundChanged(x, z, bodyList(null, true));
              },
              kill: function (m, tank, how) {
                bloodAt(m.x, m.z, tank.heading, 1.4);
                sound({ kind: 'flesh', x: m.x, z: m.z, side: m.side, from: m.idx, pain: null });
                kill(m, { side: tank.side, x: tank.x, z: tank.z, weapon: { model: 'tank-' + how } }, how);
              },
              mgRound: tankRound,
              /* The troop trucks it may see (trucks.js; Ivan 2026-12-25: tanks go after trucks, after tanks; ?tankTrucks=0
                 off), and a machine-gun round at one: struck at that chance. */
              trucks: function () {
                return trucks && opts.tankTrucks !== false ? trucks.trucks : null;
              },
              mgTruck: function (k, t, chance) {
                if (!trucks || rng.next() >= chance) return false;
                trucks.struck(t.id, true);
                return true;
              },
              mgSweep: tankSweep
            })
          : null;
      /* Machine guns in sandbagged nests (nests.js; opts.nests false: none), for whoever comes by. The soldier's own
         action (tactics/soldier 'man-gun') goes to one; his rounds from it are his fire like any other (fireBody). */
      var atGun = function (b) {
        if (isBlind(b)) return false; // he lets go of it
        return b.idx === rt.player ? !!b.wantsGun : rt.actionName[b.idx] === 'man-gun';
      };
      var nests = nestPlaces.length
        ? Nests.create({
            places: nestPlaces,
            autoFill: opts.nestAutoFill !== false,
            roster: order,
            available: function (b, destination) {
              return (
                b.idx !== rt.player &&
                rt.i.alive[b.idx] &&
                b.hp >= 60 &&
                !b.aboard &&
                !b.dragging &&
                !opts.missionMap?.landing?.has(b) &&
                (!b.sectorBounds || b.sectorBounds.allowed(destination.x, destination.z))
              );
            },
            // On a tripod it holds a tighter group than on a bipod.
            weapon: function (side) {
              var g = Weapons.issue(side, ROLE.gunner);
              g.combatSigmaAt100 *= 0.6;
              if (side === 0) g.label = 'Browning M1919A4';
              return g;
            },
            time: function () {
              return time;
            },
            body: function (id) {
              return bodies[id];
            },
            acting: atGun,
            medic: ROLE.medic,
            going: function (id) {
              var b = bodies[id];
              return !!b && b.alive && !b.downed && atGun(b);
            }
          })
        : null;
      if (nests) rt.adapter.nestAssignment = nests.assignment;
      if (nests)
        rt.adapter.gunFor = function (id, x, z, foe) {
          var b = bodies[id];
          return (b.gunAsk =
            b.downed || b.toss || b.lob || b.role === ROLE.medic
              ? null
              : nests.gunFor(b, { x: x, z: z }, foe));
        };
      /* Troop trucks (Ivan 2026-12-25: faster troop movement; trucks.js owns them). opts.trucks: true or 1 to 4 a side;
         none by default, and then the battle is as it was. A truck fetches a squad with far to go and puts it down 50 m
         short of its ground; shot at, the men get down and fight, then get back on; a relief is driven fast; a truck
         can be destroyed, and another comes up later. Who rides is a man of the world (b.aboard: the truck's id, b.seat):
         his own actions walk him to the tailboard and keep him seated, the truck's seat places him (carry). */
      var trucks =
        opts.trucks && Trucks
          ? Trucks.create({
              option: opts.trucks,
              released:
                opts.logisticsMobility === true
                  ? (side, j) => {
                      if (rt.flags.logisticsMobility) logistics.release(side, j);
                    }
                  : undefined,
              support,
              gain: opts.truckGain !== false,
              route: opts.truckRoute !== false,
              grace: opts.laneGrace !== false,
              seed: seed,
              size: size,
              dt: dt,
              terrain: terrain,
              sideName: sideName,
              start: function (side) {
                return startLine[side];
              },
              men: function () {
                return bodyList(null, true);
              },
              tanks: function () {
                return armor ? armor.tanks : [];
              },
              body: function (id) {
                return bodies[id] || null;
              },
              played: function (m) {
                return m.idx === rt.player;
              },
              squadIdx: function (m) {
                return rt.idOf(m.squad);
              },
              squads: function (side) {
                var out = [];
                for (var s = 0; s < rt.n; s++)
                  if (rt.i.kind[s] === K.SQUAD && rt.i.alive[s] && rt.i.side[s] === side) {
                    var q = truckSquad(s);
                    if (q) out.push(q);
                  }
                return out;
              },
              squad: function (s) {
                return truckSquad(s);
              },
              /* Under fire, or making out an enemy within r m (one only heard, within a third of that; one he was told
                 of is not in front of him). */
              contact: function (m, r) {
                if (m.downed || !m.alive) return false;
                if (rt.i.underFire[m.idx]) return true;
                var th = rt.bestTrack(m.idx);
                if (!th || th.conf <= 0.25 || rt.t - th.seen >= 4) return false;
                return th.d < (th.src === 0 ? r : th.src === 2 ? r / 3 : 0);
              },
              board: function (m, id, seat) {
                m.aboard = id;
                m.seat = seat;
                m.wantsRide = m.idx === rt.player ? m.wantsRide : null;
                m.nav = m.rs = null;
              },
              carry: function (m, x, z, heading, moving) {
                moveBodyTo(m.id, x, z, heading);
                m.aimHeading = heading;
                m.moving = moving;
                m.stance = 'crouch';
              },
              alight: function (m, x, z) {
                m.aboard = null;
                m.seat = null;
                m.wantsRide = null;
                m.moving = false;
                moveBodyTo(m.id, x, z);
                m.nav = m.rs = null;
              },
              burst: function (x, z, side, what) {
                stats.explosions++;
                rt.noise(x, z, side, 220, true);
                effects.push({ kind: 'explosion', x: x, z: z, life: 0.7, max: 0.7, r: 9 });
                sound({ kind: 'explosion', x: x, z: z, side: side });
                mark({ kind: 'scorch', x: x, z: z, r: 3 });
                return burstMen(x, z, side, what, bodyList(null, true));
              },
              ground: function (x, z) {
                groundChanged(x, z, bodyList(null, true));
              },
              canStep: function (m, x, z) {
                return shoveOk(m, x, z);
              },
              noise: function (x, z, side, range) {
                rt.noise(x, z, side, range, true);
              }
            })
          : null;
      /* A squad as the trucks see it: its men on their feet (its senior man first), where it is sent (the objective
         of its order, else its leader's task), and whether it is a relief (the reserve, or fresh men come up). */
      function truckSquad(s) {
        var ext = rt.ext[s],
          men = [];
        for (var m = 0; m < order.length; m++) {
          var b = bodies[order[m]];
          if (b.squad === ext && b.alive && !b.downed) men.push(b);
        }
        if (!men.length) return null;
        var ord = rt.orders[s],
          ob = ord && ord.objectiveId ? rt.objectives.get(ord.objectiveId) : null,
          dest = ob ? { x: ob.x, z: ob.z, id: ob.id } : null;
        // A lift serves the current leg, not the objective beyond the line.
        const wave = rt.flags.coordinatedAssault && ord?.wave;
        if (
          wave &&
          (wave.step == null || wave.watch || wave.stopped || rt.t < wave.step || rt.waveStatus?.[s]?.halted)
        )
          dest = { x: wave.x, z: wave.z, id: wave.axis };
        return {
          idx: s,
          id: ext,
          men: men,
          dest: dest,
          relief: rt.i.role[s] === 1 || /-r\d+$/.test(ext)
        };
      }
      if (trucks) {
        rt.adapter.boardFor = function (id) {
          var b = bodies[id];
          return b && !b.toss && !b.lob ? trucks.boardFor(b) : null;
        };
        rt.adapter.riding = function (id) {
          var b = bodies[id];
          return !!(b && b.aboard);
        };
        /* An enemy truck he sees to fire at when he has nobody to aim at: in his line of sight, and in front of him
           or near; looked for again twice a second. */
        if (TRUCK_TARGETS)
          rt.adapter.truckMark = function (id) {
            var b = bodies[id];
            if (!b || b.aboard) return null;
            if (b.truckMark && time - b.truckMark.at < 0.5)
              return b.truckMark.k && !b.truckMark.k.wreck ? b.truckMark.k : null;
            var k = trucks.markFor(b, function (t, d) {
              if (d > 30 && Math.abs(angleDiff(b.heading, Math.atan2(t.x - b.x, t.z - b.z))) > 1.3)
                return false;
              return los(b.x, b.z, t.x, t.z, b.stance, 'stand');
            });
            b.truckMark = { at: time, k: k };
            return k;
          };
      }
      // Where a man on his way to (x, z) walks behind a tank, or must get out of its way (armor.js screenFor).
      if (armor && (opts.tankScreen !== false || opts.hedgerows !== false))
        rt.adapter.tankScreenFor = function (id, x, z, foe) {
          var b = bodies[id],
            p = b && !b.downed && !b.toss && !b.lob ? armor.screenFor(b, x, z, foe) : null;
          /* He keeps the tank's pace: faster while he is short of his place, slower ahead of it. */
          if (b) b.tankPace = p && !p.aside ? clamp(p.v + 0.6 * p.gap, 0.6, 2.8) : 0;
          return p;
        };
      var TANK_MG = { model: 'tank-mg', damage: Weapons ? Weapons.RIFLE_DAMAGE : 1 };
      // One round of it along a hedge, at nobody he sees: from (x, z) to (tx, tz). It keeps heads down there.
      function tankSweep(tank, tx, tz, x, z, loud) {
        stats.shots++;
        if (loud) rt.noise(tank.x, tank.z, tank.side, 145, true);
        lastShot = { kind: 'shot', x: x, z: z, tx: tx, tz: tz, side: tank.side, from: tank.id, life: 0.09 };
        lastShot.model = tank.side === 0 ? 'm1919a6' : 'mg42';
        lastShot.stance = 'stand';
        effects.push(lastShot);
        if (!loud) return;
        var foes = bodyList(1 - tank.side, true);
        foes.forEach(function (m) {
          if (dist(m.x, m.z, tx, tz) < BEATEN) rt.signal(m.idx, 'suppressed', { x: x, z: z });
        });
        sound({ kind: 'impact', x: tx, z: tz, sx: x, sz: z, surface: surfaceAt(tx, tz), from: -1 });
        /* areaFire: the counted round of the sweep, through its gun's group (the side's machine gun, braced), may
           strike a man on its line. Only the loud round counts, as only it frightens. */
        if (AREA_FIRE) {
          var gun = Weapons.issue(tank.side, ROLE.gunner),
            d = dist(x, z, tx, tz),
            sigma = gun && d > 0 ? Weapons.sigmaAt(gun, d, 0, true) : 0;
          if (sigma > 0) {
            var off = gauss(rng) * sigma,
              ax = tx + ((tz - z) * off) / d,
              az = tz - ((tx - x) * off) / d;
            areaStrike(
              { id: tank.id, idx: -1, side: tank.side, x: x, z: z, weapon: TANK_MG, stance: 'stand' },
              gun,
              ax,
              az,
              sigma,
              foes
            );
          }
        }
      }
      /* One round of a tank's machine gun at a man, from (x, z): the chance, cut by his posture, his moving and what
         stands in front of him, and the wound, are a rifle round's (fireRound). True if it struck him. */
      function tankRound(tank, m, x, z, chance, loud) {
        var arm = { id: tank.id, idx: -1, side: tank.side, x: x, z: z, weapon: TANK_MG, stance: 'stand' },
          d = dist(x, z, m.x, m.z);
        stats.shots++;
        weaponStat(arm).shots++;
        if (loud) rt.noise(tank.x, tank.z, tank.side, 145, true);
        lastShot = { kind: 'shot', x: x, z: z, tx: m.x, tz: m.z, side: tank.side, from: tank.id, life: 0.09 };
        lastShot.model = tank.side === 0 ? 'm1919a6' : 'mg42'; // whose tracers and reach it has
        lastShot.stance = 'stand';
        effects.push(lastShot);
        var mask = terrain.maskAt(x, z, m.x, m.z, 2.3, terrain.eye(m.x, m.z, m.stance), 2.5),
          top = m.stance === 'prone' ? 0.5 : m.stance === 'crouch' ? 1.2 : 1.75,
          shows = mask > 0 ? clamp((top - mask) / top, 0.15, 1) : 1,
          hole = terrain.featureAt(m.x, m.z),
          dug = !!(hole && (hole.type === 'trench' || (hole.type === 'foxhole' && m.stance === 'prone')));
        if (dug) chance *= m.stance === 'stand' && d > 5 ? 0.35 : 0;
        chance *= (m.stance === 'prone' ? 0.45 : m.stance === 'crouch' ? 0.7 : 1) * (m.moving ? 0.76 : 1);
        if (m.aboard) {
          shows = Math.min(shows, TRUCK_SHOWS);
          if (trucks) trucks.struck(m.aboard, true);
        }
        if (rng.next() < chance * Math.min(1, shows * 1.25) && !nestShields(m, x, z)) {
          noteHit(arm, d);
          strike(arm, m, dug ? { part: 'head', damage: 100 } : armed(arm, woundFor(m, shows)));
          return true;
        }
        rt.signal(m.idx, 'suppressed', { x: x, z: z });
        weaponStat(arm).suppressed++;
        sound({ kind: 'impact', x: m.x, z: m.z, sx: x, sz: z, surface: surfaceAt(m.x, m.z), from: -1 });
        return false;
      }
      /* Satchel charges (Ivan 2026-12-23), in a battle with tanks (opts.satchel false: none): two riflemen of a squad
         carry one each. The soldier's own action (tactics/soldier 'satchel') goes for the tank; here is which tank
         and from where (rt.adapter.satchelFor), the throw, and the burst. */
      var SATCHEL = armor && opts.satchel !== false,
        BAG = { damage: 200, core: 3, reach: 15 }, // to men, as GRENADE's figures
        BAG_FUSE = 10, // s from his hand
        BAG_THROW = 13, // m, the farthest
        BAG_WINDUP = 1.3, // s from starting the throw to letting go (his pictures': braid/atlas.js)
        BAG_AFTER = 0.3, // s more before he may run
        /* A charge set down instead of thrown (Ivan 2026-12-24; opts.charges false: thrown only): PLACE_S on his knees
           to set it, within PLACE_M, and PLACE_FUSE to get clear. */
        PLACE_S = 2,
        PLACE_M = 1.6,
        PLACE_FUSE = BAG_FUSE;
      function issueSatchels(list) {
        var had = {};
        list.forEach(function (b) {
          if (b.role !== ROLE.rifleman || (had[b.squad] || 0) >= 2) return;
          had[b.squad] = (had[b.squad] || 0) + 1;
          b.satchels = 1;
        });
      }
      if (SATCHEL) {
        issueSatchels(bodyList(null, true));
        rt.adapter.satchelFor = function (id) {
          var b = bodies[id];
          if (!b || !b.satchels || b.toss || b.downed || time < (b.satchelWait || 0)) return null;
          var k = armor.satchel.foeFor(b);
          if (!k) return CHARGES ? sapJob(b) : null;
          // One man at a time for a tank, and none while a charge is on its way or lying by it.
          for (var j = 0; j < grenades.length; j++)
            if (grenades[j].kind === 'satchel' && dist(grenades[j].x, grenades[j].z, k.x, k.z) < 10)
              return null;
          for (var o in bodies) {
            var c = bodies[o];
            if (c === b || c.side !== b.side || !c.alive || c.downed || c.satchelOn !== k.id) continue;
            if (c.toss || rt.actionName[c.idx] === 'satchel') return null;
          }
          var last = b.satchelOn === k.id ? b.satchelGo : null,
            aim = armor.satchel.deck(k, 0),
            d = dist(b.x, b.z, aim.x, aim.z),
            clear = d > 4 && d < BAG_THROW - 2 && !throughHouse(b.x, b.z, k.x, k.z),
            go = clear ? { x: b.x, z: b.z } : armor.satchel.standFor(k, b, last);
          if (!go) return null;
          b.satchelOn = k.id;
          b.satchelGo = go;
          return { x: aim.x, z: aim.z, goX: go.x, goZ: go.z, throwNow: clear };
        };
      }
      // No tank to go for: a hedgerow one of his own waits at, for a hole (armor.js sapFor).
      function sapJob(b) {
        var s = armor.satchel.sapFor(b);
        if (!s) return null;
        s.place = true;
        s.throwNow = dist(b.x, b.z, s.x, s.z) < PLACE_M;
        return s;
      }
      /* He starts the throw: he stands or kneels to it, and lets go BAG_WINDUP later (tossing). Not with a friend
         lying or standing where it will go off, unless the player says so. */
      function startToss(b, at) {
        if (!SATCHEL || !b.satchels || b.toss) return;
        var d = dist(b.x, b.z, at.x, at.z),
          direct = b.idx === rt.player;
        if (at.place) {
          if (CHARGES && d <= PLACE_M)
            b.toss = { at: time, low: true, x: at.x, z: at.z, direct: direct, gone: false, place: true };
          return;
        }
        if (d < 3 || d > BAG_THROW + 2) return;
        if (!direct) {
          var near = bodyList(b.side, true);
          for (var k = 0; k < near.length; k++)
            if (near[k] !== b && dist(near[k].x, near[k].z, at.x, at.z) < 7) {
              b.satchelWait = time + 1.5;
              return;
            }
        }
        b.toss = { at: time, low: b.stance !== 'stand', x: at.x, z: at.z, direct: direct, gone: false };
      }
      // Each tick of it: his body belongs to the throw. it: his intent this tick.
      function tossing(b, it) {
        var toss = b.toss,
          windup = toss.place ? PLACE_S : BAG_WINDUP;
        if (!toss.gone && time - toss.at >= windup - 1e-6) (toss.place ? setDown : letGo)(b, toss);
        if (!b.toss) return;
        if (toss.gone && time - toss.at >= windup + BAG_AFTER) {
          b.toss = null;
          return;
        }
        it.move = false;
        it.fire = it.throw = it.smoke = 0;
        it.treat = it.drag = -1;
        it.roll = null;
        it.stance = toss.low ? 'crouch' : 'stand';
        it.aim = Math.atan2(toss.x - b.x, toss.z - b.z);
      }
      // He sets it down before him, against whatever stands there, and pulls the igniter.
      function setDown(b, toss) {
        var d = dist(b.x, b.z, toss.x, toss.z) || 1,
          x = b.x,
          z = b.z;
        for (var q = 0.1; q <= d; q += 0.1) {
          var nx = b.x + ((toss.x - b.x) * q) / d,
            nz = b.z + ((toss.z - b.z) * q) / d;
          if (!free(nx, nz, 0.1)) break;
          x = nx;
          z = nz;
        }
        toss.gone = true;
        b.satchels--;
        // prettier-ignore
        grenades.push({ kind: 'satchel', placed: true, a: b.heading, fuse: PLACE_FUSE, side: b.side, from: b.id, x: x, z: z,
          sx: x, sz: z, ix: x, iz: z, tx: x, tz: z, H: 0, s1: 1, h: 0, bounced: false, flightA: 0.05, flight: 0.05, t: 0 });
        armor.stats.satchels.placed = (armor.stats.satchels.placed || 0) + 1;
        armor.satchel.sapped(x, z, false);
      }
      /* Downed before it left his hand (Ivan 2026-12-24): it was primed, so it falls where he lies, live, and goes off
         when it would have had he finished (the rest of the wind-up, then its own fuse). A set charge stays a set one. */
      function dropLive(b, toss) {
        b.toss = null;
        if (toss.gone) return;
        var left = Math.max(0, (toss.place ? PLACE_S : BAG_WINDUP) - (time - toss.at)),
          x = b.x,
          z = b.z;
        b.satchels--;
        // prettier-ignore
        grenades.push({ kind: 'satchel', placed: !!toss.place, dropped: true, a: b.heading, fuse: left + (toss.place ? PLACE_FUSE : BAG_FUSE),
          side: b.side, from: b.id, x: x, z: z, sx: x, sz: z, ix: x, iz: z, tx: x, tz: z, H: 0, s1: 1, h: 0,
          bounced: false, flightA: 0.05, flight: 0.05, t: 0 });
        armor.stats.satchels.dropped = (armor.stats.satchels.dropped || 0) + 1;
        if (toss.place) armor.satchel.sapped(x, z, false);
      }
      function letGo(b, toss) {
        var at = toss;
        if (!toss.direct) {
          var k = armor.tanks.find(function (t) {
            return t.id === b.satchelOn;
          });
          at = k && armor.satchel.deck(k, 1.2);
          // It has driven off meanwhile: he keeps the bag.
          if (!at || k.wreck || dist(b.x, b.z, at.x, at.z) > BAG_THROW + 2) {
            b.toss = null;
            return;
          }
        }
        toss.gone = true;
        b.satchels--;
        var d = dist(b.x, b.z, at.x, at.z),
          spread = 0.3 + d * 0.05,
          tx = clamp(at.x + rng.range(-spread, spread), 2, size - 2),
          tz = clamp(at.z + rng.range(-spread, spread), 2, size - 2),
          over = armor.satchel.on(tx, tz);
        // A tank's own hull is no wall to a bag thrown on top of it.
        var g = armor.satchel.past(over, function () {
          return launch({ kind: 'satchel', fuse: BAG_FUSE, side: b.side, from: b.id }, b, tx, tz, 20);
        });
        grenades.push(g);
        armor.stats.satchels.thrown++;
        effects.push({ kind: 'throw', x: b.x, z: b.z, life: 0.2 });
        sound({ kind: 'throw', x: b.x, z: b.z, side: b.side, from: b.idx });
      }
      // Landed: on a tank's deck it lies there and rides along with it.
      function ride(g) {
        if (g.on === undefined) {
          g.on = armor.satchel.on(g.tx, g.tz);
          if (g.on) {
            armor.stats.satchels.on++;
            var s = Math.sin(g.on.heading),
              c = Math.cos(g.on.heading),
              dx = g.tx - g.on.x,
              dz = g.tz - g.on.z;
            g.lie = [dx * c - dz * s, dx * s + dz * c, g.on.heading];
          }
        }
        if (!g.on) return;
        var sn = Math.sin(g.on.heading),
          cs = Math.cos(g.on.heading);
        g.x = g.tx = g.on.x + g.lie[0] * cs + g.lie[1] * sn;
        g.z = g.tz = g.on.z - g.lie[0] * sn + g.lie[1] * cs;
        g.h = 1.8;
      }
      function explodeSatchel(g) {
        if (aa) aa.burst(g, 6);
        stats.explosions++;
        mark({ kind: 'scorch', x: g.tx, z: g.tz, r: 2.6 });
        rt.noise(g.tx, g.tz, g.side, 240, true);
        if (reinforce) blastPosts(g.tx, g.tz);
        if (nests) nests.blast(g.tx, g.tz, 4);
        if (trucks) trucks.blast(g.tx, g.tz, true, 3.5);
        var all = bodyList(null, true),
          hurt = burstMen(g.tx, g.tz, g.side, BAG, all);
        armor.stats.burstHits += hurt.hits;
        armor.satchel.charge(g.tx, g.tz, g.side, g.on || null);
        if (terrain.damage) {
          var before = terrain.damage.revision;
          // Set against a hedgerow's bank it blows a hole a tank can use.
          if (g.placed) terrain.impact(g.tx, g.tz, time, 'ram');
          terrain.impact(g.tx, g.tz, time, 'shell');
          if (before !== terrain.damage.revision) groundChanged(g.tx, g.tz, all);
        }
        if (g.placed) armor.satchel.sapped(g.tx, g.tz, true);
      }
      /* Rifle grenades (Ivan 2026-12-24), in a battle with tanks (opts.rifleGrenades false: none): the American M9A1 off
         the M7, which his riflemen carry (three launchers to a squad of twelve), and the German Schiessbecher, one a
         squad. The soldier's own action (tactics/soldier 'rifle-grenade') goes for the tank; armor.js `rifle` says
         which, from where, and flies it; here is who has them, the fitting, the aiming and the shot. b.lob: {at (when
         he began), x, z, k (the tank), low, direct (the player's), fired (when), slow (s it takes to fit)}. */
      var RIFLE_GRENADES = armor && opts.rifleGrenades !== false,
        LOB = {
          EACH: [3, 5], // grenades a man, by side
          MEN: [3, 1], // of a squad at most, by side
          FIT: 2.5, // s from starting to a grenade on the muzzle and a blank in the breech
          AIM: 1.1, // s more to lay it (his)
          HOLD: 4, // s he keeps it laid for a clear shot before he gives it up
          AFTER: 0.7, // s he stays in his aim after it
          UP: 1.2 // m over the ground where he aims on a tank
        };
      // The last riflemen of a squad first: the first two have the satchel charges.
      function issueRifleGrenades(list) {
        var had = {};
        for (var j = list.length - 1; j >= 0; j--) {
          var b = list[j];
          if (b.role !== ROLE.rifleman || (had[b.squad] || 0) >= LOB.MEN[b.side]) continue;
          had[b.squad] = (had[b.squad] || 0) + 1;
          b.rifleGrenades = LOB.EACH[b.side];
        }
      }
      if (RIFLE_GRENADES) {
        issueRifleGrenades(bodyList(null, true));
        rt.adapter.rifleGrenadeFor = function (id) {
          var b = bodies[id];
          if (!b || b.downed || b.toss) return null;
          // At it already: he sees it through.
          if (b.lob) return { x: b.lob.x, z: b.lob.z, low: b.lob.low, fireNow: true, begun: true };
          if (!b.rifleGrenades || time < (b.lobWait || 0)) return null;
          var f = armor.rifle.foeFor(b, b.lobGo);
          b.lobGo = f && f.go;
          if (!f) return null;
          b.lobOn = f.k;
          return {
            x: f.x,
            z: f.z,
            goX: f.go && f.go.x,
            goZ: f.go && f.go.z,
            low: !f.go && terrain.los(b.x, b.z, f.x, f.z, 1.05, 2),
            fireNow: !f.go
          };
        };
      }
      // He begins (or, the player's man, keeps on): want: {x, z, fire}.
      function lobbing(b, it, want) {
        var direct = b.idx === rt.player,
          lob = b.lob;
        if (lob && lob.fired == null) {
          // He is called to something else, or the player puts it away: he takes it off again.
          if (direct !== lob.direct || (direct ? !want : it.action !== 'rifle-grenade')) lob = b.lob = null;
        }
        if (!lob) {
          if (!want || !b.rifleGrenades || b.toss || b.reload > 0) return;
          lob = b.lob = {
            at: time,
            x: want.x,
            z: want.z,
            k: direct ? null : b.lobOn,
            low: it.stance !== 'stand',
            direct: direct,
            fired: null
          };
        }
        if (lob.fired != null) {
          if (time - lob.fired >= LOB.AFTER) {
            b.lob = null;
            return;
          }
        } else if (direct) {
          lob.x = want.x;
          lob.z = want.z;
          lob.low = it.stance !== 'stand';
          if (want.fire && time - lob.at >= LOB.FIT) letFly(b, lob, 0);
        } else {
          var lead = lob.k.wreck ? null : armor.rifle.lead(lob.k, b.x, b.z);
          if (!lead || time - lob.at > LOB.FIT + LOB.AIM + LOB.HOLD) {
            b.lob = null;
            b.lobWait = time + 2;
            return;
          }
          lob.x = lead.x;
          lob.z = lead.z;
          if (time - lob.at >= LOB.FIT + LOB.AIM && laid(b, lob)) letFly(b, lob, LOB.UP);
          // Kneeling he has lost it behind something: he stands up to it.
          else if (lob.low && time - lob.at > LOB.FIT && !armor.shows(b, lob.k)) lob.low = false;
        }
        // The player's man may walk with it on; anyone else stands or kneels to it.
        it.fire = it.throw = it.smoke = 0;
        if (direct && lob.fired == null && it.stance !== 'prone') return;
        it.move = false;
        it.treat = it.drag = -1;
        it.roll = null;
        it.stance = lob.low ? 'crouch' : 'stand';
        it.aim = Math.atan2(lob.x - b.x, lob.z - b.z);
      }
      // Turned to it, it still in his sight and reach, and none of his own in the way or beside it.
      function laid(b, lob) {
        var d = dist(b.x, b.z, lob.x, lob.z),
          a = Math.atan2(lob.x - b.x, lob.z - b.z);
        if (Math.abs(angleDiff(b.aimHeading, a)) > 0.12 || !armor.shows(b, lob.k)) return false;
        var near = bodyList(b.side, true);
        for (var j = 0; j < near.length; j++) {
          var m = near[j];
          if (m === b) continue;
          if (dist(m.x, m.z, lob.x, lob.z) < 5) return false;
          var on = (m.x - b.x) * Math.sin(a) + (m.z - b.z) * Math.cos(a),
            off = Math.abs((m.x - b.x) * Math.cos(a) - (m.z - b.z) * Math.sin(a));
          // (Halfway it is well over a man's head.)
          if (on > 0 && on < d && (on < 12 || d - on < 12) && off < 0.6 + on * 0.02) return false;
        }
        return true;
      }
      function letFly(b, lob, up) {
        lob.fired = time;
        b.rifleGrenades--;
        b.flash = 0.08;
        armor.rifle.fire(b, lob, up, lob.direct ? 0 : clamp(rt.f.stress[b.idx], 0, 1));
        rt.f.lastFiredAt[b.idx] = time;
        rt.noise(b.x, b.z, b.side, 145, true);
        sound({
          kind: 'fire',
          x: b.x,
          z: b.z,
          tx: lob.x,
          tz: lob.z,
          side: b.side,
          role: b.role,
          from: b.idx
        });
      }
      // The generals commit their plans (intention): the pre-mission brief reads them.
      if (rt.flags.intention && Tactics.prepare) Tactics.prepare(rt);

      /* Who needs help, and who is to give it. A man down and not yet
       patched calls for a medic: friends within 25 m hear him, a medic
       hears the call passed along, and anyone within 60 m who
       can see him knows (his own squad's medic answers from 90 m, another
       squad's from 50 m). Bleeding walking wounded within 30 m are a
       medic's too. Only the nearest fighting rifleman within 15 m is offered a man
       to drag ("I've got him"), and a casualty someone already has is
       nobody else's. */
      function casualtyFor(b, cas) {
        var medic = b.role === ROLE.medic,
          best = null,
          bu = Infinity;
        for (var k = 0; k < cas.length; k++) {
          var o = cas[k];
          // A medic is his own casualty (SELF_AID); nobody else is.
          if ((o === b && !(medic && SELF_AID)) || o.side !== b.side) continue;
          if (o.helper && o.helper !== b.id) continue;
          var d = dist(b.x, b.z, o.x, o.z);
          if (medic) {
            if (o.medicBy && o.medicBy !== b.id && time - o.medicAt < 1) continue;
            /* His own squad's men from 90 m (the call passed along); another
             squad's from 50 m, or 80 m if that squad has lost its medic. */
            var reach = o.squad === b.squad ? 90 : medicOn[o.squad] ? 50 : 80;
            if (o.downed ? d > reach : d > 30) continue;
          } else if (!o.downed || o.nearestHelper !== b.id || d > 15) continue;
          /* casualtyKeep: the man he was going to in the last 3 s he still
           knows of and still prefers (30 m), unless one goes down. Lost
           from sight a moment, or a step nearer another, he turned from one
           to the other and back. */
          var kept = CAS_KEEP && b.casKeep && b.casKeep.id === o.id && time - b.casKeep.t < 3;
          var knows =
            kept || d < 25 || (medic && o.downed) || (d < 60 && los(b.x, b.z, o.x, o.z, b.stance, 'prone'));
          if (!knows) continue;
          // A man down first, then the bleeding; the man he already has stays his.
          var u =
            (o.downed ? 0 : 1000) +
            d -
            (medic && o.medicBy === b.id ? 30 : 0) -
            (kept && !(medic && o.medicBy === b.id) ? 30 : 0);
          /* Himself: before anyone when he bleeds badly (he would go down on
           the way), otherwise after the men down and before the others. */
          if (o === b) u = bleedRate(b) > 0.15 ? -100 : 500;
          if (u < bu) {
            bu = u;
            best = o;
          }
        }
        if (CAS_KEEP && best) b.casKeep = { id: best.id, t: time };
        return best
          ? {
              sub: best.idx,
              x: best.x,
              z: best.z,
              downed: best.downed,
              bleed: bleedRate(best),
              // On his feet, not bleeding, with a wound to dress (PATCH_UP).
              hurt: !best.downed && bleedRate(best) <= 0.05
            }
          : null;
      }
      function bleedRate(b) {
        return (b.bleedMinor || 0) + (b.bleedMajor || 0);
      }

      var medicOn = Object.create(null); // squad -> has a medic on his feet (perception)
      // Spec 027. Snapshot the published sets before
      // movement, never reconstruct a previous observation from a later body.
      // Opaque object identities are local to the match and never go on the wire.
      const observerAudit = sharedView || opts.observerAudit === true ? makeObserverAudit() : null;
      function makeObserverAudit() {
        const identities = new WeakMap();
        let frames = new WeakMap();
        let epoch = rt.epoch;
        function identity(body) {
          if (!identities.has(body)) identities.set(body, Object.freeze({}));
          return identities.get(body);
        }
        function contacts(indices) {
          const rows = [];
          if (indices)
            for (const idx of indices) {
              const o = bodies[rt.ext[idx]];
              if (!o || o.idx !== idx) continue;
              rows.push(Object.freeze({ idx, generation: identity(o), x: o.x, z: o.z }));
            }
          return Object.freeze(rows);
        }
        // Only a personal sighting still held by the observer can support a
        // mark. A relay replacing that track cannot move it or renew its age.
        let history = new WeakMap();
        const pending = [];
        function record(all) {
          if (epoch !== rt.epoch) history = new WeakMap();
          epoch = rt.epoch;
          frames = new WeakMap();
          pending.length = 0;
          for (const m of all) {
            if (!m.alive || m.downed) {
              history.delete(m);
              continue;
            }
            // observe() has stamped this step's tracks on the runtime clock.
            // World advances that clock in rt.step immediately after perception.
            pending.push({ m, stamp: rt.t, live: contacts(m.visible), downed: contacts(m.visibleDown) });
          }
        }
        function finish() {
          for (const { m, stamp, live, downed } of pending) {
            if (!m.alive || m.downed) {
              history.delete(m);
              continue;
            }
            const direct = history.get(m) || new Map();
            const marks = [];
            // Downed contacts have no fresh personal position track of their
            // own. Retire any earlier standing mark without creating another.
            for (const row of downed) direct.delete(row.idx);
            for (const row of live) {
              const { idx, x, z } = row;
              direct.set(idx, {
                stamp,
                mark: Object.freeze({ x, z, observedAt: time, expiresAt: +(time + 5).toFixed(6) })
              });
            }
            const base = m.idx * Braid.TRACKS;
            const { tr } = rt;
            const held = new Set();
            for (let i = base; i < base + Braid.TRACKS; i++) {
              const idx = tr.sub[i];
              const entry = direct.get(idx);
              if (
                !entry ||
                tr.src[i] !== Braid.SRC.seen ||
                tr.seen[i] !== entry.stamp ||
                !(tr.conf[i] > 0) ||
                time >= entry.mark.expiresAt
              )
                continue;
              held.add(idx);
              if (entry.mark.observedAt < time) marks.push(entry.mark);
            }
            for (const idx of direct.keys()) if (!held.has(idx)) direct.delete(idx);
            history.set(m, direct);
            frames.set(
              m,
              Object.freeze({
                epoch,
                at: time,
                observer: identity(m),
                live,
                downed,
                marks: Object.freeze(marks)
              })
            );
          }
          pending.length = 0;
        }
        function read(m) {
          if (epoch !== rt.epoch || !m || bodies[rt.ext[m.idx]] !== m || !m.alive || m.downed) return null;
          return frames.get(m) || null;
        }
        return { record, finish, read };
      }
      // Game balance values for the opt-in comparison. Sample once per
      // character per tick. Keep open and unsupported tiles at the legacy value.
      const viewScale = sharedView ? [] : null;
      function perception() {
        var all = bodyList(null, true);
        if (sharedView) {
          for (const actor of all) {
            const profile = terrain.observationProfiles.at(actor.x, actor.z);
            viewScale[actor.idx] = profile === 'woods' ? 0.65 : profile === 'wheat' ? 0.75 : 1;
          }
        }
        var cas = [];
        medicOn = Object.create(null);
        for (var mi = 0; mi < all.length; mi++)
          if (all[mi].role === ROLE.medic && !all[mi].downed) medicOn[all[mi].squad] = true;
        if (CARE)
          for (var ci = 0; ci < all.length; ci++) {
            var w = all[ci];
            if (w.downed ? !w.stabilized : bleedRate(w) > 0.05 || (PATCH_UP && hurtUndressed(w))) cas.push(w);
            if (!w.downed) continue;
            // The nearest fighting rifleman within 15 m is the one to drag him.
            var nh = null,
              nd = 15;
            for (var cj = 0; cj < all.length; cj++) {
              var hh = all[cj];
              if (hh.side !== w.side || hh.downed || hh.role === ROLE.medic) continue;
              var hd = dist(hh.x, hh.z, w.x, w.z);
              if (hd < nd) {
                nd = hd;
                nh = hh.id;
              }
            }
            w.nearestHelper = nh;
          }
        for (var a = 0; a < all.length; a++) {
          var b = all[a];
          if (b.downed) continue; // out of the fight: no longer looks or reports
          if (BLENDKORPER && isBlind(b)) {
            // Blinded: he hears the men about him, and that is all.
            rt.observe(b.idx, {
              x: b.x,
              z: b.z,
              heading: b.heading,
              hp: b.hp,
              ammo: b.ammo,
              stamina: b.stamina,
              grenade: null,
              visible: [],
              downEnemy: null,
              friends: all
                .filter(o => o !== b && o.side === b.side && !o.downed && dist(o.x, o.z, b.x, b.z) < 20)
                .map(o => ({ id: o.id, x: o.x, z: o.z, heard: true, withdrawing: false })),
              casualty: null
            });
            b.visible = new Set();
            b.downSeen = -1;
            if (DOWNED_SIGHT) b.visibleDown = new Set();
            continue;
          }
          var visible = [];
          var friends = [];
          var downEnemy = null,
            downD = 25,
            visibleDown = DOWNED_SIGHT ? [] : null;
          for (var c = 0; c < all.length; c++) {
            var o = all[c];
            if (o === b) continue;
            // A man lying wounded is nobody's company, and nobody's target
            // unless FINISH_OFF: then the nearest enemy he sees lying within
            // 25 m, in his field of view.
            if (o.downed) {
              // downedMedicSight: an enemy lying down he can see, by the rule for a prone man on his feet.
              if (sharedView && o.side !== b.side && dist(b.x, b.z, o.x, o.z) > 112 * 0.5 * viewScale[o.idx])
                continue;
              if (visibleDown && o.side !== b.side) {
                var dv = dist(b.x, b.z, o.x, o.z);
                if (
                  dv <= 112 * 0.5 &&
                  (dv <= 12 ||
                    ((o.x - b.x) * Math.sin(b.heading) + (o.z - b.z) * Math.cos(b.heading)) / (dv || 1) >=
                      focusCos(b)) &&
                  los(b.x, b.z, o.x, o.z, b.stance, 'prone')
                )
                  visibleDown.push(o.idx);
              }
              if (FINISH_OFF && o.side !== b.side && b.role !== ROLE.medic) {
                var dd0 = dist(b.x, b.z, o.x, o.z);
                if (dd0 < downD) {
                  var dot0 =
                    ((o.x - b.x) * Math.sin(b.heading) + (o.z - b.z) * Math.cos(b.heading)) / (dd0 || 1);
                  if ((dd0 <= 12 || dot0 >= focusCos(b)) && los(b.x, b.z, o.x, o.z, b.stance, 'prone')) {
                    downD = dd0;
                    downEnemy = { sub: o.idx, x: o.x, z: o.z, d: dd0 };
                  }
                }
              }
              continue;
            }
            var d = dist(b.x, b.z, o.x, o.z);
            if (o.side === b.side) {
              if (d < 45) {
                var oi = rt.intent(o.idx);
                if (FRIEND_SIGHT) {
                  // He hears him, or sees him; only a man he sees can be seen going back.
                  var sees =
                    (d <= 12 ||
                      ((o.x - b.x) * Math.sin(b.heading) + (o.z - b.z) * Math.cos(b.heading)) / (d || 1) >=
                        focusCos(b)) &&
                    los(b.x, b.z, o.x, o.z, b.stance, o.stance);
                  if (!sees && d >= 20) continue;
                  friends.push({
                    id: o.id,
                    x: o.x,
                    z: o.z,
                    heard: d < 20,
                    withdrawing: sees && !!o.moving && oi.action === 'fallback'
                  });
                  continue;
                }
                friends.push({
                  id: o.id,
                  x: o.x,
                  z: o.z,
                  heard: d < 20,
                  withdrawing: oi.action === 'fallback'
                });
              }
              continue;
            }
            var range = 112 * (o.stance === 'prone' ? 0.5 : o.stance === 'crouch' ? 0.75 : 1);
            if (sharedView) range *= viewScale[o.idx];
            if (o.moving) range *= 1.18;
            if (d > range) continue;
            var fx = Math.sin(b.heading),
              fz = Math.cos(b.heading);
            var dot = ((o.x - b.x) * fx + (o.z - b.z) * fz) / (d || 1);
            if (d > 12 && dot < focusCos(b)) continue; // ~68 degree focus cone (80 for the player's man, playerCone)
            if (!los(b.x, b.z, o.x, o.z, b.stance, o.stance)) continue;
            visible.push({
              sub: o.idx,
              id: o.id,
              x: o.x,
              z: o.z,
              vx: TRACK_MOTION ? o.vx || 0 : 0,
              vz: TRACK_MOTION ? o.vz || 0 : 0,
              stance: o.stance,
              moving: o.moving
            });
          }
          rt.observe(b.idx, {
            x: b.x,
            z: b.z,
            heading: b.heading,
            hp: b.hp,
            ammo: b.ammo,
            stamina: b.stamina,
            grenade: noticedGrenade(b),
            visible: visible,
            downEnemy: downEnemy,
            friends: friends,
            casualty: cas.length ? casualtyFor(b, cas) : null
          });
          b.visible = new Set(
            visible.map(function (v) {
              return v.sub;
            })
          );
          b.downSeen = downEnemy ? downEnemy.sub : -1;
          if (visibleDown) b.visibleDown = new Set(visibleDown);
          if (SIGHT_REACT) sighting(b);
        }
        if (observerAudit) observerAudit.record(all);
        // squadReports: a man lost unseen is found when a squadmate comes upon him lying there.
        for (var ul = unknownLoss.length - 1, finder; ul >= 0; ul--) {
          var lost = unknownLoss[ul];
          if (lost.alive && !lost.downed)
            unknownLoss.splice(ul, 1); // back on his feet
          else if ((finder = squadSees(lost, 'prone', false))) {
            rt.lossKnown(lost.idx, true);
            // He calls it: "Over here! One of ours is down!" (audio.js plays it). Presentation only.
            sound({
              kind: 'callout',
              event: 'foundBody',
              x: finder.x,
              z: finder.z,
              side: finder.side,
              from: finder.idx
            });
            unknownLoss.splice(ul, 1);
          }
        }
      }

      /* A grenade that has landed near him: he sees it land or hears the thud
       and the shout, about a third of a second after it lands. Nearest wins. */
      /* routeShout: farther off, his own side's grenade he also knows from the
       shout when he is within earshot of the thrower (ROUTE_SHOUT) and the
       way he means to go passes within its 13 m: the men who could run into
       it before it goes, and were not told. Within 16 m still wins. */
      var ROUTE_SHOUT = 30;
      function routeCrosses(b, g) {
        var it = rt.intent(b.idx);
        if (!it || !it.move) return false;
        var ax = b.x,
          az = b.z,
          dx = it.x - ax,
          dz = it.z - az,
          l2 = dx * dx + dz * dz,
          u = l2 ? clamp(((g.tx - ax) * dx + (g.tz - az) * dz) / l2, 0, 1) : 0;
        return dist(ax + u * dx, az + u * dz, g.tx, g.tz) < 13;
      }
      function noticedGrenade(b) {
        var best = null,
          bd = 16,
          bestG = null,
          heard = null,
          hd = Infinity;
        for (var k = 0; k < grenades.length; k++) {
          var g = grenades[k];
          const phos = isPhos(g);
          if ((g.kind === 'smoke' && !phos) || g.kind === 'bottle' || (phos && g.t >= g.fuse)) continue;
          if (phos && dist(b.x, b.z, g.tx, g.tz) > PHOS.reach + 2) continue;
          /* His own side's grenade he knows from the thrower's shout ("Fire
           in the hole!") as it leaves the hand, and where it is going; an
           enemy one only once it lands. */
          var own = g.side === b.side;
          if (g.t < (own ? 0.3 : g.flight + 0.35)) continue;
          var d = dist(b.x, b.z, g.tx, g.tz);
          if (d >= bd) {
            var thrower = own && rt.flags.routeShout && d >= 16 ? bodies[g.from] : null;
            if (
              thrower &&
              d < hd &&
              dist(b.x, b.z, thrower.x, thrower.z) < ROUTE_SHOUT &&
              routeCrosses(b, g)
            ) {
              hd = d;
              heard = { x: g.tx, z: g.tz, left: Math.max(0, g.fuse - g.t), friendly: true, route: true };
            }
            continue;
          }
          if (!own && d > 7 && !los(b.x, b.z, g.tx, g.tz, b.stance, 'prone')) continue;
          bd = d;
          best = { x: g.tx, z: g.tz, left: Math.max(0, g.fuse - g.t), friendly: own, burns: phos };
          bestG = g;
        }
        // It burns round him: out, whoever threw it.
        for (const s of burning)
          if (breathes(s.x, s.z, PHOS_FIRE.reach + 1, b.x, b.z))
            return { x: s.x, z: s.z, left: 6, friendly: s.side === b.side, burns: true };
        /* A nearer grenade that does not threaten him (13 m or more off, his
         way clear of it) does not hide the one his way crosses (review of
         b4126041, finding 1). */
        if (best && heard && bd >= 13 && !routeCrosses(b, bestG)) return heard;
        return best || heard;
      }

      function wrapAngle(a) {
        return Math.atan2(Math.sin(a), Math.cos(a));
      }
      function angleDiff(from, to) {
        return Math.atan2(Math.sin(to - from), Math.cos(to - from));
      }
      /* One rule for every position change: the end point is clear of solids
       and the segment does not cross one. Nothing walks through a wall. */
      function canStep(ax, az, bx, bz) {
        return free(bx, bz, WALL_MARGIN) && !terrain.segmentBlocked(ax, az, bx, bz, 0.25);
      }
      /* A man lying down takes ground: his head is where he was standing, his
       rifle reaches 0.75 m ahead of it and his body and legs 1.4 m behind.
       Neither may go into a wall. If the rifle would, he lies back from it;
       if his legs would, he lies forward. Checked every tick he is prone. */
      var PRONE_AHEAD = 0.75,
        PRONE_BEHIND = 1.4;
      function proneClear(x, z, fx, fz) {
        var ax = x + fx * PRONE_AHEAD,
          az = z + fz * PRONE_AHEAD,
          bx = x - fx * PRONE_BEHIND,
          bz = z - fz * PRONE_BEHIND;
        return {
          front: free(ax, az, 0.12) && !terrain.segmentBlocked(x, z, ax, az, 0.08),
          back: free(bx, bz, 0.25) && !terrain.segmentBlocked(x, z, bx, bz, 0.2)
        };
      }
      function settleProne(b) {
        // Only once he has stopped: a crawling man is already moving this tick.
        if (b.stance !== 'prone' || b.moving) return;
        var fx = Math.sin(b.heading || 0),
          fz = Math.cos(b.heading || 0),
          ok = proneClear(b.x, b.z, fx, fz);
        if (ok.front && ok.back) return;
        var dir = !ok.front ? -1 : 1; // rifle in the wall: back off; legs in it: forward
        for (var s = 0.1; s <= 1.2 + 1e-9; s += 0.1) {
          var nx = b.x + fx * s * dir,
            nz = b.z + fz * s * dir;
          if (!canStep(b.x, b.z, nx, nz)) return;
          /* settleSafe: a shuffle is a step like any other, never into the
           blast of a live friendly grenade (a man going flat at its 13 m
           edge shuffled 3 cm inside it). */
          if (
            SETTLE_SAFE &&
            !friendlyGrenadeSafe(b, b.x + fx * Math.min(s, 0.12) * dir, b.z + fz * Math.min(s, 0.12) * dir)
          )
            return;
          var o = proneClear(nx, nz, fx, fz);
          if (o.front && o.back) {
            // He shuffles there on his elbows, 1.2 m/s at most: no jumps.
            var step = Math.min(s, 0.12);
            b.x += fx * step * dir;
            b.z += fz * step * dir;
            b.moving = true;
            return;
          }
        }
      }
      // A man's own uninterrupted walk from one issued area to another.
      // Historical shelter against one directly observed point. Never look
      // up the tracked body. No sample is evidence of all-round protection.
      function footSample(b) {
        var th = rt.bestTrack(b.idx);
        if (
          !th ||
          th.src !== Braid.SRC.seen ||
          !(th.sub >= 0) ||
          th.vx !== 0 ||
          th.vz !== 0 ||
          !Number.isFinite(th.x) ||
          !Number.isFinite(th.z) ||
          !Number.isFinite(th.seen) ||
          th.seen < 0 ||
          th.seen > time ||
          time - th.seen > 30
        )
          return null;
        return {
          sub: th.sub,
          x: th.x,
          z: th.z,
          since: th.seen,
          sheltered: terrain.protectedAt(b.x, b.z, b.stance, th.x, th.z),
          exposed: 0,
          covered: false
        };
      }

      function extendSample(previous, sample, elapsed) {
        if (
          !previous ||
          !sample ||
          previous.sub !== sample.sub ||
          previous.x !== sample.x ||
          previous.z !== sample.z
        )
          return null;
        previous.since = Math.min(previous.since, sample.since);
        if (time - previous.since > 30) return null;
        // Count the interval as exposed if either endpoint was exposed.
        if (previous.sheltered && sample.sheltered) previous.covered = true;
        else previous.exposed += elapsed;
        previous.sheltered = sample.sheltered;
        return previous;
      }

      // Sample only ordinary foot execution. A missed tick (ride, casualty),
      // relocation, reassignment or restart breaks the chain. No path or
      // ground truth crosses the radio, only the traversed pair and time.
      function notePassage(b, dt) {
        var fixes = rt.footFix || (rt.footFix = []),
          sq = rt.i.parent[b.idx],
          prior = fixes[b.idx];
        if (
          !prior ||
          prior.epoch !== rt.epoch ||
          prior.sq !== sq ||
          Math.abs(time - prior.t - dt) > 0.0000011 ||
          prior.x !== b.previous.x ||
          prior.z !== b.previous.z
        ) {
          prior = fixes[b.idx] = { epoch: rt.epoch, sq: sq, origin: null };
        }
        var elapsed = time - prior.t;
        prior.x = b.x;
        prior.z = b.z;
        prior.t = time;
        var it = rt.objectives.values(),
          area = null;
        for (var step = it.next(); !step.done; step = it.next()) {
          var o = step.value;
          if (!(o.r > 0 && (o.x - b.x) ** 2 + (o.z - b.z) ** 2 <= o.r * o.r)) continue;
          if (area !== null) {
            prior.origin = null;
            if (rt.flags.assemblyIntel) prior.rear = null;
            return;
          }
          area = o.id;
        }
        var sample = null;
        // Independently track the last departure from friendly rear ground.
        // A rear area is never a destination or an objective. Re-entering
        // one starts a new clock. A gap replaced the entire fix above.
        const rear =
          rt.flags.assemblyIntel && area === null && sq >= 0
            ? Tactics.assemblyAt(rt.assemblyAreas?.[rt.i.parent[sq]], b.x, b.z)
            : null;
        if (rt.flags.footExposure) {
          if (area !== null || (prior.origin !== null && prior.shelter) || rear || prior.rear?.shelter)
            sample = footSample(b);
          if (prior.origin !== null && prior.origin !== area)
            prior.shelter = extendSample(prior.shelter, sample, elapsed);
        }
        if (rt.flags.assemblyIntel) {
          if (rear) {
            prior.rear = { origin: rear.id, departed: time, shelter: sample ? { ...sample } : null };
          } else if (prior.rear) {
            prior.rear.shelter = extendSample(prior.rear.shelter, sample, elapsed);
            if (area !== null) {
              recordPassage(b, sq, area, prior.rear, true);
              prior.rear = null;
            }
          }
        }
        if (area === null) return;
        if (prior.origin !== null && prior.origin !== area && sq >= 0)
          recordPassage(b, sq, area, prior, false);
        if (rt.flags.footExposure) prior.shelter = sample;
        prior.origin = area;
        prior.departed = time;
      }
      function recordPassage(b, sq, area, prior, assembly) {
        var pending = rt.pendingGround || (rt.pendingGround = []);
        var batch = pending[sq] || (pending[sq] = []);
        var trip = {
          side: rt.i.side[b.idx] === 0 ? 'us' : 'ge',
          axis: area,
          approach: prior.origin,
          direction: 'inbound',
          mobility: 'foot',
          source: rt.ext[b.idx],
          observation: String(time),
          observedAt: time,
          kind: 'traversed',
          complete: true,
          travelSeconds: time - prior.departed
        };
        var proof = prior.shelter;
        if (rt.flags.footExposure && proof) {
          trip.cover = !proof.exposed ? 'continuous' : proof.covered ? 'partial' : 'none';
          trip.exposedSeconds = proof.covered
            ? Math.min(proof.exposed, trip.travelSeconds)
            : trip.travelSeconds;
          trip.reference = { x: proof.x, z: proof.z, observedAt: proof.since };
        }
        if (assembly) {
          trip.assemblyEpoch = rt.epoch;
          trip.observation = prior.origin + '/' + time;
        }
        batch.push(trip);
      }
      function moveBody(b, it, dt) {
        b.moving = false;
        if (!it.move) {
          b.vx = b.vz = 0;
          return;
        }
        settleBody(b);
        /* Walls are crossed at doors: a goal on the other side of a building
         wall becomes a waypoint at the nearest door. */
        /* While he follows a planned path, the doors are chosen toward its
         next point, not the final goal. A path can run straight through a
         house by its two doors; choosing the door toward the goal sent him
         back out the door he came in by, and the path in again. */
        var rtx = it.x,
          rtz = it.z,
          pv = b.nav;
        if (b.needPath && pv && pv.pts.length && pv.i < pv.pts.length && samePlanGoal(pv, it.x, it.z)) {
          rtx = pv.pts[pv.i].x;
          rtz = pv.pts[pv.i].z;
        }
        // The player steers his own man (it.direct): no door routing or planned path for him.
        var rp = it.direct ? null : terrain.route(b.x, b.z, rtx, rtz),
          wp = null;
        /* Once through the first door point he keeps going to the second
         until he reaches it. In the doorway itself the route test flickers
         (the straight line to the goal no longer crosses the wall), and
         dropping the plan there sent him back to the first point: a man
         shuttling in a doorway for half a minute. */
        /* The plan belongs to the goal it was made for. A new goal beyond the
         same wall, the other way (a man who hauled a casualty in, then went
         for cover outside), got the old plan back on every tick the route
         test flickered and the new one on the others: in, out, in, out in
         the doorway for half a minute. */
        if (
          !rp &&
          !it.direct &&
          b.rs &&
          b.rs.stage === 1 &&
          time - b.rs.t < 10 &&
          dist(b.x, b.z, b.rs.second.x, b.rs.second.z) >= 1.0 &&
          dist(b.rs.tx, b.rs.tz, rtx, rtz) <= 4
        )
          rp = { id: b.rs.id, out: b.rs.out, first: b.rs.first, second: b.rs.second };
        if (rp) {
          if (!b.rs || b.rs.id !== rp.id || b.rs.out !== rp.out || time - b.rs.t > 10)
            b.rs = {
              id: rp.id,
              out: rp.out,
              stage: 0,
              t: time,
              tx: rtx,
              tz: rtz,
              first: rp.first,
              second: rp.second
            };
          if (b.rs.stage === 0 && dist(b.x, b.z, rp.first.x, rp.first.z) < 1.3) b.rs.stage = 1;
          wp = b.rs.stage === 0 ? rp.first : rp.second;
        } else b.rs = null;
        var gx = wp ? wp.x : it.x,
          gz = wp ? wp.z : it.z,
          // Passing through a house on a planned path: the door is the step,
          // and the plan is kept for after it.
          viaNav = !!wp && (rtx !== it.x || rtz !== it.z);
        /* A wall across the straight line means a planned path around it. The
         check is twice a second per man; plans are cached and budgeted. */
        if (!viaNav && time >= (b.navCheckAt || 0)) {
          b.navCheckAt = time + 0.5 + (b.idx % 5) * 0.05;
          b.needPath = !it.direct && terrain.segmentBlocked(b.x, b.z, gx, gz, 0.55);
          /* Asked to keep out of the enemy's sight (routeAvoid): a planned
           way, whether a wall is in the straight line or not. */
          if (!b.needPath && b.routeAvoid && dist(b.x, b.z, gx, gz) > 6) b.needPath = true;
          if (!b.needPath) b.nav = null;
        }
        if (b.needPath && !viaNav && !it.direct) {
          var nv = b.nav;
          /* A search that found no way is not retried for 3 s (it used to be
           retried every half second, each one expanding the full budget:
           the stutter near buildings). Searches are capped at 12000 cells,
           plenty for any route round a village. */
          var failedRecently = nv && !nv.pts.length && time - nv.t < 3 && dist(nv.gx, nv.gz, gx, gz) <= 4,
            atEnd = nv && nv.pts.length && nv.i === nv.pts.length - 1,
            lastPt = atEnd ? nv.pts[nv.i] : null;
          if (
            !failedRecently &&
            (!nv ||
              !samePlanGoal(nv, gx, gz) ||
              /* A way kept out of sight is planned again every 3 s (the enemy
               moves, smoke grows); asked for one, or no longer: a new plan.
               A search that found none keeps the plain way for those 3 s. */
              time - nv.t > (nv.want ? 3 : 8) ||
              nv.want !== !!b.routeAvoid ||
              nv.i >= nv.pts.length ||
              // At the end of a leg: plan the next one.
              (nv.leg && atEnd && dist(b.x, b.z, lastPt.x, lastPt.z) < 1.3) ||
              /* At the end of a plan that stops short of the goal (it was
               made for a goal close by, or ended on the nearest open cell):
               plan again rather than stand there until it is 8 s old. */
              (atEnd &&
                time - nv.t > 1 &&
                dist(b.x, b.z, lastPt.x, lastPt.z) < 0.9 &&
                dist(lastPt.x, lastPt.z, gx, gz) > 1.5))
          ) {
            if (navBudget > 0) {
              navBudget--;
              /* A goal hundreds of metres off behind a long hedgerow is beyond
               the search cap: no path, and a whole squad slid along the hedge
               for half a minute. Then he plans a 50 m leg along his line and
               goes on from its end. While the goal stays that far, later
               plans go straight to the leg, not the failing full search. */
              var far = dist(b.x, b.z, gx, gz) > 80,
                legAgain = far && nv && nv.leg && dist(nv.gx, nv.gz, gx, gz) <= 4,
                safe = !!b.routeAvoid && !legAgain,
                pts = legAgain
                  ? null
                  : terrain.path(b.x, b.z, gx, gz, safe ? 6000 : 12000, safe ? routeCost(b) : null),
                leg = false;
              // No way out of sight within the search: the plain way.
              if (!pts && safe) {
                safe = false;
                pts = terrain.segmentBlocked(b.x, b.z, gx, gz, 0.55)
                  ? terrain.path(b.x, b.z, gx, gz, 12000)
                  : [{ x: gx, z: gz }];
              } else if (safe) stats.care.safeRoutes++;
              if (!pts && far) {
                var ll = dist(b.x, b.z, gx, gz);
                pts = terrain.path(
                  b.x,
                  b.z,
                  b.x + ((gx - b.x) / ll) * 50,
                  b.z + ((gz - b.z) / ll) * 50,
                  12000
                );
                leg = !!pts;
              }
              nv = b.nav = {
                pts: pts || [],
                i: 0,
                gx: gx,
                gz: gz,
                t: time,
                leg: leg,
                want: !!b.routeAvoid,
                safe: safe
              };
            }
          }
          if (nv && nv.pts.length) {
            /* A waypoint may be discarded from 1.3 m away when the next one
             is already visible. At a blocked corner he must reach its centre
             more closely; skipping it early made him alternate avoidance
             sides against the next segment. */
            while (nv.i < nv.pts.length - 1) {
              var nextBlocked = terrain.segmentBlocked(
                  b.x,
                  b.z,
                  nv.pts[nv.i + 1].x,
                  nv.pts[nv.i + 1].z,
                  WALL_MARGIN
                ),
                reach = nextBlocked ? 0.7 : 1.3;
              if (dist(b.x, b.z, nv.pts[nv.i].x, nv.pts[nv.i].z) >= reach) break;
              nv.i++;
            }
            gx = nv.pts[nv.i].x;
            gz = nv.pts[nv.i].z;
          }
        }
        var dx = gx - b.x,
          dz = gz - b.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        if ((d < (b.arriveTol || 0.9) && !wp && !b.needPath) || d < 0.05) {
          b.vx = b.vz = 0;
          return;
        }
        // Out of breath, a sprint is a stumbling jog.
        var dash = (b.stamina == null || b.stamina > 0.02 ? 4.7 : 2.4) * (b.dashMul || 1);
        // His own pace (VARIETY, MEDIC_KIT): 1 for everyone otherwise.
        /* playerGait: the played man walks ('slow', 1.5 m/s, the rifle walk clip's own pace), runs ('walk',
         2.8 m/s, the pace everyone moves at) or sprints ('dash'). Only the player's input asks for 'slow'. */
        var speed =
          it.mode === 'dash'
            ? dash
            : (it.mode === 'crawl'
                ? 1.15 * (it.fast ? PLAYER_FAST_CRAWL : 1)
                : it.mode === 'slow'
                  ? PLAYER_WALK
                  : 2.8) * (b.speedMul || 1);
        if (b.tankPace && it.mode === 'walk' && rt.actionName[b.idx] === 'with-tank')
          speed = Math.min(speed, b.tankPace);
        if (it.stance === 'crouch') speed *= 0.74;
        if (it.stance === 'prone') speed *= 0.42;
        speed *= terrain.moveCost(b.x, b.z);
        if (rt.f.stress[b.idx] > 0.75) speed *= 0.82;
        // Getting into or out of a trench: a drop or a scramble over the lip.
        if (b.climb && time < b.climb.until) speed = Math.min(speed, b.climb.dir === 'out' ? 0.9 : 1.4);
        if (b.legHits) speed *= b.legHits > 1 ? 0.35 : 0.6; // a leg wound: he limps
        if (b.dragging) speed = Math.min(speed, DRAG_SPEED); // hauling a man by his harness
        /* The played man rolling prone (it.roll, only his input sets it): this tick's pace is what is left to the
         roll's point now (at most 4 m/s: the 1.0 s roll's steepest 0.1 s is about 2.3 m/s, so the cap never
         cuts the path on open ground), through the same walls. Never back: past it, he waits. */
        if (it.roll)
          speed = clamp(((it.roll.x - b.x) * it.roll.ux + (it.roll.z - b.z) * it.roll.uz) / dt, 0, 4);
        var dir = { x: dx / d, z: dz / d };

        /* Personal space: local repulsion, no central formation solver. Not
         over the last 3 m to a place in a room: men stand a window apart
         there, and the push kept him off his post. Hard separation still
         keeps bodies apart. */
        // A roll keeps its line: no spacing push (hard separation still keeps bodies apart).
        var all = (b.arriveTol < 0.9 && d < 3) || it.roll ? [] : bodyList(b.side, true),
          /* cornerSqueeze: a man posted in a doorway (a clearer at its inner
           point) or standing at a hedge's end pushed every comrade who came
           to pass him back off the door or the corner, into the wall, and
           the step was refused: men shuffling in a door or at a hedge's end
           for half a minute. Any planned way counts, not only its corners:
           its next point can lie 4-5 m past the hedge's end, or be the goal
           itself, the wall still across the straight line. A passage is
           passed: the man standing in it only keeps feet apart. */
          squeeze = (!!wp || !!b.needPath) && rt.flags.cornerSqueeze;
        for (var k = 0; k < all.length; k++) {
          var o = all[k];
          // The man he is going to help is the one body he goes right up to.
          if (o === b || (b.careFor && o.id === b.careFor)) continue;
          /* Nobody keeps an interval from a man lying wounded: he is ground to
           step round, and hard separation keeps feet off him. His spacing
           push steered a man passing him at a wall corner into the wall,
           and every step was refused: frozen for seconds beside him. */
          if (o.downed) continue;
          if (squeeze && !o.moving) continue;
          var ox = b.x - o.x,
            oz = b.z - o.z;
          var dd = ox * ox + oz * oz;
          if (dd > 1e-6 && dd < SPACE * SPACE) {
            var away = Math.sqrt(dd),
              // Gentle at the edge of his space, firm inside 2.5 m: men passing
              // through each other's line give way instead of brushing shoulders.
              push = 0.5 * (1 - away / SPACE) + (away < 2.5 ? 0.9 * (1 - away / 2.5) : 0);
            dir.x += (ox / away) * push;
            dir.z += (oz / away) * push;
          }
        }
        var dl = Math.sqrt(dir.x * dir.x + dir.z * dir.z) || 1;
        dir.x /= dl;
        dir.z /= dl;
        /* A man standing square in his way pushes him straight back: the two
         cancel and he presses into the man's back for minutes (seen in a
         house, a rifleman behind a comrade who had stopped). He steps round
         him instead, to one side, keeping the side he picked. */
        var gdx = dx / d,
          gdz = dz / d;
        if (!it.roll && dir.x * gdx + dir.z * gdz < 0.3) {
          if (!b.passSide) b.passSide = b.idx % 2 ? 1 : -1;
          var ps = b.passSide * 1.2,
            cs = Math.cos(ps),
            sn = Math.sin(ps);
          dir.x = gdx * cs + gdz * sn;
          dir.z = -gdx * sn + gdz * cs;
        } else b.passSide = 0;

        /* Facing: a man walks fastest where he faces. Sidestepping or backing
         away while he keeps his rifle on the enemy is slower. */
        var face = b.heading || 0,
          off = Math.abs(angleDiff(face, Math.atan2(dir.x, dir.z)));
        // A roll goes square to his facing by design: its pace is the clip's.
        /* it.evenCrawl (the played man only, mobile.js): crawling prone straight back (within 22.5 degrees of
         directly behind, the backward crawl sector) he keeps his forward pace; sideways and diagonals as before. */
        var evenBack = it.evenCrawl && it.stance === 'prone' && off >= Math.PI - Math.PI / 8;
        if (!it.roll && !evenBack)
          speed *= off < 0.8 ? 1 : 1 - 0.45 * Math.min(1, (off - 0.8) / (Math.PI - 0.8));

        var step = Math.min(speed * dt, d);
        // Keep the chosen passing side through an obstacle encounter. The old
        // hemisphere-dependent bias flipped abruptly when heading crossed east/west.
        var bias = b.avoidSide || (b.idx % 2 ? 1 : -1);
        // A roll only goes straight: blocked, it stops there (no sliding round the obstacle).
        var angles = it.roll
          ? [0]
          : [0, bias * 0.6, -bias * 0.6, bias * 1.15, -bias * 1.15, bias * 1.55, -bias * 1.55];
        var want = null,
          overDowned = false;
        /* Round a man lying wounded if any step clears him; boxed in (a
         doorway, two casualties side by side) he steps over him, slowly. */
        for (var pass = 0; pass < 2 && want == null; pass++) {
          if (pass) {
            if (!downedNear.length) break;
            step *= 0.5;
            overDowned = true;
          }
          for (var a = 0; a < angles.length; a++) {
            var ang = Math.atan2(dir.x, dir.z) + angles[a];
            var nx = b.x + Math.sin(ang) * step,
              nz = b.z + Math.cos(ang) * step;
            if (
              canStep(b.x, b.z, nx, nz) &&
              friendlyGrenadeSafe(b, nx, nz) &&
              (pass || clearOfDowned(b, nx, nz))
            ) {
              want = ang;
              if (a > 0) b.avoidSide = Math.sign(angles[a]);
              else b.avoidSide = 0;
              break;
            }
          }
        }
        /* Velocity, not teleport-steps: the step direction can swing between
         avoidance angles tick to tick, but a body only accelerates at ACCEL.
         This is what removes the shake. */
        var tvx = want == null ? 0 : (Math.sin(want) * step) / dt,
          tvz = want == null ? 0 : (Math.cos(want) * step) / dt;
        var vx = b.vx || 0,
          vz = b.vz || 0,
          ex = tvx - vx,
          ez = tvz - vz,
          el = Math.sqrt(ex * ex + ez * ez),
          lim = ACCEL * dt;
        if (el > lim) {
          ex *= lim / el;
          ez *= lim / el;
        }
        vx += ex;
        vz += ez;
        var tv2 = tvx * tvx + tvz * tvz;
        if (vx * vx + vz * vz < (tv2 > 0 ? Math.min(0.04, 0.25 * tv2) : 0.04)) {
          /* Below a slow shuffle he is standing still: no creep, no gait. The
           cut-off scales with the speed he means to go, or a frightened man
           crawling backwards (about 0.15 m/s) could never move at all. */
          b.vx = b.vz = 0;
          return;
        }
        var mx = b.x + vx * dt,
          mz = b.z + vz * dt;
        if (
          !canStep(b.x, b.z, mx, mz) ||
          !friendlyGrenadeSafe(b, mx, mz) ||
          (!overDowned && !clearOfDowned(b, mx, mz))
        ) {
          // The smoothed path would clip a wall or a live friendly grenade:
          // take the clear candidate step instead.
          if (want == null) {
            b.vx = b.vz = 0;
            b.moving = false;
            return;
          }
          vx = tvx;
          vz = tvz;
          mx = b.x + vx * dt;
          mz = b.z + vz * dt;
        }
        b.vx = vx;
        b.vz = vz;
        b.x = mx;
        b.z = mz;
        b.moving = true;
        trenchEdge(b);
      }
      /* A 1.5 m trench is not walked into. Crossing the edge starts a climb:
       0.6 s dropping in, 1.0 s hauling out (and a little breath), slow
       either way. The presentation animates it from b.climb. */
      function trenchEdge(b) {
        if (!terrain.featureAt) return;
        var f = terrain.featureAt(b.x, b.z),
          inT = !!(f && f.type === 'trench');
        // The trench line through here, for lying along it (see turnBody).
        b.trenchAxis = inT ? Math.atan2(f.x2 - f.x, f.z2 - f.z) : null;
        if (b.inTrench != null && inT !== b.inTrench) {
          b.climb = { dir: inT ? 'in' : 'out', from: time, until: time + (inT ? 0.6 : 1.0) };
          if (!inT) b.stamina = Math.max(0, (b.stamina == null ? 1 : b.stamina) - 0.06);
          effects.push({ kind: 'dust', x: b.x, z: b.z, life: 0.6, max: 0.6 });
        }
        b.inTrench = inT;
      }

      /* Stamina: a loaded infantryman sprints about 7 s (~33 m) before he is
       blown. Lying still he gets his breath back in about 3 s; standing or
       crouched a little slower; walking or crawling slowly. A leg wound tires
       him faster. The world owns the number; the AI decides what to do. */
      var SPRINT_SECONDS = 7,
        PLAYER_WALK = 1.5, // m/s (playerGait 'slow')
        /* The played man crawling with Run held (Ivan 2026-12-15, it.fast: only his input sets it): 1.5x the crawl,
         in every direction. Stamina is the crawl's as before; the crawl sheet follows distance, so it plays
         1.5x as fast with no extra speed-up. */
        PLAYER_FAST_CRAWL = 1.5;
      function breathe(b, it, speed, dt) {
        var s = b.stamina == null ? 1 : b.stamina;
        if (it.move && it.mode === 'dash' && speed > 3) s -= (dt / SPRINT_SECONDS) * (b.legHits ? 1.5 : 1);
        else if (!b.moving) s += dt * (b.stance === 'prone' ? 0.24 : 0.16);
        else s += dt * (it.mode === 'crawl' ? 0.07 : 0.05);
        b.stamina = clamp(s, 0, 1);
      }

      /* sightReact: when each enemy he sees came into his sight. A sighting
       broken for more than SIGHT_LOST s starts again, and makes him a man
       seen before (sightKnown). */
      /* SIGHT_SCALE (Ivan 2026-12-15, #958 headless retune): the main game's
       full recognition held fire long enough that, with breakReach, men
       stayed under fire and stuck/frozen rose past bounds (stuck +14%,
       frozen +19% on the standard set). A quarter of it keeps a reaction
       before aimed fire and clears the bounds (#958 sweep, S6). */
      var SIGHT_SCALE = 0.25,
        SIGHT_REACT_S = 0.7 * SIGHT_SCALE, // s: the main game's rifleman recognition (engagement.js REACT), scaled
        SIGHT_PREWARNED = 0.55, // engagement.js PREWARNED_REACT
        SIGHT_LOST = 1, // s out of his sight that makes the next sighting a fresh one
        SIGHT_FLOOR_S = 0.3, // s: sightFloor, the least wait to make out a man seen before
        REACQ_S = 0.3, // s: reacquire, a break in sight that makes him make the man out again
        POP_SETTLE_S = 0.1; // s: popSettle, his rifle settling on a man new or back in his sight
      var sightDown = []; // downedMedicSight: per soldier, his sight record of enemies lying down
      function sighting(b) {
        var s = rt.sight[b.idx];
        if (!s) s = rt.sight[b.idx] = { from: new Map(), last: new Map(), known: new Set(), back: new Map() };
        if (observedAim) {
          const old = sightTracks.get(b);
          if (old && (!b.visible.has(old.idx) || old.weapon !== b.weapon)) sightTracks.delete(b);
        }
        noteSeen(s, b.visible);
        if (b.visibleDown) {
          var sd = sightDown[b.idx];
          if (!sd)
            sd = sightDown[b.idx] = { from: new Map(), last: new Map(), known: new Set(), back: new Map() };
          noteSeen(sd, b.visibleDown);
        }
      }
      function noteSeen(s, seen) {
        seen.forEach(function (v) {
          var last = s.last.get(v);
          if (
            last == null ||
            last < time - SIGHT_LOST - 1e-9 ||
            // reacquire: a break of REACQ_S s or more also makes him make the man out again.
            (REACQUIRE && last < time - REACQ_S - 1e-9)
          ) {
            if (last != null) s.known.add(v);
            s.from.set(v, time);
          }
          /* popSettle: when the man came into his sight this time (new, or back after two ticks or more out of
             it). A one-tick flicker (at a foliage or smoke edge) does not restart the settle, so it cannot hold
             fire off him for as long as the flicker lasts (#1079 review). */
          if (POP_SETTLE && (last == null || last < time - 2 * dt - 1e-9)) s.back.set(v, time);
          s.last.set(v, time);
        });
      }
      // How long he takes to make out the man he sees (sightReact).
      function sightDelay(b, idx) {
        var known = !!(rt.sight[b.idx] && rt.sight[b.idx].known.has(idx)),
          d = SIGHT_REACT_S * (rt.f.react[b.idx] || 1) * (known ? SIGHT_PREWARNED : 1);
        return known && SIGHT_FLOOR ? Math.max(d, SIGHT_FLOOR_S) : d;
      }
      var AIM_SETTLE = 0.35, // s a radian of swing (aimSettle)
        AIM_ON = 0.2; // rad: within this of his aim he is on it (fireBody's aimed-fire test)

      /* The body turns toward what the man wants to face at a limited rate:
       his aim when fighting, otherwise the way he is going. Perception and
       fire both use this real facing, so a man cannot see or shoot behind him
       until he has turned. */
      var TURN = { stand: 4.7, crouch: 3.5, prone: 1.6 }; // rad/s: ~270, ~200, ~90 deg/s
      function turnBody(b, it, dt) {
        var want = null;
        if (it.aim != null) want = it.aim;
        else if ((b.vx || 0) * (b.vx || 0) + (b.vz || 0) * (b.vz || 0) > 0.09) want = Math.atan2(b.vx, b.vz);
        b.turned = 0;
        /* Lying in a trench he lies along it: within 25 degrees of the trench
         line, whichever way along it is nearer what he wants to face. A man
         flat across a 4.8 m trench would have his rifle or boots in a wall. */
        if (b.stance === 'prone' && b.trenchAxis != null) {
          var ref = want != null ? want : b.heading || 0,
            ax = b.trenchAxis;
          /* Which way along the trench: keep the end he already lies toward
           unless what he wants is clearly nearer the other one. The enemy
           is usually straight across, exactly between the two, and choosing
           afresh each tick flipped him end for end. */
          var keepAx = b.trenchFlip ? wrapAngle(ax + Math.PI) : ax;
          if (Math.abs(angleDiff(keepAx, ref)) > Math.PI / 2 + 0.35) b.trenchFlip = !b.trenchFlip;
          ax = b.trenchFlip ? wrapAngle(ax + Math.PI) : ax;
          var off = angleDiff(ax, ref),
            LIM = 0.44;
          want = wrapAngle(ax + (off > LIM ? LIM : off < -LIM ? -LIM : off));
        }
        if (want == null) return;
        var rate = (TURN[b.stance] || TURN.stand) * (rt.f.stress[b.idx] > 0.75 ? 0.8 : 1);
        var diff = angleDiff(b.heading || 0, want),
          lim = rate * dt,
          turn = diff > lim ? lim : diff < -lim ? -lim : diff;
        b.heading = wrapAngle((b.heading || 0) + turn);
        b.turned = Math.abs(turn);
        /* aimSettle: the widest he was off what he wants since he was last on
         it; coming on, his rifle settles for AIM_SETTLE s a radian of it. */
        if (AIM_SETTLE_ON) {
          var F = rt.f,
            j = b.idx;
          if (Math.abs(diff) > AIM_ON) F.aimSwing[j] = Math.max(F.aimSwing[j], Math.abs(diff));
          if (F.aimSwing[j] && Math.abs(diff - turn) <= AIM_ON) {
            F.aimSettleAt[j] = time + AIM_SETTLE * F.aimSwing[j];
            F.aimSwing[j] = 0;
          }
        }
      }

      /* A man lying wounded is ground to step round, like a wall: no step
       ends within the body gap of him (unless it takes the walker farther
       off, or he is the man the walker is going to help). Pressing into
       him only had hard separation push the walker straight back, tick
       after tick: a crawler stalled a metre from a casualty. */
      var downedNear = [];
      function clearOfDowned(b, x, z) {
        for (var k = 0; k < downedNear.length; k++) {
          var o = downedNear[k];
          if (o === b || (b.careFor && o.id === b.careFor)) continue;
          var to = dist(x, z, o.x, o.z);
          if (to < BODY_GAP && to < dist(b.x, b.z, o.x, o.z)) return false;
        }
        return true;
      }
      /* A planned path serves a new goal close to the one it was made for,
       but not one on the other side of a wall from it: a cover spot in a
       room 3 m from the old goal outside is a different way entirely. */
      function samePlanGoal(nv, gx, gz) {
        return dist(nv.gx, nv.gz, gx, gz) <= 4 && !terrain.segmentBlocked(nv.gx, nv.gz, gx, gz, 0);
      }
      /* A burst is over (weapons): he lets go of the trigger and re-lays the
       gun before the next one. */
      function endBurst(b) {
        b.burstLeft = 0;
        b.burstDue = 0;
        b.burstRound = 0;
        b.cooldown = Math.max(b.cooldown, b.weapon.burstPause || 0);
      }
      // The player's trigger on an automatic: the mode his weapon is drawn in.
      function playerAuto(w) {
        return w.selector ? w.selector[0] === 'auto' : w.auto;
      }
      /* medicProtect: a medic's pistol is his only while he fires it. For the tick it is his weapon and ammunition,
         and then goes back to the sidearm, so the runtime (and with it every AI rule) always sees him unarmed. */
      function fireBody(b, it, dt) {
        if (!b.sidearm) return fireBodyArmed(b, it, dt);
        b.weapon = b.sidearm.w;
        b.ammo = b.sidearm.ammo;
        try {
          fireBodyArmed(b, it, dt);
        } finally {
          b.sidearm.ammo = b.ammo;
          b.ammo = 0;
          b.weapon = null;
        }
      }
      /* ammoLoad: the spare magazines each weapon's man carries besides the one in it (FM 23-5, 23-7, 23-15 and the
         German loads: Garand belt and bandoleer, 98k pouches, carbine pouches, Thompson and MP 40 pouches, the
         FG 42's, a machine gun's belts with the gunner standing for his team). A weapon not listed is not counted. */
      var SPARE_MAGS = {
        'm1-garand': 12,
        'kar98k': 18,
        'm1-carbine': 4,
        'thompson': 5,
        'mp40': 5,
        'fg42': 8,
        'm1919a6': 3,
        'mg42': 4
      };
      // ammoLoad: is this the arm his load is counted for (his issued weapon, not a nest's gun or a pistol)?
      function counted(b) {
        return (
          AMMO_LOAD &&
          !b.gun &&
          !!b.weapon &&
          !(b.sidearm && b.weapon === b.sidearm.w) &&
          SPARE_MAGS[b.weapon.model] != null
        );
      }
      // ammoLoad: rounds he has besides the magazine in his weapon (his load, the first time it is asked).
      function spareOf(b) {
        if (b.spare == null) b.spare = SPARE_MAGS[b.weapon.model] * b.weapon.magazine;
        return b.spare;
      }
      // ammoLoad: the rounds a finished reload puts in his weapon, taken from his load.
      function refill(b) {
        var full = b.weapon ? b.weapon.magazine : 8;
        if (!counted(b)) return full;
        var n = Math.min(full, spareOf(b));
        b.spare -= n;
        if (n <= 0) {
          stats.ammo.dry++;
          b.dryAt = time;
          callout(b, 'outOfAmmo');
        } else if (b.spare <= 0) callout(b, 'ammoLow', 30); // his last magazine
        return n;
      }
      /* ammoLoad: a dry man (nothing in his weapon, nothing to load) is passed a magazine by a squadmate within
         SHARE_M he can see, with the same weapon and two magazines or more to spare (not the played man's), or
         takes the load of a fallen man of his side with the same weapon within PICK_M. Then he loads it. */
      var SHARE_M = 8,
        PICK_M = 3;
      function resupply(b) {
        if (!counted(b) || b.ammo > 0 || b.reload > 0 || spareOf(b) > 0) return;
        var model = b.weapon.model,
          mag = b.weapon.magazine,
          list = bodyList(b.side, false);
        for (var k = 0; k < list.length; k++) {
          var o = list[k];
          if (o === b || !o.weapon || o.weapon.model !== model || o.gun) continue;
          var d = dist(o.x, o.z, b.x, b.z);
          if (o.alive && !o.downed) {
            if (d > SHARE_M || o.squad !== b.squad || o.idx === rt.player) continue;
            if (spareOf(o) < 2 * mag || !los(b.x, b.z, o.x, o.z, b.stance, o.stance)) continue;
            o.spare -= mag;
            b.spare += mag;
            stats.ammo.shared++;
            callout(o, 'ammoShare');
            callout(b, 'ammoReceived');
          } else {
            if (d > PICK_M) continue;
            var left = spareOf(o) + Math.max(0, o.ammo || 0);
            if (left <= 0) continue;
            o.spare = 0;
            o.ammo = 0;
            b.spare += left;
            stats.ammo.picked++;
            callout(b, 'ammoScavenge');
          }
          b.reload = b.weapon.reloadTime;
          b.burstLeft = b.burstDue = b.burstRound = 0;
          return;
        }
      }
      function fireBodyArmed(b, it, dt) {
        b.cooldown = Math.max(0, b.cooldown - dt);
        if (b.reload > 0) {
          b.reload -= dt;
          if (b.reload <= 0) b.ammo = refill(b);
        }
        if (AMMO_LOAD) resupply(b);
        // closeQuarters: nothing to fire and an enemy within reach: the butt or the bayonet.
        if (CLOSE_QUARTERS && (b.reload > 0 || b.ammo <= 0) && b.alive && !b.downed) melee(b);
        b.flash = Math.max(0, b.flash - dt);
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        /* A burst lasts while he keeps firing it: a tick with none of its
         rounds (no target, turned off it, a friend in the lane) ends it. */
        if (b.burstLeft && b.burstAt < time - dt * 1.5) endBurst(b);
        var playerDash = it.fire === 3 && it.move && it.mode === 'dash',
          heldAuto =
            it.fire === 3 && !playerDash && b.reload <= 0 && b.ammo > 0 && b.weapon && playerAuto(b.weapon);
        // Only a continuous, eligible trigger hold carries a round's fractional tick.
        if (!heldAuto && b.playerAutoAt !== undefined) b.playerAutoAt = undefined;
        // A medic fires only his sidearm, and only as the player's man (medicProtect).
        if (
          !it.fire ||
          b.reload > 0 ||
          b.ammo <= 0 ||
          (b.role === ROLE.medic && !(b.sidearm && it.fire === 3))
        )
          return;
        if (b.cooldown > 0 && (!heldAuto || b.playerAutoAt === undefined)) return;
        // The player's trigger: a round down the bore, no target and no AI fire rules.
        if (it.fire === 3) {
          if (playerDash) return;
          if (heldAuto) {
            // Keep the exact deadline, not a cooldown rounded up by every shot.
            // More than one round may be due at the same simulation step.
            var interval = 1 / b.weapon.cyclic,
              shot = 0;
            if (b.playerAutoAt === undefined) b.playerAutoAt = time;
            while (b.playerAutoAt <= time + 1e-9 && b.ammo > 0) {
              playerRound(b, it, shot * interval);
              b.playerAutoAt += interval;
              shot++;
            }
            b.cooldown = Math.max(0, b.playerAutoAt - time);
            if (b.ammo <= 0) b.playerAutoAt = undefined;
          } else {
            playerRound(b, it);
            if (b.weapon) b.cooldown = 1 / b.weapon.rof;
          }
          return;
        }
        // aimSettle: his rifle still swinging onto his aim, or settling on it.
        if (AIM_SETTLE_ON && (rt.f.aimSwing[b.idx] || time < rt.f.aimSettleAt[b.idx] - 1e-9)) return;
        var tx,
          tz,
          target = null;
        /* He shoots where his body faces, and only once it faces the target:
         within ~11 degrees for an aimed shot, ~20 for suppression on the
         believed position. A man who is still turning holds his fire. */
        if (it.fire === 1 && it.target) {
          target = bodies[it.target];
          if (!target || !target.alive) return;
          /* medicProtect: a target chosen before he had made the medic out is dropped the moment he has (the
             tactics re-decide only when the man next thinks). */
          if (target.protectedMedic && rt.adapter.spares && rt.adapter.spares(b.idx, target.idx)) return;
          /* Aimed fire needs him to see the man now (this step's perception),
           not a remembered sighting: otherwise the shot went to where the
           enemy really was, which he did not know. A man down only as the
           one he sees lying near him (FINISH_OFF). */
          if (
            target.downed
              ? !FINISH_OFF || b.downSeen !== target.idx
              : !b.visible || !b.visible.has(target.idx)
          )
            return;
          // sightReact: a man he has only just seen is made out before he aims at him.
          if (
            SIGHT_REACT &&
            !target.downed &&
            time - rt.sight[b.idx].from.get(target.idx) < sightDelay(b, target.idx) - 1e-9
          )
            return;
          /* popSettle: then his rifle settles on him, POP_SETTLE_S s from when he is made out (or from when
             he came back, after a break too short to make him out again). */
          if (POP_SETTLE && !target.downed) {
            var popRec = rt.sight[b.idx],
              popBack = popRec.back.get(target.idx);
            if (
              popBack != null &&
              time <
                Math.max(popBack, popRec.from.get(target.idx) + sightDelay(b, target.idx)) +
                  POP_SETTLE_S -
                  1e-9
            )
              return;
          }
          /* downedMedicSight: the same for a man lying down: he makes him out before he aims, whoever he is (the
             role is what making him out tells him, so the wait cannot depend on it). A protected medic he has
             made out is then spared, above. */
          if (
            DOWNED_SIGHT &&
            SIGHT_REACT &&
            target.downed &&
            !madeOut(sightDown[b.idx], b, target.idx) &&
            !madeOut(rt.sight[b.idx], b, target.idx)
          )
            return;
          if (Math.abs(angleDiff(b.heading, Math.atan2(target.x - b.x, target.z - b.z))) > 0.2) return;
          tx = target.x;
          tz = target.z;
        } else {
          if (it.aim == null || Math.abs(angleDiff(b.heading, it.aim)) > 0.35) return;
          /* Suppression goes where he believes the enemy is, along his
           facing: the beaten zone is that position, at its range. (It used
           to land a fixed 65 m out, nearly always nowhere near anyone.) A
           point he cannot see because it is behind a wall is still beaten:
           he aims just above the cover, at a standing man's head. */
          var sd = it.fireX != null ? dist(b.x, b.z, it.fireX, it.fireZ) : 65;
          sd = clamp(sd, 5, 115);
          tx = b.x + Math.sin(b.heading) * sd;
          tz = b.z + Math.cos(b.heading) * sd;
        }
        var d = dist(b.x, b.z, tx, tz);
        if (d > 120 || !clearLane(b, target, tx, tz, d)) return;
        /* How many rounds this tick. The old rifle and a weapon fired single:
         one, then 1 / rof s (weapons) before the next. An automatic inside
         its burst range (weapons): a burst of burst[0]..burst[1] rounds at
         the cyclic rate, its first round at once; at 0.1 s a tick the
         MG 42's 20 a second are two a tick. */
        var rounds = 1,
          W = b.weapon;
        if (W) {
          if (Weapons.burstAt(W, d)) {
            if (!b.burstLeft) {
              b.burstLeft = W.burst[0] + Math.floor(rng.next() * (W.burst[1] - W.burst[0] + 1));
              b.burstDue = 1;
              b.burstRound = 0;
            } else b.burstDue += W.cyclic * dt;
            b.burstAt = time;
            rounds = Math.min(Math.floor(b.burstDue), b.burstLeft, b.ammo);
            b.burstDue -= rounds;
          } else b.cooldown = 1 / W.rof;
        }
        var wasDown = !!(target && target.downed);
        for (var r = 0; r < rounds; r++) {
          /* A burst stops on the man it puts down: the rest of it is not fired
           at a body that went down (or died) under its earlier rounds. Only
           a man already down when the burst began (FINISH_OFF) is fired on
           down, and not once he is dead. */
          if (BURST_STOP && r > 0 && target && (!target.alive || (target.downed && !wasDown))) {
            endBurst(b);
            break;
          }
          // One crack heard for the tick's rounds: the noise of a burst, not of each round.
          fireRound(b, target, tx, tz, d, r > 0);
          if (b.burstLeft) {
            b.burstRound++;
            if (--b.burstLeft === 0) endBurst(b);
          }
        }
      }
      function clearLane(b, target, tx, tz, d) {
        if (!los(b.x, b.z, tx, tz, b.stance, target ? target.stance : 'stand')) return false;
        /* Nobody fires through a comrade: a friend on the line of fire
         (within 0.6 m of it, from 1.5 m out to just short of the target)
         and he holds his fire until the lane is clear. A man lying flat
         well out in front of a standing or kneeling rifle is under it. */
        // Check the live list directly. A burst can test several lines per tick.
        var lx = tx - b.x,
          lz = tz - b.z,
          L2 = lx * lx + lz * lz || 1e-9;
        for (var mi = 0; mi < order.length; mi++) {
          var mt = bodies[order[mi]];
          if (mt === b || mt.side !== b.side || !mt.alive) continue;
          var mu = ((mt.x - b.x) * lx + (mt.z - b.z) * lz) / L2,
            along = mu * d;
          if (along < 1.5 || along > d - 1) continue;
          var qx = b.x + lx * mu - mt.x,
            qz = b.z + lz * mu - mt.z;
          if (qx * qx + qz * qz > 0.36) continue;
          if (SEEN_FRIENDS && !knowsFriend(b, mt)) continue; // he does not know he is there
          if (SEEN_FRIENDS) sayFriend(b, 'holdFire', 12);
          return false;
        }
        return true;
      }
      /* Draw from the weapon's group conditional on the existing hit roll. Hits stay on the
         silhouette, aimed misses pass to either side, area fire is centred on its mark.
         Use the same path for the tracer, fly-by, miss and impact in both clients. */
      function showRound(b, target, fire, d, sigma, hit, headOnly) {
        var tx = fire.tx,
          tz = fire.tz;
        if (sigma > 0 && d > 0) {
          var offset = gauss(spreadRng) * sigma;
          if (hit) {
            var half = headOnly ? 0.09 : 0.25;
            offset = half * Math.tanh(offset / half);
          } else if (target) {
            // Clear the 0.25 m half-width used by Weapons.hitScale.
            offset += offset < 0 ? -0.3 : 0.3;
          }
          // At close range a 0.12*d cap would be inside the 0.25 m
          // half-width an aimed miss has just cleared. Keep the cap at least
          // wide enough for that miss to read as one.
          const limit = Math.max(0.3, d * 0.12);
          offset = clamp(offset, -limit, limit);
          // Try the other side if cover or a comrade blocks this one. In a slit keep the original safe line.
          for (var i = 0; i < 2; i++, offset = -offset) {
            var x = tx + ((tz - b.z) * offset) / d,
              z = tz - ((tx - b.x) * offset) / d;
            if (!clearLane(b, target, x, z, Math.hypot(d, offset))) continue;
            tx = lastShot.tx = fire.tx = x;
            tz = lastShot.tz = fire.tz = z;
            break;
          }
        }
        if (hit) return;
        if (target) effects.push({ kind: 'miss', x: tx, z: tz, life: 0.12 });
        sound({ kind: 'impact', x: tx, z: tz, sx: b.x, sz: b.z, surface: surfaceAt(tx, tz), from: b.idx });
      }
      /* A round on its way at (tx, tz), d m off: at the target he aims at, or
       into the beaten zone (no target). quiet: not the tick's first round. */
      var BEATEN = 7; // m: the beaten zone's radius about the mark (suppression; areaFire's far edge)
      /* areaFire: the odds of an aimed round from b (with weapon w) at t, d m off, showing `shows` of himself: the
         same factors as fireRound's hit roll (kept beside it; change both). */
      function aimedOdds(b, w, t, d, shows, headOnly) {
        var braced = (b.stance === 'prone' || !!b.gun) && !b.moving,
          base = w
            ? 0.29 * Weapons.hitScale(w, d, b.burstRound || 0, braced)
            : b.role === ROLE.gunner
              ? 0.32
              : 0.29,
          rangeFactor = clamp(1 - d / 170, 0.28, 1),
          targetStance = t.stance === 'prone' ? 0.45 : t.stance === 'crouch' ? 0.7 : 1,
          shooterStance = b.stance === 'prone' ? 1.12 : b.stance === 'crouch' ? 1 : 0.82,
          moveFactor = (b.moving ? 0.62 : 1) * (t.moving ? 0.76 : 1),
          calm = b.idx >= 0 ? 1 - 0.45 * clamp(rt.f.stress[b.idx], 0, 1) : 1,
          pinned = b.idx >= 0 && rt.i.underFire[b.idx] ? 0.74 : 1,
          settled = Math.max(0.55, 1 - (b.turned || 0) * 3);
        if (b.armHits) settled *= b.armHits > 1 ? 0.45 : 0.7;
        return (
          (headOnly ? 0.35 : 1) *
          base *
          rangeFactor *
          shooterStance *
          targetStance *
          moveFactor *
          calm *
          pinned *
          settled *
          (b.aimMul || 1) *
          (headOnly ? 1 : Math.min(1, shows * 1.25))
        );
      }
      /* areaFire: a round fired from arm through (tx, tz) (its line after its group, showRound) strikes the first
         enemy it passes within a man's half width (0.25 m, Weapons' silhouette), out to BEATEN past the mark, with
         the line clear to him (walls, houses, comrades). Given the line on him, it strikes as often as an aimed
         round at him would over the share of its group that passes him (erf(0.25 / (sqrt2 sigma))): so a man where
         the fire is laid is struck no more often than if he were aimed at, and a man off the line never. The trench
         and foxhole rules are the aimed round's. w: the weapon whose odds apply. True if it struck. Draws from the
         combat RNG only for a man on the line. */
      function areaStrike(arm, w, tx, tz, sigma, foes) {
        var lx = tx - arm.x,
          lz = tz - arm.z,
          d = Math.hypot(lx, lz);
        if (d < 1e-6 || !(sigma > 0)) return false;
        var ux = lx / d,
          uz = lz / d,
          onLine = Weapons.erf(0.25 / (Math.SQRT2 * sigma)),
          on = [];
        for (var k = 0; k < foes.length; k++) {
          var m = foes[k];
          if (!m.alive || m.downed) continue;
          var px = m.x - arm.x,
            pz = m.z - arm.z,
            along = px * ux + pz * uz;
          if (along < 1.5 || along > d + BEATEN) continue;
          if (Math.abs(px * uz - pz * ux) > 0.25) continue;
          on.push({ m: m, along: along });
        }
        on.sort(function (p, q) {
          return p.along - q.along;
        });
        for (var j = 0; j < on.length; j++) {
          var t = on[j].m,
            dt = on[j].along;
          if (!los(arm.x, arm.z, t.x, t.z, arm.stance, t.stance)) continue;
          if (arm.idx >= 0 && !clearLane(arm, t, t.x, t.z, dt)) return false; // a comrade before him: he held
          var hole = terrain.featureAt ? terrain.featureAt(t.x, t.z) : null,
            dug = !!(hole && (hole.type === 'trench' || hole.type === 'foxhole')),
            sameHole = dug && terrain.featureAt(arm.x, arm.z) === hole,
            headOnly = false;
          if (dug && hole.type === 'foxhole' && t.stance !== 'prone') dug = false;
          if (dug && !sameHole && dt > 5) {
            if (t.stance !== 'stand') continue; // below the parapet: it passes over him
            headOnly = true;
          }
          var TOP = { stand: 1.75, crouch: 1.2, prone: 0.5 },
            top = TOP[t.stance] || 1.75,
            maskH = terrain.maskAt
              ? terrain.maskAt(
                  arm.x,
                  arm.z,
                  t.x,
                  t.z,
                  terrain.eye(arm.x, arm.z, arm.stance),
                  terrain.eye(t.x, t.z, t.stance),
                  2.5
                )
              : 0,
            shows = maskH > 0 ? clamp((top - maskH) / top, 0.15, 1) : 1;
          if (t.aboard) shows = Math.min(shows, TRUCK_SHOWS);
          var p = Math.min(1, aimedOdds(arm, w, t, dt, shows, headOnly) / Math.max(onLine, 1e-6));
          if (rng.next() >= p) continue; // past him: over his head, or into the ground before him
          stats.areaHits = (stats.areaHits || 0) + 1;
          noteHit(arm, dt);
          strike(arm, t, headOnly ? { part: 'head', damage: 100 } : armed(arm, woundFor(t, shows)));
          return true;
        }
        return false;
      }
      function fireRound(b, target, tx, tz, d, quiet) {
        var round = b.burstRound; // spending the last round resets the burst counter
        var fire = spendRound(b, target, tx, tz, quiet);
        var shooterStance = b.stance === 'prone' ? 1.12 : b.stance === 'crouch' ? 1 : 0.82;
        var moveFactor = (b.moving ? 0.62 : 1) * (target && target.moving ? 0.76 : 1);
        var shooterCalm = 1 - 0.45 * clamp(rt.f.stress[b.idx], 0, 1);
        var shooterPinned = rt.i.underFire[b.idx] ? 0.74 : 1;
        var settled = Math.max(0.55, 1 - (b.turned || 0) * 3);
        if (b.armHits) settled *= b.armHits > 1 ? 0.45 : 0.7; // a wounded arm shakes the aim
        var braced = (b.stance === 'prone' || !!b.gun) && !b.moving;
        // The same factors as the hit roll. Scale linear spread by the square root of area penalties.
        var sigma =
          spreadRng && b.weapon
            ? Weapons.sigmaAt(b.weapon, d, round, braced) /
              ((b.aimMul || 1) *
                Math.sqrt(shooterStance * moveFactor * shooterCalm * shooterPinned * settled))
            : 0;

        if (!target) {
          /* Suppressive fire still frightens anyone near the beaten zone. */
          var foes = bodyList(1 - b.side, true);
          for (var k = 0; k < foes.length; k++)
            if (dist(foes[k].x, foes[k].z, tx, tz) < BEATEN) {
              rt.signal(foes[k].idx, 'suppressed', { x: b.x, z: b.z });
              weaponStat(b).suppressed++;
            }
          showRound(b, target, fire, d, sigma, false);
          // areaFire: and may strike a man on the round's line (its path after showRound).
          if (AREA_FIRE && sigma > 0) areaStrike(b, b.weapon, fire.tx, fire.tz, sigma, foes);
          // Into a truck there (trucks.js shotAt): it may be struck.
          if (trucks && TRUCK_TARGETS) trucks.shotAt(tx, tz, d, b.role === ROLE.gunner);
          return;
        }
        // Aimed fire from a calm man at a seen target. Everything below this cuts it.
        /* With weapons, every man's base is the rifle's, times what a round
         from his weapon is worth at this range (its combat group, the
         round of the burst, a gunner flat and still on his bipod). */
        var base = b.weapon
          ? 0.29 * Weapons.hitScale(b.weapon, d, b.burstRound, braced)
          : b.role === ROLE.gunner
            ? 0.32
            : 0.29;
        var rangeFactor = clamp(1 - d / 170, 0.28, 1);
        var targetStance = target.stance === 'prone' ? 0.45 : target.stance === 'crouch' ? 0.7 : 1;
        /* Cover in front of him: seen over a wall, a sill or a low hedge, he
         shows only what is above it. The chance of a hit scales with how
         much of him shows, and a hit lands on what shows: head, shoulders
         and arms. (Cover used to change nothing once he was visible; men
         firing over walls were hit more often than men in the open.) */
        var TOP = { stand: 1.75, crouch: 1.2, prone: 0.5 },
          top = TOP[target.stance] || 1.75,
          maskH = terrain.maskAt
            ? terrain.maskAt(
                b.x,
                b.z,
                target.x,
                target.z,
                terrain.eye(b.x, b.z, b.stance),
                terrain.eye(target.x, target.z, target.stance),
                2.5
              )
            : 0,
          shows = maskH > 0 ? clamp((top - maskH) / top, 0.15, 1) : 1;
        // On a truck: its sides cover the lower half of him, and a round they take hurts the truck (trucks.js).
        if (target.aboard) shows = Math.min(shows, TRUCK_SHOWS);
        /* Below the parapet: a man crouched or lying in a 1.5 m trench or a
         foxhole is out of the line of fire; rounds go over him. Only a
         shooter on the lip (within 5 m, looking down in) or in the same
         hole can hit him. Standing in a trench, only his head shows. */
        var hole = terrain.featureAt ? terrain.featureAt(target.x, target.z) : null,
          dug = !!(hole && (hole.type === 'trench' || hole.type === 'foxhole')),
          sameHole = dug && terrain.featureAt(b.x, b.z) === hole,
          headOnly = false;
        /* A one-man foxhole is shallower: only lying flat in it takes him out
         of the line of fire; crouched or standing he is hit as normal. */
        if (dug && hole.type === 'foxhole' && target.stance !== 'prone') dug = false;
        if (dug && !sameHole && d > 5) {
          if (target.stance !== 'stand') {
            rt.signal(target.idx, 'suppressed', { x: b.x, z: b.z });
            showRound(b, target, fire, d, sigma, false);
            return;
          }
          headOnly = true;
        }
        // Ranging constrains the existing hit roll. A good estimate never bypasses cover or stress.
        let rangeShot = null,
          aligned = true,
          readable = false;
        if (observedAim && d > 0 && !target.downed) {
          let record = sightTracks.get(b);
          if (!record || record.idx !== target.idx || record.weapon !== b.weapon) {
            record = { idx: target.idx, weapon: b.weapon, sight: createSight(() => sightNoise.next()) };
            sightTracks.set(b, record);
          }
          const height = terrain.eye(tx, tz, target.stance) - terrain.eye(b.x, b.z, b.stance);
          rangeShot = record.sight.shot(target.idx, time, d, height, Math.atan2(tz - b.z, tx - b.x), 0);
          const x = tx + ((tz - b.z) * rangeShot.lateral) / d;
          const z = tz - ((tx - b.x) * rangeShot.lateral) / d;
          const clear = clearLane(b, target, x, z, Math.hypot(d, rangeShot.lateral));
          aligned =
            clear &&
            Math.abs(rangeShot.lateral) <= (headOnly ? 0.09 : 0.25) &&
            Math.abs(rangeShot.vertical) <= (headOnly ? 0.12 : (top * shows) / 2);
          if (!aligned && clear) {
            lastShot.tx = fire.tx = x;
            lastShot.tz = fire.tz = z;
          }
          lastShot.elevation = rangeShot.angle;
          lastShot.rangeEstimate = rangeShot.estimated;
          lastShot.corrections = rangeShot.revision;
          // Only a visible trace, never an unseen outcome. The player stays manually aimed.
          readable = clear && b.visible.has(target.idx) && los(b.x, b.z, x, z, b.stance, target.stance);
        }
        var hit =
          rng.next() <
          closeOdds(
            (headOnly ? 0.35 : 1) *
              base *
              rangeFactor *
              shooterStance *
              targetStance *
              moveFactor *
              shooterCalm *
              shooterPinned *
              settled *
              (b.aimMul || 1) *
              (headOnly ? 1 : Math.min(1, shows * 1.25)),
            d
          );
        hit = hit && aligned;
        if (hit && nestShields(target, b.x, b.z)) hit = false; // nestShield: into the bags; it pins him
        if (hit) {
          showRound(b, target, fire, d, sigma, true, headOnly);
          noteHit(b, d);
          strike(b, target, headOnly ? { part: 'head', damage: 100 } : armed(b, woundFor(target, shows)));
        } else {
          if (target.aboard && trucks && rng.next() < 0.5)
            trucks.struck(target.aboard, b.role === ROLE.gunner);
          rt.signal(target.idx, 'suppressed', { x: b.x, z: b.z });
          weaponStat(b).suppressed++;
          showRound(b, target, fire, d, aligned ? sigma : 0, false);
        }
        if (rangeShot && readable) {
          const observed = ((fire.tx - tx) * (tz - b.z) - (fire.tz - tz) * (tx - b.x)) / d;
          rangeShot.observe(los(b.x, b.z, fire.tx, fire.tz, b.stance, target.stance), observed);
        }
      }
      /* Rounds, hits, kills and suppression by weapon model (stats.weapons):
       measurement only. The model is his role's issued arm, also with
       weapons off, so both arms of a comparison share the keys. */
      function weaponStat(b) {
        var m = (b.weapon && b.weapon.model) || (Weapons && Weapons.model(b.side, b.role)) || 'rifle',
          e = stats.weapons[m];
        if (!e) e = stats.weapons[m] = { shots: 0, hits: 0, kills: 0, suppressed: 0, hitRange: 0, near: 0 };
        return e;
      }
      function noteHit(b, d) {
        var e = weaponStat(b);
        e.hits++;
        e.hitRange += d;
        if (d <= 50) e.near++;
      }
      /* A wound from his weapon (weapons): a lighter round wounds less, by
       its torso damage against the rifle's. A head shot kills whatever hit it. */
      function armed(b, wound) {
        if (b.weapon && wound.part !== 'head') wound.damage *= b.weapon.damage / Weapons.RIFLE_DAMAGE;
        return wound;
      }
      /* A round leaves his rifle: what every shot costs and shows (the AI's
       and the player's alike). */
      function spendRound(b, target, tx, tz, quiet, audioDelay) {
        // Test hook (audits only): the intended mark before dispersion. Never set by the lab.
        if (opts.onShot) opts.onShot(b, target, tx, tz);
        // Actual execution feedback, not an intention: the squad token uses it
        // to keep movers halted whenever their base of fire is not firing.
        rt.f.lastFiredAt[b.idx] = time;
        rt.f.shotsFired[b.idx]++;
        b.ammo--;
        // The old rifle's cycle; a weapon's own is set by whoever fires it.
        if (!b.weapon) b.cooldown = b.role === ROLE.gunner ? 0.2 : 0.7;
        b.flash = 0.08;
        stats.shots++;
        weaponStat(b).shots++;
        if (!quiet) rt.noise(b.x, b.z, b.side, 145, true);
        lastShot = { kind: 'shot', x: b.x, z: b.z, tx: tx, tz: tz, side: b.side, from: b.id, life: 0.09 };
        // Presentation only (lab tracers): his weapon and stance, for where a missed round meets the ground.
        lastShot.model = (b.weapon && b.weapon.model) || (Weapons && Weapons.model(b.side, b.role)) || null;
        lastShot.stance = b.stance;
        effects.push(lastShot);
        var fireSound = {
          kind: 'fire',
          x: b.x,
          z: b.z,
          tx: tx,
          tz: tz,
          side: b.side,
          role: b.gun ? ROLE.gunner : b.role,
          from: b.idx
        };
        if (audioDelay) fireSound.delay = audioDelay;
        sound(fireSound);
        if (b.ammo <= 0) {
          b.reload = b.weapon ? b.weapon.reloadTime : b.role === ROLE.gunner ? 3.4 : 2.5;
          b.burstLeft = 0;
          b.burstDue = 0;
          b.burstRound = 0;
          sound({
            kind: 'reload',
            x: b.x,
            z: b.z,
            side: b.side,
            role: b.gun ? ROLE.gunner : b.role,
            from: b.idx,
            dur: b.reload
          });
        }
        return fireSound;
      }
      // A round strikes a man: the wound, and what follows from it.
      var lastShot = null; // the last round's shot effect (strike marks it: presentation only)
      function strike(b, target, wound) {
        /* nestShield, for any round that reaches here without asking (an aircraft's guns excepted): the bags take it
           and it pins him. The callers above ask first, so their misses read as misses. */
        if (
          wound &&
          target.gun &&
          !/^air-/.test((b.weapon && b.weapon.model) || '') &&
          nestShields(target, b.x, b.z)
        ) {
          rt.signal(target.idx, 'suppressed', { x: b.x, z: b.z });
          return;
        }
        if (lastShot && lastShot.from === b.id) lastShot.hit = true;
        if (wound) {
          target.hp -= wound.damage;
          target.hitFlash = 0.15;
          target.hitAt = time;
          stats.hits++;
          stats.hitsBy[wound.part]++;
          if (wound.part === 'leg') target.legHits = (target.legHits || 0) + 1;
          if (wound.part === 'arm') target.armHits = (target.armHits || 0) + 1;
          var shotAng = Math.atan2(target.x - b.x, target.z - b.z);
          effects.push({
            kind: 'hit',
            x: target.x,
            z: target.z,
            stance: target.downed ? 'prone' : target.stance, // presentation: how high the mist shows
            part: wound.part,
            ang: shotAng,
            life: 0.3,
            max: 0.3
          });
          bloodAt(target.x, target.z, shotAng, wound.part === 'head' || wound.part === 'torso' ? 1 : 0.6);
          rt.signal(target.idx, 'hit', {});
          // He sees his round strike: what his running estimate counts.
          rt.signal(b.idx, 'hitConfirmed', {});
          /* With casualty care a man is killed outright by a head shot or a
           wound that takes him to nothing; at 20 hp or less he goes down,
           bleeding, out of the fight but alive. Without it (care:false),
           20 hp or less is dead, as before. */
          var fatal = wound.part === 'head' || target.hp <= (CARE ? 0 : INCAPACITATED),
            down = !fatal && CARE && target.hp <= INCAPACITATED;
          if (!fatal) woundBleed(target, wound.part, wound.damage, b.side);
          sound({
            kind: 'flesh',
            x: target.x,
            z: target.z,
            side: target.side,
            from: target.idx,
            // A man shot in the head makes no sound; anyone else cries out.
            pain: wound.part === 'head' && fatal ? null : fatal || down ? 'down' : 'wounded'
          });
          if (fatal) kill(target, b, wound.part);
          else if (down) downBody(target, b, wound.part);
        }
      }

      // The cosine of a man's half focus cone: 0.38 (~68 degrees); the player's man 80 degrees (playerCone).
      var PLAYER_CONE_COS = Math.cos((80 * Math.PI) / 180);
      function focusCos(b) {
        return rt.flags.playerCone && b.idx === rt.player ? PLAYER_CONE_COS : 0.38;
      }
      /* The player's round (it.fire 3), after the main game's playerFireRay:
       no target lock and none of the AI's fire rules (facing, a clear lane,
       a seen man). It goes down the bore, where his body faces, scattered
       by how steady he is: 0.01 rad (1 sigma) still and steadying (LT),
       twice that otherwise; prone 0.7, crouched 0.85, moving 2.5, up to
       twice as much with stress or while he turns, a wounded arm 1.5-2.2,
       an automatic 1.3, divided by his marksmanship. A wall, hedge or
       building at the height of his rifle stops it; before that it strikes
       the first man on its line, friend or foe, if it passes within 0.3 m
       of him and at his height. Cover in front of him (below the round)
       and a trench parapet take it as they take the AI's rounds. A round
       that passes within 3 m of an enemy pins him. */
      var PLAYER_SPREAD = 0.01,
        PLAYER_RANGE = 200,
        FIGURE_TOP = { stand: 1.75, crouch: 1.2, prone: 0.5 };
      function gauss(source) {
        var u = Math.max(1e-12, source.next()),
          v = source.next();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      }
      function playerRound(b, it, audioDelay) {
        var spread =
          (PLAYER_SPREAD *
            (it.steady ? 1 : 2) *
            (b.stance === 'prone' ? 0.7 : b.stance === 'crouch' ? 0.85 : 1) *
            (b.moving ? 2.5 : 1) *
            (1 + clamp(rt.f.stress[b.idx], 0, 1)) *
            (1 + Math.min(1, (b.turned || 0) * 3)) *
            (b.armHits ? (b.armHits > 1 ? 2.2 : 1.5) : 1) *
            (b.role === ROLE.gunner ? 1.3 : 1)) /
          (b.aimMul || 1);
        var ang = (b.heading || 0) + gauss(rng) * spread,
          rise = gauss(rng) * spread,
          ux = Math.sin(ang),
          uz = Math.cos(ang),
          eye = terrain.eye(b.x, b.z, b.stance),
          elev = BALLISTICS ? clamp(rt.playerElev || 0, -Math.PI / 4, Math.PI / 4) : 0,
          model = BALLISTICS
            ? (b.sidearm && b.sidearm.w && b.sidearm.w.model) ||
              (b.weapon && b.weapon.model) ||
              (Weapons && Weapons.model(b.side, b.role)) ||
              null
            : null,
          // ballistics: his bore, the table's for his stance, moved by how far his eye is from the open-ground eye.
          bore = BALLISTICS
            ? Math.max(
                0.05,
                Weapons.GROUND_BORE[
                  b.stance === 'prone' ? 'prone' : b.stance === 'crouch' ? 'crouch' : 'stand'
                ] +
                  eye -
                  (b.stance === 'prone' ? 0.45 : b.stance === 'crouch' ? 1.05 : 1.65)
              )
            : 0,
          st0 = b.stance === 'prone' ? 'prone' : b.stance === 'crouch' ? 'crouch' : 'stand',
          reachM = !BALLISTICS
            ? PLAYER_RANGE
            : TRUE_FLIGHT
              ? Weapons.reach(model, st0, elev, bore)
              : Weapons.groundHit(model, st0, elev, bore),
          grounded = BALLISTICS;
        if (TRUE_FLIGHT) {
          // The map edge: the round leaves the battle there (not a landing, so no puff).
          var S = rt.mapSize || 1e9,
            edge = Math.min(
              ux > 1e-9 ? (S - b.x) / ux : ux < -1e-9 ? -b.x / ux : Infinity,
              uz > 1e-9 ? (S - b.z) / uz : uz < -1e-9 ? -b.z / uz : Infinity
            );
          if (edge < reachM) {
            reachM = Math.max(0, edge);
            grounded = false;
          }
        }
        directRound(b, { ux, uz, eye, reachM, grounded, model, st0, elev, bore, rise, audioDelay });
      }

      // A4 uses the same terrain, hull, first body (either side), wounds and
      // suppression as a player's round. Only the source and game trajectory differ.
      function strafeRound(x, z, side, dir, shot) {
        const arm = {
          id: 'air-' + side,
          idx: -1,
          x: shot ? shot.x : x - dir * 20,
          z: shot ? shot.z : z,
          side,
          shot: shot?.model ? shot : undefined,
          weapon: {
            model: shot?.model ? 'air-' + shot.model : 'air-mg',
            damage: (Weapons ? Weapons.RIFLE_DAMAGE : 1) * (shot?.cannon ? 2 : 1)
          }
        };
        const d = shot ? Math.hypot(x - arm.x, z - arm.z) : 20;
        if (d < 1e-6) return;
        directRound(arm, {
          ux: shot ? (x - arm.x) / d : dir,
          uz: shot ? (z - arm.z) / d : 0,
          eye: 6,
          reachM: d,
          grounded: true,
          air: true
        });
      }
      function directRound(
        b,
        { ux, uz, eye, reachM, grounded, model, st0, elev, bore, rise, audioDelay, air }
      ) {
        var stop = reachM;
        // Where the line of fire meets a wall, a hedge or a building.
        /* ... or where it would cross a room and leave it (throughHouse: the
         world's rule for every sight line and shot; smoke does not stop it). */
        for (var sample = 1; sample <= (air ? Math.ceil(reachM) : reachM); sample++) {
          var r = air ? Math.min(sample, reachM) : sample;
          if (!air && TRUE_FLIGHT && Weapons.roundHeight(model, st0, elev, bore, r) > TRUE_SKY) continue;
          if (
            !terrain.los(
              b.x,
              b.z,
              b.x + ux * r,
              b.z + uz * r,
              eye,
              air
                ? eye * (1 - r / reachM)
                : BALLISTICS
                  ? Math.max(0.05, eye + Weapons.roundHeight(model, st0, elev, bore, r) - bore)
                  : eye
            ) ||
            throughHouse(b.x, b.z, b.x + ux * r, b.z + uz * r)
          ) {
            stop = r - 0.5;
            grounded = false; // a wall, hedge or house took it
            break;
          }
        }
        // terrain.los already tests hull heights. The horizontal player check also
        // acts on the commander and would tag a tank the fighter cleared overhead.
        var plate = armor && !air ? armor.round(b.x, b.z, ux, uz, stop) : null;
        if (plate != null) {
          stop = plate;
          grounded = false;
        }
        var on = [],
          all = bodyList(null, true);
        for (var k = 0; k < all.length; k++) {
          var o = all[k];
          if (o === b) continue;
          var t = (o.x - b.x) * ux + (o.z - b.z) * uz;
          if (t < 0.6 || t > stop + 0.4) continue;
          var lat = Math.abs((o.x - b.x) * uz - (o.z - b.z) * ux);
          if (lat < 3) on.push({ o: o, t: t, lat: lat });
        }
        on.sort(function (p, q) {
          return p.t - q.t;
        });
        var hitMan = null,
          wound = null,
          end = stop;
        for (var n = 0; n < on.length && !hitMan; n++) {
          var c = on[n],
            m = c.o;
          if (c.lat > 0.3) continue;
          var st = m.downed ? 'prone' : m.stance,
            top = FIGURE_TOP[st] || 1.75,
            // the round's height as it reaches him (aimed at his middle), raised or lowered by his elevation
            h = air
              ? eye * (1 - c.t / reachM)
              : TRUE_FLIGHT
                ? Weapons.roundHeight(model, st0, elev, bore, c.t) + rise * c.t
                : top / 2 + rise * c.t + (elev ? c.t * Math.tan(elev) : 0);
          if (h < 0 || h > top) continue; // over or under him
          var mask = terrain.maskAt
            ? terrain.maskAt(b.x, b.z, m.x, m.z, eye, terrain.eye(m.x, m.z, st), 2.5)
            : 0;
          if (mask > 0 && h < mask) {
            end = c.t - 0.6; // the cover in front of him takes it
            break;
          }
          var hole = terrain.featureAt ? terrain.featureAt(m.x, m.z) : null,
            dug = !!(hole && (hole.type === 'trench' || hole.type === 'foxhole')),
            headOnly = false;
          if (dug && hole.type === 'foxhole' && st !== 'prone') dug = false;
          if (dug && terrain.featureAt(b.x, b.z) !== hole && c.t > 5) {
            if (st !== 'stand') continue; // below the parapet: it goes over him
            if (h < top - 0.3) {
              end = c.t - 0.6;
              break;
            }
            headOnly = true;
          }
          hitMan = m;
          end = c.t;
          var shows = mask > 0 ? clamp((top - mask) / top, 0.15, 1) : 1;
          wound = headOnly ? { part: 'head', damage: 100 } : armed(b, woundFor(m, shows));
          noteHit(b, c.t);
        }
        var tx = b.x + ux * end,
          tz = b.z + uz * end;
        if (b.protectedMedic) medicShot(b, on, hitMan, end);
        if (air) {
          stats.shots++;
          weaponStat(b).shots++;
          // A transient effect, never a ground entity or a shooter with orders.
          lastShot = {
            kind: 'shot',
            air: true,
            ...(b.shot ? { gun: b.shot.gun, cannon: b.shot.cannon, tracer: b.shot.tracer } : {}),
            from: b.id,
            side: b.side,
            x: b.x,
            z: b.z + eye,
            tx,
            tz,
            life: 0.09
          };
          effects.push(lastShot);
        } else spendRound(b, null, tx, tz, false, audioDelay);
        // Presentation only (lab tracers): how the round ended.
        var sfx = effects[effects.length - 1];
        if (sfx && sfx.kind === 'shot') {
          if (!air) sfx.player = true;
          sfx.hit = !!hitMan;
          sfx.ground = !hitMan && grounded && end >= stop - 1e-6;
          // trueFlight: what the Lab needs to draw the round's height along its way (tracer size).
          if (!air && TRUE_FLIGHT) sfx.arc = { model: model, st: st0, elev: elev, bore: bore };
        }
        // Rounds cracking past: an enemy within 3 m of its path is pinned.
        for (var q = 0; q < on.length; q++) {
          var w = on[q].o;
          if (w === hitMan || w.side === b.side || w.downed || on[q].t > end + 3) continue;
          if (air) {
            // Closest point on the descending segment to the standing/crouched/prone body.
            // A pass overhead must not pin everyone along its ground projection.
            const { t, lat } = on[q];
            const slope = eye / reachM;
            const top = FIGURE_TOP[w.stance] || 1.75;
            const above = Math.max(0, eye - slope * t - top);
            const near = Math.min(end, t + (above * slope) / (1 + slope * slope));
            if (Math.hypot(lat, near - t, Math.max(0, eye - slope * near - top)) >= 3) continue;
          }
          // Suppression carries no ground contact for a passing aircraft.
          rt.signal(w.idx, 'suppressed', air ? {} : { x: b.x, z: b.z });
        }
        if (hitMan && !air && nestShields(hitMan, b.x, b.z)) {
          rt.signal(hitMan.idx, 'suppressed', { x: b.x, z: b.z }); // nestShield: into the bags; it pins him
          hitMan = null;
        }
        if (hitMan) strike(b, hitMan, wound);
        else {
          // Local fragments only where a shell reached open ground. Never
          // add a second wound on a direct hit or burst through a wall.
          if (air && b.shot?.cannon && sfx.ground)
            burstMen(tx, tz, b.side, { air: true, damage: 40, core: 0.35, reach: 1.6 }, all);
          if (!air || !b.shot || b.shot.tracer) {
            effects.push({ kind: 'miss', x: tx, z: tz, life: 0.12 });
            sound({
              kind: 'impact',
              x: tx,
              z: tz,
              sx: b.x,
              sz: b.z,
              surface: surfaceAt(tx, tz),
              from: b.idx
            });
          }
        }
      }

      /* medicRange: each protected medic's distance to the nearest man of his side (any state, the dead
         included), and whether he is out of range (medicOut, with the 50/45 m gap). Read by spares and the
         Lab's range cue (allyDist). Run once a tick, after perception, before the runtime picks targets. */
      function medicRanges() {
        var all = bodyList(null, false);
        for (var k = 0; k < all.length; k++) {
          var m = all[k];
          if (!m.protectedMedic || !m.alive) continue;
          var best = Infinity;
          for (var n = 0; n < all.length; n++) {
            var o = all[n];
            if (o === m || o.side !== m.side) continue;
            var dx = o.x - m.x,
              dz = o.z - m.z,
              d2 = dx * dx + dz * dz;
            if (d2 < best) best = d2;
          }
          m.allyDist = Math.sqrt(best);
          if (m.medicOut) {
            if (m.allyDist <= MEDIC_REGAIN_M) m.medicOut = false;
          } else if (m.allyDist > MEDIC_RANGE_M) {
            m.medicOut = true;
            stats.care.medicOutOfRange = (stats.care.medicOutOfRange || 0) + 1;
          }
        }
      }

      /* medicProtect: a protected medic's round. It is aimed at an enemy when it strikes one, or when the first
         man within 1 m of its line (short of where it stops) is an enemy. If any enemy sees him as he fires it (that
         enemy's own perception, b.visible, the set his aimed fire uses), he is a combatant from now on: his
         protection is gone for the rest of the battle. A shot at no enemy, or one no enemy sees, changes nothing. */
      function medicShot(b, on, hitMan, end) {
        stats.care.medicRounds++;
        var aimed = !!(hitMan && hitMan.side !== b.side);
        if (!aimed)
          for (var n = 0; n < on.length; n++) {
            if (on[n].t > end + 0.4) break;
            if (on[n].lat > 1) continue;
            aimed = on[n].o.side !== b.side;
            break;
          }
        // Read by the probes only (scripts/probes/braid-medic-check.js): what the rule saw for his last round.
        b.lastMedicShot = { at: time, aimed: aimed, seenBy: null };
        if (!aimed) return;
        var all = bodyList(null, true);
        for (var k = 0; k < all.length; k++) {
          var w = all[k];
          if (w.side === b.side || !w.alive || w.downed || !w.visible || !w.visible.has(b.idx)) continue;
          b.protectedMedic = false;
          b.forfeitAt = time;
          b.forfeitSeenBy = w.id;
          b.lastMedicShot.seenBy = w.id;
          stats.care.medicForfeits++;
          return;
        }
      }

      /* Ground marks: blood spatter behind a hit, drips from the wounded,
       scorch where grenades burst. Presentation data only: variety comes from
       a position hash, never the combat RNG, so marks cannot change a battle. */
      var marks = [],
        MAX_MARKS = 900;
      /* Sound events for the presentation: what made a noise, where, when.
       A ring of the last 800 with a sequence number, so a player can pick up
       exactly the new ones each frame. Never read by the simulation. */
      var sounds = [],
        soundSeq = 0;
      // A light breeze per battle (0.3-0.7 m/s) that carries smoke.
      var WIND = (function () {
        var a = hash01(seed * 1.37 + 0.5) * Math.PI * 2,
          sp = 0.3 + hash01(seed * 2.91 + 0.1) * 0.4;
        return { x: Math.sin(a) * sp, z: Math.cos(a) * sp };
      })();
      function sound(e) {
        e.seq = ++soundSeq;
        e.t = time;
        sounds.push(e);
        if (sounds.length > 800) sounds.shift();
      }
      // What the shot hit when it missed: the nearest surface at the strike.
      function surfaceAt(x, z) {
        var f = terrain.featureAt(x, z);
        if (f && (f.type === 'trench' || f.type === 'foxhole' || f.type === 'crater')) return 'dirt';
        if (f && f.type === 'floor') return 'wood';
        var near = terrain.free(x, z, 1.2) ? null : 'solid';
        if (!near) return 'dirt';
        return terrain.free(x, z, 0.6) ? 'vegetation' : 'masonry';
      }
      function hash01(v) {
        var s = Math.sin(v * 12.9898 + 78.233) * 43758.5453;
        return s - Math.floor(s);
      }
      function mark(m) {
        m.t = time;
        m.h = hash01(m.x * 1.7 + m.z * 3.3 + time);
        marks.push(m);
        if (marks.length > MAX_MARKS) marks.shift();
      }
      // Spatter thrown out behind the man along the line of the shot.
      function bloodAt(x, z, ang, amount) {
        mark({
          kind: 'blood',
          x: x + Math.sin(ang) * 0.7,
          z: z + Math.cos(ang) * 0.7,
          ang: ang,
          s: amount
        });
      }
      /* A badly wounded man (under 40 hp) leaves the odd drop as he moves:
       irregular gaps of 2.5-7 m, a little to either side, and only for about
       40 s after his last wound, when the bleeding slows. Evenly spaced
       drops forever read as dotted lines across the map. */
      function dripBlood(b) {
        if (b.hp >= 40 || !b.moving || time - (b.hitAt || -1e9) > 40) return;
        var h = hash01(b.idx * 3.7 + (b.dripN || 0) * 1.3);
        if ((b.travel || 0) - (b.dripAt || 0) < 2.5 + h * 4.5) return;
        b.dripAt = b.travel;
        b.dripN = (b.dripN || 0) + 1;
        var side = (h - 0.5) * 0.6;
        mark({
          kind: 'drip',
          x: b.x + Math.cos(b.heading || 0) * side,
          z: b.z - Math.sin(b.heading || 0) * side,
          s: 1 - b.hp / 40
        });
      }

      /* Hit location, after Rainbow Six: Rogue Spear's model where one bullet can
       kill and limbs wound. Full-power rifle and MG rounds (.30-06, 7.92 mm):
       a head hit kills, a torso hit kills or drops a man about half the time,
       a limb hit wounds. Limbs never do less than 11, so ten hits always kill.
       What shows depends on posture: prone hides the legs, a wall the body. */
      var INCAPACITATED = 20; // below this he is down: out of the fight
      var PARTS = {
        stand: [
          ['head', 0.1],
          ['torso', 0.45],
          ['arm', 0.2],
          ['leg', 0.25]
        ],
        crouch: [
          ['head', 0.13],
          ['torso', 0.45],
          ['arm', 0.22],
          ['leg', 0.2]
        ],
        prone: [
          ['head', 0.22],
          ['torso', 0.38],
          ['arm', 0.3],
          ['leg', 0.1]
        ]
      };
      var DAMAGE = { head: [100, 100], torso: [45, 95], arm: [11, 24], leg: [14, 30] };
      // What shows over cover: head and shoulders, the arms on the rifle.
      var PARTS_MASKED = [
        ['head', 0.45],
        ['torso', 0.2],
        ['arm', 0.35]
      ];
      function woundFor(target, shows) {
        var table = shows != null && shows < 0.5 ? PARTS_MASKED : PARTS[target.stance] || PARTS.stand,
          roll = rng.next(),
          part = table[table.length - 1][0];
        for (var k = 0, acc = 0; k < table.length; k++) {
          acc += table[k][1];
          if (roll < acc) {
            part = table[k][0];
            break;
          }
        }
        var r = DAMAGE[part];
        return { part: part, damage: r[0] + (r[1] - r[0]) * rng.next() };
      }

      /* ---- casualty care (CARE) ----
       Bleeding, in hp a second. A limb wound bleeds a little and clots in
       about 40 s; a wound to the body or from a burst bleeds until a medic
       closes it. Lying still a man down bleeds at half the rate. A man at 20
       hp or less goes down; at nothing he dies of his wounds. */
      var TREAT_DOWN = 8, // s for a medic to dress a man who is down
        TREAT_WALKING = 5, // s for a wound on a man still fighting
        DRESSED_HP = 50, // hp a dressed man has at least (RECOVER): half his strength
        DRAG_GAP = 1.15, // m between the dragger and the man: just over the body gap
        DRAG_SPEED = 0.9, // m/s, hauling a man by his harness
        TREAT_SELF = 6, // s for a medic to dress his own wound (SELF_AID): one-handed
        PATCH_HP = 20, // hp a dressing gives a man on his feet (PATCH_UP)
        HURT = 0.8; // PATCH_UP: under this share of his hp, an undressed wound wants dressing
      /* A wound not yet dressed that has cost him a fifth of his strength:
       the medic's to dress (PATCH_UP), bleeding or not. */
      function hurtUndressed(b) {
        return b.woundAt > (b.dressedAt == null ? -1e9 : b.dressedAt) && b.hp < (b.maxHp || 100) * HURT;
      }
      function woundBleed(b, part, damage, bySide) {
        if (!CARE) return;
        var r = rng.next();
        if (part === 'arm') b.bleedMinor += 0.04 + 0.08 * r;
        else if (part === 'leg') b.bleedMinor += 0.06 + 0.16 * r;
        else if (part === 'torso') b.bleedMajor += 0.1 + 0.25 * r;
        else if (part === 'blast') {
          b.bleedMajor += Math.min(0.4, damage * 0.003);
          b.bleedMinor += 0.05;
        }
        b.stabilized = false;
        b.woundAt = time; // a new wound to dress (PATCH_UP)
        /* If he dies of wounds, the side that put him down killed him. A man
         shot down beside his own grenade's burst bled out from the enemy's
         wound, and the later blast had made it a "friendly kill". */
        if (!b.downed || b.woundSide == null) b.woundSide = bySide;
      }
      function bodyAt(idx) {
        return idx >= 0 && idx < rt.n ? bodies[rt.ext[idx]] : null;
      }
      function release(b) {
        // Let go of whoever he was dragging, and of whoever was dragging him.
        if (b.dragging && bodies[b.dragging] && bodies[b.dragging].helper === b.id)
          bodies[b.dragging].helper = null;
        b.dragging = null;
        if (b.helper && bodies[b.helper]) bodies[b.helper].dragging = null;
        b.helper = null;
      }
      /* lossShock: the men of his side who see him fall (a line to him, and in their field of view beyond 12 m) or
         hear his cry (within 20 m), out to 30 m: each is shaken by LOSS_NEAR within 10 m, less with distance to
         nothing at 30 m, half as much for a man of another squad. stance: the victim's as he was hit. */
      var LOSS_NEAR = 0.15; // stress: between a round cracking past him (0.09) and a hit on himself (0.2)
      function lossShock(victim, stance) {
        var all = bodyList(victim.side, true),
          cried = false;
        for (var k = 0; k < all.length; k++) {
          var w = all[k];
          if (w === victim || w.downed) continue;
          var d = dist(w.x, w.z, victim.x, victim.z);
          if (d > 30) continue;
          var faces =
              d <= 12 ||
              ((victim.x - w.x) * Math.sin(w.heading) + (victim.z - w.z) * Math.cos(w.heading)) / (d || 1) >=
                focusCos(w),
            seen = faces && los(w.x, w.z, victim.x, victim.z, w.stance, stance);
          if (!seen && d > 20) continue;
          var amount = LOSS_NEAR * clamp(1 - (d - 10) / 20, 0, 1) * (w.squad === victim.squad ? 1 : 0.5);
          if (amount <= 0) continue;
          stats.lossShock = (stats.lossShock || 0) + 1;
          rt.signal(w.idx, 'lossSeen', { amount: amount, sub: victim.idx });
          // newCallouts: the first of his own squad to see it, close by, cries out.
          if (!cried && w.squad === victim.squad && amount >= LOSS_NEAR * 0.75) {
            cried = true;
            callout(w, 'shaken', 10);
          }
        }
      }
      function downBody(victim, attacker, part) {
        if (!victim.alive || victim.downed) return;
        if (LOSS_SHOCK) lossShock(victim, victim.stance);
        if (SQUAD_REPORTS) lossWitnessed(victim, victim.stance);
        victim.downed = true;
        victim.downedAt = time;
        victim.downedBy = part;
        if (attacker && attacker.side != null) victim.woundSide = attacker.side;
        if (victim.stance !== 'prone') {
          victim.stanceFrom = victim.stance;
          victim.stanceAt = time;
        }
        victim.stance = 'prone';
        victim.vx = victim.vz = 0;
        // He may already have taken this tick's step: he stops from the next
        // tick (execute's first pass), so his gait and his motion agree.
        victim.nav = null;
        victim.treatT = 0;
        release(victim);
        stats.care.downed[sideName(victim.side)]++;
        rt.signal(victim.idx, 'incapacitated', {});
        effects.push({ kind: 'down', x: victim.x, z: victim.z, side: victim.side, life: 2 });
        // Enemies who see him fall stop counting him; a friend shouts it.
        var near = null,
          nd = 40,
          all = bodyList(null, true);
        for (var k = 0; k < all.length; k++) {
          var w = all[k];
          if (w.downed || w === victim) continue;
          var d = dist(w.x, w.z, victim.x, victim.z);
          if (w.side !== victim.side) {
            if (
              DEATH_SIGHT
                ? seesFall(w, victim, 'prone', attacker)
                : d < 120 && los(w.x, w.z, victim.x, victim.z, w.stance, 'prone')
            )
              rt.signal(w.idx, 'down', { sub: victim.idx });
          } else if (d < nd) {
            nd = d;
            near = w;
          }
        }
        if (near)
          sound({
            kind: 'callout',
            // newCallouts: "Sarge is down!" for the sergeant.
            event: NEW_CALLOUTS && victim.role === ROLE.sergeant ? 'leaderDown' : 'manDown',
            x: near.x,
            z: near.z,
            side: near.side,
            from: near.idx
          });
      }
      // Every tick, for a man down: he bleeds (unless dressed), calls, or dies.
      function careDowned(b, dt) {
        if (!b.stabilized) {
          b.hp -= bleedRate(b) * 0.5 * dt; // lying still, a hand on the wound: half the rate
          b.bleedMinor *= Math.exp(-dt / 40);
          if (b.hp <= 0) {
            kill(b, { side: b.woundSide == null ? 1 - b.side : b.woundSide }, 'wounds');
            return;
          }
          // "Medic!" every 8-12 s while nobody is with him.
          if (!b.helper && time - (b.calledAt == null ? -1e9 : b.calledAt) > 8 + hash01(b.idx + time) * 4) {
            b.calledAt = time;
            sound({ kind: 'callout', event: 'medic', x: b.x, z: b.z, side: b.side, from: b.idx });
          }
        }
      }
      // Every tick, for a man still fighting: a wound bleeds him down.
      function careFighting(b, dt) {
        var bl = bleedRate(b);
        if (bl <= 0) return;
        b.hp -= bl * dt;
        b.bleedMinor *= Math.exp(-dt / 40);
        if (b.bleedMinor < 0.004) b.bleedMinor = 0;
        if (b.hp <= INCAPACITATED) downBody(b, { side: b.woundSide }, 'bleeding');
      }
      /* What a helper does with his hands, as the world executes it: drag a
       man down (he follows 1.15 m behind, a legal step at a time, the
       dragger held to a crawl-walk) and dress a wound (8 s for a man down,
       5 s for one still fighting; the medic must be still and beside him). */
      function careActions(b, it) {
        var dt0 = dt;
        if (b.dragging) {
          var cas = bodies[b.dragging];
          if (!cas || !cas.alive || !cas.downed || cas.helper !== b.id || it.drag !== cas.idx) release(b);
        }
        if (!b.dragging && it.drag >= 0) {
          var want = bodyAt(it.drag);
          if (
            want &&
            want.alive &&
            want.downed &&
            (!want.helper || want.helper === b.id) &&
            dist(b.x, b.z, want.x, want.z) <= 1.6
          ) {
            want.helper = b.id;
            b.dragging = want.id;
            stats.care.drags++;
          }
        }
        if (b.dragging) {
          var c = bodies[b.dragging],
            vx = c.x - b.x,
            vz = c.z - b.z,
            L = Math.sqrt(vx * vx + vz * vz) || 1e-6,
            sx = b.x + (vx / L) * DRAG_GAP - c.x,
            sz = b.z + (vz / L) * DRAG_GAP - c.z,
            sl = Math.sqrt(sx * sx + sz * sz);
          if (sl > 0.47) {
            sx *= 0.47 / sl;
            sz *= 0.47 / sl;
            sl = 0.47;
          }
          // Nor is he hauled into the blast of a friendly grenade.
          var haulOk = function (hx, hz) {
            return (
              canStep(c.x, c.z, c.x + hx, c.z + hz) &&
              friendlyGrenadeSafe(c, c.x + hx, c.z + hz) &&
              (!DRAG_FIXES || clearOfOtherDown(c, c.x + hx, c.z + hz))
            );
          };
          /* dragFollow: hauled toward a man round a wall's end, he slides
           along the wall (the step turned up to 66 degrees, shortened by
           the turn) instead of stopping at it while the dragger hauls on. */
          if (DRAG_FOLLOW && sl > 0.01 && !haulOk(sx, sz))
            for (var ta = 0; ta < 4; ta++) {
              var tr = [0.6, -0.6, 1.15, -1.15][ta],
                tc = Math.cos(tr),
                ts = Math.sin(tr),
                hx = (sx * tc + sz * ts) * tc,
                hz = (-sx * ts + sz * tc) * tc;
              if (haulOk(hx, hz)) {
                sx = hx;
                sz = hz;
                sl = Math.sqrt(sx * sx + sz * sz);
                break;
              }
            }
          if (sl > 0.01 && haulOk(sx, sz)) {
            c.x += sx;
            c.z += sz;
            c.moving = true;
            c.travel = (c.travel || 0) + sl;
            c.heading = Math.atan2(b.x - c.x, b.z - c.z); // head first, toward the man hauling him
            c.moved = { x: c.x, z: c.z };
          }
          if (dist(b.x, b.z, c.x, c.z) > 2.4) release(b);
        }
        if (it.treat >= 0 && b.role === ROLE.medic) {
          var pt = bodyAt(it.treat);
          if (pt && pt.alive && (pt.downed || bleedRate(pt) > 0 || (PATCH_UP && hurtUndressed(pt)))) {
            pt.medicBy = b.id;
            pt.medicAt = time;
            if (
              !b.moving &&
              !b.dragging &&
              dist(b.x, b.z, pt.x, pt.z) <= 1.6 &&
              !(pt.helper && pt.helper !== b.id)
            ) {
              if (pt.downed) pt.helper = b.id;
              /* Presentation only (braid/atlas.js, the medic's care pose; never read by the world): when he began
                 working on this man, and that he still is. */
              if (!(b.treatingAt >= time - dt0 - 1e-9) || b.treatingWho !== pt.id) b.treatFrom = time;
              b.treatingAt = time;
              b.treatingWho = pt.id;
              b.treatingDowned = !!pt.downed;
              if (!(pt.treatT > 0)) rt.metrics.treatStarts++;
              pt.treatT = (pt.treatT || 0) + dt0;
              if (pt.treatT >= (pt === b ? TREAT_SELF : pt.downed ? TREAT_DOWN : TREAT_WALKING)) {
                pt.bleedMinor = pt.bleedMajor = 0;
                pt.treatT = 0;
                pt.dressedAt = time;
                stats.care.treated++;
                /* RECOVER: the dressing, a shot of morphine and a drink give
                 him back half his strength, and a man who was down gets up
                 and fights again. Otherwise he is only stabilised. */
                if (RECOVER) pt.hp = Math.max(pt.hp, DRESSED_HP);
                /* PATCH_UP: a man on his feet, his wound dressed, has a bit
                 more in him (never past his full strength). */
                if (PATCH_UP && !pt.downed) {
                  pt.hp = Math.min(pt.maxHp || 100, pt.hp + PATCH_HP);
                  if (pt === b) stats.care.selfAid++;
                  else stats.care.patched++;
                }
                if (pt.helper === b.id) pt.helper = null;
                pt.medicBy = null;
                if (pt.downed) {
                  stats.care.saved[sideName(pt.side)]++;
                  if (RECOVER) getUp(pt);
                  else pt.stabilized = true;
                }
                rt.signal(b.idx, 'treated', { sub: pt.idx });
              }
            }
          }
        }
      }

      /* DRAG_FIXES: no man down within a body gap of where a dragged man would
       be pulled (separation leaves pairs of men down alone). */
      function clearOfOtherDown(c, x, z) {
        for (var k = 0; k < downedNear.length; k++) {
          var o = downedNear[k];
          if (
            o !== c &&
            o.alive &&
            o.downed &&
            dist(o.x, o.z, x, z) < BODY_GAP &&
            dist(o.x, o.z, c.x, c.z) >= dist(o.x, o.z, x, z)
          )
            return false;
        }
        return true;
      }
      /* A dressed man gets back up (RECOVER): no longer down, a fighter
       again. He starts prone where he lay; his own next decision takes
       him from there. Whoever was hauling him lets go. */
      function getUp(m) {
        release(m);
        m.downed = false;
        m.stabilized = false;
        m.treatT = 0;
        m.recoveredAt = time;
        stats.care.returned[sideName(m.side)]++;
        rt.signal(m.idx, 'recovered', {});
      }

      function kill(victim, killer, part) {
        if (!victim.alive) return;
        var wasDown = !!victim.downed;
        if (LOSS_SHOCK && !wasDown) lossShock(victim, victim.stance); // a man down already shook them then
        if (SQUAD_REPORTS && !wasDown) lossWitnessed(victim, victim.stance);
        release(victim);
        if (part === 'wounds') stats.care.diedOfWounds[sideName(victim.side)]++;
        victim.alive = false;
        victim.downedBy = part || 'blast';
        victim.hp = 0;
        /* How he fell, for the corpse: when, in what posture, and which way.
         He goes down away from the shot or the burst. Presentation only. */
        victim.diedAt = time;
        victim.deathStance = victim.stance;
        victim.fallAng =
          killer && killer.x != null
            ? Math.atan2(victim.x - killer.x, victim.z - killer.z)
            : wrapAngle((victim.heading || 0) + Math.PI);
        /* A body cannot fall into a wall. From where he stood, the sprawled
         corpse reaches about 1.8 m (2.5 m thrown by a blast) in the fall
         direction. Try the shot direction first, then turn toward open
         ground; with no room anywhere, he drops where he stands. */
        var reach = part === 'blast' || !part ? 2.5 : 1.8,
          turns = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI];
        victim.fallRoom = 0;
        for (var ft = 0; ft < turns.length; ft++) {
          var fa = victim.fallAng + turns[ft],
            ex = victim.x + Math.sin(fa) * reach,
            ez = victim.z + Math.cos(fa) * reach;
          if (
            free(ex, ez, 0.2) &&
            !terrain.segmentBlocked(victim.x, victim.z, ex, ez, 0.15) &&
            free(victim.x - Math.sin(fa) * 0.3, victim.z - Math.cos(fa) * 0.3, 0.15)
          ) {
            victim.fallAng = wrapAngle(fa);
            victim.fallRoom = 1;
            break;
          }
        }
        victim.look = hash01(victim.idx * 7.31 + time);
        victim.vx = victim.vz = 0;
        victim.moving = false;
        // Defold still draws the interval in which he fell. Preserve its start
        // separately so simulation code continues to see no live movement.
        victim.fallFrom = victim.previous;
        victim.previous = null;
        // A man killed by his own side (a grenade) is not the enemy's kill nor his side's.
        if (killer.side !== victim.side) {
          stats.kills[sideName(killer.side)]++;
          // A round's kill is his weapon's (a blast or his wounds are not).
          if (part && part !== 'blast' && part !== 'wounds') weaponStat(killer).kills++;
        } else stats.friendlyKills = (stats.friendlyKills || 0) + 1;
        rt.signal(victim.idx, 'death', {});
        effects.push({ kind: 'death', x: victim.x, z: victim.z, side: victim.side, life: 4 });
        // deathSight: the man who killed him, and saw it, calls it (about a third of the time).
        if (
          DEATH_SIGHT &&
          killer &&
          killer.idx != null &&
          killer.side !== victim.side &&
          hash01(victim.idx + time) < 0.35
        )
          sayDeath(killer, 'killConfirm', 8);
        if (wasDown) return; // his enemies saw him go down already
        var witnesses = bodyList(null, true);
        for (var k = 0; k < witnesses.length; k++) {
          var w = witnesses[k];
          if (w.side === victim.side || w.downed) continue;
          if (
            DEATH_SIGHT
              ? seesFall(w, victim, victim.stance, killer)
              : dist(w.x, w.z, victim.x, victim.z) < 120 &&
                los(w.x, w.z, victim.x, victim.z, w.stance, victim.stance)
          )
            rt.signal(w.idx, 'down', { sub: victim.idx });
        }
      }

      /* ---- respawn: reinforcements and forward posts (Ivan 2026-12-19, #905 7862220739) ----
       A world lifecycle, run once a tick after the objectives, like a capture: no
       decision loop. Each side has a pool of men, fed by the objectives it holds.
       Down a squad's worth of fighting men, a fresh squad (new ids, never reused)
       arrives after a delay at a forward post, if one is usable, else at the start
       line; the force re-commits its plan around it (force intendRun). A post is
       built by the senior man of a squad ordered to an objective his side holds,
       and is destroyed by a grenade, by being overrun, or by losing the objective. */
      var RF = {
        POOL0: 2, // squads' worth of men at the start
        CAP: 4, // squads' worth the pool holds at most
        INCOME_S: incomePeriod, // s: +1 man per objective held, this often
        DELAY_S: 30, // s: from the deficit seen to the arrival
        BUILD_S: 20, // s at the objective to build a post
        BUILD_CLEAR: 30, // m: no enemy on his feet this near while building
        POST_MAX: 2, // posts (built or building) per side
        POST_COOL: 60, // s between arrivals at one post
        POST_CONTEST: 20, // m: an enemy this near makes a post unusable
        HEARD: 120, // m: an arrival at a post is heard this far
        BLAST: 4, // m: a grenade this near destroys a post
        OVERRUN_IN: 6, // m: enemies this near ...
        OVERRUN_HOLD: 10, // m: ... and no friend this near ...
        OVERRUN_S: 5 // s: ... this long destroys a post
      };
      var reinforce = RESPAWN ? { sides: [], posts: [], log: [], nextIncome: RF.INCOME_S } : null;
      // G7. Record completed RF transactions only. The journal has no balance of its own.
      // Install after initial planning so a report can never initialize the roster early.
      const logistics =
        opts.logisticsFlow === true && rt.flags.cohesionHold && rt.cfg.ownForceReports
          ? createLogistics()
          : null;
      if (logistics) {
        rt.flags.logisticsFlow = true;
        if (reinforce && opts.logisticsTiming === true && rt.flags.courseChoice && rt.flags.etaSources)
          rt.flags.logisticsTiming = true;
        if (rt.flags.logisticsTiming && opts.logisticsMobility === true) rt.flags.logisticsMobility = true;
        rt.adapter.logisticsReport = logistics.report;
        if (rt.flags.logisticsMobility && opts.logisticsEstimates === true) {
          rt.flags.logisticsEstimates = true;
          if (opts.logisticsRelief === true && rt.flags.jointRendezvous && rt.flags.coordinatedAssault)
            rt.flags.logisticsRelief = true;
          rt.adapter.liftQuotes = logistics.liftQuotes;
        }
      }
      function createLogistics() {
        const books = [];
        function book(side) {
          if (books[side]?.epoch !== rt.epoch)
            books[side] = {
              epoch: rt.epoch,
              events: [],
              arrivals: [],
              released: new Map(),
              posts: new Map(),
              pending: null,
              wasted: 0
            };
          return books[side];
        }
        // Global post names encode activity on the other side. Use local, stable identifiers instead.
        function postId(b, p) {
          if (!b.posts.has(p)) b.posts.set(p, b.posts.size + 1);
          return b.posts.get(p);
        }
        function note(side, kind, fields) {
          const b = book(side);
          const id = sideName(side) + '/' + b.epoch + '/' + (b.events.length + 1);
          const e = Object.freeze({ id, kind, at: time, ...fields });
          b.events.push(e);
          b.history = null;
          if (kind === 'pending') b.pending = id;
          if (kind === 'arrival') {
            b.arrivals.push(e);
            b.receipts = null;
          }
          if (kind === 'income') b.wasted += e.wasted;
          return id;
        }
        function mobility(side, b) {
          const fleet = trucks ? trucks.mobility(side) : { vehicles: 0, parked: 0, seats: 0, busy: [] };
          const busy = [];
          for (const j of fleet.busy) if (rt.i.side[j] === side) busy.push(rt.ext[j]);
          return Object.freeze({
            vehicles: fleet.vehicles,
            parked: fleet.parked,
            seats: fleet.seats,
            busy: Object.freeze(busy),
            released: Object.freeze(Object.fromEntries(b.released))
          });
        }
        function report(hq) {
          if (!Number.isInteger(hq) || hq < 0 || hq >= rt.n) return null;
          const side = rt.i.side[hq];
          if ((side !== 0 && side !== 1) || rt.idOf(sideName(side) + '-hq') !== hq) return null;
          const b = book(side);
          const s = reinforce?.sides[side];
          const pool = reinforce ? (s?.pool ?? RF.POOL0 * perSquad) : 0;
          const airHeld = s?.airHeld ?? 0;
          const pending = s?.due == null ? null : Object.freeze({ id: b.pending, due: s.due, men: perSquad });
          const posts = [];
          for (const p of reinforce?.posts || []) {
            if (p.side !== side || p.builtAt == null) continue;
            posts.push(
              Object.freeze({ id: postId(b, p), area: p.objective, state: p.state, coolUntil: p.coolUntil })
            );
          }
          return Object.freeze({
            side: sideName(side),
            epoch: b.epoch,
            at: time,
            through: b.events.length,
            ...(rt.flags.logisticsMobility ? { mobility: mobility(side, b) } : {}),
            enabled: !!reinforce,
            size: perSquad,
            pool,
            airHeld,
            pending,
            // Air is already deducted. A due replacement is conditional until World pays it.
            uncommitted: Math.max(0, pool - (pending?.men ?? 0)),
            cap: reinforce ? RF.CAP * perSquad : 0,
            nextIncome: reinforce?.nextIncome ?? null,
            arrived: s?.arrived ?? 0,
            wasted: b.wasted,
            posts: Object.freeze(posts),
            arrivals: b.receipts || (b.receipts = Object.freeze(b.arrivals.slice())),
            events: b.history || (b.history = Object.freeze(b.events.slice()))
          });
        }
        return {
          report,
          note,
          // Scope the quote to one delivered fix, current review and issued destination.
          // Never accept arbitrary positions or disclose vehicle/body identifiers.
          liftQuotes(hq, snapshot, squad, axis, fix, quietSince, pace) {
            if (!trucks || !snapshot || !Number.isInteger(hq) || hq < 0 || hq >= rt.n) return null;
            const side = rt.i.side[hq],
              j = rt.idOf(squad),
              o = rt.objectives.get(axis);
            if (
              !o ||
              j < 0 ||
              rt.i.kind[j] !== K.SQUAD ||
              rt.i.parent[j] !== hq ||
              rt.i.side[j] !== side ||
              rt.idOf(sideName(side) + '-hq') !== hq ||
              snapshot.side !== sideName(side) ||
              snapshot.epoch !== rt.epoch ||
              snapshot.at !== time ||
              !fix ||
              rt.reports[hq]?.[squad] !== fix ||
              !fix.assignmentConfirmed ||
              fix.transit !== 0 ||
              fix.contact ||
              !snapshot.mobility ||
              snapshot.mobility.busy.includes(squad) ||
              !Number.isFinite(fix.t) ||
              !(0 <= fix.src && fix.src <= fix.t && fix.t <= time) ||
              !(quietSince >= fix.assignedAt) ||
              (snapshot.mobility.released[squad] ?? -1) >= quietSince
            )
              return null;
            const offers = trucks.quotes(side, j, fix, o, quietSince, pace);
            return Object.freeze({
              side: snapshot.side,
              epoch: snapshot.epoch,
              at: time,
              squad,
              axis,
              observedAt: fix.src,
              receivedAt: fix.t,
              offers: Object.freeze(offers)
            });
          },
          // Preserve trips that began and ended between two force reviews.
          release(side, j) {
            if (rt.i.side[j] === side) book(side).released.set(rt.ext[j], time);
          },
          post(p, kind) {
            if (p.builtAt != null) note(p.side, kind, { post: postId(book(p.side), p), area: p.objective });
          },
          finish(side, squad, area, reservation) {
            const b = book(side);
            note(side, squad ? 'arrival' : 'cancel', {
              squad,
              area,
              reservation: reservation ?? b.pending,
              men: squad ? perSquad : 0
            });
            if (reservation == null) b.pending = null;
          }
        };
      }
      // One account per side. Only World advances income, including in no-respawn scenarios.
      function createSupport() {
        const costs = { bomb: 35, strafe: 20, drop: 25, mortar: 15, truck: 10, tank: 30, recon: 10 };
        const cap = 100,
          initialPoints = 80,
          perObjective = 2;
        let epoch, accounts, next, mirror;
        function sync() {
          if (epoch === rt.epoch) return;
          next = (epoch === undefined ? 0 : time) + incomePeriod;
          epoch = rt.epoch;
          accounts = [0, 1].map(() => ({ points: initialPoints, ready: {}, purchases: {}, decision: {} }));
          mirror = null;
        }
        // Cache only map facts at setup. Current damage and occupants are not HQ inputs.
        const covered = new Set();
        if (opts.vehicleDemand === true)
          for (const o of objectives)
            if (
              terrain.features.some(
                f =>
                  (f.type === 'trench' || f.type === 'foxhole') &&
                  segmentHitsCircle(f.x, f.z, f.x2 ?? f.x, f.z2 ?? f.z, o.x, o.z, o.r)
              )
            )
              covered.add(o.id);
        function demand(side) {
          const hq = rt.idOf(sideName(side) + '-hq');
          const fleet = (trucks?.trucks || []).filter(k => k.side === side && !k.wreck);
          return Tactics.vehicleDemand(rt, hq, {
            covered,
            lift: Trucks?.MISSION.LIFT,
            hasTank: !!armor?.tanks.some(k => k.side === side && !k.wreck),
            hasTruck: fleet.length > 0,
            freeTruck: fleet.some(k => k.squad == null),
            carried: new Set(fleet.map(k => k.squad)),
            reinforcing: reinforce?.sides[side]?.due != null,
            air: o =>
              !!rt.adapter.considerAir &&
              !pendingBarrage?.(side) &&
              ((opts.airBombing && funded(side, 'bomb')) || (opts.airStrafe && funded(side, 'strafe'))) &&
              !(aa?.reports?.(side) || []).some(
                r => r.status !== 'cleared' && dist(o.x, o.z, r.x, r.z) <= r.radius
              )
          });
        }
        function funded(side, kind) {
          sync();
          const a = accounts[side];
          if (kind === 'recon' && !rt.flags.airRecon) return false;
          return !!a && a.points >= costs[kind] && time >= (a.ready[kind] || 0);
        }
        // sizedDrop (spec 023): the flight this side saves up for, or null. The wait has an end of its own.
        function awaited(side) {
          if (!rt.flags.sizedDrop) return null;
          const f = rt.ledgers?.[rt.idOf(sideName(side) + '-hq')]?.flight;
          return f && f.epoch === rt.epoch && rt.t < f.until ? f : null;
        }
        // A reservation is a spending floor, never a debit or a second queue.
        // It disappears immediately when demand, readiness or the report expires.
        // Ordinary air vs mortar priority stays with the existing single HQ decision.
        function available(side, kind) {
          if (!funded(side, kind)) return false;
          const flight = kind !== 'drop' && awaited(side) ? costs.drop : 0;
          if (flight && accounts[side].points - costs[kind] < flight) return false;
          if (!rt.flags.supportBudget) return true;
          const tankDue = armor?.replacementDue(side, time);
          const truckDue = trucks?.replacementDue(side, time);
          if (!tankDue && !truckDue) return true;
          const needs = demand(side);
          const keepTank = tankDue && needs.tank === 'reported armor';
          const keepTruck = truckDue && needs.truck === 'reinforcement lift';
          if (kind === 'tank' && keepTank) return true;
          let floor = flight + (keepTank ? costs.tank : 0);
          if (keepTruck && kind !== 'truck') floor += costs.truck;
          if (kind === 'truck' && !keepTruck && tankDue && needs.tank && !keepTank) floor += costs.tank;
          return accounts[side].points - costs[kind] >= floor;
        }
        // Vehicle owners ask before spawning. Payment follows a successful spawn
        // synchronously, so the new vehicle cannot veto its own charge.
        function replacement(side, kind) {
          if (!available(side, kind)) return false;
          if (!rt.flags.vehicleDemand) return true;
          const reason = demand(side)[kind];
          accounts[side].decision[kind] = reason || 'save';
          return !!reason;
        }
        function pay(side, kind) {
          // Vehicle authorization was checked before spawn. A spawn changes fleet demand.
          if (!(kind === 'tank' || kind === 'truck' ? funded(side, kind) : available(side, kind)))
            return false;
          const a = accounts[side];
          a.points -= costs[kind];
          a.purchases[kind] = (a.purchases[kind] || 0) + 1;
          // Each lost vehicle already waits on its own replacement clock.
          if (kind !== 'tank' && kind !== 'truck')
            a.ready[kind] = +(time + (kind === 'recon' ? 120 : 180)).toFixed(6);
          return true;
        }
        function income() {
          sync();
          if (time < next) return;
          next += incomePeriod;
          for (const o of objectives) {
            const a = accounts[o.owner === 'us' ? 0 : o.owner === 'ge' ? 1 : -1];
            if (a) a.points = Math.min(cap, a.points + perObjective);
          }
        }
        Object.defineProperty(stats, 'supportPoints', {
          enumerable: true,
          get() {
            sync();
            return (
              mirror ||
              accounts.map((a, side) => ({
                points: a.points,
                cap,
                men: reinforce ? (reinforce.sides[side]?.pool ?? RF.POOL0 * perSquad) : 0,
                menCap: reinforce ? RF.CAP * perSquad : 0,
                purchases: { ...a.purchases },
                ...(rt.flags.vehicleDemand ? { decision: { ...a.decision } } : {}),
                cooldown: Object.fromEntries(
                  Object.entries(a.ready)
                    .filter(([, end]) => end > time)
                    .map(([kind, end]) => [
                      kind,
                      Math.ceil(kind === 'recon' ? +(end - time).toFixed(6) : end - time)
                    ])
                )
              }))
            );
          },
          set(value) {
            sync();
            mirror = value;
          }
        });
        return {
          available,
          replacement,
          pay,
          income,
          // What an HQ knows of its own means to send a flight (sizedDrop).
          means(side) {
            sync();
            const a = accounts[side],
              S = reinforce.sides[side];
            const free = rt.cap - rt.n - (perSquad + 1);
            return {
              price: costs.drop,
              points: a.points,
              ready: Math.max(0, +((a.ready.drop || 0) - time).toFixed(6)),
              men: S?.pool ?? RF.POOL0 * perSquad,
              // A fresh squad is on its way by road, or goes as soon as there are the men for it.
              called: !!S && (S.due != null || S.start + S.arrived - fightingList(side).length >= perSquad),
              perSquad,
              room: Math.max(0, Math.floor(free / (perSquad + 1))),
              period: incomePeriod,
              next: Math.max(0, next - time),
              perObjective,
              left: duration - time
            };
          },
          snapshot(side) {
            // Match lazy initialization without changing the payment clock.
            const active = epoch === rt.epoch;
            const a = active ? accounts[side] : { points: initialPoints, ready: {} };
            return {
              side: sideName(side),
              at: rt.t,
              points: a.points,
              cap,
              next: active ? next : (epoch === undefined ? 0 : time) + incomePeriod,
              period: incomePeriod,
              perObjective,
              remaining: Math.max(0, duration - time),
              prices: Object.entries(costs)
                .filter(([kind]) => kind !== 'recon')
                .map(([kind, price]) => ({ price, ready: a.ready[kind] || 0 }))
            };
          },
          balance(side) {
            sync();
            return accounts[side].points;
          }
        };
      }

      function nearestFighting(side, x, z) {
        var all = fightingList(side),
          best = Infinity;
        for (var k = 0; k < all.length; k++) best = Math.min(best, dist(all[k].x, all[k].z, x, z));
        return best;
      }
      function canPay(side) {
        var S = reinforce.sides[side];
        return S.pool >= perSquad && rt.n + airSlots + perSquad + 1 <= rt.cap;
      }
      function destroyPost(p, why) {
        p.state = 'destroyed';
        if (logistics) logistics.post(p, 'lost');
        p.destroyedAt = time;
        p.why = why;
        reinforce.log.push({ t: +time.toFixed(1), side: sideName(p.side), post: p.id, destroyed: why });
        effects.push({ kind: 'explosion', x: p.x, z: p.z, life: 0.5, max: 0.5, r: 5 });
      }
      function blastPosts(x, z) {
        for (var k = 0; k < reinforce.posts.length; k++) {
          var p = reinforce.posts[k];
          if (p.state !== 'destroyed' && dist(p.x, p.z, x, z) <= RF.BLAST) destroyPost(p, 'grenade');
        }
      }
      function postFor(side, objId) {
        for (var k = 0; k < reinforce.posts.length; k++) {
          var p = reinforce.posts[k];
          if (p.side === side && p.objective === objId && p.state !== 'destroyed') return p;
        }
        return null;
      }
      function livePosts(side) {
        return reinforce.posts.filter(function (p) {
          return p.side === side && p.state !== 'destroyed';
        });
      }
      function updatePosts(dt) {
        var posts = reinforce.posts;
        for (var k = 0; k < posts.length; k++) {
          var p = posts[k];
          if (p.state === 'destroyed') continue;
          var o = objectives.find(function (q) {
            return q.id === p.objective;
          });
          if (o && o.owner === sideName(1 - p.side)) {
            destroyPost(p, 'objective lost');
            continue;
          }
          if (
            nearestFighting(1 - p.side, p.x, p.z) <= RF.OVERRUN_IN &&
            nearestFighting(p.side, p.x, p.z) > RF.OVERRUN_HOLD
          ) {
            p.overrun += dt;
            if (p.overrun >= RF.OVERRUN_S) destroyPost(p, 'overrun');
          } else p.overrun = 0;
        }
        // Building: the senior man on his feet of a squad ordered to an objective his side holds.
        for (var s = 0; s < rt.n; s++) {
          if (rt.i.kind[s] !== K.SQUAD || !rt.i.alive[s]) continue;
          var ord = rt.orders[s],
            side = rt.i.side[s];
          if (!ord || !ord.objectiveId) continue;
          var ob = objectives.find(function (q) {
            return q.id === ord.objectiveId;
          });
          if (!ob || ob.owner !== sideName(side)) continue;
          var ext = rt.ext[s],
            lead = null;
          for (var m = 0; m < order.length && !lead; m++) {
            var b = bodies[order[m]];
            if (b.squad === ext && b.alive && !b.downed) lead = b;
          }
          if (!lead || dist(lead.x, lead.z, ob.x, ob.z) > ob.r) continue;
          if (nearestFighting(1 - side, lead.x, lead.z) <= RF.BUILD_CLEAR) continue;
          var p0 = postFor(side, ob.id);
          if (!p0) {
            if (livePosts(side).length >= RF.POST_MAX) continue;
            p0 = {
              id: sideName(side) + '-post' + (posts.length + 1),
              side: side,
              objective: ob.id,
              x: lead.x,
              z: lead.z,
              state: 'building',
              progress: 0,
              builder: lead.id,
              coolUntil: 0,
              used: 0,
              overrun: 0
            };
            posts.push(p0);
          }
          if (p0.state !== 'building' || p0.touched === time) continue;
          p0.touched = time; // one squad's work a tick
          p0.progress += dt;
          if (p0.progress >= RF.BUILD_S) {
            p0.state = 'built';
            p0.builtAt = time;
            if (logistics) logistics.post(p0, 'built');
            reinforce.log.push({ t: +time.toFixed(1), side: sideName(side), post: p0.id, built: ob.id });
          }
        }
      }
      function arrivalPost(side) {
        var force = rt.idOf(sideName(side) + '-hq'),
          P = rt.plans && rt.plans[force],
          fo = P && P.focus ? rt.objectives.get(P.focus) : null,
          enemy = startLine[1 - side],
          tx = fo ? fo.x : enemy.x,
          tz = fo ? fo.z : enemy.z,
          best = null,
          bd = Infinity;
        var list = livePosts(side);
        for (var k = 0; k < list.length; k++) {
          var p = list[k];
          if (p.state !== 'built' || time < p.coolUntil) continue;
          if (nearestFighting(1 - side, p.x, p.z) <= RF.POST_CONTEST) continue;
          var d = dist(p.x, p.z, tx, tz);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        return best;
      }
      function freeNear(x, z, legal, radius = 12) {
        if (legal ? legal(x, z) : free(x, z, WALL_MARGIN)) return [x, z];
        for (var r = 1; r <= radius; r += 1)
          for (var a = 0; a < 16; a++) {
            var qx = clamp(x + Math.sin((a / 16) * Math.PI * 2) * r, 2, size - 2),
              qz = clamp(z + Math.cos((a / 16) * Math.PI * 2) * r, 2, size - 2);
            if (legal ? legal(qx, qz) : free(qx, qz, WALL_MARGIN)) return [qx, qz];
          }
        return legal ? null : [x, z];
      }
      // Air passengers hold real manpower and room in the same runtime as a ground arrival.
      // Only a complete set of vacant sites can cross the boundary into ordinary infantry.
      let airSlots = 0;
      // Walkable cover includes house floors, trenches, foxholes and craters.
      // For a landing we want open ground under the man and around his feet.
      function evenGround(x, z) {
        if (terrain.featureAt(x, z) || terrain.buildingAt(x, z)) return false;
        const water = terrain.watercourse;
        if (!water) return true;
        const surface = water.surface(x, z);
        return surface === 'land' || surface === 'sand';
      }
      function openLanding(x, z) {
        const clearance = 1.6;
        if (!free(x, z, clearance) || !evenGround(x, z) || isClaimed(x, z)) return false;
        const near = v => dist(v.x, v.z, x, z) < SPACE;
        if ((armor && armor.tanks.some(near)) || (trucks && trucks.trucks.some(near))) return false;
        let canWalkOut = false;
        for (let i = 0; i < 8; i++) {
          const dx = Math.cos((i * Math.PI) / 4),
            dz = Math.sin((i * Math.PI) / 4);
          if (!evenGround(x + dx * clearance, z + dz * clearance)) return false;
          if (canWalkOut) continue;
          const px = x + dx * 3,
            pz = z + dz * 3;
          canWalkOut =
            free(px, pz, WALL_MARGIN) &&
            evenGround(px, pz) &&
            !terrain.segmentBlocked(x, z, px, pz, WALL_MARGIN);
        }
        return canWalkOut;
      }
      const FLIGHT_MEN = 32; // sizedDrop (spec 023): two planes of 16
      function reserveDrop(side, squads) {
        if (perSquad < 1 || perSquad > 16) return null;
        if (squads !== undefined && !(rt.flags.sizedDrop && squads * perSquad <= FLIGHT_MEN)) return null;
        initReinforcements();
        const S = reinforce.sides[side],
          sticks = squads ?? 1,
          men = sticks * perSquad,
          slots = men + sticks;
        if (S.airHeld || !canPay(side)) return null;
        if (S.pool < men || rt.n + airSlots + slots > rt.cap) return null;
        S.pool -= men;
        S.airHeld = men;
        airSlots += slots;
        const heldEpoch = rt.epoch;
        const reservation = logistics?.note(side, 'hold', { men });
        let held = true;
        function release(delivery = false) {
          if (!held) return;
          held = false;
          airSlots -= slots;
          S.pool += S.airHeld;
          delete S.airHeld;
          if (logistics && !delivery && heldEpoch === rt.epoch)
            logistics.note(side, 'cancel', { reservation, men });
        }
        // Each squad comes down in two rows of four. With more than one, the first two side by side, the others beside them.
        function sites(x, z, dir, radius) {
          const points = [],
            cols = Math.min(4, perSquad),
            rows = Math.ceil(perSquad / cols),
            lanes = Math.ceil(sticks / 2);
          const legal = (px, pz) =>
            openLanding(px, pz) && points.every(([a, b]) => (px - a) ** 2 + (pz - b) ** 2 >= CLAIM_R2);
          for (let k = 0; k < sticks; k++) {
            const lane = Math.floor(k / 2),
              inLane = Math.min(2, sticks - lane * 2),
              sx = x + dir * ((k % 2) - (inLane - 1) / 2) * 28,
              sz = z + (lane - (lanes - 1) / 2) * 22;
            for (let i = 0; i < perSquad; i++) {
              const px = clamp(sx + dir * ((i % cols) - (cols - 1) / 2) * 6, 2, size - 2);
              const pz = clamp(sz + (Math.floor(i / cols) - (rows - 1) / 2) * 7, 2, size - 2);
              const site = freeNear(px, pz, legal, radius);
              if (!site) return null;
              points.push(site);
            }
          }
          return points;
        }
        // The nearest ground to a point where all of them can come down, out of the flak's range. From the map, and who
        // stands in the way there. [x, z], or null.
        function field(x, z, dir) {
          for (let r = 0; r <= 60; r += 15)
            for (let a = 0; a < (r ? 8 : 1); a++) {
              const cx = clamp(x + Math.sin((a / 4) * Math.PI) * r, 12, size - 12),
                cz = clamp(z + Math.cos((a / 4) * Math.PI) * r, 12, size - 12);
              if (!aa?.denied?.(side, cx, cz) && sites(cx, cz, dir, 6)) return [cx, cz];
            }
          return null;
        }
        // Preserve every other man's place. Limit corrections to what can be
        // reached before the flare. A temporary obstruction can clear on its own.
        function steer(points, radius) {
          const next = points.slice();
          points.forEach(([x, z], i) => {
            if (openLanding(x, z)) return;
            const legal = (px, pz) =>
              next.every(([a, b], j) => i === j || (px - a) ** 2 + (pz - b) ** 2 >= CLAIM_R2) &&
              openLanding(px, pz);
            const site = freeNear(x, z, legal, radius);
            if (site) next[i] = site;
          });
          return next;
        }
        // Move the first slot only. Slide an angled input along a blocked
        // edge rather than skipping over it, or pushing another man aside.
        function guide(points, dx, dz) {
          const [x, z] = points[0];
          const safe = (px, pz) =>
            points.every(([a, b], i) => !i || (px - a) ** 2 + (pz - b) ** 2 >= CLAIM_R2) &&
            openLanding(px, pz);
          if (safe(x + dx, z + dz)) return [x + dx, z + dz];
          if (dx && dz) {
            if (safe(x + dx, z)) return [x + dx, z];
            if (safe(x, z + dz)) return [x, z + dz];
          }
          return null;
        }
        function clear(points) {
          return points.every(([x, z]) => openLanding(x, z));
        }
        const player = side === 0 && opts.airDropPlayer === true;
        let landed = null;
        function playing() {
          return landed && rt.player === landed.idx ? landed.id : null;
        }
        function land(points, controlled) {
          if (!held || rt.n + airSlots > rt.cap || !clear(points)) return false;
          // Consume the escrow in the normal arrival transaction. No second roster or order path.
          release(true);
          const first = arrive(side, points, reservation);
          if (player && controlled && rt.player < 0 && rt.possess(first.idx)) landed = first;
          return true;
        }
        // sizedDrop: squad by squad. One without clear ground stays in the reserve. Returns the names of those that landed.
        function landSticks(points, controlled) {
          if (!held || rt.n + airSlots > rt.cap) return null;
          const down = [];
          for (let k = 0; k < sticks; k++) {
            const own = points.slice(k * perSquad, (k + 1) * perSquad);
            if (clear(own)) down.push([k, own]);
          }
          if (!down.length) return null;
          release(true);
          if (logistics && down.length < sticks)
            logistics.note(side, 'cancel', { reservation, men: (sticks - down.length) * perSquad });
          return down.map(([k, own]) => {
            const first = arrive(side, own, reservation);
            if (!k && player && controlled && rt.player < 0 && rt.possess(first.idx)) landed = first;
            return rt.ext[rt.i.parent[first.idx]];
          });
        }
        return {
          sites,
          field,
          men,
          steer,
          clear,
          land: squads === undefined ? land : landSticks,
          release: () => release(),
          guide,
          available: () => player && rt.player < 0,
          playing
        };
      }
      function arrive(side, landing, reservation) {
        var S = reinforce.sides[side],
          tag = sideName(side),
          line = startLine[side],
          post = landing ? null : arrivalPost(side),
          x = landing ? landing[0][0] : post ? post.x : line.x,
          z = landing ? landing[0][1] : post ? post.z : line.z,
          sqId = tag + '-r' + S.next++;
        rt.spawn({ id: sqId, kind: K.SQUAD, side: side, role: 0, parent: tag + '-hq', x: x, z: z });
        var first = order.length;
        spawnMen(side, sqId, x, z, line.north, 100 + S.next, landing);
        var fresh = order.slice(first).map(function (id) {
          return bodies[id];
        });
        if (SATCHEL) issueSatchels(fresh);
        if (RIFLE_GRENADES) issueRifleGrenades(fresh);
        if (!landing)
          for (var k = first; k < order.length; k++) {
            var b = bodies[order[k]],
              at = freeNear(b.x, b.z);
            if (at[0] !== b.x || at[1] !== b.z) moveBodyTo(b.id, at[0], at[1]);
          }
        S.pool -= perSquad;
        S.arrived += perSquad;
        if (logistics)
          logistics.finish(
            side,
            sqId,
            landing ? 'airborne' : post ? post.objective : 'start line',
            reservation
          );
        if (post) {
          post.coolUntil = time + RF.POST_COOL;
          post.used++;
          // Visible when used: the enemy near the post hears the squad arrive.
          rt.noise(post.x, post.z, side, RF.HEARD, true);
        }
        reinforce.log.push({
          t: +time.toFixed(1),
          side: tag,
          squad: sqId,
          at: landing ? 'airborne' : post ? post.id : 'start line'
        });
        return fresh[0];
      }
      function initReinforcements() {
        var R = reinforce;
        if (!R.sides.length)
          for (var sd = 0; sd < 2; sd++)
            R.sides.push({
              pool: RF.POOL0 * perSquad,
              start: fightingList(sd).length,
              arrived: 0,
              due: null,
              next: 1
            });
      }
      function reinforceStep(dt) {
        var R = reinforce;
        initReinforcements();
        if (time >= R.nextIncome) {
          R.nextIncome += RF.INCOME_S;
          for (var k = 0; k < objectives.length; k++) {
            var ow = objectives[k].owner,
              si = ow === 'us' ? 0 : ow === 'ge' ? 1 : -1;
            if (si >= 0) {
              const ledger = R.sides[si];
              const prior = ledger.pool;
              ledger.pool = Math.min(RF.CAP * perSquad - (ledger.airHeld || 0), ledger.pool + 1);
              if (logistics)
                logistics.note(si, 'income', {
                  men: ledger.pool - prior,
                  wasted: ledger.pool === prior ? 1 : 0
                });
            }
          }
        }
        updatePosts(dt);
        for (var side = 0; side < 2; side++) {
          var S = R.sides[side],
            deficit = S.start + S.arrived - fightingList(side).length;
          if (S.due == null && deficit >= perSquad && canPay(side)) {
            S.due = time + RF.DELAY_S;
            if (logistics) logistics.note(side, 'pending', { due: S.due, men: perSquad });
          }
          if (S.due != null && time >= S.due) {
            S.due = null;
            if (canPay(side)) arrive(side);
            else if (logistics) logistics.finish(side, null, null, null);
          }
        }
      }

      function updateObjectives(dt) {
        var alive = fightingList(null);
        for (var k = 0; k < objectives.length; k++) {
          var o = objectives[k];
          var us = 0,
            ge = 0;
          for (var a = 0; a < alive.length; a++) {
            var b = alive[a];
            if (b.aboard) continue; // driving through takes nothing
            if (dist(b.x, b.z, o.x, o.z) <= o.r) {
              if (b.side === 0) us++;
              else ge++;
            }
          }
          var side = us && !ge ? 'us' : ge && !us ? 'ge' : null;
          // Empty or contested time still pauses progress. A holder cannot
          // bank time for the next capture, and a flip starts a new cycle.
          if (!side || o.owner === side) continue;
          o.progress[side] += dt;
          if (o.progress[side] < 5) continue;
          o.owner = side;
          o.progress.us = o.progress.ge = 0;
          stats.captures.push({ t: +time.toFixed(1), id: o.id, owner: side });
          for (var q = 0; q < alive.length; q++) {
            var s = alive[q];
            if (!beside(s, o)) continue;
            said[o.id + side + s.side] = time;
            rt.signal(s.idx, 'objective', { id: o.id, owner: side });
          }
        }
      }
      function beside(b, o) {
        return dist(b.x, b.z, o.x, o.z) < o.r + 12;
      }

      /* objectiveSight: whose an objective is can be seen at any time, not only by the men beside it at the moment it falls. With
         none of his left there the general never heard, and held it to be his for the rest of the battle. So until he knows,
         a man of his who comes that near, or who sees an enemy in it, says whose it is. His word may take WORD_S s to get to
         his squad leader (braid.js send), and nobody says it again before that. They look once a second. */
      const WORD_S = 16,
        said = Object.create(null); // objective, owner and side -> when a man of that side last said so
      var nextLook = 0;
      function seeObjectives() {
        if (time < nextLook) return;
        nextLook = time + 1;
        const men = fightingList(null);
        for (const o of objectives) {
          if (o.owner === 'neutral') continue;
          const on = men.filter(b => dist(b.x, b.z, o.x, o.z) <= o.r);
          ['us-hq', 'ge-hq'].forEach(function (id, side) {
            const hq = rt.idOf(id),
              word = o.id + o.owner + side;
            if (hq < 0 || rt.objBelief[hq]?.[o.id]?.owner === o.owner) return;
            if (time - (said[word] ?? -Infinity) < WORD_S) return;
            // The one nearest to his squad: his word gets through to its leader, if anybody's does.
            let witness = null,
              near = Infinity;
            for (const b of men) {
              const j = b.side === side ? rt.i.parent[b.idx] : -1,
                d = j < 0 ? Infinity : dist(b.x, b.z, rt.f.x[j], rt.f.z[j]);
              if (d >= near || isBlind(b)) continue;
              if (!beside(b, o) && !on.some(e => b.visible.has(e.idx))) continue;
              witness = b;
              near = d;
            }
            if (!witness) return;
            said[word] = time;
            rt.signal(witness.idx, 'objective', { id: o.id, owner: o.owner, seen: true });
          });
        }
      }

      /* A thrown grenade is a lob: released at 1.8 m, peaking at about a
       quarter of the range (2.5-9 m), landing at the aim point. Walked in
       0.3 m steps against the ground: it clears a low wall or hedge it is
       high enough over, but strikes a house wall or roof, a tree or a tall
       hedge it meets lower than their top, and drops back off it toward
       the thrower. It gets into a house only through a window (0.95-2.1 m
       up) or a doorway (under 2.2 m), and once inside, a far wall stops it
       in the room. Deterministic; jitter is the caller's. */
      function lobPath(sx, sz, tx, tz) {
        // Under 10 m it is a low underhand toss (through a doorway, into a
        // hole); farther, a full overarm lob.
        var d = dist(sx, sz, tx, tz) || 0.01,
          H = d < 10 ? clamp(d * 0.12, 0.6, 1.2) : clamp(d * 0.28, 2.5, 9),
          n = Math.max(2, Math.ceil(d / 0.3)),
          ux = (tx - sx) / d,
          uz = (tz - sz) / d,
          lastX = sx,
          lastZ = sz,
          /* The house it is in: thrown from inside one (WINDOW_THROW), it
           starts there and leaves it only through a window or a door; its
           own walls still stop it. (A man in a house could throw nothing:
           his roof stopped every lob at his feet.) */
          inside = WINDOW_THROW ? terrain.buildingAt(sx, sz) || null : null;
        /* Out of a window he throws flatter: the lob must still be below the
         lintel (2 m) across the wall where it leaves the house, the sill
         and 0.6 m either side of the point it leaves. At a man in the same
         house there is no window to go through: the roof stops it, as
         before. */
        if (inside) {
          var se = 0;
          for (var q0 = 1; q0 <= n && !se; q0++)
            if (!terrain.buildingAt(sx + (tx - sx) * (q0 / n), sz + (tz - sz) * (q0 / n))) se = q0 / n;
          if (!se) inside = null;
          else
            for (var q1 = -2; q1 <= 2; q1++) {
              var sw = se + (q1 * 0.3) / d;
              if (sw > 0 && sw < 1)
                H = Math.min(H, Math.max(0.6, (2.0 - 1.8 * (1 - sw)) / (4 * sw * (1 - sw))));
            }
        }
        function height(s) {
          return 1.8 * (1 - s) + 4 * H * s * (1 - s);
        }
        for (var k = 1; k <= n; k++) {
          var s = k / n,
            x = sx + (tx - sx) * s,
            z = sz + (tz - sz) * s,
            h = height(s),
            r = terrain.lobBlock(x, z, h);
          if (r.window && r.house) inside = r.house;
          if (r.house && !inside && r.house.doors)
            for (var q = 0; q < r.house.doors.length; q++)
              if (dist(x, z, r.house.doors[q].x, r.house.doors[q].z) < 1.7 && h < 2.2) inside = r.house;
          var hit = r.solid || (r.house && r.house !== inside);
          if (hit) {
            return {
              ix: lastX,
              iz: lastZ,
              s: (k - 1) / n,
              H: H,
              bounced: true,
              // Off the wall it drops back 0.5-1.5 m toward where it came from.
              rx: lastX - ux * (0.5 + hash01(x * 3.7 + z) * 1.0),
              rz: lastZ - uz * (0.5 + hash01(x * 3.7 + z) * 1.0)
            };
          }
          lastX = x;
          lastZ = z;
        }
        return { ix: tx, iz: tz, s: 1, H: H, bounced: false, rx: tx, rz: tz };
      }
      // Where a throw at (tx, tz) from this man would come to rest.
      rt.adapter.grenadeLands = function (id, tx, tz) {
        var b = bodies[id];
        if (!b) return null;
        var p = lobPath(b.x, b.z, tx, tz);
        return { x: p.rx, z: p.rz, bounced: p.bounced };
      };
      function launch(g, b, tx, tz, speedDiv) {
        var d = dist(b.x, b.z, tx, tz),
          p = lobPath(b.x, b.z, tx, tz);
        if (!free(p.rx, p.rz, 0.1)) {
          p.rx = p.ix;
          p.rz = p.iz;
        }
        g.x = g.sx = b.x;
        g.z = g.sz = b.z;
        g.ix = p.ix;
        g.iz = p.iz;
        g.tx = p.rx;
        g.tz = p.rz;
        g.H = p.H;
        g.s1 = p.s;
        g.h = 1.8;
        g.bounced = p.bounced;
        // Time in the air to the strike (or the aim point), then the drop.
        g.flightA = (0.85 + d / speedDiv) * Math.max(0.15, p.s);
        g.flight = g.flightA + (p.bounced ? 0.45 : 0);
        g.t = 0;
        return g;
      }
      function throwGrenade(b, it) {
        if (time < rt.f.throwAt[b.idx] || rt.f.grenades[b.idx] <= 0) return;
        var d = dist(b.x, b.z, it.throwX, it.throwZ);
        if (d < 5 || d > 40) return; // no man throws a 0.6 kg grenade farther
        var spread = 1.5 + d * 0.07;
        var tx = clamp(it.throwX + rng.range(-spread, spread), 2, size - 2);
        var tz = clamp(it.throwZ + rng.range(-spread, spread), 2, size - 2);
        /* Nobody lets go of a grenade that will strike the wall beside him
         and burst at his feet. Checked on the throw as it will actually
         fly (after his aim error); he keeps the grenade. Men had been
         killed by their own throws 0.3-2 m away. */
        var chk = lobPath(b.x, b.z, tx, tz),
          bx0 = free(chk.rx, chk.rz, 0.1) ? chk.rx : chk.ix,
          bz0 = free(chk.rx, chk.rz, 0.1) ? chk.rz : chk.iz;
        if (dist(b.x, b.z, bx0, bz0) < 6) {
          stats.nadesWithheld = (stats.nadesWithheld || 0) + 1;
          rt.f.throwAt[b.idx] = time + 3;
          return;
        }
        /* The final scattered landing owns final safety too. A teammate inside
         the damage envelope with no wall or earth between him and the burst
         makes the thrower keep the grenade and retry on the existing delay.
         Not for the player's own throw (it.direct): as in the main game, he
         decides whether his friends are clear. */
        var friendsAtBurst = it.direct ? [] : bodyList(b.side, true);
        for (var safeAt = 0; safeAt < friendsAtBurst.length; safeAt++) {
          var friendAtBurst = friendsAtBurst[safeAt];
          if (friendAtBurst === b || dist(friendAtBurst.x, friendAtBurst.z, bx0, bz0) >= 13) continue;
          if (SEEN_FRIENDS && !knowsFriend(b, friendAtBurst)) continue; // a friend he does not know is there
          /* Behind a wall a friend is safe enough, unless what still reaches
           him would put him down or finish him: a wounded man lying behind
           a window was killed by his own side's grenade bursting outside. */
          var reach = burstDamage(friendAtBurst, bx0, bz0),
            // What he can take: down to 20 hp (down with care, dead without); a man already down, nothing.
            spare = friendAtBurst.hp - (friendAtBurst.downed ? 0 : INCAPACITATED);
          if (terrain.blastProtection(friendAtBurst.x, friendAtBurst.z, bx0, bz0) <= 0.4 && reach < spare)
            continue;
          stats.nadesWithheld = (stats.nadesWithheld || 0) + 1;
          rt.f.throwAt[b.idx] = time + 3;
          return;
        }
        rt.f.grenades[b.idx]--;
        rt.f.throwAt[b.idx] = time + 14 + rng.next() * 6;
        var parent = rt.i.parent[b.idx];
        if (parent >= 0) rt.f.squadGrenadeAt[parent] = time;
        grenades.push(
          launch(
            {
              /* Time fuses, not impact: the US Mk II and the German M24 both
               burn about 4-5 s from the throw. The grenade lands and lies
               there for the rest of it, which is the window to dive or run. */
              fuse: 4.5 + rng.range(-0.3, 0.3),
              side: b.side,
              from: b.id
            },
            b,
            tx,
            tz,
            45
          )
        );
        stats.grenadesThrown++;
        rt.metrics.grenadesThrown++;
        effects.push({ kind: 'throw', x: b.x, z: b.z, life: 0.2 });
        // US Mk II: pin then spoon. German M24: pull the igniter cord.
        sound({ kind: 'throw', x: b.x, z: b.z, side: b.side, from: b.idx });
      }

      function reportSmokeResult(b, request, status, extra) {
        if (!request || !b.alive || rt.i.parent[b.idx] !== request.parent) return;
        var key = request.parent + ':' + request.request + ':' + status + ':' + (extra.reason || '');
        if (b.lastSmokeReport === key) return;
        b.lastSmokeReport = key;
        var result = {
          request: request.request,
          status: status,
          reason: extra.reason,
          readyAt: extra.readyAt,
          expiresAt: extra.expiresAt,
          x: extra.x,
          z: extra.z
        };
        rt.send(b.idx, request.parent, 'smoke-result', result, 'voice');
      }
      function throwSmoke(b, it) {
        /* A medic's screen for a man down (MEDIC_SMOKE) is his own: no squad
         request to claim, and the squad's own smoke timing is untouched. */
        var screen = !!(it.smokeRequest && it.smokeRequest.screen),
          // The played man's own: where and when he likes, as far as he throws a grenade.
          own = !!(it.direct && it.smokeRequest && it.smokeRequest.own),
          request = screen || own || it.smokeRequest?.weapon ? null : it.smokeRequest;
        var parent = rt.i.parent[b.idx];
        // An action intent is consumed once. A later think may issue a new one.
        rt.i.smoke[b.idx] = 0;
        rt.smokeIntents[b.idx] = null;
        if (request) {
          var task = rt.tasks[b.idx];
          if (
            (rt.flags.mutualSupport &&
              task?.rearUntil != null &&
              (time >= task.rearUntil || rt.smokePending[parent] !== request.request)) ||
            request.parent !== parent ||
            !task ||
            task.smokeReq !== request.request ||
            time - request.request >= 20
          )
            return;
          // Multiple children may receive the same request. Only actual world
          // execution claims it; an unsuccessful attempt never claims it.
          // A retreat's wall of smoke is up to three clouds, one man to each (slot).
          if ((smokeLaunches[parent + '/' + (request.slot || 0)] || 0) >= request.request) return;
        } else if (!screen && !own && parent >= 0 && time - rt.f.squadSmokeAt[parent] < 12) return;
        if (time < rt.f.smokeAt[b.idx] || rt.f.smokes[b.idx] <= 0) {
          reportSmokeResult(b, request, 'rejected', { reason: 'not-available' });
          return;
        }
        var d = dist(b.x, b.z, it.smokeX, it.smokeZ);
        const weapon = !!it.smokeRequest?.weapon,
          type = smokeType(b.idx, weapon);
        if (d < 5 || d > (own ? Math.min(40, type.range) : type.range)) {
          reportSmokeResult(b, request, 'rejected', { reason: 'out-of-range' });
          return;
        }
        for (var k = 0; k < smokes.length && !own; k++) {
          if (dist(smokes[k].x, smokes[k].z, it.smokeX, it.smokeZ) < (request && request.slot ? 6 : 10)) {
            rt.f.smokeAt[b.idx] = time + 4;
            reportSmokeResult(b, request, 'rejected', { reason: 'existing-cloud' });
            return;
          }
        }
        var cooldown = own ? time + 3 : time + 22 + rng.next() * 6;
        var spread = 1 + d * 0.03;
        var g = launch(
          {
            kind: 'smoke',
            side: b.side,
            from: b.id,
            request: request,
            burns: !SMOKE_CRAFT || own || weapon,
            type,
            fuse: type.fuse, // (read only of phosphorus)
            requestedX: it.smokeX,
            requestedZ: it.smokeZ
          },
          b,
          clamp(it.smokeX + rng.range(-spread, spread), 2, size - 2),
          clamp(it.smokeZ + rng.range(-spread, spread), 2, size - 2),
          50
        );
        grenades.push(g);
        // At the enemy he uses those he has for that first. The played man's last ones are those too.
        if (rt.f.smokeFire[b.idx] && (weapon || rt.f.smokes[b.idx] <= rt.f.smokeFire[b.idx]))
          rt.f.smokeFire[b.idx]--;
        rt.f.smokes[b.idx]--;
        rt.f.smokeAt[b.idx] = cooldown;
        if (parent >= 0 && !screen) rt.f.squadSmokeAt[parent] = time;
        if (screen) stats.care.screens++;
        if (request) smokeLaunches[parent + '/' + (request.slot || 0)] = request.request;
        stats.smokes++;
        rt.metrics.smokesThrown++;
        effects.push({ kind: 'throw', x: b.x, z: b.z, life: 0.2 });
      }

      /* The Blendkoerper (BLENDKORPER). Thrown like a grenade; it breaks where it strikes. No friend may be where it
         will hang (the played man decides that himself). */
      function throwBottle(b, it) {
        rt.bottleIntents[b.idx] = b.idx === rt.player ? rt.bottleIntents[b.idx] : null;
        if (time < rt.f.throwAt[b.idx] || rt.f.bottles[b.idx] <= 0) return;
        const d = dist(b.x, b.z, it.bottle.x, it.bottle.z);
        if (d < 5 || d > BOTTLE.range) return;
        const spread = 1 + d * 0.05,
          x = clamp(it.bottle.x + rng.range(-spread, spread), 2, size - 2),
          z = clamp(it.bottle.z + rng.range(-spread, spread), 2, size - 2),
          p = lobPath(b.x, b.z, x, z);
        const near = m =>
          dist(m.x, m.z, p.ix, p.iz) < BOTTLE.r + 2 && (m === b || !SEEN_FRIENDS || knowsFriend(b, m));
        if (!it.direct && bodyList(b.side, true).some(near)) {
          rt.f.throwAt[b.idx] = time + 3;
          return;
        }
        rt.f.bottles[b.idx]--;
        rt.f.throwAt[b.idx] = time + 6;
        const g = launch({ kind: 'bottle', side: b.side, from: b.id }, b, x, z, 45);
        g.tx = g.ix;
        g.tz = g.iz;
        g.flight = g.fuse = g.flightA; // no fuse: glass
        grenades.push(g);
        stats.bottles = (stats.bottles || 0) + 1;
        effects.push({ kind: 'throw', x: b.x, z: b.z, life: 0.2 });
        sound({ kind: 'throw', x: b.x, z: b.z, side: b.side, from: b.idx });
      }
      function breakBottle(g) {
        const life = rng.range(BOTTLE.burn[0], BOTTLE.burn[1]);
        const cloud = {
          x: g.ix,
          z: g.iz,
          r: 0.6,
          rMax: BOTTLE.r,
          age: 0,
          life,
          max: life,
          grow: BOTTLE.grow
        };
        cloud.hides = BOTTLE.hides;
        cloud.alpha = BOTTLE.alpha;
        cloud.still = true; // it hangs where it broke
        cloud.side = g.side;
        cloud.blinds = BOTTLE.blind;
        cloud.had = Object.create(null); // who has breathed it: once is enough
        smokes.push(cloud);
        stinging.push(cloud);
        effects.push({ kind: 'smokePuff', handCloud: true, x: g.ix, z: g.iz, life: 1.2, max: 1.2 });
      }
      /* The M15 bursts (M15_WEAPON): its phosphorus rains on whoever is near, in a hole too, and lies there burning. */
      function ignite(g) {
        phosOn(g, PHOS);
        burning.push({ x: g.tx, z: g.tz, side: g.side, until: time + PHOS_FIRE.lasts, next: time + 1 });
      }
      function phosOn(s, what) {
        const hurt = burstMen(s.tx ?? s.x, s.tz ?? s.z, s.side, what, bodyList(null, true));
        stats.phos = stats.phos || { bursts: 0, kills: 0 };
        if (what === PHOS) stats.phos.bursts++;
        stats.phos.kills += hurt.kills;
      }
      function burnOn() {
        for (let k = burning.length - 1; k >= 0; k--) {
          const s = burning[k];
          if (time >= s.until) burning.splice(k, 1);
          else if (time >= s.next) {
            s.next += 1;
            phosOn(s, PHOS_FIRE);
          }
        }
      }
      function blindIn(s) {
        for (const b of bodyList(null, true)) {
          if (b.downed || b.aboard || s.had[b.id] || !breathes(s.x, s.z, s.r, b.x, b.z)) continue;
          s.had[b.id] = 1;
          if (!rt.blindMan(b.idx, time + s.blinds)) continue;
          stats.blinded = stats.blinded || [0, 0];
          stats.blinded[b.side]++;
        }
        if (armor) armor.blind(s.x, s.z, s.r, time + s.blinds, s.had);
        if (trucks) trucks.blind(s.x, s.z, s.r, time + s.blinds, s.had);
      }
      // The same of an M15 at (x, z): on a man in cover there, and far enough from himself.
      if (M15_WEAPON)
        rt.adapter.phosAt = function (id, x, z) {
          const b = bodies[id],
            d = b ? dist(b.x, b.z, x, z) : 0;
          // Only an M15 burns: a German's 39B, and an American's AN-M8, is no weapon.
          if (SMOKE_CRAFT && b && smokeType(b.idx, true) !== SMOKE.m15) return null;
          if (d < 11 || d > SMOKE.m15.range - 1 || burning.some(s => dist(s.x, s.z, x, z) < 8)) return null;
          const p = lobPath(b.x, b.z, x, z);
          if (dist(b.x, b.z, p.rx, p.rz) < PHOS.reach + 3) return null;
          return { x: p.rx, z: p.rz, r: PHOS.reach, gets: breathes(p.rx, p.rz, 4, x, z) };
        };
      // An enemy tank he sees within his throw, its crew not blinded yet (armor only).
      if (BLENDKORPER)
        rt.adapter.bottleTank = function (id) {
          const b = bodies[id];
          if (!armor || !b) return null;
          const near = armor.tanks.find(
            k =>
              !k.wreck &&
              k.side !== b.side &&
              !(k.blindUntil > time) &&
              dist(k.x, k.z, b.x, b.z) < BOTTLE.range - 1 &&
              armor.shows(b, k)
          );
          return near ? { x: near.x, z: near.z } : null;
        };
      /* What a throw at (x, z) by this man would come to: where it breaks and whether that gets to a man there. */
      if (BLENDKORPER)
        rt.adapter.bottleAt = function (id, x, z) {
          const b = bodies[id],
            d = b ? dist(b.x, b.z, x, z) : 0;
          if (d < 9 || d > BOTTLE.range - 1 || stinging.some(s => dist(s.x, s.z, x, z) < BOTTLE.r))
            return null;
          const p = lobPath(b.x, b.z, x, z);
          if (dist(b.x, b.z, p.ix, p.iz) < BOTTLE.r + 3) return null;
          return { x: p.ix, z: p.iz, r: BOTTLE.r, gets: breathes(p.ix, p.iz, BOTTLE.r - 1, x, z) };
        };

      /* Mk II / M24: lethal within about 2 m whatever his posture (blast
       and the full fragment cone), then falling off to light wounds at
       13 m. Lying flat only helps once he is clear of the core: the
       fragments fly up and out and pass over him (half beyond 5 m). A wall
       between takes most of it (terrain.blastProtection). */
      var GRENADE = { damage: 140, core: 2, reach: 13 };
      // what: GRENADE, or a tank's shell (armor.js) with figures of its own.
      function burstDamage(b, gx, gz, what) {
        var w = what || GRENADE,
          d = dist(b.x, b.z, gx, gz);
        if (d > w.reach + 1) return 0;
        if (w.rains)
          return breathes(gx, gz, w.reach, b.x, b.z)
            ? w.damage * (d <= w.core ? 1 : Math.pow(1 - (d - w.core) / (w.reach - w.core), 1.5))
            : 0;
        var protection = terrain.blastProtection(b.x, b.z, gx, gz),
          core = d <= w.core ? 1 : Math.pow(clamp(1 - (d - w.core) / (w.reach - w.core), 0, 1), 1.5),
          flat = clamp((d - w.core) / 3, 0, 1),
          posture = b.stance === 'prone' ? 1 - 0.5 * flat : b.stance === 'crouch' ? 1 - 0.15 * flat : 1;
        return w.damage * core * protection * posture;
      }
      /* A burst at (x, z) on every man in reach, behind the cover that stands now: wounds, deaths, fear. side: who
         set it off, for the kill. Returns whom it hurt and the enemies it killed: a grenade and a shell keep
         their own counts. */
      function burstMen(x, z, side, what, all, barrage) {
        var out = { hits: 0, kills: 0 };
        for (var k = 0; k < all.length; k++) {
          var b = all[k];
          if (!b.alive) continue;
          var d = dist(b.x, b.z, x, z);
          if (d > what.reach + 1) continue;
          var damage = burstDamage(b, x, z, what);
          if (damage >= 1) {
            b.hp -= damage;
            if (!CARE && b.hp <= INCAPACITATED) b.hp = 0;
            b.hitFlash = 0.2;
            b.hitAt = time;
            out.hits++;
            if (barrage && b.side === side) barrage.friendlyHits++;
            // seenFriends: hurt by his own side's burst, he shouts for it to stop.
            if (SEEN_FRIENDS && b.side === side && damage > 18 && b.hp > INCAPACITATED)
              sayFriend(b, 'friendlyFire', 10);
            rt.signal(b.idx, damage > 18 ? 'hit' : 'suppressed', what?.air ? {} : { x: x, z: z });
            bloodAt(b.x, b.z, Math.atan2(b.x - x, b.z - z), damage > 40 ? 1.4 : 0.8);
            var gDown = CARE && b.hp > 0 && b.hp <= INCAPACITATED && !b.downed;
            if (b.hp > 0) woundBleed(b, 'blast', damage, side);
            if (damage > 12)
              sound({
                kind: 'flesh',
                x: b.x,
                z: b.z,
                side: b.side,
                from: b.idx,
                pain: b.hp <= 0 || gDown ? 'down' : 'wounded'
              });
            if (b.hp <= 0) {
              kill(b, { side: side, x: x, z: z });
              if (b.side !== side) out.kills++;
              else if (barrage) barrage.friendlyKills++;
            } else if (gDown) downBody(b, { side: side }, 'blast');
          } else {
            rt.signal(b.idx, 'suppressed', what?.air ? {} : { x: x, z: z });
          }
        }
        return out;
      }
      // The ground near (x, z) has changed: ways planned through it are made again.
      function groundChanged(x, z, all) {
        buildingList = null;
        for (const man of all)
          if (dist(man.x, man.z, x, z) < 18) {
            man.rs = null;
            man.nav = null;
          }
      }
      // Shared shell effects. Resolve against the cover that stood at impact.
      function shellBurst(x, z, side, what, barrage) {
        stats.explosions++;
        rt.noise(x, z, side, 220, true);
        if (reinforce) blastPosts(x, z);
        if (nests) nests.blast(x, z, 1.6);
        if (trucks) trucks.blast(x, z, true, Math.max(2, what.core * 2));
        return burstMen(x, z, side, what, bodyList(null, true), barrage);
      }

      // One delayed salvo per side, with approachBarrage one for each objective
      // on the map and never two at a time. The world owns the fixed points and
      // the result. Only the scheduled end is acknowledged to the force.
      let pendingBarrage;
      // Opt-in scenery and presentation only. No pending point leaves World.
      const scene = ['T1', 'T2', 'T3'].includes(opts.supportScene) ? opts.supportScene : null;
      const mortar =
        opts.mortarFX === true && rt.flags.recoveryBarrage
          ? { falls: [], bursts: [], seq: 0, epoch: rt.epoch }
          : null;
      const updateBarrage = rt.flags.recoveryBarrage ? installBarrage() : null;
      // The playable clients select the available missions. Drops spend an existing reinforcement pool.
      const dropEnabled = opts.airDrop === true && RESPAWN;
      const airSupport =
        opts.airSupport === true && (opts.airBombing === true || dropEnabled || opts.airStrafe === true)
          ? Air.create({
              size,
              denied: aa && aa.denied,
              overflight: aa?.overflight,
              support,
              bombing: opts.airBombing === true,
              reserveDrop: dropEnabled ? reserveDrop : null,
              dropStagger: opts.dropStagger === true,
              bearings: opts.airBearing === true,
              battery: opts.airBattery === true,
              strafe: opts.airStrafe === true ? strafeRound : null,
              epoch: () => rt.epoch,
              // rt.reset clears the AI clock, but the next world tick resumes at time + dt.
              // Keep new reservations on that same world timeline across epoch changes.
              clock: () => time,
              ended: () => ended,
              forceSide: force =>
                Number.isInteger(force) && force >= 0 && rt.i.kind[force] === K.FORCE ? rt.i.side[force] : -1,
              cue(air, x, z, side) {
                sound({ kind: 'air', air, x, z, side });
              },
              impact(x, z, side) {
                const bomb = { damage: 185, core: 4, reach: 32 };
                shellBurst(x, z, side, bomb);
                if (armor) armor.airBlast(x, z);
                sound({ kind: 'explosion', air: 'bombExplosion', x, z, side });
                mark({ kind: 'scorch', x, z, r: 6 });
                if (terrain.damage) {
                  const before = terrain.damage.revision;
                  terrain.impact(x, z, time, 'shell', bomb.core);
                  if (terrain.damage.revision !== before) groundChanged(x, z, bodyList(null, true));
                }
              }
            })
          : null;
      if (airSupport) {
        // Release an in-flight squad on reset, even if no further tick or snapshot is requested.
        if (dropEnabled) rt.resetAirSupport = airSupport.sync;
        if (dropEnabled && opts.airDropPlayer === true) {
          rt.steerDrop = (x, z, leave) => {
            // A worker's exit input can cross the exact tick of the handoff.
            if (leave === true && airSupport.snapshot().landedPlayer) return rt.release();
            return airSupport.steerDrop(x, z, leave);
          };
        }
        rt.adapter.requestAirSupport = airSupport.request;
        rt.adapter.airSupportResult = airSupport.result;
        if (
          opts.airGeneral === true &&
          opts.airDemo !== true &&
          opts.axisLedger === true &&
          opts.evidenceAge === true &&
          opts.ownForceReports === true
        )
          installGeneralAir();
        Object.defineProperty(stats, 'airSupport', {
          enumerable: true,
          get: airSupport.snapshot,
          set: airSupport.mirror
        });
        // Explicit isolated preview, not a general policy. Public map points only.
        if (opts.airDemo === true && scene !== 'T3')
          for (const side of scene ? [0] : [0, 1]) {
            const kinds = [
              opts.airBombing === true && 'bomb',
              dropEnabled && 'drop',
              opts.airStrafe === true && 'strafe'
            ].filter(Boolean);
            // Only an explicit paid demo stages the selected types together, in separate display lanes.
            const count = support && !scene ? kinds.length : 1;
            for (let i = 0; i < count; i++) {
              airSupport.request(rt.idOf(sideName(side) + '-hq'), {
                id: 'preview-' + side + (i ? '-' + kinds[i] : ''),
                epoch: rt.epoch,
                kind: kinds[i],
                altitudeFt: opts.airDropAltitudeFt,
                x: size * (scene ? 0.5 : side ? 0.68 : 0.32),
                z: size * (0.5 + (i - (count - 1) / 2) * 0.12)
              });
            }
          }
      }
      // One scripted receipt in the explicit comparison. Ordinary play never enters this path.
      if (scene === 'T3' && updateBarrage) rt.adapter.requestBarrage(rt.idOf('us-hq'), size / 2, size / 2);
      function installGeneralAir() {
        const policy = Object.freeze({
          supportPoints: !!support,
          airResponse: !!support && opts.airResponse === true && !scene && !opts.aaDemo && !opts.road,
          airGeneral: true,
          aaMemory: !!aa?.reports,
          airSupport: true,
          axisLedger: true,
          evidenceAge: true,
          ownForceReports: true,
          airBombing: opts.airBombing === true,
          airDrop: dropEnabled,
          airStrafe: opts.airStrafe === true,
          respawn: RESPAWN,
          airBattery: opts.airBattery === true,
          airBearing: opts.airBearing === true,
          sizedDrop:
            opts.sizedDrop === true && !!support && dropEnabled && !scene && !opts.aaDemo && !opts.road
        });
        // Off by default, everywhere (spec 023): he sends 16 to 32 men in one flight, where he needs them.
        if (policy.sizedDrop) rt.flags.sizedDrop = true;
        // Off by default, and with sizedDrop only (spec 025): a place won from the air is a second side of his main attack.
        if (policy.sizedDrop && opts.twoSides === true) rt.flags.twoSides = true;
        // Snapshot the map at setup, never the damage, occupants or cover at decision time.
        const segments =
          opts.airBearing === true
            ? terrain.features
                .filter(f => ['cwall', 'bwall', 'hedgerow', 'trench'].includes(f.type))
                .map(({ type, x, z, x2, z2, w, hw, hd, a }) => ({ type, x, z, x2, z2, w, hw, hd, a }))
            : [];
        // Freeze issued geometry only. Beliefs come from the requesting HQ.
        const issued =
          policy.airResponse && Array.from(rt.objectives.values(), ({ id, x, z, r }) => ({ id, x, z, r }));
        function picture(hq, prior) {
          if (
            !Number.isInteger(hq) ||
            rt.i.kind[hq] !== K.FORCE ||
            !rt.i.alive[hq] ||
            !rt.flags.axisLedger ||
            !rt.flags.evidenceAge ||
            !rt.cfg.ownForceReports
          )
            return null;
          const index = rt.i.side[hq],
            side = sideName(index),
            { epoch, t } = rt;
          if (rt.idOf(side + '-hq') !== hq) return null;
          const squads = [],
            reports = Object.create(null);
          for (const j of rt.children[hq]) {
            if (!rt.i.alive[j] || rt.i.kind[j] !== K.SQUAD || rt.i.side[j] !== index) continue;
            const key = rt.ext[j],
              report = rt.reports[hq]?.[key];
            squads.push(key);
            if (report) reports[key] = report;
          }
          const focus = rt.plans?.[hq]?.focus,
            goal = rt.objectives.get(focus);
          const axis = goal && { id: goal.id, x: goal.x, z: goal.z, r: goal.r };
          const pool = reinforce?.sides[index];
          return {
            side,
            epoch,
            t,
            size,
            squads,
            reports,
            axis,
            belief: rt.objBelief[hq]?.[focus],
            ...(issued
              ? { markers: issued.map(axis => ({ axis, belief: rt.objBelief[hq]?.[axis.id] })) }
              : {}),
            ...(issued || policy.sizedDrop ? { prior } : {}),
            mappedCover: { side, epoch, segments },
            ...(aa?.reports ? { aaReports: aa.reports(index) } : {}),
            available: {
              side,
              epoch,
              at: t,
              budget: pendingBarrage?.(index) ? 0 : airSupport.remaining(index),
              bomb: policy.airBombing && (!support || support.available(index, 'bomb')),
              strafe: policy.airStrafe && (!support || support.available(index, 'strafe')),
              drop: dropEnabled && (!support || support.available(index, 'drop')),
              replacementAvailable: !!pool && pool.pool >= perSquad && !pool.airHeld,
              respawnPending: pool?.due != null
            },
            ...(rt.flags.sizedDrop
              ? {
                  wish: rt.ledgers?.[hq]?.wish,
                  flight: rt.ledgers?.[hq]?.flight,
                  means: support.means(index)
                }
              : {})
          };
        }
        // Only a synchronous claim in the existing HQ ledger can spend this slot.
        // Rebuild the evidence independently at the world boundary.
        let claimant = null,
          priorClaim;
        rt.adapter.requestAirSupport = (hq, req) => {
          if (
            claimant === null ||
            claimant !== hq ||
            rt.ledgers?.[hq]?.air?.status !== 'unconfirmed' ||
            !AirGeneral.matchesReport(policy, picture(hq, priorClaim), req)
          )
            return null;
          claimant = null;
          return airSupport.request(hq, req);
        };
        // One private snapshot per HQ. The cooldown outlasts the entire report.
        // The reader releases a copy only after the simulated delivery delay.
        const readings = new Map();
        if (opts.airRecon === true && support && rt.flags.courseChoice && !scene && !opts.aaDemo) {
          rt.flags.airRecon = true;
          rt.adapter.reconReport = hq => {
            const r = readings.get(hq);
            if (!r || r.epoch !== rt.epoch || !rt.i.alive[hq] || r.side !== rt.i.side[hq]) return null;
            const age = +(rt.t - r.observedAt).toFixed(6);
            if (!(age >= 5 && age < 60)) return null;
            const { axis, owner, activity, observedAt } = r;
            return { axis, owner, activity, observedAt, confidence: 1 - age / 60 };
          };
        }
        function considerRecon(hq, ledger) {
          const side = rt.i.side[hq];
          if (!rt.flags.airRecon || pendingBarrage?.(side) || duration - time <= 5) return false;
          const m = ledger.barrage;
          if (m && !(m.end < m.observedAt && m.observedAt <= rt.t)) return false;
          if (!support.available(side, 'recon')) return false;
          const axis = Tactics.reconNeed(rt, hq);
          if (axis == null) return false;
          const o = objectives.find(point => point.id === axis);
          if (!o || aa?.denied(side, o.x, o.z) || !support.pay(side, 'recon')) return false;

          // Only already visible game activity can give a positive indication.
          // Never send a count, a negative sighting or a character reference.
          const witnesses = fightingList(side);
          const seen = fightingList(1 - side).some(
            b => witnesses.some(w => w.visible.has(b.idx)) && dist(b.x, b.z, o.x, o.z) <= o.r
          );
          readings.set(hq, {
            epoch: rt.epoch,
            side,
            axis,
            observedAt: rt.t,
            owner: o.owner,
            activity: seen ? 'observed' : 'unknown'
          });
          return true;
        }
        // sizedDrop: the squads of his last flight, once they are down. He put them on the plane.
        if (rt.flags.sizedDrop)
          rt.adapter.landedSquads = hq => {
            const m = rt.ledgers?.[hq]?.airByKind?.drop;
            const squads = m && airSupport.result(hq, m.id, m.epoch)?.squads;
            return squads ? { id: m.id, axis: m.axis.id, squads } : null;
          };
        rt.adapter.considerAir = hq => {
          const ledger = rt.ledgers?.[hq];
          if (!ledger || claimant !== null) return false;
          // Follow updates these same receipt objects before choosing. Keep
          // the old slots for the synchronous recheck after the new claim.
          const prior = (policy.airResponse || policy.sizedDrop) && {
            at: ledger.air?.at ?? -1,
            byKind: { ...ledger.airByKind }
          };
          const view = picture(hq, prior);
          if (!view) return false;
          const { flight } = ledger;
          AirGeneral.consider(policy, view, ledger, {
            requestAirSupport(req) {
              claimant = hq;
              priorClaim = prior;
              try {
                return rt.adapter.requestAirSupport(hq, req);
              } finally {
                claimant = null;
                priorClaim = undefined;
              }
            },
            airSupportResult: (id, epoch) => airSupport.result(hq, id, epoch)
          });
          const now = ledger.flight;
          if (now && now !== flight) {
            const what = now.squads * perSquad + ' men at ' + now.axis;
            const how = now.until > rt.t ? 'saves up for ' : now.refused ? 'refused: ' : 'sends ';
            rt.trace(hq, 'drop', how + what);
          }
          return AirGeneral.holdsSupport(policy, ledger) || considerRecon(hq, ledger);
        };
      }
      function installBarrage() {
        const shell = { damage: 145, core: 1.8, reach: 16 };
        const delay = 5,
          interval = 1.5,
          count = 4,
          spread = 9,
          salvos = rt.flags.approachBarrage ? objectives.length : 1;
        let epoch = rt.epoch,
          mirror = null;
        const missions = [],
          pending = [];
        function checkEpoch() {
          if (epoch === rt.epoch) return;
          epoch = rt.epoch;
          mirror = null;
          pending.length = missions.length = 0;
          if (mortar) {
            mortar.falls.length = mortar.bursts.length = 0;
            mortar.epoch = epoch;
          }
        }
        Object.defineProperty(stats, 'barrages', {
          enumerable: true,
          get() {
            checkEpoch();
            return mirror || missions.map(m => ({ ...m }));
          },
          // The Lab's read-only copy accepts worker snapshots via
          // Object.assign. Mirroring never populates the simulation queue.
          set(value) {
            checkEpoch();
            mirror = value;
          }
        });
        pendingBarrage = side => epoch === rt.epoch && missions.some(m => m.side === side && rt.t <= m.end);
        rt.adapter.requestBarrage = function (force, x, z) {
          checkEpoch();
          if (rt.adapter.considerAir && AirGeneral.holdsSupport(opts, rt.ledgers?.[force])) return null;
          if (
            ended ||
            !Number.isInteger(force) ||
            rt.i.kind[force] !== K.FORCE ||
            !Number.isFinite(x) ||
            !Number.isFinite(z) ||
            x < 0 ||
            z < 0 ||
            x > size ||
            z > size ||
            !Number.isFinite(rt.t) ||
            rt.t < 0
          )
            return null;
          const side = rt.i.side[force],
            fired = missions.filter(m => m.side === side);
          if (fired.some(m => rt.t <= m.end)) return null;
          if (support ? !support.pay(side, 'mortar') : fired.length >= salvos) return null;
          const at = rt.t,
            due = i => +(at + delay + interval * i).toFixed(6);
          const m = {
            side,
            x,
            z,
            at,
            end: due(count - 1),
            impacts: 0,
            offMap: 0,
            hits: 0,
            kills: 0,
            friendlyHits: 0,
            friendlyKills: 0
          };
          missions.push(m);
          // A separate stream keeps dispersion independent of combat draws
          // and of whether the other commander requested support first.
          const scatter = new Braid.Rng(
            seed ^ (side ? 0x54a561e5 : 0x92ed10af) ^ (fired.length * 0x9e3779b1)
          );
          for (let i = 0; i < count; i++) {
            const angle = scatter.range(0, 2 * Math.PI),
              r = spread * Math.sqrt(scatter.next());
            pending.push({ m, t: due(i), x: x + r * Math.cos(angle), z: z + r * Math.sin(angle) });
          }
          pending.sort((a, b) => a.t - b.t || a.m.side - b.m.side);
          return m.end;
        };
        function impact({ m, x, z }) {
          const side = m.side;
          // The point was fixed when the request was made. No retargeting
          // or cancellation if either side moves into the blast.
          if (x < 0 || z < 0 || x > size || z > size) {
            m.offMap++;
            return;
          }
          const hurt = shellBurst(x, z, side, shell, m);
          m.impacts++;
          m.hits += hurt.hits;
          m.kills += hurt.kills;
          const tag = mortar ? { mortar: true } : null;
          if (mortar) mortar.bursts.push({ x, z, t: time, r: shell.reach, variant: (m.impacts + side) % 3 });
          effects.push({ kind: 'explosion', x, z, life: 0.7, max: 0.7, r: shell.reach, ...tag });
          sound({ kind: 'explosion', x, z, side, ...tag });
          mark({ kind: 'scorch', x, z, r: 2.4 });
          if (terrain.damage) {
            const before = terrain.damage.revision;
            terrain.impact(x, z, time, 'shell', shell.core);
            if (terrain.damage.revision !== before) groundChanged(x, z, bodyList(null, true));
          }
        }
        return function () {
          checkEpoch();
          if (mortar) {
            for (const list of [mortar.falls, mortar.bursts])
              while (list.length && time - list[0].t >= 2) list.shift();
            for (const p of pending) {
              if (p.t - rt.t > 1.000001) break;
              if (p.cued || p.t <= rt.t || p.x < 0 || p.x > size || p.z < 0 || p.z > size) continue;
              p.cued = true;
              mortar.falls.push({ id: ++mortar.seq, t: time });
            }
          }
          while (pending.length && pending[0].t <= rt.t) impact(pending.shift());
        };
      }
      function explodeGrenade(g) {
        if (aa) aa.burst(g, 2);
        stats.explosions++;
        effects.push({ kind: 'explosion', x: g.tx, z: g.tz, life: 0.7, max: 0.7, r: 11 });
        mark({ kind: 'scorch', x: g.tx, z: g.tz, r: 1.6 + hash01(g.tx * 3.1 + g.tz) * 0.8 });
        sound({ kind: 'explosion', x: g.tx, z: g.tz, side: g.side, frag: true });
        rt.noise(g.tx, g.tz, g.side, 190, true);
        if (reinforce) blastPosts(g.tx, g.tz);
        if (trucks) trucks.blast(g.tx, g.tz, false);
        var all = bodyList(null, true),
          hurt = burstMen(g.tx, g.tz, g.side, GRENADE, all);
        stats.grenadeHits += hurt.hits;
        stats.grenadeKills += hurt.kills;
        rt.metrics.grenadeKills += hurt.kills;
        // Resolve the blast against the geometry that existed at detonation.
        if (terrain.damage) {
          const before = terrain.damage.revision;
          terrain.impact(g.tx, g.tz, time);
          if (before !== terrain.damage.revision) groundChanged(g.tx, g.tz, all);
        }
      }

      function smokeAt(x, z, type) {
        const cloud = { x: x, z: z, r: 0.8, rMax: 8, age: 0, life: 32, max: 32 };
        if (SMOKE_TYPES) {
          cloud.life = cloud.max = rng.range(type.burn[0], type.burn[1]);
          cloud.grow = type.grow;
          cloud.hides = type.hides;
          cloud.alpha = type.alpha;
          cloud.look = type.label; // Presentation identity only. Two types share the same opacity.
          if (type.full) cloud.full = true; // drawn as one thick body (tools/defold/fx.js)
        }
        smokes.push(cloud);
      }
      function updateGrenades(dt) {
        for (var k = grenades.length - 1; k >= 0; k--) {
          var g = grenades[k];
          g.t += dt;
          if (g.t < g.flightA) {
            // In the air: along the lob, height from the arc.
            var u = g.t / g.flightA,
              s = u * g.s1;
            g.x = g.sx + (g.ix - g.sx) * u;
            g.z = g.sz + (g.iz - g.sz) * u;
            g.h = 1.8 * (1 - s) + 4 * g.H * s * (1 - s);
          } else if (g.t < g.flight) {
            // Struck a wall, roof or tree: drops off it and rolls back a little.
            var v = (g.t - g.flightA) / (g.flight - g.flightA),
              h0 = 1.8 * (1 - g.s1) + 4 * g.H * g.s1 * (1 - g.s1);
            g.x = g.ix + (g.tx - g.ix) * v;
            g.z = g.iz + (g.tz - g.iz) * v;
            g.h = h0 * (1 - v) * (1 - v);
          } else {
            g.x = g.tx;
            g.z = g.tz;
            g.h = 0;
          }
          g.landed = g.t >= g.flight;
          const type = g.type || SMOKE.plain;
          if (g.kind === 'satchel' && g.landed) ride(g);
          if (g.kind === 'smoke' && g.landed && !g.popped && g.t >= type.fuse) {
            /* A smoke grenade starts to burn as it lands: the cloud builds
             over about 6 s to 8 m across, drifts downwind and thins out
             over half a minute. The canister keeps hissing in the middle. */
            g.popped = true;
            smokeAt(g.tx, g.tz, type);
            if (isPhos(g)) ignite(g);
            if (g.request && bodies[g.from]) {
              var landed = dist(g.tx, g.tz, g.requestedX, g.requestedZ) < 10;
              reportSmokeResult(
                bodies[g.from],
                g.request,
                landed ? 'landed' : 'rejected',
                landed
                  ? { x: g.tx, z: g.tz, readyAt: time + type.grow, expiresAt: time + type.burn[0] }
                  : { reason: 'off-target' }
              );
            }
            effects.push({
              kind: 'smokePuff',
              handCloud: SMOKE_TYPES,
              x: g.tx,
              z: g.tz,
              life: 1.2,
              max: 1.2
            });
          }
          if (g.kind === 'smoke' ? g.t >= g.flight + 12 : g.t + (g.kind === 'satchel' ? 1e-6 : 0) >= g.fuse) {
            if (g.kind === 'satchel') explodeSatchel(g);
            else if (g.kind === 'bottle') breakBottle(g);
            else if (g.kind !== 'smoke') explodeGrenade(g);
            grenades.splice(k, 1);
          }
        }
        if (burning.length) burnOn();
        for (var s2 = smokes.length - 1; s2 >= 0; s2--) {
          var sm = smokes[s2];
          sm.life -= dt;
          sm.age = (sm.age || 0) + dt;
          if (sm.rMax) {
            sm.r =
              sm.rMax *
              Math.min(1, 0.1 + sm.age / (sm.grow || 6.5)) *
              (sm.life < 8 && !sm.still ? 1 + (8 - sm.life) * 0.03 : 1);
            // A canister that burns for two minutes feeds its cloud where it lies: it leans downwind, then goes.
            if (!sm.still && (sm.max < 60 || sm.age < 10 || sm.life < 8)) {
              sm.x += WIND.x * dt;
              sm.z += WIND.z * dt;
            }
          }
          if (sm.blinds) blindIn(sm);
          if (sm.life <= 0) {
            smokes.splice(s2, 1);
            if (sm.blinds) stinging.splice(stinging.indexOf(sm), 1);
          }
        }
      }

      /* Hard body clearance. Soft repulsion steers; this guarantees two living
       men never share ground, whatever the AI asked for. Deterministic order. */
      var BODY_GAP = 1.1, // m: hard clearance, never violated
        SPREAD = 2.0; // m: closer than this, men who have stopped open up slowly
      /* A shove is a step like any other: through no wall, and not into the
       blast of a live friendly grenade (a man standing at its 13 m edge
       was nudged 4 cm inside by the interval spacing). */
      function shoveOk(m, x, z) {
        return canStep(m.x, m.z, x, z) && friendlyGrenadeSafe(m, x, z);
      }
      function separate() {
        var all = bodyList(null, true);
        for (var pass = 0; pass < 2; pass++) {
          for (var i = 0; i < all.length; i++) {
            var a = all[i];
            if (a.aboard) continue; // on a truck: his seat places him
            for (var j = i + 1; j < all.length; j++) {
              var c = all[j];
              if (a.gun && c.gun) continue; // two men at one gun
              if (c.aboard) continue;
              var dx = a.x - c.x;
              if (dx > SPREAD || dx < -SPREAD) continue;
              var dz = a.z - c.z,
                d2 = dx * dx + dz * dz;
              if (d2 >= SPREAD * SPREAD) continue;
              var d = Math.sqrt(d2);
              var nx, nz;
              if (d >= BODY_GAP) {
                // Not overlapping, just too close: men who have stopped open up
                // an interval slowly (0.5 m/s). Men on the move are left alone.
                // Not from a man lying wounded: his helper kneels right beside him.
                if (pass || a.moving || c.moving || a.downed || c.downed) continue;
                /* Nor a medic from the man on his feet he is dressing
                 (PATCH_UP): the interval opened past his reach and the
                 dressing never finished. */
                if (PATCH_UP && (a.careFor === c.id || c.careFor === a.id)) continue;
                var sx = (dx / d) * 0.05,
                  sz = (dz / d) * 0.05;
                if (!a.downed && shoveOk(a, a.x + sx, a.z + sz)) {
                  a.x += sx;
                  a.z += sz;
                }
                if (!c.downed && shoveOk(c, c.x - sx, c.z - sz)) {
                  c.x -= sx;
                  c.z -= sz;
                }
                continue;
              }
              if (d < 1e-3) {
                var ang = (a.idx * 2.399 + c.idx) % (Math.PI * 2);
                nx = Math.sin(ang);
                nz = Math.cos(ang);
                d = 0;
              } else {
                nx = dx / d;
                nz = dz / d;
              }
              var push = (BODY_GAP - d) / 2 + 0.01;
              /* A man who is moving yields less than one standing still. A man
               lying wounded does not yield at all: nobody stands on him, and
               the other takes the whole push. Except a man on the move past
               him: he is stepping round him or over him (moveBody keeps
               him clear when it can), and pushing him back stalled him. */
              if (a.downed && c.downed) continue;
              if ((a.downed && c.moving) || (c.downed && a.moving)) continue;
              var wa = a.downed ? 0 : a.moving ? 0.35 : 1,
                wc = c.downed ? 0 : c.moving ? 0.35 : 1,
                ws = wa + wc;
              var pa = (push * 2 * wa) / ws,
                pc = (push * 2 * wc) / ws;
              var aOk = shoveOk(a, a.x + nx * pa, a.z + nz * pa);
              var cOk = shoveOk(c, c.x - nx * pc, c.z - nz * pc);
              /* If one man is pinned against a wall the other takes the whole
               push, but only if that larger step is itself clear: the
               approval for the smaller push was reused before, and put a man
               inside a wall's clearance. */
              if (aOk && !cOk && !a.downed) {
                if (shoveOk(a, a.x + nx * (pa + pc), a.z + nz * (pa + pc))) pa += pc;
              } else if (cOk && !aOk && !c.downed) {
                if (shoveOk(c, c.x - nx * (pc + pa), c.z - nz * (pc + pa))) pc += pa;
              }
              if (aOk) {
                a.x += nx * pa;
                a.z += nz * pa;
              }
              if (cOk) {
                c.x -= nx * pc;
                c.z -= nz * pc;
              }
            }
          }
        }
      }

      var navBudget = 0;
      function execute(dt) {
        navBudget = 2; // path searches per 0.1 s tick, so no single tick stalls
        for (var e = effects.length - 1; e >= 0; e--) {
          effects[e].life -= dt;
          if (effects[e].life <= 0) effects.splice(e, 1);
        }
        if (nests) nests.step();
        var all = bodyList(null, false);
        if ((Math.round(time / dt) & 1) === 1) all.reverse();
        /* Everyone's starting point first: a man dragged by another moves in
         the dragger's turn, which may come before or after his own. */
        downedNear.length = 0;
        for (var p0 = 0; p0 < all.length; p0++) {
          var b0 = all[p0];
          if (!b0.alive) continue;
          if (b0.downed) downedNear.push(b0);
          b0.previous = {
            x: b0.x,
            z: b0.z,
            heading: b0.heading,
            aimHeading: b0.aimHeading,
            travel: b0.travel || 0
          };
          if (b0.downed) {
            b0.moving = false;
            b0.moved = { x: b0.x, z: b0.z };
          }
        }
        for (var k = 0; k < all.length; k++) {
          var b = all[k];
          if (!b.alive) continue;
          if (b.downed) {
            if (b.lob) b.lob = null;
            if (b.toss && TOSS_LIVE) dropLive(b, b.toss);
            careDowned(b, dt);
            continue;
          }
          var it = rt.intent(b.idx);
          /* On a truck (trucks.js): he sits where his seat puts him (the truck's step, carry), and does nothing else;
             he gets down to fire. */
          if (b.aboard) {
            if (b.lob) b.lob = null;
            b.moved = { x: b.x, z: b.z };
            b.gait = null;
            continue;
          }
          if (SATCHEL) {
            // Whoever is played has a charge to try, the medic aside.
            if (b.idx === rt.player && b.satchels === undefined && b.role !== ROLE.medic) b.satchels = 1;
            if (it.satchel) {
              rt.satchelIntents[b.idx] = null;
              startToss(b, it.satchel);
            }
            if (b.toss) tossing(b, it);
            // For his pictures (atlas.js): he runs with it slung at his hip.
            b.satchelRun = b.satchels > 0 && rt.actionName[b.idx] === 'satchel';
          }
          if (RIFLE_GRENADES) {
            // Any rifleman who is played has one to try (the other roles carry no rifle, or have no picture of it).
            if (b.idx === rt.player && b.rifleGrenades === undefined && b.role === ROLE.rifleman)
              b.rifleGrenades = 1;
            if (it.rifleGrenade || b.lob) lobbing(b, it, it.rifleGrenade);
            if (it.rifleGrenade && b.idx !== rt.player) rt.rifleGrenadeIntents[b.idx] = null;
          }
          if (nests && (b.gun || atGun(b)))
            nests.before(
              b,
              it,
              !atGun(b) || b.toss || b.lob
                ? null
                : b.idx === rt.player
                  ? b.wantsGun
                  : b.gunAsk && { id: b.gunAsk.id, role: b.gunAsk.role },
              dt
            );
          // Who he is going to help: his move may come right up to that man.
          var careIdx = it.treat >= 0 ? it.treat : it.drag >= 0 ? it.drag : -1;
          b.careFor = careIdx >= 0 ? rt.ext[careIdx] : null;
          // Posture changes take time to draw: remember where he came from.
          if (it.stance !== b.stance) {
            b.stanceFrom = b.stance;
            b.stanceAt = time;
          }
          b.stance = it.stance;
          turnBody(b, it, dt);
          b.aimHeading = b.heading; // one facing: sprite, sight and rifle agree
          var goal = it.move ? fixGoal(b, it) : it;
          /* Indoors a man goes right to his place (a window post is within a
           metre of the wall): 0.2 m, not the 0.9 m that does out of doors. */
          if (it.move && (b.igx !== goal.x || b.igz !== goal.z)) {
            b.igx = goal.x;
            b.igz = goal.z;
            b.igIn = WINDOW_POSTS && !!terrain.buildingAt(goal.x, goal.z);
          }
          b.arriveTol = it.move && b.igIn ? 0.2 : 0.9;
          // A way to keep out of the enemy's sight (MEDIC_ROUTE), for the planner.
          b.routeAvoid = MEDIC_ROUTE && it.move && it.avoid ? it.avoid : null;
          b.routeStance = it.stance;
          moveBody(b, goal, dt);
          if (!b.moving) trenchEdge(b); // men placed or standing in a trench know it too
          settleProne(b);
          if (b.gun) nests.settle(b, dt);
          var stepLen = Math.hypot(b.x - b.previous.x, b.z - b.previous.z);
          if (rt.flags.terrainIntel) notePassage(b, dt);
          b.travel = (b.travel || 0) + stepLen;
          breathe(b, it, stepLen / dt, dt);
          /* playerGait: the gait the played man asked for, for the renderer (presentation reads it; the AI never
           does). Out of breath a sprint is the stumbling jog the speed above already gives: 'blown'. */
          b.gait =
            b.idx === rt.player && it.move && b.moving
              ? it.mode === 'dash'
                ? b.stamina == null || b.stamina > 0.02
                  ? 'sprint'
                  : 'blown'
                : it.mode === 'slow'
                  ? 'walk'
                  : it.mode === 'crawl'
                    ? 'crawl'
                    : 'run'
              : null;
          // playerGait: whether the played man is steadying his aim (LT / right mouse), for the renderer.
          b.steady = b.idx === rt.player ? !!it.steady : null;
          dripBlood(b);
          fireBody(b, it, dt);
          if (b.gun) nests.after(b, dt);
          if (it.throw) throwGrenade(b, it);
          if (it.smoke) throwSmoke(b, it);
          if (it.bottle) throwBottle(b, it);
          b.moved = { x: b.x, z: b.z }; // where his own movement left him
          if (CARE) {
            careActions(b, it);
            careFighting(b, dt);
          }
        }
        separate();
        if (armor) armor.part(afoot(), 4.2 * dt); // out of the way of a tank
        if (trucks) trucks.part(afoot(), 4.2 * dt); // and of a truck
        /* Nobody covers more than a sprint's worth of ground in a tick, even
         when separation shoves a running man: the excess waits a tick. */
        var maxStep = 4.7 * dt;
        for (var q = 0; q < all.length; q++) {
          var m = all[q];
          if (!m.alive || !m.previous) continue;
          var px0 = m.previous.x,
            pz0 = m.previous.z,
            mx = m.x - px0,
            mz = m.z - pz0,
            md = Math.sqrt(mx * mx + mz * mz);
          /* The final position must satisfy everything at once: within a
           sprint's step of where he started and a legal step from there
           (clear of walls by WALL_MARGIN, crossing none). Otherwise the
           longest legal part of the same step, or he stays put. A failed
           correction used to leave the oversized position in place. */
          // A fast man's sprint is his own (dashMul): the cap is his top speed.
          var cap = m.dashMul > 1 ? maxStep * m.dashMul : maxStep,
            lim = Math.min(1, md > 1e-9 ? cap / md : 1),
            own = m.moved || { x: px0, z: pz0 },
            shoved = Math.abs(m.x - own.x) > 1e-9 || Math.abs(m.z - own.z) > 1e-9;
          // His own movement is already a checked step; only a shove is re-checked.
          if (lim >= 1 && (!shoved || canStep(px0, pz0, m.x, m.z))) continue;
          var placed = false;
          for (var fr = lim; fr > 0.01; fr -= lim / 4) {
            var cx = px0 + mx * fr,
              cz = pz0 + mz * fr;
            if (canStep(px0, pz0, cx, cz)) {
              m.x = cx;
              m.z = cz;
              placed = true;
              break;
            }
          }
          if (!placed) {
            // Back to where his own (checked) movement put him.
            m.x = own.x;
            m.z = own.z;
          }
        }
        updateGrenades(dt);
        if (updateBarrage) updateBarrage();
        if (airSupport) airSupport.step();
        if (armor) armor.step(time);
        if (trucks) trucks.step(time);
      }
      // The living who are not on a truck.
      function afoot() {
        return bodyList(null, true).filter(function (b) {
          return !b.aboard;
        });
      }

      function sampleHistory() {
        var us = fightingList(0).length,
          ge = fightingList(1).length;
        stats.history.push({
          t: +time.toFixed(0),
          us: us,
          ge: ge,
          objectives: objectives
            .map(function (o) {
              return o.id + ':' + o.owner;
            })
            .join(' ')
        });
      }

      function checkEnd() {
        // A side with nobody left on his feet has lost, wounded or not.
        var us = fightingList(0).length,
          ge = fightingList(1).length;
        /* respawn: a side out of men on his feet has lost only when it cannot pay
         for a fresh squad (a side that can, waits for it). */
        if (reinforce && reinforce.sides.length) {
          if (us === 0 && (reinforce.sides[0].airHeld || canPay(0))) us = -1;
          if (ge === 0 && (reinforce.sides[1].airHeld || canPay(1))) ge = -1;
        }
        if (us === 0 || ge === 0 || time >= duration) {
          ended = true;
          if (airSupport) airSupport.abort();
          if (us === 0 && ge !== 0) winner = 'ge';
          else if (ge === 0 && us !== 0) winner = 'us';
          else {
            // Men put out of the fight: the dead and the wounded lying out.
            var usScore = stats.kills.us + downedNow(1),
              geScore = stats.kills.ge + downedNow(0);
            for (var k = 0; k < objectives.length; k++) {
              if (objectives[k].owner === 'us') usScore += 20;
              if (objectives[k].owner === 'ge') geScore += 20;
            }
            winner = usScore === geScore ? 'draw' : usScore > geScore ? 'us' : 'ge';
          }
        }
      }

      function downedNow(side) {
        return bodyList(side, true).length - fightingList(side).length;
      }

      function sampleTactical() {
        if (time < nextTacSample) return;
        nextTacSample = time + 0.5;
        var alive = bodyList(null, true);
        for (var k = 0; k < alive.length; k++) {
          var b = alive[k];
          tactical.samples++;
          if (!rt.isContact(b.idx)) continue;
          tactical.contactSamples++;
          if (tactical.firstContactAt == null) tactical.firstContactAt = time;
          var th = rt.bestTrack(b.idx);
          var cs = rt.coverState && rt.coverState[b.idx];
          var sheltered =
            cs && time - cs.t < 2 ? cs.sheltered : !(th && los(b.x, b.z, th.x, th.z, b.stance, 'crouch'));
          if (sheltered) {
            tactical.shelteredSamples++;
            if (tactical.firstShelteredAt == null) tactical.firstShelteredAt = time;
          } else tactical.exposedSamples++;
          if (rt.i.underFire[b.idx]) tactical.suppressedSamples++;
          if (rt.i.move[b.idx]) tactical.movingContactSamples++;
          if (rt.actionName[b.idx] === 'cover') tactical.coverActionSamples++;
        }
      }

      function step() {
        if (ended) return false;
        time = +(time + dt).toFixed(6);
        perception();
        if (MEDIC_RANGE) medicRanges();
        claimOpen = CLAIM_INDEX;
        claimN = -1;
        try {
          rt.step(time);
        } finally {
          claimOpen = false;
        }
        execute(dt);
        if (aa) aa.update();
        sampleTactical();
        updateObjectives(dt);
        if (rt.flags.objectiveSight) seeObjectives();
        if (reinforce) reinforceStep(dt);
        if (support) support.income();
        if (time >= nextHistory) {
          sampleHistory();
          nextHistory += 30;
        }
        checkEnd();
        if (observerAudit) observerAudit.finish();
        return !ended;
      }

      function metrics() {
        var contact = tactical.contactSamples || 1;
        return {
          runtime: rt.metrics,
          tactical: tactical,
          rates: {
            exposedInContact: +(tactical.exposedSamples / contact).toFixed(3),
            shelteredInContact: +(tactical.shelteredSamples / contact).toFixed(3),
            suppressedInContact: +(tactical.suppressedSamples / contact).toFixed(3),
            movingInContact: +(tactical.movingContactSamples / contact).toFixed(3),
            coverActionShare: +(tactical.coverActionSamples / contact).toFixed(3),
            orderLatencyMean:
              rt.metrics.ordersDelivered > 0
                ? +(rt.metrics.orderLatencySum / rt.metrics.ordersDelivered).toFixed(3)
                : 0
          }
        };
      }

      function summary() {
        var us = fightingList(0).length,
          ge = fightingList(1).length;
        var traceCounts = Object.create(null);
        for (var k = 0; k < rt.traces.length; k++) {
          var a = rt.traces[k].action;
          traceCounts[a] = (traceCounts[a] || 0) + 1;
        }
        return {
          seed: seed,
          scenario: scenario,
          time: +time.toFixed(1),
          ended: ended,
          winner: winner,
          // total: men on their feet now (us + ge); start: the starting strength, before reinforcements.
          alive: { us: us, ge: ge, total: us + ge, start: startingStrength },
          down: { us: downedNow(0), ge: downedNow(1) },
          care: Object.assign({}, stats.care, { dragPlans: rt.metrics.dragStarts || 0 }),
          estimate: {
            displacements: rt.metrics.displacements,
            replans: rt.metrics.estimateReplans,
            culminations: rt.metrics.culminations
          },
          kills: stats.kills,
          ...(AMMO_LOAD ? { ammo: Object.assign({}, stats.ammo) } : {}),
          shots: stats.shots,
          hits: stats.hits,
          grenades: stats.grenadesThrown,
          grenadeHits: stats.grenadeHits,
          hitsBy: stats.hitsBy,
          weapons: stats.weapons,
          grenadeKills: stats.grenadeKills,
          smokes: stats.smokes,
          explosions: stats.explosions,
          ...(updateBarrage ? { barrages: stats.barrages } : {}),
          ...(airSupport ? { airSupport: stats.airSupport } : {}),
          armor: armor ? armor.stats : undefined,
          trucks: trucks ? trucks.stats : undefined,
          accuracy: stats.shots ? +((stats.hits / stats.shots) * 100).toFixed(1) : 0,
          captures: stats.captures,
          objectives: objectives.map(function (o) {
            return { id: o.id, owner: o.owner };
          }),
          history: stats.history,
          reinforce: reinforce
            ? {
                pool: {
                  us: reinforce.sides[0] ? reinforce.sides[0].pool : 0,
                  ge: reinforce.sides[1] ? reinforce.sides[1].pool : 0
                },
                log: reinforce.log
              }
            : undefined,
          runtime: {
            thinks: rt.stats.thinks,
            switches: rt.stats.switches,
            messages: rt.stats.messages,
            delivered: rt.stats.delivered,
            dropped: rt.stats.dropped,
            coverQueries: rt.stats.coverQueries,
            coverCandidates: rt.stats.coverCandidates,
            coverChecks: rt.stats.coverChecks,
            coverFeatures: rt.stats.coverFeatures,
            coverLos: rt.stats.coverLos,
            coverClaims: rt.stats.coverClaims,
            coverTruncated: rt.stats.coverTruncated,
            mailPops: rt.stats.mailPops,
            thinkPops: rt.stats.thinkPops,
            mailDeferredSteps: rt.stats.mailDeferredSteps,
            thinkDeferredSteps: rt.stats.thinkDeferredSteps,
            mailPeak: rt.stats.mailPeak,
            mailPending: rt.mailHeap.a.length,
            byKind: rt.stats.byKind,
            byAction: rt.stats.byAction
          },
          recentTrace: rt.traces.slice(-16)
        };
      }

      return {
        rt: rt,
        tactics: Tactics,
        covers: terrain.features,
        terrain: terrain,
        objectives: objectives,
        reinforce: reinforce,
        ...(observerAudit ? { observationAt: observerAudit.read } : {}),
        bodies: bodies,
        order: order,
        effects: effects,
        grenades: grenades,
        smokes: smokes,
        smokeAngle: Math.atan2(WIND.z, WIND.x), // Direction for the display, with no second wind clock.
        marks: marks,
        sounds: sounds,
        ...(mortar ? { mortar } : {}),
        ...(aa ? { aaSites: aa.snapshot } : {}),
        ...(aa?.reports ? { aaReports: aa.reports } : {}),
        ...(scene ? { supportScene: scene } : {}),
        ...(airSupport ? { airRequested: airSupport.requested } : {}),
        ...(airSupport && opts.airBombing === true ? { airBombing: true } : {}),
        ...(airSupport && dropEnabled ? { airDrop: true } : {}),
        ...(airSupport && opts.airStrafe === true ? { airStrafe: true } : {}),
        ...(airSupport && opts.airStrafe === true && opts.airBattery === true ? { airBattery: true } : {}),
        stats: stats,
        charges: CHARGES,
        blindLeft: b => Math.max(0, rt.f.blindUntil[b.idx] - time), // blendkorper: s until he sees again
        bottleRange: BOTTLE.range, // m, how far a Blendkoerper is thrown
        playerSmoke: opts.playerSmoke !== false, // ?playerSmoke=0: the played man cannot throw or see his smoke
        smokeType, // the smoke a man carries: its name, how far it goes, how long it burns
        nests: nests, // the guns in their nests (nests.js), or null
        armor: armor,
        trucks: trucks, // the troop trucks (trucks.js), or null
        dt: dt,
        size: size,
        duration: duration,
        step: step,
        summary: summary,
        metrics: metrics,
        los: los,
        coverInfo: coverInfo,
        bodyList: bodyList,
        fightingList: fightingList,
        get time() {
          return time;
        },
        get ended() {
          return ended;
        },
        get winner() {
          return winner;
        }
      };
    }

    return { createBattle: createBattle, createSight: createSight };
  }
);
