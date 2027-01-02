#!/usr/bin/env node
// What a battle second costs the game's JS, and whether two runs of the measurement agree. No GPU, no Defold
// engine, no browser: the exported bundle (live.cjs, the JS the game runs in QuickJS or a Web Worker) is
// ticked in Node, with the inputs a real tick carries, and timed. Opt-in (npm run bench:tick); timing is not
// a pass or fail, so it is not in npm test.
//
//   node tick-bench.cjs                                  metropolitan, seed 7, 600 ticks (60 battle s), 3 repeats
//   SCENARIO=meeting TICKS=300 REPEATS=5 node tick-bench.cjs
//   SCENARIO=trench START=230 TICKS=300 node tick-bench.cjs   the window with fire and blasts (first shot: tick 233)
//   node tick-bench.cjs --json out.json                  also write the result
//   node tick-bench.cjs --compare before.json after.json  the change per figure, against the runs' own spread
//
// Four passes of the same battle in one fresh bundle each, so the cost splits by what was asked for:
//   sim     the battle step itself (the world's step, the player's controls, hit feel): what the Lab spends too
//   frame   + the tick's frame: men, objectives, squads, posts, pools, line (views 0, no effects)
//   views   + the seven render moments' draw lists and fog (views 6)
//   fx      + the effects layers for the game's view (as live.script's fx_view asks)
// ms/battle-s is the total over the battle seconds it ran. The "Lab step" row is world.js's step alone, on its
// own world, in the same process: the Lab's simulation cost (the Lab's drawing is browser-only, not here).
// The tick asks for the packet the game asks for (live.script: request.packet = 2).
// A battle needs a tick in under 100 ms to run at real time by itself; "over 100" counts the ticks that don't.
//
// Repeatability: each repeat is a fresh process, one run at a time. They must agree on what the battle was (the
// same digest, every repeat: the sim is deterministic) before their times are compared; the spread of the
// repeats' medians (max-min over the median) is the noise a before/after must clear.
//
// Not the game's frame time: no rendering, no Lua, no engine, no GPU, and on a 4 or 8 core runner other jobs
// share it. Runner numbers say where to hunt; Ivan's M1 and phone decide.
const fs = require('node:fs');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const SCENARIO = process.env.SCENARIO || 'metropolitan';
const SEED = Number(process.env.SEED || 7);
const TICKS = Number(process.env.TICKS || 600);
const REPEATS = Number(process.env.REPEATS || 3);
const START = Number(process.env.START || 0); // ticks played first with nothing asked for (e.g. 230 for trench: fire from tick 233)
const WARM = Number(process.env.WARM || 20); // ticks kept out of the figures (the JIT's first look)
const FX_VIEW = {
  cx: 100,
  cz: 100,
  s: 4,
  rot: 0,
  ax: 640,
  ay: 400,
  x0: 0,
  y0: 0,
  x1: 1280,
  y1: 800,
  reach: 200,
  pack: true,
  keepTraces: 2,
  keepCrowns: true,
  keepWoods: 2,
  keepSame: true,
  turnBeam: true,
  // live.script fx_view: the chimneys' smoke is drawn by the game from the battle time (#1104). AIR_GPU=0 for ?airGpu=0.
  airGpu: process.env.AIR_GPU === '0' ? undefined : true,
  grenadeArt: true,
  crewArt: undefined, // Omit both opt-in fields from JSON, like the default Lua view.
  crewDemo: undefined,
  gore: true,
  // and the desert's dust (fx/dust.vp). DUST_GPU=0 for ?dustGpu=0.
  dustGpu: process.env.DUST_GPU === '0' ? undefined : true
};
const PASSES = [
  { name: 'sim', req: { views: 0 } },
  { name: 'frame', req: { views: 0 } },
  { name: 'views', req: { views: 6, fog: 0, fogReuse: true, fogEach: true, fogGpu: true } },
  { name: 'fx', req: { views: 6, fog: 0, fogReuse: true, fogEach: true, fogGpu: true, view: FX_VIEW } }
];
const q = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
const sum = a => a.reduce((x, y) => x + y, 0);
const sha = t => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);

