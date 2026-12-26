'use strict';
/* Strict-mode guards shared by the momentum and principles census command lines (G0, Sol 8056982906: `blind > 0`, empty
 * denominators and changed gate hashes fail closed). A census that cannot judge must not look like one that passed:
 * every path below exits nonzero and says why. Exit 2 means "cannot judge" (empty, blind, wrong gate, bad option);
 * exit 1 stays for a rule or identity that failed. */
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

function refuse(msg) {
  console.error('REFUSED: ' + msg);
  process.exit(2);
}

var gateHash = file => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12);

/* The options of a run, checked before a single battle is played. Returns the numbers the run uses. */
function validateRun(A, arms, respawnDefault) {
  var respawns = String(A.respawn === undefined ? respawnDefault : A.respawn).split(',');
  respawns.forEach(function (r) {
    if (r !== 'off' && r !== 'on') refuse('--respawn takes off, on or off,on, not "' + r + '"');
  });
  if (new Set(respawns).size !== respawns.length)
    refuse('--respawn lists a setting twice: ' + respawns.join(','));
  // A bare --seconds/--seed-offset is true to the argument parser; +true is 1, a one-second run or a held-out set.
  if (A.seconds === true) refuse('--seconds needs a value');
  if (A['seed-offset'] === true) refuse('--seed-offset needs a value');
  var seconds = A.seconds === undefined ? 600 : +A.seconds;
  if (!(seconds > 0) || !isFinite(seconds)) refuse('--seconds must be a positive number, not ' + A.seconds);
  var off = A['seed-offset'] === undefined ? 0 : +A['seed-offset'];
  if (!isFinite(off) || Math.floor(off) !== off || off < 0)
    refuse('--seed-offset must be a whole number of 0 or more, not ' + A['seed-offset']);
  var names = arms.map(a => a.split(':')[0]);
  names.forEach(function (n, i) {
    if (!n) refuse('an --arm has no name: "' + arms[i] + '"');
    if (names.indexOf(n) !== i)
      refuse('two arms are called "' + n + '": their battles would be merged into one');
  });
  Object.keys(A.root || {}).forEach(function (n) {
    if (names.indexOf(n) < 0)
      refuse(
        '--root ' +
          n +
          '=... names no --arm (arms: ' +
          names.join(', ') +
          '): that arm would run on this checkout'
      );
    if (!fs.existsSync(path.join(A.root[n], 'braid', 'world.js')))
      refuse('--root ' + n + '=' + A.root[n] + ' has no braid/world.js');
  });
  return { respawns: respawns, seconds: seconds, off: off };
}

/* A result file judged against a gate other than the one it was made for. --strict never allows it. */
function checkGate(doc, gateFile, A, label) {
  var now = gateHash(gateFile);
  if (doc.gate === now) return now;
  var what =
    'the results (' +
    label +
    ') were made for gate ' +
    (doc.gate || 'none recorded') +
    ', this judgement uses ' +
    now;
  if (A.strict) refuse('GATE CHANGED AFTER THE RUN under --strict: ' + what);
  if (!A['allow-gate-change'])
    refuse('GATE CHANGED AFTER THE RUN: ' + what + '. Re-run, or pass --allow-gate-change.');
  console.log(
    'GATE CHANGED AFTER THE RUN (allowed by --allow-gate-change; say so wherever this is quoted): ' + what
  );
  return now;
}

/* An aggregate that measured nothing, or could not see the generals, is no baseline and no arm. */
function checkMeasured(agg, label) {
  if (!agg || !(agg.battles > 0)) refuse(label + ' has no battles');
  var m = agg.momentum || agg; // the principles aggregate nests the momentum one
  if (!(m.windows > 0)) refuse(label + ' measured no axis window: nothing to judge');
  if (m.blind > 0)
    refuse(label + ' is blind: ' + m.blind + ' samples where a general had no brief (intention off?)');
}

/* ---- frozen held-out sets (census-sets.json) ----
   A set is the census's setups at a seed offset, frozen with a hash of its battles. It is judged once per head: a run on it must be
   the whole set (no --only, respawn off and on, 600 s, the reset check) and must name the head it judges; the result records the set
   hash, the sets file hash and the head. A judgement refuses a result from another set or another sets file, or one that is not a
   frozen run. There is no dry-run flag: a dry run on the real seeds would spend them. The check uses a test sets file
   (CENSUS_SETS), whose results the real judgement refuses. If the census's own cases change, the frozen battles no longer match
   and every judgement refuses. */
