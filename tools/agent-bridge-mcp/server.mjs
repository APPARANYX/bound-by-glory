#!/usr/bin/env node
/* Local MCP server for live playtesting. Run on the machine whose browser shows the battle page.
   The page (opened with ?agentBridge=1) connects OUT to ws://127.0.0.1:<port>; this server relays MCP tool
   calls to window.BattleAgent on that page. Stdio MCP transport, so Claude Code starts it itself.
   Env: BBG_BRIDGE_PORT (default 8765), BBG_BRIDGE_ORIGINS (comma list of allowed page origins). */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import { z } from 'zod';

const PORT = Number(process.env.BBG_BRIDGE_PORT || 8765);
const ORIGINS = (
  process.env.BBG_BRIDGE_ORIGINS || 'https://test.ivandpopov.com,http://localhost,http://127.0.0.1'
)
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
const CALL_TIMEOUT_MS = 30000;
const DEFAULT_MAX_CHARS = 60000;

const log = (...a) => console.error('[agent-bridge]', ...a); // stdout belongs to MCP

function originAllowed(origin) {
  if (!origin) return false;
  return ORIGINS.some(o => origin === o || origin.startsWith(o + ':'));
}

/* ---- page link ---- */
let page = null;
let hello = null;
let nextId = 1;
const pending = new Map();

const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });
wss.on('listening', () =>
  log(`waiting for a battle page on ws://127.0.0.1:${PORT} (origins: ${ORIGINS.join(', ')})`)
);
wss.on('error', e => log('socket server error:', e.message));
wss.on('connection', (ws, req) => {
  const origin = req.headers.origin || '';
  if (!originAllowed(origin)) {
    log('refused page from origin', JSON.stringify(origin));
    ws.close(1008, 'origin not allowed');
    return;
  }
  if (page) page.close(1000, 'replaced by a newer page');
  page = ws;
  hello = null;
  log('page connected from', origin);
  ws.on('message', data => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }
    if (msg && msg.type === 'hello') {
      hello = msg;
      log('page:', msg.url);
      return;
    }
    const p = msg && pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    if (msg.error) p.reject(new Error(msg.error));
    else p.resolve(msg.result);
  });
  ws.on('close', () => {
    if (page === ws) {
      page = null;
      log('page disconnected');
    }
  });
});

function callPage(method, params) {
  if (!page || page.readyState !== 1)
    return Promise.reject(
      new Error(
        `No battle page connected. Open battle_sim.php with ?agentBridge=1 in Chrome on this machine (bridge port ${PORT}).`
      )
    );
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(
        new Error(`page did not answer ${method} within ${CALL_TIMEOUT_MS / 1000}s (tab in background?)`)
      );
    }, CALL_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    page.send(JSON.stringify({ id, method, params: params || {} }));
  });
}

function text(value, maxChars = DEFAULT_MAX_CHARS) {
  let s = typeof value === 'string' ? value : JSON.stringify(value);
  if (s.length > maxChars)
    s =
      s.slice(0, maxChars) +
      `\n...[truncated ${s.length - maxChars} chars; raise maxChars or narrow the query]`;
  return { content: [{ type: 'text', text: s }] };
}
function fail(e) {
  return { content: [{ type: 'text', text: String((e && e.message) || e) }], isError: true };
}
function relay(method, mapParams, maxCharsOf) {
  return async args => {
    try {
      const result = await callPage(method, mapParams ? mapParams(args || {}) : args || {});
      return text(result, maxCharsOf ? maxCharsOf(args || {}) : DEFAULT_MAX_CHARS);
    } catch (e) {
      return fail(e);
    }
  };
}

/* ---- MCP tools ---- */
const server = new McpServer({ name: 'bound-by-glory-battle', version: '0.1.0' });
const maxChars = z
  .number()
  .int()
  .min(1000)
  .max(400000)
  .optional()
  .describe('Truncate the JSON reply at this many characters');

