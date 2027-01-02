/* global BraidTerrain, BraidSprites */
// No battle clock or simulation in the browser. Interpolate only the bodies this seat received.
import { assignedSnapshot, decode } from './snapshot.mjs';
import { createVoice } from './voice.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');
const colors = { us: '#99c9fa', ge: '#ffa493', neutral: '#fff2c2' };
const roles = ['Rifleman', 'Gunner', 'Scout', 'Sergeant', 'Medic'];
const factions = ['US', 'GE'];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
let socket,
  voice,
  info,
  terrain,
  seat,
  state,
  self,
  arrived,
  seq,
  live = false;
let byId = new Map();
let assigned = null,
  lastTick = -1;
// A stalled participant waits for another complete frame. Keep the high
// water mark through stalls, so a delayed duplicate cannot repaint a view.
const MAX_VIEW_AGE = 250;
let w,
  h,
  dpr,
  ppm = 15,
  lastVoice,
  speakingUntil;
let art;

function circle(g, x, y, r, color, fill = false) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    g.fillStyle = color;
    g.fill();
  } else {
    g.strokeStyle = color;
    g.stroke();
  }
}

// North up. The arrows mark the two start sides and the circles use the host's objective geometry.
function chart(room) {
  const g = $('plan').getContext('2d');
  g.clearRect(0, 0, 720, 500);
  g.fillStyle = '#10191240';
  g.fillRect(0, 0, 720, 500);
  g.textAlign = 'center';
  g.font = 'bold 16px monospace';
  g.fillStyle = '#f5efdfab';
  for (let i = 0; i <= 10; ++i) {
    const x = 110 + 50 * i;
    g.fillStyle = i % 5 ? '#d8deb622' : '#d8deb63d';
    g.fillRect(x, 0, 1, 500);
    g.fillRect(0, i * 50, 720, 1);
  }
  g.fillStyle = '#f5efdf';
  g.fillText('N', 55, 44);
  g.beginPath();
  g.moveTo(55, 52);
  g.lineTo(66, 90);
  g.lineTo(55, 82);
  g.lineTo(44, 90);
  g.fill();
  g.font = 'bold 18px monospace';
  for (const side of [0, 1]) {
    const color = side ? colors.ge : colors.us;
    const y = side ? 45 : 455;
    const dir = side ? 1 : -1;
    g.fillStyle = color;
    g.fillText((side ? 'GERMANY' : 'US ARMY') + '  ·  ' + room.alive[side], 360, y + 6);
    for (const x of [230, 360, 490]) {
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x, y + 28 * dir);
      g.lineTo(x, y + 110 * dir);
      g.lineTo(x - 12, y + 94 * dir);
      g.moveTo(x, y + 110 * dir);
      g.lineTo(x + 12, y + 94 * dir);
      g.stroke();
    }
  }
  g.lineWidth = 2;
  for (const o of room.objectives) {
    const scale = 500 / room.size,
      x = 110 + o.x * scale,
      y = 500 - o.z * scale;
    g.setLineDash([4, 5]);
    circle(g, x, y, o.r * scale, '#fbe4af');
    g.setLineDash([]);
    circle(g, x, y, 21, '#e5c586', true);
    g.fillStyle = '#151e17';
    g.fillText(o.id, x, y + 6);
  }
}

