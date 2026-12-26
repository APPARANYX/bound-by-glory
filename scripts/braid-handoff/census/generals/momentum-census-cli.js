'use strict';
/* Command line of momentum-census.js: arms, parallel workers, compare, gate, identity. See that file's header. */
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var cp = require('child_process');
var G = require('./census-guard.js');
var GATE = path.join(__dirname, 'momentum-gate.json');

function parseOpts(text) {
  var o = {};
  (text || '')
    .split(',')
    .filter(Boolean)
    .forEach(function (kv) {
      var p = kv.split('='),
        v = p.slice(1).join('=');
      o[p[0]] = v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(+v) ? +v : v;
    });
  return o;
}

function args(argv) {
  var out = { arm: [], flags: {} };
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (a.slice(0, 2) !== '--') continue;
    var k = a.slice(2),
      v = argv[i + 1] && argv[i + 1].slice(0, 2) !== '--' ? argv[++i] : true;
    if (k === 'arm') out.arm.push(v);
    else if (k === 'compare' || k === 'identical') {
      out[k] = [v, argv[++i]];
    } else out[k] = v;
  }
  return out;
}

function hash(trace) {
  return crypto.createHash('sha1').update(JSON.stringify(trace.samples)).digest('hex').slice(0, 12);
}

/* A worker: one battle, one respawn setting, one arm. Prints its result as one JSON line. */
function worker(M, job) {
  var c = M.CASES.filter(function (x) {
    return x[0] === job.name;
  })[0];
  var opts = Object.assign({}, c[1], { respawn: job.respawn }, job.opts);
  var t0 = Date.now();
  var trace = M.record(opts, job.seconds);
  var res = M.analyse(trace);
  res.hash = hash(trace);
  res.ms = Date.now() - t0;
  if (job.traces) {
    fs.mkdirSync(job.traces, { recursive: true });
    fs.writeFileSync(
      path.join(job.traces, job.arm + '-' + job.name + '-' + (job.respawn ? 'on' : 'off') + '.json'),
      JSON.stringify(trace)
    );
  }
  process.stdout.write('RESULT ' + JSON.stringify(res) + '\n');
}

function runJobs(jobs, nproc) {
  return new Promise(function (resolve) {
    var results = new Array(jobs.length),
      next = 0,
      running = 0,
      done = 0;
    function launch() {
      while (running < nproc && next < jobs.length) {
        (function (i) {
          running++;
          var child = cp.spawn(process.execPath, [__filename, '--worker', JSON.stringify(jobs[i])], {
            stdio: ['ignore', 'pipe', 'inherit']
          });
          var out = '';
          child.stdout.on('data', function (d) {
            out += d;
          });
          child.on('close', function (code) {
            running--;
            done++;
            var line = out.split('\n').filter(function (l) {
              return l.indexOf('RESULT ') === 0;
            })[0];
            if (code !== 0 || !line)
              throw new Error('worker failed: ' + JSON.stringify(jobs[i]) + ' exit ' + code);
            results[i] = JSON.parse(line.slice(7));
            console.error(
              '  ' +
                done +
                '/' +
                jobs.length +
                ' ' +
                jobs[i].arm +
                ' ' +
                jobs[i].name +
                ' respawn ' +
                (jobs[i].respawn ? 'on' : 'off') +
                ' ' +
                (results[i].ms / 1000).toFixed(0) +
                ' s'
            );
            if (done === jobs.length) resolve(results);
            else launch();
          });
        })(next++);
      }
    }
    launch();
  });
}

var ROWS = [
  ['blind', 'samples with no brief (census blind: must be 0)'],
  ['windows', 'axis windows (30 s)'],
  ['gaining', 'gaining'],
  ['bleeding', 'bleeding'],
  ['stalled', 'stalled'],
  ['mainBad', 'main effort stalled or bleeding'],
  ['longStalls', 'long stalls (90 s+), all axes'],
  ['mainLongStalls', 'long stalls, main effort'],
  ['lostInLong', 'men lost in long stalls'],
  ['lostBad', 'men lost in stalled or bleeding windows'],
  ['mainStuckAtEnd', 'main effort still stuck at the end'],
  ['longEndedTaken', 'long stalls that ended in the objective taken'],
  ['reinforceFailure', 'reinforce-failure: stalled main effort given more squads'],
  ['reinforceFresh', '  of those, a fresh respawn squad'],
  ['shifts', 'shift-weight: squads taken off a stalled main effort for another assault'],
  ['shiftToGaining', '  of those, to an axis that was gaining'],
  ['gainingOpen', 'gaining axes not yet taken'],
  ['gainingReinforced', '  of those, given more squads next 30 s'],
  ['focusChanges', 'main objective changes'],
  ['flipFlops', 'A to B to A inside 90 s'],
  ['culminations', 'culminations (the existing trigger)'],
  ['captures', 'objectives captured']
];

