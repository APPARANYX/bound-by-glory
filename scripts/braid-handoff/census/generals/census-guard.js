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

module.exports = {
  refuse: refuse,
  gateHash: gateHash,
  validateRun: validateRun,
  checkGate: checkGate,
  checkMeasured: checkMeasured
};
