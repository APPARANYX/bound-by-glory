let game = null,
  lastCam = null,
  soundEnabled = false,
  audioCtx = null,
  noiseBuffer = null,
  matchFrame = 0;
const roleNames = ['Rifleman', 'Gunner', 'Scout', 'Sergeant', 'Medic'];
function briefing() {
  closeSides();
  saveDraft();
  const errors = E.validate(mission);
  if (errors.length) {
    modal(
      'CHECK THE MAP',
      '<p>' +
        errors.map(html).join('\n\n') +
        '</p><button data-do="dismiss" class="wide gold">Back to map</button>'
    );
    return;
  }
  modal(
    'MISSION BRIEFING',
    '<div class="row"><h3>' +
      html(mission.name) +
      '</h3><span class="eyebrow">' +
      timeText(mission.duration) +
      '</span></div>' +
      '<p>' +
      html(mission.brief || 'Secure the objectives before time runs out.') +
      '</p><div class="objectiveSummary">' +
      objects('objective')
        .map(
          (o, i) =>
            '<div>' +
            tag(i, o.initial) +
            '<div class="row">' +
            html(o.name || 'Objective ' + letters[i]) +
            '<small>' +
            sides[o.initial] +
            '</small></div></div>'
        )
        .join('') +
      '</div>' +
      '<p>' +
      html(rules()) +
      (objects('nest').length
        ? ' <br><br><b>Machine guns</b> · Stand behind the sandbags and press F to take a place. Press X or move to leave.'
        : '') +
      '</p>' +
      titleLine('Choose your side') +
      '<div class="pick">' +
      (embeddedGame ? ['us', 'ge'] : ['us', 'ge', 'watch'])
        .map(
          k =>
            '<button class="card" data-do="start" data-side="' +
            k +
            '">' +
            (k === 'watch' ? '<span class="badge">' + icon('target') + '</span>' : badge(k)) +
            (k === 'watch' ? 'Observe' : k === 'us' ? 'Play US' : 'Play German') +
            '<small>' +
            (k === 'watch' ? 'AI vs AI' : objects(k).length * mission.perSquad + ' soldiers') +
            '</small></button>'
        )
        .join('') +
      '</div>' +
      '<p class="fileNote">' +
      (coarse()
        ? 'Drag the left stick to move. Touch the battlefield to aim and fire. Pinch to zoom.'
        : 'WASD to move. Shift to sprint. Aim with the mouse and hold left click to fire. C crouches, Z goes prone, G throws a grenade. Scroll to zoom. Space pauses.') +
      '</p>'
  );
}
function play(side, campaign = false) {
  if (embeddedGame) {
    dialog.close();
    try {
      const ok = campaign
        ? window.parent.braidMenu.playCampaign(E.sanitize(mission), mission.chapter)
        : window.parent.braidMenu.playMission(E.sanitize(mission), side === 'us' ? 0 : 1);
      if (!ok) throw Error('Mission could not start.');
    } catch (e) {
      message('Deployment unavailable', e.message);
    }
    return;
  }
  let b;
  try {
    b = E.start(campaign ? { ...mission, campaign: true } : mission);
  } catch (err) {
    message('Cannot start mission', err.message);
    return;
  }
  dialog.close();
  closeSides();
  if (!game) lastCam = { ...cam };
  else cancelAnimationFrame(matchFrame);
  held.clear();
  cancelPointer();
  $('tip').hidden = true;
  game = {
    b,
    side,
    player: null,
    campaign,
    hand: false,
    watch: side === 'watch',
    speed: 1,
    paused: false,
    last: performance.now(),
    acc: 0,
    stance: 0,
    stick: [0, 0],
    aim: null,
    fire: false,
    pulse: false,
    steady: false,
    grenade: false,
    roles: b.bodyList(),
    before: b.stats.shots,
    objectiveCount: 0
  };
  document.body.classList.add('playing');
  $('worksInfo').hidden = true;
  $('match').hidden = false;
  $('controls').hidden = false;
  $('battleEnd').hidden = true;
  resize();
  resetView(true);
  if (side !== 'watch') takeSoldier(side);
  else setMode();
  game.last = performance.now();
  updateHud();
  redraw();
  matchFrame = requestAnimationFrame(tick);
}
function toEditor() {
  if (!game) return;
  cancelAnimationFrame(matchFrame);
  held.clear();
  cancelPointer();
  game = null;
  $('worksInfo').hidden = !selectedWork;
  cam = { ...lastCam };
  document.body.classList.remove('playing', 'infantry');
  $('match').hidden = true;
  $('stick').hidden = true;
  $('tip').hidden = true;
  resize();
  refresh();
  redraw();
}
function setMode() {
  releaseWork();
  const h = game;
  h.aim = null;
  h.stance = 0;
  h.stick = [0, 0];
  h.throwAt = null;
  h.grenade = false;
  releaseFire();
  $('stick').hidden = !(coarse() && h.player);
  $('stick').firstElementChild.style.transform = '';
  map.style.cursor = h.player ? 'crosshair' : 'grab';
  document.body.classList.toggle('infantry', !!h.player);
  $('overview').hidden = !h.player;
  h.lastMini = null;
  $('controls').innerHTML = h.player
    ? '<button class="gold" data-do="mount" hidden>Use MG</button><button data-do="stance">Stand</button><button data-do="grenade">Grenade</button><button data-do="switch">Next unit</button><button data-do="observe">Observe</button>'
    : '<button data-do="take" data-side="us" class="us">Play US</button><button data-do="take" data-side="ge" class="ge">Play German</button>';
  if (h.campaign && !h.player) $('controls').querySelector('[data-side=ge]').remove();
  $('playerHud').innerHTML = '';
  h.lastInfo = '';
  h.lastScore = '';
  updateHud();
}
function takeSoldier(side) {
  if (game.campaign && side !== 'us') return;
  dismount();
  const h = game,
    b = h.b,
    live = b.fightingList(side === 'us' ? 0 : 1);
  if (!live.length) return observe();
  const ready = live.filter(p => p.role !== 4 || p.sidearm),
    list = ready.length ? ready : live;
  const last = list.indexOf(h.player);
  const squadIndex = Math.floor(objects(side).length / 2);
  const p =
    last >= 0
      ? list[(last + 1) % list.length]
      : list.find(p => p.squad === side + '-s' + squadIndex) || list[0];
  if (!b.rt.possess(p.idx)) return observe();
  if (p.gun) p.wantsGun = { id: p.gun.id, role: p.gun.role };
  h.side = side;
  h.player = p;
  h.watch = false;
  h.speed = 1;
  h.switchedAt = null;
  cam.zoom = clamp(Math.min(W, H) / 58, 7, 17) / baseScale();
  cam.x = p.x;
  cam.z = p.z;
  setMode();
  redraw();
}
function observe() {
  dismount();
  game.b.rt.release();
  game.player = null;
  game.watch = true;
  game.switchedAt = null;
  resetView(true);
  setMode();
  redraw();
}
function releaseFire() {
  if (game) {
    game.fire = false;
    game.steady = false;
  }
}
function follow() {
  const h = game;
  if (!h.player) return;
  const p = BraidPresentation.soldier(h.b, h.player, h.acc / h.b.dt);
  cam.x = p.x;
  cam.z = p.z;
}
function aimPointer(e, x, y, press) {
  const h = game;
  if (!h?.player || h.paused || h.b.ended) return;
  h.aim = [x, y];
  if (!press) return;
  if (e.button === 2) {
    h.steady = true;
    return;
  }
  if (h.grenade) {
    setThrow();
    return;
  }
  h.fire = true;
  h.pulse = true;
}
function setThrow() {
  const h = game,
    p = h.player;
  if (p?.gun || p?.wantsGun) return;
  if (!p || h.b.rt.f.grenades[p.idx] <= 0) {
    toast('No grenades left');
    h.grenade = false;
    return;
  }
  const [x, y] = h.aim || [W / 2, H * 0.2],
    a = Math.atan2(x - W / 2, H / 2 - y),
    d = clamp(Math.hypot(x - W / 2, y - H / 2) / scale(), 5, 39);
  h.throwAt = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
  h.grenade = false;
}
function sendInput() {
  const h = game,
    b = h.b,
    p = h.player;
  if (!p || p.downed || !p.alive) return;
  const dx = (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0) + h.stick[0],
    dz = (held.has('w') ? 1 : 0) - (held.has('s') ? 1 : 0) + h.stick[1];
  const mag = Math.hypot(dx, dz),
    sprint = held.has('shift') || Math.hypot(...h.stick) > 0.87;
  const move =
    mag < 0.08
      ? null
      : {
          x: p.x + (dx * 9) / mag,
          z: p.z + (dz * 9) / mag,
          mode: h.stance === 2 ? 'crawl' : h.stance === 0 && sprint ? 'dash' : 'walk'
        };
  if (p.wantsGun || p.gun) {
    if (move) dismount();
    else if (!p.gun && p.wantsGun && !b.nests?.near(p)) p.wantsGun = null;
    else if (p.gun?.role === 'assistant' && !b.nests.guns.find(v => v.id === p.gun.id)?.men.gunner)
      p.wantsGun = { id: p.gun.id, role: 'gunner' };
  }
  let aim = h.aim ? Math.atan2(h.aim[0] - W / 2, H / 2 - h.aim[1]) : null;
  if (h.campaign) b.engineers?.input(p, h.hand || held.has('e'));
  b.rt.playerInput({
    move,
    aim,
    fire: h.fire || h.pulse ? 3 : 0,
    steady: h.steady,
    stance: h.stance,
    throwAt: h.throwAt,
    fast: sprint,
    evenCrawl: h.stance === 2
  });
  h.pulse = false;
  h.throwAt = null;
}
function togglePause() {
  releaseWork();
  held.delete('e');
  const h = game;
  if (!h || h.b.ended) return;
  h.paused = !h.paused;
  h.last = performance.now();
  releaseFire();
  h.pulse = false;
  h.stick = [0, 0];
  held.clear();
  updateHud();
  redraw();
}
function score(b, k) {
  const other = k === 'us' ? 1 : 0;
  if (mission.victory !== 'points')
    return b.objectives.filter(o => o.owner === k).length + '/' + b.objectives.length;
  return (
    20 * b.objectives.filter(o => o.owner === k).length +
    b.stats.kills[k] +
    b.bodyList(other, true).length -
    b.fightingList(other).length
  );
}
function updateHud() {
  const h = game,
    b = h.b,
    p = h.player;
  workHud(h, p);
  const text =
    '<strong class="us">US ' +
    score(b, 'us') +
    '</strong><span class="flags">' +
    b.objectives.map((o, i) => tag(i, o.owner)).join('') +
    '</span><strong class="ge">GE ' +
    score(b, 'ge') +
    '</strong><span class="timer">' +
    (h.paused ? 'Paused' : timeText(Math.ceil(b.duration - b.time))) +
    '</span>';
  if (text !== h.lastScore) {
    $('score').innerHTML = text;
    h.lastScore = text;
  }
  const info = p
    ? '<strong>' +
      (p.gun ? (p.gun.role === 'assistant' ? 'Assistant' : 'Gunner') : roleNames[p.role]) +
      ' · ' +
      (p.gun
        ? p.gun.role === 'assistant'
          ? 'FEED'
          : p.weapon?.label || 'MG'
        : p.weapon?.model || p.sidearm?.w.model || 'Medic'
      ).toUpperCase() +
      '</strong><br>' +
      (!p.alive || p.downed
        ? 'Out of action'
        : Math.ceil(p.hp) + ' HP · ' + (p.reload > 0 ? 'Reloading' : (p.sidearm?.ammo ?? p.ammo) + ' rounds'))
    : b.fightingList(0).length + ' US · ' + b.fightingList(1).length + ' GE<br>In action';
  if (info !== h.lastInfo) {
    $('playerHud').innerHTML = '<div class="info">' + info + '</div>';
    h.lastInfo = info;
  }
  const action = k => document.querySelector('#match [data-do="' + k + '"]');
  const replace = (el, v) => {
    if (el.dataset.value !== v) {
      el.innerHTML = v;
      el.dataset.value = v;
    }
  };
  replace(action('speed'), h.speed + '×');
  action('speed').hidden = !!p;
  replace(action('pause'), icon(h.paused ? 'play' : 'pause'));
  replace(action('sound'), icon(soundEnabled ? 'sound' : 'mute'));
  if (p) {
    miniMap();
    const seat = p.alive && !p.downed && b.nests?.near(p);
    action('mount').hidden = !(p.alive && !p.downed && (seat || p.gun || p.wantsGun));
    replace(
      action('mount'),
      p.gun || p.wantsGun ? 'Leave · X' : seat?.role === 'assistant' ? 'Assist · F' : 'Use MG · F'
    );
    action('stance').hidden = action('grenade').hidden = !!p.gun;
    replace(action('stance'), ['Stand', 'Crouch', 'Prone'][h.stance]);
    action('stance').classList.toggle('goldText', !!h.stance);
    replace(action('grenade'), h.grenade ? 'Cancel' : 'Grenade · ' + b.rt.f.grenades[p.idx]);
    action('grenade').classList.toggle('goldText', h.grenade);
  }
}
function tick(now) {
  if (!game) return;
  const h = game,
    b = h.b,
    elapsed = clamp((now - h.last) / 1000, 0, 0.33);
  h.last = now;
  if (!h.paused && !b.ended) {
    h.acc += elapsed * h.speed;
    let steps = 0;
    while (h.acc >= b.dt && steps++ < 10 && !b.ended) {
      sendInput();
      b.step();
      h.acc -= b.dt;
      if (b.stats.shots !== h.before && soundEnabled) {
        const p =
          b.effects.find(f => f.kind === 'shot' && f.player) || b.effects.find(f => f.kind === 'shot');
        if (p) fx(p, false);
      }
      h.before = b.stats.shots;
      if (soundEnabled)
        for (const f of b.effects) if (f.kind === 'explosion' && f.life === f.max) fx(f, true);
      if (b.stats.captures.length > h.objectiveCount) {
        h.objectiveCount = b.stats.captures.length;
        const c = b.stats.captures.at(-1);
        toast(
          (c.owner === 'us' ? 'US' : 'German') +
            ' forces took ' +
            (objects('objective')[letters.indexOf(c.id)]?.name || c.id),
          1600
        );
      }
      if (h.player && (!h.player.alive || h.player.downed) && !b.ended) {
        if (h.switchedAt == null) {
          h.switchedAt = b.time;
          toast('Out of action · Switching soldiers', 1500);
        }
        if (b.time - h.switchedAt > 1.6) takeSoldier(h.side);
      }
    }
    if (steps > 0) updateHud();
    redraw();
  }
  if (b.ended) {
    finish();
    return;
  }
  matchFrame = requestAnimationFrame(tick);
}
function finish() {
  if (game.campaign) {
    const { winner, time } = game.b;
    return roadFinish({ chapter: mission.chapter, winner, time });
  }
  const b = game.b,
    win = b.winner === 'draw' ? 'Draw' : b.winner === 'us' ? 'US victory' : 'German victory';
  $('battleEnd').innerHTML =
    '<h2>' +
    win.toUpperCase() +
    '</h2><p>' +
    html(mission.name) +
    ' · ' +
    timeText(b.time) +
    '</p>' +
    ['us', 'ge']
      .map(
        (s, i) =>
          '<div class="row"><strong class="' +
          s +
          '">' +
          (i ? 'Germany' : 'United States') +
          '</strong><span>' +
          (mission.victory === 'points'
            ? b.objectives.filter(o => o.owner === s).length + ' flags · ' + score(b, s) + ' pts'
            : score(b, s) + ' flags held') +
          '</span></div>'
      )
      .join('') +
    '<div class="row"><span>Shots fired</span>' +
    b.stats.shots +
    '</div><div class="row"><span>Captures</span>' +
    b.stats.captures.length +
    '</div>' +
    '<div class="buttons"><button data-do="exit">Map</button><button class="gold" data-do="restart">Play again</button></div>';
  if (b.winner === 'us' && mission.chapter) {
    $('battleEnd').insertAdjacentHTML(
      'beforeend',
      '<button class="wide" data-do="outro">Watch closing scene</button>'
    );
  }
  $('battleEnd').hidden = false;
  $('controls').hidden = true;
  $('stick').hidden = true;
  releaseFire();
}
function drawBattle() {
  const h = game,
    b = h.b,
    p = h.player,
    s = scale(),
    alpha = clamp(h.acc / b.dt, 0, 1);
  g.save();

  const visible = v => !p || p.side === v.side || p.visible?.has(v.idx) || p.visibleDown?.has(v.idx);
  revealRooms(b, visible, s);
  drawPositions(s, visible);
  for (const [i, o] of b.objectives.entries()) drawFlag(o, i);
  workLayer(b, s);
  for (const body of h.roles) {
    if (!visible(body)) continue;
    const pose = BraidPresentation.soldier(b, body, alpha),
      [x, y] = xy(pose.x, pose.z);
    if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
    const own = p === body,
      d = clamp(s * 0.9, 4, 21),
      color = body.side === 0 ? blue : red;
    if (body.alive && !body.downed) {
      g.lineWidth = own ? 2.4 : 1.4;
      g.strokeStyle = own ? '#fff7ad' : color;
      if (own || !p || s < 6) {
        circle(x, y, own ? Math.max(d, 11) : d);
        g.fillStyle = own ? '#fdffbf20' : body.side === 0 ? '#123858b0' : '#782a20a0';
        g.fill();
        g.stroke();
      } else {
        circle(x, y - d - 4, 3);
        g.fillStyle = color;
        g.fill();
        g.strokeStyle = '#151d18';
        g.stroke();
      }
      if (own) {
        const v = Math.max(22, d * 1.45),
          a = pose.aimHeading ?? pose.heading;
        g.strokeStyle = '#fff5b5c0';
        g.lineWidth = 1.8;
        line(
          x + Math.sin(a) * v,
          y - Math.cos(a) * v,
          x + Math.sin(a) * (v + 20),
          y - Math.cos(a) * (v + 20)
        );
      }
    }
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    drawSoldier(g, pose, BraidPresentation.actionTime(b, alpha), Art, UnitMeta, s, Crew);
    g.restore();
  }
  for (const f of b.effects) {
    let [x, y] = xy(f.x, f.z);
    if (f.kind === 'shot') {
      const seat = b.bodies[f.from]?.gun;
      if (seat?.role === 'gunner') {
        const gun = b.nests.guns.find(v => v.id === seat.id);
        if (gun) {
          const mouth = BraidNests.at(gun, traverseHeading(gun, b.bodies[f.from]), [0, -63]);
          [x, y] = xy(mouth.x, mouth.z);
        }
      }
      if (p && b.bodies[f.from] && !visible(b.bodies[f.from])) continue;
      const [tx, ty] = xy(f.tx, f.tz),
        k = Math.min(1, alpha + 0.12),
        r = Math.max(0, k - 0.15);
      const X = t => x + (tx - x) * t,
        Y = t => y + (ty - y) * t;
      g.strokeStyle = '#fff6bd46';
      g.lineWidth = 0.9;
      line(x, y, X(k), Y(k));
      g.strokeStyle = '#ffdf94';
      g.lineWidth = 1.8;
      line(X(r), Y(r), X(k), Y(k));
    }
    if (f.kind === 'explosion' || f.kind === 'dust' || f.kind === 'miss') {
      const q = clamp(f.life / (f.max || 0.12), 0, 1),
        r = (f.r || 1.8) * (0.28 + 0.72 * (1 - q)) * s;
      const grad = g.createRadialGradient(x, y, 0, x, y, Math.max(r, 0.1));
      grad.addColorStop(0, f.kind === 'explosion' && q > 0.6 ? '#fff3b9' : '#d5bea2aa');
      grad.addColorStop(0.5, q > 0.7 ? '#ff9c39ac' : '#614e37a0');
      grad.addColorStop(1, '#392e1b00');
      g.fillStyle = grad;
      circle(x, y, r);
      g.fill();
    }
  }
  for (const f of b.smokes) {
    const [x, y] = xy(f.x, f.z),
      r = Math.max(1, f.r * s);
    const grad = g.createRadialGradient(x, y, 1, x, y, r * 1.35);
    grad.addColorStop(0, '#e0deda');
    grad.addColorStop(0.55, '#bec3bdee');
    grad.addColorStop(1, '#a6a99f00');
    g.fillStyle = grad;
    circle(x, y, r * 1.35);
    g.fill();
  }
  if (p) {
    const targets = b.objectives.filter(o => o.owner !== (p.side === 0 ? 'us' : 'ge'));
    const nearest = (targets.length ? targets : b.objectives).reduce((a, c) =>
      dist(c, p) < dist(a, p) ? c : a
    );
    const [x, y] = xy(nearest.x, nearest.z),
      d = dist(nearest, p);
    if (x < 10 || y < 10 || x > W - 10 || y > H - 10 || d < nearest.r * 1.3) {
      const a = Math.atan2(x - W / 2, H / 2 - y);
      const dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round((a * 4) / Math.PI) + 8) % 8];
      label(
        nearest.id + '  ·  ' + (d < nearest.r ? 'Inside objective' : Math.round(d) + ' m ' + dir),
        W / 2,
        mobile() && H > 540 ? 116 : 83,
        'bold 12px Sans',
        colors[nearest.owner]
      );
    }
    if (h.aim && !p.engineering) {
      const [ax, ay] = h.aim;
      g.lineWidth = 1.5;
      g.strokeStyle = h.grenade ? gold : '#fffbd6';
      circle(ax, ay, h.grenade ? 12 : 5);
      g.stroke();
      if (h.grenade) label('Throw', ax, ay - 25);
    }
  }
  g.restore();
}
// Optional short, original noise bursts for shot and blast feedback. No network or music.
function sound() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
    if (!noiseBuffer) {
      noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.72, audioCtx.sampleRate);
      const a = noiseBuffer.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    soundEnabled = !soundEnabled;
    updateHud();
  } catch {
    toast('Audio is unavailable in this browser');
  }
}
function fx(f, big) {
  const ctx = audioCtx,
    t = ctx.currentTime,
    dt = big ? 0.64 : 0.21,
    vol = (big ? 0.58 : f.player ? 0.26 : 0.14) / (1 + dist(cam, f) / 68);
  const a = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  a.buffer = noiseBuffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(big ? 1500 : 5600, t);
  filter.frequency.exponentialRampToValueAtTime(big ? 70 : 220, t + dt);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dt);
  a.connect(filter).connect(gain).connect(ctx.destination);
  a.start(t);
  a.stop(t + dt);
}
function stickMove(e) {
  if (!game?.player || !$('stick').hasPointerCapture(e.pointerId)) return;
  const r = $('stick').getBoundingClientRect(),
    x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - r.height / 2,
    k = Math.max(32, Math.hypot(x, y));
  game.stick = [x / k, -y / k];
  $('stick').firstElementChild.style.transform = 'translate(' + (x / k) * 32 + 'px,' + (y / k) * 32 + 'px)';
}
$('stick').onpointerdown = e => {
  $('stick').setPointerCapture(e.pointerId);
  stickMove(e);
};
$('stick').onpointermove = stickMove;
$('stick').onlostpointercapture = () => {
  if (game) game.stick = [0, 0];
  $('stick').firstElementChild.style.transform = '';
};
function miniMap() {
  const { b, player: p } = game;
  const c = $('overview'),
    t = c.getContext('2d'),
    n = c.width,
    k = n / b.size;
  if (!game.lastMini) {
    game.lastMini = document.createElement('canvas');
    game.lastMini.width = game.lastMini.height = n;
    const out = game.lastMini.getContext('2d');
    out.drawImage(backing, 0, 0, n, n);
    out.fillStyle = '#0d171758';
    out.fillRect(0, 0, n, n);
  }
  t.drawImage(game.lastMini, 0, 0);
  t.save();
  t.lineWidth = 2;
  t.strokeStyle = '#ffffff73';
  t.strokeRect(
    (p.x - W / (2 * scale())) * k,
    n - (p.z + H / (2 * scale())) * k,
    (W * k) / scale(),
    (H * k) / scale()
  );
  t.fillStyle = p.side === 0 ? blue : red;
  t.strokeStyle = '#0008';
  for (const v of game.roles) {
    if (!v.alive || v.downed || v.side !== p.side || p === v) continue;
    t.beginPath();
    t.arc(v.x * k, n - v.z * k, 4, 0, Math.PI * 2);
    t.stroke();
    t.fill();
  }
  for (const o of b.objectives) {
    const x = o.x * k,
      y = n - o.z * k;
    t.fillStyle = '#192320';
    t.strokeStyle = colors[o.owner];
    t.lineWidth = 3;
    t.beginPath();
    t.arc(x, y, 15, 0, Math.PI * 2);
    t.fill();
    t.stroke();
    t.font = 'bold 23px Sans';
    t.textAlign = 'center';
    t.fillStyle = colors[o.owner];
    t.fillText(o.id, x, y + 8);
  }
  engineerOverview(t, b, k, n);
  t.translate(p.x * k, n - p.z * k);
  t.rotate(p.heading);
  t.fillStyle = '#fff6c8';
  t.strokeStyle = '#171d18';
  t.beginPath();
  t.moveTo(0, -18);
  t.lineTo(-11, 11);
  t.lineTo(0, 7);
  t.lineTo(11, 11);
  t.closePath();
  t.fill();
  t.stroke();
  t.restore();
}
// Lift a roof only when a visible occupant needs to be seen. Reproduce the
// actual apertures from the collision model, including windowless small sheds.
function revealRooms(b, visible, s) {
  if (s < 1.3) return;
  const rooms = new Set();
  for (const man of game.roles) {
    if (!man.alive || !visible(man)) continue;
    const room = b.terrain.buildingAtPoint(man.x, man.z);
    if (room) rooms.add(room);
  }
  for (const room of rooms) {
    if (room.pillbox) {
      bunkerRoom(room, s);
      continue;
    }
    const [x, y] = xy(room.x, room.z),
      w = room.hw,
      h = room.hd;
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.rotate(-room.a);
    g.fillStyle = '#876950';
    g.fillRect(-w, -h, w * 2, h * 2);
    for (let i = 0; i < h * 2; i += 0.46) {
      g.fillStyle = i % 0.9 > 0.45 ? '#ddbf952c' : '#36291c22';
      g.fillRect(-w, i - h, w * 2, Math.min(0.41, 2 * h - i));
    }
    g.strokeStyle = '#181b17a1';
    g.lineWidth = 1.8;
    g.strokeRect(-w + 0.8, -h + 0.8, 2 * w - 1.6, 2 * h - 1.6);
    g.strokeStyle = '#443b31';
    g.lineWidth = 1.18;
    g.strokeRect(-w, -h, 2 * w, 2 * h);
    g.strokeStyle = '#c9b898';
    g.lineWidth = 0.64;
    g.strokeRect(-w, -h, 2 * w, 2 * h);
    g.restore();
    for (const post of room.posts) {
      const x = post.fx + post.nx * room.t,
        z = post.fz + post.nz * room.t;
      const [ax, ay] = xy(x - post.hw * post.tx, z - post.hw * post.tz);
      const [bx, by] = xy(x + post.hw * post.tx, z + post.hw * post.tz);
      g.strokeStyle = post.kind === 'door' ? '#aa906b' : '#4b473e';
      g.lineWidth = s * (post.kind === 'door' ? 2.3 : 1.18);
      line(ax, ay, bx, by);
      if (post.kind === 'window') {
        g.lineWidth = s * 0.38;
        g.strokeStyle = '#c7e0df';
        line(ax, ay, bx, by);
      }
    }
  }
}