function table(label, arms) {
  var names = Object.keys(arms);
  var lines = [
    '| ' + label + ' | ' + names.join(' | ') + ' |',
    '| --- | ' +
      names
        .map(function () {
          return '---:';
        })
        .join(' | ') +
      ' |'
  ];
  ROWS.forEach(function (r) {
    lines.push(
      '| ' +
        r[1] +
        ' | ' +
        names
          .map(function (n) {
            return arms[n][r[0]];
          })
          .join(' | ') +
        ' |'
    );
  });
  var resp = ['nothing', 'reinforce', 'shift', 'reinforce and shift', 'abandon'];
  resp.forEach(function (k) {
    lines.push(
      '| main stalled or bleeding, response: ' +
        k +
        ' | ' +
        names
          .map(function (n) {
            return arms[n].response[k];
          })
          .join(' | ') +
        ' |'
    );
  });
  lines.push(
    '| do nothing share of main stalled or bleeding | ' +
      names
        .map(function (n) {
          return arms[n].doNothingPct + '%';
        })
        .join(' | ') +
      ' |'
  );
  lines.push(
    '| men lost in long stalls, share of men lost in bad windows | ' +
      names
        .map(function (n) {
          return arms[n].lostInLongPct + '%';
        })
        .join(' | ') +
      ' |'
  );
  return lines.join('\n');
}

function main(M) {
  var A = args(process.argv.slice(2));
  if (A.worker) return worker(M, JSON.parse(A.worker));
  if (A.compare || A.identical) return compare(M, A);
  var nproc = +(A.jobs || 4);
  var arms = A.arm.length ? A.arm : ['baseline:'];
  var V = G.validateRun(A, arms, 'off,on');
  var seconds = V.seconds,
    respawns = V.respawns;
  var cases = M.CASES.filter(function (c) {
    return !A.only || A.only.split(',').indexOf(c[0]) >= 0;
  });
  var jobs = [];
  arms.forEach(function (arm) {
    var name = arm.split(':')[0],
      opts = parseOpts(arm.split(':').slice(1).join(':'));
    respawns.forEach(function (r) {
      cases.forEach(function (c) {
        jobs.push({
          arm: name,
          opts: opts,
          respawn: r === 'on',
          name: c[0],
          seconds: seconds,
          traces: A.traces
        });
      });
    });
  });
  if (!jobs.length) {
    console.error('no battles selected: check --only, --respawn and --arm');
    process.exit(2);
  }
  if (!(nproc > 0)) {
    console.error('--jobs must be a positive number');
    process.exit(2);
  }
  console.error(jobs.length + ' battles, ' + nproc + ' at a time');
  runJobs(jobs, nproc).then(function (results) {
    var doc = { seconds: seconds, tool: 'momentum-census', gate: G.gateHash(GATE), arms: {} };
    jobs.forEach(function (j, i) {
      var a = doc.arms[j.arm] || (doc.arms[j.arm] = { opts: j.opts, respawn: {} });
      var r = a.respawn[j.respawn ? 'on' : 'off'] || (a.respawn[j.respawn ? 'on' : 'off'] = { cases: {} });
      r.cases[j.name] = results[i];
    });
    Object.keys(doc.arms).forEach(function (n) {
      Object.keys(doc.arms[n].respawn).forEach(function (r) {
        var cs = doc.arms[n].respawn[r].cases;
        doc.arms[n].respawn[r].aggregate = M.aggregate(
          Object.keys(cs).map(function (k) {
            return cs[k];
          })
        );
      });
    });
    var text = JSON.stringify(doc, null, 1) + '\n';
    if (A.json) fs.writeFileSync(A.json, text);
    ['off', 'on'].forEach(function (r) {
      var cols = {};
      Object.keys(doc.arms).forEach(function (n) {
        if (doc.arms[n].respawn[r]) cols[n] = doc.arms[n].respawn[r].aggregate;
      });
      if (Object.keys(cols).length)
        console.log(
          '\nrespawn ' +
            r +
            ' (' +
            Object.keys(Object.values(doc.arms)[0].respawn[r].cases).length +
            ' battles, ' +
            seconds +
            ' s)\n\n' +
            table('measure', cols)
        );
    });
  });
}

