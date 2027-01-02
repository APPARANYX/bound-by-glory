// Installed before dmloader so typing in a callsign never reaches the game's key handlers.
const query = new URLSearchParams(location.search);
if (
  query.get('menus') === '0' ||
  (query.get('menus') !== '1' &&
    (['0.5', '1', '2', '4', '8'].includes(query.get('speed')) ||
      ['man', 'tanks', 'mem', 'views'].some(k => query.has(k)) ||
      ['menu', 'play', 'perf'].some(k => query.get(k) === '1')))
)
  return;

const root = document.getElementById('field-menu');
const roles = ['Rifleman', 'Machine gunner', 'Scout', 'Sergeant', 'Medic'];
const forces = ['US Army', 'German Army'];
const crests = ['Star', 'Wings', 'Lightning', 'Mountain'];
const paths = {
  play: 'M5 3l14 9-14 9z',
  campaign: 'M3 21V3m1 1c7-5 10 5 17 0v11c-7 5-10-5-17 0',
  multi: 'M16 20v-2c0-5-13-5-13 0v2M9.5 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M17 5q6 3 0 6m1 4q4 1 3 5',
  person: 'M20 21v-2c0-6-16-6-16 0v2M12 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9',
  gear: 'M2 6h5m4 0h11M2 12h12m4 0h4M2 18h6m4 0h10M7 4h4v4H7zM14 10h4v4h-4zM8 16h4v4H8z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  back: 'M20 12H4m7-7-7 7 7 7',
  zoom: 'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M6 10h8M10 6v8',
  unzoom: 'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M6 10h8',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
  check: 'M4 12l5 5 11-11',
  next: 'M4 12h16m-7-7 7 7-7 7',
  machine: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  desktop: 'M2 4h20v13H2zM12 17v3m-5 0h10',
  phone: 'M6 2h12v20H6zM11 18h2',
  pad: 'M8 6h8c4 0 5 4 6 11q0 5-6-1H8q-6 6-6 1C3 10 4 6 8 6M6 11h4m-2-2v4m7-1h.5m2-2h.5',
  0: 'M4 20l6-8 2 2-6 8zM11 11l5-5 2 2-5 5m4-6 5-5M4 5l15 15M3 4l4 1-3 3z',
  1: 'M2 11h17m0-2v4m0-2h4M4 11V8h10v3m-6 1-4 8m4-8 4 8m1-8v4h4v-4',
  2: 'M8 6H6L2 16a4 4 0 1 0 8 0V6zm8 0h2l4 10a4 4 0 1 1-8 0V6zM10 10h4M3 15h6m6 0h6',
  3: 'M3 10l9-6 9 6M3 15l9-6 9 6M3 20l9-6 9 6',
  4: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  Star: 'M12 2l3 7 7 .5-5.5 5 2 7L12 18l-6.5 3.5 2-7-5.5-5L9 9z',
  Wings: 'M2 6l10 5 10-5-3 6-7 5-7-5zM6 16l6 4 6-4',
  Lightning: 'M14 2L5 14h6l-1 8 9-13h-6z',
  Mountain: 'M2 19L9 5l4 7 3-4 6 11zM7 10l2 2 2-2'
};
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]
  );
function icon(k, label = '') {
  const a = label ? 'role="img" aria-label="' + esc(label) + '"' : 'aria-hidden="true"';
  return '<svg class="icon" viewBox="0 0 24 24" ' + a + '><path d="' + paths[k] + '"/></svg>';
}
const badge = i => '<span class="shield">' + icon(crests[i]) + '</span>';
const btn = (action, text, cls = '', extra = '') =>
  '<button type="button" class="' +
  cls +
  '" data-action="' +
  action +
  '" ' +
  extra +
  '>' +
  text +
  '</button>';
const opts = (a, v) =>
  a
    .map(
      (name, i) => '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + esc(name) + '</option>'
    )
    .join('');
const select = (label, id, a, v) =>
  '<label>' + label + '<select id="fm-' + id + '">' + opts(a, v) + '</select></label>';
const field = (id, label, value, max) =>
  '<label>' +
  label +
  '<input id="fm-' +
  id +
  '" maxlength="' +
  max +
  '" value="' +
  esc(value) +
  '" autocomplete="off" spellcheck="false"></label>';
const get = id => root.querySelector('#fm-' + id);
const key = 'braid.field.v1';
const score = createFieldScore(SCORE_CONFIG, query, key);
function loadProfile() {
  let p;
  try {
    p = JSON.parse(localStorage.getItem(key));
  } catch {}
  const int = (v, max) => (Number.isInteger(v) && v >= 0 && v < max ? v : 0);
  const name = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 18) : d);
  let portrait = p ? int(p.portrait, 5) : 4;
  let appearance = p ? cleanFace(p.appearance) : portraitPreset(1, 0);
  // The original four army photos were two men followed by two women.
  // Keep the same sex and ordinal when upgrading a fixed army photo.
  if (appearance.uniform && portrait < 4) {
    appearance = portraitPreset(appearance.uniform, [0, 1, 6, 7][portrait]);
    portrait = 4;
  }
  return {
    name: name(p?.name, 'Private'),
    squad: name(p?.squad, 'Able'),
    crest: int(p?.crest, 4),
    portrait,
    appearance,
    side: int(p?.side, 2),
    slot: int(p?.slot, 5),
    role: int(p?.role, 5)
  };
}
let profile = loadProfile(),
  screen = 'home',
  cfg,
  settings,
  battle,
  slot = 0,
  target,
  side,
  scenario,
  seed;