function child() {
  const D = __dirname + '/';
  const { bundle, roleBooks } = require(D + 'live.cjs');
  const { createBattle } = require(D + '../../braid/world.js');
  const opts = {
    ...require(D + 'export.cjs').labOptions(),
    scenario: SCENARIO,
    seed: SEED,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true
  };
  const atlases = {},
    sheets = [];
  for (const book of roleBooks) {
    atlases[book] = require(D + '../../braid/sprites/' + book + '/atlas.json');
    for (const side of ['us', 'ge'])
      for (const c of Object.values(atlases[book].factions[side].clips))
        sheets.push({ book, file: c.file, clip: c });
  }
  const script = bundle(opts, { sheets, atlases });
  const result = { passes: {} };
  const digest = [],
    frameDigest = [];
  for (const pass of PASSES) {
    // The same realm, as the game's worker: vm.runInNewContext (live-test.cjs) reads every global through the
    // context's interceptor and ran this world's step about 7 times slower than world.js's own.
    const tick = vm.runInThisContext(script)('{}');
    for (let i = 0; i < START; i++) tick(JSON.stringify({ pl: { now: i * 100 }, views: 0 }));
    const ms = { sim: [], views: [], json: [] },
      kb = [];
    let battle = 0;
    for (let i = 0; i < TICKS; i++) {
      const text = tick(JSON.stringify({ pl: { now: (START + i) * 100 }, perf: 1, packet: 2, ...pass.req }));
      const f = JSON.parse(text);
      ms.sim.push(f.ms[0]);
      ms.views.push(f.ms[1]);
      ms.json.push(f.ms[2]);
      kb.push(text.length / 1024);
      battle = f.time;
      if (pass.name === 'fx') {
        // ms and sec are this run's own timings. The battle digest leaves out what is only drawn (views, effects):
        // two arms of a flag that changes the drawing must still agree on it.
        digest.push(JSON.stringify({ ...f, ms: 0, sec: 0, views: 0, fx: 0 }));
        frameDigest.push(JSON.stringify({ ...f, ms: 0, sec: 0 }));
      }
      if (pass.name === 'sim' && i === TICKS - 1) result.shots = f.shots;
    }
    const keep = a => a.slice(WARM);
    const total = keep(ms.sim).map((v, i) => v + keep(ms.views)[i] + keep(ms.json)[i]);
    result.passes[pass.name] = {
      battleSeconds: battle,
      // sim is the step; views is the frame's own time (frame + views + fx as asked); json is the text.
      simMs: { median: q(keep(ms.sim), 0.5), p95: q(keep(ms.sim), 0.95), max: Math.max(...keep(ms.sim)) },
      tickMs: {
        median: q(total, 0.5),
        p95: q(total, 0.95),
        max: Math.max(...total),
        over100: total.filter(v => v > 100).length
      },
      msPerBattleSecond: sum(total) / ((TICKS - WARM) * 0.1),
      stepMsPerBattleSecond: sum(keep(ms.sim)) / ((TICKS - WARM) * 0.1),
      kbPerTick: { median: q(kb, 0.5), max: Math.max(...kb) }
    };
  }
  result.digest = sha(digest.join('\n'));
  result.frameDigest = sha(frameDigest.join('\n'));
  // The Lab's step alone.
  const src = createBattle(opts);
  for (let i = 0; i < START; i++) src.step();
  const steps = [];
  for (let i = 0; i < TICKS; i++) {
    const t = process.hrtime.bigint();
    src.step();
    steps.push(Number(process.hrtime.bigint() - t) / 1e6);
  }
  const k = steps.slice(WARM);
  result.labStep = {
    median: q(k, 0.5),
    p95: q(k, 0.95),
    max: Math.max(...k),
    msPerBattleSecond: sum(k) / ((TICKS - WARM) * 0.1)
  };
  process.stdout.write(JSON.stringify(result));
}

const r1 = x => Math.round(x * 10) / 10;
function parent(jsonOut) {
  const env = {
    node: process.version,
    cpu: os.cpus()[0].model,
    cores: os.cpus().length,
    load: os.loadavg()[0]
  };
  const runs = [];
  for (let i = 0; i < REPEATS; i++) {
    const t = Date.now();
    const p = spawnSync(process.execPath, [__filename, '--child'], {
      env: process.env,
      encoding: 'utf8',
      maxBuffer: 1 << 26
    });
    if (p.status !== 0) {
      console.error(p.stderr);
      process.exit(1);
    }
    runs.push({ ...JSON.parse(p.stdout), wallSeconds: (Date.now() - t) / 1000 });
    console.error(
      `repeat ${i + 1}/${REPEATS}: ${runs[i].wallSeconds.toFixed(0)} s, digest ${runs[i].digest}`
    );
  }
  const digests = new Set(runs.map(r => r.digest));
  const spread = f => {
    const v = runs.map(f);
    const m = q(v, 0.5);
    return { median: m, spread: m ? (Math.max(...v) - Math.min(...v)) / m : 0, values: v.map(r1) };
  };
  const out = {
    scenario: SCENARIO,
    seed: SEED,
    start: START,
    ticks: TICKS,
    warm: WARM,
    repeats: REPEATS,
    env,
    loadAfter: os.loadavg()[0],
    deterministic: digests.size === 1,
    digest: runs[0].digest,
    frameDigest: runs[0].frameDigest,
    frameDeterministic: new Set(runs.map(r => r.frameDigest)).size === 1,
    labStepMsPerBattleSecond: spread(r => r.labStep.msPerBattleSecond),
    passes: Object.fromEntries(
      PASSES.map(p => [
        p.name,
        {
          msPerBattleSecond: spread(r => r.passes[p.name].msPerBattleSecond),
          stepMsPerBattleSecond: spread(r => r.passes[p.name].stepMsPerBattleSecond),
          tickMedianMs: spread(r => r.passes[p.name].tickMs.median),
          tickP95Ms: spread(r => r.passes[p.name].tickMs.p95),
          tickMaxMs: spread(r => r.passes[p.name].tickMs.max),
          over100: spread(r => r.passes[p.name].tickMs.over100),
          kbPerTick: spread(r => r.passes[p.name].kbPerTick.median)
        }
      ])
    )
  };
  console.log(table(out));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 2) + '\n');
  if (!out.deterministic) {
    console.error(
      'NOT DETERMINISTIC: the repeats played different battles (' + [...digests].join(', ') + ')'
    );
    process.exit(1);
  }
}

