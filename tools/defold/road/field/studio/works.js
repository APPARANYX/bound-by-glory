// The same panel and map data run in the standalone game and the Defold menu.
const embeddedGame = false;
const obstacleDepth = {
  plain: 1.2,
  wire: 1.4,
  hedgehog: 1.75,
  craft: 3.5,
  supplies: 2.6,
  breach: 2.1,
  shingle: 1.6,
  ...FieldArt.depths
};
const worksList = [
  [
    'hedgehog',
    'Czech hedgehog',
    'Angle iron',
    'Three steel angles meet at bolted plates. Each obstacle blocks its own patch of sand. The gaps are open to infantry.',
    6.4
  ],
  ['mg42', 'MG 42', 'German tripod', 'A traversing gun with separate gunner and assistant positions.', 10],
  [
    'browning',
    'Browning M1919A4',
    'U.S. tripod',
    'One soldier can operate it. A second feeds the belt and speeds up reloads.',
    10
  ],
  [
    'pillbox',
    'Pillbox',
    'Concrete',
    'Tap the roof for a cutaway. Both doors and the firing slits follow the walls.',
    33
  ],
  [
    'sandbags',
    'Sandbags',
    'Low cover',
    'A low parapet that blocks movement while leaving room to fire over it.',
    14
  ],
  ['logs', 'Log barricade', 'Timber', 'A solid length of logs. Use the gaps to pass between fields.', 16],
  ['teeth', 'Dragon’s teeth', 'Concrete', 'Rows of concrete blocks guard the inland approaches.', 15],
  [
    'gate',
    'Belgian gate',
    'Steel',
    'A steel lattice barricade across the sand. Its entire footprint blocks movement.',
    13
  ],
  [
    'stakes',
    'Beach stakes',
    'Timber',
    'Timber obstacles mark the landing zone. Pass at a break in the row.',
    15
  ],
  [
    'wire',
    'Barbed wire',
    'Entanglement',
    'Movement stops at the wire. The low barrier leaves lines of sight open.',
    14
  ]
];
const gunKey = o => (o.type === 'nest' ? (o.side ? 'mg42' : 'browning') : o.skin);
const workSample = (k, i = sector) => presetMaps[i].objects.filter(o => gunKey(o) === k);
const siteRanges = { mg42: [0, 0], browning: [1, 0], pillbox: [0, 1] };
let selectedWork = null;
function hideWork() {
  selectedWork = null;
  $('worksInfo').hidden = true;
}
function workTile(canvas, key) {
  const c = canvas.getContext('2d'),
    nest = ['mg42', 'browning'].includes(key),
    box = key === 'pillbox';
  const w = canvas.width,
    h = canvas.height;
  c.save();
  const grd = c.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#c9b990');
  grd.addColorStop(1, '#928260');
  c.fillStyle = grd;
  c.fillRect(0, 0, w, h);
  for (let j = 0; j < 5800; j++) {
    c.fillStyle = j % 2 ? '#100e0b14' : '#f5f2d618';
    c.fillRect((Math.sin(j * 32.48) * w) / 2 + w / 2, (Math.cos(j * 91.56) * h) / 2 + h / 2, 1 + (j % 3), 2);
  }
  const span = box ? 29 : nest ? 10 : key === 'hedgehog' ? 6 : 10,
    s = w / span;
  const o = {
    skin: nest ? 'nest' : key,
    side: key === 'mg42' ? 1 : 0,
    w: box ? 17 : obstacleDepth[key],
    h: 11,
    length: key === 'hedgehog' ? 2.4 : 8.65,
    x: 11,
    z: 55
  };
  c.translate(w / 2, h / 2 - (nest ? 1 : box ? 0.45 : 0.18) * s);
  c.scale(s, s);
  c.rotate(nest ? (o.side ? 0.18 : -0.18) : -0.13);
  if (nest || FieldArt.skins.includes(key)) FieldArt.base(c, o);
  else RoadDefenses.base(c, o);
  if (nest) FieldArt.gun(c, o);
  if (box) RoadDefenses.roof(c, o);
  c.restore();
}
function worksMenu() {
  stopTape();
  const blurb = exploring
    ? 'Pick a defense to find it on the battlefield. The map changes if the selected piece is in another mission.'
    : 'Pick a defense, then place it on the map. Tap to place one hedgehog or drag to lay a row. Use R to rotate guns and pillboxes.';
  modal(
    exploring ? 'Field defenses' : 'Defense palette',
    '<p>' +
      blurb +
      '</p><div class="fortGrid">' +
      worksList
        .map(([k, label, tag]) => {
          const found = presetMaps.map((_, j) => workSample(k, j).length);
          const chapter = found[sector] ? sector : found.findIndex(Boolean);
          return act(
            'showwork',
            '<canvas width="320" height="182"></canvas><span><small>' +
              (exploring ? 'M' + num(chapter) + ' · ' : '') +
              tag +
              '</small><b>' +
              label +
              '</b></span>',
            'workTile',
            'data-key="' + k + '"'
          );
        })
        .join('') +
      '</div>'
  );
  dialog.querySelectorAll('.workTile').forEach(b => workTile(b.querySelector('canvas'), b.dataset.key));
}
function locateWork(k, exact = null) {
  dialog.close();
  if (!exploring) {
    let t = 'wall';
    if (k === 'pillbox') {
      t = 'house';
      Object.assign(defaults.house, { skin: 'pillbox', w: 17, h: 11, roof: 'tin' });
    } else if (['mg42', 'browning'].includes(k)) {
      t = 'nest';
      defaults.nest.side = k === 'mg42' ? 1 : 0;
    } else {
      defaults.wall.skin = k;
      defaults.wall.w = obstacleDepth[k];
    }
    setTool(t);
    return;
  }
  const entry = worksList.find(t => t[0] === k);
  if (!entry) return;
  if (!workSample(k).length) openSurvey(presetMaps.findIndex((_, i) => workSample(k, i).length));
  const options = mission.objects.filter(o => gunKey(o) === k);
  const landmark =
    k === 'hedgehog'
      ? sector === 0
        ? { x: 253, z: 289.26 }
        : { x: 227, z: 330.22 }
      : fieldMarks[sector].find(v => v.skin === k);
  const distTo = (o, p) => Math.hypot((o.x + (o.x2 ?? o.x)) / 2 - p.x, (o.z + (o.z2 ?? o.z)) / 2 - p.z);
  const o =
    exact ||
    (landmark
      ? options.reduce((a, b) => (distTo(a, landmark) < distTo(b, landmark) ? a : b))
      : options[siteRanges[k]?.[1] || 0]) ||
    options[0];
  selectedWork = o;
  manualLift = null;
  roofs = true;
  setLayerButtons();
  const x = (o.x + (o.x2 ?? o.x)) / 2,
    z = (o.z + (o.z2 ?? o.z)) / 2;
  const span = entry[4];
  // Reserve the lower edge for the object description on shorter screens.
  const framed = Math.min(W, H) / span;
  cam = { x, z: z - (W > 600 ? Math.min(75, H * 0.09) : 0) / framed, zoom: framed / baseScale() };
  constrain();
  const slots = mission.objects.filter(v => v.type === 'nest');
  const demo = [1, 0, -1, 0, 1, 0][sector],
    isDemo = demo === o.side && o.type === 'nest' && (sector === 4 ? o === slots[1] : o === slots[0]);
  const info = $('worksInfo');
  info.hidden = false;
  const metal = k === 'hedgehog' ? ' · ' + options.length + ' on this map' : '';
  info.innerHTML = `<div><small>${num(sector)} &nbsp; / &nbsp; ${entry[2]}${metal}</small><h3>${entry[1]}</h3><p>${entry[3]}</p></div><div class="workButtons">${isDemo ? act('trygun', embeddedGame ? 'Deploy' : 'Try gun', 'gold', 'data-side="' + (o.side ? 'ge' : 'us') + '"') : k === 'pillbox' ? act('roofs', 'Roofs') : ''}${act('works', 'All') + act('nextwork', 'Next') + act('closework', icon('close'), '', 'aria-label="Return to map"')}</div>`;
  redraw();
}
function pickDefence(p) {
  if (scale() < 4) return false;
  const idx = hit(p),
    obj = mission.objects[idx];
  if (!obj || obj.type === 'house') return false;
  const k = gunKey(obj);
  if (!worksList.some(entry => entry[0] === k)) return false;
  locateWork(k, obj);
  return true;
}
function workAction(k, el) {
  switch (k) {
    case 'backmenu':
      stopTape();
      window.parent.braidMenu.closeBuilder(exploring ? null : E.sanitize(mission));
      return true;
    case 'works':
      worksMenu();
      return true;
    case 'showwork':
      locateWork(el.dataset.key);
      return true;
    case 'closework':
      hideWork();
      manualLift = null;
      resetView();
      redraw();
      return true;
    case 'nextwork':
      locateWork(
        worksList[(worksList.findIndex(v => v[0] === gunKey(selectedWork)) + 1) % worksList.length][0]
      );
      return true;
    case 'trygun':
      play(el.dataset.side);
      if (!embeddedGame && game?.player) {
        cam.zoom = Math.min(46, Math.min(W, H) / 11) / baseScale();
        constrain();
        if (game.b.nests.near(game.player)) toggleGun();
        toast('Aim and hold to fire  ·  X or move to leave', 3300);
      }
      return true;
    case 'mount':
      toggleGun();
      return true;
  }
  return false;
}
function dismount() {
  const p = game?.player;
  if (!p) return;
  p.wantsGun = null;
  if (p.gun && game.b.nests) game.b.nests.leave(p);
}
function toggleGun() {
  const p = game?.player,
    n = game?.b.nests;
  if (!p || !p.alive || p.downed || !n || game.b.ended || game.paused) return;
  if (p.gun || p.wantsGun) {
    dismount();
    updateHud();
    return;
  }
  const ask = n.near(p);
  if (!ask) {
    toast(p.role === 4 ? 'Medics cannot crew the gun' : 'Approach the opening behind an empty gun');
    return;
  }
  p.wantsGun = ask;
  game.grenade = false;
  game.throwAt = null;
  game.stance = 1;
  updateHud();
}
const nestCache = new WeakMap();
function drawSandbags(o, n, a) {
  // A sharp, static foundation and a separately traversing gun. Cache at
  // tactical resolution without redrawing every bag on every game frame.
  let c = nestCache.get(o);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 720;
    const q = c.getContext('2d');
    q.translate(360, 360);
    q.scale(72, 72);
    q.rotate(a);
    FieldArt.base(q, n);
    nestCache.set(o, c);
  }
  g.drawImage(c, -5, -5, 10, 10);
}
function traverseHeading(gun, gunner) {
  if (!game || !gunner?.gun || game.b.time - gunner.gun.at < 0.35) return gun.heading;
  const t = clamp(game.acc / game.b.dt, 0, 1);
  return BraidPresentation.angle(gunner.previous?.heading ?? gun.heading, gun.heading, t);
}
function drawPositions(s, visible) {
  const positions = game?.b.nests?.guns || (!game && objects('nest')) || [];
  for (const o of positions) {
    const [x, y] = xy(o.x, o.z),
      a = o.a ?? (o.angle * Math.PI) / 180;
    if (x < -5 * s || x > W + 5 * s || y < -5 * s || y > H + 5 * s) continue;
    const n = { ...o, skin: 'nest' };
    const man = o.men?.gunner && game.b.bodies[o.men.gunner];
    const canSee = game && (!game.player || (!!man && visible(man)) || (!man && dist(game.player, o) < 6));
    const heading = canSee ? traverseHeading(o, man) : a;
    n.wreck = !!(canSee && o.wreck);
    n.firing = !!(canSee && man && game.b.time - man.gun?.firedAt < 0.12);
    if (!canSee) delete n.belt;
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    if (s * dpr > backing.width / mission.size) drawSandbags(o, n, a);
    g.rotate(heading);
    FieldArt.gun(g, n);
    g.restore();
    if (!game && s < 7 && !tape && !selectedWork && (!exploring || troopPins)) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 14, -Math.PI / 2 - BraidNests.ARC, -Math.PI / 2 + BraidNests.ARC);
      g.closePath();
      g.fillStyle = '#f6c463ab';
      g.fill();
      g.strokeStyle = '#211d13';
      g.lineWidth = 1.1;
      g.stroke();
      circle(0, 0, 3.6);
      g.fillStyle = '#ffe39e';
      g.fill();
      g.stroke();
      g.restore();
    }
  }
}
