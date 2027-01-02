/* BRAID sprite library: which battle clips are baked, and how each is driven.
   Loaded by bake.html (window.BraidSpriteLibrary) and bake.mjs (require).
   - path 'state': posed by the battle's own state machine (animationBinding.update / play), with the
     stance and inputs below. The six POC clips Ivan approved stay on this path unchanged.
   - path 'direct': the battle's retargeted clip set straight onto his lower layer at each frame's phase
     (full-body clips the state machine only reaches through gameplay events: deaths, hits, turns,
     reactions, transitions and the locomotion families).
   mode: 'distance' (phase by ground distance / stride), 'loop' (by time), 'once' (by time from a trigger).
   For direct clips mode defaults to the clip's own loop flag ('loop' or 'once'). span: frame size in metres
   (default 3.2); px per metre is the same for every clip, so a wider frame is a larger sheet, not a
   smaller man. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSpriteLibrary = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var L = {
    // POC (approved 2026-12-15), state path.
    idle: { key: 'idle', stance: 'stand', path: 'state', mode: 'loop' },
    walk: { key: 'walk0', stance: 'stand', path: 'state', move: true, mode: 'distance' },
    'crouch-walk': { key: 'crouch0', stance: 'crouch', path: 'state', move: true, mode: 'distance' },
    /* The prone crawls (Ivan 2026-12-15, #980): each source take is one leg's stroke (forward: the right knee
       swings 94 degrees, the left 17; backward: the left 124, the right 17), so each is baked as the take and
       then its leg-swapped mirror (mirrorCycle, bake.html): a full alternating cycle, twice the stride. */
    'prone-crawl': {
      key: 'proneForward',
      stance: 'prone',
      path: 'direct',
      mode: 'distance',
      mirrorCycle: true
    },
    aim: { key: 'aim', stance: 'stand', path: 'state', aim: true, mode: 'loop' },
    reload: { key: 'reload', stance: 'stand', path: 'state', reload: true, mode: 'once' },
    // Stance idles and aims, state path.
    'crouch-idle': { key: 'crouchIdle', stance: 'crouch', path: 'state', mode: 'loop' },
    'crouch-aim': { key: 'crouchAim', stance: 'crouch', path: 'state', aim: true, mode: 'loop' },
    'prone-idle': { key: 'proneIdle', stance: 'prone', path: 'state', mode: 'loop' },
    // Fire and reload in each stance, state path (the battle's own trigger).
    fire: { key: 'fire', stance: 'stand', path: 'state', aim: true, fire: true, mode: 'once' },
    'crouch-fire': {
      key: 'fireCrouch',
      stance: 'crouch',
      path: 'state',
      aim: true,
      fire: true,
      mode: 'once'
    },
    'prone-fire': { key: 'fireProne', stance: 'prone', path: 'state', fire: true, mode: 'once' },
    'crouch-reload': { key: 'reloadCrouch', stance: 'crouch', path: 'state', reload: true, mode: 'once' },
    'prone-reload': { key: 'reloadProne', stance: 'prone', path: 'state', reload: true, mode: 'once' },
    // Locomotion, direct (forward and backward; one facing, the runtime rotates the sprite).
    'walk-back': { key: 'walk4', stance: 'stand', path: 'direct', mode: 'distance' },
    run: { key: 'run0', stance: 'stand', path: 'direct', mode: 'distance' },
    'run-back': { key: 'run4', stance: 'stand', path: 'direct', mode: 'distance' },
    sprint: { key: 'sprint0', stance: 'stand', path: 'direct', mode: 'distance' },
    'crouch-walk-back': { key: 'crouch4', stance: 'crouch', path: 'direct', mode: 'distance' },
    'crouch-run': { key: 'crouchRun0', stance: 'crouch', path: 'direct', mode: 'distance' },
    'prone-back': {
      key: 'proneBackward',
      stance: 'prone',
      path: 'direct',
      mode: 'distance',
      mirrorCycle: true
    },
    // Idle variants and turns, direct.
    'idle-look': { key: 'idleLook', stance: 'stand', path: 'direct' },
    'idle-two-hand': { key: 'idleTwoHand', stance: 'stand', path: 'direct' },
    'idle-fidget': { key: 'idleFidget', stance: 'stand', path: 'direct' },
    'turn-left': { key: 'turnLeft', stance: 'stand', path: 'direct' },
    'turn-right': { key: 'turnRight', stance: 'stand', path: 'direct' },
    'crouch-turn-left': { key: 'crouchTurnLeft', stance: 'crouch', path: 'direct' },
    'crouch-turn-right': { key: 'crouchTurnRight', stance: 'crouch', path: 'direct' },
    'prone-turn-left': { key: 'proneTurnLeft', stance: 'prone', path: 'direct' },
    'prone-turn-right': { key: 'proneTurnRight', stance: 'prone', path: 'direct' },
    // Stance transitions, direct.
    'stand-to-crouch': { key: 'standToCrouch', stance: 'stand', path: 'direct', mode: 'once' },
    'crouch-to-stand': { key: 'crouchToStand', stance: 'crouch', path: 'direct', mode: 'once' },
    'crouch-to-prone': { key: 'crouchToProne', stance: 'crouch', path: 'direct', mode: 'once' },
    'prone-to-crouch': { key: 'proneToCrouch', stance: 'prone', path: 'direct', mode: 'once', noBipod: true },
    // Grenades, hits and flinches, direct.
    throw: { key: 'throw', stance: 'stand', path: 'direct', mode: 'once' },
    'crouch-throw': { key: 'throwCrouch', stance: 'crouch', path: 'direct', mode: 'once' },
    'prone-throw': { key: 'throwProne', stance: 'prone', path: 'direct', mode: 'once' },
    /* The satchel charge (Ivan 2026-12-23, the tanks): the grenade throws with a bag in his right hand until
       release (the share of the clip gone when it leaves him) and his rifle slung on his back; and the sprint with the
       bag at his side. The rifleman's alone (satchel: bake.html addSatchel). */
    'satchel-throw': {
      key: 'throw',
      stance: 'stand',
      path: 'direct',
      mode: 'once',
      only: ['rifleman'],
      satchel: { release: 17 / 24 }
    },
    'satchel-crouch-throw': {
      key: 'throwCrouch',
      stance: 'crouch',
      path: 'direct',
      mode: 'once',
      only: ['rifleman'],
      satchel: { release: 12 / 24 }
    },
    'satchel-sprint': {
      key: 'sprint0',
      stance: 'stand',
      path: 'direct',
      mode: 'distance',
      only: ['rifleman'],
      satchel: { hip: true }
    },
    /* The rifle grenade (Ivan 2026-12-24, the tanks): aiming with it on the muzzle, and firing it (gone from the first
       frame, its launcher still there). The rifleman's alone (rifleGrenade: bake.html addRifleGrenade). */
    'rifle-grenade-aim': {
      key: 'aim',
      stance: 'stand',
      path: 'state',
      aim: true,
      mode: 'loop',
      only: ['rifleman'],
      rifleGrenade: { on: true }
    },
    'rifle-grenade-fire': {
      key: 'fire',
      stance: 'stand',
      path: 'state',
      aim: true,
      fire: true,
      mode: 'once',
      only: ['rifleman'],
      rifleGrenade: { on: false }
    },
    'rifle-grenade-crouch-aim': {
      key: 'crouchAim',
      stance: 'crouch',
      path: 'state',
      aim: true,
      mode: 'loop',
      only: ['rifleman'],
      rifleGrenade: { on: true }
    },
    'rifle-grenade-crouch-fire': {
      key: 'fireCrouch',
      stance: 'crouch',
      path: 'state',
      aim: true,
      fire: true,
      mode: 'once',
      only: ['rifleman'],
      rifleGrenade: { on: false }
    },
    hit: { key: 'hit', stance: 'stand', path: 'direct', mode: 'once' },
    'crouch-hit': { key: 'hitCrouch', stance: 'crouch', path: 'direct', mode: 'once' },
    'prone-hit': { key: 'hitProne', stance: 'prone', path: 'direct', mode: 'once' },
    'run-hit': { key: 'hitRun', stance: 'stand', path: 'direct', mode: 'once' },
    flinch: { key: 'flinch', stance: 'stand', path: 'direct', mode: 'once' },
    'crouch-flinch': { key: 'flinchCrouch', stance: 'crouch', path: 'direct', mode: 'once' },
    // Reactions, direct.
    'cower-enter': { key: 'reactionCowerEnter', stance: 'stand', path: 'direct', mode: 'once' },
    'cower-hold': { key: 'reactionCowerHold', stance: 'stand', path: 'direct', mode: 'loop' },
    'cower-exit': { key: 'reactionCowerExit', stance: 'stand', path: 'direct', mode: 'once' },
    'freeze-enter': { key: 'reactionFreezeEnter', stance: 'stand', path: 'direct', mode: 'once' },
    'freeze-standing': { key: 'reactionFreezeStanding', stance: 'stand', path: 'direct', mode: 'loop' },
    'freeze-sitting': { key: 'reactionFreezeSitting', stance: 'stand', path: 'direct', mode: 'loop' },
    'freeze-fallen': {
      key: 'reactionFreezeFallen',
      stance: 'stand',
      path: 'direct',
      mode: 'loop',
      span: 4.8
    },
    'flee-enter': { key: 'reactionFleeEnter', stance: 'stand', path: 'direct', mode: 'once' },
    'flee-run': { key: 'reactionFleeRun', stance: 'stand', path: 'direct', mode: 'distance' }
  };
  /* Strafes and diagonals (Ivan 2026-12-15): the battle's 8-way families, sector 0..7 clockwise from his
     facing (0 forward, 2 right, 4 back, 6 left). Forward (0) and back (4) are above; sprint stays forward only.
     The runtime picks the sector from his ground velocity against the way he faces (aim when he has one). */
  var SECTOR = { 1: 'fwd-right', 2: 'right', 3: 'back-right', 5: 'back-left', 6: 'left', 7: 'fwd-left' };
  [
    ['walk', 'walk', 'stand'],
    ['run', 'run', 'stand'],
    ['crouch-walk', 'crouch', 'crouch'],
    ['crouch-run', 'crouchRun', 'crouch']
  ].forEach(function (f) {
    Object.keys(SECTOR).forEach(function (d) {
      L[f[0] + '-' + SECTOR[d]] = { key: f[1] + d, stance: f[2], path: 'direct', mode: 'distance' };
    });
  });
  L['crouch-run-back'] = { key: 'crouchRun4', stance: 'crouch', path: 'direct', mode: 'distance' };
  /* Aiming while he walks (Ivan 2026-12-15, item 3): the battle's own state machine, the rifle up (aim over the
     upper body) on the walk family in each sector, so the legs and the shouldered rifle are the 3D battle's own
     blend. dir: the sector he steps toward, the root moved that way while he faces forward. */
  [
    ['aim-walk', 'walk', 'stand'],
    ['crouch-aim-walk', 'crouch', 'crouch']
  ].forEach(function (f) {
    for (var d = 0; d < 8; d++)
      L[f[0] + (d === 0 ? '' : d === 4 ? '-back' : '-' + SECTOR[d])] = {
        key: f[1] + d,
        stance: f[2],
        path: 'state',
        move: true,
        aim: true,
        dir: d,
        mode: 'distance'
      };
  });

  // Deaths, direct, once; a falling man needs a wider frame (same scale).
  [
    'deathFront',
    'deathBack',
    'deathSide',
    'deathBackHeadKnees',
    'deathBackOneKnee',
    'deathHitGround',
    'deathChestKnees',
    'deathHeadKnees',
    'deathFrontHeadKnees',
    'deathCrouch',
    'deathCrouched',
    'deathProne',
    'deathRunning'
  ].forEach(function (k) {
    var name = k.replace(/[A-Z]/g, function (c) {
      return '-' + c.toLowerCase();
    });
    L[name] = {
      key: k,
      stance:
        k === 'deathProne' ? 'prone' : k === 'deathCrouch' || k === 'deathCrouched' ? 'crouch' : 'stand',
      noBipod: true, // the battle folds a bipod when he dies
      path: 'direct',
      mode: 'once',
      span: 4.8
    };
  });
  /* Clips the battle's table (battle/modules/53-fbx-clip-table.js) does not use, added for baking only:
     bake.mjs puts them into BattleFbxClips.clips before the backend loads, so the game's table and clip pack
     are unchanged. key -> [Assets/animations file, loops]; not looping, so the hips keep their travel. */
  var EXTRA = {
    proneRollRight: ['Rifle Prone Rolling Right - Prone Roll', 0],
    rollLeftAim: ['Rolling Left While Aiming Rifle - Roll Left', 0]
  };
  /* Prone rolls (Ivan 2026-12-15, #977 7749148003), a player-only Lab action. Auditioned against the Game Blend
     versions (US / GE, last frame against prone-idle, hips aligned): Rifle Prone Rolling Right IoU 0.72 / 0.91
     (blend 0.63 / 0.74); Rolling Left While Aiming Rifle 0.72 / 0.91 (blend 0.72 / 0.89, a tilted rifle at its
     start). Both start and end face-down prone, roll over the back with the rifle in both hands, and carry the
     hips 1.0 m right / 1.1 m left with under 0.02 m forward drift: the authentic left clip, no mirror. span 4.8:
     the frame follows his hips (root offsets per frame). */
  L['prone-roll-right'] = {
    key: 'proneRollRight',
    stance: 'prone',
    path: 'direct',
    mode: 'once',
    span: 4.8,
    noBipod: true
  };
  L['prone-roll-left'] = {
    key: 'rollLeftAim',
    stance: 'prone',
    path: 'direct',
    mode: 'once',
    span: 4.8,
    noBipod: true
  };
  /* Roles (Ivan 2026-12-16, scout slice): which soldier the battle builds (BattleSoldierModel.createSoldier role:
     the FBX backend's MODEL_SETS picks his model) and the weapon kind he is issued (battle/squad-ai.js
     LOADOUTS primary; BattleWeapons.PROFILES turns it into the side's own model). The animation state only
     treats a pistol differently, so every long-gun role plays the same clips: the library is shared.
     out / to: where bake.mjs writes the masters and export.mjs the gameplay sheets (the rifleman's are the
     original paths). */
  var MEDIC_KEYS = { idle: 'pistolIdle', aim: 'pistolIdle', fire: 'pistolIdle' };
  ['crouch-idle', 'crouch-aim', 'crouch-fire'].forEach(function (n) {
    MEDIC_KEYS[n] = 'pistolKneel';
  });
  [
    ['walk', 'pistolWalk'],
    ['aim-walk', 'pistolWalk'],
    ['run', 'pistolRun']
  ].forEach(function (f) {
    for (var d = 0; d < 8; d++)
      MEDIC_KEYS[f[0] + (d === 0 ? '' : d === 4 ? '-back' : '-' + SECTOR[d])] = f[1] + d;
  });
  /* Diagonals in the pistol pose (Ivan 2026-12-17, Braid nit 1): the battle's pistol walk and run are 4-way (its
     diagonals reuse forward / backward), so the baked diagonals were copies that slid. The library's own pistol
     arc takes (aimed pistol, forward or backward, curving left or right) give him real diagonal legs with the
     pistol up. Baker only (extraClips), as the prone rolls. 'turn': the arc's own yaw removed (the battle's turn clips), so he runs straight on the sheet. */
  EXTRA.pistolRunArcL = ['Run Arc Left With An Aimed Pistol - Pistol Run Arc', 1, 'turn'];
  EXTRA.pistolRunArcR = ['Run Arc Right With An Aimed Pistol - Pistol Run Arc', 1, 'turn'];
  EXTRA.pistolRunBackArcL = [
    'Run Backward Arc Left With An Aimed Pistol - Pistol Run Backward Arc',
    1,
    'turn'
  ];
  EXTRA.pistolRunBackArcR = [
    'Run Backward Arc Right With An Aimed Pistol - Pistol Run Backward Arc',
    1,
    'turn'
  ];
  EXTRA.pistolWalkArcL = ['Walk Arc Left With An Aimed Pistol - Pistol Walk Arc', 1, 'turn'];
  EXTRA.pistolWalkArcR = ['Walk Arc Right With An Aimed Pistol - Pistol Walk Arc', 1, 'turn'];
  EXTRA.pistolWalkBackArcL = [
    'Walk Backward Arc Left With An Aimed Pistol - Pistol Walk Backward Arc',
    1,
    'turn'
  ];
  EXTRA.pistolWalkBackArcR = [
    'Walk Backward Arc Right With An Aimed Pistol - Pistol Walk Backward Arc',
    1,
    'turn'
  ];
  // His stance changes between standing and kneeling, pistol up (the library's own pistol takes).
  EXTRA.pistolKneelDown = ['Pistol Standing To Kneeling - Pistol Stand To Kneel', 0];
  EXTRA.pistolKneelUp = ['Pistol Kneeling To Standing - Pistol Kneel To Stand', 0];
  [
    ['run', 'pistolRun'],
    ['walk', 'pistolWalk'],
    ['aim-walk', 'pistolWalk']
  ].forEach(function (f) {
    MEDIC_KEYS[f[0] + '-fwd-right'] = f[1] + 'ArcR';
    MEDIC_KEYS[f[0] + '-fwd-left'] = f[1] + 'ArcL';
    MEDIC_KEYS[f[0] + '-back-right'] = f[1] + 'BackArcR';
    MEDIC_KEYS[f[0] + '-back-left'] = f[1] + 'BackArcL';
  });
  /* Strafes in the pistol pose (Ivan 2026-12-18, #905): the library's pistol strafes turn the whole man side-on
     to his travel, so from above he strafes angled. Each is now one full-body 3D pose: the rifle strafe's legs
     (hips and legs, stride and ground speed) with the pistol's aimed upper body, built on the skeleton by the
     shared battle/fbx-strafe-blend.js and baked as one figure. key -> { legs, upper }: battle clip keys
     (53-fbx-clip-table.js); the manifest records both source FBX and the blend module as this sheet's inputs. */
  var BLENDS = {
    pistolStrafeWalkR: { legs: 'walk2', upper: 'pistolIdle' },
    pistolStrafeWalkL: { legs: 'walk6', upper: 'pistolIdle' },
    pistolStrafeRunR: { legs: 'run2', upper: 'pistolIdle' },
    pistolStrafeRunL: { legs: 'run6', upper: 'pistolIdle' }
  };
  [
    ['walk', 'Walk'],
    ['aim-walk', 'Walk'],
    ['run', 'Run']
  ].forEach(function (f) {
    MEDIC_KEYS[f[0] + '-right'] = 'pistolStrafe' + f[1] + 'R';
    MEDIC_KEYS[f[0] + '-left'] = 'pistolStrafe' + f[1] + 'L';
  });
  /* His diagonals and everything crouched, the same way (Ivan 2026-12-23: his strafes still looked funny). The
     diagonals were the library's pistol arcs, which curve: his trunk swung through each step. Crouched he played
     the rifleman's clips, twisted side-on behind a rifle he does not carry, and his head jumped 40 cm aside as he
     set off from the pistol kneel; the crouched run's diagonals were copies of its straight sheet, so they take
     the crouched walk's diagonal legs. Legs: the rifle families by sector; upper: the pistol stand or kneel. */
  [1, 3, 5, 7].forEach(function (d) {
    [
      ['walk', 'Walk', 'walk'],
      ['aim-walk', 'Walk', 'walk'],
      ['run', 'Run', 'run']
    ].forEach(function (f) {
      BLENDS['pistolStep' + f[1] + d] = { legs: f[2] + d, upper: 'pistolIdle' };
      MEDIC_KEYS[f[0] + '-' + SECTOR[d]] = 'pistolStep' + f[1] + d;
    });
  });
  for (var low = 0; low < 8; low++) {
    BLENDS['pistolLowWalk' + low] = { legs: 'crouch' + low, upper: 'pistolKneel' };
    BLENDS['pistolLowRun' + low] = { legs: (low % 2 ? 'crouch' : 'crouchRun') + low, upper: 'pistolKneel' };
    var way = low === 0 ? '' : low === 4 ? '-back' : '-' + SECTOR[low];
    MEDIC_KEYS['crouch-walk' + way] = MEDIC_KEYS['crouch-aim-walk' + way] = 'pistolLowWalk' + low;
    MEDIC_KEYS['crouch-run' + way] = 'pistolLowRun' + low;
  }
  MEDIC_KEYS['stand-to-crouch'] = 'pistolKneelDown';
  MEDIC_KEYS['crouch-to-stand'] = 'pistolKneelUp';
  MEDIC_KEYS.sprint = 'pistolRun0'; // no pistol sprint in the library: his run, faster
  /* Riders on a truck's benches (Ivan 2026-12-25, troop trucks in the Defold game): main's seated takes
     (Assets/animations/Truck - Sitting *.fbx, the 5 km map's riders). Baker only (extraClips); the truck baker
     (tools/sprite-baker/truck.mjs) sits them on the benches, so no battle clip or atlas book changes. */
  EXTRA.truckSit1 = ['Truck - Sitting 1', 1];
  EXTRA.truckSit2 = ['Truck - Sitting 2', 1];
  EXTRA.truckSit3 = ['Truck - Sitting 3', 1];
  [
    ['truck-sit-1', 'truckSit1'],
    ['truck-sit-2', 'truckSit2'],
    ['truck-sit-3', 'truckSit3']
  ].forEach(function (c) {
    L[c[0]] = { key: c[1], stance: 'crouch', path: 'direct', mode: 'loop', noBipod: true };
  });
  /* His care poses (Ivan 2026-12-16): Mixamo motions the owner supplied, staged for the bake only and never
     committed (bake.mjs --anim-dir). only: baked for these roles alone, so no other role's library changes. */
  EXTRA.careDevice = ['Working_On_Device', 1];
  EXTRA.careHold = ['Holding_Down', 1];
  EXTRA.careInspect = ['Kneeling_Inspecting', 1];
  L['treat'] = {
    key: 'careDevice',
    stance: 'crouch',
    path: 'direct',
    mode: 'loop',
    only: ['medic'],
    staged: true,
    holster: true
  };
  L['treat-press'] = {
    key: 'careHold',
    stance: 'crouch',
    path: 'direct',
    mode: 'loop',
    only: ['medic'],
    staged: true,
    holster: true
  };
  L['treat-check'] = {
    key: 'careInspect',
    stance: 'crouch',
    path: 'direct',
    mode: 'loop',
    only: ['medic'],
    staged: true,
    holster: true
  };
  var ROLES = {
    rifleman: { weapon: 'rifle', out: 'out', to: 'braid/sprites/rifleman' }, // US M1 Garand, GE Kar98k
    scout: {
      weapon: 'carbine',
      out: 'out-scout',
      to: 'braid/sprites/scout',
      set: 'playable', // a playable unit: only what atlas.js can pick (Ivan 2026-12-16)
      // the manifest's faction labels (the rifleman's are factions below)
      labels: { us: 'US scout, M1 Carbine', ge: 'German scout, FG 42' }
    }, // US M1 Carbine, GE FG 42
    sergeant: {
      weapon: 'smg', // squad-ai.js LOADOUTS: smg primary (US Thompson, GE MP40); the holstered pistol is not drawn
      out: 'out-sergeant',
      to: 'braid/sprites/sergeant',
      set: 'playable',
      labels: { us: 'US sergeant, Thompson', ge: 'German sergeant, MP40' }
    },
    gunner: {
      weapon: 'lmg', // squad-ai.js LOADOUTS: lmg primary (US M1919A6, GE MG 42); the backend swaps in the deployed
      // bipod while he is prone, as in the battle; the holstered pistol is not drawn
      out: 'out-gunner',
      to: 'braid/sprites/gunner',
      set: 'playable',
      labels: { us: 'US gunner, M1919A6', ge: 'German gunner, MG 42' }
    },
    /* The medic (Ivan 2026-12-16): the rifleman's mesh and rig, the game's pistol (PROFILES pistol: M1911A1 /
       P38) in hand, a satchel on the hip and a white cross on the helmet top (kit, bake.html). keys: the clips he
       plays instead of the rifle ones, the battle's own pistol library (53-fbx-clip-table.js pistolIdle,
       pistolKneel and the 4-way pistolWalk / pistolRun families, diagonals as the battle maps them); every other
       clip is the rifle one with the pistol in hand, as the battle draws a pistol man. set: the playable set plus
       his care poses. */
    medic: {
      model: 'rifleman',
      weapon: 'pistol',
      kit: 'medic',
      /* His pistol's support-hand solve (render pass) carries a little state from one render to the next and, in
         a few care poses, takes ~35 renders to settle; the bake's two-equal-renders guard waits up to this many. */
      tries: 60,
      out: 'out-medic',
      to: 'braid/sprites/medic',
      set: 'medic',
      labels: { us: 'US medic, M1911A1', ge: 'German medic, P38' },
      keys: MEDIC_KEYS
    }
  };
  /* The playable set (Ivan 2026-12-16): every clip braid/atlas.js can pick for a man the player may possess:
     AI locomotion (the 8-sector walk / run / crouch-walk / crouch-run families, sprint, prone crawl and back),
     the stance poses (idle, aim, fire, reload per stance), the stance changes, the deaths drawCorpse keeps (a fall
     of 1.3 m at most), and the player-only aim-walk families and prone rolls. Not in it (atlas.js never picks
     them): idle variants, turns, throws, hits, flinches, reactions, death-back-one-knee, death-running.
     tools/sprite-baker/inventory.mjs derives the same groups from atlas.js's rules. */
  var FAM = function (f) {
    return [f, f + '-back'].concat(
      Object.keys(SECTOR).map(function (d) {
        return f + '-' + SECTOR[d];
      })
    );
  };
  var PLAYABLE = []
    .concat(FAM('walk'), FAM('run'), FAM('crouch-walk'), FAM('crouch-run'), [
      'sprint',
      'prone-crawl',
      'prone-back'
    ])
    .concat(['idle', 'aim', 'crouch-idle', 'crouch-aim', 'prone-idle'])
    .concat(['fire', 'crouch-fire', 'prone-fire', 'reload', 'crouch-reload', 'prone-reload'])
    .concat(['stand-to-crouch', 'crouch-to-stand', 'crouch-to-prone', 'prone-to-crouch'])
    .concat(
      [
        'back',
        'back-head-knees',
        'chest-knees',
        'crouch',
        'crouched',
        'front',
        'front-head-knees',
        'head-knees',
        'hit-ground',
        'prone',
        'side'
      ].map(function (d) {
        return 'death-' + d;
      })
    )
    .concat(FAM('aim-walk'), FAM('crouch-aim-walk'), ['prone-roll-left', 'prone-roll-right']);
  return {
    roles: ROLES,
    sets: { playable: PLAYABLE, medic: PLAYABLE.concat(['treat', 'treat-press', 'treat-check']) },
    clips: L,
    extraClips: EXTRA,
    blends: BLENDS,
    factions: { us: { label: 'US paratrooper, M1 Garand' }, ge: { label: 'German paratrooper, Kar98k' } },
    SECTOR: SECTOR,
    POC: ['idle', 'walk', 'crouch-walk', 'prone-crawl', 'aim', 'reload'],
    SPAN: 3.2
  };
});