var HEAD = /^[0-9a-f]{7,40}$/;
var setsFile = () => process.env.CENSUS_SETS || path.join(__dirname, 'census-sets.json');
var fileHash = () => crypto.createHash('sha1').update(fs.readFileSync(setsFile())).digest('hex').slice(0, 12);

function battlesOf(M, offset, names) {
  var known = { scenario: 1, seed: 1, squads: 1, enemySquads: 1 };
  return M.CASES.filter(c => !names || names.indexOf(c[0]) >= 0).map(c => {
    var b = {
      name: c[0],
      scenario: c[1].scenario,
      seed: c[1].seed + offset,
      squads: c[1].squads,
      enemySquads: c[1].enemySquads
    };
    // A case is more than these four fields: any other option (config, duration, trucks, ...) changes the battle too.
    // Keep it out of the frozen name/seed fields but in the hash, so an edited case cannot pass as the frozen one.
    var extra = {};
    Object.keys(c[1])
      .sort()
      .forEach(k => {
        if (!known[k]) extra[k] = c[1][k];
      });
    if (Object.keys(extra).length) b.extra = extra;
    return b;
  });
}
var setHash = battles => crypto.createHash('sha1').update(JSON.stringify(battles)).digest('hex').slice(0, 12);

var battleKey = b => [b.scenario, b.seed, b.squads, b.enemySquads].join('|');

/* The frozen set called name: its offset, cases and hash, verified against the cases the census would play now. A set made of blocks
   (Sol 8073001308: the G2 validation is g1-reserve and two new untouched blocks) is judged as one: its hash is the hash of its blocks'
   hashes, each block is verified as a set, and no two blocks play the same scenario, seed and size. */
function frozenSet(name, M) {
  var file = JSON.parse(fs.readFileSync(setsFile(), 'utf8'));
  var def = file.sets[name];
  if (!def)
    refuse(
      'no frozen set called "' + name + '" in the sets file (' + Object.keys(file.sets).join(', ') + ')'
    );
  if (def.blocks) {
    var seen = {};
    var blocks = def.blocks.map(function (b) {
      var bd = file.sets[b];
      if (!bd || bd.blockOf !== name || bd.blocks)
        refuse('the frozen set "' + name + '" lists "' + b + '", which is not a block of it');
      var f = frozenSet(b, M);
      battlesOf(M, f.offset, f.cases).forEach(function (x) {
        if (seen[battleKey(x)])
          refuse('the blocks of "' + name + '" play the same battle twice (' + battleKey(x) + ')');
        seen[battleKey(x)] = 1;
      });
      return { name: b, offset: f.offset, hash: f.hash, cases: f.cases };
    });
    var all = setHash(blocks.map(b => b.hash));
    if (all !== def.hash)
      refuse(
        'frozen set "' + name + '" no longer matches its blocks (hash ' + all + ', frozen ' + def.hash + ')'
      );
    return {
      name: name,
      offset: null,
      offsets: blocks.map(b => b.offset),
      hash: def.hash,
      cases: null,
      file: fileHash(),
      blocks: blocks
    };
  }
  var battles = battlesOf(M, def.seedOffset, def.cases);
  if (setHash(battles) !== def.hash || JSON.stringify(battles) !== JSON.stringify(def.battles))
    refuse(
      'frozen set "' +
        name +
        '" no longer matches the census cases (hash ' +
        setHash(battles) +
        ', frozen ' +
        def.hash +
        '): the set was edited or the cases changed'
    );
  return { name: name, offset: def.seedOffset, hash: def.hash, cases: def.cases || null, file: fileHash() };
}

/* The arm options that are the frozen battle's own setup, not a candidate's behaviour. The worker applies arm options after the case,
   so any of these in --arm would silently replace the frozen seed, scenario, size, respawn setting or length. */
var FROZEN_ARM_OPTS = { scenario: 1, seed: 1, squads: 1, enemySquads: 1, respawn: 1, duration: 1 };
function checkFrozenArm(opts, label) {
  Object.keys(FROZEN_ARM_OPTS).forEach(function (k) {
    if (opts && opts[k] !== undefined) refuse(label + ' sets ' + k + ' in --arm; a frozen battle fixes it');
  });
}

