// Installed before dmloader so typing in a callsign never reaches the game's key handlers.
const query = new URLSearchParams(location.search);
if (
  query.get('menus') === '0' ||
  (query.get('menus') !== '1' &&
    (['man', 'tanks', 'mem', 'views'].some(k => query.has(k)) ||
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
function loadProfile() {
  let p;
  try {
    p = JSON.parse(localStorage.getItem(key));
  } catch {}
  const int = (v, max) => (Number.isInteger(v) && v >= 0 && v < max ? v : 0);
  const name = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 18) : d);
  return {
    name: name(p?.name, 'Private'),
    squad: name(p?.squad, 'Able'),
    crest: int(p?.crest, 4),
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
  chartHits = [];
const queue = [];
const ready = m => m.state === 'ai' || m.state === 'you';
const current = () => battle?.groups.flatMap(g => g.men).find(m => m.state === 'you');
const nameOf = i => (side === profile.side && i === profile.slot ? profile.squad : 'Squad ' + (i + 1));
const clock = t => [Math.floor(t / 60), Math.floor(t % 60)].map(x => String(x).padStart(2, '0')).join(':');
function paint(name, body, focus) {
  screen = name;
  root.hidden = false;
  root.className = name;
  root.innerHTML = body;
  root.scrollTop = 0;
  const el = (focus && root.querySelector(focus)) || root.querySelector('button:not(:disabled)');
  if (el) {
    el.focus({ preventScroll: true });
    const roll = el.closest('.roll');
    // Bring the selected row into view without scrolling the map off a phone.
    if (roll)
      roll.scrollTop = Math.max(0, el.getBoundingClientRect().bottom - roll.getBoundingClientRect().bottom);
  }
}
function home(note = '') {
  const soon = (id, title) =>
    btn('', icon(id) + title + '<small>' + icon('lock') + ' Coming soon</small>', '', 'disabled');
  paint(
    'home',
    '<section class="front"><div class="wordmark" aria-label="Bound by Glory" role="img">' +
      '<svg viewBox="0 0 430 244" aria-hidden="true"><text x="4" y="101" textLength="418" lengthAdjust="spacingAndGlyphs">BOUND</text>' +
      '<path d="M8 124H165 M265 124H422" stroke="currentColor" stroke-width="2"/>' +
      '<text class="by" x="215" y="134" text-anchor="middle">BY</text>' +
      '<text x="4" y="237" textLength="418" lengthAdjust="spacingAndGlyphs">GLORY</text></svg></div>' +
      '<nav aria-label="Main menu">' +
      btn('quick', icon('play') + 'Quick Play' + icon('next'), 'gold') +
      soon('campaign', 'Campaign') +
      soon('multi', 'Multiplayer') +
      btn('profile', icon('person') + 'Character Customization') +
      btn('settings', icon('gear') + 'Settings') +
      '</nav><div class="feedback" role="status">' +
      esc(note) +
      '</div></section>' +
      '<div class="identity">' +
      badge(profile.crest) +
      '<div><b>' +
      esc(profile.name) +
      '</b><small>' +
      esc(profile.squad) +
      ' · ' +
      roles[profile.role] +
      '</small></div></div>' +
      '<div class="foot"><span>★ &nbsp; LOCAL PLAY</span><span>' +
      (cfg ? 'BRAID &nbsp; / &nbsp; QUICK PLAY' : 'Preparing battlefield…') +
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
function customize() {
  const p = profile;
  panel(
    'profile',
    'Character Customization',
    '<div class="seal">' +
      badge(p.crest) +
      '<div><b>' +
      esc(p.name) +
      '</b><small>Personal insignia</small></div></div>' +
      '<div class="pairs">' +
      field('call', 'Callsign', p.name, 18) +
      select('Insignia', 'crest', crests, p.crest) +
      field('unit', 'Squad name', p.squad, 18) +
      select('Formation slot', 'slot', ['01', '02', '03', '04', '05'], p.slot) +
      select('Faction', 'side', forces, p.side) +
      select('Preferred role', 'role', roles, p.role) +
      '</div>' +
      '<p>Quick Play looks for your squad and role first. Each soldier keeps their issued equipment.</p>',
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
  side = data.side;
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
  return 'show';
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
      String(i + 1).padStart(2, '0') +
      '</span>' +
      icon(m.role) +
      '<span class="desc"><b>' +
      label +
      roles[m.role] +
      '</b><small>' +
      esc(kit) +
      '</small></span>' +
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
function intel() {
  const b = battle,
    g = b.groups[slot];
  const order = g?.order ? ' · Objective ' + esc(g.order) : '';
  const fix = g?.at
    ? g.at[2]
      ? 'Position reported ' + Math.floor(g.at[2]) + 's ago'
      : 'Position confirmed'
    : 'Awaiting report';
  const sightings = b.contacts
    .map(
      c =>
        (c.source === 'seen' ? 'Seen' : c.source === 'heard' ? 'Heard' : 'Reported') +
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
    '</span></div><div class="chart"><canvas id="fm-map" width="1024" height="1024" aria-label="North-up tactical map"></canvas></div>' +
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
function deploy(focus) {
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
  const scenarioName = cfg.scenarios.find(c => c.id === scenario)?.label;
  const setup = b.locked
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
      String(i + 1).padStart(2, '0') +
      '   ' +
      nameOf(i) +
      '   ·   ' +
      v.men.filter(ready).length +
      ' / ' +
      v.men.length
  );
  const notice = over
    ? b.winner
      ? 'Result · ' + esc(b.winner).toUpperCase()
      : 'Battle complete'
    : status || (!m ? 'No available soldiers here. Choose another squad.' : '');
  const command = over
    ? btn('leave', 'Main menu', 'gold')
    : btn(
        'take',
        (m?.state === 'you' ? 'Resume' : me ? 'Switch soldier' : 'Deploy') + icon('next'),
        'gold',
        !m ? 'disabled' : ''
      );
  paint(
    'deployment',
    '<section class="desk"><header><div class="heading"><div class="kicker">Quick Play</div><h1>' +
      title +
      '</h1></div><div class="setup">' +
      setup +
      '</div></header>' +
      '<div class="spread"><section class="map">' +
      intel() +
      '</section>' +
      '<section class="roster"><div class="unit">' +
      badge(profile.crest) +
      select('Squad  /  On duty', 'squad', choices, slot) +
      '</div>' +
      '<div class="roll">' +
      (g?.men.map(roleRow).join('') || '<p>No squad available.</p>') +
      '</div>' +
      '<div class="notice" role="status">' +
      notice +
      '</div></section></div>' +
      '<footer>' +
      (over ? '' : btn('leave', icon('back') + 'Main menu')) +
      btn('settings', icon('gear') + 'Settings') +
      (!b.locked ? btn('conditions', 'Battle setup') : '') +
      (me && m?.state !== 'you' && !over ? btn('resume', 'Resume') : '') +
      command +
      '</footer></section>',
    focus || '[aria-pressed="true"]:not(:disabled)'
  );
  chartHits = fieldChart(get('map'), b, g?.id);
}
function back() {
  if ((screen === 'settings' && from === 'deployment') || screen === 'confirm' || screen === 'conditions')
    return deploy();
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
  if (action === 'profile') customize();
  if (action === 'save') {
    profile = {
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
  if (action === 'quick') {
    if (!cfg) {
      home('Still loading. Quick Play will open when ready.');
      waitingFor = action;
      return;
    }
    side = profile.side;
    start();
  }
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
    queue.push(settings);
    try {
      localStorage.setItem(key + '.settings', JSON.stringify(settings));
    } catch {}
    if (from === 'home') home('Settings applied');
    else deploy();
  }
  if (action === 'back') back();
  if (action === 'role') {
    target = battle.groups[slot].men[i].id;
    status = '';
    const roll = root.querySelector('.roll'),
      top = roll.scrollTop;
    for (const row of roll.children) row.setAttribute('aria-pressed', +row.dataset.i === i);
    const command = root.querySelector('[data-action="take"]');
    const me = current(),
      mine = me && me.id === target;
    command.innerHTML = (mine ? 'Resume' : me ? 'Switch soldier' : 'Deploy') + icon('next');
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
    if (!battle.locked || battle.ended) {
      made = false;
      home();
    } else
      panel(
        'confirm',
        'Leave battle?',
        '<p>Returning to the main menu will end this local match.</p>',
        'quit',
        'Leave battle'
      );
  }
  if (action === 'quit') {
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
    const hit = chartHits.find(v => Math.hypot(v.x - x, v.y - y) <= v.r);
    if (hit) {
      choose(
        battle.groups.findIndex(g => g.id === hit.id),
        true
      );
      status = '';
      deploy();
    }
  }
});
root.addEventListener('input', e => {
  if (e.target.id === 'fm-call') root.querySelector('.seal b').textContent = e.target.value;
});
root.addEventListener('change', e => {
  const el = e.target;
  if (pending) return;
  switch (el.id) {
    case 'fm-crest':
      root.querySelector('.seal .shield').innerHTML = icon(crests[+el.value]);
      break;
    case 'fm-squad':
      choose(+el.value, true);
      status = '';
      deploy('#fm-squad');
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
  if (adjust && active?.tagName === 'SELECT') {
    active.selectedIndex = (active.selectedIndex + step + active.length) % active.length;
    active.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const all = [...root.querySelectorAll('button:not(:disabled),input,select')];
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
  boot(info) {
    cfg = info;
    scenario = cfg.scenario;
    seed = cfg.seed;
    settings = cfg.settings;
    made = true; // The export already has this scenario paused at its initial position.
    try {
      const p = JSON.parse(localStorage.getItem(key + '.settings'));
      if (p) {
        if (!query.has('sound') && typeof p.sound === 'boolean') settings.sound = p.sound;
        if (!query.has('guides') && typeof p.guides === 'boolean') settings.guides = p.guides;
        queue.push({ ...settings, action: 'settings' });
      }
    } catch {}
    if (screen === 'home') {
      home();
      if (waitingFor) act(waitingFor);
    }
  },
  take: () => (queue.length ? JSON.stringify(queue.shift()) : ''),
  open(s) {
    settings = s;
    pending = true;
    paint('waiting', '<div class="kicker">Updating field reports…</div>');
  },
  receive,
  hide() {
    pending = false;
    root.hidden = true;
    root.innerHTML = '';
    screen = 'play';
    document.getElementById('canvas').focus();
  },
  pad(k) {
    gamepad = true;
    if (k === 'pad_b' || k === 'pad_back') back();
    else if (k === 'pad_a' || k === 'pad_start') {
      const el = document.activeElement;
      if (root.contains(el) && el.tagName === 'BUTTON') el.click();
      else navigate(1, true);
    } else navigate(k === 'pad_dup' || k === 'pad_dleft' ? -1 : 1, k === 'pad_dleft' || k === 'pad_dright');
  }
};
home();
