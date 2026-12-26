'use strict';
/* Command line of principles-census.js.
 *
 *   node principles-census.js --arm baseline: --arm ledger:axisLedger=true --root ledger=/path/to/checkout
 *        [--seed-offset 1] [--set census|heldout] [--respawn off,on] [--only a,b] [--jobs 6] [--json out.json]
 *   node principles-census.js --report out.json [--base baseline] [--arm-b ledger] [--gate principles-gate.json]
 *   node principles-census.js --report a.json b.json ...   (baseline from the first file, arms from the second)
 *
 * An arm is a set of createBattle options; --root points an arm at another checkout (its own braid/ is run and its own force
 * tactics scanned), so a branch needs no merge to be measured. --seed-offset N runs the census's battles with seed + N: 1 is the
 * held-out set (the same nine setups, other seeds). Exit 1 when a hard rule FAILs; --strict also on PENDING.
 * Frozen sets (census-sets.json, g1-gate.js): --frozen g1 --head <sha> runs the whole set (respawn off and on, 600 s, the reset check) for a
 * head and records the set and gate hashes; --g1 base.json cand.json judges the G1 gate strictly. There is no dry run of a frozen set.
 * Strict mode (census-guard.js): a baseline or arm with no window, no battle or any blind sample, results made for another gate, an
 * invalid --respawn, --seconds or --seed-offset, two arms of one name, or a --root for no arm exit 2 and judge nothing; --strict also
 * refuses --allow-gate-change and a respawn setting the baseline has and the arm lacks. */
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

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
  var out = { arm: [], root: {}, report: [] };
  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];
    if (a.slice(0, 2) !== '--') continue;
    var k = a.slice(2),
      v = argv[i + 1] && argv[i + 1].slice(0, 2) !== '--' ? argv[++i] : true;
    if (k === 'arm') out.arm.push(v);
    else if (k === 'root') out.root[v.split('=')[0]] = v.split('=').slice(1).join('=');
    else if (k === 'g1' || k === 'g2') {
      out[k] = [v];
      while (argv[i + 1] && argv[i + 1].slice(0, 2) !== '--') out[k].push(argv[++i]);
    } else if (k === 'report') {
      out.report.push(v);
      while (argv[i + 1] && argv[i + 1].slice(0, 2) !== '--') out.report.push(argv[++i]);
    } else out[k] = v;
  }
  return out;
}

function worker(P, M, job) {
  var c = M.CASES.filter(x => x[0] === job.name)[0];
  var opts = Object.assign({}, c[1], { seed: c[1].seed + job.seedOffset, respawn: job.respawn }, job.opts);
  var t0 = Date.now();
  var trace = P.record(opts, job.seconds, job.root || undefined);
  var res = P.analyse(trace);
  // the battle's sampled trace, for a flag-off arm to be shown identical to the baseline (Sol row 7)
  res.hash = require('crypto')
    .createHash('sha1')
    .update(JSON.stringify(trace.samples))
    .digest('hex')
    .slice(0, 12);
  res.ms = Date.now() - t0;
  if (job.traces) {
    fs.mkdirSync(job.traces, { recursive: true });
    fs.writeFileSync(
      path.join(
        job.traces,
        [job.arm, job.name, job.respawn ? 'on' : 'off', 's' + job.seedOffset].join('-') + '.json'
      ),
      JSON.stringify(trace)
    );
  }
  process.stdout.write('RESULT ' + JSON.stringify(res) + '\n');
}