/* The flags and truck setting a cumulative-gate arm name stands for. A run may not be called six-arm just because its names are
   present: an @t2 arm that ran trucks 0, or a candidate with the G2 flags off, would judge a different battle under the cell's
   name. Names outside this set (extra arms) are not constrained. */
var FROZEN_ARM_ROLE = {
  baseline: {},
  g1only: { axisLedger: true },
  cand: { axisLedger: true, defendObserve: true, pullBackObserve: true },
  flagoff: {}
};
function checkFrozenArmRole(opts, name, label) {
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) refuse(label + ' has no arm options');
  var t2 = /@t2$/.test(name),
    want = FROZEN_ARM_ROLE[name.replace(/@t2$/, '')];
  if (t2 ? opts.trucks !== 2 : opts.trucks !== undefined && opts.trucks !== 0)
    refuse(label + ' must run ' + (t2 ? 'trucks=2' : 'trucks 0') + ', not trucks=' + opts.trucks);
  if (!want) return;
  ['axisLedger', 'defendObserve', 'pullBackObserve'].forEach(function (k) {
    if (opts[k] !== undefined && ![true, false, 0, 1].includes(opts[k])) refuse(label + ' invalid flag ' + k);
    var got = opts[k] === true || opts[k] === 1;
    if (got !== !!want[k]) refuse(label + ' must run with ' + k + '=' + (want[k] ? 'true' : 'false'));
  });
}

/* The options of a run on a frozen set (null when the run is not on one). armOpts: the parsed --arm options, so none of them can
   replace the frozen battle's setup. */
function validateFrozen(A, M, armOpts, armNames) {
  if (A.frozen === undefined) return null;
  var f = frozenSet(A.frozen, M);
  var def = JSON.parse(fs.readFileSync(setsFile(), 'utf8')).sets[A.frozen];
  if (def.spent) refuse('the frozen set "' + A.frozen + '" is spent: ' + def.spent);
  if (def.blockOf)
    refuse(
      'the frozen set "' +
        A.frozen +
        '" is one block of "' +
        def.blockOf +
        '": it is run only as part of it (--frozen ' +
        def.blockOf +
        ')'
    );
  (def.blocks || []).forEach(function (b) {
    var bd = JSON.parse(fs.readFileSync(setsFile(), 'utf8')).sets[b];
    if (bd.spent) refuse('the block "' + b + '" of "' + A.frozen + '" is spent: ' + bd.spent);
  });
  if (A.only) refuse('--only on a frozen set: the whole set is judged or none of it');
  if (A.respawn !== undefined && A.respawn !== 'off,on')
    refuse('--respawn on a frozen set: both settings are judged');
  if (A['seed-offset'] !== undefined && +A['seed-offset'] !== f.offset)
    refuse('--seed-offset ' + A['seed-offset'] + " is not the frozen set's " + f.offset);
  if (!HEAD.test(String(A.head || ''))) refuse('a frozen set is judged for a head: pass --head <sha>');
  (armOpts || []).forEach(function (opts, i) {
    checkFrozenArm(opts, 'a frozen run arm ' + (i + 1));
  });
  if (def.requireGated && String(A.gated || '') !== String(A.head))
    refuse(
      'the frozen set "' +
        A.frozen +
        '" is run only for a head Kit has gated: pass --gated <that head>, equal to --head'
    );
  var need = (def.requireArms || []).filter(n => (armNames || []).indexOf(n) < 0);
  if (need.length)
    refuse(
      'the frozen set "' +
        A.frozen +
        '" needs the arms ' +
        def.requireArms.join(', ') +
        '; missing ' +
        need.join(', ')
    );
  if (
    def.requireArmRoles &&
    (!armOpts || armOpts.length !== armNames.length || new Set(armNames).size !== armNames.length)
  )
    refuse('incomplete or duplicate arm options');
  if (def.requireArmRoles)
    (armNames || []).forEach(function (n, i) {
      if (FROZEN_ARM_ROLE[n.replace(/@t2$/, '')]) checkFrozenArmRole(armOpts[i], n, 'a frozen run arm ' + n);
    });
  f.head = String(A.head);
  return f;
}

