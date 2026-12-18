/* Soldier skills (spec 004, slice S0): the one declared list of what a soldier can start on his own,
   by class.

   A soldier skill starts from the man's own facts (his perception, his condition, the orders he has
   personally adopted), never from a controller or Squad Leader order. Each entry names the classes that
   have it, what triggers it, the existing owner that carries it out, its rank against controller tasks
   and received orders, and its off flag. A class is its list (plus its loadout and stats).

   Two kinds:
   - `retained`: behavior that already starts on its own and stays with its owner (module 44's urgent
     cover, return fire under HOLD, the pin, stress reactions, reload, going prone). Listed here so the
     record is complete; its owner runs it unchanged. A class gate moved here is read back by its owner
     through `has` (S0: `go-prone`, formerly Engagement's PRONE_ROLES).
   - `dispatched`: a skill Engagement asks `select` for in the soldier tick and executes through existing
   owners.

   Rank, highest first (plan.md): player > received retreat or regroup > stress reaction > controller task
   that moves him (bound, grenade, pinned, station) > soldier skill > controller task that holds him
   (fire, watch, suppress, prepare, march). A dispatched skill may run under a holding task only.

   This module stores nothing per battle, writes no squad or soldier field, draws no RNG and owns no
   timer. `?soldierSkills=0` turns dispatch off and returns every class gate to its owner's old table. */
