#!/usr/bin/env node
/* Live playtest agent bridge (battle/modules/99z-agent-bridge.js):
   1. without ?agentBridge=1 it installs nothing and opens no socket;
   2. with it, window.BattleAgent observes a battle without writing sim state, and its controls go
      only through the operator entry points (pause, resume, setTimeScale, fixed clock, restart). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(__dirname, '../../battle/modules/99z-agent-bridge.js');
const source = fs.readFileSync(file, 'utf8');
/* Results come from another vm realm: compare as plain JSON. */
const plain = x => JSON.parse(JSON.stringify(x));

function fakeSim() {
  const calls = [];
  const man = (id, x, z, extra) =>
    Object.assign(
      { id, role: 'rifleman', hp: 100, dead: false, root: { position: { x, y: 0, z } }, moveSpeed: 1.2 },
      extra
    );
  const usSquad = {
    id: 'us-1',
    faction: 'us',
    state: 'advance',
    captainAlive: true,
    inContact: true,
    _macroMission: { intent: 'attack', action: 'advance', status: 'active', objectiveId: 'obj-1' },
    mind: { n: 2, mean: 0.4, max: 0.7, shaken: 0, rattled: 1, broken: 0 },
    members: [
      man(1, 0, 0),
      man(2, 2, 0, {
        eng: { state: 'cower' },
        suppressedUntil: 99,
        prone: true,
        weapon: { kind: 'rifle', ammo: 3, reserveAmmo: 40 },
        reloading: true,
        _stress: 0.7,
        _band: 'rattled'
      })
    ]
  };
  const geSquad = {
    id: 'ge-1',
    faction: 'ge',
    state: 'defend',
    members: [man(3, 100, 50), man(4, 0, 0, { dead: true })]
  };
  const sim = {
    time: 12.3456,
    timeLimit: 600,
    timeScale: 1.5,
    paused: false,
    winner: null,
    factions: {
      us: { alive: 2, kills: 1, squads: [usSquad] },
      ge: { alive: 1, kills: 0, squads: [geSquad] }
    },
    _roster: { us: usSquad.members, ge: geSquad.members },
    heightAt: () => 2,
    scene: {
      metadata: { battleScenario: { seed: 'seed-7' } },
      activeCamera: {
        name: 'cam',
        radius: 10,
        setTarget(v) {
          calls.push(['setTarget', v.x, v.y, v.z]);
        }
      },
      getEngine: () => ({})
    },
    pause() {
      calls.push(['pause']);
      this.paused = true;
    },
    resume() {
      calls.push(['resume']);
      if (this.winner) return false;
      this.paused = false;
      return true;
    },
    setTimeScale(v) {
      calls.push(['setTimeScale', v]);
      this.timeScale = v;
    },
    restart() {
      calls.push(['restart']);
    },
    _fixedClock: {
      advance(sec) {
        calls.push(['advance', sec, sim.timeScale]);
        sim.time += sec;
        return 1;
      }
    }
  };
  return { sim, calls };
}

function load(search) {
  const sockets = [];
  const assigned = [];
  const win = {
    console,
    URLSearchParams,
    Promise,
    setTimeout: fn => fn(),
    BABYLON: {
      Vector3: function (x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
      }
    },
    BattleSim: { AI_TICK: 0.15 },
    /* Module 17 stand-in: snapshot reads the fake man's stress fields, writes nothing. */
    BattleSoldierMind: {
      snapshot: m =>
        m && m._stress != null
          ? { stress: m._stress, band: m._band, peak: m._stress, inCover: false, wounds: 0, fled: false }
          : { stress: 0, band: 'steady', peak: 0, inCover: false, wounds: 0, fled: false }
    },
    WebSocket: function (url) {
      sockets.push(url);
      this.readyState = 0;
    },
    document: {
      readyState: 'complete',
      body: { appendChild() {} },
      createElement: () => ({ style: {} }),
      addEventListener() {}
    },
    location: {
      search,
      pathname: '/battle_sim.php',
      hash: '',
      href: 'https://x/battle_sim.php' + search,
      assign: u => assigned.push(u)
    },
    GTLog() {}
  };
  win.window = win;
  vm.runInNewContext(source, win, { filename: file });
  return { win, sockets, assigned };
}

