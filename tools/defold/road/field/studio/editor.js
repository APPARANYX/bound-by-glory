const $ = id => document.getElementById(id),
  $$ = sel => Array.from(document.querySelectorAll(sel));
const html = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const clamp = (v, l, h) => Math.max(l, Math.min(h, v)),
  round = v => Math.round(v * 10) / 10,
  timeText = v => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0');
const mobile = () => matchMedia('(max-width:1000px)').matches;
const coarse = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const E = MissionEngine,
  Art = {},
  dialog = $('modal'),
  panel = $('details'),
  map = $('map'),
  g = map.getContext('2d', { alpha: false });
const icons = {
  select: 'M4 3l16 9-7 1 4.3 6.4-2.8 1.7L10 14l-4 5Z',
  hand: 'M8 13V5a1.5 1.5 0 013 0v6-8a1.5 1.5 0 013 0v8-6a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v7a7 7 0 01-7 7h-1c-3 0-4-1-5-3L3 12c-1-2 1-3 2-2z',
  erase: 'M3 13L13 3q1-1 2 0l6 6q1 1 0 2l-9 10H8l-5-5q-2-1 0-3ZM8 8l9 9m-7 4h11',
  grid: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  snap: 'M4 4v10a8 8 0 0016 0V4h-5v10a3 3 0 01-6 0V4zM4 9h5m6 0h5',
  undo: 'M9 5L3 11l6 6M3 11h11q7 0 7 8',
  redo: 'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 9h6v6H9z',
  pencil: 'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
  play: 'M6 3L21 12 6 21Z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  save: 'M4 3h13l4 4v14H3V3ZM7 3v6h9V3M7 21v-8h10v8',
  folder: 'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2zM2 10h20',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  upload: 'M12 15V3M7 8l5-5 5 5M3 15v5h18v-5',
  help: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0ZM9 9q0-3 3-3t3 3c0 3-3 2-3 5m0 3h.1',
  close: 'M5 5l14 14M5 19 19 5',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  right: 'M9 5l7 7-7 7',
  back: 'M10 5l-7 7 7 7M3 12h18',
  stack: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  trash: 'M3 6h18m-16 0 1 15h12l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  copy: 'M8 8h13v13H8zM4 16H3V3h13v1',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  target: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM12 1v5m0 12v5M1 12h5m12 0h5M10 12h4',
  rotate: 'M4 11a8 8 0 118 9 8 8 0 01-7-4M4 4v7h7'
};
function icon(k) {
  return (
    '<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="' +
    (['play', 'pause'].includes(k) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[k] +
    '"/></svg></i>'
  );
}
function badge(k) {
  return (
    '<span class="badge ' +
    (k === 'objective' ? 'neutral' : k) +
    '"><svg viewBox="0 0 28 24"><path fill="currentColor" d="' +
    {
      us: 'M14 1l3.1 7.5 8.2.6-6.3 5.4 2 8.1-7-4.4-7 4.4 2-8.1-6.3-5.4 8.2-.6Z',
      ge: 'M9 2H19L17 9l7-2V17l-7-2 2 7H9l2-7-7 2V7l7 2Z',
      objective: 'M4 2H6V22H4ZM8 3Q12 1 16 3T25 3V15Q21 17 16 15T8 15Z'
    }[k] +
    '"/></svg></span>'
  );
}
const tag = (i, side = 'neutral') => '<span class="tag ' + side + '"><b>' + letters[i] + '</b></span>';
const letters = 'ABCDEF',
  labels = {
    select: 'Select',
    pan: 'Pan',
    erase: 'Erase',
    road: 'Road',
    tree: 'Tree',
    field: 'Field',
    hedge: 'Hedgerow',
    house: 'House',
    wall: 'Wall',
    nest: 'MG nest',
    trench: 'Trench',
    foxhole: 'Foxhole',
    crater: 'Crater',
    objective: 'Objective',
    us: 'US squad',
    ge: 'German squad'
  };
const lineTypes = ['road', 'wall', 'trench', 'hedge'],
  placements = ['objective', 'us', 'ge'],
  terrainTypes = ['tree', 'field', 'road', 'house', 'hedge', 'wall', 'trench', 'foxhole', 'crater', 'nest'];
const defaults = {
  tree: { r: 5.7 },
  field: { w: 65, h: 42, angle: 0, crop: 'wheat' },
  house: { w: 19, h: 13, angle: 0, roof: 'clay' },
  wall: { w: 1.2 },
  nest: { angle: 0, side: 0 },
  hedge: { w: 3.4 },
  trench: { w: 3 },
  road: { w: 8 },
  crater: { r: 4.5 },
  foxhole: { r: 2 },
  objective: { r: 25, priority: 1, initial: 'neutral', name: '' },
  us: {},
  ge: {}
};
const intro = {
  road: 'Drag to draw a road. Join segments at their endpoints for bends.',
  nest: 'Click to place a tripod and sandbags. Rotate the firing arc with R. Leave the back open for the crew.',
  wall: 'Drag to place a barrier. Select the material below to change its artwork and cover.',
  hedge: 'Drag to draw a hedgerow. Leave gaps for infantry to pass.',
  trench: 'Drag to dig a trench. Soldiers can move and take cover inside.',
  house: 'Place a building with two entrances. Rotate it before or after placing.',
  field: 'A crop texture for open ground. Soldiers can walk through it.',
  tree: 'Tap to place a tree or drag to paint a line of trees. The trunk blocks movement.',
  crater: 'A shallow depression that provides cover.',
  foxhole: 'A small fighting position for one soldier.',
  objective: 'Place a capture area on open ground. Its priority guides the generals.',
  us: 'Place a US starting formation on open ground, at least 16 m from other squads.',
  ge: 'Place a German starting formation on open ground, at least 16 m from other squads.'
};
const storageKey = 'bbg.road.fieldworks.1.',
  draftKey = storageKey + 'draft';
let mission = E.sanitize(presetMaps[0]),
  tool = 'select',
  sel = -1,
  undo = [],
  redo = [],
  loaded = false,
  storage = true,
  editTimer = 0,
  alertTimer,
  grid = false,
  snap = false;
const objects = k => mission.objects.filter(o => o.type === k);
function toast(s, time = 2400) {
  clearTimeout(alertTimer);
  $('tip').textContent = s;
  $('tip').hidden = false;
  alertTimer = setTimeout(() => ($('tip').hidden = true), time);
}
function modal(title, body) {
  dialog.classList.remove('roadIndex');
  dialog.innerHTML =
    '<div class="cap"><h2 id="modalTitle">' +
    html(title) +
    '</h2><button class="flat" data-do="dismiss" title="Close">' +
    icon('close') +
    '</button></div>' +
    body;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function message(title, text) {
  modal(title, '<p>' + html(text) + '</p><button class="gold wide" data-do="dismiss">Got it</button>');
}
function closeSides() {
  $$('aside').forEach(el => el.classList.remove('open'));
}
function openSide(side) {
  closeSides();
  $(side).classList.add('open');
  $(side).scrollTop = 0;
}
function saveDraft() {
  if (exploring) return;
  clearTimeout(editTimer);
  try {
    localStorage.setItem(draftKey, JSON.stringify(mission));
    storage = true;
  } catch {
    storage = false;
  }
  $('saveState').classList.toggle('unsaved', !storage);
  $('saveState').textContent = storage ? 'Draft saved locally' : 'Use Export to save';
}
function saveSoon() {
  $('saveState').textContent = 'Saving…';
  clearTimeout(editTimer);
  editTimer = setTimeout(saveDraft, 280);
}
const snapshot = () => JSON.stringify(mission);
function commit(m, options = {}) {
  try {
    m = E.sanitize(m);
  } catch (err) {
    toast(err.message);
    return false;
  }
  const before = snapshot();
  if (before === JSON.stringify(m)) return true;
  undo.push(before);
  if (undo.length > 55) undo.shift();
  redo = [];
  mission = m;
  if (options.selection !== undefined) sel = options.selection;
  if (options.switchTool) tool = options.switchTool;
  saveSoon();
  refresh(options.paint !== false);
  return true;
}
function historyStep(back) {
  const from = back ? undo : redo,
    to = back ? redo : undo;
  if (!from.length) return;
  const old = mission.size;
  to.push(snapshot());
  mission = JSON.parse(from.pop());
  if (old !== mission.size) resetView(true);
  sel = -1;
  tool = 'select';
  gesture = null;
  hover = null;
  saveSoon();
  refresh(true);
}
function adopt(m) {
  let clean;
  try {
    clean = E.sanitize(m);
  } catch (e) {
    message('Could not open mission', e.message);
    return;
  }
  const before = snapshot();
  mission = clean;
  undo = [before];
  redo = [];
  sel = -1;
  tool = 'select';
  closeSides();
  dialog.close();
  resetView(m.objects.length === 0);
  saveDraft();
  refresh(true);
  toast('Mission opened · Undo restores your last draft');
}
function tryEdit(index, fn) {
  const next = structuredClone(mission);
  fn(index < 0 ? next : next.objects[index]);
  if (!commit(next, { paint: index >= 0 && !placements.includes(next.objects[index].type) })) details();
}
function removeAt(i) {
  if (i < 0 || !mission.objects[i]) return;
  const old = mission.objects[i];
  commit(
    { ...mission, objects: mission.objects.filter((_, j) => j !== i) },
    { selection: -1, paint: !placements.includes(old.type) }
  );
}
function addObjects(add, stay = false) {
  const arr = mission.objects.concat(add);
  for (const side of placements) {
    if (arr.filter(o => o.type === side).length > (side === 'objective' ? 6 : 8)) {
      toast(side === 'objective' ? 'Maximum of six objectives' : 'Maximum of eight squads per side');
      return false;
    }
  }
  const select = !stay || add[0].type === 'objective';
  const ok = commit(
    { ...mission, objects: arr },
    {
      selection: select ? arr.length - 1 : -1,
      switchTool: select ? 'select' : tool,
      paint: !placements.includes(add[0].type)
    }
  );
  if (ok && select && mobile()) toast('Tap Edit selection to change properties', 1700);
  return ok;
}
function setTool(k, idx = -1, open = false) {
  hover = null;
  gesture = null;
  sel = idx;
  tool = k;
  closeSides();
  refresh(false);
  panel.scrollTop = 0;
  if (open) openSide('details');
  if (mobile() && k !== 'select' && !open) toast(hintFor(k), 2100);
}
function hintFor(k) {
  if (k === 'wall' && defaults.wall.skin === 'hedgehog')
    return 'Tap to place one hedgehog  ·  Drag for a spaced row';
  if (lineTypes.includes(k)) return 'Drag to draw ' + labels[k].toLowerCase() + '  ·  Esc to select';
  return (
    {
      select: 'Drag objects to move  ·  Right-drag to pan  ·  Scroll to zoom',
      erase: 'Click or drag to remove objects  ·  Esc to select',
      pan: 'Drag the map  ·  Scroll or pinch to zoom  ·  F to fit',
      tree: 'Click or drag to plant trees  ·  Esc to select'
    }[k] || 'Click to place  ·  R rotates buildings, fields and nests  ·  Esc to select'
  );
}
function refresh(repaint = false) {
  $('title').textContent = mission.name;
  $('hint').textContent = hintFor(tool);
  $('editChip').hidden = sel < 0 && !defaults[tool];
  $('editChip').querySelector('button').textContent = sel >= 0 ? 'Edit selection' : labels[tool] + ' options';
  for (const el of $$('[data-tool]')) {
    el.classList.toggle('on', el.dataset.tool === tool);
    el.setAttribute('aria-pressed', el.dataset.tool === tool);
  }
  for (const k of ['grid', 'snap']) {
    const e = document.querySelector('[data-do="' + k + '"]');
    e.classList.toggle('on', k === 'grid' ? grid : snap);
    e.setAttribute('aria-pressed', k === 'grid' ? grid : snap);
  }
  document.querySelector('[data-do="undo"]').disabled = !undo.length;
  document.querySelector('[data-do="redo"]').disabled = !redo.length;
  for (const k of placements) $('num-' + k).textContent = objects(k).length;
  map.style.cursor = tool === 'select' ? 'default' : tool === 'pan' ? 'grab' : 'crosshair';
  details();
  if (repaint) paint();
  redraw();
}
function input(label, k, v, min, max, step = 1) {
  return (
    '<label>' +
    label +
    '<input data-prop="' +
    k +
    '" type="number" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    v +
    '"></label>'
  );
}
function select(label, k, v, choices) {
  return (
    '<label>' +
    label +
    '<select data-prop="' +
    k +
    '">' +
    choices
      .map(([a, b]) => '<option value="' + a + '" ' + (a == v ? 'selected' : '') + '>' + b + '</option>')
      .join('') +
    '</select></label>'
  );
}
const titleLine = (text, extra = '') =>
  '<div class="sectionTitle">' + text + (extra ? '<small>' + extra + '</small>' : '') + '</div>';
const closeBtn =
  '<button class="flat" data-do="deselect" title="Back to mission">' + icon('close') + '</button>';
const sides = { us: 'US', ge: 'German', neutral: 'Neutral' };
const rules = () =>
  mission.victory === 'points'
    ? 'Score 20 points per flag held at the end and 1 per enemy out of action. Wipe out the other force to win outright.'
    : (mission.victory === 'us' ? 'US' : 'German') +
      ' forces must hold every flag at once before time runs out. Otherwise the defenders win. Eliminating the enemy also wins.';
function details() {
  const current = mission.objects[sel],
    k = current ? current.type : tool,
    o = current || defaults[k];
  if (!o) {
    const flags = objects('objective'),
      U = objects('us'),
      G = objects('ge');
    const times = Array.from(
      new Set([60, 120, 180, 240, 300, 480, 600, 900, 1200, 1800, mission.duration])
    ).sort((a, b) => a - b);
    panel.innerHTML =
      '<div class="cap"><h2>MISSION</h2><button class="flat" data-do="rename" title="Edit mission name and briefing">' +
      icon('pencil') +
      '</button><button class="flat smallOnly" data-do="close" title="Close mission">' +
      icon('close') +
      '</button></div>' +
      '<div class="mapMeta">' +
      icon('map') +
      mission.size +
      ' × ' +
      mission.size +
      ' m</div>' +
      '<p class="brief">' +
      html(mission.brief || 'Add a briefing to give players their orders.') +
      '</p>' +
      titleLine('Battle settings') +
      '<div class="split">' +
      select(
        'Time limit',
        'duration',
        mission.duration,
        times.map(n => [n, timeText(n)])
      ) +
      select(
        'Squad size',
        'perSquad',
        mission.perSquad,
        [4, 5, 6, 7, 8].map(n => [n, n + ' men'])
      ) +
      '</div>' +
      titleLine('Forces', (U.length + G.length) * mission.perSquad + ' men') +
      ['us', 'ge']
        .map((s, i) => {
          const n = [U, G][i].length;
          return (
            '<button class="lineItem" data-do="force" data-side="' +
            s +
            '">' +
            badge(s) +
            '<span class="name">' +
            (i ? 'Germany' : 'United States') +
            '<small>' +
            n +
            ' squad' +
            (n === 1 ? '' : 's') +
            '</small></span><span class="end">' +
            n * mission.perSquad +
            '</span>' +
            icon('right') +
            '</button>'
          );
        })
        .join('') +
      titleLine('Objectives', flags.length + ' / 6') +
      flags
        .map(
          (o, i) =>
            '<button class="lineItem" data-do="find" data-i="' +
            mission.objects.indexOf(o) +
            '">' +
            tag(i, o.initial) +
            '<span class="name">' +
            html(o.name || 'Objective ' + letters[i]) +
            '<small>' +
            sides[o.initial] +
            ' · ' +
            o.r +
            ' m radius</small></span><span class="end">' +
            icon('right') +
            '</span></button>'
        )
        .join('') +
      (!flags.length
        ? '<button class="lineItem" data-tool="objective">' + icon('plus') + 'Place an objective</button>'
        : '') +
      '<div class="outcome"><div class="row"><span class="eyebrow">Victory condition</span><button data-do="rules" title="How to win" class="flat">' +
      icon('help') +
      '</button></div>' +
      select('', 'victory', mission.victory, [
        ['points', 'Points at time limit'],
        ['us', 'US assault'],
        ['ge', 'German assault']
      ]) +
      '</div>';
    return;
  }
  const which = current && placements.includes(k) ? objects(k).indexOf(current) : -1;
  const name =
    ({
      sandbags: 'Sandbag wall',
      teeth: 'Dragon’s teeth',
      gate: 'Belgian gate',
      logs: 'Log barricade',
      stakes: 'Beach stakes',
      pillbox: 'Concrete pillbox',
      wire: 'Barbed wire',
      hedgehog: 'Czech hedgehog',
      craft: 'Landing craft',
      supplies: 'Stores',
      shingle: 'Shingle bank',
      breach: 'Roadblock'
    }[o.skin] || labels[k]) + (which < 0 ? '' : k === 'objective' ? ' ' + letters[which] : ' ' + (which + 1));
  let form =
    '<div class="cap"><h2>' + name.toUpperCase() + '</h2>' + closeBtn + '</div><p>' + intro[k] + '</p>';
  if (!current) form += '<button data-do="picking" class="wide gold">Place on map</button>';
  if (k === 'us' || k === 'ge') {
    form +=
      titleLine('Formation') +
      '<p>' +
      mission.perSquad +
      ' soldiers per squad. The formation faces the nearest objective.</p>';
  } else {
    form += titleLine(current ? 'Properties' : 'Tool settings') + '<div class="form">';
    if (k === 'objective')
      form +=
        '<label>Name<input data-prop="name" type="text" maxlength="40" value="' +
        html(o.name) +
        '" placeholder="Capture point"></label>' +
        select('Starting control', 'initial', o.initial, [
          ['neutral', 'Neutral'],
          ['us', 'United States'],
          ['ge', 'Germany']
        ]) +
        input('AI priority', 'priority', o.priority, 0.1, 10, 0.1);
    if (o.r != null) {
      const bounds = { tree: [1, 30], crater: [0.5, 20], foxhole: [0.5, 20], objective: [5, 100] }[k];
      form += input((k === 'tree' ? 'Canopy radius' : 'Radius') + ' (m)', 'r', o.r, ...bounds, 0.1);
    }
    if (k === 'nest')
      form +=
        select('Weapon', 'side', o.side, [
          [0, 'Browning M1919A4'],
          [1, 'MG 42']
        ]) +
        input('Facing (° clockwise from map top)', 'angle', o.angle, -360, 360, 0.1) +
        '<button data-do="rotate">' +
        icon('rotate') +
        'Rotate 15°</button><p>Either army can crew an empty gun. A second soldier assists with reloads.</p>';
    if (k === 'wall' && o.skin === 'hedgehog' && !current)
      form += '<p>Tap for one hedgehog. Drag for a row with gaps between each cross.</p>';
    if (k === 'wall')
      form += select('Obstacle', 'skin', o.skin || 'plain', [
        ['plain', 'Stone wall'],
        ['sandbags', 'Sandbags'],
        ['logs', 'Log barricade'],
        ['teeth', 'Dragon’s teeth'],
        ['stakes', 'Beach stakes'],
        ['gate', 'Belgian gate'],
        ['wire', 'Barbed wire'],
        ['hedgehog', 'Czech hedgehogs'],
        ['breach', 'Concrete barrier'],
        ['shingle', 'Shingle bank'],
        ['craft', 'Landing craft'],
        ['supplies', 'Supplies']
      ]);
    if (k === 'house')
      form += select('Building', 'skin', o.skin || 'plain', [
        ['plain', 'House'],
        ['pillbox', 'Concrete pillbox']
      ]);
    if (lineTypes.includes(k))
      form += input(
        'Width (m)',
        'w',
        o.w,
        ...{ road: [1, 30], wall: [0.2, 8], trench: [0.5, 14], hedge: [0.5, 14] }[k],
        0.1
      );
    if (k === 'house' || k === 'field') {
      const min = k === 'house' ? 6 : 2,
        max = k === 'house' ? 100 : mission.size;
      form +=
        k === 'house'
          ? select('Roof', 'roof', o.roof, [
              ['clay', 'Terracotta'],
              ['slate', 'Slate'],
              ['tin', 'Tin']
            ])
          : select('Crop', 'crop', o.crop, [
              ['wheat', 'Wheat'],
              ['green', 'Pasture'],
              ['plough', 'Ploughed']
            ]);
      form +=
        '<div class="split">' +
        input('Width (m)', 'w', o.w, min, max, 0.1) +
        input('Depth (m)', 'h', o.h, min, max, 0.1) +
        '</div>' +
        input('Rotation (degrees)', 'angle', o.angle, -360, 360, 0.1) +
        '<button data-do="rotate">' +
        icon('rotate') +
        'Rotate 15°</button>';
    }
    form += '</div>';
  }
  if (current) {
    const coords = (suffix, label) =>
      titleLine(label) +
      '<div class="split">' +
      input('East (m)', 'x' + suffix, o['x' + suffix], 0, mission.size, 0.1) +
      input('North (m)', 'z' + suffix, o['z' + suffix], 0, mission.size, 0.1) +
      '</div>';
    form += coords('', o.x2 == null ? 'Position' : 'Start');
    if (o.x2 != null) form += coords('2', 'End');
    form +=
      '<div class="split wide"><button data-do="duplicate">' +
      icon('copy') +
      'Copy</button><button data-do="remove" class="danger">' +
      icon('trash') +
      'Delete</button></div>';
  }
  form += '<button class="wide" data-do="deselect">Done</button>';
  panel.innerHTML = form;
}
function property(target) {
  const k = target.dataset.prop;
  if (!k) return;
  if (target.type === 'number' && (target.value === '' || !target.validity.valid)) {
    toast('Enter a value from ' + target.min + ' to ' + target.max);
    details();
    return;
  }
  const val = ['initial', 'victory', 'name', 'roof', 'crop', 'skin'].includes(k)
    ? target.value
    : Number(target.value);
  if (sel === -1 && defaults[tool]) {
    defaults[tool][k] = val;
    if (k === 'skin' && tool === 'wall') defaults.wall.w = obstacleDepth[val] || 1.2;
    if (k === 'skin' && val === 'pillbox') {
      defaults.house.w = Math.max(14, defaults.house.w);
      defaults.house.h = Math.max(9, defaults.house.h);
    }
    if (k === 'skin') details();
    redraw();
    return;
  }
  tryEdit(sel, obj => {
    obj[k] = val;
    if (k === 'skin' && obj.type === 'wall') obj.w = obstacleDepth[val] || 1.2;
    if (k === 'skin' && val === 'pillbox') {
      obj.w = Math.max(14, obj.w);
      obj.h = Math.max(9, obj.h);
    }
  });
}
function rotate() {
  if (sel >= 0 && mission.objects[sel].angle != null) tryEdit(sel, o => (o.angle = (o.angle + 15) % 360));
  else if (defaults[tool]?.angle != null) {
    defaults[tool].angle = (defaults[tool].angle + 15) % 360;
    refresh();
  }
}
function library() {
  const saved = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key.startsWith(storageKey + 'copy.')) continue;
      try {
        const row = JSON.parse(localStorage.getItem(key));
        saved.push({ key, stamp: row.stamp, m: E.sanitize(row.m) });
      } catch {}
    }
  } catch {}
  return saved.sort((a, b) => b.stamp - a.stamp);
}
let copies = [];
function showLibrary() {
  copies = library();
  modal(
    'MY MISSIONS',
    '<div class="split"><button data-do="new">' +
      icon('plus') +
      'New mission</button><button data-do="import">' +
      icon('upload') +
      'Import file</button></div>' +
      titleLine('Saved on this device') +
      '<div class="files">' +
      (copies.length
        ? copies
            .map(
              ({ stamp, m }, i) =>
                '<div class="library"><button data-do="load" data-i="' +
                i +
                '" class="lineItem">' +
                icon('folder') +
                '<span class="name">' +
                html(m.name) +
                '<small>' +
                m.size +
                ' m · ' +
                timeText(m.duration) +
                ' · ' +
                html(new Date(stamp).toLocaleDateString()) +
                '</small></span>' +
                icon('right') +
                '</button><button data-do="forget" title="Delete saved copy" data-i="' +
                i +
                '" class="flat danger">' +
                icon('trash') +
                '</button></div>'
            )
            .join('')
        : '<p>No named saves yet. Use Save to keep a copy or Export to share a file.</p>') +
      '</div>' +
      templatePicker()
  );
  viewTemplates();
}
function templatePicker() {
  return (
    titleLine('Open the Road') +
    presetMaps
      .map(
        (m, i) =>
          '<button class="lineItem" data-do="loadchapter" data-i="' +
          i +
          '"><span class="tag"><b>' +
          (i + 1) +
          '</b></span><span class="name">' +
          html(m.name) +
          '<small>' +
          html(charts[i].place) +
          '</small></span>' +
          icon('right') +
          '</button>'
      )
      .join('') +
    titleLine('Starter missions') +
    [
      ['bocage', 'Bocage Crossroads', '3 objectives · 24 vs 24'],
      ['ridge', 'Hold the Ridge', '3 objectives · 32 vs 24'],
      ['hamlet', 'The Outpost', '1 objective · 6 vs 6']
    ]
      .map(
        ([key, name, desc]) =>
          '<button class="lineItem" data-do="template" data-template="' +
          key +
          '"><canvas class="thumb" width="190" height="136"></canvas><span class="name">' +
          name +
          '<small>' +
          desc +
          '</small></span>' +
          icon('right') +
          '</button>'
      )
      .join('')
  );
}
const example = key => template(key, key === 'hamlet' ? 250 : 400);
function viewTemplates() {
  for (const e of $$('[data-template]')) {
    const m = example(e.dataset.template),
      ctx = e.querySelector('canvas').getContext('2d'),
      s = 190 / m.size;
    ctx.setTransform(s, 0, 0, s, 0, -27);
    paintTerrain(ctx, m, Art);
  }
}
function exportFile() {
  const a = document.createElement('a'),
    data = new Blob([JSON.stringify(mission, null, 2)], { type: 'application/json' });
  a.href = URL.createObjectURL(data);
  a.download = (mission.name.replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60) || 'Mission') + '.braid.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  toast('Mission exported · Import it from Missions');
}
async function importFile(f) {
  if (!f) return;
  try {
    if (f.size > 1000000) throw Error('Mission files must be under 1 MB.');
    const raw = JSON.parse(await f.text());
    adopt(E.sanitize(raw));
  } catch (err) {
    message(
      'Could not import mission',
      err instanceof SyntaxError
        ? 'This file is not valid JSON. Your current mission is unchanged.'
        : err.message
    );
  }
}
function confirmBox(title, desc, action, label) {
  modal(
    title,
    '<p>' +
      html(desc) +
      '</p><div class="endRow"><button data-do="dismiss">Cancel</button><button class="gold" id="confirm">' +
      label +
      '</button></div>'
  );
  $('confirm').onclick = () => {
    dialog.close();
    action();
  };
}
function naming(save) {
  modal(
    save ? 'SAVE MISSION' : 'MISSION DETAILS',
    '<div class="form"><label>Mission name<input id="name" maxlength="80" value="' +
      html(mission.name) +
      '"></label><label>Briefing<textarea rows="4" id="brief" maxlength="2000" placeholder="Tell players what to do and why.">' +
      html(mission.brief) +
      '</textarea></label></div>' +
      (save
        ? '<p>Keep a named copy in this browser. Export a mission file to play it on another device.</p>'
        : '') +
      '<div class="endRow"><button data-do="dismiss">Cancel</button><button class="gold" data-do="' +
      (save ? 'store' : 'renameDone') +
      '">' +
      (save ? 'Save copy' : 'Apply') +
      '</button></div>'
  );
  $('name').select();
}
function finishName(save) {
  const name = $('name').value.trim();
  if (!name) {
    $('name').focus();
    return;
  }
  commit({ ...mission, name, brief: $('brief').value }, { paint: false });
  dialog.close();
  if (save) {
    saveDraft();
    try {
      const stamp = Date.now();
      localStorage.setItem(storageKey + 'copy.' + stamp, JSON.stringify({ stamp, m: mission }));
      toast('Copy saved in Missions');
    } catch {
      confirmBox('Local storage unavailable', 'Save a portable mission file instead.', exportFile, 'Export');
    }
  }
}
function newMission() {
  modal(
    'NEW MISSION',
    '<div class="form"><label>Mission name<input id="name" maxlength="80" placeholder="Untitled mission"></label><label>Battlefield size<select id="size">' +
      [250, 400, 500, 600, 800]
        .map(
          n =>
            '<option value="' + n + '" ' + (n === 400 ? 'selected' : '') + '>' + n + ' × ' + n + ' m</option>'
        )
        .join('') +
      '</select></label></div><button class="gold wide" data-do="blank">' +
      icon('plus') +
      'Create blank map</button>' +
      templatePicker()
  );
  viewTemplates();
}
function help() {
  modal(
    'FIELD GUIDE',
    '<p>Choose a terrain tile. Click to place a feature, or drag a line for roads, hedgerows, walls and trenches. Drag the tree tool to plant several trees. Select an object to adjust its size, position or appearance.</p>' +
      titleLine('Build a mission') +
      '<p>Place a US squad, a German squad and at least one objective on accessible ground. Select a flag to name it, set its initial owner and tell the AI how important it is.</p>' +
      titleLine('Map controls') +
      '<p>Right-drag or use Pan to move. Scroll or pinch to zoom. F fits the whole map. G toggles the grid. The magnet snaps to 5 m. R rotates a house, field or nest. Delete removes a selection. Esc returns to Select. Ctrl or Cmd + Z undoes a change.</p>' +
      titleLine('Save and share') +
      '<p>Save keeps a named copy in this browser. Export creates a portable mission file. Another player can open it through Missions → Import file.</p><button class="wide gold" data-do="dismiss">Back to map</button>'
  );
}