/* A result file may be judged as a gate run only if it is a whole frozen set, for a head, from this sets file, and the same set as its baseline. */
function checkFrozenResult(doc, M, label, want) {
  var f = doc.frozen;
  if (!f) refuse(label + ' is not a run on a frozen set (no "frozen" record): not a gate run');
  if (!f.head) refuse(label + ' records no head');
  if (!HEAD.test(String(f.head))) refuse(label + ' records an invalid head: ' + f.head);
  var now = frozenSet(f.name, M);
  if (now.hash !== f.hash)
    refuse(label + ' was made on set ' + f.name + ' ' + f.hash + ', which is now ' + now.hash);
  if (f.file !== now.file)
    refuse(label + ' was made against another sets file (' + f.file + ', now ' + now.file + ')');
  if (want && (f.name !== want.name || f.hash !== want.hash))
    refuse(label + ' is on set ' + f.name + ' ' + f.hash + ', not ' + want.name + ' ' + want.hash);
  if (now.blocks) {
    if (JSON.stringify(f.blocks) !== JSON.stringify(now.blocks))
      refuse(label + ' records other blocks than the set "' + now.name + '" has');
    if (JSON.stringify(doc.seedOffsets) !== JSON.stringify(now.offsets))
      refuse(
        label +
          ' was run at seed offsets ' +
          JSON.stringify(doc.seedOffsets) +
          ', not ' +
          JSON.stringify(now.offsets)
      );
  } else {
    if (f.offset !== now.offset)
      refuse(label + ' records seed offset ' + f.offset + ', the set is ' + now.offset);
    if (doc.seedOffset !== now.offset)
      refuse(label + ' was run at seed offset ' + doc.seedOffset + ', not ' + now.offset);
  }
  if (doc.seconds !== 600) refuse(label + ' was not run at 600 s (seconds ' + doc.seconds + ')');
  var expected = (
    now.blocks
      ? now.blocks.reduce(
          (a, b) => a.concat(battlesOf(M, b.offset, b.cases).map(x => b.name + ':' + x.name)),
          []
        )
      : battlesOf(M, now.offset, now.cases).map(b => b.name)
  ).sort();
  var def = JSON.parse(fs.readFileSync(setsFile(), 'utf8')).sets[f.name];
  var complete = def && def.requireArms && def.requireArms.every(n => doc.arms && doc.arms[n]);
  if (def && def.requireArmRoles && complete)
    Object.keys(doc.arms).forEach(n => {
      if (Object.hasOwn(FROZEN_ARM_ROLE, n.replace(/@t2$/, '')))
        checkFrozenArmRole(doc.arms[n].opts, n, label + ' arm ' + n);
    });
  Object.keys(doc.arms || {}).forEach(function (n) {
    var arm = doc.arms[n] || {};
    checkFrozenArm(arm.opts, label + ' arm ' + n);
    ['off', 'on'].forEach(function (r) {
      var rd = arm.respawn && arm.respawn[r];
      if (!rd) refuse(label + ' arm ' + n + ' has no respawn ' + r + ' battles: the frozen set has both');
      var got = Object.keys(rd.cases || {}).sort();
      if (got.length !== expected.length || got.some((k, i) => k !== expected[i]))
        refuse(
          label +
            ' arm ' +
            n +
            ' respawn ' +
            r +
            ' is not the whole frozen set: ' +
            got.join(',') +
            ' (needs ' +
            expected.join(',') +
            ')'
        );
    });
  });
  return f;
}

// Bind recorded arms to their names and run metadata. Detect accidental edits,
// including replaced aggregates. This checksum does not authenticate the author.
function armDigest(doc) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([doc.frozen, doc.g1Gate, doc.g2Gate, doc.arms]))
    .digest('hex');
}
module.exports = {
  armDigest: armDigest,
  battlesOf: battlesOf,
  battleKey: battleKey,
  setHash: setHash,
  frozenSet: frozenSet,
  setsFile: setsFile,
  validateFrozen: validateFrozen,
  checkFrozenResult: checkFrozenResult,
  refuse: refuse,
  gateHash: gateHash,
  validateRun: validateRun,
  checkGate: checkGate,
  checkMeasured: checkMeasured
};