(async () => {
  // 1. Off by default.
  for (const search of ['', '?seed=1', '?agentBridge=0']) {
    const { win, sockets } = load(search);
    assert.equal(win.BattleAgent, undefined, `no BattleAgent for "${search}"`);
    assert.equal(sockets.length, 0, `no socket for "${search}"`);
  }
  console.log('PASS bridge is inert without ?agentBridge=1');

  // 2. Socket target and API-only mode.
  assert.deepEqual(load('?agentBridge=1').sockets, ['ws://127.0.0.1:8765']);
  assert.deepEqual(load('?agentBridge=1&agentBridgePort=9100').sockets, ['ws://127.0.0.1:9100']);
  assert.deepEqual(load('?agentBridge=1&agentBridgePort=0').sockets, []);
  console.log('PASS bridge connects only to 127.0.0.1 on the chosen port');

  // 3. Observe without writing.
  const { win, assigned } = load('?agentBridge=1&agentBridgePort=0&seed=7');
  const { sim, calls } = fakeSim();
  const A = win.BattleAgent;
  await assert.rejects(A.call('status'), /not started/);
  win.__battle__ = sim;
  const before = JSON.stringify(sim);
  const st = await A.call('status');
  assert.equal(st.time, 12.35);
  assert.equal(st.seed, 'seed-7');
  assert.equal(st.us.alive, 2);
  assert.equal(st.flags.seed, '7');
  const sq = await A.call('squads', { faction: 'ge' });
  assert.deepEqual(plain(sq.squads.map(s => s.id)), ['ge-1']);
  const men = await A.call('soldiers', { squad: 'us-1' });
  assert.deepEqual(plain(men.soldiers[1].pos), [2, 0]);
  assert.equal(men.captainAlive, true);
  assert.equal(men.mind.mean, 0.4, 'squad condition roll-up rides the soldiers reading');
  assert.equal(men.soldiers[0].mind.band, 'steady');
  assert.equal(men.soldiers[1].mind.stress, 0.7, 'per-man stress in the soldiers reading');
  assert.equal(men.soldiers[1].mind.band, 'rattled');
  assert.equal(men.soldiers[1].stance.prone, true);
  assert.equal(men.soldiers[1].weapon.ammo, 3);
  assert.equal(men.soldiers[1].weapon.reloading, true);
  const rx = await A.call('reactions');
  assert.equal(rx.factions.us.alive, 2);
  assert.equal(rx.factions.us.bands.rattled, 1);
  assert.equal(rx.factions.us.bands.steady, 1);
  assert.equal(rx.factions.us.reacting.cower, 1);
  assert.equal(rx.factions.us.suppressed, 1);
  assert.equal(rx.factions.us.maxStress, 0.7);
  assert.equal(rx.factions.ge.alive, 1, 'dead men are not counted as reacting or alive');
  const usRow = rx.squads.find(s => s.id === 'us-1');
  assert.equal(usRow.mission.intent, 'attack', "the General's mission rides the reaction table");
  assert.equal(usRow.mind.max, 0.7);
  assert.equal(usRow.reacting, 1);
  assert.deepEqual(
    plain(rx.reacting.map(m => [m.id, m.band, m.engagement])),
    [[2, 'rattled', 'cower']],
    'only the reacting man is listed'
  );
  const rxGe = await A.call('reactions', { faction: 'ge' });
  assert.deepEqual(Object.keys(rxGe.factions), ['ge'], 'faction filter narrows the table');
  console.log('PASS soldiers carry condition and reactions tables every layer');
  await assert.rejects(A.call('timeline'), /timeline recorder not loaded/);
  await assert.rejects(A.call('eval', { code: '1' }), /unknown method/);
  await assert.rejects(A.call('constructor'), /unknown method/);
  assert.equal(JSON.stringify(sim), before, 'observe calls must not change sim state');
  assert.equal(calls.length, 0);
  console.log('PASS observe calls read state only and unknown methods are refused');

  // 4. Controls go through operator entry points.
  await A.call('pause');
  assert.equal(sim.paused, true);
  await A.call('setSpeed', { speed: 99 });
  assert.equal(sim.timeScale, 16, 'speed is clamped');
  calls.length = 0;
  const stepped = await A.call('step', { seconds: 0.45 });
  assert.equal(stepped.stepped, 0.45);
  assert.equal(stepped.paused, true);
  const advances = calls.filter(c => c[0] === 'advance');
  assert.equal(advances.length, 3);
  assert.ok(
    advances.every(c => c[1] === 0.15 && c[2] === 1),
    'steps run on the fixed clock at scale 1'
  );
  assert.equal(sim.timeScale, 16, 'speed restored after stepping');
  const cam = await A.call('camera', { squad: 'us-1' });
  assert.deepEqual(plain(cam.target), [1, 3, 0]);
  await A.call('restart');
  assert.ok(calls.some(c => c[0] === 'restart'));
  const re = await A.call('reload', { flags: { seed: '9', follow: '1', agentBridgePort: null } });
  assert.match(re.reloading, /seed=9/);
  assert.match(re.reloading, /agentBridge=1/);
  assert.doesNotMatch(re.reloading, /agentBridgePort/);
  assert.equal(assigned.length, 1);
  sim.winner = 'us';
  await assert.rejects(A.call('step'), /ended/);
  console.log('PASS controls use pause/resume/setTimeScale/fixed clock/restart only');
})().catch(e => {
  console.error('FAIL', e);
  process.exit(1);
});
