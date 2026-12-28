// Field survey and orders share the engine map. The editor always owns a separate copy.
let sector = 0,
  exploring = true,
  routes = true,
  troopPins = true,
  roofs = true,
  closeup = 0,
  manualLift = null,
  draft = null,
  draftUndo = null,
  frameHandle = 0,
  diagram = null,
  structures = [],
  paper = false;
const fieldSites = [
  [
    [255, 337, 'Western pillbox', 46],
    [203, 169, 'The landing', 74],
    [274, 282, 'Steel and wire', 31],
    [205, 204, 'Tool cache', 48],
    [524, 337, 'Eastern pillbox', 48]
  ],
  [
    [375, 250, 'The breach', 70],
    [489, 252, 'Eastern pillbox', 52],
    [235, 145, 'Beach stores', 74],
    [550, 380, 'Vierville', 92]
  ],
  [
    [552, 383, 'Château grounds', 95],
    [430, 258, 'Orchard', 118],
    [255, 130, 'Vierville', 108]
  ],
  [
    [210, 120, 'Road junction', 119],
    [370, 340, 'Lower road', 98],
    [600, 220, 'Upper road', 105]
  ],
  [
    [362, 252, 'Earth bank', 98],
    [177, 130, 'Approach', 99],
    [595, 365, 'Far field', 120]
  ],
  [
    [164, 102, 'Sunken lane', 114],
    [323, 162, 'Second gap', 95],
    [536, 198, 'Third bank', 98],
    [615, 294, 'Fourth bank', 98],
    [480, 375, 'Fifth bank', 98],
    [259, 402, 'Sixth bank', 98]
  ]
];
const num = n => String(n + 1).padStart(2, '0');
const act = (k, label, cls = '', extra = '') =>
  `<button class="${cls}" data-do="${k}" ${extra}>${label}</button>`;
