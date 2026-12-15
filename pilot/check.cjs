#!/usr/bin/env node
'use strict';
/* TEMPORARY pilot check (runner branch only). No browser: a stub battle whose _frame copies BattleSim._frame's clock
   (frame delta x time scale, capped at 0.25 s, then 0.15 s AI ticks calling onUpdate) drives live-trace.js and
   cover-timeline.js; then summary.cjs reads four synthetic arms. Shows that the trace measures the effective rate
   (60 frames/s at a requested 16x gives 15x, every frame capped), that probe sampling follows game time, that the
   timeline records request, first move and arrival ticks, and that the summary names a missed rate and the first
   matched-tick divergence. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const TRACE = fs.readFileSync(path.join(__dirname, 'live-trace.js'), 'utf8');
const TIMELINE = fs.readFileSync(path.join(__dirname, 'cover-timeline.js'), 'utf8');

function battle(speed, frameMs, opts) {
  opts = opts || {};
  let clock = 0;
  const observers = [],
    perf = { now: () => clock };
  const foe = {
    id: 9,
    faction: 'ge',
    dead: false,
    root: { position: { x: 0, z: 40 } },
    eng: { state: 'engage' }
  };
  const man = {
    id: 1,
    faction: 'us',
    dead: false,
    hp: 100,
    target: foe,
    root: { position: { x: 0, z: 0 } },
    eng: { state: 'engage', cover: null }
  };
  const sim = {
    time: 0,
    timeScale: speed,
    paused: true,
    winner: null,
    timeLimit: opts.limit || 30,
    _aiAccum: 0,
    obstacles: [],
    _roster: { us: [man], ge: [foe] },
    factions: {
      us: { squads: [{ id: 'us-0', commandPhase: 'hold', _macroMission: { objectiveId: 'o', version: 1 } }] },
      ge: { squads: [] }
    },
    hudTicks: 0,
    onUpdate() {
      this.hudTicks++;
    },
    scene: {
      getEngine: () => ({ getDeltaTime: () => frameMs }),
      onBeforeRenderObservable: { add: fn => (observers.push(fn), fn) }
    }
  };
  sim._frame = function () {
    if (this.paused || this.winner) return;
    let dt = (frameMs / 1000) * this.timeScale;
    dt = Math.min(dt, 0.25);
    this.time += dt;
    if (opts.move) opts.move(this, dt);
    this._aiAccum += dt;
    while (this._aiAccum >= 0.15 && !this.winner) {
      this._aiAccum -= 0.15;
      if (this.time >= this.timeLimit) this.winner = 'draw';
      if (this.onUpdate) this.onUpdate(this);
    }
  };
  observers.push(() => sim._frame());
  const root = {
    performance: perf,
    BattleModules: { unitsFor: s => s._roster.us.concat(s._roster.ge) },
    BattleObstacleField: { coverPotentialAt: (o, x, z) => (Math.hypot(x - 3, z) < 0.3 ? 0.5 : 1) },
    BattleCoverPositions: { candidates: () => [{ x: 3, z: 0, distance: 3 }] },
    BattleProbes: {}
  };
  new Function('window', 'performance', TRACE)(root, perf);
  new Function('window', TIMELINE)(root);
  const sampled = [];
  const probe = { every: 1, start() {}, sample: s => sampled.push(+s.time.toFixed(3)) };
  const P = root.BattleProbes['cover-timeline'];
  P.start(sim);
  root.BattleLiveTrace.install(sim, [
    { n: 'one-second', p: probe },
    { n: 'cover-timeline', p: P }
  ]);
  root.BattleLiveTrace.begin();
  sim.paused = false;
  let frames = 0;
  while (!sim.winner && frames < 100000) {
    clock += frameMs;
    for (const fn of observers) fn();
    frames++;
  }
  return { root, sim, man, sampled, trace: root.BattleLiveTrace.report(), timeline: P.report(sim) };
}

/* 1. Rates: at 60 frames/s, 1x is reached; a requested 16x is capped on every frame at 0.25 s, so 15x. */
const one = battle(1, 1000 / 60),
  fast = battle(16, 1000 / 60),
  slow = battle(16, 100);
assert.ok(Math.abs(one.trace.effectiveRate - 1) < 0.01, '1x at 60 frames/s: ' + one.trace.effectiveRate);
assert.equal(one.trace.cappedFrames, 0);
assert.ok(
  Math.abs(fast.trace.effectiveRate - 15) < 0.05,
  'requested 16x at 60 frames/s runs at 15x: ' + fast.trace.effectiveRate
);
assert.equal(fast.trace.cappedFrames, fast.trace.frames, 'every frame capped');
assert.ok(
  Math.abs(slow.trace.effectiveRate - 2.5) < 0.05,
  'requested 16x at 10 frames/s runs at 2.5x: ' + slow.trace.effectiveRate
);
assert.equal(one.trace.requestedSpeed, 1);
assert.equal(fast.trace.requestedSpeed, 16);
assert.equal(one.sim.hudTicks, one.trace.ticks, "the page's own onUpdate still runs on every tick");
assert.ok(one.trace.windows.length >= 2, '10 s wall windows recorded');