(function (root) {
  'use strict';
  if (root.BattleSoldierSkills) return;

  var SEARCH = typeof location !== 'undefined' ? location.search || '' : '',
    ON = !/[?&]soldierSkills=(?:0|off|false)(?:&|#|$)/i.test(SEARCH),
    TAKE_COVER = !/[?&]soldierCover=(?:0|off|false)(?:&|#|$)/i.test(SEARCH),
    /* Spec 004 S2: an adopted order is a direction he moves toward on his own when able. */
    FOLLOW_DIRECTION = TAKE_COVER && !/[?&]orderDirections=(?:0|off|false)(?:&|#|$)/i.test(SEARCH);

  function frozen(value) {
    if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) {
        frozen(value[key]);
      });
      Object.freeze(value);
    }
    return value;
  }

  /* Rank names, highest first. Indexes are compared; a lower index outranks a higher one. */
  var RANKS = frozen([
    'player',
    'received-retreat',
    'stress-reaction',
    'survival',
    'controller-moving-task',
    'soldier-skill',
    'controller-holding-task'
  ]);

  /* Today's infantry classes (SquadAI.COMPOSITION). A role not listed here (vehicle crew, a module's
     own unit) has no class and so no class-gated skill; `all` skills still apply to him. */
  var CLASSES = frozen({
    sergeant: 'Squad leader: commands, relays orders, fights with a rifle or SMG',
    gunner: 'Machine gunner: base of fire, sets the gun up before firing',
    scout: 'Scout: observes and reports ahead of the squad',
    rifleman: 'Rifleman: the body of the squad'
  });

  var SKILLS = frozen([
    {
      id: 'follow-direction',
      kind: 'dispatched',
      classes: 'all',
      trigger: function (facts) {
        return FOLLOW_DIRECTION && !!facts.orderAhead;
      },
      owner: 'battle/engagement.js',
      action: 'move from his own cover toward the area of the order he adopted, cover to cover when able',
      rank: 'soldier-skill',
      flag: '?orderDirections=0'
    },
    {
      id: 'take-cover',
      kind: 'dispatched',
      classes: 'all',
      trigger: function (facts) {
        return TAKE_COVER && (facts.ownCover || facts.personalContact);
      },
      owner: 'battle/engagement.js',
      action: 'claim physical cover, bound to it and fight from it',
      rank: 'soldier-skill',
      flag: '?soldierCover=0'
    },
    {
      id: 'urgent-cover',
      kind: 'retained',
      classes: 'all',
      trigger: 'suppressed or under incoming fire in the open',
      owner: 'battle/modules/44-combat-urgency.js',
      action: 'cover owner findCover (evade) then Engagement urgent-cover bound, resolver cover-bound',
      rank: 'survival',
      flag: '?firstContactResponse=0 narrows its trigger to the old response'
    },
    {
      id: 'return-fire',
      kind: 'retained',
      classes: 'all',
      trigger: 'he is taking fire himself, whatever the squad fire-control order says',
      owner: 'battle/modules/19b-engagement-fire-stance.js',
      action: 'fireAuthorized allows his shot while underFireNow',
      rank: 'survival',
      flag: 'none (retained self-defense)'
    },
    {
      id: 'pinned',
      kind: 'retained',
      classes: 'all',
      trigger: 'rounds pass close enough to pin him (SquadAI.pin)',
      owner: 'battle/engagement.js',
      action:
        'Engagement pinned state, low stance, resolver hold (85); in the open with a usable slot within 6 m he crawls to it (take-cover search and bound)',
      rank: 'survival',
      flag: 'none for the pin (retained physiology); ?pinnedCrawl=0 holds him where he lies'
    },
    {
      id: 'stress-reaction',
      kind: 'retained',
      classes: 'all',
      trigger: 'his stress band (module 17): rattled under fire, or broken',
      owner: 'battle/modules/19a-engagement-stress-reactions.js',
      action: 'cower, freeze, flee or rage through Engagement and the resolver',
      rank: 'stress-reaction',
      flag: '?stressAct=0 or a subset'
    },
    {
      id: 'reload',
      kind: 'retained',
      classes: 'all',
      trigger: 'his magazine is empty and he carries reserve',
      owner: 'battle/modules/46-ammunition-stoppages.js',
      action: 'reload or clear a stoppage; holds at a firing station meanwhile',
      rank: 'survival',
      flag: 'none (retained weapon physics)'
    },
    {
      id: 'go-prone',
      kind: 'retained',
      classes: ['rifleman', 'gunner'],
      trigger: 'pinned, suppressed or fighting without useful cover',
      owner: 'battle/engagement.js',
      action: 'the posture owner may choose prone for him; other classes crouch',
      rank: 'survival',
      flag: '?soldierSkills=0 returns the gate to Engagement PRONE_ROLES (same members)'
    },
    {
      /* Spec 004 S3. Starts from his own perception (a squadmate seen pulling back, or the cut-off checklist), so
         it is his own skill; once started it ranks as a received retreat. */
      id: 'fall-back',
      kind: 'retained',
      classes: 'all',
      trigger: 'a squadmate seen pulling back, or cut off (no squadmate seen or heard, callout unanswered)',
      owner: 'battle/modules/18b-personal-retreat.js',
      action:
        'fall back cover to cover to the last safe point he knew (16 survival publication, resolver retreat)',
      rank: 'received-retreat',
      flag: '?personalRetreat=0'
    }
  ]);

  var BY_ID = Object.create(null);
  SKILLS.forEach(function (k) {
    BY_ID[k.id] = k;
  });

  function rankIndex(name) {
    return RANKS.indexOf(name);
  }
  function classOf(s) {
    var role = s && typeof s === 'object' ? s.role : s;
    return role && Object.prototype.hasOwnProperty.call(CLASSES, role) ? role : null;
  }
  function classHas(skill, cls) {
    if (!skill) return false;
    if (skill.classes === 'all') return true;
    return !!cls && skill.classes.indexOf(cls) >= 0;
  }
  /* Whether this man (or role) has this skill by class. */
  function has(s, id) {
    return classHas(BY_ID[id], classOf(s));
  }
  function skillsOf(s) {
    var cls = classOf(s);
    return SKILLS.filter(function (k) {
      return classHas(k, cls);
    }).map(function (k) {
      return k.id;
    });
  }
  /* Whether rank a outranks rank b. */
  function outranks(a, b) {
    var ia = rankIndex(a),
      ib = rankIndex(b);
    return ia >= 0 && ib >= 0 && ia < ib;
  }
  /* The dispatched skill this man should start now, or null. Facts are detached owner projections
     (role, drill, moving task, pinned, reacting, reloading, throwing...); a dispatched skill's trigger
     is pure. A moving controller task or anything above it keeps him; a holding task lets a skill run. */
  function select(s, facts) {
    if (!ON || !s || s.dead || s.isPlayer) return null;
    facts = facts || {};
    if (facts.movingTask || facts.reacting || facts.receivedRetreat) return null;
    for (var i = 0; i < SKILLS.length; i++) {
      var k = SKILLS[i];
      if (k.kind !== 'dispatched' || !has(s, k.id)) continue;
      if (typeof k.trigger === 'function' && k.trigger(facts)) return k.id;
    }
    return null;
  }

  var C = root.BattleTacticalCapabilityContract;
  if (C && typeof C.validateSoldierSkill === 'function')
    SKILLS.forEach(function (k) {
      if (!C.validateSoldierSkill(k)) throw new Error('[SKILLS] invalid soldier skill: ' + k.id);
    });

  root.BattleSoldierSkills = frozen({
    version: 'S3-fall-back',
    on: function () {
      return ON;
    },
    ranks: RANKS,
    classes: CLASSES,
    skills: SKILLS,
    skill: function (id) {
      return BY_ID[id] || null;
    },
    classOf: classOf,
    has: has,
    skillsOf: skillsOf,
    outranks: outranks,
    select: select
  });
})(typeof window !== 'undefined' ? window : globalThis);
