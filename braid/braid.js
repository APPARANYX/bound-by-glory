/* BRAID 1.0 — a clean-room tactical cognition kernel.
 *
 * One loop, every echelon. A force, a squad and a soldier are the same record:
 * a body, a parent, children, a decaying belief table, one commitment and one
 * inbox. They differ only in what they can sense and what they can affect.
 *
 *   sense -> believe -> weigh -> commit -> intend -> (maybe) tell
 *
 * Design invariants (see docs/architecture/BRAID_TEARDOWN.md):
 *   - The runtime never moves a body and never reads hidden world state.
 *     The world writes observations in; the runtime writes intent out.
 *   - All knowledge is a track with provenance (seen / told / heard).
 *   - Orders, reports, callouts and answers are one delayed message stream.
 *   - A commitment has hysteresis and explicit break conditions; no lease chains.
 *   - Every switch is a trace record. Diagnostics are the decision path.
 *   - One seed, one serial, one epoch: replay and restart are the same thing.
 *
 * No imports. No engine globals. No URL flags. ES5, browser or Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Braid = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.0.0';
  var KIND = { SOLDIER: 0, SQUAD: 1, FORCE: 2 };
  var SRC = { seen: 0, told: 1, heard: 2 };
  var TRACKS = 8; // fixed belief slots per agent; replacement beats growth
  /* Track subjects: an actor index (>= 0), or ANON for a contact with no
     known identity (heard gunfire, a shouted warning). VACANT is an empty
     slot. Readers skip only VACANT: anonymous contacts are real beliefs.
     (Every reader used to skip all negative subjects, so heard contacts
     were stored and never used.) */
  var VACANT = -1,
    ANON = -2;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function dist(ax, az, bx, bz) {
    var dx = ax - bx,
      dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }
  // An action's movement-arbitration tier (moveOwner): lower outranks; untiered is lowest.
  var LOWEST_TIER = 9;
  function moveTier(a) {
    return a && a.tier != null ? a.tier : LOWEST_TIER;
  }
  function copy(o) {
    var out = {};
    if (o) for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) out[k] = o[k];
    return out;
  }

  /* Deterministic, tiny, seedable. Combat RNG stays in the world; this stream
     only breaks ties and staggers heartbeats, so every decision replays. */
  function Rng(seed) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }
  Rng.prototype.next = function () {
    var t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Rng.prototype.range = function (a, b) {
    return a + (b - a) * this.next();
  };
  function radioStream(seed) {
    return new Rng((seed == null ? 1 : seed) ^ 0x52414449);
  }

  /* Two deadline heaps: thought and mail. Earliest deadline wins; a stale
     thought entry is ignored when its agent has since been woken earlier. */
  function Heap() {
    this.a = [];
  }
  Heap.prototype.less = function (x, y) {
    return x.at < y.at || (x.at === y.at && x.seq < y.seq);
  };
  Heap.prototype.push = function (v) {
    var a = this.a,
      i = a.length;
    a.push(v);
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      var tmp = a[i];
      a[i] = a[p];
      a[p] = tmp;
      i = p;
    }
  };
  Heap.prototype.peek = function () {
    return this.a[0];
  };
  Heap.prototype.pop = function () {
    var a = this.a,
      top = a[0],
      last = a.pop();
    if (a.length) {
      a[0] = last;
      var i = 0,
        n = a.length;
      for (;;) {
        var l = i * 2 + 1,
          r = l + 1,
          m = i;
        if (l < n && this.less(a[l], a[m])) m = l;
        if (r < n && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        var tmp = a[i];
        a[i] = a[m];
        a[m] = tmp;
        i = m;
      }
    }
    return top;
  };

  var DEFAULTS = {
    capacity: 256,
    tracks: TRACKS,
    halfLife: 9,
    hysteresis: 0.08,
    thinkBudget: 96,
    mailBudget: 256,
    reaction: 0.16,
    radioDelay: 1.4,
    radioLoss: 0.05, // radioMan: the share of radio messages lost
    voiceBase: 0.25,
    voicePerMetre: 0.012,
    runnerRange: 180,
    think: [0.3, 0.55, 1.5],
    contactThink: [0.16, 0.3, 1.0],
    sitrepEvery: 2.0,
    moveLease: 6 // s: longest a soldier's movement owner keeps him against same-tier actions (moveOwner)
  };

  function Runtime(opts) {
    opts = opts || {};
    var cap = (opts.capacity || DEFAULTS.capacity) | 0;
    this.cfg = {};
    var k;
    for (k in DEFAULTS) this.cfg[k] = DEFAULTS[k];
    if (opts.config)
      for (k in opts.config)
        if (Object.prototype.hasOwnProperty.call(opts.config, k)) this.cfg[k] = opts.config[k];

    // Limits count heap pops, not only successful work. Invalid config cannot disable the scheduler.
    ['thinkBudget', 'mailBudget'].forEach(function (name) {
      var value = this.cfg[name];
      if (!Number.isSafeInteger(value) || value < 1) throw new RangeError('Invalid ' + name);
    }, this);
    this.cap = cap;
    this.n = 0;
    this.t = 0;
    this.seq = 0;
    this.epoch = 1;
    this.rng = new Rng(opts.seed == null ? 1 : opts.seed);
    this.radioRng = radioStream(opts.seed);
    this.adapter = opts.adapter || {};
    this.tactics = null;
    this.ids = new Map();
    this.ext = new Array(cap);
    this.children = new Array(cap);
    this.orders = new Array(cap);
    this.tasks = new Array(cap);
    this.decisions = []; // recorded decisions of the inspected man (see think)
    this.inspect = -1; // who the inspector is watching: recording only, never decisions
    this.goalResults = new Array(cap); // world acceptance of the latest requested destination
    this.smokePending = new Array(cap); // request owned by a squad
    this.smokeResults = new Array(cap); // delivered result, not world truth
    this.smokeIntents = new Array(cap); // request associated with a soldier's current intent
    this.satchelIntents = new Array(cap); // {x, z}: his satchel charge there, until the world has taken it
    this.bottleIntents = new Array(cap); // {x, z}: his Blendkoerper there
    this.rifleGrenadeIntents = new Array(cap); // {x, z, fire}: his rifle grenade there (the player's: while he has it on)
    this.avoidPts = new Array(cap); // soldier -> enemy points his move keeps out of sight of (Runtime.avoid)
    // sightReact (world): per man, when each enemy he sees came into his sight { from, last, known }.
    this.sight = new Array(cap);
    // The soldier the player controls (possess), -1 none, and his grenade throw in flight to the world.
    this.player = -1;
    this.playerThrow = this.playerSmoke = this.playerBottle = null;
    this.playerSteady = false;
    this.playerFast = false; // the played man crawling fast (Run held prone, mobile.js)
    this.playerRoll = null; // the played man rolling prone: where the roll takes him now (mobile.js ?proneRoll=1)
    this.playerEvenCrawl = false; // the played man's backward prone crawl at his forward pace (mobile.js)
    this.smokeResolvedAt = new Float64Array(cap);
    this.lastDirective = new Array(cap); // sender and issue time of the last directive obeyed
    this.reports = new Array(cap);
    this.objBelief = new Array(cap);
    this.actionName = new Array(cap);
    this.objectives = new Map();

    /* Structure-of-arrays cognitive state. Hot loops touch flat typed arrays;
       variable-length payloads (orders, reports) stay sparse and small. */
    var f64 = [
      'x',
      'z',
      'heading',
      'aimHeading',
      'lookX',
      'lookZ',
      'lookUntil',
      'cornerUntil',
      'cornerX',
      'cornerZ',
      'stamina',
      'grenX',
      'grenZ',
      'grenBlowAt',
      'coverSince',
      'peekUntil',
      'stanceAt',
      'lastEnemyX',
      'lastEnemyZ',
      'lastEnemyAt',
      'heardReportAt',
      'investX',
      'investZ',
      'investAt',
      'quietSince',
      'boundFromX',
      'boundFromZ',
      'failN',
      'planAng',
      'planUntil',
      'holdUntil',
      'smokeWant',
      'avoidAng',
      'avoidUntil',
      'boundHp',
      'rallyAt',
      'hp',
      'stress',
      'ammo',
      'strength',
      'morale',
      'intentX',
      'intentZ',
      'commitUntil',
      'actionStart',
      'thinkAt',
      'lastDecay',
      'lastTrace',
      'lastSeenFriend',
      'lastHeardFriend',
      'lastOrderAt',
      // A squad: when its current assignment (objective and posture) was issued, the epoch its sitreps report.
      'assignedAt',
      'lastShotAt',
      // Physical feedback from world execution; squad bounds read this to
      // move only while their designated base of fire is actually firing.
      'lastFiredAt',
      'panicAt', // panic: when his last spell began (its shout)
      // aimSettle (world fireBody): the widest he was off his aim since last on it, and until when his rifle settles.
      'aimSwing',
      'aimSettleAt',
      // Per man (VARIETY): his reaction time and nerve, as multipliers.
      'react',
      'nerve',
      'safeX',
      'safeZ',
      'safeAt',
      'coverX',
      'coverZ',
      'coverSetAt',
      'coverHoldUntil',
      'coverHoldFor',
      'tokenRest',
      'reportAt',
      'sitrepAt',
      'contactAt',
      'answerWait',
      'boundX',
      'boundZ',
      'boundStart',
      'withdrawSeenAt',
      'leaderlessUntil',
      'grenades',
      'throwAt',
      'throwX',
      'throwZ',
      'squadGrenadeAt',
      'smokes',
      'smokeReserve', // 1: his smoke is kept for the squad's retreat (retreatSmoke)
      'smokeFire', // how many of his smokes are M15s for the enemy only (smokeCraft)
      'bottles', // the German glass smoke grenade (blendkorper)
      'blindUntil', // he breathed one in: down, seeing nothing and firing nothing until then
      'smokeAt',
      'smokeX',
      'smokeZ',
      'squadSmokeAt',
      // where suppressive fire is aimed: the believed enemy position
      'fireX',
      'fireZ',
      /* Casualty care: the friendly casualty he knows of (from the world's
         observation: seen, or heard calling), and how bad he is. */
      'casX',
      'casZ',
      'casAt',
      'casBleed',
      /* Running estimate: what his fire achieved (hits he saw land, enemies
         he saw fall), when he last saw an enemy, and the window he is
         judging. Squads use the same fields for their own window. */
      'hitsScored',
      'downsSeen',
      'shotsFired',
      'sawAt',
      'estAt',
      'estHits',
      'estShots',
      'estHp',
      'estDist',
      'estBad',
      'displacedAt',
      'culminatedAt',
      'moverAt' // when the soldier's movement owner (I.mover) took him
    ];
    var i32 = [
      'kind',
      'side',
      'role',
      'parent',
      'team',
      'alive',
      'action',
      'mover', // soldier: index of the action that owns his live move intent, -1 none (moveOwner)
      'moverTask', // his task role when that owner took him
      'move',
      'moveMode',
      'stance',
      'fire',
      'target',
      'underFire',
      'taskRole',
      'taskPosture',
      'orderPosture',
      'isolated',
      'sawWithdraw',
      'withdrawSeenAt',
      'token',
      'boundState',
      'boundTeam',
      'orderId',
      'desiredStance',
      'coverStanceTarget',
      'hasAim',
      'cornerId',
      'cornerCleared',
      'winded',
      'coverKind',
      'peekUp',
      'throw',
      'smoke',
      'grenFriendly',
      'grenRoute', // that grenade he knows only from the shout, his way crossing it (routeShout)
      'grenBurns', // it is white phosphorus: no hole keeps it off him (m15Weapon)
      'casSub', // body index of the casualty he knows of, -1 none
      'casDowned',
      'casHurt', // the casualty is on his feet with a wound to dress, not bleeding (patchUp)
      'treat', // intent: treat this casualty (index), -1 none
      'drag', // intent: drag this casualty (index), -1 none
      'dragDone', // the man he last dragged to shelter: left for the medic
      'brokeOff', // clearNerve: the building he broke off clearing, -1 none
      'estVerdict' // running estimate: 0 ok, 1 blind, 2 losing, 3 stalled, 4 losing exchange, 5 culminated
    ];
    this.f = {};
    this.i = {};
    for (var a = 0; a < f64.length; a++) this.f[f64[a]] = new Float64Array(cap);
    for (var b = 0; b < i32.length; b++) this.i[i32[b]] = new Int32Array(cap);
    for (var c = 0; c < cap; c++) {
      this.i.parent[c] = -1;
      this.i.target[c] = -1;
      this.i.taskRole[c] = -1;
      this.i.desiredStance[c] = -1;
      this.i.cornerId[c] = -1;
      this.i.cornerCleared[c] = -1;
      this.i.casSub[c] = -1;
      this.i.treat[c] = -1;
      this.i.drag[c] = -1;
      this.i.dragDone[c] = -1;
      this.i.brokeOff[c] = -1;
      this.i.mover[c] = -1;
      this.i.moverTask[c] = -1;
      this.children[c] = [];
      this.actionName[c] = 'idle';
    }

    /* Belief table: fixed slots per agent, no per-tick allocation, no growth. */
    this.tr = {
      sub: new Int32Array(cap * TRACKS),
      src: new Uint8Array(cap * TRACKS),
      x: new Float64Array(cap * TRACKS),
      z: new Float64Array(cap * TRACKS),
      vx: new Float64Array(cap * TRACKS),
      vz: new Float64Array(cap * TRACKS),
      conf: new Float64Array(cap * TRACKS),
      seen: new Float64Array(cap * TRACKS)
    };
    for (var d = 0; d < cap * TRACKS; d++) this.tr.sub[d] = VACANT;

    this.thinkHeap = new Heap();
    this.mailHeap = new Heap();
    this.traces = [];
    this.traceMax = 512;
    this.stats = {
      thinks: 0,
      switches: 0,
      messages: 0,
      delivered: 0,
      dropped: 0,
      tracksWritten: 0,
      coverQueries: 0,
      coverCandidates: 0,
      coverChecks: 0,
      coverFeatures: 0,
      coverLos: 0,
      coverClaims: 0,
      coverTruncated: 0,
      mailPops: 0,
      thinkPops: 0,
      mailDeferredSteps: 0,
      thinkDeferredSteps: 0,
      mailPeak: 0,
      byKind: [0, 0, 0],
      byAction: Object.create(null)
    };
    this.metrics = {
      firstSeenAt: null,
      firstContactAt: null,
      coverSelections: 0,
      boundsStarted: 0,
      boundsCompleted: 0,
      withdrawals: 0,
      isolations: 0,
      ordersIssued: 0,
      ordersDelivered: 0,
      forceOrders: 0,
      tasksIssued: 0,
      forceOrdersDelivered: 0,
      tasksDelivered: 0,
      orderLatencySum: 0,
      orderLatencyMax: 0,
      reports: 0,
      seenDeaths: 0,
      grenadesThrown: 0,
      grenadeKills: 0,
      smokesThrown: 0,
      treatStarts: 0,
      dragStarts: 0,
      displacements: 0,
      estimateReplans: 0,
      culminations: 0,
      panics: 0, // panic spells (each one shout)
      panicRepeats: 0, // of them, by a man who panicked within the 30 s before
      panicCover: 0, // spells that scrambled to a cover spot
      panicGround: 0 // spells with no cover in reach (or already sheltered): flat where he was
    };
    // Which echelon-specific features are on (world opts care / estimate).
    /* Every flag the tactics read, defaulted on in one place (the world sets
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
      dragFixes: true,
      cornerWait: true,
      pressOn: true,
      breakDrop: true,
      boundOnFire: true,
      wallGrenade: true,
      intention: true,
      axisLedger: false, // off by default (world opts.axisLedger; G1, #905 8056982906)
      defendObserve: false, // off by default (world opts.defendObserve; G2a, #905 8068574905)
      pullBackObserve: false, // off by default (world opts.pullBackObserve; G2b, #905 8068574905)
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
      trackBackAside: true,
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
      panic: true
    };
    this.culminated = []; // squad -> { obj, t }: the objective its attack culminated on
    this.plans = []; // force -> its committed plan (intention)
  }

  Runtime.prototype.idOf = function (extId) {
    var i = this.ids.get(extId);
    return i == null ? -1 : i;
  };

  Runtime.prototype.spawn = function (d) {
    if (this.n >= this.cap) throw new Error('Braid capacity exceeded');
    var i = this.n++;
    this.ids.set(d.id, i);
    this.ext[i] = d.id;
    var f = this.f,
      I = this.i;
    I.kind[i] = d.kind == null ? KIND.SOLDIER : d.kind;
    I.side[i] = d.side | 0;
    I.role[i] = d.role | 0;
    I.team[i] = d.team | 0;
    I.alive[i] = 1;
    I.token[i] = 0;
    I.boundTeam[i] = -1;
    f.x[i] = +d.x || 0;
    f.z[i] = +d.z || 0;
    f.heading[i] = +d.heading || 0;
    f.hp[i] = d.hp == null ? 100 : +d.hp;
    f.react[i] = d.react == null ? 1 : +d.react;
    f.nerve[i] = d.nerve == null ? 1 : +d.nerve;
    f.ammo[i] = d.ammo == null ? 8 : +d.ammo;
    f.stamina[i] = 1;
    f.grenades[i] =
      d.grenades == null
        ? I.kind[i] === KIND.SOLDIER
          ? I.role[i] === 3
            ? 3
            : I.role[i] === 1
              ? 1
              : 2
          : 0
        : +d.grenades;
    f.throwAt[i] = this.rng.range(0, 2);
    f.smokes[i] =
      d.smokes == null
        ? I.kind[i] === KIND.SOLDIER
          ? I.role[i] === 3
            ? 2
            : I.role[i] === 2
              ? 1
              : 0
          : 0
        : +d.smokes;
    f.smokeReserve[i] = d.smokeReserve ? 1 : 0;
    f.smokeFire[i] = +d.smokeFire || 0;
    f.bottles[i] = +d.bottles || 0;
    f.smokeAt[i] = this.rng.range(0, 2);
    f.strength[i] = 1;
    f.lastSeenFriend[i] = -1e9;
    f.lastHeardFriend[i] = -1e9;
    f.safeX[i] = f.x[i];
    f.safeZ[i] = f.z[i];
    f.thinkAt[i] = Infinity;
    f.lastDecay[i] = this.t;
    var p = d.parent == null ? -1 : this.idOf(d.parent);
    if (p < 0 && d.parent != null) throw new Error('Braid parent must spawn first: ' + d.parent);
    I.parent[i] = p;
    if (p >= 0) this.children[p].push(i);
    this.schedule(i, this.t + this.rng.range(0, 0.2));
    return i;
  };

  Runtime.prototype.defineObjective = function (o) {
    this.objectives.set(o.id, {
      id: o.id,
      x: +o.x,
      z: +o.z,
      r: o.r == null ? 32 : +o.r,
      owner: o.owner || 'neutral',
      priority: o.priority == null ? 1 : +o.priority,
      garrison: -1
    });
  };

  Runtime.prototype.objective = function (id) {
    return this.objectives.get(id);
  };

  /* ---- belief ---- */

  Runtime.prototype.upsertTrack = function (i, sub, x, z, vx, vz, conf, src, observedAt) {
    observedAt = observedAt == null ? this.t : Math.min(this.t, observedAt);
    var T = TRACKS,
      base = i * T,
      match = -1,
      empty = -1,
      oldest = Infinity,
      oldestSlot = -1;
    for (var k = 0; k < T; k++) {
      var j = base + k;
      if (this.tr.sub[j] === sub && sub >= 0) {
        match = j;
        break;
      }
      if (sub === ANON && this.tr.sub[j] === ANON) {
        var dx = this.tr.x[j] - x,
          dz = this.tr.z[j] - z;
        if (dx * dx + dz * dz < 400) {
          match = j;
          break;
        }
      }
      if (this.tr.sub[j] === VACANT) {
        if (empty < 0) empty = j;
      } else if (this.tr.src[j] >= src && this.tr.seen[j] < oldest) {
        /* A full table gives up only a belief of the same or weaker
           provenance (seen 0 < told 1 < heard 2), oldest first: a vague
           heard contact never evicts a sighting. */
        oldest = this.tr.seen[j];
        oldestSlot = j;
      }
    }
    var slot = match >= 0 ? match : empty >= 0 ? empty : oldestSlot;
    if (slot < 0) return false; // full of better beliefs: this one is dropped
    /* A weaker report about a man already seen does not overwrite the
       sighting's provenance or make it look newer than it is. */
    if (match >= 0 && sub >= 0 && this.tr.src[slot] < src && this.t - this.tr.seen[slot] < 2) return false;
    if (match >= 0 && observedAt < this.tr.seen[slot]) return false;
    var isNew = this.tr.sub[slot] === VACANT;
    this.tr.sub[slot] = sub;
    this.tr.src[slot] = src;
    this.tr.x[slot] = x;
    this.tr.z[slot] = z;
    this.tr.vx[slot] = vx || 0;
    this.tr.vz[slot] = vz || 0;
    this.tr.conf[slot] = clamp(conf, 0, 1);
    this.tr.seen[slot] = observedAt;
    this.stats.tracksWritten++;
    if (src === SRC.seen && sub >= 0 && conf >= 0.99 && this.metrics.firstSeenAt == null) {
      this.metrics.firstSeenAt = this.t;
      if (this.metrics.firstContactAt == null) this.metrics.firstContactAt = this.t;
    }
    return isNew;
  };

  Runtime.prototype.decayTracks = function (i) {
    var f = this.f,
      dt = this.t - f.lastDecay[i];
    if (dt <= 0) return;
    f.lastDecay[i] = this.t;
    var scale = Math.exp(-dt / this.cfg.halfLife);
    var base = i * TRACKS;
    for (var k = 0; k < TRACKS; k++) {
      var j = base + k;
      if (this.tr.sub[j] === VACANT) continue;
      this.tr.conf[j] *= scale;
      if (this.tr.conf[j] < 0.04) {
        this.tr.sub[j] = VACANT;
        this.tr.conf[j] = 0;
      }
    }
  };

  /* Best threat is a belief, never an actor. Callers get a plain snapshot. */
  Runtime.prototype.bestTrack = function (i) {
    var base = i * TRACKS,
      best = null,
      bestScore = 0;
    for (var k = 0; k < TRACKS; k++) {
      var j = base + k;
      if (this.tr.sub[j] === VACANT || this.tr.conf[j] <= 0) continue;
      var age = this.t - this.tr.seen[j];
      var x = this.tr.x[j] + this.tr.vx[j] * Math.min(age, 2);
      var z = this.tr.z[j] + this.tr.vz[j] * Math.min(age, 2);
      var d = dist(this.f.x[i], this.f.z[i], x, z);
      var s = (this.tr.conf[j] * (this.tr.src[j] === SRC.seen ? 1.2 : 1)) / (1 + d / 70);
      if (s > bestScore) {
        bestScore = s;
        best = {
          sub: this.tr.sub[j],
          x: x,
          z: z,
          vx: this.tr.vx[j],
          vz: this.tr.vz[j],
          conf: this.tr.conf[j],
          src: this.tr.src[j],
          seen: this.tr.seen[j],
          d: d
        };
      }
    }
    return best;
  };

  // The contact's tactical fix predicts motion. Only the original visual
  // fix can place a defender in a mapped work. Do not forward an actor ID.
  Runtime.prototype.sightedWork = function (i, threat) {
    if (!this.flags.strongpointEvidence || !this.workAt || threat.src !== SRC.seen || !(threat.sub >= 0))
      return null;
    for (let k = i * TRACKS; k < (i + 1) * TRACKS; k++)
      if (this.tr.src[k] === SRC.seen && this.tr.sub[k] === threat.sub && this.tr.seen[k] === threat.seen)
        return this.workAt(this.tr.x[k], this.tr.z[k]);
    return null;
  };

  Runtime.prototype.pressure = function (i) {
    var base = i * TRACKS,
      p = 0;
    for (var k = 0; k < TRACKS; k++) {
      var j = base + k;
      if (this.tr.sub[j] === VACANT) continue;
      var d = dist(this.f.x[i], this.f.z[i], this.tr.x[j], this.tr.z[j]);
      if (d < 130) p += this.tr.conf[j] * (1 - d / 130);
    }
    return clamp(p, 0, 1.5);
  };

  Runtime.prototype.isContact = function (id) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    if (i < 0 || !this.i.alive[i]) return false;
    if (this.i.underFire[i]) return true;
    var th = this.bestTrack(i);
    return !!th && th.conf > 0.2;
  };

  Runtime.prototype.explain = function (id) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    if (i < 0) return null;
    // Read only: the last recorded decision for this man, if he is inspected.
    return this.decisions[i] || null;
  };

  Runtime.prototype.beliefs = function (id) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    var out = [],
      base = i * TRACKS;
    for (var k = 0; k < TRACKS; k++) {
      var j = base + k;
      if (this.tr.sub[j] === VACANT) continue;
      out.push({
        sub: this.tr.sub[j],
        x: +this.tr.x[j].toFixed(1),
        z: +this.tr.z[j].toFixed(1),
        confidence: +this.tr.conf[j].toFixed(2),
        source: ['seen', 'told', 'heard'][this.tr.src[j]],
        age: +(this.t - this.tr.seen[j]).toFixed(1)
      });
    }
    return out;
  };

  /* ---- observations in (the world's only write path) ---- */

  Runtime.prototype.observe = function (id, o) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    if (i < 0 || !this.i.alive[i]) return;
    var f = this.f,
      I = this.i;
    f.x[i] = o.x;
    f.z[i] = o.z;
    f.heading[i] = o.heading || 0;
    f.hp[i] = o.hp;
    f.ammo[i] = o.ammo;
    if (this.flags.mutualSupport) (this.memberCheck || (this.memberCheck = []))[i] = this.t;
    if (o.stamina != null) f.stamina[i] = o.stamina;
    var fresh = false;
    /* A live grenade he has noticed near him: where it lies and when it will
       go off. A new one is news, so he thinks at once. */
    if (o.grenade) {
      var blow = this.t + o.grenade.left;
      if (
        Math.abs(blow - f.grenBlowAt[i]) > 0.3 ||
        dist(o.grenade.x, o.grenade.z, f.grenX[i], f.grenZ[i]) > 1
      )
        fresh = true;
      f.grenX[i] = o.grenade.x;
      f.grenZ[i] = o.grenade.z;
      f.grenBlowAt[i] = blow;
      I.grenFriendly[i] = o.grenade.friendly ? 1 : 0;
      I.grenRoute[i] = o.grenade.route ? 1 : 0;
      I.grenBurns[i] = o.grenade.burns ? 1 : 0;
    }
    var vis = o.visible || [];
    if (vis.length) f.sawAt[i] = this.t;
    // The nearest enemy he sees lying wounded within 25 m (finishOff), or null.
    (this.downEnemy || (this.downEnemy = []))[i] = o.downEnemy || null;
    /* A friendly casualty he knows of: seen, or heard calling for help. The
       world says which one is his to help; a new one is news. */
    if (o.casualty) {
      if (I.casSub[i] !== o.casualty.sub) fresh = true;
      I.casSub[i] = o.casualty.sub;
      I.casDowned[i] = o.casualty.downed ? 1 : 0;
      I.casHurt[i] = o.casualty.hurt ? 1 : 0;
      f.casX[i] = o.casualty.x;
      f.casZ[i] = o.casualty.z;
      f.casBleed[i] = o.casualty.bleed;
      f.casAt[i] = this.t;
    }
    for (var v = 0; v < vis.length; v++) {
      var e = vis[v];
      var isNew = this.upsertTrack(i, e.sub, e.x, e.z, e.vx || 0, e.vz || 0, 1, SRC.seen);
      if (isNew) fresh = true;
    }
    var friends = o.friends || [];
    var pullingBack = 0;
    for (var q = 0; q < friends.length; q++) {
      var fr = friends[q];
      f.lastSeenFriend[i] = this.t;
      if (fr.heard) f.lastHeardFriend[i] = this.t;
      if (fr.withdrawing) {
        var fj = this.idOf(fr.id);
        if (fj >= 0 && I.parent[fj] === I.parent[i]) pullingBack++;
      }
    }
    /* One frightened man is not a retreat. The cue is a squad pulling back:
       at least two visible squadmates withdrawing together. */
    if (pullingBack >= 2 && this.t - f.lastOrderAt[i] > 0.5) {
      if (!I.sawWithdraw[i]) fresh = true;
      I.sawWithdraw[i] = 1;
      f.withdrawSeenAt[i] = this.t;
    }
    if (fresh) this.schedule(i, this.t + this.reaction(i));
  };

  Runtime.prototype.signal = function (id, type, data) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    if (i < 0) return;
    var f = this.f,
      I = this.i;
    data = data || {};
    if (type === 'death' || type === 'incapacitated') {
      /* Dead, or down: lying wounded, out of the fight. Either way he no
         longer thinks, fights or holds a place; the world keeps his body. */
      if (!I.alive[i]) {
        // A later death ends his eligibility for recovery. He already left the fight.
        if (type === 'death' && this.actionName[i] === 'down') this.actionName[i] = 'dead';
        return;
      }
      I.alive[i] = 0;
      if (i === this.player) {
        // Down or dead, he is nobody's to control: the player picks another man.
        this.player = -1;
        this.playerThrow = this.playerSmoke = this.playerBottle = null;
      }
      I.move[i] = 0;
      I.fire[i] = 0;
      I.treat[i] = -1;
      I.drag[i] = -1;
      f.coverSetAt[i] = 0;
      this.actionName[i] = type === 'death' ? 'dead' : 'down';
      return;
    }
    if (type === 'recovered') {
      /* A man who was down has been dressed and is back on his feet: he
         thinks, fights and holds a place again. If his squad is gone
         (destroyed or merged while he lay there) he joins the nearest one
         of his side; a sergeant whose place was taken comes back as a
         rifleman. */
      if (I.alive[i] || this.actionName[i] !== 'down') return;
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
        for (var dj = 0; dj < this.n; dj++) if (I.dragDone[dj] === i) I.dragDone[dj] = -1;
      this.tasks[i] = null;
      f.coverSetAt[i] = 0;
      var p = I.parent[i];
      if (p < 0 || !I.alive[p]) {
        var best = -1,
          bd = Infinity;
        for (var s = 0; s < this.n; s++) {
          if (I.kind[s] !== KIND.SQUAD || !I.alive[s] || I.side[s] !== I.side[i]) continue;
          var d = dist(f.x[i], f.z[i], f.x[s], f.z[s]);
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        if (best >= 0) this.reparent(i, best);
      } else if (I.role[i] === 3) {
        var kids = this.children[p];
        for (var k2 = 0; k2 < kids.length; k2++)
          if (kids[k2] !== i && I.alive[kids[k2]] && I.role[kids[k2]] === 3) {
            I.role[i] = 0;
            break;
          }
      }
      // A moment to get his bearings and his rifle up. (His last think
      // time is from before he went down; it must not hold this one back.)
      f.thinkAt[i] = Infinity;
      this.schedule(i, this.t + 1.5);
      if (I.parent[i] >= 0 && I.alive[I.parent[i]]) this.schedule(I.parent[i], this.t + 0.1);
      return;
    }
    if (!I.alive[i]) return;
    if (type === 'hitConfirmed') {
      // He saw his aimed shot strike. Feedback only: no new decision.
      f.hitsScored[i]++;
      return;
    }
    if (type === 'treated') {
      // The man he was helping is patched up.
      if (I.casSub[i] === data.sub) {
        I.casSub[i] = -1;
        f.casAt[i] = 0;
      }
      return;
    }
    if (type === 'down') {
      /* A seen death (or a man seen going down) retires the track. An
         unseen one changes nothing. */
      f.downsSeen[i]++;
      var base = i * TRACKS;
      for (var k = 0; k < TRACKS; k++)
        if (this.tr.sub[base + k] === data.sub) {
          this.tr.sub[base + k] = VACANT;
          this.metrics.seenDeaths++;
        }
      return;
    }
    if (type === 'hit') {
      f.stress[i] = clamp(f.stress[i] + 0.2 / (f.nerve[i] || 1), 0, 1);
      f.lastShotAt[i] = this.t;
      I.underFire[i] = 1;
      this.schedule(i, this.t + this.reaction(i));
      return;
    }
    if (type === 'suppressed') {
      f.stress[i] = clamp(f.stress[i] + 0.09 / (f.nerve[i] || 1), 0, 1);
      f.lastShotAt[i] = this.t;
      I.underFire[i] = 1;
      /* Rounds cracking past give the direction they came from, and a
         rough range: the same estimate as a heard shot (about +-8 degrees,
         +-30%), not the shooter's position. Now that heard contacts are
         read, an exact point here would be knowledge he cannot have. */
      if (data.x != null) {
        var sx = data.x - f.x[i],
          sz = data.z - f.z[i],
          sdl = Math.sqrt(sx * sx + sz * sz) || 1,
          sang = Math.atan2(sx, sz) + this.rng.range(-0.14, 0.14),
          srd = sdl * this.rng.range(0.7, 1.3);
        this.upsertTrack(
          i,
          ANON,
          f.x[i] + Math.sin(sang) * srd,
          f.z[i] + Math.cos(sang) * srd,
          0,
          0,
          0.5,
          SRC.heard
        );
      }
      this.schedule(i, this.t + this.reaction(i) + 0.1);
      return;
    }
    if (type === 'heard') {
      f.lastHeardFriend[i] = this.t;
      return;
    }
    if (type === 'lossSeen') {
      /* lossShock: he saw a comrade fall near him, or heard him cry out (the world says how near, in amount). His
         nerve divides it, as it does a round's. */
      f.stress[i] = clamp(f.stress[i] + (+data.amount || 0) / (f.nerve[i] || 1), 0, 1);
      this.schedule(i, this.t + this.reaction(i));
      return;
    }
    if (type === 'objective') {
      /* Seeing a flag is an observation; command learns by report. */
      var p = I.parent[i];
      var news = { id: data.id, owner: data.owner };
      if (this.flags.evidenceAge) news.observedAt = this.t;
      if (p >= 0) this.send(i, p, 'objective', news, 'voice');
      return;
    }
    if (type === 'arrive') {
      this.schedule(i, this.t + 0.05);
      return;
    }
  };

  /* Gunfire and shouts are area facts. Friendly noise also counts as contact
     with a squadmate; hostile noise is an imprecise heard track. */
  Runtime.prototype.noise = function (x, z, side, range, hostileTrack) {
    for (var i = 0; i < this.n; i++) {
      if (!this.i.alive[i] || this.i.kind[i] !== KIND.SOLDIER) continue;
      if (dist(this.f.x[i], this.f.z[i], x, z) > range) continue;
      if (this.i.side[i] === side) {
        this.f.lastHeardFriend[i] = this.t;
      } else if (hostileTrack) {
        /* A heard shot is a direction and a rough distance, not a position:
           about +-8 degrees of bearing and +-30% of range, worse the farther
           it is. He knows "over there, a hundred metres or so". */
        var hx = x - this.f.x[i],
          hz = z - this.f.z[i],
          hd = Math.sqrt(hx * hx + hz * hz) || 1,
          ang = Math.atan2(hx, hz) + this.rng.range(-0.14, 0.14),
          rd = hd * this.rng.range(0.7, 1.3),
          px = this.f.x[i] + Math.sin(ang) * rd,
          pz = this.f.z[i] + Math.cos(ang) * rd;
        /* Repeated shots from about the same place refine one estimate (a
           running average) instead of each one moving it wholesale, which
           made heads snap back and forth with every round. */
        for (var k = 0, b0 = i * TRACKS; k < TRACKS; k++) {
          var j = b0 + k;
          if (this.tr.sub[j] !== ANON || this.tr.src[j] !== SRC.heard) continue;
          if (dist(this.tr.x[j], this.tr.z[j], px, pz) < Math.max(25, hd * 0.5)) {
            px = this.tr.x[j] + (px - this.tr.x[j]) * 0.3;
            pz = this.tr.z[j] + (pz - this.tr.z[j]) * 0.3;
          }
          break;
        }
        this.upsertTrack(i, ANON, px, pz, 0, 0, 0.32, SRC.heard);
        this.schedule(i, this.t + this.reaction(i) + 0.25);
      }
    }
  };

  /* ---- one message stream: orders, reports, contacts, callouts ---- */

  /* radioMan: has this end a radio? HQ always does; a squad while it has a living sergeant (role 3) on his feet; a
     man only if he is the sergeant. */
  Runtime.prototype.hasRadio = function (i) {
    var kind = this.i.kind[i];
    if (kind === KIND.FORCE) return true;
    if (kind === KIND.SOLDIER) return this.i.role[i] === 3 && !!this.i.alive[i];
    var kids = this.children[i];
    for (var k = 0; k < kids.length; k++)
      if (this.i.role[kids[k]] === 3 && this.i.alive[kids[k]]) return true;
    return false;
  };
  Runtime.prototype.send = function (from, to, kind, data, channel) {
    if (from < 0 || to < 0 || !this.i.alive[to]) return;
    var d = dist(this.f.x[from], this.f.z[from], this.f.x[to], this.f.z[to]);
    var delay, radio;
    if (channel === 'radio' && this.flags.radioMan) {
      const byKind = this.stats.radio || (this.stats.radio = Object.create(null));
      radio =
        byKind[kind] ||
        (byKind[kind] = {
          attempted: 0,
          fallback: 0,
          lost: 0,
          outOfRange: 0,
          queued: 0,
          arrived: 0,
          adopted: 0
        });
      radio.attempted++;
      if (!this.hasRadio(from) || !this.hasRadio(to)) {
        channel = 'voice';
        radio.fallback++;
        this.stats.radioless = (this.stats.radioless || 0) + 1;
      }
    }
    if (channel === 'radio') {
      // Spend the original jitter draw even on loss. Only the independent stream decides loss.
      delay = this.cfg.radioDelay + this.rng.range(0, 0.4);
      if (radio && this.radioRng.next() < this.cfg.radioLoss) {
        radio.lost++;
        this.stats.radioLost = (this.stats.radioLost || 0) + 1;
        return false;
      }
    } else if (channel === 'direct') delay = 0;
    else if (d > 90) {
      if (d > this.cfg.runnerRange) {
        this.stats.dropped++;
        if (radio) {
          radio.outOfRange++;
          return false;
        }
        return;
      }
      delay = Math.min(16, 2 + d / 12); // runner / hand signals
    } else delay = this.cfg.voiceBase + d * this.cfg.voicePerMetre + this.rng.range(0, 0.08);
    var mail = {
      at: this.t + delay,
      seq: ++this.seq,
      from: from,
      to: to,
      kind: kind,
      data: copy(data)
    };
    if (radio) {
      radio.queued++;
      mail.viaRadio = true;
    }
    this.mailHeap.push(mail);
    this.stats.messages++;
    this.stats.mailPeak = Math.max(this.stats.mailPeak, this.mailHeap.a.length);
    if (kind === 'directive') {
      this.metrics.ordersIssued++;
      // HQ remembers what it issued. A return to the same objective, or a
      // change of posture there, cannot revive reports from the earlier order.
      if (
        (this.flags.strongpointEvidence || this.flags.logisticsMobility) &&
        this.i.kind[from] === KIND.FORCE &&
        this.i.kind[to] === KIND.SQUAD &&
        this.i.parent[to] === from
      ) {
        const issued = this.workOrders || (this.workOrders = []);
        const last = issued[to];
        if (!last || last.from !== from || last.axis !== data.objectiveId || last.posture !== data.posture) {
          issued[to] = { from, axis: data.objectiveId, posture: data.posture, times: new Set() };
          const old = this.reports[from]?.[this.ext[to]];
          if (old?.works) delete old.works;
          // The force sees only the delivered acknowledgement. Revoke it
          // here on reassignment, including a change of posture in place.
          if (this.flags.logisticsMobility && old) delete old.assignmentConfirmed;
        }
        // A retry may be the first order received. Once the squad reports
        // which issue it adopted, further copies cannot begin a new epoch.
        if (!issued[to].confirmed) issued[to].times.add(data.issuedAt);
      }
      if (this.i.kind[from] === KIND.FORCE) this.metrics.forceOrders++;
      else if (this.i.kind[from] === KIND.SQUAD) this.metrics.tasksIssued++;
    }
    if (kind === 'sitrep' || kind === 'contact') this.metrics.reports++;
  };

  Runtime.prototype.broadcast = function (from, kind, data, radius) {
    var p = this.i.parent[from];
    if (p < 0) return;
    var sib = this.children[p];
    for (var k = 0; k < sib.length; k++) {
      var j = sib[k];
      if (j === from || !this.i.alive[j]) continue;
      if (dist(this.f.x[from], this.f.z[from], this.f.x[j], this.f.z[j]) <= radius)
        this.send(from, j, kind, data, 'voice');
    }
  };

  // Check the original reported leg against issued geography. A repeat
  // carries the same decision time. It cannot refresh the observation.
  function addressedProbe(rt, from, to, d) {
    const p = d.probe,
      axis = rt.objectives.get(p.axis);
    if (
      !axis ||
      p.squad !== rt.ext[to] ||
      !Number.isFinite(p.at) ||
      p.id !== rt.ext[from] + '/' + rt.epoch + '/' + p.at ||
      !Number.isFinite(p.observedAt) ||
      p.observedAt < 0 ||
      p.observedAt > p.at ||
      p.at - p.observedAt > 15 ||
      !Number.isFinite(p.fromX) ||
      !Number.isFinite(p.fromZ)
    )
      return false;
    const dx = axis.x - p.fromX,
      dz = axis.z - p.fromZ,
      range = Math.hypot(dx, dz);
    return (
      range > 35 + axis.r + d.r &&
      dist(d.x, d.z, p.fromX + (35 * dx) / range, p.fromZ + (35 * dz) / range) <= 1e-6
    );
  }

  Runtime.prototype.liveProbeTask = function (squad, task) {
    const local = this.probeStatus?.[squad];
    return (
      !!local &&
      this.orders[squad]?.probe?.id === task.probeId &&
      local.id === task.probeId &&
      local.epoch === this.epoch &&
      task.probeUntil === local.until &&
      task.x === local.x &&
      task.z === local.z &&
      this.t < local.until &&
      (local.status === 'accepted' || local.status === 'departed')
    );
  };

  // Only the actual radio delivery updates what HQ knows. An acknowledgment
  // can arrive after the probe ended, but can never restart it or issue orders.
  Runtime.prototype.acceptProbeReturn = function (force, squad, d) {
    const ack = d.probe,
      record = this.plans?.[force]?.probes?.find(p => p.id === ack.id);
    const leg = record?.members.find(m => m.squad === squad);
    if (
      !leg ||
      ack.epoch !== this.epoch ||
      ack.at !== record.at ||
      ack.axis !== record.axis ||
      ack.until !== record.until ||
      ack.x !== leg.x ||
      ack.z !== leg.z ||
      ack.r !== leg.r ||
      !['received', 'accepted', 'departed', 'refused', 'halted', 'arrived', 'expired', 'withdrawn'].includes(
        ack.status
      )
    )
      return;
    const times = [ack.at, ack.receivedAt];
    if (ack.acceptedAt != null) times.push(ack.acceptedAt);
    if (ack.departedAt != null) times.push(ack.departedAt);
    times.push(ack.observedAt, d.sentAt);
    if (
      times.some((v, i) => !Number.isFinite(v) || (i > 0 && v < times[i - 1])) ||
      (this.flags.openingCommitment && ack.departedAt != null && ack.departedAt <= ack.acceptedAt) ||
      ack.receivedAt >= record.until ||
      ack.acceptedAt >= record.until ||
      ack.departedAt >= record.until ||
      (ack.status === 'expired' ? ack.observedAt < record.until : ack.observedAt >= record.until) ||
      (['departed', 'arrived', 'halted'].includes(ack.status) && ack.departedAt == null) ||
      ((ack.departedAt != null || ack.status === 'accepted') && ack.acceptedAt == null) ||
      (ack.departedAt != null && ['accepted', 'received', 'refused'].includes(ack.status))
    )
      return;
    const old = leg.reply;
    if (
      old &&
      (old.observedAt > ack.observedAt ||
        old.receivedAt !== ack.receivedAt ||
        (old.acceptedAt != null && old.acceptedAt !== ack.acceptedAt) ||
        (old.departedAt != null && old.departedAt !== ack.departedAt) ||
        !['received', 'accepted', 'departed'].includes(old.status) ||
        old.status === ack.status)
    )
      return;
    leg.reply = { ...copy(ack), sentAt: d.sentAt, deliveredAt: this.t };
    (leg.returns || (leg.returns = [])).push(leg.reply);
  };

  // G5a. Soldier and squad use the normal delayed channels. The observation
  // clock survives both hops. No inference from the projected contact fix.
  function mappedWork(rt, w) {
    if (!w || w.epoch !== rt.epoch) return false;
    const site = rt.workAt(w.x, w.z);
    return !!site && site.site === w.site && site.axis === w.axis && site.kind === w.kind;
  }
  function orderedClocks(...times) {
    return times.every((t, i) => Number.isFinite(t) && t >= (i ? times[i - 1] : 0));
  }
  function hearWork(rt, from, to, d) {
    const I = rt.i,
      w = d.work,
      assignedAt = rt.f.assignedAt[to];
    if (
      I.kind[from] !== KIND.SOLDIER ||
      I.kind[to] !== KIND.SQUAD ||
      I.parent[from] !== to ||
      I.side[from] !== I.side[to] ||
      !Number.isSafeInteger(d.sub) ||
      d.sub < 0 ||
      !mappedWork(rt, w) ||
      w.axis !== rt.orders[to]?.objectiveId ||
      !orderedClocks(assignedAt, d.observedAt, d.sentAt, rt.t) ||
      rt.t - d.observedAt > 15
    )
      return;
    const inbox = rt.workSightings || (rt.workSightings = []);
    const rows = inbox[to] || (inbox[to] = new Map());
    const old = rows.get(w.site);
    if (!old || old.observedAt < d.observedAt)
      rows.set(w.site, {
        ...w,
        source: rt.ext[to],
        assignedAt,
        observedAt: d.observedAt,
        sentAt: d.sentAt,
        heardAt: rt.t
      });
  }
  function receiveWorks(rt, from, to, d, kept) {
    const I = rt.i,
      issued = rt.workOrders?.[from];
    if (
      I.kind[from] !== KIND.SQUAD ||
      I.kind[to] !== KIND.FORCE ||
      I.parent[from] !== to ||
      I.side[from] !== I.side[to] ||
      d.probeEpoch !== rt.epoch ||
      !issued ||
      issued.from !== to ||
      issued.axis !== d.order ||
      issued.posture !== d.posture ||
      !issued.times.has(d.assignedAt) ||
      !orderedClocks(d.assignedAt, d.sentAt, rt.t)
    )
      return;
    if (!issued.confirmed) {
      issued.times.clear();
      issued.times.add(d.assignedAt);
      issued.confirmed = true;
    }
    // G7c requires this particular delivery to match the current epoch and order.
    if (rt.flags.logisticsMobility) kept.assignmentConfirmed = true;
    if (!rt.flags.strongpointEvidence || !Array.isArray(d.works)) return;
    const rows = [];
    for (const w of d.works) {
      if (
        !mappedWork(rt, w) ||
        w.source !== rt.ext[from] ||
        w.axis !== d.order ||
        w.assignedAt !== d.assignedAt ||
        !orderedClocks(w.assignedAt, w.observedAt, w.sentAt, w.heardAt, d.sentAt, rt.t) ||
        rt.t - w.observedAt > 15
      )
        continue;
      rows.push({
        site: w.site,
        ...(rt.flags.strongpointShelter ? { point: { x: w.x, z: w.z } } : {}),
        kind: w.kind,
        axis: w.axis,
        source: w.source,
        assignedAt: w.assignedAt,
        observedAt: w.observedAt,
        sentAt: w.sentAt,
        heardAt: w.heardAt,
        reportedAt: d.sentAt,
        receivedAt: rt.t
      });
    }
    if (rows.length) kept.works = rows;
  }

  Runtime.prototype.deliver = function (m) {
    var to = m.to;
    if (!this.i.alive[to]) {
      this.stats.dropped++;
      return;
    }
    const radio = m.viaRadio && this.stats.radio[m.kind];
    if (radio) radio.arrived++;
    var f = this.f,
      I = this.i,
      d = m.data || {};
    if (m.kind === 'directive') {
      /* Authority and order: only his current commander's directives count
         (a reassigned man ignores his old squad's orders still on the way),
         and never one issued before the last he obeyed (voice and runner
         delays can reorder them). */
      if (I.parent[to] !== m.from) {
        this.stats.staleDirectives = (this.stats.staleDirectives || 0) + 1;
        return;
      }
      // Reject obsolete screen tasks before counting delivery or advancing
      // the sequence watermark of this soldier's current task.
      if (this.flags.mutualSupport && (d.rearDash || d.rearUntil != null)) {
        const active = this.rearScreen?.[m.from];
        if (
          !active ||
          (d.rearDash
            ? this.t >= d.rearDash.until || active.request !== d.rearDash.request || active.phase !== 'dash'
            : this.t >= d.rearUntil || active.request !== d.smokeReq || active.phase !== 'wait')
        ) {
          this.stats.staleDirectives = (this.stats.staleDirectives || 0) + 1;
          return;
        }
      }
      if (
        this.flags.boundedProbe &&
        ((this.flags.openingCommitment &&
          (d.probeId || d.probeWatch) &&
          this.tasks[to]?.roleCode === (this.tactics?.TASK?.withdraw ?? 4)) ||
          (this.flags.openingCommitment && d.mission === 'boundedProbe' && !d.probe) ||
          (d.probeWatch && (this.orders[m.from]?.probe?.id !== d.probeWatch || !(d.probeUntil > this.t))) ||
          (d.probeId && (I.kind[to] !== KIND.SOLDIER || !this.liveProbeTask(m.from, d))) ||
          (d.probe &&
            (I.kind[to] !== KIND.SQUAD ||
              I.kind[m.from] !== KIND.FORCE ||
              d.mission !== 'boundedProbe' ||
              d.probe.epoch !== this.epoch ||
              !Number.isFinite(d.issuedAt) ||
              d.issuedAt > this.t ||
              !(d.probe.at <= d.issuedAt) ||
              !(this.t < d.expiresAt) ||
              d.expiresAt !== d.probe.at + 60 ||
              d.objectiveId !== null ||
              d.posture !== 'defend' ||
              !d.observe ||
              !this.objectives.has(d.probe.axis) ||
              !Number.isFinite(d.x) ||
              !Number.isFinite(d.z) ||
              d.r !== 5 ||
              (this.flags.openingCommitment && !addressedProbe(this, m.from, to, d)))))
      ) {
        this.stats.staleDirectives = (this.stats.staleDirectives || 0) + 1;
        return;
      }
      if (this.flags.coordinatedAssault && d.wave) {
        const w = d.wave;
        if (
          I.kind[to] !== KIND.SQUAD ||
          I.kind[m.from] !== KIND.FORCE ||
          w.squad !== this.ext[to] ||
          w.axis !== d.objectiveId ||
          !this.objectives.has(w.axis) ||
          d.posture !== 'assault' ||
          ![w.at, w.x, w.z, w.r, d.issuedAt].every(Number.isFinite) ||
          !(w.r > 0 && w.at >= 0 && w.at <= d.issuedAt && d.issuedAt <= this.t) ||
          (w.step !== null && !(Number.isFinite(w.step) && w.step > w.at)) ||
          typeof w.watch !== 'boolean' ||
          typeof w.stopped !== 'boolean'
        ) {
          this.stats.staleDirectives = (this.stats.staleDirectives || 0) + 1;
          return;
        }
      }
      if (this.flags.coordinatedAssault && d.waveAt != null) {
        const w = this.orders[m.from]?.wave;
        if (
          !w ||
          w.at !== d.waveAt ||
          w.step !== d.waveStep ||
          !!this.waveStatus?.[m.from]?.halted !== d.waveHalt ||
          I.isolated[to] ||
          I.sawWithdraw[to]
        ) {
          this.stats.staleDirectives = (this.stats.staleDirectives || 0) + 1;
          return;
        }
      }
      var lastD = this.lastDirective[to];
      if (
        lastD &&
        lastD.from === m.from &&
        d.issuedAt != null &&
        lastD.issuedAt != null &&
        d.issuedAt < lastD.issuedAt
      ) {
        this.stats.staleDirectives = (this.stats.staleDirectives || 0) + 1;
        return;
      }
      this.lastDirective[to] = { from: m.from, issuedAt: d.issuedAt };
      this.metrics.ordersDelivered++;
      if (I.kind[m.from] === KIND.FORCE) this.metrics.forceOrdersDelivered++;
      else if (I.kind[m.from] === KIND.SQUAD) this.metrics.tasksDelivered++;
      if (d.issuedAt != null) {
        var latency = this.t - d.issuedAt;
        this.metrics.orderLatencySum += latency;
        if (latency > this.metrics.orderLatencyMax) this.metrics.orderLatencyMax = latency;
      }
      if (I.kind[to] === KIND.SQUAD) {
        var prevOrder = this.orders[to];
        if (!prevOrder || prevOrder.objectiveId !== d.objectiveId || prevOrder.posture !== d.posture) {
          f.assignedAt[to] = d.issuedAt != null ? d.issuedAt : this.t;
          if (this.flags.strongpointEvidence && this.workSightings) this.workSightings[to] = null;
        }
        if (this.flags.mutualSupport && this.rearScreen?.[to]) {
          const s = this.rearScreen[to];
          // A helper can drop out while a squad's own grenade is in flight.
          // Preserve only the physical request, never the old acknowledgment.
          const sameWithdrawal =
            prevOrder?.mission === 'pullBackObserve' &&
            d.mission === prevOrder.mission &&
            prevOrder.reactionKind === 'rendezvous' &&
            d.reactionKind === prevOrder.reactionKind &&
            d.posture === prevOrder.posture &&
            d.objectiveId === prevOrder.objectiveId &&
            d.x === prevOrder.x &&
            d.z === prevOrder.z &&
            d.r === prevOrder.r &&
            d.expiresAt === s.until &&
            s.until > this.t &&
            prevOrder.reactionAt === s.at;
          const partnerChange =
            sameWithdrawal &&
            prevOrder.reactionPartner !== d.reactionPartner &&
            d.reactionAt > s.at &&
            d.reactionAt <= this.t;
          if (partnerChange) s.at = d.reactionAt;
          else if (
            !sameWithdrawal ||
            s.at !== d.reactionAt ||
            prevOrder.reactionPartner !== d.reactionPartner
          ) {
            if (this.smokePending[to] === s.request) this.smokePending[to] = null;
            this.rearScreen[to] = null;
          }
        }
        if (this.flags.boundedProbe && d.probe) {
          const records = this.probeStatus || (this.probeStatus = []);
          if (records[to]?.id !== d.probe.id)
            records[to] = {
              ...d.probe,
              x: d.x,
              z: d.z,
              r: d.r,
              until: d.expiresAt,
              receivedAt: this.t,
              observedAt: this.t,
              status: 'received'
            };
        }
        this.orders[to] = d;
        if (radio) radio.adopted++;
        I.orderPosture[to] = d.posture === 'defend' ? 1 : 0;
        f.lastOrderAt[to] = this.t;
      } else {
        /* stayHere: a task to stay where he is (here) is his place when it reaches him. Sent by runner it
           can arrive 12 s late; the place he stood when it was sent pulled him back 15 m. */
        if (d.here) {
          d.x = f.x[to];
          d.z = f.z[to];
        }
        this.tasks[to] = d;
        I.taskRole[to] = d.roleCode == null ? 0 : d.roleCode;
        I.taskPosture[to] = d.posture === 'defend' ? 1 : 0;
        // Observation is voluntary. Keep the isolation and withdrawal cues
        // and do not suppress the next half-second of withdrawal sightings.
        const observing =
          (this.flags.coordinatedAssault && d.waveAt != null) ||
          (this.flags.openingCommitment && (d.probeId || d.probeWatch));
        if (!observing) f.lastOrderAt[to] = this.t;
        if (d.rallyX != null) {
          f.safeX[to] = d.rallyX;
          f.safeZ[to] = d.rallyZ;
        }
        if (!observing && d.posture !== 'withdraw') {
          I.isolated[to] = 0;
          I.sawWithdraw[to] = 0;
        }
      }
      this.schedule(to, this.t + this.reaction(to));
    } else if (m.kind === 'peer-support') {
      // Local information only. Never install an order, copy an HQ belief or
      // create an arrival receipt. The radio net remains reserved for HQ.
      var from = m.from;
      if (
        !this.flags.mutualSupport ||
        from === to ||
        !I.alive[from] ||
        I.kind[from] !== KIND.SQUAD ||
        I.kind[to] !== KIND.SQUAD ||
        I.parent[from] < 0 ||
        I.parent[to] !== I.parent[from] ||
        I.side[to] !== I.side[from] ||
        d.epoch !== this.epoch ||
        d.hq !== I.parent[to] ||
        ![d.at, d.sentAt, d.until, d.x, d.z, d.r].every(Number.isFinite) ||
        !Number.isFinite(d.observedAt) ||
        d.observedAt < d.at ||
        d.observedAt > d.sentAt ||
        this.t - d.observedAt > 6 ||
        d.at < 0 ||
        d.at > d.sentAt ||
        d.sentAt > this.t ||
        this.t - d.sentAt > 6 ||
        this.t >= d.until ||
        d.sentAt < f.assignedAt[to] ||
        d.sentAt < f.assignedAt[from] ||
        !['accepted', 'arrived', 'refused', 'late', 'expired'].includes(d.status) ||
        (d.contact &&
          (![d.contact.x, d.contact.z, d.contact.seen, d.contact.conf].every(Number.isFinite) ||
            d.contact.seen > d.sentAt ||
            d.contact.seen < 0 ||
            this.t - d.contact.seen > 6))
      )
        return;
      var inboxes = this.peerReports || (this.peerReports = []),
        inbox = inboxes[to] || (inboxes[to] = []);
      if (inbox[from] && inbox[from].sentAt >= d.sentAt) return;
      inbox[from] = d;
      this.trace(to, 'mutual', 'heard ' + this.ext[from] + ' ' + d.kind + ' ' + d.status);
    } else if (m.kind === 'armor-notice') {
      // A single timestamp. No vehicle identity, position or access to the opposing roster.
      if (
        !this.flags.vehicleDemand ||
        I.kind[to] !== KIND.SQUAD ||
        I.kind[m.from] !== KIND.SOLDIER ||
        I.parent[m.from] !== to ||
        I.side[m.from] !== I.side[to] ||
        d.epoch !== this.epoch ||
        !Number.isFinite(d.at) ||
        d.at < 0 ||
        d.at > this.t
      )
        return;
      const notes = (this.armorNotices ??= []);
      notes[to] = Math.max(notes[to] ?? -1, d.at);
    } else if (m.kind === 'smoke-result') {
      // Results obey the same authority and latency as other reports. A
      // late result from a former squad member or earlier request is inert.
      if (I.kind[to] !== KIND.SQUAD || I.parent[m.from] !== to || this.smokePending[to] !== d.request) return;
      var prior = this.smokeResults[to];
      if (prior && prior.status === 'landed') return;
      if (d.status === 'landed' && Number.isFinite(d.readyAt)) {
        this.smokeResults[to] = {
          request: d.request,
          status: 'landed',
          readyAt: d.readyAt,
          expiresAt: d.expiresAt,
          x: d.x,
          z: d.z,
          from: m.from
        };
      } else if (d.status === 'rejected') {
        this.smokeResults[to] = { request: d.request, status: 'rejected', reason: d.reason, from: m.from };
      } else return;
      this.schedule(to, this.t + 0.1);
    } else if (m.kind === 'contact') {
      if (this.flags.strongpointEvidence && d.work) hearWork(this, m.from, to, d);
      var fresh = this.upsertTrack(
        to,
        d.sub,
        d.x,
        d.z,
        d.vx || 0,
        d.vz || 0,
        (d.conf == null ? 0.7 : d.conf) *
          0.9 *
          Math.exp(-Math.max(0, this.t - (d.sentAt == null ? this.t : d.sentAt)) / this.cfg.halfLife),
        SRC.told,
        d.observedAt
      );
      if (fresh) this.schedule(to, this.t + this.reaction(to));
    } else if (m.kind === 'sitrep') {
      if (!this.reports[to]) this.reports[to] = Object.create(null);
      const prior = this.flags.openingCommitment && this.reports[to][this.ext[m.from]];
      const kept = {
        t: this.t,
        x: d.x,
        z: d.z,
        strength: d.strength,
        stress: d.stress,
        contact: d.contact || null,
        objective: d.objective || null,
        status: d.status || null,
        culminated: d.culminated || null,
        // When the squad sent it, and the assignment it was carrying out then (its objective, issued when). A report
        // that does not say when it was sent has no source time: of unknown age, it is never fresh evidence.
        src: d.sentAt != null ? d.sentAt : null,
        order: d.order !== undefined ? d.order : null,
        assignedAt: d.assignedAt != null ? d.assignedAt : null
      };
      // cohesionReports (G6 live): the sergeant's poll, as he sent it.
      if (this.flags.cohesionReports) kept.cohesion = d.cohesion || null;
      /* axisLedger (G1): the posture of that assignment, the share of its men on a truck, and the size its
         strength is a share of (#905 8075051630), when it says them. */
      // Jitter can reorder status reports. Keep the entire freshest fix,
      // while still delivering delayed terrain facts and probe replies.
      if (
        !prior ||
        !Number.isFinite(prior.src) ||
        !(0 <= prior.src && prior.src <= prior.t && prior.t <= this.t) ||
        (Number.isFinite(d.sentAt) && prior.src <= d.sentAt && d.sentAt <= this.t)
      )
        this.reports[to][this.ext[m.from]] = kept;
      if (
        (this.flags.strongpointEvidence || this.flags.logisticsMobility) &&
        this.reports[to][this.ext[m.from]] === kept
      )
        receiveWorks(this, m.from, to, d, kept);
      if (d.posture !== undefined) kept.posture = d.posture;
      if (d.transit !== undefined) kept.transit = d.transit;
      if (d.size !== undefined) kept.size = d.size;
      if (
        this.flags.vehicleDemand &&
        d.armorEpoch === this.epoch &&
        I.kind[to] === KIND.FORCE &&
        I.kind[m.from] === KIND.SQUAD &&
        I.parent[m.from] === to &&
        I.side[m.from] === I.side[to] &&
        Number.isFinite(d.armorAt) &&
        d.armorAt >= 0 &&
        d.armorAt <= d.sentAt &&
        d.sentAt <= this.t
      )
        kept.armorAt = d.armorAt;
      if (
        this.flags.coordinatedAssault &&
        d.wave &&
        I.kind[m.from] === KIND.SQUAD &&
        I.parent[m.from] === to &&
        d.wave.squad === this.ext[m.from] &&
        d.wave.axis === d.order &&
        Number.isFinite(d.wave.at) &&
        d.wave.at >= 0 &&
        d.wave.at <= d.sentAt &&
        d.sentAt <= this.t
      )
        kept.wave = { ...d.wave };
      if (
        this.flags.reactionConfidence &&
        I.kind[m.from] === KIND.SQUAD &&
        I.parent[m.from] === to &&
        d.reaction &&
        (!this.flags.logisticsRelief ||
          !d.reaction.partner ||
          (d.probeEpoch === this.epoch && I.side[m.from] === I.side[to])) &&
        Number.isFinite(d.reaction.at) &&
        Number.isFinite(d.reaction.observedAt) &&
        Number.isFinite(d.sentAt) &&
        d.reaction.at <= d.reaction.observedAt &&
        d.reaction.observedAt <= d.sentAt &&
        d.sentAt <= this.t &&
        ['accepted', 'arrived', 'refused', 'late', 'expired'].includes(d.reaction.status) &&
        (!this.flags.jointRendezvous ||
          (d.reaction.area &&
            ['x', 'z', 'r', 'until'].every(k => Number.isFinite(d.reaction.area[k])) &&
            d.reaction.area.r > 0 &&
            d.reaction.at < d.reaction.area.until))
      )
        kept.reaction = copy(d.reaction);
      if (
        this.flags.boundedProbe &&
        I.kind[to] === KIND.FORCE &&
        I.kind[m.from] === KIND.SQUAD &&
        I.parent[m.from] === to &&
        I.side[m.from] === I.side[to] &&
        d.probeEpoch === this.epoch &&
        Number.isFinite(d.sentAt) &&
        d.sentAt >= 0 &&
        d.sentAt <= this.t &&
        this.t - d.sentAt <= 30
      ) {
        if (Array.isArray(d.probeLegs)) kept.probeLegs = d.probeLegs.map(copy);
        if (d.probe) this.acceptProbeReturn(to, this.ext[m.from], d);
      }
      // Keep received geography across routine replacements of the squad fix.
      // Stamp delivery here, never at the sender. A new sitrep cannot renew a trip.
      if (
        this.flags.terrainIntel &&
        Array.isArray(d.ground) &&
        Number.isFinite(d.sentAt) &&
        d.sentAt <= this.t
      ) {
        var ground = this.reports.ground || (this.reports.ground = []);
        var rows = (ground[to] || []).filter(function (row) {
          return this.t - row.observedAt <= 30;
        }, this);
        for (var g = 0; g < d.ground.length; g++) {
          var fact = d.ground[g];
          if (
            !fact ||
            !Number.isFinite(fact.observedAt) ||
            fact.observedAt < 0 ||
            fact.observedAt > d.sentAt ||
            this.t - fact.observedAt > 30
          )
            continue;
          if (
            this.flags.assemblyIntel &&
            typeof fact.approach === 'string' &&
            fact.approach.startsWith('@')
          ) {
            // Bind the new geography to an actual reporting squad and
            // its own soldier. No world positions or current enemy reads.
            const id = typeof fact.source === 'string' ? this.idOf(fact.source) : -1;
            if (
              fact.assemblyEpoch !== this.epoch ||
              I.kind[to] !== KIND.FORCE ||
              I.kind[m.from] !== KIND.SQUAD ||
              I.parent[m.from] !== to ||
              id < 0 ||
              I.kind[id] !== KIND.SOLDIER ||
              I.parent[id] !== m.from ||
              I.side[id] !== I.side[to] ||
              I.side[m.from] !== I.side[to] ||
              fact.mobility !== 'foot' ||
              fact.direction !== 'inbound' ||
              !this.objectives.has(fact.axis) ||
              !this.assemblyAreas?.[to]?.some(a => a.id === fact.approach && a.side === fact.side)
            )
              continue;
          }
          var trip = copy(fact);
          trip.receivedAt = this.t;
          rows.push(trip);
        }
        ground[to] = rows;
      }
      this.schedule(to, this.t + 0.1);
    } else if (m.kind === 'objective') {
      if (I.kind[to] === KIND.SQUAD) {
        var p = I.parent[to];
        if (p >= 0) this.send(to, p, 'objective', d, 'radio');
      } else {
        if (!this.objBelief[to]) this.objBelief[to] = Object.create(null);
        var observed = this.flags.evidenceAge ? d.observedAt : this.t;
        var previous = this.objBelief[to][d.id];
        if (
          this.flags.evidenceAge &&
          (!Number.isFinite(observed) ||
            observed < 0 ||
            observed > this.t ||
            this.t - observed > 30 ||
            (previous && previous.t > observed))
        )
          return;
        this.objBelief[to][d.id] = { owner: d.owner, t: observed };
        var o = this.objectives.get(d.id);
        if (o && d.owner === (I.side[to] === 0 ? 'us' : 'ge')) {
          /* The reporter's squad is the provisional garrison, not a free pass
             to abandon the point on the same tick it was taken. */
          o.garrison = I.parent[m.from];
        }
        this.schedule(to, this.t + 0.1);
      }
    } else if (m.kind === 'callout') {
      f.lastHeardFriend[to] = this.t;
      this.send(to, m.from, 'answer', {}, 'direct');
    } else if (m.kind === 'answer') {
      f.lastHeardFriend[to] = this.t;
      I.isolated[to] = 0;
      f.answerWait[to] = 0;
      this.schedule(to, this.t + 0.05);
    }
    this.stats.delivered++;
  };

  /* ---- scheduling ---- */

  Runtime.prototype.reaction = function (i) {
    return (
      this.cfg.reaction * (this.f.react[i] || 1) * (1 + this.f.stress[i] * 1.4) + this.rng.range(0, 0.08)
    );
  };

  Runtime.prototype.schedule = function (i, at) {
    if (i < 0 || !this.i.alive[i]) return;
    if (at < this.f.thinkAt[i]) {
      this.f.thinkAt[i] = at;
      this.thinkHeap.push({ at: at, seq: ++this.seq, id: i });
    }
  };

  /* squadReports (world.js): whether a man's squad knows he is down or dead. The world says so when a squadmate
     sees him fall or comes upon him; until then the squad still counts him. */
  Runtime.prototype.lossKnown = function (i, known) {
    if (!this.knownLoss) this.knownLoss = new Uint8Array(this.i.kind.length);
    this.knownLoss[i] = known ? 1 : 0;
  };
  Runtime.prototype.syncGroup = function (i) {
    if (this.i.kind[i] === KIND.SOLDIER) return;
    var kids = this.children[i],
      total = 0,
      living = 0,
      present = 0,
      sx = 0,
      sz = 0,
      stress = 0,
      reports = !!this.flags.squadReports;
    if (reports && !this.knownStress) {
      this.knownStress = new Float64Array(this.i.kind.length).fill(-1);
      if (!this.knownLoss) this.knownLoss = new Uint8Array(this.i.kind.length);
    }
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      total++;
      var man = reports && this.i.kind[j] === KIND.SOLDIER;
      if (!this.i.alive[j]) {
        // squadReports: a man lost where no squadmate saw it still counts, as the squad last knew him.
        if (man && !this.knownLoss[j]) {
          living++;
          stress += this.knownStress[j] >= 0 ? this.knownStress[j] : 0;
        }
        continue;
      }
      if (this.i.kind[j] !== KIND.SOLDIER) this.syncGroup(j);
      living++;
      present++;
      sx += this.f.x[j];
      sz += this.f.z[j];
      if (man) {
        // His stress as the squad knows it: read while he is in touch with a squadmate, else the last it knew.
        if (
          this.knownStress[j] < 0 ||
          this.t - Math.max(this.f.lastSeenFriend[j], this.f.lastHeardFriend[j]) < 3
        )
          this.knownStress[j] = this.f.stress[j];
        stress += this.knownStress[j];
      } else stress += this.f.stress[j];
    }
    if (present) {
      this.f.x[i] = sx / present;
      this.f.z[i] = sz / present;
    }
    if (living) this.f.morale[i] = stress / living;
    else this.f.morale[i] = 1;
    this.f.strength[i] = total ? living / total : 0;
  };

  Runtime.prototype.step = function (t) {
    this.t = t;
    var m,
      mailBudget = this.cfg.mailBudget;
    while (mailBudget > 0 && this.mailHeap.a.length && (m = this.mailHeap.peek()).at <= t + 1e-9) {
      mailBudget--;
      this.stats.mailPops++;
      this.deliver(this.mailHeap.pop());
    }
    if (this.mailHeap.a.length && this.mailHeap.peek().at <= t + 1e-9) this.stats.mailDeferredSteps++;
    var budget = this.cfg.thinkBudget;
    while (budget > 0 && this.thinkHeap.a.length) {
      var e = this.thinkHeap.peek();
      if (e.at > t + 1e-9) break;
      this.thinkHeap.pop();
      budget--;
      this.stats.thinkPops++;
      if (!this.i.alive[e.id] || Math.abs(this.f.thinkAt[e.id] - e.at) > 1e-9) continue;
      this.think(e.id);
    }
    if (this.thinkHeap.a.length && this.thinkHeap.peek().at <= t + 1e-9) this.stats.thinkDeferredSteps++;
  };

  /* ---- the one cognitive loop ---- */

  /* owner (moveOwner): the tier of the action that owns this soldier's
     live move, or -1. While it is eligible, only an action of a strictly
     higher tier (a lower number) can take him from it; if it is not, the
     choice is the usual one. Both come from the same single evaluation. */
  Runtime.prototype.choose = function (table, c, current, rows, owner) {
    var best = -1,
      bestScore = -Infinity,
      kept = -1,
      keptScore = -Infinity,
      ownerOk = false,
      leased = owner != null && owner >= 0;
    for (var k = 0; k < table.length; k++) {
      var a = table[k];
      if (a.when && !a.when(c)) {
        if (rows) rows.push({ id: a.id, eligible: false, score: 0, current: k === current, min: a.min || 0 });
        continue;
      }
      var s = a.score ? a.score(c) : 0;
      if (k === current) s += this.cfg.hysteresis;
      if (rows)
        rows.push({
          id: a.id,
          eligible: true,
          score: +s.toFixed(3),
          current: k === current,
          min: a.min || 0
        });
      if (s > bestScore) {
        bestScore = s;
        best = k;
      }
      if (leased) {
        if (k === current) ownerOk = true;
        if ((k === current || moveTier(a) < owner) && s > keptScore) {
          keptScore = s;
          kept = k;
        }
      }
    }
    if (leased && ownerOk) return kept;
    return best < 0 ? 0 : best;
  };

  Runtime.prototype.trace = function (i, action, why, score) {
    var r = {
      t: +this.t.toFixed(2),
      id: this.ext[i],
      kind: ['soldier', 'squad', 'force'][this.i.kind[i]],
      action: action,
      why: why || null,
      score: score == null ? null : +score.toFixed(3),
      x: +this.f.x[i].toFixed(1),
      z: +this.f.z[i].toFixed(1)
    };
    this.traces.push(r);
    if (this.traces.length > this.traceMax) this.traces.shift();
    this.f.lastTrace[i] = this.t;
    this.stats.byAction[action] = (this.stats.byAction[action] || 0) + 1;
    return r;
  };

  /* A survivor joins another squad: the remnant of a destroyed squad reports
     to the nearest squad leader rather than sitting at a rally point for the
     rest of the battle. He takes the team with fewer men, gives up any
     sergeant's role and his old task, and takes the new squad's rally. */
  Runtime.prototype.reparent = function (j, p) {
    var I = this.i,
      f = this.f,
      old = I.parent[j];
    if (old === p || p < 0) return;
    if (old >= 0) {
      var ok = this.children[old],
        at = ok.indexOf(j);
      if (at >= 0) ok.splice(at, 1);
    }
    var kids = this.children[p],
      t0 = 0,
      t1 = 0,
      hasSgt = false;
    for (var k = 0; k < kids.length; k++) {
      var m = kids[k];
      if (!I.alive[m]) continue;
      if (I.team[m]) t1++;
      else t0++;
      if (I.role[m] === 3) hasSgt = true;
    }
    kids.push(j);
    I.parent[j] = p;
    if (this.adapter.squadChanged) this.adapter.squadChanged(this.ext[j], this.ext[p]);
    I.team[j] = t0 <= t1 ? 0 : 1;
    if (I.role[j] === 3 && hasSgt) I.role[j] = 0;
    this.tasks[j] = null;
    this.lastDirective[j] = null;
    this.smokeIntents[j] = null;
    I.smoke[j] = 0;
    I.isolated[j] = 0;
    I.sawWithdraw[j] = 0;
    f.safeX[j] = f.safeX[p];
    f.safeZ[j] = f.safeZ[p];
    f.coverSetAt[j] = 0;
    this.schedule(j, this.t + 0.1);
    this.schedule(p, this.t + 0.1);
  };

  Runtime.prototype.ensureLeader = function (i) {
    var kids = this.children[i],
      first = -1;
    for (var k = 0; k < kids.length; k++) {
      var j = kids[k];
      if (!this.i.alive[j]) continue;
      if (first < 0) first = j;
      if (this.i.role[j] === 3) {
        this.f.leaderlessUntil[i] = 0;
        return true;
      }
    }
    if (first < 0) {
      this.i.alive[i] = 0;
      this.actionName[i] = 'destroyed';
      return false;
    }
    if (!this.f.leaderlessUntil[i]) {
      this.f.leaderlessUntil[i] = this.t + 6;
      this.trace(i, 'leader-lost', 'succession-wait');
      return false;
    }
    if (this.t < this.f.leaderlessUntil[i]) return false;
    this.i.role[first] = 3; // senior living soldier, not a spawned commander
    this.f.leaderlessUntil[i] = 0;
    this.trace(i, 'succession', this.ext[first]);
    return true;
  };

  /* moveOwner: one owner for a soldier's movement (Kit, #905 7666898554,
     7667759279). The action that set his live move keeps him against
     actions of its own tier or lower until he is there (the world's
     arrival radius: 0.2 m at a post indoors, 0.9 m out of doors), the
     world rejects the goal, the owner holds or is no longer eligible, his
     squad gives him a new task role, or cfg.moveLease has run out: a
     commitment with explicit break conditions, never renewed by the
     owner's own later moves. Tiers at or above tactics.moveKeepTier
     (break, fallback) do not run out: they last while the owner is
     eligible.
     The rule, deliberately asymmetric (Kit, #905 7669108727): a lease is
     taken only when an action TAKES him (noteMover). A new task role
     suspends it, and the action that carries on under the new order is
     not leased again; he is free to be taken by whatever the new
     situation calls for, and the next action that takes him, or a hold,
     starts afresh. If his role comes back to the one the lease was taken
     under, it resumes on its original clock (never past 6 s from the
     take, never re-armed): squad churn A -> B -> A puts him back on the
     order he was leased under (Kit, #905 7670183229; voiding it instead,
     bfbb8926: 33 stuck +15.3, frozen +12.0 against d1ebe76b).
     Re-leasing the same action on every task change re-locked him
     against the engage / hold choices that stop him, every few seconds
     under squad task churn (63a0cfda: 33 stuck +10.8 against ba3c7696);
     waiting out the lease across a new task (c38a725c) made him carry on
     with the old order (#905 7667628981). Returns the owner's tier, or -1
     when nothing is owned. */
  Runtime.prototype.moveOwner = function (i, current, action) {
    var I = this.i,
      f = this.f,
      T = this.tactics;
    if (!this.flags.moveOwner || I.kind[i] !== KIND.SOLDIER || !action) return -1;
    if (!I.move[i] || I.mover[i] !== current || I.taskRole[i] !== I.moverTask[i]) return -1;
    var tier = moveTier(action),
      keep = T && T.moveKeepTier != null && tier <= T.moveKeepTier;
    if (!keep && this.t - f.moverAt[i] >= this.cfg.moveLease) return -1;
    var gx = f.intentX[i],
      gz = f.intentZ[i],
      r = this.goalResults[i];
    if (r && r.requestedX === gx && r.requestedZ === gz) {
      if (r.status === 'rejected') return -1;
      if (r.status === 'accepted') {
        gx = r.x;
        gz = r.z;
      }
    }
    // The world's arrival radius (and arrivedHold's): 0.2 m at a post indoors (review of ba3c7696, finding 2).
    var here = dist(f.x[i], f.z[i], gx, gz),
      indoors = this.flags.windowPosts && this.adapter.houseAt && this.adapter.houseAt(gx, gz);
    if (here < 0.2 || (here < 0.9 && !indoors)) return -1;
    return tier;
  };
  Runtime.prototype.dropMover = function (i) {
    this.i.mover[i] = -1;
    this.f.moverAt[i] = 0;
    this.i.moverTask[i] = -1;
  };
  /* After his action ran: the action that leaves him with a move intent
     owns his movement from the think it first took him, under the task
     role he had then; a hold gives it up. An action already his owner is
     not re-leased, whatever his role is now (see moveOwner). */
  Runtime.prototype.noteMover = function (i, current) {
    var I = this.i;
    if (!I.move[i]) I.mover[i] = -1;
    else if (I.mover[i] !== current) {
      I.mover[i] = current;
      this.f.moverAt[i] = this.t;
      I.moverTask[i] = I.taskRole[i];
    }
  };

  /* panic (Ivan 2026-12-13, via Kit 7684447085): where he has been while
     trying to get somewhere, as he would know it, for the soldier panic
     action to ask whether he is getting there. The stuck audit's rule from
     his side: one sample a think while he has a move intent whose goal (the
     one the world accepted) is more than 3 m off; no move, a hold or
     arriving clears it. Kept for PIN_TRAIL, the audit's 8 s window.
     Nothing else reads it. */
  var PIN_TRAIL = 8;
  Runtime.prototype.notePinned = function (i) {
    var f = this.f,
      I = this.i,
      trails = this.pinTrail || (this.pinTrail = []),
      going = false;
    if (I.move[i]) {
      var gx = f.intentX[i],
        gz = f.intentZ[i],
        r = this.goalResults[i];
      if (r && r.requestedX === gx && r.requestedZ === gz && r.status === 'accepted') {
        gx = r.x;
        gz = r.z;
      }
      going = dist(f.x[i], f.z[i], gx, gz) > 3;
    }
    if (!going) {
      trails[i] = null;
      return;
    }
    var tr = trails[i] || (trails[i] = []);
    tr.push({ t: this.t, x: f.x[i], z: f.z[i] });
    // Keep one sample at or before PIN_TRAIL ago, and everything since.
    while (tr.length > 1 && tr[1].t <= this.t - PIN_TRAIL) tr.shift();
  };

  Runtime.prototype.think = function (i) {
    if (!this.tactics) return;
    var f = this.f,
      I = this.i;
    f.thinkAt[i] = Infinity; // re-arm; stale heap entries are ignored by identity
    if (I.kind[i] === KIND.SQUAD && !this.ensureLeader(i)) {
      /* Leaderless continuation: published tasks keep running, but no new
         squad decision is made until succession completes. */
      this.schedule(i, this.t + 0.5);
      return;
    }
    if (I.kind[i] !== KIND.SOLDIER) this.syncGroup(i);
    var previousDecay = f.lastDecay[i];
    this.decayTracks(i);
    var dt = this.t - previousDecay;
    if (dt > 0) {
      f.stress[i] = clamp(f.stress[i] - dt * 0.008, 0, 1);
    }
    if (I.underFire[i] && this.t - f.lastShotAt[i] > 3) I.underFire[i] = 0;
    if (I.kind[i] === KIND.SOLDIER) this.notePinned(i);
    if (I.sawWithdraw[i] && this.t - f.withdrawSeenAt[i] > 25) I.sawWithdraw[i] = 0;
    // Blinded (blindMan): he lies there. He decides nothing and tells his squad nothing.
    if (f.blindUntil[i] > this.t) {
      this.schedule(i, f.blindUntil[i] + 0.05);
      return;
    }
    if (this.actionName[i] === 'blinded') this.actionName[i] = this.tactics.tables[I.kind[i]][I.action[i]].id;
    /* The soldier the player controls decides nothing himself: his intent
       is the player's (playerInput). His beliefs and nerve still run. */
    if (i === this.player) {
      this.actionName[i] = 'player';
      this.schedule(i, this.t + 0.5);
      return;
    }

    var c = this.tactics.context(this, i);
    var table = this.tactics.tables[I.kind[i]];
    var current = I.action[i] < table.length ? I.action[i] : 0;
    var currentAction = table[current];
    var hard = f.commitUntil[i] > this.t && currentAction && currentAction.hard;
    if (hard && currentAction.valid && !currentAction.valid(c)) hard = false;
    // An urgent action (a grenade at his feet) breaks any commitment.
    if (hard && !currentAction.urgent)
      for (var u = 0; u < table.length; u++)
        if (table[u].urgent && (!table[u].when || table[u].when(c))) {
          hard = false;
          break;
        }
    /* The inspector reads a record of this decision, made here from the
       same evaluation; it never re-runs one (that changed state). Only the
       man being inspected is recorded. */
    var rows = this.inspect === i ? [] : null;
    var chosen = hard
      ? current
      : this.choose(table, c, current, rows, this.moveOwner(i, current, currentAction));
    if (chosen !== current) {
      var a = table[chosen];
      I.action[i] = chosen;
      f.actionStart[i] = this.t;
      f.commitUntil[i] = this.t + (a.min || 0);
      I.desiredStance[i] = -1;
      // Keep a committed firing spot across the actions that use one.
      if (
        a.id !== 'cover' &&
        a.id !== 'advance' &&
        a.id !== 'bound' &&
        a.id !== 'engage' &&
        a.id !== 'support'
      )
        f.coverSetAt[i] = 0;
      this.actionName[i] = a.id;
      if (a.id === 'cover') this.metrics.coverSelections++;
      if (a.id === 'withdraw') this.metrics.withdrawals++;
      this.trace(i, a.id, a.why ? a.why(c) : null);
      this.stats.switches++;
      current = chosen;
    } else if (this.t - f.lastTrace[i] > 3) {
      this.trace(i, this.actionName[i], 'continue');
    }
    var act = table[current];
    // Care intents last one decision: the action that wants them sets them.
    if (I.kind[i] === KIND.SOLDIER) {
      I.treat[i] = -1;
      I.drag[i] = -1;
      this.avoidPts[i] = null;
    }
    if (act.run) act.run(c);
    if (I.kind[i] === KIND.SOLDIER) this.noteMover(i, current); // moveOwner
    if (this.tactics.post) this.tactics.post(c);
    if (rows && this.tactics.record) {
      if (hard) rows = this.decisions[i] ? this.decisions[i].candidates : [];
      this.decisions[i] = this.tactics.record(this, i, c, rows, !!hard);
    }
    this.stats.thinks++;
    this.stats.byKind[I.kind[i]]++;
    var base = c.contact ? this.cfg.contactThink[I.kind[i]] : this.cfg.think[I.kind[i]];
    this.schedule(i, this.t + base * this.rng.range(0.85, 1.15));
  };

  /* blendkorper (Ivan 2026-12-31): a man who walks into a Blendkoerper's cloud, or has one break by him, goes down
     and sees, fires and reports nothing until `until`. What he was doing is over; intent() keeps the player's man
     down too, whatever is pressed. */
  Runtime.prototype.blindMan = function (i, until) {
    if (i < 0 || !this.i.alive[i] || this.i.kind[i] !== KIND.SOLDIER) return false;
    var I = this.i;
    this.f.blindUntil[i] = until;
    this.f.commitUntil[i] = 0;
    this.f.coverSetAt[i] = 0;
    this.dropMover(i);
    I.action[i] = I.move[i] = I.fire[i] = I.throw[i] = I.smoke[i] = I.hasAim[i] = 0;
    I.target[i] = I.desiredStance[i] = I.treat[i] = I.drag[i] = -1;
    I.stance[i] = 2;
    this.avoidPts[i] = this.smokeIntents[i] = this.satchelIntents[i] = null;
    this.rifleGrenadeIntents[i] = this.bottleIntents[i] = null;
    if (i !== this.player) this.actionName[i] = 'blinded';
    this.trace(i, 'blinded', 'blendkorper');
    this.schedule(i, until + 0.05);
    return true;
  };

  /* ---- intent out (the world's only read path) ---- */

  Runtime.prototype.move = function (i, x, z, mode) {
    if (this.f.intentX[i] !== x || this.f.intentZ[i] !== z) this.goalResults[i] = null;
    this.i.move[i] = 1;
    this.f.intentX[i] = x;
    this.f.intentZ[i] = z;
    /* 'slow' (3) is the played man's walk (playerGait): only the player's input asks for it. */
    this.i.moveMode[i] = mode === 'dash' ? 2 : mode === 'crawl' ? 0 : mode === 'slow' ? 3 : 1;
  };
  /* World feedback: a local destination can be repaired or rejected, but
     this must never rewrite a newer intent or the squad's original task. */
  Runtime.prototype.reportGoal = function (i, x, z, accepted) {
    var f = this.f,
      I = this.i;
    if (i < 0 || i >= this.n || !I.alive[i] || !I.move[i] || f.intentX[i] !== x || f.intentZ[i] !== z)
      return false;
    var ok = accepted && Number.isFinite(accepted.x) && Number.isFinite(accepted.z);
    var result = {
      requestedX: x,
      requestedZ: z,
      status: ok ? 'accepted' : 'rejected',
      x: ok ? accepted.x : null,
      z: ok ? accepted.z : null
    };
    var old = this.goalResults[i];
    if (
      !old ||
      old.requestedX !== x ||
      old.requestedZ !== z ||
      old.status !== result.status ||
      old.x !== result.x ||
      old.z !== result.z
    )
      this.goalResults[i] = result;
    // Cover arrival, dwell and live reservations refer to the same local
    // destination the world is actually executing. A rejected spot is released.
    if (f.coverSetAt[i] > 0 && f.coverX[i] === x && f.coverZ[i] === z) {
      if (ok) {
        f.coverX[i] = result.x;
        f.coverZ[i] = result.z;
      } else {
        f.coverSetAt[i] = 0;
        f.coverHoldUntil[i] = 0;
      }
    }
    return true;
  };
  Runtime.prototype.hold = function (i) {
    this.i.move[i] = 0;
  };
  /* ---- a soldier the player controls (the lab's Xbox player mode) ----
     One soldier at a time. While he is the player's, think() runs none of
     his actions and playerInput is the one writer of his intent; the world
     executes it as it does anyone's (it.direct: his walk is not routed
     round walls for him, he steers). release() hands him back. */
  Runtime.prototype.possess = function (i) {
    var I = this.i;
    if (i < 0 || i >= this.n || !I.alive[i] || I.kind[i] !== KIND.SOLDIER) return false;
    if (this.player >= 0 && this.player !== i) this.release();
    this.player = i;
    this.playerThrow = this.playerSmoke = this.playerBottle = null;
    this.actionName[i] = 'player';
    this.f.commitUntil[i] = 0;
    I.move[i] = 0;
    I.fire[i] = 0;
    I.target[i] = -1;
    I.throw[i] = 0;
    I.smoke[i] = 0;
    I.treat[i] = -1;
    I.drag[i] = -1;
    I.desiredStance[i] = -1;
    this.avoidPts[i] = null;
    this.smokeIntents[i] = null;
    this.satchelIntents[i] = null;
    this.rifleGrenadeIntents[i] = null;
    this.bottleIntents[i] = null;
    return true;
  };
  Runtime.prototype.release = function () {
    var i = this.player,
      I = this.i;
    this.player = -1;
    this.playerThrow = this.playerSmoke = this.playerBottle = null;
    if (i < 0 || !I.alive[i]) return false;
    this.satchelIntents[i] = null;
    this.rifleGrenadeIntents[i] = null;
    this.bottleIntents[i] = null;
    // He is himself again: everything he was doing for the player stops, and he decides at once.
    I.move[i] = 0;
    I.fire[i] = 0;
    I.target[i] = -1;
    I.throw[i] = 0;
    I.treat[i] = -1;
    I.drag[i] = -1;
    I.hasAim[i] = 0;
    this.actionName[i] = 'idle';
    this.schedule(i, this.t + 0.05);
    return true;
  };
  /* The player's intent for his man, every frame: move {x, z, mode} or
     null, aim (a heading) or null, stance 0 stand / 1 crouch / 2 prone,
     fire 0, or 3 the trigger (a round down the bore, the world's
     playerRound), steady (LT: aiming, a tighter group), throwAt {x, z} on
     the press that throws, smokeAt {x, z} the same for a smoke grenade,
     treat / drag a casualty's index. */
  Runtime.prototype.playerInput = function (p) {
    var i = this.player,
      I = this.i,
      f = this.f;
    if (i < 0 || !I.alive[i]) return false;
    if (p.move) this.move(i, p.move.x, p.move.z, p.move.mode);
    else this.hold(i);
    if (p.aim != null) {
      f.aimHeading[i] = p.aim;
      I.hasAim[i] = 1;
    } else I.hasAim[i] = 0;
    if (p.stance === 0 || p.stance === 1 || p.stance === 2) I.stance[i] = p.stance;
    I.fire[i] = p.fire === 3 ? 3 : 0;
    I.target[i] = -1;
    this.playerSteady = !!p.steady;
    // ballistics: the bullet's elevation he set with the wheel, radians (+ up), +-45 deg.
    this.playerElev = isFinite(p.elev) ? Math.max(-Math.PI / 4, Math.min(Math.PI / 4, +p.elev)) : 0;
    this.playerFast = !!p.fast;
    this.playerEvenCrawl = !!p.evenCrawl;
    this.playerRoll =
      p.roll && isFinite(p.roll.x) && isFinite(p.roll.z) && isFinite(p.roll.ux) && isFinite(p.roll.uz)
        ? { x: +p.roll.x, z: +p.roll.z, ux: +p.roll.ux, uz: +p.roll.uz }
        : null;
    /* A throw stands until the world has thrown it (one grenade fewer) or
       1.5 s pass: a press seen between two ticks is not lost. */
    if (p.throwAt)
      this.playerThrow = { x: p.throwAt.x, z: p.throwAt.z, n: f.grenades[i], until: this.t + 1.5 };
    var pt = this.playerThrow;
    if (pt && (f.grenades[i] < pt.n || this.t > pt.until)) pt = this.playerThrow = null;
    I.throw[i] = pt ? 1 : 0;
    if (pt) {
      f.throwX[i] = pt.x;
      f.throwZ[i] = pt.z;
    }
    if (p.satchelAt)
      this.satchelIntents[i] = { x: p.satchelAt.x, z: p.satchelAt.z, place: !!p.satchelAt.place };
    this.rifleGrenadeIntents[i] = p.rifleGrenadeAt
      ? { x: p.rifleGrenadeAt.x, z: p.rifleGrenadeAt.z, fire: !!p.rifleGrenadeAt.fire }
      : null;
    // His own smoke stands the same way. The world asks nothing of his squad for it (own).
    if (p.smokeAt) this.playerSmoke = { x: p.smokeAt.x, z: p.smokeAt.z, n: f.smokes[i], until: this.t + 1.5 };
    var ps = this.playerSmoke;
    if (ps && (f.smokes[i] < ps.n || this.t > ps.until)) ps = this.playerSmoke = null;
    I.smoke[i] = ps ? 1 : 0;
    this.smokeIntents[i] = ps ? { own: true } : null;
    if (ps) {
      f.smokeX[i] = ps.x;
      f.smokeZ[i] = ps.z;
    }
    // And his Blendkoerper (bottleAt).
    if (p.bottleAt)
      this.playerBottle = { x: p.bottleAt.x, z: p.bottleAt.z, n: f.bottles[i], until: this.t + 1.5 };
    var pb = this.playerBottle;
    if (pb && (f.bottles[i] < pb.n || this.t > pb.until)) pb = this.playerBottle = null;
    this.bottleIntents[i] = pb ? { x: pb.x, z: pb.z } : null;
    I.treat[i] = p.treat >= 0 ? p.treat : -1;
    I.drag[i] = p.drag >= 0 ? p.drag : -1;
    this.avoidPts[i] = null;
    return true;
  };
  /* The enemy positions his move should keep out of sight of ([{x, z}],
     up to a few): the world plans the way accordingly. One decision long. */
  Runtime.prototype.avoid = function (i, pts) {
    this.avoidPts[i] = pts && pts.length ? pts : null;
  };
  /* Aim is what the soldier wants to face. `heading` is what his body actually
     faces, reported by the world; the world turns the body toward the aim at a
     limited rate. Keeping them separate stops perception overwriting the aim. */
  Runtime.prototype.face = function (i, x, z) {
    var dx = x - this.f.x[i],
      dz = z - this.f.z[i];
    if (!dx && !dz) return;
    this.f.aimHeading[i] = Math.atan2(dx, dz);
    this.i.hasAim[i] = 1;
  };
  Runtime.prototype.clearAim = function (i) {
    this.i.hasAim[i] = 0;
  };
  Runtime.prototype.intent = function (id, out) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    out = out || {};
    if (i < 0 || !this.i.alive[i]) {
      out.alive = false;
      out.move = false;
      out.fire = 0;
      out.throw = 0;
      out.smoke = 0;
      out.smokeRequest = null;
      out.satchel = null;
      out.rifleGrenade = null;
      out.bottle = null;
      out.treat = -1;
      out.drag = -1;
      out.avoid = null;
      return out;
    }
    var I = this.i;
    out.alive = true;
    out.action = this.actionName[i];
    out.bottle = this.bottleIntents[i] || null;
    out.move = !!I.move[i];
    out.x = this.f.intentX[i];
    out.z = this.f.intentZ[i];
    out.mode = ['crawl', 'walk', 'dash', 'slow'][I.moveMode[i]];
    out.stance = ['stand', 'crouch', 'prone'][I.stance[i]];
    out.heading = this.f.heading[i];
    out.aim = I.hasAim[i] ? this.f.aimHeading[i] : null;
    out.fire = I.fire[i];
    out.target = I.target[i] >= 0 ? this.ext[I.target[i]] : null;
    out.fireX = this.f.fireX[i];
    out.fireZ = this.f.fireZ[i];
    out.throw = I.throw[i];
    out.throwX = this.f.throwX[i];
    out.throwZ = this.f.throwZ[i];
    out.grenades = this.f.grenades[i];
    out.smoke = I.smoke[i];
    out.smokeRequest = I.smoke[i] ? this.smokeIntents[i] || null : null;
    out.smokeX = this.f.smokeX[i];
    out.smokeZ = this.f.smokeZ[i];
    out.smokes = this.f.smokes[i];
    out.satchel = this.satchelIntents[i] || null;
    out.rifleGrenade = this.rifleGrenadeIntents[i] || null;
    out.stress = this.f.stress[i];
    out.treat = I.treat[i];
    out.drag = I.drag[i];
    out.avoid = I.move[i] ? this.avoidPts[i] || null : null;
    out.direct = i === this.player; // the player steers: no route planned round walls for him
    out.steady = out.direct && this.playerSteady; // and steadies his aim (LT)
    out.fast = out.direct && this.playerFast; // and crawls fast (Run held, prone)
    out.evenCrawl = out.direct && this.playerEvenCrawl; // and crawls backward as fast as forward
    out.roll = out.direct ? this.playerRoll : null; // and rolls, toward this point
    if (this.f.blindUntil[i] > this.t) {
      // Blinded: flat on the ground, and nothing else.
      out.move = out.steady = out.fast = out.evenCrawl = false;
      out.stance = 'prone';
      out.fire = out.throw = out.smoke = 0;
      out.target = out.aim = out.roll = out.avoid = null;
      out.smokeRequest = out.satchel = out.rifleGrenade = out.bottle = null;
      out.treat = out.drag = -1;
    }
    return out;
  };

  Runtime.prototype.snapshot = function (id) {
    var i = typeof id === 'number' ? id : this.idOf(id);
    return {
      id: this.ext[i],
      kind: ['soldier', 'squad', 'force'][this.i.kind[i]],
      side: this.i.side[i] ? 'ge' : 'us',
      action: this.actionName[i],
      x: +this.f.x[i].toFixed(1),
      z: +this.f.z[i].toFixed(1),
      hp: Math.round(this.f.hp[i]),
      stress: +this.f.stress[i].toFixed(2),
      strength: +this.f.strength[i].toFixed(2),
      order: this.orders[i] || null,
      task: this.tasks[i] || null,
      goal: this.goalResults[i] || null,
      smokeResult: this.smokeResults[i] || null,
      beliefs: this.beliefs(i)
    };
  };

  Runtime.prototype.summary = function () {
    return {
      version: VERSION,
      epoch: this.epoch,
      time: +this.t.toFixed(1),
      agents: this.n,
      stats: this.stats,
      traces: this.traces.slice(-24)
    };
  };

  Runtime.prototype.reset = function (seed) {
    this.epoch++;
    // A restarted clock must accept early polls and start each assignment with a fresh roster.
    if (this.cohesionBooks) this.cohesionBooks = [];
    if (this.cohesionRoll) this.cohesionRoll = [];
    this.t = 0;
    this.seq = 0;
    this.rng = new Rng(seed == null ? 1 : seed);
    this.radioRng = radioStream(seed);
    if (this.resetSpread) this.resetSpread(seed);
    if (this.resetAirSupport) this.resetAirSupport();
    this.thinkHeap = new Heap();
    this.mailHeap = new Heap();
    this.traces = [];
    for (var i = 0; i < this.n; i++) {
      this.f.thinkAt[i] = Infinity;
      if (this.flags.mutualSupport) {
        this.f.lastShotAt[i] = 0;
        this.i.underFire[i] = 0;
      }
      this.orders[i] = null;
      // His assignment's epoch and the issue time of the last directive he obeyed are of the old clock too. Kept, a
      // directive of the new clock issued before that one would be dropped as stale.
      this.f.assignedAt[i] = 0;
      this.lastDirective[i] = null;
      this.tasks[i] = null;
      this.goalResults[i] = null;
      this.smokePending[i] = null;
      this.smokeResults[i] = null;
      this.smokeIntents[i] = null;
      this.smokeResolvedAt[i] = 0;
      this.f.smokeWant[i] = 0;
      this.i.smoke[i] = 0;
      this.reports[i] = null;
      var prior = this.initialObjectives && this.initialObjectives[i];
      this.objBelief[i] = prior ? Object.assign(Object.create(null), prior) : null;
      this.f.sitrepAt[i] = 0;
      this.i.boundTeam[i] = -1;
      this.i.boundState[i] = 0;
      this.f.boundStart[i] = 0;
      this.f.boundX[i] = this.f.boundZ[i] = 0;
      this.f.boundFromX[i] = this.f.boundFromZ[i] = 0;
      this.i.action[i] = 0;
      // moveOwner: no lease survives a restart (its start time is of the old clock).
      this.dropMover(i);
      // Nor a grenade he knew of: its time is of the old clock too (review of b4126041, finding 2).
      this.f.grenBlowAt[i] = 0;
      this.f.blindUntil[i] = 0;
      this.i.grenFriendly[i] = 0;
      this.i.grenRoute[i] = this.i.grenBurns[i] = 0;
      // Nor when his last panic began (review of f0cc2b4 on #940): it reads as a repeat on the new clock.
      this.f.panicAt[i] = 0;
      // Nor his reaction and aim clocks (review of 720ed14a on #956): of the old clock too.
      this.f.aimSwing[i] = 0;
      this.f.aimSettleAt[i] = 0;
      this.sight[i] = null;
      // Reset the decision clock, not the world's roster. Downed members
      // still wait for recovery and dead members stay out of the queue.
      if (this.i.alive[i]) {
        this.actionName[i] = 'idle';
        this.schedule(i, this.t);
      }
      this.i.casSub[i] = -1;
      this.i.treat[i] = -1;
      this.i.drag[i] = -1;
      this.i.dragDone[i] = -1;
      this.i.brokeOff[i] = -1;
      this.avoidPts[i] = null;
      if (this.downEnemy) this.downEnemy[i] = null;
    }
    this.player = -1;
    this.playerThrow = this.playerSmoke = this.playerBottle = null;
    this.playerSteady = false;
    this.playerFast = false;
    this.playerRoll = null;
    this.playerEvenCrawl = false;
    this.plans = [];
    this.culminated = [];
    this.tr.sub.fill(VACANT);
    this.objectives.forEach(function (o) {
      o.garrison = -1;
    });
    delete this.waveStatus;
    delete this.clearing;
    delete this.probeStatus;
    delete this.reactionStatus;
    delete this.memberCheck;
    delete this.peerReports;
    delete this.rearScreen;
    delete this.helperRisk;
    delete this.footFix;
    delete this.workOrders;
    delete this.workSightings;
    delete this.pendingGround;
    delete this.reports.ground;
    delete this.armorNotices;
    this.ledgers = undefined; // the generals' ledgers, when there are any: of the old clock too
    // The order channel's memory (Core.sendOrder, sendTask): what each squad and man was last sent and when. Of the old
    // clock, it would hold back the first order or task of the new one. The four are made together, so all four go.
    this._orderKeys = undefined;
    this._orderAt = undefined;
    this._taskKeys = undefined;
    this._taskAt = undefined;
    this.rushWait = null;
    this.trail = null;
    // panic: his pinned trail and his spell's spot are of the old clock (a future-dated trail reads unpinned).
    this.pinTrail = null;
    this.panicPlan = null;
  };

  return {
    version: VERSION,
    KIND: KIND,
    SRC: SRC,
    TRACKS: TRACKS,
    Runtime: Runtime,
    Rng: Rng,
    Heap: Heap,
    clamp: clamp,
    dist: dist
  };
});