/* --compare a.json b.json [--gate rules.json] [--arm-a baseline --arm-b name]: every arm of b against the baseline of a. */
function compare(M, A) {
  var pair = A.identical || A.compare;
  var a = JSON.parse(fs.readFileSync(pair[0])),
    b = JSON.parse(fs.readFileSync(pair[1]));
  var ba = a.arms[A['arm-a'] || 'baseline'],
    names = Object.keys(b.arms).filter(function (n) {
      return !A['arm-b'] || n === A['arm-b'];
    });
  if (!ba) {
    console.error('no baseline arm named ' + (A['arm-a'] || 'baseline'));
    process.exit(2);
  }
  if (!names.length) {
    console.error('no arm to compare: check --arm-b');
    process.exit(2);
  }
  var failed = 0;
  if (A.identical) {
    // Flag off must be the baseline's battle, byte for byte (the off-flag rule): the sampled trace's hash, case by case.
    // Nothing compared, a battle the baseline lacks, a missing hash or a baseline battle not run is not "identical".
    var compared = 0,
      absent = [],
      noHash = [],
      notRun = [];
    names.forEach(function (n) {
      var armR = b.arms[n].respawn || {};
      // The baseline's respawn settings, not the arm's: an arm that did not run a whole setting must not escape notRun.
      Object.keys(ba.respawn || {}).forEach(function (r) {
        var ac = (armR[r] && armR[r].cases) || {};
        Object.keys((ba.respawn[r] && ba.respawn[r].cases) || {}).forEach(function (c) {
          if (!ac[c]) notRun.push(c + ' respawn ' + r);
        });
      });
      Object.keys(armR).forEach(function (r) {
        var cs = armR[r].cases;
        Object.keys(cs).forEach(function (c) {
          var base = ba.respawn[r] && ba.respawn[r].cases[c];
          if (!base) return absent.push(n + ' ' + c + ' respawn ' + r);
          if (typeof base.hash !== 'string' || !base.hash || typeof cs[c].hash !== 'string' || !cs[c].hash)
            return noHash.push(n + ' ' + c + ' respawn ' + r);
          compared++;
          var same = base.hash === cs[c].hash;
          if (!same) failed++;
          console.log(
            (same ? 'same ' : 'DIFF ') + n + ' ' + c + ' respawn ' + r + ' ' + base.hash + ' ' + cs[c].hash
          );
        });
      });
    });
    if (noHash.length)
      G.refuse(noHash.length + ' battles have no trace hash on one side: ' + noHash.slice(0, 3).join('; '));
    if (!compared)
      G.refuse('nothing compared: the two files share no battle (an empty comparison is not "identical")');
    if (absent.length)
      G.refuse(
        absent.length +
          ' battles of the arm are not in the baseline, so they were not compared: ' +
          absent.slice(0, 3).join('; ')
      );
    if (notRun.length && !A.subset)
      G.refuse(
        notRun.length +
          ' baseline battles were not run by the arm (pass --subset if comparing part of the set is the intent): ' +
          notRun.slice(0, 3).join('; ')
      );
    console.log(
      compared +
        ' battles compared' +
        (notRun.length ? ', ' + notRun.length + ' baseline battles not run (--subset)' : '')
    );
    console.log(
      failed
        ? failed + ' battles differ: the off flag does not restore the baseline'
        : 'identical: every battle is the baseline'
    );
    process.exit(failed ? 1 : 0);
  }
  var rules = A.gate ? JSON.parse(fs.readFileSync(A.gate)).rules : null;
  if (A.gate) {
    G.checkGate(a, A.gate, A, 'baseline file');
    G.checkGate(b, A.gate, A, 'arm file');
  }
  var judged = 0;
  names.forEach(function (n) {
    ['off', 'on'].forEach(function (r) {
      var x = ba.respawn[r],
        y = b.arms[n].respawn[r];
      if (!x || !y) return;
      G.checkMeasured(x.aggregate, 'the baseline (respawn ' + r + ')');
      G.checkMeasured(y.aggregate, 'arm ' + n + ' (respawn ' + r + ')');
      judged++;
      var cols = {};
      cols['baseline'] = x.aggregate;
      cols[n] = y.aggregate;
      console.log('\nrespawn ' + r + ': ' + n + ' against baseline\n\n' + table('measure', cols));
      if (rules) {
        var res = M.gate(
          x.aggregate,
          y.aggregate,
          rules.filter(function (q) {
            return !q.respawn || q.respawn === r;
          })
        );
        console.log('\ngate (' + (A.gate ? path.basename(A.gate) : '') + '), respawn ' + r + ':');
        res.forEach(function (g) {
          if (!g.ok) failed++;
          console.log(
            (g.ok ? '  pass ' : '  FAIL ') +
              g.rule +
              ': ' +
              g.metric +
              ' ' +
              g.baseline +
              ' -> ' +
              g.arm +
              ' (needs ' +
              g.op +
              ' ' +
              g.limit +
              ')'
          );
        });
      }
    });
  });
  if (!judged)
    G.refuse('nothing compared: no arm of the arm file shares a respawn setting with the baseline');
  process.exit(failed ? 1 : 0);
}

module.exports = { main: main };
if (require.main === module) main(require('./momentum-census.js'));