const mark = (k, label, ico) => act(k, icon(ico) + '<span>' + label + '</span>');
function enterDraft(openCopy) {
  hideWork();
  stopTape();
  closeSides();
  exploring = false;
  paper = false;
  document.body.classList.remove('survey');
  if (openCopy) {
    mission = E.sanitize(presetMaps[sector]);
    undo = draft ? [draft] : [];
    redo = [];
  } else {
    mission = draft ? JSON.parse(draft) : E.sanitize(presetMaps[sector]);
    if (draftUndo) {
      undo = draftUndo.undo;
      redo = draftUndo.redo;
    }
  }
  tool = 'select';
  sel = -1;
  gesture = null;
  hover = null;
  $('layers').innerHTML = '';
  $('planBox').hidden = true;
  resize();
  resetView(true);
  saveDraft();
  refresh(true);
  redraw();
}
function openSurvey(n) {
  hideWork();
  if (!exploring || !draft) {
    draft = JSON.stringify(mission);
    draftUndo = { undo, redo };
    clearTimeout(editTimer);
  }
  if (n === undefined) n = Math.max(0, (mission.chapter || 1) - 1);
  sector = clamp(n, 0, 5);
  exploring = true;
  $('north').style.transform = sector === 5 ? 'rotate(90deg)' : '';
  $('north').querySelector('text').style.cssText =
    sector === 5 ? 'transform: rotate(-90deg);transform-box:fill-box;transform-origin:center' : '';
  document.body.classList.add('survey');
  closeSides();
  dialog.close();
  stopTape();
  held.clear();
  cancelPointer();
  hover = null;
  sel = -1;
  tool = 'pan';
  closeup = 0;
  manualLift = null;
  paper = false;
  mission = E.sanitize(presetMaps[sector]);
  diagram = E.compile(mission);
  structures = diagram.features.filter(o => o.type === 'building');
  const c = charts[sector];
  const army = k => objects(k).length * mission.perSquad;
  $('atlasHead').innerHTML =
    `${embeddedGame ? act('backmenu', icon('back'), '', 'aria-label="Return to title"') : ''}<div class="roadbrand"><span class="patch"></span><div><b>OPEN THE ROAD</b><small>CO. B &nbsp; / &nbsp; 121ST ENGINEERS</small></div></div>
   <div class="current"><div class="micro">${num(sector)} &nbsp; / &nbsp; ${c.date} 1944 &nbsp; · &nbsp; ${html(c.place)}</div>
   <strong>${html(c.title)}</strong></div>
   <label class="picker"><select id="pickField" aria-label="Battlefield">${charts.map((c, j) => `<option value="${j}" ${j === sector ? 'selected' : ''}>${num(j)} · ${html(c.title)}</option>`).join('')}</select></label>
   <div class="endgroup">${act('editfield', icon('pencil') + '<span>Edit map</span>', '', 'aria-label="Edit map" title="Edit a copy of this battlefield"')}
   ${act('campaign', 'Campaign', 'fieldBtn')}
   ${act('orders', icon('sound') + 'Briefing', 'ordersBtn')}
   ${act('play', icon('play') + 'Deploy', 'gold')}</div>`;
  $('pickField').onchange = e => openSurvey(+e.target.value);
  $('sectorList').innerHTML =
    `<div class="micro overline">Normandy &nbsp; / &nbsp; 1944</div><div id="fronts">${charts.map((v, i) => act('sector', `<img alt="" src="${plates[i].cuts[0]}"><span><small>${num(i)} &nbsp; ${v.date}</small><b>${html(v.title)}</b></span>`, 'sector', `data-i="${i}" aria-pressed="${i === sector}"`)).join('')}</div>
   <div class="fieldnote"><div class="micro">Mission objective</div><p>${html(c.goal)}</p>
   <div class="forceCount"><span>US &nbsp; ${army('us')}</span><span>GER &nbsp; ${army('ge')}</span><span>500 × 500 m</span></div></div>
   <div class="libline">${act('draft', icon('folder') + 'My draft')}${act('export', icon('download') + 'Export')}</div>`;
  const mobileList = act('mapfiles', icon('folder'), 'forPhone', 'aria-label="Map files"');
  $('layers').innerHTML =
    mark('route', 'Route', 'map') +
    mark('troops', 'Squads', 'target') +
    mark('roofs', 'Roofs', 'stack') +
    mark('site', 'Inspect', 'plus') +
    act('works', 'Defenses', 'defBtn') +
    mobileList;
  $('planBox').hidden = true;
  $('tip').hidden = true;
  setLayerButtons();
  resize();
  resetView();
  refresh(true);
  map.style.cursor = 'grab';
  $('fronts').querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest' });
}
function setLayerButtons() {
  for (const [name, on] of Object.entries({ route: routes, troops: troopPins, roofs: roofs })) {
    const el = $('layers').querySelector('[data-do=' + name + ']');
    if (el) el.setAttribute('aria-pressed', on);
  }
}
function site(j) {
  hideWork();
  const list = fieldSites[sector],
    v = list[j % list.length];
  closeup = (j + 1) % list.length;
  manualLift = null;
  cam = { x: 0.625 * v[0], z: 406.25 - 0.625 * v[1], zoom: Math.min(W, H) / v[3] / baseScale() };
  constrain();
  redraw();
  toast(v[2] + (v[2].includes('pillbox') ? '  ·  Tap the roof to look inside' : ''), 1650);
}
function inspectHere(p) {
  if (!tape && pickDefence(p)) return;
  const inside = structures.find(b => {
    const x = p.x - b.x,
      z = p.z - b.z,
      c = Math.cos(b.a),
      s = Math.sin(b.a);
    return Math.abs(x * c + z * s) < b.hw + 1 && Math.abs(z * c - x * s) < b.hd + 1;
  });
  if (inside) {
    manualLift = inside === manualLift ? null : inside;
    if (scale() < 5) {
      cam.x = inside.x;
      cam.z = inside.z;
      cam.zoom = Math.min(W, H) / Math.max(37, inside.hw * 4.3) / baseScale();
      constrain();
    }
    redraw();
    return;
  }
  const obj = diagram.objectives.find(o => dist(o, p) < Math.max(o.r, 14 / scale()));
  if (obj) toast(obj.id + '  /  ' + obj.name + '  ·  ' + obj.r + ' m radius');
}
function bunkerRoom(room, s) {
  const [x, y] = xy(room.x, room.z);
  if (x < -s * 20 || y < -s * 20 || x > W + s * 20 || y > H + s * 20) return;
  const o = { skin: 'pillbox', w: room.hw * 2, h: room.hd * 2, x: room.x, z: room.z };
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(-room.a);
  g.beginPath();
  g.rect(-room.hw - 0.05, -room.hd - 0.05, 2 * room.hw + 0.1, 2 * room.hd + 0.1);
  g.clip();
  RoadDefenses.base(g, o, Art);
  g.globalAlpha = 0.075;
  RoadDefenses.roof(g, o, Art);
  g.restore();
}
function houseRoom(b) {
  const s = scale(),
    [x, y] = xy(b.x, b.z);
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(-b.a);
  const w = b.hw,
    h = b.hd;
  g.fillStyle = '#937657';
  g.fillRect(-w, -h, w * 2, h * 2);
  g.fillStyle = '#67492c80';
  for (let i = -h; i < h; i += 0.43) g.fillRect(-w, i, 2 * w, 0.046);
  g.lineWidth = 0.9;
  g.strokeStyle = '#403931';
  g.strokeRect(-w, -h, 2 * w, 2 * h);
  g.lineWidth = 0.54;
  g.strokeStyle = '#ded1ae';
  g.strokeRect(-w, -h, 2 * w, 2 * h);
  g.restore();
  for (const post of b.posts) {
    const x = post.fx + post.nx * b.t,
      z = post.fz + post.nz * b.t;
    g.strokeStyle = post.kind === 'door' ? '#b29977' : '#485451';
    g.lineWidth = (post.kind === 'door' ? 1.2 : 0.99) * s;
    line(
      ...xy(x - post.hw * post.tx, z - post.hw * post.tz),
      ...xy(x + post.hw * post.tx, z + post.hw * post.tz)
    );
  }
}
function routeInk(cues, upto, frame) {
  const [x, y] = xy(0, 406.25),
    s = 0.625 * scale();
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let k = 0; k <= upto; k++) {
    for (const str of cues[k].paths) {
      const [a, b, c, d, e, f] = str.match(/-?[0-9.]+/g).map(Number);
      const p = new Path2D(str),
        color = sector === 2 && k === 0 ? '#e87153' : '#f8da8c';
      const thick = clamp(3.5 / s, 1.8, 7);
      g.globalAlpha = k === upto ? 1 : 0.86;
      g.strokeStyle = '#1b221ed9';
      g.lineWidth = thick * 2.18;
      g.stroke(p);
      g.strokeStyle = color;
      g.lineWidth = thick;
      g.stroke(p);
      g.save();
      g.translate(e, f);
      g.rotate(Math.atan2(f - d, e - c));
      g.beginPath();
      g.moveTo(2 * thick, 0);
      g.lineTo(-3 * thick, -2.27 * thick);
      g.lineTo(-2 * thick, 0);
      g.lineTo(-3 * thick, 2.27 * thick);
      g.closePath();
      g.lineWidth = thick * 0.76;
      g.strokeStyle = '#222820';
      g.stroke();
      g.fillStyle = color;
      g.fill();
      g.restore();
    }
  }
  g.restore();
}
function drawSurvey() {
  const s = scale(),
    c = charts[sector],
    brief = tape?.kind === 'plan',
    reserved = [];
  if (!diagram) return;
  if (!roofs || manualLift) {
    for (const b of structures) if (!roofs || b === manualLift) b.pillbox ? bunkerRoom(b, s) : houseRoom(b);
  }
  if ((routes || brief) && s < 5.5 && !selectedWork) {
    routeInk(c.briefing, brief ? tape.step : 2);
    const active = brief ? c.briefing.slice(0, tape.step + 1).flatMap(v => v.points) : null;
    diagram.objectives.forEach((o, i) => {
      if (active && !active.includes(i + 1)) return;
      const [x, y] = xy(o.x, o.z);
      const r = clamp(9 + s * 1.4, 10, 15);
      g.save();
      g.translate(x, y);
      g.shadowColor = '#091008ce';
      g.shadowBlur = 4;
      circle(0, 0, r);
      g.fillStyle = '#182827';
      g.fill();
      g.shadowBlur = 0;
      g.lineWidth = 2;
      g.strokeStyle = '#ffdf97';
      g.stroke();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ffedc4';
      g.font = 'bold ' + (r + 6) + 'px Display';
      g.fillText(o.id, 0, 1);
      reserved.push([x, y, r + 1, r + 1], [x, y + r + 12, o.name.length * (W < 570 ? 2.95 : 3.65) + 9, 11]);
      label(o.name, 0, r + 12, (W < 570 ? 'bold 10px' : 'bold 12px') + ' Sans', '#fff6dc', '#15201ef0');
      g.restore();
    });
  }
  if (troopPins && !brief && !selectedWork) {
    for (const [i, squads] of diagram.spawn.positions.entries()) {
      const tint = i ? '#ff9e84' : '#92d9ff';
      for (const [j, p] of squads.entries()) {
        const [x, y] = xy(p.x, p.z);
        let dx = 0,
          dy = 0;
        // Preserve the true anchor. Move only the NATO symbol when a label would obscure it.
        if (s < 5.5) {
          const wide = clamp(s * 0.8, 0.76, 1.25) * 10 + 2,
            tall = wide * 0.72;
          const overlaps = (u, v) =>
            reserved.some(([a, b, w, h]) => Math.abs(x + u - a) < w + wide && Math.abs(y + v - b) < h + tall);
          if (overlaps(0, 0)) {
            let found = false;
            for (let rad = 6; rad <= 84 && !found; rad += 4)
              for (let k = 0; k < 16; k++) {
                const u = Math.round(Math.sin((k * Math.PI) / 8) * rad),
                  v = -Math.round(Math.cos((k * Math.PI) / 8) * rad);
                if (x + u < wide || x + u > W - wide || y + v < tall || y + v > H - tall || overlaps(u, v))
                  continue;
                dx = u;
                dy = v;
                found = true;
                break;
              }
            if (Math.hypot(dx, dy) > 9) {
              const cut = Math.min(0.79, 13 / Math.hypot(dx, dy)),
                ax = x + cut * dx,
                ay = y + cut * dy;
              g.save();
              g.strokeStyle = '#1e231fe5';
              g.lineWidth = 3.8;
              line(ax, ay, x + dx, y + dy);
              g.strokeStyle = tint;
              g.lineWidth = 1.4;
              line(ax, ay, x + dx, y + dy);
              g.restore();
            }
          }
          reserved.push([x + dx, y + dy, wide, tall]);
        }
        g.save();
        g.translate(x, y);
        if (s > 3)
          for (const man of p.members) {
            circle((man.x - p.x) * s, (p.z - man.z) * s, clamp(s * 0.6, 2.1, 6));
            g.fillStyle = tint;
            g.strokeStyle = '#1a1d18';
            g.lineWidth = 1.6;
            g.fill();
            g.stroke();
          }
        g.translate(dx, dy);
        const k = clamp(s * 0.8, 0.76, 1.25);
        g.scale(k, k);
        g.fillStyle = i ? '#5c2720' : '#15374a';
        g.strokeStyle = tint;
        g.lineWidth = 1.7;
        g.fillRect(-9, -6, 18, 12);
        g.strokeRect(-9, -6, 18, 12);
        line(-8, -5, 8, 5);
        line(-8, 5, 8, -5);
        if (s > 2.9) label((i ? 'GE ' : 'US ') + (j + 1), 0, 18, 'bold 10px Mono', tint);
        g.restore();
      }
    }
  }
}
function surveyAction(k, el, n) {
  switch (k) {
    case 'sector':
      openSurvey(n);
      return true;
    case 'loadchapter':
      adopt(presetMaps[n]);
      return true;
    case 'survey':
      saveDraft();
      openSurvey();
      return true;
    case 'draft':
      dialog.close();
      enterDraft(false);
      return true;
    case 'mapfiles':
      modal(
        'BATTLEFIELD',
        act('editfield', 'Edit this map', 'wide') +
          act('draft', 'My draft', 'wide') +
          act('mapexport', 'Export mission file', 'wide') +
          act('dismiss', 'Close', 'wide')
      );
      return true;
    case 'mapexport':
      dialog.close();
      exportFile();
      return true;
    case 'editfield':
      dialog.close();
      enterDraft(true);
      return true;
    case 'route':
      routes = !routes;
      break;
    case 'troops':
      troopPins = !troopPins;
      break;
    case 'roofs':
      roofs = !roofs;
      manualLift = null;
      break;
    case 'site':
      site(closeup);
      return true;
    case 'orders':
      if (tape) {
        stopTape();
        if (campaignMode) showRoad(sector);
      } else beginPlan();
      return true;
    case 'narrator':
      narratorPick(el.dataset.name);
      return true;
    case 'cue':
      beginPlan(n, !!tape?.paused);
      return true;
    case 'intro':
      runScene(false);
      return true;
    case 'outro':
      runScene(true);
      return true;
    case 'tapePause':
      pauseTape();
      return true;
    case 'tapeClose':
      stopTape();
      return true;
    case 'tapeSkip':
      exitScene();
      return true;
    case 'tapeSound':
      tapeSound();
      return true;
    case 'play':
      stopTape();
      return false;
    case 'fit':
      if (exploring && !game) {
        hideWork();
        resetView();
        redraw();
        return true;
      }
      return false;
    default:
      return false;
  }
  setLayerButtons();
  redraw();
  return true;
}
function surveyKey(e) {
  if (dialog.open || e.target?.tagName === 'SELECT') return false;
  if (tape) {
    if (e.key === 'Escape') {
      stopTape();
      if (campaignMode) showRoad(sector);
    }
    if (e.key === ' ') {
      e.preventDefault();
      pauseTape();
    }
    return true;
  }
  if (!exploring || game) return false;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    openSurvey((sector + (e.key === 'ArrowRight' ? 1 : 5)) % 6);
  }
  if (e.key.toLowerCase() === 'f') {
    hideWork();
    resetView();
    redraw();
  }
  if (e.key === '+' || e.key === '=') zoom(1.3);
  if (e.key === '-') zoom(0.77);
  if (e.key === 'Escape') {
    hideWork();
    manualLift = null;
    resetView();
    redraw();
  }
  if (/^[1-6]$/.test(e.key)) openSurvey(+e.key - 1);
  return true;
}

