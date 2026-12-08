#!/usr/bin/env node
'use strict';
/* Exact-branch native browser smoke; no mocked controller or shot receipts. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

async function soldierDrills(page, out) {
  await Promise.all([page.waitForURL(/labMode=soldier/), page.selectOption('#skillMode', 'soldier')]);
  await page.waitForSelector('#skillDrill');
  const soloURL = new URL(page.url());
  soloURL.searchParams.set('seed', 'soldier-lab-004');
  await page.goto(soloURL.toString(), { waitUntil: 'domcontentloaded' });
  const drills = [];
  for (const drill of ['own-cover', 'open-ground']) {
    if (drill === 'open-ground') {
      await Promise.all([page.waitForURL(/labDrill=open-ground/), page.selectOption('#skillDrill', drill)]);
    }
    await page.waitForFunction(() => !!(window.__battle__ && window.BattleSkillsLab?.snapshot()?.soldier));
    const result = await page.evaluate(() => {
      const lab = BattleSkillsLab;
      const start = lab.snapshot();
      const wall = __battle__.obstacles.some(obstacle => obstacle.id === 'lab-soldier-wall');
      const markerMeshes = () =>
        __battle__.scene.meshes.filter(mesh => mesh.name.startsWith('objective-')).map(mesh => mesh.name);
      const markers = markerMeshes();
      const motion = [];
      function sample() {
        for (let i = 0; i < 65; i++) {
          lab.advance(1);
          const soldier = __battle__.rosterOf('us')[0];
          const lower = soldier._fbx?.lower?.entries.at(-1);
          if (soldier.moving && soldier.eng?.state === 'bound' && lower)
            motion.push({ stance: soldier.eng.stance, key: lower.clip.key, phase: lower.t });
        }
      }
      sample();
      const first = lab.snapshot();
      lab.reset();
      const reset = lab.snapshot();
      const resetMarkers = markerMeshes();
      const movement = motion.slice();
      sample();
      return { wall, markers, resetMarkers, start, first, reset, movement, replay: lab.snapshot() };
    });
    assert.equal(result.start.soldier.drill, drill);
    assert.equal(result.start.units.length, 1);
    assert.equal(result.start.targetCount, 1);
    assert.equal(result.wall, drill === 'own-cover');
    for (const meshes of [result.markers, result.resetMarkers]) {
      assert.ok(
        meshes.some(name => name.startsWith('objective-flag-')),
        'the objective flag is visible'
      );
      assert.ok(!meshes.some(name => name.startsWith('objective-sandbag')), 'no decorative cover meshes');
    }
    assert.ok(result.first.soldier.timeline.some(row => row.contact?.source === 'seen'));
    if (result.start.soldier.ownCover === 'on') {
      const timeline = result.first.soldier.timeline;
      const reserved = timeline.find(row => row.state === 'bound' && row.cover?.status === 'reserved');
      const arrived = timeline.find(
        row => row.reason === 'reached cover' && row.cover?.status === 'occupied'
      );
      if (drill === 'own-cover') {
        assert.ok(reserved && arrived, 'the native soldier reserves and reaches a physical wall slot');
        assert.equal(arrived.cover.id, reserved.cover.id);
        assert.ok(arrived.at > reserved.at && arrived.at < 10);
        const crouch = result.movement.filter(row => row.stance === 'crouch');
        if (crouch.length) {
          assert.ok(
            crouch.some(row => /^crouch(?:Run)?[0-9]/.test(row.key)),
            'moving crouch uses locomotion'
          );
          assert.ok(new Set(crouch.map(row => row.phase)).size > 1, 'the lower-body clip advances');
        }
        assert.ok(
          timeline.some(row => row.shots > 0 && row.cover?.id === arrived.cover.id),
          'fire from the occupied wall slot: ' + JSON.stringify(timeline.slice(-12))
        );
      } else {
        assert.ok(!reserved && !arrived, 'open ground offers no native cover destination');
      }
      for (let i = 1; i < timeline.length; i++) {
        if (timeline[i].posture)
          assert.equal(timeline[i].shots, timeline[i - 1].shots, 'discharges wait for posture and aim');
      }
    }
    assert.equal(result.first.targetDeaths, 0);
    assert.equal(result.first.writerConflicts, 0);
    assert.deepEqual(result.reset.soldier, result.start.soldier);
    assert.deepEqual(result.replay.soldier, result.first.soldier);
    drills.push(result);
    await page.screenshot({ path: `${out}/soldier-${drill}.png` });
  }
  return drills;
}

(async () => {
  const url = process.env.SKILLS_LAB_URL || 'http://127.0.0.1:8765/grasstex/battle_sim_local.php';
  const out = 'reports/skills-lab';
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
      ignoreHTTPSErrors: true
    });
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(url + '?skillsLab=1&seed=skills-lab-ci-0001', {
      waitUntil: 'domcontentloaded',
      timeout: 120000
    });
    await page.waitForFunction(
      () =>
        !!(window.__battle__ && window.BattleSkillsLab && window.BattleSkillsLab.snapshot()?.targetCount > 0),
      null,
      { timeout: 120000 }
    );
    const initial = await page.evaluate(() => ({
      url: location.search,
      lab: BattleSkillsLab.snapshot(),
      provider: !!(window.BattleTacticalMarchProvider && window.BattleTacticalMarchProvider.on),
      targetMeshes: __battle__.scene.meshes.filter(m => m.metadata && m.metadata.skillsLabTarget).length,
      oldFlags: ['localPlan', 'localAmbush', 'localManeuver', 'coveredBounds'].filter(
        k => new URLSearchParams(location.search).get(k) === '1'
      )
    }));
    /* Phase E E3c: the controller is the only tactical AI, so no URL flag selects it. */
    assert.equal(initial.provider, true, 'Skills Lab must run the tactical controller (march provider on)');
    assert.equal(initial.lab.controller, 'new', 'Skills Lab reports the tactical controller');
    assert.equal(initial.oldFlags.length, 0, 'skills mode must not silently enable old Phase C flags');
    assert.equal(initial.lab.type, 'native-tactical-skills-lab');
    assert.equal(initial.lab.isolated, true);
    assert.equal(initial.lab.targetDeaths, 0);
    assert.equal(initial.lab.targetCount, 10);
    assert.equal(initial.lab.rangeDistanceM, 70, 'native pre-spawn gap should match the default lab range');
    assert.ok(
      initial.targetMeshes >= initial.lab.targetCount * 3,
      'sandbox standee meshes must actually render for native targets'
    );
    assert.ok(initial.lab.units.length >= 20, 'real squad actors must be present');
    await page.evaluate(() => BattleSkillsLab.advance(7));
    const advanced = await page.evaluate(() => BattleSkillsLab.snapshot());
    assert.ok(advanced.time > initial.lab.time, 'real native steps must advance');
    const commanderAt = await page.evaluate(() => __battle__._generals?.us?.lastTickAt || 0);
    assert.ok(
      commanderAt > 0,
      'stepped Skills Lab must tick the real Commander/Meso clock alongside the soldiers'
    );
    assert.equal(advanced.targetDeaths, 0, 'inert targets cannot die');
    await page.screenshot({ path: out + '/range.png' });
    await page.evaluate(() => BattleSkillsLab.stageRetreat());
    const staged = await page.evaluate(() => BattleSkillsLab.snapshot());
    assert.ok(
      staged.events.some(e => e.kind === 'scripted premise'),
      'retreat staging must be explicitly recorded as synthetic premise'
    );
    await page.evaluate(() => BattleSkillsLab.reset());
    const reset = await page.evaluate(() => BattleSkillsLab.snapshot());
    assert.equal(reset.time, 0, 'native generation reset must reset the clock');
    assert.equal(reset.shots, 0, 'shot metrics reset without firing fake rounds');
    assert.equal(reset.targetCount, initial.lab.targetCount, 'same targets each replay');
    assert.equal(reset.seed, initial.lab.seed, 'identical range seed on replay');
    const singleSoldier = await soldierDrills(page, out);
    fs.writeFileSync(
      out + '/skills-lab.json',
      JSON.stringify(
        {
          initial,
          advanced,
          staged,
          reset,
          singleSoldier,
          errors
        },
        null,
        2
      )
    );
    // CDN model assets may be unavailable in the public checkout; note but do not
    // suppress errors caused by the Skills Lab itself.
    console.log(
      'SKILLS_LAB_BROWSER_DIAGNOSTIC',
      JSON.stringify({ total: errors.length, first: errors.slice(0, 8) })
    );
    const privateAudio404 = /HTTP 404 loading ['"]?\/grasstex\/Assets\/audio\//i;
    const gameErrors = errors.filter(e => !privateAudio404.test(e));
    assert.deepEqual(gameErrors, [], 'no browser runtime errors outside known private audio 404s');

    console.log(
      'SKILLS_LAB_NATIVE_SMOKE',
      JSON.stringify({
        seed: reset.seed,
        preview: process.env.GITHUB_SHA || 'local',
        targetCount: reset.targetCount,
        rendered: initial.targetMeshes,
        nativeSteps: advanced.time,
        controller: initial.lab.controller,
        reset: reset.time,
        browserErrors: errors.length
      })
    );
    await page.close();
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