/* 2. Matched ticks: the same tick count to the horizon; probes sampled once per game second at both speeds. */
/* The time limit is tested on the frame's end time, so a 0.25 s frame can end the battle a tick or two apart. */
assert.ok(
  Math.abs(one.trace.ticks - fast.trace.ticks) <= 2,
  'the same AI ticks to the horizon, within a frame: ' + one.trace.ticks + ' / ' + fast.trace.ticks
);
assert.ok(Math.abs(one.trace.ticks - 200) <= 2, '30 s / 0.15 s');
assert.ok(
  Math.abs(one.sampled.length - fast.sampled.length) <= 1,
  'one-second probe sampled on game time, not wall time'
);
assert.ok(
  fast.trace.tickTime[1] - one.trace.tickTime[1] > 0,
  'at a matched tick game time can lead by up to one frame'
);
assert.equal(one.trace.snaps.length, Math.ceil(one.trace.ticks / 20), 'a snapshot every 20 ticks');

/* 3. Timeline: a defender who gets a cover target at 1 s, walks 1 m/s to it 3 m away. */
const walk = (sim, dt) => {
  const m = sim._roster.us[0];
  if (sim.time >= 1 && !m.eng.cover) m.eng.cover = { x: 3, z: 0, slotId: 'cover:1:0' };
  if (m.eng.cover && m.root.position.x < 3) m.root.position.x = Math.min(3, m.root.position.x + dt);
};
const tl = battle(1, 1000 / 60, { move: walk }).timeline,
  ep = tl.episodes[0];
assert.equal(tl.bySide.us.n, 1);
assert.equal(ep.outcome, 'arrived');
assert.ok(ep.within10s);
assert.ok(
  ep.requested.tick > ep.start.tick && ep.moved.tick >= ep.requested.tick && ep.arrived.tick > ep.moved.tick
);
assert.ok(
  Math.abs(ep.arrived.time - ep.start.time - 3.7) < 0.4,
  'request at ~1 s, then 3 m at 1 m/s less the 0.45 m: ' + JSON.stringify(ep)
);
const tlFast = battle(16, 1000 / 60, { move: walk }).timeline.episodes[0];
assert.ok(
  tlFast.arrived.tick - tlFast.start.tick <= ep.arrived.tick - ep.start.tick + 2,
  'about the same ticks at 16x'
);

/* 4. Summary on four synthetic arms: 16x missed, first divergence named. */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pilot-'));
const sc = {
  byRadius: {
    '26m': {
      episodes: 1,
      inCover: 1,
      inStation: 0,
      died: 0,
      causes: {},
      bySide: {
        us: {
          episodes: 1,
          inCover: 1,
          inStation: 0,
          died: 0,
          causeKind: {},
          byNearest: { '<5m': { episodes: 1, inCover: 1 } }
        }
      }
    },
    '50m': { episodes: 0, inCover: 0, inStation: 0, died: 0, causes: {} }
  }
};
const cg = {
  bySide: {
    us: {
      exposures: {
        n: 1,
        byGap: { 'slot-near': { n: 1, 'in-cover': 1, 'in-station': 0, died: 0, missed: 0 } }
      },
      ineligible: { n: 0, byGap: {} }
    }
  }
};
const oneW = battle(1, 1000 / 60, { move: walk }),
  fastW = battle(16, 1000 / 60, { move: walk }),
  slowW = battle(16, 100, { move: walk });
for (const [cover, speed, run] of [
  ['off', 1, oneW],
  ['off', 16, fastW],
  ['on', 1, oneW],
  ['on', 16, slowW]
]) {
  const sub = path.join(dir, 'evidence', cover + '-' + speed);
  fs.mkdirSync(sub, { recursive: true });
  const cp =
    cover === 'on' ? { placed: { placed: 12, omitted: [] }, bySide: {} } : { placed: null, bySide: {} };
  fs.writeFileSync(
    path.join(sub, `arm-${cover}-${speed}.json`),
    JSON.stringify({
      arm: { cover, speed },
      setup: { resumed: true, paused: false, bridgeTimeScale: speed, fixedClockInstalled: false },
      simSeconds: 30,
      winner: 'draw',
      fingerprint: 'f' + speed,
      errors: [],
      assetErrors: { count: 0 },
      trace: run.trace,
      reports: { 'sc001-episodes': sc, 'cover-gaps': cg, 'cover-patch': cp, 'cover-timeline': run.timeline }
    })
  );
  fs.writeFileSync(path.join(sub, `served-${cover}-${speed}.txt`), 'served abc\n');
}
const md = execFileSync(process.execPath, [path.join(__dirname, 'summary.cjs')], {
  cwd: dir,
  env: { ...process.env, PILOT_SHA: 'abc', SECONDS: '30', GITHUB_STEP_SUMMARY: '' }
}).toString();
assert.match(md, /Validity: all four arms/);
assert.match(md, /off-16: requested 16x, effective 15x: \*\*NOT achieved\*\*/);
assert.match(md, /off-1: requested 1x, effective 1x: achieved/);
assert.match(
  md,
  /\| off-1 vs off-16 \| \d+ \| \d+: [\d.]+ \/ [\d.]+ s \| \d+: /,
  'the walk differs in position and decision at matched ticks at 16x'
);
assert.match(md, /\| off-1 vs on-1 \| \d+ \| none \| none \|/, 'identical traces compare equal');
console.log(
  'pilot check: OK\n' +
    md
      .split('\n')
      .filter(l => /effective|vs/.test(l))
      .join('\n')
);