async function refresh() {
  if (socket) return;
  try {
    const response = await fetch('/status', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error();
    const room = await response.json();
    if (socket) return;
    chart(room);
    $('connection').textContent = room.players + ' / ' + room.capacity + ' connected';
    $('connection').classList.add('online');
    $('scenario').textContent = room.scenario + ' engagement';
    $('sector').textContent = room.size + ' m  ·  ' + 'Seed ' + room.seed;
    $('strength').textContent =
      room.capacity / 2 +
      ' vs ' +
      room.capacity / 2 +
      ' infantry. Take over one soldier. AI controls unclaimed positions.';
    $('squad').max = room.capacity / 16;
    $('squad').placeholder = 'Any of ' + room.capacity / 16 + ' squads';
    $('codeRow').hidden = !room.locked;
    $('code').required = !!room.locked;
    $('joinButton').disabled = room.players >= room.capacity;
  } catch {
    if (socket) return;
    $('connection').textContent = 'Server unavailable · retrying';
    $('connection').classList.remove('online');
    $('joinButton').disabled = true;
  }
}

function voiceStatus({ mic, muted, pending, talking, error }) {
  $('mic').disabled = pending;
  $('mic').textContent = pending ? 'Requesting…' : mic ? 'Disable mic' : 'Enable mic';
  $('mic').setAttribute('aria-pressed', String(mic));
  $('mic').classList.toggle('active', mic);
  $('mute').textContent = muted ? 'Unmute incoming' : 'Mute incoming';
  $('mute').setAttribute('aria-pressed', String(muted));
  for (const mode of ['radio', 'local']) {
    $(mode).disabled = !mic;
    $(mode).classList.toggle('active', talking === mode);
  }
  $('voiceError').textContent = error;
}
$('mic').onclick = () => voice?.toggleMic();
$('mute').onclick = () => voice?.toggleMute();

function clearView() {
  setMap(false);
  live = false;
  voice?.setAlive(false);
  self = state = null;
  byId.clear();
  resetControls();
  speakingUntil = 0;
  $('speaking').textContent = '';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  $('map').getContext('2d').clearRect(0, 0, 500, 500);
  for (const key of ['posture', 'ammo', 'condition', 'message', 'us', 'ge', 'clock']) $(key).textContent = '';
  $('hp').value = $('sta').value = 0;
  $('casualty').hidden = true;
}

function leave(notice = '') {
  const old = socket;
  socket = null;
  clearView();
  assigned = null;
  lastTick = -1;
  voice?.close();
  voice = null;
  old?.close();
  info = terrain = seat = null;
  $('notice').textContent = notice;
  $('lobby').hidden = false;
  $('field').hidden = true;
  $('network').textContent = $('speaking').textContent = '';
  speakingUntil = 0;
  void refresh();
}
$('return').onclick = $('leave').onclick = () => leave();
window.addEventListener('pagehide', () => {
  if (socket) leave();
});

function receive(data) {
  if (typeof data !== 'string') {
    if (new Uint8Array(data)[0] === 0x56) return voice.receive(data);
    if (!seat) return;
    if (!assigned) return snapshot(decode(data));
    const next = assigned.decode(data);
    if (
      next.round !== info.round ||
      next.assignment !== seat.assignment ||
      next.id !== seat.id ||
      next.tick <= lastTick
    )
      return;
    const me = next.bodies.find(b => b.id === seat.id);
    if (!me || me.side !== seat.team) throw new Error('Missing seat');
    if ((!me.alive || me.downed) && (next.bodies.length !== 1 || next.marks.length || next.effects.length))
      throw new Error('Inactive view');
    if (
      state &&
      (next.tick !== lastTick + 1 ||
        performance.now() - arrived > MAX_VIEW_AGE ||
        live !== (me.alive && !me.downed))
    ) {
      byId.clear();
      if (!me.alive || me.downed) clearView();
    }
    lastTick = next.tick;
    snapshot(next);
    return;
  }
  const m = JSON.parse(data);
  if (m.type === 'error') {
    if (!seat) return leave(m.message);
    $('message').textContent = m.message;
    $('deploy').disabled = false;
  } else if (m.type === 'welcome') {
    if (info) return;
    if (m.snapshotVersion !== undefined) {
      if (m.snapshotVersion !== 2 || !Number.isSafeInteger(m.round) || m.round < 1)
        throw new Error('Unsupported room version');
      assigned = assignedSnapshot([2], m.size);
    }
    info = m;
    terrain = BraidTerrain.create(m);
  } else if (m.type === 'seat') {
    if (!info || m.team !== info.team) return;
    if (
      assigned &&
      (m.round !== info.round ||
        !Number.isSafeInteger(m.assignment) ||
        m.assignment <= (seat?.assignment ?? 0) ||
        !Number.isInteger(m.id))
    )
      return;
    clearView();
    seat = m;
    $('unit').textContent = factions[info.team] + ' · Squad ' + seat.squad;
    $('weapon').textContent = seat.weapon || roles[seat.role];
    $('aid').hidden = seat.role !== 4;
    $('message').textContent = '';
    $('deploy').disabled = false;
    $('casualty').hidden = true;
  } else if (m.type === 'end') {
    const result = m.winner === 'draw' ? 'Draw.' : (m.winner === 'us' ? 'US Army' : 'German Army') + ' wins.';
    leave('Battle over. ' + result);
  }
}

$('join').onchange = () => {
  const auto = $('join').elements.team.value === 'auto';
  $('squadRow').hidden = auto;
  $('squad').disabled = auto;
};
$('join').onchange();
$('join').onsubmit = async event => {
  event.preventDefault();
  if (socket) return;
  $('joinButton').disabled = true;
  $('notice').textContent = 'Connecting…';
  const url = new URL('/battle', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = (socket = new WebSocket(url));
  ws.binaryType = 'arraybuffer';
  const join = {
    type: 'join',
    snapshotVersions: [1, 2],
    team: $('join').elements.team.value,
    code: $('code').value
  };
  if (join.team !== 'auto' && $('squad').value) join.squad = Number($('squad').value);
  seq = 0;
  arrived = performance.now();
  voiceStatus({ mic: false, muted: false, pending: false, error: '' });
  voice = createVoice({
    send: bytes => {
      if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 4096) ws.send(bytes);
    },
    onStatus: voiceStatus,
    onSpeaker: (id, mode) => {
      const friend = byId.get(id);
      lastVoice =
        (mode === 'radio' ? 'Radio' : 'Local') +
        (friend?.side === info?.team ? ' · ' + roles[friend.role] + ' #' + id : ' · Nearby voice');
      speakingUntil = performance.now() + 260;
    }
  });
  void voice.listen();
  ws.onclose = () => {
    if (ws === socket) leave('Connection closed. Join again to take a new seat.');
  };
  ws.onmessage = event => {
    if (ws !== socket) return;
    try {
      receive(event.data);
    } catch (error) {
      console.error(error);
      leave('Could not read battle data. Reload the page to retry.');
    }
  };
  const here = new URL(location.href);
  if (!here.searchParams.has('terrainArt')) {
    here.searchParams.set('terrainArt', 'normandy');
    history.replaceState(null, '', here);
  }
  art ??= Promise.all([
    import('/braid/terrain-art.js').then(() => import('/braid/terrain.js')),
    import('/braid/atlas.js'),
    import('/braid/sprites.js')
  ]);
  ws.onopen = async () => {
    try {
      await art;
    } catch {
      if (ws === socket) leave('Could not load the battlefield renderer. Reload the page to retry.');
      return;
    }
    if (ws === socket && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(join));
  };
};
$('deploy').onclick = () => {
  if (live || socket?.readyState !== WebSocket.OPEN) return;
  $('deploy').disabled = true;
  // The host may ignore an immediate retry after a failed transfer.
  const previous = seat;
  setTimeout(() => {
    if (previous === seat) $('deploy').disabled = false;
  }, 600);
  socket.send(JSON.stringify({ type: 'deploy' }));
};

// Derive stride distance and velocity only between consecutive sightings. An enemy omitted
// in this snapshot disappears immediately. Never extrapolate a hidden contact.
function snapshot(next) {
  const dt = Math.max(0.01, next.time - (state?.time ?? next.time));
  const current = new Map();
  for (const b of next.bodies) {
    const old = byId.get(b.id);
    b.x0 = old?.x ?? b.x;
    b.z0 = old?.z ?? b.z;
    b.angle0 = old?.heading ?? b.heading;
    b.vx = (b.x - b.x0) / dt;
    b.vz = (b.z - b.z0) / dt;
    b.step = Math.hypot(b.x - b.x0, b.z - b.z0);
    b.travel = (old?.travel ?? 0) + b.step;
    if (b.flash > 0) b.poseFiredAt = next.time;
    else b.poseFiredAt = old?.poseFiredAt;
    current.set(b.id, b);
  }
  arrived = performance.now();
  state = next;
  byId = current;
  const first = !self;
  self = current.get(seat.id);
  if (!self) throw new Error('Controlled soldier missing');
  if (first) {
    input.aim = self.heading;
    input.stance = ['stand', 'crouch', 'prone'].indexOf(self.stance);
    $('field').hidden = false;
    $('lobby').hidden = true;
    resize();
  }
  live = self.alive && !self.downed;
  voice.setAlive(live);
  if (live) $('message').textContent = '';
  if (!live && !$('map').hidden) setMap(false);
  if (!$('map').hidden) drawMap();
  if (!live) {
    resetControls();
    $('condition').textContent = self.downed ? 'Wounded' : 'Killed in action';
    if (!$('message').textContent)
      $('message').textContent = self.downed
        ? 'Wait for aid or take an available teammate.'
        : 'Take an available teammate to stay in the fight.';
  }
  $('casualty').hidden = live;
  $('us').textContent = 'US ' + next.alive[0];
  $('ge').textContent = 'GE ' + next.alive[1];
  const seconds = Math.max(0, Math.ceil(info.duration - next.time));
  $('clock').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  $('ammo').textContent = next.reload > 0 ? 'Reloading' : next.ammo + ' rds';
  $('hp').value = next.hp / next.maxHp;
  $('sta').value = next.stamina;
  $('posture').textContent = roles[seat.role] + ' · ' + self.stance + ' · ' + next.players + ' online';
}

const keys = new Set();
const input = { aim: 0, stance: 0 };
const held = new Map();
const sticks = { walk: $('walk'), aim: $('aim') };

function resetControls() {
  keys.clear();
  held.clear();
  Object.assign(input, {
    x: 0,
    z: 0,
    sprint: false,
    fire: false,
    pressed: false,
    steady: false,
    treat: false
  });
  for (const stick of Object.values(sticks)) {
    stick.style.removeProperty('--x');
    stick.style.removeProperty('--y');
  }
  voice?.ptt(null);
}
function transmit() {
  if (!live || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 8192) return;
  const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) || input.x;
  const z = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) || input.z;
  socket.send(
    JSON.stringify({
      type: 'input',
      seq: ++seq,
      x,
      z,
      aim: input.aim,
      stance: input.stance,
      sprint: input.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      steady: input.steady,
      fire: input.pressed || input.fire,
      treat: input.treat || keys.has('KeyE')
    })
  );
  input.pressed = false;
}
function stop() {
  resetControls();
  transmit();
}
window.addEventListener('blur', stop);
document.addEventListener('visibilitychange', stop);
window.addEventListener('keydown', event => {
  if (!live || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyM') setMap($('map').hidden);
  keys.add(event.code);
  const stance = event.code === 'KeyC' ? 1 : event.code === 'KeyZ' ? 2 : 0;
  if (stance) input.stance = input.stance === stance ? 0 : stance;
});
window.addEventListener('keyup', event => keys.delete(event.code));
canvas.oncontextmenu = event => event.preventDefault();
canvas.onwheel = event => {
  event.preventDefault();
  ppm = clamp(ppm * Math.exp(-event.deltaY * 0.001), 6, 38);
};
function aimMouse(event) {
  if (!live || event.pointerType === 'touch') return;
  input.aim = Math.atan2(event.clientX - w / 2, h / 2 - event.clientY);
  if (held.get(canvas) !== event.pointerId) return;
  input.fire = !!(event.buttons & 1);
  input.steady = !!(event.buttons & 2);
}
canvas.onpointerdown = event => {
  if (!live || event.pointerType === 'touch') return;
  held.set(canvas, event.pointerId);
  canvas.setPointerCapture(event.pointerId);
  aimMouse(event);
  if (input.fire) input.pressed = true;
};
canvas.onpointermove = canvas.onpointerup = aimMouse;
canvas.onpointercancel = canvas.onlostpointercapture = event => {
  if (held.get(canvas) !== event.pointerId) return;
  held.delete(canvas);
  input.fire = input.steady = false;
  if (event.type === 'pointercancel') input.pressed = false;
};

// Capture each control independently so touch move, aim and talk can coexist.
function hold(element, update) {
  element.onpointerdown = e => {
    if (held.has(element) || !live) return;
    e.preventDefault();
    held.set(element, e.pointerId);
    element.setPointerCapture(e.pointerId);
    update(e);
  };
  element.onpointermove = e => {
    if (held.get(element) === e.pointerId) update(e);
  };
  element.onpointerup =
    element.onpointercancel =
    element.onlostpointercapture =
      e => {
        if (held.get(element) !== e.pointerId) return;
        held.delete(element);
        update(null);
      };
}
for (const mode of ['local', 'radio']) hold($(mode), e => voice?.ptt(e ? mode : null));
hold($('aid'), e => {
  input.treat = !!e;
});
$('stance').onclick = () => {
  input.stance = (input.stance + 1) % 3;
};
$('zoom').onclick = () => {
  ppm = ppm < 12 ? 15 : ppm < 20 ? 24 : 8;
};
for (const [name, stick] of Object.entries(sticks))
  hold(stick, e => {
    const box = stick.getBoundingClientRect();
    const dx = e ? e.clientX - box.left - box.width / 2 : 0;
    const dy = e ? e.clientY - box.top - box.height / 2 : 0;
    const r = Math.hypot(dx, dy);
    const k = Math.min(1, (box.width * 0.34) / (r || 1));
    stick.style.setProperty('--x', dx * k + 'px');
    stick.style.setProperty('--y', dy * k + 'px');
    if (name === 'walk') {
      input.x = r > 6 ? dx / r : 0;
      input.z = r > 6 ? -dy / r : 0;
      input.sprint = r > box.width * 0.34;
    } else {
      if (r > 6) input.aim = Math.atan2(dx, -dy);
      input.fire = r > box.width * 0.31;
      if (input.fire) input.pressed = true;
    }
  });

function setMap(open) {
  const show = open && live;
  $('map').hidden = !show;
  $('mapButton').setAttribute('aria-expanded', String(show));
  if (show) drawMap();
}
$('mapButton').onclick = () => setMap($('map').hidden);
$('map').onclick = () => setMap(false);
function drawMap() {
  const g = $('map').getContext('2d');
  const scale = 500 / info.size;
  g.clearRect(0, 0, 500, 500);
  g.fillStyle = '#e7ebc327';
  for (let i = 0; i < 500; i += 50) {
    g.fillRect(i, 0, 1, 500);
    g.fillRect(0, i, 500, 1);
  }
  g.font = 'bold 18px monospace';
  g.textAlign = 'center';
  g.lineWidth = 2;
  for (const [index, o] of info.objectives.entries()) {
    const x = scale * o.x,
      y = 500 - scale * o.z;
    const color = colors[state.owners[index]];
    circle(g, x, y, o.r * scale, color);
    g.fillStyle = color;
    g.fillText(o.id, x, y + 6);
  }
  for (const b of state.bodies) {
    if (b !== self && b.side === info.team && b.squad === seat.squad && !b.downed)
      circle(g, b.x * scale, 500 - b.z * scale, 4, '#c2ed8d', true);
  }
  if (state.marks) {
    g.strokeStyle = '#ffe6a4';
    for (const mark of state.marks) {
      const x = mark.x * scale,
        y = 500 - mark.z * scale;
      g.beginPath();
      g.moveTo(x, y - 6);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 6);
      g.lineTo(x - 6, y);
      g.closePath();
      g.stroke();
    }
  }
  const x = self.x * scale,
    y = 500 - self.z * scale;
  circle(g, x, y, 10, 'white');
  circle(g, x, y, 5, '#fbe4af', true);
  g.fillStyle = '#fff5dc';
  g.fillText('N ↑', 250, 26);
  g.fillText(state.marks ? '◎ You    • Squad    ◇ Last seen' : '◎ You     • Squad', 250, 486);
}
function resize() {
  w = canvas.clientWidth;
  h = canvas.clientHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);

