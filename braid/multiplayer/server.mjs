import http from 'node:http';
import https from 'node:https';
import { readFileSync, createReadStream } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { WebSocketServer, WebSocket } from 'ws';
import { routeVoice } from './voice.cjs';
import { mapScenario, validInput } from './room.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const assets = new Set([
  '/index.html',
  '/style.css',
  '/client.js',
  '/voice.js',
  '/capture.js',
  '/snapshot.mjs'
]);
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.webp': 'image/webp',
  '.json': 'application/json'
};
const local = new Set(['127.0.0.1', 'localhost', '::1']);
const codes = ['us', 'ge', 'auto'];
const MAX_QUEUE = 32 * 1024;

function serve(req, res, status) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  );
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  const path = req.url.split('?')[0];
  if (path === '/status')
    return res.writeHead(200, { 'Content-Type': types['.json'] }).end(JSON.stringify(status()));
  const url = path === '/' ? '/index.html' : path;
  let file;
  if (assets.has(url)) file = join(root, 'public', url);
  else if (/^\/braid\/(atlas|sprites|terrain|terrain-art)\.js$/.test(url)) file = join(root, '../..', url);
  else if (/^\/sprites\/(?:[a-zA-Z0-9_-]+\/)+[a-zA-Z0-9_-]+\.(webp|json)$/.test(url)) {
    file = join(root, '..', url);
    res.setHeader('Cache-Control', 'public, max-age=3600');
  } else return res.writeHead(404).end();
  res.setHeader('Content-Type', types[extname(url)]);
  const stream = createReadStream(file);
  stream.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(404).end()));
  stream.pipe(res);
}

