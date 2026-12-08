#!/usr/bin/env node
/* End-to-end check without a browser: start server.mjs as a real MCP stdio server, load the page module
   (battle/modules/99z-agent-bridge.js) in a vm with a fake battle and a real WebSocket, and call tools.
   Run: npm install && npm run check  (from tools/agent-bridge-mcp). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const moduleFile = path.resolve(here, '../../battle/modules/99z-agent-bridge.js');
const PORT = 18000 + Math.floor(Math.random() * 2000);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(here, 'server.mjs')],
  env: { ...process.env, BBG_BRIDGE_PORT: String(PORT) },
  stderr: 'pipe'
});
const client = new Client({ name: 'bridge-check', version: '0' });
await client.connect(transport);
const call = async (name, args = {}) => {
  const res = await client.callTool({ name, arguments: args });
  return res;
};
const json = res => JSON.parse(res.content[0].text);

try {
  const names = (await client.listTools()).tools.map(t => t.name).sort();
  assert.ok(names.includes('battle_status') && names.includes('battle_screenshot'), names.join(','));
  assert.ok(
    names.includes('battle_engagement') && names.includes('battle_find'),
    'participation readings are registered: ' + names.join(',')
  );
  assert.ok(!names.some(n => /eval|script|exec/.test(n)), 'no code-execution tool');

  let res = await call('battle_status');
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /No battle page connected/);

  // A page from a foreign origin is refused.
  const foreign = new WebSocket(`ws://127.0.0.1:${PORT}`, { origin: 'https://evil.example' });
  const code = await new Promise(r => foreign.on('close', c => r(c)));
  assert.equal(code, 1008);

  // Load the real page module with a fake battle.
  const sim = {
    time: 5,
    timeLimit: 600,
    timeScale: 1,
    paused: false,
    winner: null,
    factions: { us: { alive: 1, kills: 0, squads: [] }, ge: { alive: 1, kills: 0, squads: [] } },
    _roster: { us: [], ge: [] },
    scene: { metadata: {}, activeCamera: null, getEngine: () => ({}) },
    pause() {
      this.paused = true;
    },
    resume() {
      this.paused = false;
      return true;
    },
    setTimeScale(v) {
      this.timeScale = v;
    },
    _fixedClock: {
      advance(s) {
        sim.time += s;
      }
    }
  };
  const win = {
    console,
    URLSearchParams,
    Promise,
    setTimeout,
    BattleSim: { AI_TICK: 0.15 },
    WebSocket: class extends WebSocket {
      constructor(url) {
        super(url, { origin: 'http://localhost:8080' });
      }
    },
    document: {
      readyState: 'complete',
      body: { appendChild() {} },
      createElement: () => ({ style: {} }),
      addEventListener() {}
    },
    location: {
      search: `?agentBridge=1&agentBridgePort=${PORT}&seed=3`,
      pathname: '/battle_sim.php',
      hash: '',
      href: 'http://localhost:8080/battle_sim.php',
      assign() {}
    },
    __battle__: sim
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(moduleFile, 'utf8'), win, { filename: moduleFile });

  for (let i = 0; i < 50; i++) {
    if (json(await call('battle_connection')).connected) break;
    await sleep(100);
  }
  const conn = json(await call('battle_connection'));
  assert.equal(conn.connected, true);
  assert.match(conn.page, /battle_sim\.php/);

  const st = json(await call('battle_status'));
  assert.equal(st.time, 5);
  assert.equal(st.flags.seed, '3');

  const stepped = json(await call('battle_step', { seconds: 1.5 }));
  assert.equal(stepped.paused, true);
  assert.equal(stepped.stepped, 1.5);
  assert.ok(Math.abs(sim.time - 6.5) < 1e-9);

  json(await call('battle_set_speed', { speed: 4 }));
  assert.equal(sim.timeScale, 4);
  const resumed = json(await call('battle_resume'));
  assert.equal(resumed.paused, false);

  res = await call('battle_soldiers', { squad: 'nope' });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /unknown squad/);

  console.log(`PASS MCP server relays tools to the page bridge (${names.length} tools, port ${PORT})`);
} finally {
  await client.close();
}
process.exit(0);
