#!/usr/bin/env node
'use strict';
/* TEMPORARY pilot runner (#976 four-arm cover x tempo pilot; runner branch only, never merged).
   One arm: us-defend seed 12 on the served pilot tree, cover patch off or on, played LIVE at a requested speed through
   the page's own operator controls (?agentBridge=1&agentBridgePort=0: BattleAgent.setSpeed -> BattleSim.setTimeScale,
   BattleAgent.resume), with the page's render loop running, so BattleSim._frame (browser frame delta x time scale,
   capped at 0.25 s) and the commander's render observer drive the battle. Never calls battle_step, sim.step or the
   fixed clock. The battle starts exactly as scripts/run_probe.cjs starts it (telemetry stubbed, match policies,
   training mode, procedural rig, restart, time limit SECONDS) and runs to its completed game horizon (the time-limit
   or a wipe-out), however long that takes in wall time.
   Env: PILOT_URL (page), COVER (0|1), SPEED (requested time scale), SECONDS (default 600), GAME_DIR (served checkout,
   for its probes), OUTPUT (JSON), WALL_LIMIT_S (default 2700), PROBES (default cover-gaps,sc001-episodes,cover-patch). */
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { chromium } = require('playwright');

const URL = process.env.PILOT_URL || 'http://127.0.0.1:8765/grasstex/battle_sim_local.php';
const COVER = process.env.COVER === '1';
const SPEED = +process.env.SPEED || 1;
const SECONDS = Math.max(5, +process.env.SECONDS || 600);
const GAME_DIR = process.env.GAME_DIR || '.';
const WALL_LIMIT_S = +process.env.WALL_LIMIT_S || 2700;
const PROBES = (process.env.PROBES || 'cover-gaps,sc001-episodes,cover-patch').split(',').filter(Boolean);

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
      '--ignore-certificate-errors'
    ]
  });
  const errors = [],
    assetErrors = { count: 0, examples: [] };
  let out;
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, ignoreHTTPSErrors: true });
    page.on('pageerror', e => {
      const message = String((e && e.stack) || e).slice(0, 400);
      if (
        /^Uncaught \(in promise\) Error: HTTP 404 loading '\/grasstex\/Assets\/audio\/[A-Za-z0-9/_-]+\.mp3': Not Found/.test(
          message
        )
      ) {
        assetErrors.count++;
        if (assetErrors.examples.length < 3) assetErrors.examples.push(message.split('\\n')[0]);
      } else errors.push(message);
    });
    page.setDefaultTimeout(180000);
    await page.route('**/*', r =>
      ['media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()
    );
    const q = new URLSearchParams({
      seed: '12',
      pinSeed: '1',
      defender: 'us',
      agentBridge: '1',
      agentBridgePort: '0'
    });
    if (COVER) q.set('coverPatch', '1');
    const href = `${URL}?${q}`;
    for (let attempt = 1; ; attempt++) {
      try {
        await page.goto(href, { waitUntil: 'domcontentloaded', timeout: 180000 });
        await page.waitForFunction(
          () =>
            !!(
              window.__battle__ &&
              window.BattleCommanderAI &&
              window.BattleAIPolicy &&
              window.BattleModules &&
              window.BattleAgent
            ),
          null,
          { timeout: 180000 }
        );
        break;
      } catch (e) {
        if (attempt >= 3) throw e;
        console.error(`load retry after ${String(e.message).split('\n')[0]}`);
      }
    }
    for (const name of ['state-fingerprint', ...PROBES])
      await page.addScriptTag({ path: path.join(GAME_DIR, 'scripts/probes', name + '.js') });
    for (const f of ['live-trace.js', 'cover-timeline.js'])
      await page.addScriptTag({ path: path.join(__dirname, f) });
    const names = [...PROBES, 'cover-timeline'];
    const setup = await page.evaluate(
      async ({ names, SECONDS, SPEED }) => {
        const root = window,
          sim = root.__battle__,
          A = root.BattleAgent;
        A.pause();
        const tel = root.BattleTelemetry;
        if (tel) {
          try {
            if (tel.end) await tel.end(sim, 'probe-start');
          } catch (_) {}
          tel.record = tel.start = tel.ensure = function () {};
          tel.end = tel.checkpoint = tel.flush = async () => true;
        }
        const policy = root.BattleAIPolicy.get();
        root.BattleAIPolicy.setMatchPolicies(sim, policy, policy);
        sim.trainingMode = true;
        if (root.BattleSoldierModel && root.BattleSoldierModel.setImportedEnabled)
          root.BattleSoldierModel.setImportedEnabled(sim.scene, false);
        (sim._controlRawRestart || sim.restart.bind(sim))();
        Object.assign(sim, {
          manualEnded: false,
          winner: null,
          winReason: null,
          paused: true,
          timeLimit: SECONDS
        });
        const probes = names.map(n => {
          const p = root.BattleProbes && root.BattleProbes[n];
          if (!p) throw new Error('probe ' + n + ' did not register');
          if (p.start) p.start(sim);
          return { n, p };
        });
        root.BattleLiveTrace.install(sim, probes);
        const speed = A.setSpeed({ speed: SPEED });
        root.BattleLiveTrace.begin();
        const resumed = A.resume();
        return {
          requested: SPEED,
          bridgeTimeScale: speed.timeScale,
          resumed: resumed.resumed,
          paused: sim.paused,
          time: sim.time,
          fixedClockInstalled: !!sim._fixedClockInstalled,
          renderLoop: typeof root.__battleRenderLoop__ === 'function'
        };
      },
      { names, SECONDS, SPEED }
    );
    console.error('setup ' + JSON.stringify(setup));
    if (!setup.resumed || setup.paused)
      throw new Error('the battle did not resume: ' + JSON.stringify(setup));
    const wall0 = Date.now();
    let st;
    for (;;) {
      await page.waitForTimeout(2000);
      st = await page.evaluate(() => window.BattleLiveTrace.status());
      if (st.winner || st.time >= SECONDS + 0.5) break;
      if ((Date.now() - wall0) / 1000 > WALL_LIMIT_S)
        throw new Error('wall limit reached at sim ' + st.time + ' s');
    }
    const result = await page.evaluate(names => {
      const root = window,
        sim = root.__battle__,
        reports = {};
      for (const n of names)
        reports[n] = root.BattleProbes[n].report ? root.BattleProbes[n].report(sim) : null;
      return {
        simSeconds: +(+sim.time).toFixed(3),
        winner: sim.winner || null,
        timeScale: sim.timeScale,
        fingerprint: JSON.stringify(root.BattleStateFingerprint.snapshot(sim)),
        trace: root.BattleLiveTrace.report(),
        reports
      };
    }, names);
    result.fingerprint = createHash('sha256').update(result.fingerprint).digest('hex');
    out = {
      arm: { cover: COVER ? 'on' : 'off', speed: SPEED },
      url: href,
      setup,
      nodeWallSeconds: +((Date.now() - wall0) / 1000).toFixed(1),
      ...result,
      errors,
      assetErrors
    };
  } finally {
    await browser.close();
  }
  const text = JSON.stringify(out);
  if (process.env.OUTPUT) fs.writeFileSync(process.env.OUTPUT, text + '\n');
  console.error(
    `cover ${out.arm.cover} speed ${SPEED}: ${out.simSeconds} game s in ${out.trace.wallSeconds} wall s ` +
      `(effective ${out.trace.effectiveRate}x, ${out.trace.frames} frames, ${out.trace.cappedFrames} capped), winner ${out.winner}, ` +
      `${errors.length} page errors`
  );
  if (errors.length || out.trace.probeErrors.length) process.exit(1);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