let pending = false,
  from = 'home',
  gamepad = false,
  status = '',
  made = false,
  chartHits = [],
  portrait,
  appearance,
  closeMap = false,
  pane = 'map';
const number = n => String(n + 1).padStart(2, '0');
function photo(n) {
  if (n === 4)
    return '<canvas class="photo custom-photo" width="320" height="320" aria-hidden="true"></canvas>';
  return '<span class="photo face' + n + '" aria-hidden="true"></span>';
}
const smallScreen = () => window.matchMedia?.('(max-width:660px)').matches;

const queue = [];
const builderEnabled = query.get('missions') !== '0';
const explorerEnabled = query.get('sharedExplorerView') === '1';
let draftJSON, customMission;
const ready = m => m.state === 'ai' || m.state === 'you';
const current = () => battle?.groups.flatMap(g => g.men).find(m => m.state === 'you');
const nameOf = i => (side === profile.side && i === profile.slot ? profile.squad : 'Squad ' + (i + 1));
const clock = t => [Math.floor(t / 60), Math.floor(t % 60)].map(x => String(x).padStart(2, '0')).join(':');
function paint(name, body, focus) {
  screen = name;
  root.hidden = false;
  root.className = name;
  root.innerHTML = body;
  showPortrait(root.querySelector('.custom-photo'), name === 'profile' ? appearance : profile.appearance);
  root.scrollTop = 0;
  const el = (focus && root.querySelector(focus)) || root.querySelector('button:not(:disabled)');
  if (el) {
    el.focus({ preventScroll: true });
    revealSeat(el);
  }
}
function revealSeat(el) {
  const roll = el?.closest('.roll');
  if (!roll) return;
  // Scroll only the roster, leaving the outer page and map in place.
  const row = el.getBoundingClientRect(),
    list = roll.getBoundingClientRect();
  roll.scrollTop += Math.max(0, row.bottom - list.bottom) + Math.min(0, row.top - list.top);
}
// Only fetch the illustrated campaign when it is selected. The live game stays at the title screen.
const campaignEnabled = query.get('campaign') !== '0';
let road, loadingRoad;
function openCampaign() {
  if (road) return road.open();
  paint('roadLoading', '<div class="kicker" role="status">Opening campaign…</div>' + btn('back', 'Back'));
  if (loadingRoad) return;
  const script = document.createElement('script');
  loadingRoad = true;
  script.src = 'ROAD_BUNDLE';
  function failed() {
    loadingRoad = false;
    if (screen === 'roadLoading') home('Campaign unavailable. Choose Campaign to retry.');
  }
  script.onerror = failed;
  script.onload = () => {
    loadingRoad = false;
    if (!window.braidRoad) return failed();
    try {
      road = window.braidRoad({
        root,
        paths,
        btn,
        icon,
        number,
        clock,
        paint,
        home,
        startField,
        score,
        profileSide: () => profile.side,
        visible: () => screen === 'road',
        soundEnabled: () => query.get('sound') !== '0' && settings?.sound !== false
      });
    } catch (err) {
      console.error('Could not initialize campaign', err);
      return failed();
    }
    if (screen === 'roadLoading') road.open();
  };
  document.head.appendChild(script);
}
const currentScenarioLabel = () =>
  cfg ? cfg.scenarios.find(c => c.id === scenario)?.label || 'Quick Play' : 'Preparing battlefield…';
