const backing = document.createElement('canvas'),
  bg = backing.getContext('2d', { alpha: false });
let W = 0,
  H = 0,
  dpr = 1,
  cam = { x: 200, z: 200, zoom: 1 },
  gesture = null,
  hover = null,
  frame = 0;
const ptrs = new Map(),
  held = new Set(),
  gold = '#ffda84',
  blue = '#8ccffd',
  red = '#ff9a84',
  colors = { neutral: gold, us: blue, ge: red };
const baseScale = () => Math.min(W, H) / mission.size,
  scale = () => baseScale() * cam.zoom;
function paint() {
  if (!loaded) return;
  const pixels = Math.max(1400, Math.min(mobile() ? 1850 : 2700, mission.size * 6));
  if (backing.width !== pixels || backing.height !== pixels) backing.width = backing.height = pixels;
  const s = pixels / mission.size;
  bg.setTransform(s, 0, 0, s, 0, 0);
  paintTerrain(bg, mission, Art, true);
}
function resetView(fit = false) {
  cam = {
    x: mission.size / 2,
    z: mission.size / 2,
    zoom: fit ? 1 : clamp(Math.max(W, H) / Math.max(1, Math.min(W, H)), 1, mobile() ? 1.1 : 1.32)
  };
}
function resize() {
  W = map.clientWidth;
  H = map.clientHeight;
  dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  // A hidden iframe has no projection. Discard partial drags before a
  // queued pointer event can write invalid coordinates to the draft.
  if (!W || !H) return cancelPointer();
  map.width = Math.round(W * dpr);
  map.height = Math.round(H * dpr);
  if (!loaded) return;
  constrain();
  redraw();
}
const xy = (x, z) => [W / 2 + (x - cam.x) * scale(), H / 2 + (cam.z - z) * scale()];
function at(x, y) {
  return { x: cam.x + (x - W / 2) / scale(), z: cam.z - (y - H / 2) / scale() };
}
const local = e => {
  const r = map.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
const inMap = p => p.x >= 0 && p.x <= mission.size && p.z >= 0 && p.z <= mission.size;
function pos(x, y) {
  const p = at(x, y),
    q = n => clamp(snap ? 5 * Math.round(n / 5) : round(n), 0, mission.size);
  return { x: q(p.x), z: q(p.z) };
}
function constrain() {
  if (!W || !H) return;
  cam.zoom = clamp(cam.zoom, 1, Math.max(12, 30 / baseScale()));
  for (const [k, n] of [
    ['x', W],
    ['z', H]
  ]) {
    const margin = Math.min(mission.size / 2, n / (2 * scale()));
    cam[k] = clamp(cam[k], margin, mission.size - margin);
  }
}
function zoom(f, x = W / 2, y = H / 2) {
  if (!W || !H) return;
  const anchor = at(x, y);
  cam.zoom *= f;
  constrain();
  const cur = at(x, y);
  cam.x += anchor.x - cur.x;
  cam.z += anchor.z - cur.z;
  constrain();
  redraw();
}
function redraw() {
  if (!frame && loaded) frame = requestAnimationFrame(draw);
}
function rect(x, y, w, h, r = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function circle(x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
}
function line(x, y, u, v) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(u, v);
  g.stroke();
}
function label(s, x, y, font = 'bold 12px Arial, sans-serif', ink = '#fbf5da', background = '#131e1be8') {
  g.save();
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const width = g.measureText(s).width + 14;
  g.fillStyle = background;
  rect(x - width / 2, y - 10, width, 20, 3);
  g.fill();
  g.fillStyle = ink;
  g.fillText(s, x, y + 0.8);
  g.restore();
}
function draw() {
  frame = 0;
  if (!loaded) return;
  const plan = missionViewPlan(W, H, mission.size, cam, grid);
  if (!plan) return;
  const { s, n, left, top, mirrors, gridOffsets, metres } = plan;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#202923';
  g.fillRect(0, 0, W, H);
  // A muted margin keeps the playable edge legible at Fit and on wide screens.
  if (mirrors.length) {
    g.save();
    g.globalAlpha = 0.17;
    for (const [x, y, sx, sy] of mirrors) {
      g.save();
      g.translate(x, y);
      g.scale(sx, sy);
      g.drawImage(backing, 0, 0, n, n);
      g.restore();
    }
    g.globalAlpha = 0.06;
    g.strokeStyle = '#f2f1d4';
    g.lineWidth = 1;
    for (let i = -H; i < W; i += 12) line(i, 0, i + H, H);
    g.restore();
  }
  g.save();
  g.beginPath();
  g.rect(left, top, n, n);
  g.clip();
  g.imageSmoothingQuality = 'low';
  g.drawImage(backing, left, top, n, n);
  if (grid) {
    g.save();
    g.strokeStyle = '#fff8c745';
    g.lineWidth = 0.85;
    for (const i of gridOffsets) {
      line(left + i, top, left + i, top + n);
      line(left, top + i, left + n, top + i);
    }
    g.restore();
  }
  g.restore();
  g.strokeStyle = '#fff9d765';
  g.lineWidth = 1;
  g.strokeRect(left, top, n, n);
  const counts = { us: 0, ge: 0, objective: 0 };
  for (let i = 0; i < mission.objects.length; i++) {
    const orig = mission.objects[i];
    if (!placements.includes(orig.type) && orig.type !== 'nest') continue;
    const o = gesture?.mode === 'move' && gesture.i === i && gesture.obj ? gesture.obj : orig;
    if (o.type === 'nest') {
      label('N', ...xy(o.x, o.z), undefined, o.side ? red : blue);
      continue;
    }
    const j = counts[orig.type]++;
    if (o.type === 'objective') drawFlag(o, j, i === sel);
    else drawUnit(o, j, i === sel);
  }
  if (sel >= 0 && gesture?.mode !== 'move' && !placements.includes(mission.objects[sel].type))
    outline(mission.objects[sel]);
  if (gesture?.obj) outline(gesture.obj, true);
  if (gesture?.list) for (const o of gesture.list) outline(o, true);
  if (gesture?.indices) for (const i of gesture.indices) outline(mission.objects[i], true, red);
  if (!gesture && hover && inMap(hover)) {
    if (tool === 'select' || tool === 'erase') {
      const index = hit(hover);
      if (index !== -1 && index !== sel)
        outline(mission.objects[index], false, tool === 'erase' ? red : '#fff7dc');
    } else if (defaults[tool]) {
      const t = { type: tool, ...defaults[tool], ...hover };
      if (lineTypes.includes(tool)) {
        circle(...xy(t.x, t.z), Math.max(4, (t.w * s) / 2));
        g.strokeStyle = gold;
        g.stroke();
      } else outline(t, true);
    }
  }
  if (tool === 'orders' && mission.version === 2) ordersUI.draw();
  if ($('scale').dataset.m != metres) {
    $('scale').dataset.m = metres;
    $('scale').innerHTML = '<span>' + metres + ' m</span>';
  }
  $('scale').style.width = metres * s + 'px';
  $('percent').textContent = Math.round(cam.zoom * 100) + '%';
}
function drawFlag(o, i, selected = false) {
  const [x, y] = xy(o.x, o.z),
    s = scale(),
    r = o.r * s,
    side = o.initial || 'neutral',
    color = colors[side];
  if (x + r < 0 || x - r > W || y + r < 0 || y - r > H) return;
  const mini = W < 550,
    small = mini && cam.zoom < 2;
  g.save();
  g.fillStyle = color + '1a';
  circle(x, y, r);
  g.fill();
  g.strokeStyle = '#1c211d77';
  g.lineWidth = 3;
  g.stroke();
  g.lineWidth = selected ? 2.8 : 1.7;
  g.setLineDash(selected ? [] : [7, 4]);
  g.strokeStyle = selected ? '#fffbe3' : color;
  g.stroke();
  g.setLineDash([]);
  const d = small ? 11 : 15;
  g.translate(x, y);
  g.rotate(Math.PI / 4);
  rect(-d, -d, 2 * d, 2 * d, 2.6);
  g.shadowColor = '#000a';
  g.shadowBlur = 5;
  g.fillStyle = side === 'neutral' ? '#262921' : side === 'us' ? '#183e59' : '#602923';
  g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = selected ? '#fff' : color;
  g.lineWidth = 2.3;
  g.stroke();
  g.rotate(-Math.PI / 4);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 ' + (small ? 18 : 22) + 'px Arial, sans-serif';
  g.fillStyle = color;
  g.fillText(letters[i], 0, 0.3);
  const name = o.name || 'Objective ' + letters[i];
  if (!small)
    label(name.length > 18 ? name.slice(0, 16) + '…' : name, 0, 35, 'bold 12px Arial, sans-serif', '#fff7dc');
  g.restore();
}
function drawUnit(o, index, selected) {
  const [x, y] = xy(o.x, o.z),
    isUS = o.type === 'us',
    c = colors[o.type];
  const nearest = objects('objective').reduce(
    (best, f) => (!best || dist(o, f) < dist(o, best) ? f : best),
    null
  );
  const angle =
    nearest && dist(o, nearest) > 1 ? Math.atan2(nearest.x - o.x, nearest.z - o.z) : isUS ? 0 : Math.PI;
  g.save();
  g.translate(x, y);
  if (W < 550) g.scale(0.8, 0.8);
  if (selected) {
    rect(-30, -20, 60, 40);
    g.strokeStyle = '#ffdf93';
    g.lineWidth = 2;
    g.setLineDash([5, 2]);
    g.stroke();
    g.setLineDash([]);
  }
  g.shadowColor = '#000b';
  g.shadowBlur = 5;
  g.shadowOffsetY = 2;
  rect(-22, -12, 44, 24, 3);
  g.fillStyle = isUS ? '#193f5d' : '#632c28';
  g.fill();
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;
  g.strokeStyle = c;
  g.lineWidth = 1.7;
  g.stroke();
  g.fillStyle = c;
  g.save();
  g.rotate(angle);
  const edge =
    Math.min(
      23 / Math.max(0.001, Math.abs(Math.sin(angle))),
      13 / Math.max(0.001, Math.abs(Math.cos(angle)))
    ) + 2;
  g.beginPath();
  g.moveTo(-5, -edge);
  g.lineTo(0, -edge - 6);
  g.lineTo(5, -edge);
  g.closePath();
  g.fill();
  g.restore();
  g.translate(-8, 0);
  g.scale(0.75, 0.75);
  g.translate(-14, -12);
  const path = isUS
    ? 'M14 1l3.1 7.5 8.2.6-6.3 5.4 2 8.1-7-4.4-7 4.4 2-8.1-6.3-5.4 8.2-.6Z'
    : 'M9 2H19L17 9l7-2V17l-7-2 2 7H9l2-7-7 2V7l7 2Z';
  g.fill(new Path2D(path));
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.font = 'bold 18px Arial, sans-serif';
  g.fillStyle = '#fff';
  g.fillText(index + 1, 37, 13);
  g.restore();
}
function outline(o, fill = false, color = gold) {
  const [x, y] = xy(o.x, o.z),
    s = scale();
  g.save();
  g.translate(x, y);
  g.lineWidth = 2;
  g.fillStyle = color + '44';
  g.strokeStyle = color;
  g.setLineDash([5, 3]);
  if (o.x2 != null) {
    const a = (o.x2 - o.x) * s,
      b = (o.z - o.z2) * s;
    g.rotate(Math.atan2(b, a));
    const len = Math.hypot(a, b),
      width = Math.max(4, o.w * s);
    rect(0, -width / 2, len, width, 2);
  } else if (o.h) {
    g.rotate((-o.angle * Math.PI) / 180);
    rect((-o.w * s) / 2, (-o.h * s) / 2, o.w * s, o.h * s);
  } else if (o.type === 'nest') rect(-13, -12, 26, 24, 3);
  else if (o.r) circle(0, 0, Math.max(5, o.r * s));
  else rect(-26, -17, 52, 34);
  if (fill) g.fill();
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = color;
  circle(0, 0, 2.7);
  g.fill();
  g.restore();
}
function dist(p, o) {
  return Math.hypot(p.x - o.x, p.z - o.z);
}
function hit(p, ignore) {
  let best = -1,
    score = -Infinity;
  const s = scale(),
    pad = (coarse() ? 10 : 5) / s;
  mission.objects.forEach((o, i) => {
    if (ignore?.has(i)) return;
    let delta = dist(o, p),
      rank = 4;
    if (o.type === 'objective') {
      rank = 11;
      if (delta * s > (coarse() ? 24 : 21)) return;
    } else if (['us', 'ge'].includes(o.type)) {
      if (Math.abs(o.x - p.x) * s > 24 || Math.abs(o.z - p.z) * s > 18) return;
      rank = 12;
    } else if (o.type === 'nest') {
      if (delta * s > (coarse() ? 16 : 12)) return;
      rank = 12; // At Fit the markers can overlap. Pick the nearest center, as for squads.
    } else if (o.x2 != null) {
      const a = o.x2 - o.x,
        b = o.z2 - o.z,
        t = clamp(((p.x - o.x) * a + (p.z - o.z) * b) / (a * a + b * b), 0, 1);
      delta = Math.hypot(p.x - o.x - a * t, p.z - o.z - b * t);
      if (delta > o.w / 2 + pad) return;
      rank = o.type === 'road' ? 2 : 5;
    } else if (o.h) {
      const a = (o.angle * Math.PI) / 180,
        dx = p.x - o.x,
        dz = p.z - o.z;
      if (
        Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) > o.w / 2 + pad * 0.25 ||
        Math.abs(dz * Math.cos(a) - dx * Math.sin(a)) > o.h / 2 + pad * 0.25
      )
        return;
      rank = o.type === 'house' ? 6 : 1;
    } else {
      if (!Number.isFinite(o.r) || delta > Math.max(o.r, pad * 1.4)) return;
      rank = o.type === 'tree' ? 7 : 4;
    }
    const v = rank - delta / 1000;
    if (v >= score) {
      score = v;
      best = i;
    }
  });
  return best;
}
function moved(o, dx, dz) {
  const dx2 = clamp(dx, -Math.min(o.x, o.x2 ?? o.x), mission.size - Math.max(o.x, o.x2 ?? o.x));
  const dz2 = clamp(dz, -Math.min(o.z, o.z2 ?? o.z), mission.size - Math.max(o.z, o.z2 ?? o.z));
  const next = { ...o, x: round(o.x + dx2), z: round(o.z + dz2) };
  if (o.x2 != null) {
    next.x2 = round(o.x2 + dx2);
    next.z2 = round(o.z2 + dz2);
  }
  return next;
}
function findObject(i) {
  const o = mission.objects[i];
  if (!o) return;
  cam.x = o.x;
  cam.z = o.z;
  constrain();
  setTool('select', i, true);
}
function cancelPointer() {
  gesture = null;
  hover = null;
  ptrs.clear();
  redraw();
}
function down(e) {
  if (!W || !H || !loaded || dialog.open) return;
  if ($$('aside.open').length && mobile()) {
    closeSides();
    return;
  }
  const [x, y] = local(e);
  map.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, [x, y]);
  if (ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    gesture = {
      mode: 'pinch',
      distance: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
      zoom: cam.zoom,
      anchor: at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    };
    redraw();
    return;
  }
  const p = pos(x, y),
    raw = at(x, y),
    base = { start: p, x, y, c: { ...cam } };
  hover = null;
  if (e.button > 0 || held.has(' ') || tool === 'pan') gesture = { ...base, mode: 'pan' };
  else if (!inMap(raw)) return;
  else if (tool === 'orders') gesture = { ...base, mode: 'scenario', ...ordersUI.begin(x, y) };
  else if (tool === 'select') {
    const i = hit(raw);
    gesture =
      i < 0
        ? { ...base, mode: 'pan', clear: true }
        : { ...base, mode: 'move', i, original: mission.objects[i] };
  } else if (tool === 'erase') {
    const i = hit(raw);
    gesture = { ...base, mode: 'erase', indices: new Set(i === -1 ? [] : [i]) };
  } else if (lineTypes.includes(tool)) gesture = { ...base, mode: 'line' };
  else if (tool === 'tree')
    gesture = { ...base, mode: 'tree', list: [{ type: tool, ...p, ...defaults.tree }] };
  else gesture = { ...base, mode: 'stamp', obj: { type: tool, ...p, ...defaults[tool] } };
  redraw();
}
function motion(e) {
  if (!W || !H) return;
  const [x, y] = local(e),
    raw = at(x, y),
    p = pos(x, y);
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [x, y]);
  if (gesture?.mode === 'pinch') {
    if (ptrs.size < 2) return;
    const [a, b] = [...ptrs.values()];
    cam.zoom = (gesture.zoom * Math.hypot(a[0] - b[0], a[1] - b[1])) / gesture.distance;
    constrain();
    const current = at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    cam.x += gesture.anchor.x - current.x;
    cam.z += gesture.anchor.z - current.z;
    constrain();
    redraw();
    return;
  }
  $('coords').textContent = inMap(raw) ? Math.round(p.x) + ' E   ' + Math.round(p.z) + ' N' : '';
  const a = gesture;
  if (!a) {
    if (e.pointerType !== 'touch') {
      hover = inMap(raw) ? p : null;
      redraw();
    }
    return;
  }
  if (!ptrs.has(e.pointerId)) return;
  if (!a.moved && Math.hypot(a.x - x, a.y - y) < 3) return;
  a.moved = true;
  if (a.mode === 'pan') {
    cam.x = a.c.x + (a.x - x) / scale();
    cam.z = a.c.z + (y - a.y) / scale();
    constrain();
  }
  if (a.mode === 'move') {
    let dx = p.x - a.start.x,
      dz = p.z - a.start.z;
    if (snap) {
      dx = Math.round((a.original.x + dx) / 5) * 5 - a.original.x;
      dz = Math.round((a.original.z + dz) / 5) * 5 - a.original.z;
    }
    a.obj = moved(a.original, dx, dz);
  }
  if (a.mode === 'scenario') a.preview = p;
  if (a.mode === 'stamp') Object.assign(a.obj, p);
  if (a.mode === 'line') a.obj = { type: tool, ...a.start, x2: p.x, z2: p.z, ...defaults[tool] };
  if (a.mode === 'erase' && inMap(raw)) {
    const i = hit(raw);
    if (i >= 0) a.indices.add(i);
  }
  if (a.mode === 'tree' && dist(p, a.list.at(-1)) >= defaults.tree.r * 1.28)
    a.list.push({ type: 'tree', ...p, ...defaults.tree });
  redraw();
}
function up(e) {
  if (!ptrs.has(e.pointerId)) return;
  const a = gesture;
  if (a && a.mode !== 'pinch') motion(e);
  ptrs.delete(e.pointerId);
  if (a?.mode === 'pinch') {
    if (!ptrs.size) gesture = null;
    return;
  }
  gesture = null;
  hover = null;
  if (!a) return;
  if (a.mode === 'scenario') return ordersUI.finish(a, a.preview || a.start);
  if (a.mode === 'pan' && a.clear && !a.moved) setTool('select');
  if (a.mode === 'move') {
    if (a.obj) {
      const list = [...mission.objects];
      list[a.i] = a.obj;
      commit({ ...mission, objects: list }, { selection: a.i, paint: !placements.includes(a.obj.type) });
    } else setTool('select', a.i);
  }
  if (a.mode === 'erase' && a.indices.size)
    commit({ ...mission, objects: mission.objects.filter((o, i) => !a.indices.has(i)) }, { selection: -1 });
  if (a.mode === 'stamp') addObjects([a.obj], true);
  if (a.mode === 'tree') addObjects(a.list, true);
  if (a.mode === 'line') {
    if (!a.obj || Math.hypot(a.obj.x2 - a.obj.x, a.obj.z2 - a.obj.z) < 1)
      toast('Drag between two points to draw a segment');
    else addObjects([a.obj], true);
  }
  redraw();
}
map.addEventListener('pointerdown', down);
map.addEventListener('pointermove', motion);
map.addEventListener('pointerup', up);
map.addEventListener('pointercancel', cancelPointer);
map.addEventListener('pointerleave', () => {
  hover = null;
  $('coords').textContent = '';
  redraw();
});
map.oncontextmenu = e => e.preventDefault();
map.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    zoom(Math.exp(-clamp(e.deltaY, -150, 150) * 0.0022), ...local(e));
  },
  { passive: false }
);
