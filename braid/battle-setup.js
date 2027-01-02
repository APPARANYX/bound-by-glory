// Shared scenario menu and battle options. The caller owns the UI and creates the battle.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSetup = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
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

  // Match state.lua's first value, including a percent-encoded 1.
  function sharedView(search) {
    const first = /[?&]g8Visibility=([^&]*)/.exec(search);
    return !!first && /^(1|%31)$/.test(first[1]);
  }

  function battleOptions({
    scenario,
    seed,
    search = '',
    doctrineId = 'balanced',
    variant,
    comparing = false,
    playerCone = true,
    trueFlight = true,
    noPlayer = false
  }) {
    const sc = SCENARIOS[scenario];
    var doctrine = DOCTRINES[doctrineId].doctrine;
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
        trackBackAside: !/[?&]trackBackAside=(0|false|off)(&|$)/i.test(search),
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
        panic: !/[?&]panic=(0|false|off)(&|$)/i.test(search),
        // ?cornerSqueeze=0 (or the token no-corner-squeeze): a man standing in a door or at a corner pushes passers back.
        cornerSqueeze: !/[?&]cornerSqueeze=(0|false|off)(&|$)/i.test(search),
        // ?playerCone=0: the player's man sees in the same ~136 degree cone as every soldier, not 160.
        playerCone: playerCone,
        // ?stepPast=0 (or the token no-step-past): a clearer steps off a fallen friend on his own side.
        stepPast: !/[?&]stepPast=(0|false|off)(&|$)/i.test(search),
        // ?clearNerve=0 (or the token no-clear-nerve): a man who broke off a house goes straight back in.
        clearNerve: !/[?&]clearNerve=(0|false|off)(&|$)/i.test(search),
        // ?weapons=0: every man fires the old rifle (world.js weapons).
        weapons: !/[?&]weapons=(0|false|off)(&|$)/i.test(search),
        // ?medicProtect=0 (or the token no-medic-protect): the medic as before, unarmed and a target like anyone.
        medicProtect: !/[?&]medicProtect=(0|false|off)(&|$)/i.test(search),
        /* ?medicRange=0 (or the token no-medic-range): a protected medic stays protected however far he goes
           from his side (world.js medicRange). On: out of range (50 m, back at 45 m) he is a combatant, and
           the played medic sees the orange range edge (drawMedicRange). */
        medicRange: !/[?&]medicRange=(0|false|off)(&|$)/i.test(search),
        /* ?downedMedicSight=0 (or the token no-downed-medic-sight): a medic first seen lying wounded cannot be
           made out, as before (world.js downedMedicSight, #1056). */
        downedMedicSight: !/[?&]downedMedicSight=(0|false|off)(&|$)/i.test(search),
        // ?ballistics=0: the played man's round flies a flat 200 m, as before (world.js ballistics).
        ballistics: !/[?&]ballistics=(0|false|off)(&|$)/i.test(search),
        // ?trueFlight=0: the played man's raised round stops at 2.5x his level range and hits at his target's middle.
        trueFlight: trueFlight,
        // ?burstStop=0 (or the token no-burst-stop): a burst keeps firing at the man it put down.
        burstStop: !/[?&]burstStop=(0|false|off)(&|$)/i.test(search),
        // ?breakReach=0 (or the token no-break-reach): a man on break crawls round a wall to cover behind it.
        breakReach: !/[?&]breakReach=(0|false|off)(&|$)/i.test(search),
        // ?sightReact=0 (or the token no-sight-react): a man fires at an enemy the tick he first sees him.
        sightReact: !/[?&]sightReact=(0|false|off)(&|$)/i.test(search),
        // ?sightFloor=0 (or the token no-sight-floor): a man seen before is made out in ~0.1 s, as before.
        sightFloor: !/[?&]sightFloor=(0|false|off)(&|$)/i.test(search),
        // ?observedAim=1 opts the Lab into the transport preview's observed correction.
        observedAim: /[?&]observedAim=1(&|$)/.test(search),
        // ?aiSpread=0: show the original centre line for every AI round.
        aiSpread: !/[?&]aiSpread=(0|false|off)(&|$)/i.test(search),
        // ?aimSettle=0 (or the token no-aim-settle): a man fires the tick he swings onto his aim.
        aimSettle: !/[?&]aimSettle=(0|false|off)(&|$)/i.test(search),
        // ?respawn=0 (or the token no-respawn): no reinforcements or forward posts; a side out of men loses.
        respawn: !/[?&]respawn=(0|false|off)(&|$)/i.test(search),
        // ?claimIndex=0 (or the token no-claim-index): every cover claim question scans the roster (same battle, slower).
        claimIndex: !/[?&]claimIndex=(0|false|off)(&|$)/i.test(search),
        // ?trenchSpots=0 (or the token no-trench-spots): trench cover only at four fixed places along it.
        trenchSpots: !/[?&]trenchSpots=(0|false|off)(&|$)/i.test(search),
        // ?wayBack=0 (or the token no-way-back): cover is "behind him" only along his task's straight line.
        wayBack: !/[?&]wayBack=(0|false|off)(&|$)/i.test(search),
        // ?stayHere=0 (or the token no-stay-here): "stay where you are" is the place he was when it was sent.
        stayHere: !/[?&]stayHere=(0|false|off)(&|$)/i.test(search),
        // ?scoutSearch=0 (or the token no-scout-search): a squad in a building sends its scout and one more man.
        scoutSearch: !/[?&]scoutSearch=(0|false|off)(&|$)/i.test(search),
        // ?scoutHold=0 (or the token no-scout-hold): a search that meets the enemy walks its searchers back.
        scoutHold: !/[?&]scoutHold=(0|false|off)(&|$)/i.test(search),
        // ?trenchAhead=0 (or the token no-trench-ahead): a man out of a trench may run back into it for cover.
        trenchAhead: !/[?&]trenchAhead=(0|false|off)(&|$)/i.test(search),
        // ?reacquire=0 (or the token no-reacquire): a break in sight under 1 s keeps the sighting (no wait).
        reacquire: !/[?&]reacquire=(0|false|off)(&|$)/i.test(search),
        // ?popSettle=0 (or the token no-pop-settle): a man fires the tick he makes out a man who pops up.
        popSettle: !/[?&]popSettle=(0|false|off)(&|$)/i.test(search),
        // ?areaFire=0 (or the token no-area-fire): a round into a beaten zone, or a tank's sweep, only frightens.
        areaFire: !/[?&]areaFire=(0|false|off)(&|$)/i.test(search),
        // ?ammoLoad=0 (or the token no-ammo-load): every reload is a full magazine from nowhere; nobody runs dry.
        ammoLoad: !/[?&]ammoLoad=(0|false|off)(&|$)/i.test(search),
        // ?lossShock=0 (or the token no-loss-shock): seeing a comrade fall near him does not shake a man.
        lossShock: !/[?&]lossShock=(0|false|off)(&|$)/i.test(search),
        // ?nestShield=0 (or the token no-nest-shield): a rifle or machine-gun round can kill a man at a nest's gun.
        nestShield: !/[?&]nestShield=(0|false|off)(&|$)/i.test(search),
        // ?fleeSilence=0 (or the token no-flee-silence): a man who has broken or panics still calls every contact to his squad.
        fleeSilence: !/[?&]fleeSilence=(0|false|off)(&|$)/i.test(search),
        // ?deathSight=0 (or the token no-death-sight): every enemy within 120 m with a line knows a man fell, whichever way he faces.
        deathSight: !/[?&]deathSight=(0|false|off)(&|$)/i.test(search),
        // ?seenFriends=0 (or the token no-seen-friends): a man holds fire and keeps grenades for every friend, even ones he cannot know are there.
        seenFriends: !/[?&]seenFriends=(0|false|off)(&|$)/i.test(search),
        // ?friendSight=0 (or the token no-friend-sight): every friend within 45 m is known through walls, his intent read directly.
        friendSight: !/[?&]friendSight=(0|false|off)(&|$)/i.test(search),
        // ?trackMotion=0 (or the token no-track-motion): every enemy he sees is taken to be standing still.
        trackMotion: !/[?&]trackMotion=(0|false|off)(&|$)/i.test(search),
        // ?squadReports=0 (or the token no-squad-reports): the squad reads every man's true state, out of sight too.
        squadReports: !/[?&]squadReports=(0|false|off)(&|$)/i.test(search),
        // ?newCallouts=0 (or the token no-new-callouts): the men keep quiet about running dry, sharing ammo, a comrade's fall and a pinned nest gunner.
        newCallouts: !/[?&]newCallouts=(0|false|off)(&|$)/i.test(search),
        // ?radioMan=0 (or the token no-radio-man): every squad hears HQ by radio after 1.4 s, whoever is left alive.
        radioMan: !/[?&]radioMan=(0|false|off)(&|$)/i.test(search),
        // ?retreatSmoke=0 (or the token no-retreat-smoke): gunner and riflemen carry no smoke, and a retreat has none.
        retreatSmoke: !/[?&]retreatSmoke=(0|false|off)(&|$)/i.test(search),
        // ?smokeTypes=0 (or the token no-smoke-types): one kind of smoke for all, 32 s, thrown up to 75 m.
        smokeTypes: !/[?&]smokeTypes=(0|false|off)(&|$)/i.test(search),
        // ?blendkorper=0 (or the token no-blendkorper): the German sergeant and scout carry no glass smoke grenade.
        blendkorper: !/[?&]blendkorper=(0|false|off)(&|$)/i.test(search),
        // ?m15Weapon=0 (or the token no-m15-weapon): the American M15 only smokes, and burns nobody.
        m15Weapon: !/[?&]m15Weapon=(0|false|off)(&|$)/i.test(search),
        // ?smokeCraft=0 (or the token no-smoke-craft): a thin M15 that burns in front of its own side too, and smoke on the beach.
        smokeCraft: !/[?&]smokeCraft=(0|false|off)(&|$)/i.test(search),
        // ?closeQuarters=0 (or the token no-close-quarters): a round at 2 m is rolled like one at 60 m, and an empty rifle does nothing close in.
        closeQuarters: !/[?&]closeQuarters=(0|false|off)(&|$)/i.test(search),
        // The new general (#1238, ?general=g4b) is on by default (Ivan 2026-12-28): his whole stack below,
        // axis ledger through lastOrder. ?general=off rolls back to the shipping general; ?<option>=0 drops one.
        evidenceAge: !/[?&](general|evidenceAge)=(0|false|off)(&|$)/i.test(search),
        ownForceReports: !/[?&](general|ownForceReports)=(0|false|off)(&|$)/i.test(search),
        shiftTies: !/[?&](general|shiftTies)=(0|false|off)(&|$)/i.test(search),
        etaSources: !/[?&](general|etaSources)=(0|false|off)(&|$)/i.test(search),
        reportedPower: !/[?&](general|reportedPower)=(0|false|off)(&|$)/i.test(search),
        singleAssault: !/[?&](general|singleAssault)=(0|false|off)(&|$)/i.test(search),
        courseChoice: !/[?&](general|courseChoice)=(0|false|off)(&|$)/i.test(search),
        reactionConfidence: !/[?&](general|reactionConfidence)=(0|false|off)(&|$)/i.test(search),
        jointRendezvous: !/[?&](general|jointRendezvous)=(0|false|off)(&|$)/i.test(search),
        boundedProbe: !/[?&](general|boundedProbe)=(0|false|off)(&|$)/i.test(search),
        openingCommitment: !/[?&](general|openingCommitment)=(0|false|off)(&|$)/i.test(search),
        measuredProximity: !/[?&](general|measuredProximity)=(0|false|off)(&|$)/i.test(search),
        coordinatedAssault: !/[?&](general|coordinatedAssault)=(0|false|off)(&|$)/i.test(search),
        haltedCourse: !/[?&](general|haltedCourse)=(0|false|off)(&|$)/i.test(search),
        contactAssault: !/[?&](general|contactAssault)=(0|false|off)(&|$)/i.test(search),
        resumedAssault: !/[?&](general|resumedAssault)=(0|false|off)(&|$)/i.test(search),
        nextObjective: !/[?&](general|nextObjective)=(0|false|off)(&|$)/i.test(search),
        clearObjective: !/[?&](general|clearObjective)=(0|false|off)(&|$)/i.test(search),
        approachBarrage: !/[?&](general|approachBarrage)=(0|false|off)(&|$)/i.test(search),
        freeMarch: !/[?&](general|freeMarch)=(0|false|off)(&|$)/i.test(search),
        tankEffort: !/[?&](general|tankEffort)=(0|false|off)(&|$)/i.test(search),
        freeObjective: !/[?&](general|freeObjective)=(0|false|off)(&|$)/i.test(search),
        renewedAttack: !/[?&](general|renewedAttack)=(0|false|off)(&|$)/i.test(search),
        objectiveSight: !/[?&](general|objectiveSight)=(0|false|off)(&|$)/i.test(search),
        lastOrder: !/[?&](general|lastOrder)=(0|false|off)(&|$)/i.test(search),
        recoveryBarrage: !/[?&](general|recoveryBarrage)=(0|false|off)(&|$)/i.test(search),
        assemblyIntel: !/[?&](general|assemblyIntel)=(0|false|off)(&|$)/i.test(search),
        selectiveCommitment: !/[?&](general|selectiveCommitment)=(0|false|off)(&|$)/i.test(search),
        mutualSupport: !/[?&](general|mutualSupport)=(0|false|off)(&|$)/i.test(search),
        holderRelease: !/[?&](general|holderRelease)=(0|false|off)(&|$)/i.test(search),
        footEta: !/[?&](general|footEta)=(0|false|off)(&|$)/i.test(search),
        shiftAccess: !/[?&](general|shiftAccess)=(0|false|off)(&|$)/i.test(search),
        footExposure: !/[?&](general|footExposure)=(0|false|off)(&|$)/i.test(search),
        terrainIntel: !/[?&](general|terrainIntel)=(0|false|off)(&|$)/i.test(search),
        routeCover: !/[?&](general|routeCover)=(0|false|off)(&|$)/i.test(search),
        axisLedger: !/[?&](general|axisLedger)=(0|false|off)(&|$)/i.test(search),
        // defendObserve/pullBackObserve: the generals' distress missions (G2a, G2b; #905), part of the stack above.
        defendObserve: !/[?&](general|defendObserve)=(0|false|off)(&|$)/i.test(search),
        pullBackObserve: !/[?&](general|pullBackObserve)=(0|false|off)(&|$)/i.test(search),
        strongpointComparison: /[?&]strongpointComparison=(1|true|on)(&|$)/i.test(search),
        strongpointCosts: /[?&]strongpointCosts=(1|true|on)(&|$)/i.test(search),
        strongpointShelter: /[?&]strongpointShelter=(1|true|on)(&|$)/i.test(search),
        strongpointLinks: /[?&]strongpointLinks=(1|true|on)(&|$)/i.test(search),
        strongpointCourses: /[?&]strongpointCourses=(1|true|on)(&|$)/i.test(search),
        strongpointEvidence: /[?&]strongpointEvidence=(1|true|on)(&|$)/i.test(search)
      };
    if (variant) {
      var v = variant;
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
      else if (v === 'no-area-fire') flags.areaFire = false;
      else if (v === 'no-ammo-load') flags.ammoLoad = false;
      else if (v === 'no-loss-shock') flags.lossShock = false;
      else if (v === 'no-nest-shield') flags.nestShield = false;
      else if (v === 'no-flee-silence') flags.fleeSilence = false;
      else if (v === 'no-death-sight') flags.deathSight = false;
      else if (v === 'no-seen-friends') flags.seenFriends = false;
      else if (v === 'no-friend-sight') flags.friendSight = false;
      else if (v === 'no-track-motion') flags.trackMotion = false;
      else if (v === 'no-squad-reports') flags.squadReports = false;
      else if (v === 'no-new-callouts') flags.newCallouts = false;
      else if (v === 'no-radio-man') flags.radioMan = false;
      else if (v === 'no-retreat-smoke') flags.retreatSmoke = false;
      else if (v === 'no-smoke-types') flags.smokeTypes = false;
      else if (v === 'no-blendkorper') flags.blendkorper = false;
      else if (v === 'no-m15-weapon') flags.m15Weapon = false;
      else if (v === 'no-smoke-craft') flags.smokeCraft = false;
      else if (v === 'no-close-quarters') flags.closeQuarters = false;
      else if (v === 'instant-comms') config = { radioDelay: 0.1, voiceBase: 0.02, voicePerMetre: 0 };
    }
    var made = {
      seed,
      duration: 1200,
      scenario,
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
      lastOrder: flags.lastOrder,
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
      popSettle: flags.popSettle,
      areaFire: flags.areaFire,
      ammoLoad: flags.ammoLoad,
      lossShock: flags.lossShock,
      nestShield: flags.nestShield,
      fleeSilence: flags.fleeSilence,
      deathSight: flags.deathSight,
      seenFriends: flags.seenFriends,
      friendSight: flags.friendSight,
      trackMotion: flags.trackMotion,
      squadReports: flags.squadReports,
      newCallouts: flags.newCallouts,
      radioMan: flags.radioMan,
      retreatSmoke: flags.retreatSmoke,
      smokeTypes: flags.smokeTypes,
      blendkorper: flags.blendkorper,
      m15Weapon: flags.m15Weapon,
      smokeCraft: flags.smokeCraft,
      closeQuarters: flags.closeQuarters
    };
    made.destruction = /[?&]destruction=1(&|$)/.test(search);
    // Normal play offers all missions. An explicit selection isolates a preview or a subset of tools.
    const airOff = key => new RegExp('[?&]' + key + '=(0|false|off)(&|$)', 'i').test(search);
    const airOn = key => new RegExp('[?&]' + key + '=1(&|$)').test(search);
    const scene = /[?&]supportScene=(T[123])(&|$)/.exec(search);
    if (sharedView(search)) made.g8Visibility = true;
    made.supportPoints = !airOff('supportPoints');
    if (airOn('g5Opportunity')) made.g5Opportunity = true;
    if (made.g5Opportunity && airOn('g5Diagnostics')) made.g5Diagnostics = true;
    if (made.g5Diagnostics && airOn('g5Estimates')) made.g5Estimates = true;
    if (airOn('g55')) made.g55 = true;
    if (airOn('frontLine')) made.frontLine = true; // spec 019, off unless asked for: guards on his front line only
    if (airOn('nextMove')) made.nextMove = true; // spec 020, the same, and with frontLine only: on when an attack failed
    // G5, on for everybody since 2027-01-01 (Ivan: "Yes, switch it on"). ?sizedDrop=0 turns both off, ?twoSides=0 the second.
    if (!airOff('sizedDrop')) made.sizedDrop = true; // spec 023: 16 to 32 men in one flight, where he needs them
    if (made.sizedDrop && !airOff('twoSides')) made.twoSides = true; // spec 025: and they join his main attack from there
    made.mortarFX = !airOff('mortarFX');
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
    // G6 (spec 006). Ordinary G5 battles use both switches. Keep existing observation links passive.
    const poll = airOn('cohesionReports');
    const review = airOn('g5Assessment') || made.g5Opportunity;
    const normal = made.sizedDrop && !review && !poll;
    if (
      !made.airDemo &&
      made.axisLedger &&
      !airOff('cohesionReports') &&
      (normal || poll || made.g5Opportunity)
    ) {
      made.cohesionReports = true;
      if (!normal && !poll) made.cohesionReviewOnly = true;
      if (!airOff('cohesionHold') && (normal || airOn('cohesionHold'))) made.cohesionHold = true;
    }
    // G7 (spec 007). Keep explicit G7a reporting links passive and older reviews isolated.
    const flow = airOn('logisticsFlow');
    // The Lab also starts the legacy G5 assessment directly, without g5Assessment.
    // Keep its observer-on, observer-off and omitted controls on the same baseline.
    const assessment =
      made.strongpointEvidence &&
      made.strongpointCourses &&
      made.strongpointLinks &&
      made.strongpointComparison &&
      made.strongpointShelter &&
      made.strongpointCosts;
    if (made.cohesionHold && !airOff('logisticsFlow') && ((normal && !assessment) || flow)) {
      made.logisticsFlow = true;
      if (!airOff('logisticsTiming') && (!flow || airOn('logisticsTiming'))) made.logisticsTiming = true;
      if (made.logisticsTiming && airOn('logisticsMobility') && !airOff('logisticsMobility'))
        made.logisticsMobility = true;
      if (made.logisticsMobility && airOn('logisticsEstimates') && !airOff('logisticsEstimates'))
        made.logisticsEstimates = true;
      if (made.logisticsEstimates && airOn('logisticsRelief') && !airOff('logisticsRelief'))
        made.logisticsRelief = true;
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
      const altitude = /[?&]airDropAltitudeFt=([0-9]+)(&|$)/.exec(search);
      if (altitude && +altitude[1] >= 300 && +altitude[1] <= 1000) made.airDropAltitudeFt = +altitude[1];
    }
    // A/B comparisons stay autonomous, as does a camera-only Lab.
    if (
      !comparing &&
      made.airSupport &&
      made.airDrop &&
      made.respawn &&
      /[?&]airDropPlayer=1(&|$)/.test(search) &&
      !noPlayer
    )
      made.airDropPlayer = true;
    return made;
  }

  return { scenarios: SCENARIOS, doctrines: DOCTRINES, battleOptions, sharedView };
});