export async function start({
  host = '127.0.0.1',
  port = 8787,
  origin = '',
  code = '',
  tls,
  seed = 7,
  squads = 25,
  duration = 900,
  size = 500,
  g8Visibility = false,
  wideControl = false,
  onSample,
  measureInputs = false
} = {}) {
  if (
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535 ||
    !Number.isInteger(seed) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 3600
  )
    throw new Error('Invalid port, seed or duration');
  if (origin && (new URL(origin).protocol !== 'https:' || new URL(origin).origin !== origin)) {
    throw new Error('BRAID_ORIGIN must be an HTTPS origin without path or trailing slash');
  }
  if ((!local.has(host) || origin) && (!origin || code.length < 12)) {
    throw new Error('Network games require BRAID_ORIGIN and a BRAID_CODE of at least 12 characters');
  }
  if (!local.has(host) && !tls) throw new Error('Use TLS on a network interface or proxy to loopback');
  const measuring = typeof onSample === 'function';
  if (measureInputs && (!measuring || !local.has(host) || origin))
    throw new Error('Input evidence requires a local diagnostic');
  if (wideControl && (!measuring || g8Visibility || !local.has(host) || origin))
    throw new Error('Wide control requires a local diagnostic');
  mapScenario(size, g8Visibility === true || wideControl === true);
  const peers = new Map();
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 });
  let info,
    terrain,
    state,
    workerReady = false,
    serial = 0,
    stepMs = 0,
    skipped = 0,
    stopping = false;
  const status = () => ({ ...info, ...state, players: peers.size, locked: !!code, stepMs, skipped });
  const handler = (req, res) => serve(req, res, status);
  const server = tls ? https.createServer(tls, handler) : http.createServer(handler);
  const worker = new Worker(new URL('./simulation.mjs', import.meta.url), {
    workerData: {
      seed,
      squads,
      duration,
      size,
      g8Visibility: g8Visibility === true,
      wideControl,
      measuring,
      measureInputs: measureInputs === true
    }
  });
  const post = msg => worker.postMessage(msg);
  const json = (p, data) => p.ws.send(JSON.stringify(data));
  function refuse(p, message) {
    json(p, { type: 'error', message });
    p.ws.close(1008, 'Admission refused');
  }
  const inputs = new Map();
  const control = setInterval(() => {
    if (!inputs.size) return;
    post({ type: 'inputs', batch: Array.from(inputs, ([key, { p, at }]) => [key, p, at]) });
    inputs.clear();
  }, 40);
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.waiting) ws.terminate();
      else {
        ws.waiting = true;
        ws.ping();
      }
    }
  }, 10000);

  function connect(ws) {
    const key = ++serial;
    const peer = {
      ws,
      alive: false,
      sendVoice(bytes) {
        if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 8192) ws.send(bytes);
      }
    };
    const deadline = setTimeout(() => ws.terminate(), 8000);
    let joined = false,
      windowAt = performance.now(),
      messages = 0,
      seq = -1,
      lastDeploy = -Infinity;
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => {
      ws.waiting = false;
    });
    ws.on('close', () => {
      clearTimeout(deadline);
      inputs.delete(key);
      if (peers.delete(key)) post({ type: 'leave', key });
    });
    ws.on('message', (buf, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      if (now - windowAt >= 1000) {
        messages = 0;
        windowAt = now;
      }
      if (++messages > 120) return ws.close(1008, 'Message rate');
      if (binary) {
        if (!peer.id || !routeVoice(peer, buf, peers.values(), now)) ws.close(1008, 'Invalid audio');
        return;
      }
      let p;
      try {
        p = JSON.parse(buf.toString());
      } catch {
        return ws.close(1008, 'Invalid JSON');
      }
      if (!joined) {
        if (p?.type !== 'join' || !codes.includes(p.team) || (code && p.code !== code))
          return refuse(peer, 'Check the side and join code.');
        if (
          p.squad !== undefined &&
          (!Number.isInteger(p.squad) || p.team === 'auto' || p.squad < 1 || p.squad > info.capacity / 16)
        )
          return refuse(peer, 'Choose an available squad and side.');
        const supported = p.snapshotVersions ?? [1];
        if (!Array.isArray(supported) || !supported.includes(info.snapshotVersion ?? 1))
          return refuse(peer, 'Incompatible snapshot version.');
        if (peers.size >= info.capacity || state.ended) return refuse(peer, 'Battle full or ending.');
        joined = true;
        peers.set(key, peer);
        post({ type: 'join', key, team: p.team, squad: p.squad });
        return;
      }
      if (!peer.id) return;
      if (p?.type === 'deploy') {
        if (now - lastDeploy < 500) return;
        lastDeploy = now;
        post({ type: 'deploy', key });
        return;
      }
      if (!validInput(p)) return ws.close(1008, 'Invalid controls');
      if (p.seq <= seq) return;
      seq = p.seq;
      if (inputs.get(key)?.p.fire) p.fire = true;
      inputs.set(key, { p, at: now });
    });
    ws.admitted = () => clearTimeout(deadline);
  }

  server.on('upgrade', (req, socket, head) => {
    const addr = server.address();
    const allowed = origin
      ? req.headers.origin === origin
      : ['127.0.0.1', 'localhost', '[::1]'].some(
          h => req.headers.origin === `${tls ? 'https' : 'http'}://${h}:${addr.port}`
        );
    if (req.url !== '/battle' || !allowed || !workerReady || wss.clients.size >= info.capacity + 16)
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    wss.handleUpgrade(req, socket, head, connect);
  });

  worker.on('message', msg => {
    if (stopping) return;
    if (msg.type === 'ready') {
      ({ info, terrain, state } = msg);
      workerReady = true;
      stepMs = skipped = 0;
    } else if (msg.type === 'join' || msg.type === 'deploy') {
      const p = peers.get(msg.key);
      if (!p || p.ws.readyState !== WebSocket.OPEN) return;
      if (!msg.seat) {
        if (msg.type === 'join') refuse(p, 'No available soldiers. Try another squad or side.');
        else
          json(p, { type: 'error', message: 'No replacement available. Wait for a medic or a free seat.' });
        return;
      }
      p.ws.admitted();
      if (msg.seat.assignment) inputs.delete(msg.key);
      Object.assign(p, msg.seat, { alive: false });
      if (msg.type === 'join') json(p, { type: 'welcome', ...info, ...terrain, team: p.team });
      json(p, { type: 'seat', ...msg.seat });
    } else if (msg.type === 'tick') {
      if (measuring) onSample(msg.sample);
      state = msg.state;
      stepMs = Math.round(msg.elapsed * 10) / 10;
      for (const f of msg.frames) {
        const p = peers.get(f.key);
        if (!p || p.ws.readyState !== WebSocket.OPEN) continue;
        if (f.round !== p.round || f.assignment !== p.assignment) continue;
        p.x = f.x;
        p.z = f.z;
        p.alive = f.alive && !state.ended;
        if (p.ws.bufferedAmount < MAX_QUEUE) p.ws.send(f.bytes);
        else skipped++;
        if (state.ended) {
          json(p, { type: 'end', winner: msg.winner });
          p.ws.close(1000, 'Round over');
        }
      }
    }
  });
  async function close() {
    if (stopping) return;
    stopping = true;
    workerReady = false;
    clearInterval(control);
    clearInterval(heartbeat);
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    server.close();
    server.closeAllConnections();
    await worker.terminate();
  }
  worker.on('error', err => {
    console.error('BRAID simulation stopped', err.message);
    void close();
  });
  try {
    await once(worker, 'message');
    server.listen(port, host);
    await once(server, 'listening');
  } catch (err) {
    await close();
    throw err;
  }
  const address =
    origin || `${tls ? 'https' : 'http'}://${host === '::1' ? '[::1]' : host}:${server.address().port}`;
  return { address, status, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.loadEnvFile('.env');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const env = process.env;
  const tls =
    env.BRAID_CERT || env.BRAID_KEY
      ? { cert: readFileSync(env.BRAID_CERT), key: readFileSync(env.BRAID_KEY) }
      : undefined;
  const game = await start({
    host: env.BRAID_HOST,
    port: Number(env.PORT || 8787),
    origin: env.BRAID_ORIGIN,
    code: env.BRAID_CODE,
    tls,
    g8Visibility: env.BRAID_G8_VISIBILITY === '1',
    size: Number(env.BRAID_MAP_METRES || 500),
    seed: Number(env.BRAID_SEED || 7),
    squads: Number(env.BRAID_SQUADS || 25),
    duration: Number(env.BRAID_SECONDS || 900)
  });
  console.log('BRAID room', game.address, game.status().capacity, 'seats');
  process.once('SIGINT', game.close);
  process.once('SIGTERM', game.close);
}