function table(o) {
  const lines = [
    `tick-bench: ${o.scenario} seed ${o.seed}, ticks ${o.start || 0} to ${(o.start || 0) + o.ticks} (${o.ticks / 10} battle s, first ${o.warm} kept out), ${o.repeats} repeats`,
    `${o.env.node}, ${o.env.cores} x ${o.env.cpu}, load ${r1(o.env.load)} before and ${r1(o.loadAfter)} after`,
    `battle digest ${o.digest}: ${o.deterministic ? 'the repeats played the same battle' : 'REPEATS DIFFER'}`,
    '',
    '| what | ms / battle s | spread | tick median | tick p95 | tick max | ticks over 100 ms | KB / tick |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    `| Lab step (world.js alone) | ${r1(o.labStepMsPerBattleSecond.median)} | ${pct(o.labStepMsPerBattleSecond.spread)} | | | | | |`
  ];
  for (const [name, p] of Object.entries(o.passes))
    lines.push(
      `| bundle ${name} | ${r1(p.msPerBattleSecond.median)} | ${pct(p.msPerBattleSecond.spread)} | ${r1(p.tickMedianMs.median)} | ${r1(p.tickP95Ms.median)} | ${r1(p.tickMaxMs.median)} | ${p.over100.median} | ${r1(p.kbPerTick.median)} |`
    );
  const f = o.passes.fx;
  lines.push(
    '',
    `Split of the full tick (${r1(f.msPerBattleSecond.median)} ms / battle s): step ${r1(f.stepMsPerBattleSecond.median)}, frame ${r1(o.passes.frame.msPerBattleSecond.median - o.passes.frame.stepMsPerBattleSecond.median)}, ` +
      `seven moments ${r1(o.passes.views.msPerBattleSecond.median - o.passes.frame.msPerBattleSecond.median)}, effects ${r1(f.msPerBattleSecond.median - o.passes.views.msPerBattleSecond.median)} (from the passes' differences; each pass is its own run).`,
    `Noise to clear: the spread column is (max - min) / median over the repeats; a before/after smaller than it says nothing.`
  );
  return lines.join('\n');
}
const pct = x => (x * 100).toFixed(1) + '%';

function compare(a, b) {
  const A = JSON.parse(fs.readFileSync(a, 'utf8')),
    B = JSON.parse(fs.readFileSync(b, 'utf8'));
  const same =
    A.scenario === B.scenario &&
    A.seed === B.seed &&
    A.ticks === B.ticks &&
    (A.start || 0) === (B.start || 0);
  console.log(
    same
      ? `same run: ${A.scenario} seed ${A.seed}, ${A.ticks} ticks`
      : 'WARNING: different scenario, seed or length'
  );
  console.log(
    `battle digest ${A.digest} -> ${B.digest}: ${A.digest === B.digest ? 'same battle' : 'THE BATTLE CHANGED (determinism)'}` +
      (A.frameDigest && A.frameDigest !== B.frameDigest
        ? '; what is drawn (draw lists, effects) differs'
        : '')
  );
  const rows = [['figure', 'before', 'after', 'change', 'noise (larger spread)', 'verdict']];
  const row = (name, x, y) => {
    const ch = x.median ? y.median / x.median - 1 : 0;
    const noise = Math.max(x.spread, y.spread);
    rows.push([
      name,
      r1(x.median),
      r1(y.median),
      (ch * 100).toFixed(1) + '%',
      pct(noise),
      Math.abs(ch) > noise * 2 ? (ch < 0 ? 'faster' : 'SLOWER') : 'within noise'
    ]);
  };
  row('Lab step ms/battle s', A.labStepMsPerBattleSecond, B.labStepMsPerBattleSecond);
  for (const n of Object.keys(A.passes)) {
    row(`bundle ${n} ms/battle s`, A.passes[n].msPerBattleSecond, B.passes[n].msPerBattleSecond);
    row(`bundle ${n} tick p95 ms`, A.passes[n].tickP95Ms, B.passes[n].tickP95Ms);
    row(`bundle ${n} KB/tick`, A.passes[n].kbPerTick, B.passes[n].kbPerTick);
  }
  console.log(rows.map(r => '| ' + r.join(' | ') + ' |').join('\n'));
}

const args = process.argv.slice(2);
if (args[0] === '--child') child();
else if (args[0] === '--compare') compare(args[1], args[2]);
else parent(args[0] === '--json' ? args[1] : null);