function home(note = '') {
  customMission = null;
  score.menu();
  const soon = (id, title) =>
    btn('', icon(id) + title + '<small>' + icon('lock') + ' Coming soon</small>', '', 'disabled');
  paint(
    'home',
    '<div class="motes" aria-hidden="true"></div>' +
      '<section class="front"><div class="wordmark" aria-label="Bound by Glory" role="img"></div>' +
      '<nav aria-label="Main menu">' +
      btn('quick', icon('play') + '<span>Quick Play</span>' + icon('next'), 'gold') +
      (campaignEnabled
        ? btn('campaign', icon('campaign') + '<span>Campaign</span><small>Open the Road</small>')
        : soon('campaign', 'Campaign')) +
      (builderEnabled ? btn('builder', icon('map') + 'Mission Builder') : '') +
      (explorerEnabled ? btn('explorer', icon('map') + 'Hinterland Explorer') : '') +
      soon('multi', 'Multiplayer') +
      btn('profile', icon('person') + 'Character Customization') +
      btn('settings', icon('gear') + 'Settings') +
      '</nav><div class="feedback" role="status">' +
      esc(note) +
      '</div></section>' +
      btn(
        'profile',
        photo(profile.portrait) +
          '<span class="idtext"><b>' +
          esc(profile.name) +
          '</b><small>' +
          esc(profile.squad) +
          ' ' +
          number(profile.slot) +
          ' · ' +
          roles[profile.role] +
          '</small></span>' +
          badge(profile.crest),
        'identity',
        'title="Edit service record"'
      ) +
      '<div class="foot"><span class="mode">' +
      icon('Star') +
      ' Local play</span>' +
      '<span class="keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> Navigate &nbsp; <kbd>Enter</kbd> Select</span>' +
      '<span class="scenario">' +
      esc(currentScenarioLabel()) +
      '</span></div>'
  );
}
function panel(name, title, contents, action, button) {
  paint(
    name,
    '<section class="paper"><div class="kicker">Bound by Glory</div><h1>' +
      title +
      '</h1>' +
      contents +
      '<div class="actions">' +
      btn('back', icon('back') + 'Back') +
      btn(action, button, 'gold') +
      '</div></section>',
    name === 'confirm' ? '[data-action="back"]' : '[data-action="' + action + '"]'
  );
}