function marker(x, y, text, color) {
  ctx.fillStyle = '#111910de';
  const width = ctx.measureText(text).width + 12;
  ctx.fillRect(x - width / 2, y - 10, width, 20);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 4);
}

function draw(now) {
  const elapsed = Math.max(0, now - arrived);
  const alpha = Math.min(1, elapsed / 100);
  const time = state.time - (1 - alpha) * 0.1;
  const cx = self.x0 + (self.x - self.x0) * alpha,
    cz = self.z0 + (self.z - self.z0) * alpha;
  const px = x => w / 2 + (x - cx) * ppm;
  const py = z => h / 2 - (z - cz) * ppm;
  terrain.drawView(ctx, { x0: cx - w / (2 * ppm), z1: cz + h / (2 * ppm), w, h, ppm, dpr: 1 });
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 2;
  let nearest = Infinity,
    point;
  for (const [index, o] of info.objectives.entries()) {
    const x = px(o.x),
      y = py(o.z),
      distance = Math.hypot(o.x - cx, o.z - cz);
    const color = colors[state.owners[index]];
    circle(ctx, x, y, o.r * ppm, color);
    if (x > 30 && x < w - 30 && y > 65 && y < h - 90) marker(x, y, o.id, color);
    else if (distance < nearest) {
      nearest = distance;
      point = { x, y, color, id: o.id };
    }
  }
  if (point) {
    const dx = point.x - w / 2,
      dy = point.y - h / 2;
    const ratio = Math.min(
      (w / 2 - 48) / (Math.abs(dx) || 1),
      Math.max(24, h / 2 - 100) / (Math.abs(dy) || 1)
    );
    marker(w / 2 + dx * ratio, h / 2 + dy * ratio, point.id + ' · ' + Math.round(nearest) + 'm', point.color);
  }
  for (const b of state.bodies) {
    const x = px(b.x0 + (b.x - b.x0) * alpha),
      y = py(b.z0 + (b.z - b.z0) * alpha);
    if (x < -80 || x > w + 80 || y < -80 || y > h + 80) continue;
    const delta = b.heading - b.angle0;
    const pose = {
      ...b,
      heading: b.angle0 + Math.atan2(Math.sin(delta), Math.cos(delta)) * alpha,
      travel: b.travel - b.step * (1 - alpha),
      flash: elapsed < 80 ? b.flash : 0
    };
    if (b === self) pose.reload = state.reload;
    if (!b.alive || b.downed) pose.stance = 'prone';
    BraidSprites.draw(ctx, pose, x, y, ppm, b === self, time);
    if (b !== self) {
      const friend = b.side === info.team;
      const squad = friend && b.squad === seat.squad;
      const tint = squad ? '#c2ed8d' : friend ? '#91d2ff' : '#ffa087';
      const top = y - Math.max(10, ppm * 1.35);
      circle(ctx, x, top, 4, '#162017', true);
      circle(ctx, x, top, 3, tint, squad || b.human || !friend);
      if (b.downed) marker(x, top - 5, '+', tint);
      else if (b.human && friend) marker(x, top - 10, '#' + b.id, tint);
    }
  }
  for (const effect of state.effects) {
    const x = px(effect.x),
      y = py(effect.z);
    if (effect.kind === 'grenade') marker(x, y, '!', '#ff907c');
    else {
      const blast = effect.kind === 'explosion',
        radius = (effect.r || 4) * ppm;
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, radius);
      cloud.addColorStop(0, blast ? '#ffdc85fa' : '#babbb8f5');
      cloud.addColorStop(0.68, blast ? '#f78b3890' : '#aaa9a5dc');
      cloud.addColorStop(1, 'transparent');
      circle(ctx, x, y, radius, cloud, true);
    }
  }
  if (live) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(input.aim);
    ctx.fillStyle = '#fff3bd';
    ctx.fillRect(-1, -1.45 * ppm - 12, 2, 10);
    ctx.restore();
  }
}

function frame(now) {
  if (assigned && state && now - arrived > MAX_VIEW_AGE) {
    clearView();
    $('network').textContent = 'Waiting for server…';
  }
  if (state && self && !document.hidden) {
    try {
      draw(now);
    } catch (error) {
      console.error(error);
      leave('Could not render this battlefield. Reload the page to retry.');
    }
  }
  if (socket) {
    const age = now - arrived;
    const text = speakingUntil > now && live ? lastVoice : '';
    if ($('speaking').textContent !== text) $('speaking').textContent = text;
    if (age > 10000) leave('Battle connection timed out. Try joining again.');
    else if (state) {
      const warning = age > 1500 ? 'Waiting for server…' : '';
      if ($('network').textContent !== warning) $('network').textContent = warning;
    }
  }
  requestAnimationFrame(frame);
}
void refresh();
setInterval(refresh, 5000);
setInterval(transmit, 70);
requestAnimationFrame(frame);
