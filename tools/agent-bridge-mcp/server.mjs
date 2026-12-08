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
    description:
      'Battle clock, pause/speed, winner, seed, URL flags, build, and per side alive/kills plus roster and dead (alive rises when reinforcements arrive, so dead is the loss measure).',
    inputSchema: {}
  },
  relay('status')
);
server.registerTool(
  'battle_squads',
  {
    description:
      'Compact per-squad state (state, command phase, Macro mission, fire control, local task, route, movement) from the diagnostics exporter.',
    inputSchema: {
      faction: z.enum(['us', 'ge']).optional(),
      verbose: z
        .boolean()
        .optional()
        .describe('Include the full mission.observations evidence blob (very large; off by default)'),
      maxChars
    }
  },
  relay(
    'squads',
    a => ({ faction: a.faction, verbose: a.verbose }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_soldiers',
  {
    description:
      'Every man in one squad: role, hp, position, destination, engagement state, facing (yaw and forward vector), aim (target id, position, range, bearing off his bore), movement owner, suppression, stance, weapon, and condition (stress, band, peak, floor, cover, wounds). Living men only unless includeDead.',
    inputSchema: {
      squad: z.union([z.string(), z.number()]).describe('Squad id from battle_squads'),
      includeDead: z
        .boolean()
        .optional()
        .describe('Dead men keep engagement/mover/mind fields; off by default')
    }
  },
  relay('soldiers', a => ({ squad: a.squad, includeDead: a.includeDead }))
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
      samples: z.number().int().min(0).max(120).optional().describe('1 s samples to include (default 0)'),
      kinds: z
        .array(z.string())
        .optional()
        .describe('Only these marker kinds, e.g. ["loop-alert","phase-change"]'),
      observer: z
        .boolean()
        .optional()
        .describe(
          'Include the focused observer windows (full per-frame rosters; megabytes - off by default)'
        ),
      maxChars
    }
  },
  relay(
    'timeline',
    a => ({ since: a.since, samples: a.samples, kinds: a.kinds, observer: a.observer }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_diagnostics',
  {
    description:
      'Diagnostics export payload: compact (default), full, loops or orders. kind=loops returns just the Loop Watch alerts unless verbose is set. full and orders are very large: use maxChars.',
    inputSchema: {
      kind: z.enum(['compact', 'full', 'loops', 'orders']).optional(),
      verbose: z
        .boolean()
        .optional()
        .describe('For kind=loops, return the whole payload instead of the alerts'),
      maxChars
    }
  },
  relay(
    'diagnostics',
    a => ({ kind: a.kind, verbose: a.verbose }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_engagement',
  {
    description:
      'Who is actually fighting. Per faction: engagement-state histogram plus counts of men holding a target, in `engage`, in cover, prone, crouching, suppressed and stopped. Per squad the same counts. Use this instead of digging a histogram out of battle_timeline samples.',
    inputSchema: { faction: z.enum(['us', 'ge']).optional(), maxChars }
  },
  relay(
    'engagement',
    a => ({ faction: a.faction }),
    a => a.maxChars || DEFAULT_MAX_CHARS
  )
);
server.registerTool(
  'battle_find',
  {
    description:
      'Find the squads worth looking at: filter by faction, contact, squads where no man holds a target, or squads where every man is stopped at "arrived". Returns one compact row per match.',
    inputSchema: {
      faction: z.enum(['us', 'ge']).optional(),
      inContact: z.boolean().optional(),
      noTargets: z.boolean().optional().describe('Only squads where no living man holds a target'),
      stalled: z.boolean().optional().describe('Only squads where every living man is stopped at "arrived"'),
      minAlive: z.number().int().min(0).optional(),
      includeEmpty: z.boolean().optional().describe('Include squads with nobody alive (husk rows)'),
      maxChars
    }
  },
  relay(
    'find',
    a => ({
      faction: a.faction,
      inContact: a.inContact,
      noTargets: a.noTargets,
      stalled: a.stalled,
      minAlive: a.minAlive,
      includeEmpty: a.includeEmpty
    }),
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
      'Move and aim the active camera at a soldier, a squad centre, or a map point. mode="forward" or "shoulder" puts the camera behind a soldier looking down his own bore (what he is facing and shooting at); mode="eyes" puts it at his head. The reply says which camera answered, whether it actually moved, and the soldier\'s facing and aim.',
    inputSchema: {
      soldier: z.union([z.string(), z.number()]).optional(),
      squad: z.union([z.string(), z.number()]).optional(),
      x: z.number().optional(),
      z: z.number().optional(),
      distance: z.number().optional().describe('Metres behind the subject (default 12)'),
      height: z.number().optional().describe('Camera height above ground (default 2.4)'),
      lookAhead: z.number().optional().describe('How far down the bore to look, metres (default 60)'),
      mode: z
        .enum(['target', 'forward', 'shoulder', 'eyes'])
        .optional()
        .describe('target (default) aims where it stands; forward/shoulder/eyes need a soldier')
    }
  },
  relay('camera')
);
server.registerTool(
  'battle_screenshot',
  {
    description:
      'Screenshot as a PNG. Accepts the same framing arguments as battle_camera (soldier/squad/x,z, mode, distance), applied before the shot, so an over-the-shoulder frame is one call.',
    inputSchema: {
      width: z.number().int().min(160).max(1600).optional(),
      soldier: z.union([z.string(), z.number()]).optional(),
      squad: z.union([z.string(), z.number()]).optional(),
      x: z.number().optional(),
      z: z.number().optional(),
      distance: z.number().optional(),
      height: z.number().optional(),
      lookAhead: z.number().optional(),
      mode: z.enum(['target', 'forward', 'shoulder', 'eyes']).optional()
    }
  },
  async a => {
    try {
      const res = await callPage('screenshot', a || {});
      const m = /^data:(image\/\w+);base64,(.*)$/.exec(res.dataUrl || '');
      if (!m) throw new Error('page returned no image');
      return {
        content: [
          { type: 'image', mimeType: m[1], data: m[2] },
          {
            type: 'text',
            text:
              `sim time ${res.time}s, width ${res.width}px` +
              (res.framed
                ? ` — ${res.framed.mode} on ${res.framed.camera}, moved=${res.framed.moved}` +
                  (res.framed.note ? ` (${res.framed.note})` : '')
                : '')
          }
        ]
      };
    } catch (e) {
      return fail(e);
    }
  }
);

await server.connect(new StdioServerTransport());
log('MCP server ready on stdio');