function record(name, squad, crest, side, slot, role) {
  return (
    photo(portrait) +
    '<div><span class="kicker">Service record</span><b>' +
    esc(name.trim() || 'Private') +
    '</b><small>' +
    (appearance.uniform ? portraitForces[appearance.uniform] : forces[side]) +
    ' · ' +
    roles[role] +
    '</small><small>Squad ' +
    number(slot) +
    ' / ' +
    esc(squad.trim() || 'Able') +
    '</small></div>' +
    badge(crest)
  );
}
function syncCollection() {
  const selected = +get('collection').value;
  if (Number.isInteger(selected) && portraitForces[selected] && selected !== appearance.uniform) {
    appearance = portraitPreset(selected, appearance.head);
    portrait = selected ? 4 : 0;
    refreshCollection();
  }
}
function updateRecord() {
  syncCollection();
  root.querySelector('.seal').innerHTML = record(
    get('call').value,
    get('unit').value,
    +get('crest').value,
    +get('side').value,
    +get('slot').value,
    +get('role').value
  );
  showPortrait(root.querySelector('.custom-photo'), appearance);
}
function portraitChoices() {
  if (appearance.uniform) return baseFaces(appearance, 'face');
  return [0, 1, 2, 3]
    .map(n =>
      btn(
        'face',
        photo(n) + icon('check'),
        '',
        'data-i="' +
          n +
          '" aria-label="' +
          'Classic portrait ' +
          (n + 1) +
          '" aria-pressed="' +
          (portrait === n) +
          '"'
      )
    )
    .join('');
}
function refreshCollection() {
  const picker = root.querySelector('.profile-sex');
  if (picker) picker.innerHTML = appearance.uniform ? sexPicker(appearance.head, 'profile-sex') : '';
  const choices = root.querySelector('.faces');
  if (choices) choices.innerHTML = portraitChoices();
}
function customize() {
  const p = profile;
  portrait = p.portrait;
  appearance = { ...p.appearance };
  panel(
    'profile',
    'Character Customization',
    '<div class="file"><div class="seal">' +
      record(p.name, p.squad, p.crest, p.side, p.slot, p.role) +
      '</div><div class="portraits"><div class="pick-line">' +
      select('Portrait collection', 'collection', portraitForces, p.appearance.uniform) +
      '<div class="profile-sex">' +
      (appearance.uniform ? sexPicker(appearance.head, 'profile-sex') : '') +
      '</div></div><div class="faces" role="group" aria-label="Choose portrait">' +
      portraitChoices() +
      '</div></div>' +
      btn('portrait', icon('person') + 'Custom portrait' + icon('next'), 'edit-photo') +
      '<div class="form"><div class="pairs">' +
      field('call', 'Callsign', p.name, 18) +
      select('Insignia', 'crest', crests, p.crest) +
      field('unit', 'Squad name', p.squad, 18) +
      select('Squad number', 'slot', ['01', '02', '03', '04', '05'], p.slot) +
      select('Quick Play side', 'side', forces, p.side) +
      select('Preferred role', 'role', roles, p.role) +
      '</div><p>Choose a portrait, then use Custom portrait to edit it. Your Quick Play side is separate from your portrait collection.</p></div></div>',
    'save',
    'Save character'
  );
}
function conditions() {
  const weather = Object.entries(cfg.climate || {})
    .map(([k, values]) => select(k, k, ['Scenario default', ...values], 1 + values.indexOf(cfg.scenery?.[k])))
    .join('');
  panel(
    'conditions',
    'Battle setup',
    '<div class="pairs">' +
      select('Tanks per side', 'armor', ['None', '1', '2', '3'], cfg.armor) +
      select('Trucks per side', 'trucks', ['None', '1', '2', '3', '4'], cfg.trucks) +
      weather +
      '</div>',
    'prepare',
    'Update battle'
  );
}
function preferences() {
  const aa = ['fxaa', 'msaa', 'smaa', 'off'];
  const sharp = ['auto', 'full', 'low'].indexOf(window.braidSharp?.());
  panel(
    'settings',
    'Settings',
    '<div class="pairs">' +
      select('Battle sound', 'sound', ['Off', 'On'], +settings.sound) +
      select('Aim guides', 'guides', ['Off', 'On'], +settings.guides) +
      select('Anti-aliasing', 'aa', ['FXAA', 'MSAA', 'SMAA', 'Off'], aa.indexOf(settings.aa)) +
      select('Resolution', 'pixels', ['Automatic', 'Full', 'Low'], Math.max(0, sharp)) +
      '</div>' +
      '<p><b>Controls</b> &nbsp; WASD to move, mouse to aim, left click to fire. Press M, the controller Menu button or tap Menu to choose a role.</p>',
    'apply',
    'Apply settings'
  );
}
function request(q) {
  if (pending) return;
  pending = true;
  queue.push(q);
  paint(
    'waiting',
    '<div class="kicker" role="status">' + (q.id ? 'Taking command…' : 'Preparing battlefield…') + '</div>'
  );
}
function start() {
  score.stop();
  if (customMission) return request({ action: 'field', side });
  const fresh = !made || battle?.locked;
  made = true;
  request(
    fresh
      ? { action: 'new', scenario, seed, side, armor: cfg.armor, trucks: cfg.trucks, scenery: cfg.scenery }
      : { action: 'field', side }
  );
}
function choose(i, prefer) {
  slot = i;
  const g = battle.groups[i];
  const list = g?.men.filter(ready) || [];
  target = (
    list.find(m => m.state === 'you') ||
    (prefer && list.find(m => m.role === profile.role)) ||
    list[0]
  )?.id;
}
function receive(data) {
  if (data.ok) return 'deploy';
  pending = false;
  battle = data;
  if (customMission && data.ended) score.stop();
  if (roadChapter && data.ended) {
    returnToRoad(false);
    return 'show';
  }
  side = data.side;
  closeMap = false;
  pane = 'map';
  const idx = data.groups.findIndex(g => g.men.some(m => m.state === 'you'));
  const wanted = side === profile.side ? profile.slot : 0;
  const chosen =
    idx !== -1
      ? idx
      : data.groups[wanted]?.men.some(ready)
        ? wanted
        : data.groups.findIndex(g => g.men.some(ready));
  choose(Math.max(0, chosen), true);
  status = data.error || '';
  if (!status && !data.locked && side === profile.side) {
    if (chosen !== wanted) status = 'Saved squad unavailable. Choose another squad.';
    else if (!data.groups[chosen]?.men.some(m => ready(m) && m.role === profile.role))
      status = 'Preferred role unavailable. Choose another soldier.';
  }
  deploy();
  return screen === 'relief' ? 'wait' : 'show';
}
function system(m) {
  const human = m.state === 'you';
  const type = cfg.mobile ? 'phone' : 'desktop';
  const label = cfg.mobile ? 'Mobile' : 'Desktop';
  return (
    '<span class="owner" title="' +
    (human ? 'Human · ' + label : 'AI · Simulation') +
    '">' +
    (human
      ? icon('person', 'Human') + ' You ' + icon(type, label) + (gamepad ? icon('pad', 'Controller') : '')
      : icon('machine', 'Simulation') + ' AI') +
    '</span>'
  );
}
function roleRow(m, i) {
  const label = m.state === 'you' ? esc(profile.name) + ' · ' : '';
  const kit = m.riding ? 'In truck' : m.mounted ? 'Emplaced gun' : m.weapon;
  return btn(
    'role',
    '<span class="no">' +
      number(i) +
      '</span>' +
      (m.state === 'you' ? photo(profile.portrait) : icon(m.role)) +
      '<span class="desc"><b>' +
      label +
      roles[m.role] +
      '</b><small>' +
      esc(kit) +
      '</small></span>' +
      (m.mounted || m.riding ? '' : fieldKit(m.weapon)) +
      (ready(m) ? system(m) : '<small>' + (m.state === 'down' ? 'Down' : 'Killed') + '</small>'),
    'seat',
    'data-i="' +
      i +
      '" aria-pressed="' +
      (m.id === target) +
      '"' +
      (!ready(m) || battle.ended ? ' disabled' : '')
  );
}