// Use the supplied timed recordings and film plates. The caption clock continues if sound is denied.
let tape = null,
  quiet = false,
  voice = { active: 'us', us: 'female', ge: 'female' };
const tapeDeck = new Audio(),
  voiceKey = 'bbg.briefing.voices.v1';
try {
  const v = JSON.parse(localStorage.getItem(voiceKey) || '{}');
  for (const k of ['us', 'ge']) if (v[k] === 'veteran') voice[k] = 'veteran';
  if (v.active === 'ge') voice.active = 'ge';
} catch {}
function narratorPick(k) {
  if (k === 'us' || k === 'ge') voice.active = k;
  else if (k === 'veteran' || k === 'female') voice[voice.active] = k;
  try {
    const prior = JSON.parse(localStorage.getItem(voiceKey) || '{}');
    localStorage.setItem(voiceKey, JSON.stringify({ ...voice, side: prior?.side === 'ge' ? 'ge' : 'us' }));
  } catch {}
  beginPlan(tape?.step || 0, tape?.paused || false);
}
function fitPlan() {
  if (tape?.kind !== 'plan') return;
  map.style.height = 'calc(100% - ' + ($('planBox').offsetHeight + 16) + 'px)';
  resize();
  resetView();
  redraw();
}
new ResizeObserver(fitPlan).observe($('planBox'));
function stopTape() {
  const restore = map.style.height;
  map.style.height = '';
  cancelAnimationFrame(frameHandle);
  tapeDeck.onloadedmetadata = tapeDeck.onended = tapeDeck.onerror = null;
  tapeDeck.pause();
  tape = null;
  $('planBox').hidden = true;
  $('reel').hidden = true;
  $('reel').innerHTML = '';
  document.body.classList.remove('listening');
  if (restore) {
    resize();
    resetView();
  }
  redraw();
}
function tapeSound() {
  quiet = !quiet;
  tapeDeck.muted = quiet;
  transport();
}
function transport() {
  if (!tape) return;
  for (const [k, ic, title] of [
    ['tapePause', tape.paused ? 'play' : 'pause', tape.paused ? 'Resume' : 'Pause'],
    ['tapeSound', quiet ? 'mute' : 'sound', quiet ? 'Enable sound' : 'Mute']
  ]) {
    const el = $(tape.kind === 'plan' ? 'planBox' : 'reel').querySelector('[data-do="' + k + '"]');
    if (el) {
      el.innerHTML = icon(ic);
      el.setAttribute('aria-label', title);
      el.title = title;
    }
  }
}
function pauseTape() {
  const t = tape;
  if (!t) return;
  t.paused = !t.paused;
  if (t.paused) {
    if (!t.silent && tapeDeck.readyState >= 2 && !tapeDeck.seeking) t.time = tapeDeck.currentTime;
    t.playId++;
    tapeDeck.pause();
    cancelAnimationFrame(frameHandle);
  } else {
    t.last = performance.now();
    if (!t.silent) startDeck(t);
    frameHandle = requestAnimationFrame(updateTape);
  }
  transport();
}
function startDeck(t) {
  const ticket = ++t.playId;
  const at = t.time;
  t.awaiting = true;
  t.deadline = performance.now() + 8000;
  function fallback() {
    if (tape !== t || t.playId !== ticket || t.paused) return;
    t.playId++;
    tapeDeck.onloadedmetadata = null;
    tapeDeck.pause();
    t.silent = true;
    t.last = performance.now();
  }
  t.fallback = fallback;
  tapeDeck.onerror = fallback;
  function seek() {
    if (tape !== t || t.playId !== ticket || t.paused) return;
    try {
      if (Math.abs(tapeDeck.currentTime - at) > 0.015) tapeDeck.currentTime = at;
    } catch {
      fallback();
    }
  }
  tapeDeck.onloadedmetadata = seek;
  try {
    if (tapeDeck.readyState >= 1) seek();
    tapeDeck.play()?.catch(fallback);
  } catch {
    fallback();
  }
}
function cueTape(kind, src, clock, index, paused) {
  const time = clock.cues[index].at;
  const t = (tape = {
    kind,
    time,
    len: clock.duration,
    cues: clock.cues,
    paused,
    step: -1,
    line: -1,
    last: performance.now(),
    silent: false,
    playId: 0
  });
  tapeDeck.onerror = null;
  tapeDeck.src = src;
  tapeDeck.muted = quiet;
  if (!paused) startDeck(t);
  transport();
  updateTape(t.last);
}
function updateTape(now) {
  const t = tape;
  if (!t) return;
  if (!t.paused) {
    const elapsed = Math.max(0, now - t.last) / 1000;
    t.last = now;
    if (t.silent) t.time += elapsed;
    else if (tapeDeck.ended) t.time = t.len;
    else if (
      !tapeDeck.paused &&
      !tapeDeck.seeking &&
      tapeDeck.readyState >= 2 &&
      tapeDeck.currentTime > t.time
    ) {
      t.time = tapeDeck.currentTime;
      t.awaiting = false;
    } else if (t.awaiting && now >= t.deadline) t.fallback();
  }
  if (t.time >= t.len) return t.kind === 'plan' ? runScene(false) : exitScene();
  let step = 0;
  while (step + 1 < t.cues.length && t.time >= t.cues[step + 1].at) step++;
  const cue = t.cues[step];
  if (t.kind === 'plan') {
    const lines = cue.lines;
    let active = 0;
    while (active + 1 < lines.length && t.time >= lines[active + 1].at) active++;
    if (step !== t.step || active !== t.line) {
      $('spoken').innerHTML = lines
        .map((v, j) => '<span class="' + (j === active ? 'saying' : '') + '">' + html(v.caption) + '</span>')
        .join(' ');
      t.line = active;
    }
    if (step !== t.step) {
      t.step = step;
      $$('[data-do=cue]').forEach((b, i) => b.setAttribute('aria-pressed', i === step));
      redraw();
    }
  } else {
    if (step !== t.step) {
      t.step = step;
      $('still').src = plates[mission.chapter - 1].cuts[(t.kind === 'out' ? 2 : 0) + step];
      $('dialogue').textContent = cue.caption;
    }
    $('still').style.transform =
      'scale(' + (1.015 + 0.07 * (step ? 1 - t.time / t.len : t.time / t.len)) + ')';
  }
  $('tapeLine').style.width = (100 * t.time) / t.len + '%';
  if (!t.paused) frameHandle = requestAnimationFrame(updateTape);
}
const tapeControls = () => act('tapePause', '') + act('tapeSound', '');
function beginPlan(step = 0, paused = false) {
  hideWork();
  stopTape();
  manualLift = null;
  resetView();
  const c = charts[sector],
    p = plates[sector],
    v = p.veteran ? voice[voice.active] : 'female';
  const toggle = (key, label) =>
    act('narrator', label, '', `data-name="${key}" aria-pressed="${key === voice.active || key === v}"`);
  $('planBox').innerHTML =
    `<div class="trow">${tapeControls()}<div class="tsteps">${c.briefing.map((t, i) => act('cue', num(i) + ' <span>' + html(t.title) + '</span>', '', `data-i="${i}"`)).join('')}</div>${act('tapeClose', icon('close'), '', 'aria-label="Close briefing"')}</div>
 <div class="tprogress"><div id="tapeLine"></div></div>
 <p id="spoken" aria-live="polite"></p><div class="trow choices">
 <div class="tsteps" role="group" aria-label="Narrator preset">${toggle('us', 'US')}${toggle('ge', 'German')}</div>
 <div class="tsteps" role="group" aria-label="Narrator voice">${toggle('female', 'Female')}${p.veteran ? toggle('veteran', 'Male · Veteran') : '<small>Only</small>'}</div>
 ${act('intro', 'Opening ' + icon('right'), 'gold')}</div>`;
  $('planBox').hidden = false;
  document.body.classList.add('listening');
  const key = v === 'veteran' ? 'veteran' : 'orders';
  cueTape('plan', p[key], roadClocks[sector][key], step, paused);
  fitPlan();
}
function runScene(close) {
  stopTape();
  const i = mission.chapter - 1,
    c = charts[i],
    f = plates[i];
  $('reel').innerHTML =
    `<div class="wideCut"><img id="still" alt=""><div class="filmText"><small>${c.date} 1944 &nbsp; / &nbsp; ${num(i)}</small><h2>${html(close ? c.ending_title : c.place)}</h2><p id="dialogue"></p></div></div><div class="trow">${tapeControls()}<div class="tprogress"><div id="tapeLine"></div></div>${act('tapeSkip', close ? (storyOnly ? 'Campaign' : 'Results') : 'Skip scene', 'gold')}</div>`;
  $('reel').hidden = false;
  cueTape(
    close ? 'out' : 'intro',
    close ? f.ending : f.scene,
    roadClocks[i][close ? 'ending' : 'scene'],
    0,
    false
  );
}
function exitScene() {
  const intro = tape?.kind === 'intro';
  stopTape();
  if (campaignMode) {
    if (storyOnly) {
      if (intro) runScene(true);
      else showRoad(sector);
    } else if (intro) roadDeploy();
    else roadDebrief();
  } else if (intro) briefing();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && tape && !tape.paused) pauseTape();
});
window.addEventListener('pagehide', stopTape);