function runJobs(jobs, nproc) {
  return new Promise(function (resolve, reject) {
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
          child.stdout.on('data', d => (out += d));
          child.on('close', function (code) {
            running--;
            done++;
            var line = out.split('\n').filter(l => l.indexOf('RESULT ') === 0)[0];
            if (code !== 0 || !line)
              return reject(new Error('worker failed: ' + JSON.stringify(jobs[i]) + ' exit ' + code));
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

var crypto = require('crypto');
var G = require('./census-guard.js');
var GATE = path.join(__dirname, 'principles-gate.json');
/* The gate is predeclared: every result file carries the hash of the gate it will be judged by, and a report against another
   gate refuses (exit 2) unless it says so loudly. */
var gateHash = file => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12);

function report(P, A) {
  var files = A.report.map(f => JSON.parse(fs.readFileSync(f)));
  var docB = files[0],
    docA = files[1] || files[0];
  var baseName = A.base || 'baseline';
  var gateFile = A.gate || GATE;
  var params = JSON.parse(fs.readFileSync(gateFile)).params;
  var gh = G.checkGate(docB, gateFile, A, 'baseline file');
  G.checkGate(docA, gateFile, A, 'arm file');
  if (!docB.arms[baseName]) G.refuse('no baseline arm named "' + baseName + '" in the baseline file');
  console.log('gate ' + gh);
  var names = Object.keys(docA.arms).filter(n => !A['arm-b'] || n === A['arm-b']);
  var failed = 0,
    pending = 0,
    compared = 0;
  names.forEach(function (n) {
    if (docA === docB && n === baseName) return;
    ['off', 'on'].forEach(function (r) {
      var base = docB.arms[baseName] && docB.arms[baseName].respawn[r],
        arm = docA.arms[n].respawn[r];
      if (!base || !arm) {
        // an arm without a respawn setting the baseline has is a hole in the evidence: under --strict it is not a skip
        if (A.strict && docB.arms[baseName].respawn[r] && !arm)
          G.refuse('--strict: arm ' + n + ' has no respawn ' + r + ' battles, the baseline does');
        return;
      }
      G.checkMeasured(base.aggregate, 'the baseline (respawn ' + r + ')');
      G.checkMeasured(arm.aggregate, 'arm ' + n + ' (respawn ' + r + ')');
      compared++;
      var rs = P.rules(base.aggregate, arm.aggregate, {
        opts: docA.arms[n].opts,
        scan: docA.arms[n].scan,
        params: params,
        respawn: r,
        reset: docA.arms[n].reset || null
      });
      rs.sort((x, y) => x.slice.localeCompare(y.slice, 'en', { numeric: true }));
      console.log(
        '\n## ' +
          n +
          ' against ' +
          baseName +
          ', respawn ' +
          r +
          ' (' +
          (docA.set || 'set') +
          ', ' +
          arm.aggregate.battles +
          ' battles)\n'
      );
      console.log(
        '| slice | principle | rule | class | verdict | detail |\n| --- | --- | --- | --- | --- | --- |'
      );
      var tally = {};
      rs.forEach(function (x) {
        if (x.status === P.FAIL && x.cls === 'hard') failed++;
        if (x.status === P.PENDING) pending++;
        var t = (tally[x.slice] = tally[x.slice] || { PASS: 0, FAIL: 0, PENDING: 0 });
        t[x.status]++;
        console.log(
          '| ' +
            x.slice +
            ' | ' +
            x.principle +
            ' | ' +
            x.name +
            ' | ' +
            x.cls +
            ' | ' +
            x.status +
            ' | ' +
            x.detail +
            ' |'
        );
      });
      console.log(
        '\nby slice: ' +
          Object.keys(tally)
            .map(
              k =>
                k +
                ' ' +
                tally[k].PASS +
                ' pass, ' +
                tally[k].FAIL +
                ' fail, ' +
                tally[k].PENDING +
                ' pending'
            )
            .join('; ')
      );
    });
  });
  if (!compared) {
    console.log(
      'NOTHING COMPARED: no arm of the result file has a respawn setting the baseline has too (names: ' +
        names.join(', ') +
        '). Not a pass.'
    );
    process.exit(2);
  }
  console.log('\n' + failed + ' hard FAIL, ' + pending + ' PENDING');
  process.exit(failed || (A.strict && pending) ? 1 : 0);
}

function main(P) {
  var M = require('./momentum-census.js');
  var A = args(process.argv.slice(2));
  if (A.worker) return worker(P, M, JSON.parse(A.worker));
  if (A.report.length) return report(P, A);
  if (A.g1) return require('./g1-gate.js').report(P, A, M);
  if (A.g2) return require('./g2-gate.js').report(P, A, M);
  var nproc = +(A.jobs || 4);
  var arms = A.arm.length ? A.arm : ['baseline:'];
  var V = G.validateRun(A, arms, 'off,on');
  var seconds = V.seconds,
    off = V.off,
    respawns = V.respawns;
  // a frozen held-out set: the whole set, for a named head, at the census length, with the reset check
  var armOpts = arms.map(function (arm) {
    return parseOpts(arm.split(':').slice(1).join(':'));
  });
  var F = G.validateFrozen(
    A,
    M,
    armOpts,
    arms.map(a => a.split(':')[0])
  );
  if (F) {
    if (A.seconds !== undefined && +A.seconds !== 600) G.refuse('a frozen set is judged at 600 s');
    if (A['no-reset-check']) G.refuse('--no-reset-check on a frozen set: the G1 gate judges reset leaks');
    off = F.offset;
  }
  // the blocks played: a frozen set made of blocks plays each at its own seed offset; any other run is one block
  var blocks = F && F.blocks ? F.blocks : [{ name: null, offset: off, cases: F ? F.cases : null }];
  var casesOf = b =>
    M.CASES.filter(
      c => (!A.only || A.only.split(',').indexOf(c[0]) >= 0) && (!b.cases || b.cases.indexOf(c[0]) >= 0)
    );
  if (!casesOf(blocks[0]).length) throw new Error('no battle matches --only ' + A.only);
  if (!(nproc > 0) || !isFinite(nproc) || Math.floor(nproc) !== nproc) {
    console.error('--jobs must be a positive integer, not ' + A.jobs);
    process.exit(2);
  }
  var jobs = [];
  arms.forEach(function (arm) {
    var name = arm.split(':')[0],
      opts = parseOpts(arm.split(':').slice(1).join(':'));
    respawns.forEach(r =>
      blocks.forEach(b =>
        casesOf(b).forEach(c =>
          jobs.push({
            arm: name,
            opts: opts,
            root: A.root[name] || null,
            respawn: r === 'on',
            name: c[0],
            block: b.name,
            seconds: seconds,
            seedOffset: b.offset,
            traces: A.traces
          })
        )
      )
    );
  });
  console.error(jobs.length + ' battles, ' + nproc + ' at a time');
  runJobs(jobs, nproc).then(
    function (results) {
      var doc = {
        tool: 'principles-census',
        gate: gateHash(GATE),
        frozen: F || undefined,
        g1Gate: F ? G.gateHash(path.join(__dirname, 'g1-gate.json')) : undefined,
        g2Gate: F ? G.gateHash(path.join(__dirname, 'g2-gate.json')) : undefined,
        set: F ? F.name : A.set || (off ? 'heldout' : 'census'),
        seedOffset: F && F.blocks ? undefined : off,
        seedOffsets: F && F.blocks ? F.offsets : undefined,
        seconds: seconds,
        arms: {}
      };
      jobs.forEach(function (j, i) {
        var a =
          doc.arms[j.arm] ||
          (doc.arms[j.arm] = {
            opts: j.opts,
            root: j.root,
            respawn: {},
            scan: P.staticScan(j.root || path.resolve(__dirname, '..', '..', '..', '..'))
          });
        var r = a.respawn[j.respawn ? 'on' : 'off'] || (a.respawn[j.respawn ? 'on' : 'off'] = { cases: {} });
        r.cases[(j.block ? j.block + ':' : '') + j.name] = results[i];
      });
      Object.keys(doc.arms).forEach(n =>
        Object.keys(doc.arms[n].respawn).forEach(function (r) {
          var cs = doc.arms[n].respawn[r].cases;
          doc.arms[n].respawn[r].aggregate = P.aggregate(Object.keys(cs).map(k => cs[k]));
        })
      );
      if (!A['no-reset-check'])
        Object.keys(doc.arms).forEach(
          n => (doc.arms[n].reset = P.resetLeaks(doc.arms[n].root, doc.arms[n].opts))
        );
      if (F) doc.armDigest = G.armDigest(doc);
      if (A.json) fs.writeFileSync(A.json, JSON.stringify(doc) + '\n');
      console.error('done');
      if (A.json) console.error('wrote ' + A.json);
    },
    function (e) {
      console.error(String(e.stack || e));
      process.exit(1);
    }
  );
}

module.exports = { main: main };
if (require.main === module) main(require('./principles-census.js'));