server.registerTool(
  'battle_connection',
  { description: 'Is a battle page connected to the bridge, and which URL. Call first.', inputSchema: {} },
  async () =>
    text({
      connected: !!(page && page.readyState === 1),
      port: PORT,
      page: hello ? hello.url : null,
      hello: hello && hello.status
    })
);
server.registerTool(
  'battle_status',
  {
    description: 'Battle clock, pause/speed, winner, alive and kills per side, seed, URL flags, build.',
    inputSchema: {}
  },
  relay('status')
);
server.registerTool(
  'battle_squads',
  {
    description:
      'Compact per-squad state (state, command phase, Macro mission, fire control, local task, route, movement) from the diagnostics exporter.',
    inputSchema: { faction: z.enum(['us', 'ge']).optional(), maxChars }
  },
  relay(
    'squads',
    a => ({ faction: a.faction }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_soldiers',
  {
    description:
      'Every man in one squad: role, hp, position, destination, engagement state, movement owner, suppression, stance, weapon, and condition (stress, band, peak, floor, cover, wounds).',
    inputSchema: { squad: z.union([z.string(), z.number()]).describe('Squad id from battle_squads') }
  },
  relay('soldiers', a => ({ squad: a.squad }))
);
server.registerTool(
  'battle_reactions',
  {
    description:
      'The full reaction table: per faction band counts (steady/shaken/rattled/broken), reacting counts (cower/flee/freeze/rage), suppressed, mean/max stress; per squad state, command phase, leader, contact, Macro mission (General intent/action/status) and condition roll-up; every man currently reacting or suppressed.',
    inputSchema: { faction: z.enum(['us', 'ge']).optional(), maxChars }
  },
  relay(
    'reactions',
    a => ({ faction: a.faction }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_timeline',
  {
    description:
      'AI timeline markers since a sim time (default last 30 s) plus the latest 1 s samples and the focused observer.',
    inputSchema: {
      since: z.number().optional().describe('Sim seconds'),
      samples: z.number().int().min(0).max(120).optional(),
      maxChars
    }
  },
  relay(
    'timeline',
    a => ({ since: a.since, samples: a.samples }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_diagnostics',
  {
    description:
      'Diagnostics export payload: compact (default), full, loops (Loop Watch) or orders (order provenance and writer conflicts). Large: use maxChars.',
    inputSchema: { kind: z.enum(['compact', 'full', 'loops', 'orders']).optional(), maxChars }
  },
  relay(
    'diagnostics',
    a => ({ kind: a.kind }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool('battle_pause', { description: 'Pause the battle.', inputSchema: {} }, relay('pause'));
server.registerTool(
  'battle_resume',
  { description: 'Resume the battle (not after it has ended).', inputSchema: {} },
  relay('resume')
);
server.registerTool(
  'battle_set_speed',
  {
    description: 'Set the sim time scale (0.1 to 16; the page UI uses 1, 4, 8).',
    inputSchema: { speed: z.number() }
  },
  relay('setSpeed', a => ({ speed: a.speed }))
);
server.registerTool(
  'battle_step',
  {
    description:
      'Advance N sim seconds on the fixed 0.15 s clock (AI ticks included), then leave the battle paused.',
    inputSchema: { seconds: z.number().min(0.15).max(120).optional() }
  },
  relay('step', a => ({ seconds: a.seconds }))
);
server.registerTool(
  'battle_restart',
  { description: 'Restart the battle on the same map and seed.', inputSchema: {} },
  relay('restart')
);
server.registerTool(
  'battle_reload',
  {
    description:
      'Reload the page with URL flags changed (e.g. {"seed":"42","follow":"1"}; null removes a flag). The bridge reconnects in a few seconds; check battle_connection.',
    inputSchema: { flags: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])) }
  },
  relay('reload', a => ({ flags: a.flags }))
);
server.registerTool(
  'battle_camera',
  {
    description:
      'Aim the active camera at a soldier, a squad centre, or a map point (x, z). Optional distance for orbit cameras.',
    inputSchema: {
      soldier: z.union([z.string(), z.number()]).optional(),
      squad: z.union([z.string(), z.number()]).optional(),
      x: z.number().optional(),
      z: z.number().optional(),
      distance: z.number().optional()
    }
  },
  relay('camera')
);
server.registerTool(
  'battle_screenshot',
  {
    description: 'Screenshot of the active camera as a PNG image.',
    inputSchema: { width: z.number().int().min(160).max(1600).optional() }
  },
  async a => {
    try {
      const res = await callPage('screenshot', { width: a && a.width });
      const m = /^data:(image\/\w+);base64,(.*)$/.exec(res.dataUrl || '');
      if (!m) throw new Error('page returned no image');
      return {
        content: [
          { type: 'image', mimeType: m[1], data: m[2] },
          { type: 'text', text: `sim time ${res.time}s, width ${res.width}px` }
        ]
      };
    } catch (e) {
      return fail(e);
    }
  }
);

await server.connect(new StdioServerTransport());
log('MCP server ready on stdio');