function grid(x, z, size) {
  const cell = n => Math.max(0, Math.min(4, Math.floor((n * 5) / size)));
  return 'ABCDE'[cell(x)] + (1 + cell(size - z));
}
function intel() {
  const b = battle,
    g = b.groups[slot];
  const order = g?.order ? ' · Objective ' + esc(g.order) : '';
  const fix = g?.at
    ? grid(g.at[0], g.at[1], b.size) +
      ' · ' +
      (g.at[2] ? 'Reported ' + Math.floor(g.at[2]) + 's ago' : 'Position confirmed')
    : 'Awaiting report';
  const sightings = b.contacts
    .map(
      c =>
        grid(c.x, c.z, b.size) +
        ' ' +
        (c.source === 'seen' ? 'seen' : c.source === 'heard' ? 'heard' : 'reported') +
        ' ' +
        Math.floor(c.age) +
        's ago'
    )
    .join(' · ');
  return (
    '<div class="maphead"><b>Tactical map</b><span>' +
    Math.round(b.size) +
    ' m &nbsp; / &nbsp; ' +
    clock(b.time) +
    '</span>' +
    btn('zoom', zoomLabel(), 'zoom', 'aria-pressed="' + closeMap + '"') +
    '</div><div class="chart"><div class="mapview"><canvas id="fm-map" width="1024" height="1024" aria-label="North-up tactical map"></canvas></div></div>' +
    '<div class="legend"><span>● Friendly</span><span>◆ Objective</span><span>⊙ Seen / ? Report</span></div>' +
    '<div class="reports"><b>' +
    esc(nameOf(slot)) +
    '</b> · ' +
    fix +
    order +
    (g?.status ? ' · ' + esc(g.status) : '') +
    '<br>' +
    (sightings || 'No recent contacts') +
    (Number.isFinite(b.pool) ? ' · ' + b.pool + ' in reserve' : '') +
    '</div>'
  );
}
function zoomLabel() {
  return icon(closeMap ? 'unzoom' : 'zoom') + (closeMap ? 'Full map' : 'Zoom in');
}
function setZoom() {
  const map = get('map');
  const fix = chartHits.find(h => h.id === battle.groups[slot]?.id);
  // Center on the squad counter, clamping near edges to keep the paper in view.
  const origin = n => Math.max(0, Math.min(100, (n / 512 - 0.5) * 100)) + '%';
  map.style.transformOrigin = fix ? origin(fix.x) + ' ' + origin(fix.y) : 'center';
  map.style.transform = closeMap ? 'scale(2)' : '';
}
function takeLabel(m, me) {
  const mine = m?.state === 'you';
  const action = mine ? 'Resume' : me ? 'Switch soldier' : 'Deploy';
  return (
    '<span>' +
    action +
    (m && !mine
      ? '<small>Squad ' +
        number(slot) +
        ' · ' +
        roles[m.role] +
        ' ' +
        number(battle.groups[slot].men.indexOf(m)) +
        '</small>'
      : '') +
    '</span>' +
    icon('next')
  );
}
function selectSquad(i, focus) {
  choose(i, true);
  status = '';
  pane = 'roster';
  deploy(focus);
}
function deploy(focus) {
  if (battle.awaitingRelief && !battle.ended) {
    if (screen !== 'relief')
      paint(
        'relief',
        '<section class="paper"><h1>Waiting for reinforcements</h1>' +
          '<p role="status">The battle is running. Deployment will reopen when a soldier is available.</p>' +
          btn('leave', 'Leave battle') +
          '</section>',
        '[data-action="leave"]'
      );
    return;
  }
  const b = battle,
    me = current(),
    g = b.groups[slot],
    m = g?.men.find(v => v.id === target);
  const over = b.ended;
  const title = over
    ? 'Battle over'
    : !b.locked
      ? 'Deployment'
      : me
        ? 'Match paused'
        : 'Choose a new soldier';
  const scenarioName =
    customMission?.name || (roadChapter ? roadTitle : cfg.scenarios.find(c => c.id === scenario)?.label);
  const setup = customMission
    ? (b.locked ? '<strong>' + forces[side] + '</strong>' : select('Faction', 'force', forces, side)) +
      btn('orders', 'Orders · ' + clock(Math.max(0, customMission.duration - b.time)))
    : roadChapter || b.locked
      ? '<strong>' + forces[side] + ' &nbsp; / &nbsp; ' + esc(scenarioName) + '</strong>'
      : select('Faction', 'force', forces, side) +
        select(
          'Battle',
          'battle',
          cfg.scenarios.map(c => c.label),
          cfg.scenarios.findIndex(c => c.id === scenario)
        ) +
        '<label>Seed<input type="number" inputmode="numeric" min="1" max="999999" id="fm-seed" value="' +
        seed +
        '"></label>';
  const choices = b.groups.map(
    (v, i) =>
      (side === profile.side && i === profile.slot ? number(i) + ' ' + profile.squad : 'Squad ' + number(i)) +
      '   ·   ' +
      v.men.filter(ready).length +
      ' / ' +
      v.men.length
  );
  const notice = over
    ? b.winner
      ? 'Result · ' + String(b.winner).toUpperCase()
      : 'Battle complete'
    : status || (!m ? 'No available soldiers here. Choose another squad.' : '');
  const command = over
    ? customMission
      ? btn('replayMission', 'Play again', 'gold')
      : btn('leave', 'Main menu', 'gold')
    : btn('take', takeLabel(m, me), 'gold', !m ? 'disabled' : '');
  paint(
    'deployment',
    '<section class="desk" data-pane="' +
      pane +
      '"><header><div class="heading"><div class="kicker">' +
      (customMission ? 'Custom mission' : roadChapter ? 'Company B · ' + esc(roadTitle) : 'Quick Play') +
      '</div><h1>' +
      title +
      '</h1>' +
      (customMission
        ? '<span class="mission-name">' + esc(scenarioName) + '</span>'
        : roadChapter || b.locked
          ? ''
          : '<span class="battle-name">' + esc(scenarioName) + '</span>') +
      '</div><div class="setup">' +
      setup +
      '</div></header>' +
      '<div class="tabs" role="group" aria-label="Deployment view">' +
      btn('map', icon('map') + 'Map', '', 'aria-pressed="' + (pane === 'map') + '"') +
      btn(
        'roster',
        icon('multi') + 'Squad ' + number(slot),
        '',
        'aria-pressed="' + (pane === 'roster') + '"'
      ) +
      '</div><div class="spread"><section class="map">' +
      intel() +
      '</section>' +
      '<section class="roster"><div class="unit">' +
      (side === profile.side && slot === profile.slot ? badge(profile.crest) : icon('multi')) +
      select(
        side === profile.side && slot === profile.slot ? 'My squad  /  On duty' : 'Squad  /  On duty',
        'squad',
        choices,
        slot
      ) +
      (side === profile.side && slot !== profile.slot && b.groups[profile.slot]?.men.some(ready)
        ? btn('saved', badge(profile.crest) + 'My squad', 'saved')
        : '') +
      '</div>' +
      '<div class="roll">' +
      (g?.men.map(roleRow).join('') || '<p>No squad available.</p>') +
      '</div></section></div>' +
      '<div class="notice" role="status">' +
      esc(notice || (roadChapter ? roadGoal : '')) +
      '</div>' +
      '<footer>' +
      (over && !customMission ? '' : btn('leave', icon('back') + (roadChapter ? 'Campaign' : 'Main menu'))) +
      btn('settings', icon('gear') + 'Settings') +
      (customMission
        ? btn('editMission', 'Edit mission')
        : roadChapter
          ? btn('orders', icon('map') + 'Orders')
          : !b.locked
            ? btn('conditions', 'Battle setup')
            : '') +
      (me && m?.state !== 'you' && !over ? btn('resume', 'Resume') : '') +
      command +
      '</footer></section>',
    focus ||
      (smallScreen() && pane === 'map'
        ? '[data-action="roster"]'
        : m && !over
          ? '.seat[aria-pressed="true"]'
          : '#fm-squad')
  );
  chartHits = fieldChart(get('map'), b, g?.id);
  setZoom();
}
function back() {
  if (screen === 'relief') return act('leave');
  if (screen === 'builder') return closeBuilder();
  if (screen === 'explorer') return closeExplorer();
  if (screen === 'road') return road.back();
  if (screen === 'studio') return finishPortrait(false);
  if ((screen === 'settings' && from === 'deployment') || screen === 'confirm' || screen === 'conditions')
    return deploy();
  if (screen === 'orders') return deploy();
  if (screen === 'deployment') {
    if (current() && !battle.ended) return request({ action: 'resume' });
    return act('leave');
  }
  if (!pending) {
    waitingFor = null;
    home();
  }
}
function act(action, i) {
  if (pending) return;
  if (action === 'builder' && screen === 'home') return builder();
  if (action === 'explorer' && screen === 'home' && explorerEnabled) return explorer();
  if (customMission && screen === 'deployment') {
    if (action === 'orders') return missionOrders();
    if (action === 'replayMission' && battle.ended) return beginMission();
    if (action === 'editMission') {
      if (!battle.locked || battle.ended) return builder();
      return panel(
        'confirm',
        'Leave battle?',
        '<p>Editing ends this match and restores your original map.</p>',
        'confirmEdit',
        'Edit mission'
      );
    }
  }
  if (action === 'confirmEdit' && screen === 'confirm' && customMission) return builder();
  if (screen === 'home' && action === 'campaign' && campaignEnabled) return openCampaign();
  if (screen === 'road' && action?.startsWith('rd-')) return road.act(action.slice(3), i);
  if (screen === 'studio') return studioAction(action, i);
  if (action === 'portrait') return editPortrait();
  if (action === 'profile') customize();
  if (action === 'profile-sex' || action === 'face') {
    syncCollection();
    if (action === 'profile-sex') {
      if (faceSet(appearance.head) === i) return;
      appearance = portraitPreset(appearance.uniform, i * facesPerSheet + (appearance.head % facesPerSheet));
      refreshCollection();
      root.querySelector('.profile-sex [aria-pressed="true"]')?.focus({ preventScroll: true });
    } else if (appearance.uniform) {
      appearance = portraitPreset(appearance.uniform, i);
    } else portrait = i;
    checkPortraitButtons();
    updateRecord();
  }
  if (action === 'save') {
    profile = {
      portrait,
      appearance,
      name: get('call').value.trim() || 'Private',
      squad: get('unit').value.trim() || 'Able',
      crest: +get('crest').value,
      side: +get('side').value,
      slot: +get('slot').value,
      role: +get('role').value
    };
    try {
      localStorage.setItem(key, JSON.stringify(profile));
      home('Character saved');
    } catch {
      home('Saved for this session only');
    }
  }
  if (
    (roadChapter || customMission) &&
    (action === 'conditions' || action === 'prepare' || action === 'quick')
  )
    return;
  if (action === 'quick') {
    if (!cfg) {
      home('Still loading. Quick Play will open when ready.');
      waitingFor = action;
      return;
    }
    side = profile.side;
    start();
  }
  if (roadChapter && action === 'orders') return showFieldOrders();
  if (roadChapter && action === 'rosterBack') return deploy();
  if (action === 'conditions') conditions();
  if (action === 'prepare') {
    cfg.armor = +get('armor').value;
    cfg.trucks = +get('trucks').value;
    cfg.scenery = {};
    for (const [k, values] of Object.entries(cfg.climate || {})) {
      const n = +get(k).value;
      if (n) cfg.scenery[k] = values[n - 1];
    }
    made = false;
    start();
  }
  if (action === 'settings') {
    if (!cfg) {
      home('Loading settings…');
      waitingFor = action;
      return;
    }
    from = screen;
    preferences();
  }
  if (action === 'apply') {
    settings = {
      action: 'settings',
      sound: !!+get('sound').value,
      guides: !!+get('guides').value,
      aa: ['fxaa', 'msaa', 'smaa', 'off'][+get('aa').value]
    };
    window.braidSharp?.(['auto', 'full', 'low'][+get('pixels').value]);
    score.sound(settings.sound);
    queue.push(settings);
    try {
      localStorage.setItem(key + '.settings', JSON.stringify(settings));
    } catch {}
    if (from === 'home') home('Settings applied');
    else deploy();
  }
  if (action === 'back') back();
  if (action === 'saved') selectSquad(profile.slot);
  if (action === 'zoom') {
    closeMap = !closeMap;
    setZoom();
    const zoom = root.querySelector('.zoom');
    zoom.setAttribute('aria-pressed', closeMap);
    zoom.innerHTML = zoomLabel();
  }
  if (action === 'map' || action === 'roster') {
    pane = action;
    root.querySelector('.desk').dataset.pane = pane;
    if (pane === 'roster') revealSeat(root.querySelector('.seat[aria-pressed="true"]'));
    for (const el of root.querySelectorAll('.tabs button'))
      el.setAttribute('aria-pressed', el.dataset.action === pane);
  }
  if (action === 'role') {
    const chosen = battle.groups[slot].men[i];
    target = chosen.id;
    status = '';
    const roll = root.querySelector('.roll'),
      top = roll.scrollTop;
    for (const row of roll.children) row.setAttribute('aria-pressed', +row.dataset.i === i);
    const command = root.querySelector('[data-action="take"]');
    const me = current(),
      mine = me && me.id === target;
    command.innerHTML = takeLabel(chosen, me);
    root.querySelector('.notice').textContent = '';
    let resume = root.querySelector('[data-action="resume"]');
    if (mine && resume) resume.remove();
    if (!mine && me && !resume) command.insertAdjacentHTML('beforebegin', btn('resume', 'Resume'));
    roll.scrollTop = top;
  }
  if (action === 'take' || action === 'resume') {
    if (action === 'resume' || current()?.id === target) request({ action: 'resume' });
    else if (target) request({ action: 'field', side, id: target, group: battle.groups[slot].id });
  }
  if (action === 'leave') {
    if (roadChapter && !battle.time) return returnToRoad(true);
    if (!battle.locked || battle.ended) {
      made = false;
      home();
    } else
      panel(
        'confirm',
        'Leave battle?',
        roadChapter
          ? '<p>Return to the campaign and abandon this attempt?</p>'
          : '<p>Returning to the main menu will end this local match.</p>',
        'quit',
        'Leave battle'
      );
  }
  if (action === 'quit') {
    if (roadChapter) return returnToRoad(true);
    made = false;
    home();
  }
}
let waitingFor;
root.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (button && !button.disabled) {
    waitingFor = null;
    act(button.dataset.action, +button.dataset.i);
  } else if (e.target.id === 'fm-map' && !pending) {
    const r = e.target.getBoundingClientRect(),
      x = ((e.clientX - r.left) * 1024) / r.width,
      y = ((e.clientY - r.top) * 1024) / r.height;

    // A minimum tap radius helps small maps. Always use the nearest counter.
    let hit,
      distance = Infinity;
    for (const v of chartHits) {
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < distance && d <= Math.max(v.r, (18 * 1024) / r.width)) {
        hit = v;
        distance = d;
      }
    }
    if (hit) selectSquad(battle.groups.findIndex(g => g.id === hit.id));
  }
});
root.addEventListener('input', e => {
  if (screen === 'studio') return changePortrait(e.target, false);
  if (screen === 'profile') updateRecord();
});
root.addEventListener('change', e => {
  const el = e.target;
  if (pending) return;
  if (screen === 'studio') return changePortrait(el, true);
  if (screen === 'profile') return updateRecord();
  if (roadChapter && ['fm-force', 'fm-battle', 'fm-seed'].includes(el.id)) return;
  switch (el.id) {
    case 'fm-squad':
      selectSquad(+el.value, '#fm-squad');
      break;
    case 'fm-force':
      side = +el.value;
      start();
      break;
    case 'fm-battle':
      scenario = cfg.scenarios[+el.value].id;
      made = false;
      start();
      break;
    case 'fm-seed':
      seed = Math.min(999999, Math.max(1, Math.floor(+el.value) || 1));
      made = false;
      start();
      break;
  }
});
function navigate(step, adjust = false) {
  const active = document.activeElement;
  if (adjust && active?.type === 'range') {
    const jump = active.id === 'fm-look-skinDelta' ? 1 : 5;
    active.value = String(Math.max(+active.min, Math.min(+active.max, +active.value + step * jump)));
    changePortrait(active, true);
    return;
  }
  if (adjust && active?.tagName === 'SELECT') {
    active.selectedIndex = (active.selectedIndex + step + active.length) % active.length;
    active.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const all = [...root.querySelectorAll('button:not(:disabled),input,select')].filter(
    el => el.getClientRects().length
  );
  if (!all.length) return;
  all[(all.indexOf(active) + step + all.length) % all.length].focus();
}
window.addEventListener('gamepaddisconnected', () => {
  gamepad = false;
});
window.addEventListener(
  'keydown',
  e => {
    if (root.hidden) return;
    gamepad = false;
    e.stopImmediatePropagation();
    if (screen === 'road' && road.key(e)) return e.preventDefault();
    const editing = /INPUT|SELECT/.test(e.target.tagName);
    if (e.key === 'Enter' && !editing && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      if (screen === 'home') act('quick');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) back();
    } else if (e.key === 'Tab' || (!editing && ['ArrowDown', 'ArrowUp'].includes(e.key))) {
      e.preventDefault();
      navigate(e.shiftKey || e.key === 'ArrowUp' ? -1 : 1);
    }
  },
  true
);
// Key releases must still reach the engine, especially the key that opened
// the overlay. Swallowing its release leaves it held when focus returns.
window.addEventListener(
  'keypress',
  e => {
    if (!root.hidden) e.stopImmediatePropagation();
  },
  true
);
window.braidMenu = {
  explorerTile,
  explorerCurrent,
  explorerReady,
  closeExplorer,
  builderBriefing(open) {
    if (screen !== 'builder') return;
    if (open) score.stop();
    else score.menu();
  },
  playMission,
  closeBuilder,
  missionDraft: () => (screen === 'builder' && draftJSON ? JSON.parse(draftJSON) : null),
  roadFrame,
  roadMark,
  roadHeld,
  sound: score.sound,
  boot(info) {
    cfg = info;
    scenario = cfg.scenario;
    seed = cfg.seed;
    settings = cfg.settings;
    made = !roadChapter && !customMission; // The export already has this scenario paused at its initial position.
    try {
      const p = JSON.parse(localStorage.getItem(key + '.settings'));
      if (p) {
        if (!query.has('sound') && typeof p.sound === 'boolean') settings.sound = p.sound;
        if (!query.has('guides') && typeof p.guides === 'boolean') settings.guides = p.guides;
        queue.push({ ...settings, action: 'settings' });
      }
    } catch {}
    score.sound(settings.sound);
    if (screen === 'home') {
      // The engine can finish booting between pointerdown and click. Keep the original title buttons alive.
      const label = root.querySelector('.foot .scenario');
      if (label) label.textContent = currentScenarioLabel();
      if (waitingFor) {
        const action = waitingFor;
        waitingFor = null;
        act(action);
      }
    }
  },
  take: () => takeExplorer() || (queue.length ? JSON.stringify(queue.shift()) : ''),
  open(s) {
    score.pause();
    score.sound(s.sound);
    if (screen === 'road') road.close();
    hideRoadHud();
    roadJob = null;
    settings = s;
    pending = true;
    paint('waiting', '<div class="kicker">Updating field reports…</div>');
  },
  receive,
  relief: () => (screen === 'relief' ? 'wait' : screen === 'confirm' ? 'hold' : 'stop'),
  hide() {
    pending = false;
    if (screen === 'road') road.close();
    root.hidden = true;
    root.innerHTML = '';
    screen = 'play';
    if (roadChapter === 1) score.deploy();
    else if (customMission) score.resume();
    if ((roadChapter || customMission) && roadJob) roadFrame(roadJob);
    document.getElementById('canvas').focus();
  },
  pad(k) {
    gamepad = true;
    if (k === 'pad_b' || k === 'pad_back') back();
    else if (k === 'pad_a' || k === 'pad_start') {
      const el = document.activeElement;
      if (root.contains(el) && el.tagName === 'BUTTON') el.click();
      else navigate(1, el?.type !== 'range');
    } else navigate(k === 'pad_dup' || k === 'pad_dleft' ? -1 : 1, k === 'pad_dleft' || k === 'pad_dright');
  }
};
home();
