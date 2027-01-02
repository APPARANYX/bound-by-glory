// Only the blank stock is reused between views. The small repeat tile keeps
// positions, team information and the simulation random stream out of the cache.
let chartStock;
function printStock(g) {
  if (!chartStock) {
    const tile = g.createImageData(256, 256);
    let seed = 721;
    const random = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    };
    // A broad fleck spans four-by-four pixels, with finer grain on top.
    const pulp = Array.from({ length: 64 * 64 }, random);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const fleck = random() * 34 + pulp[Math.floor(y / 4) * 64 + Math.floor(x / 4)] * 11;
        tile.data[i] = 225 + fleck;
        tile.data[i + 1] = 210 + fleck;
        tile.data[i + 2] = 171 + fleck;
        tile.data[i + 3] = 255;
      }
    }
    chartStock = tile;
  }
  for (let y = 0; y < 1024; y += 256) for (let x = 0; x < 1024; x += 256) g.putImageData(chartStock, x, y);
  const patina = g.createRadialGradient(435, 411, 45, 512, 512, 705);
  patina.addColorStop(0, '#fff9de49');
  patina.addColorStop(0.64, '#d6b88018');
  patina.addColorStop(1, '#6d471c67');
  g.fillStyle = patina;
  g.fillRect(0, 0, 1024, 1024);
}

// Selection and layout depend on the snapshot alone. Preserve insertion order
// for collision resolution and for the leader lines below the counters.
function fieldChartLayout({ size, objectives, contacts, groups, hq, posts, vehicles }) {
  const edge = 40,
    span = 1024 - 2 * edge,
    scale = span / size;
  const X = x => edge + x * scale,
    Y = z => edge + span - z * scale;
  const hits = [],
    leaders = [];
  const reserved = [[925, 112, 50]]; // compass
  for (const o of objectives) reserved.push([X(o.x), Y(o.z), 36]);
  for (const t of contacts) reserved.push([X(t.x), Y(t.z), 24]);
  // Keep nearby counters legible. A displaced counter has a leader to its fix.
  function place(at, r) {
    const a = X(at[0]),
      b = Y(at[1]);
    for (let n = 0; n <= 18; n++) {
      for (let i = 0; i < (n ? 16 : 1); i++) {
        const x = a + n * 18 * Math.cos((i * Math.PI) / 8);
        const y = b + n * 18 * Math.sin((i * Math.PI) / 8);
        if (
          Math.min(x, y, 1024 - x, 1024 - y) < edge + r ||
          reserved.some(([u, v, s]) => Math.hypot(x - u, y - v) < r + s + 4)
        )
          continue;
        if (n) leaders.push([a, b, x, y]);
        reserved.push([x, y, r]);
        return [x, y];
      }
    }
    return [a, b];
  }
  groups.forEach(group => {
    if (!group.at) return;
    const [x, y] = place(group.at, 34);
    hits.push({ id: group.id, x, y, r: 36 });
  });
  const headquarters = hq && place(hq, 29);
  const flags = posts.map(p => place(p, 17)),
    motors = vehicles.map(v => place(v, 16));
  return { edge, span, scale, X, Y, hits, leaders, headquarters, flags, motors };
}

// North-up overlay. The only source is the field-menu snapshot. All returned
// hit regions are in chart pixels, independently of the CSS display width.
function fieldChart(canvas, snapshot, selectedGroupId) {
  const { chart, objectives, side, contacts, groups, hq, posts, vehicles } = snapshot;
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  const { edge, span, scale, X, Y, hits, leaders, headquarters, flags, motors } = fieldChartLayout(snapshot);
  const ink = '#373024',
    paper = '#fff3cf',
    blue = '#174e76',
    red = '#9f2d1a',
    gold = '#ffca56';
  const circle = (x, y, r, color, width = 0) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (width) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    } else {
      g.fillStyle = color;
      g.fill();
    }
  };
  function path(points, color, width = 0) {
    if (!points.length) return;
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
    if (width) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    } else {
      g.fillStyle = color;
      g.fill();
    }
  }
  function line(x1, y1, x2, y2, color, width) {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  function label(str, x, y, px, color) {
    g.font = 'bold ' + px + 'px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(str, x, y + 1);
  }
  printStock(g);
  g.save();
  g.beginPath();
  g.rect(edge, edge, span, span);
  g.clip();
  g.lineJoin = g.lineCap = 'round';
  const { banks = [], roads = [], marks = [], fields = [] } = chart || {};
  for (const [x, z, w, d, angle, crop] of fields) {
    const hw = (w * scale) / 2,
      hd = (d * scale) / 2;
    g.save();
    g.translate(X(x), Y(z));
    g.rotate(-angle);
    g.fillStyle = crop === 'green' ? '#718b4755' : crop === 'plough' ? '#8f573c55' : '#c9983366';
    g.fillRect(-hw, -hd, 2 * hw, 2 * hd);
    g.fillStyle = '#60481e29';
    for (let u = -hw + 3; u < hw - 1; u += 8) g.fillRect(u, -hd, 1, 2 * hd);
    g.restore();
  }
  if (banks.length) {
    const north = banks.map(([x, z]) => [X(x), Y(z)]);
    const south = banks.map(([x, , z]) => [X(x), Y(z)]).reverse();
    g.save();
    path(north.concat(south), '#70a5abaf');
    g.clip();
    g.fillStyle = '#39677834';
    for (let i = edge; i < edge + span; i += 9) g.fillRect(edge, i, span, 1.5);
    for (const bank of [north, south]) path(bank, '#fffada9c', 14);
    g.restore();
    for (const bank of [north, south]) path(bank, '#426f76', 3);
  }
  const lanes = roads.map(road => road.map(([x, z]) => [X(x), Y(z)]));
  for (const lane of lanes) path(lane, '#996442', 10);
  for (const lane of lanes) path(lane, '#fff0bc', 6);
  for (const [type, x, z, w, d, angle] of marks) {
    const a = X(x),
      b = Y(z),
      hw = Math.max(2, w * scale),
      hd = Math.max(2, d * scale);
    if (type === 'line') {
      const trench = [
        [a, b],
        [X(w), Y(d)]
      ];
      path(trench, '#745735', 5);
      g.setLineDash([1, 12]);
      path(trench, '#64472e', 12);
      g.setLineDash([]);
    } else if (type === 'crater' || type === 'foxhole') {
      circle(a, b + 1.5, hw + 1.5, '#fff6dcac');
      circle(a, b, hw, type === 'crater' ? '#956b3f72' : ink);
      circle(a, b, hw, '#704623bd', 2);
    } else if (/^(tree|hedge|wood|woods|forest)$/.test(type)) {
      const r = Math.max(4, hw);
      circle(a, b, r * 1.45, '#7175393d');
      circle(a, b, r, '#586731be');
      circle(a, b, r, '#475428cf', 2);
      if (r > 6) circle(a - r / 4, b - r / 4, r * 0.46, '#c7cc7f90');
    } else {
      g.save();
      g.translate(a, b);
      g.rotate(-angle);
      g.fillStyle = type === 'hedgerow' ? '#48582b' : type === 'building' ? '#5a3c29' : '#665841';
      g.fillRect(-hw, -hd, 2 * hw, 2 * hd);
      if (type === 'building' && Math.min(hw, hd) > 3) {
        g.fillStyle = '#b2704e';
        g.fillRect(-hw + 2, -hd + 2, 2 * hw - 4, 2 * hd - 4);
        g.fillStyle = '#f7d6a88c';
        g.fillRect(-hw + 2, -hd + 2, 2 * hw - 4, hd - 2);
      } else if (type === 'hedgerow') {
        g.fillStyle = '#788343';
        for (let x = -hw; x < hw - 2; x += 7) g.fillRect(x, -hd - 1, 4, 2 * hd + 2);
      } else if (type === 'bridge') {
        g.fillStyle = '#ecd5a6';
        g.fillRect(-hw + 2, -hd, 2 * hw - 4, 2 * hd);
      }
      g.restore();
    }
  }
  // Fine subdivisions, registration crosses and folded stock.
  for (let axis = 0; axis < 2; axis++) {
    g.translate(1024, 0);
    g.rotate(Math.PI / 2);
    for (let i = 1; i < 20; i++) {
      const p = edge + (i * span) / 20;
      const major = i % 4 === 0;
      line(p, edge, p, edge + span, major ? '#574c3583' : '#594c372c', major ? 2 : 1);
      for (const end of [edge, edge + span]) {
        const dy = (end === edge ? 1 : -1) * (major ? 16 : 8);
        line(p, end, p, end + dy, ink, major ? 3 : 2);
      }
      if (major) {
        for (let j = 1; j < 5; j++) {
          const y = edge + (j * span) / 5;
          line(p - 8, y, p + 8, y, '#534936bc', 2);
        }
      }
    }
    for (const x of axis ? [512] : [276, 512, 748]) {
      const crease = g.createLinearGradient(x - 29, 0, x + 24, 0);
      crease.addColorStop(0, '#79552300');
      crease.addColorStop(0.5, '#7955232d');
      crease.addColorStop(0.55, '#fffde45b');
      crease.addColorStop(1, '#fffde400');
      g.fillStyle = crease;
      g.fillRect(x - 29, edge, 53, span);
    }
  }
  g.restore();
  g.strokeStyle = '#51482f';
  g.lineWidth = 3;
  g.strokeRect(edge, edge, span, span);
  g.lineWidth = 1.5;
  g.strokeRect(edge - 6, edge - 6, span + 12, span + 12);
  for (let i = 0; i < 5; i++) {
    const at = edge + ((i + 0.5) * span) / 5;
    label('ABCDE'[i], at, 18, 27, ink);
    for (const p of [18, 1006]) label(i + 1, p, at, 26, ink);
  }
  // Compass rose and graduated scale. Keep the rose translucent over terrain.
  g.save();
  g.translate(925, 121);
  g.scale(0.9, 0.9);
  circle(0, 0, 50, '#fff4d580');
  circle(0, 0, 49, ink, 2);
  circle(0, 0, 39, ink, 1.5);
  for (let i = 0; i < 32; i++) {
    line(0, -49, 0, -(i % 4 ? 44 : 39), ink, 2);
    if (i % 4 === 0) {
      const h = i % 8 ? 35 : 56;
      path(
        [
          [-10, 0],
          [0, -h],
          [10, 0]
        ],
        ink
      );
      path(
        [
          [0, 0],
          [0, -h + 9],
          [7, 0]
        ],
        paper
      );
    }
    g.rotate(Math.PI / 16);
  }
  circle(0, 0, 8, ink);
  circle(0, 0, 4, paper);
  label('N', 0, -68, 26, ink);
  g.restore();
  const metres = [1, 5, 10, 25, 50, 100, 200, 500].filter(v => v * scale <= 200).pop() || 1;
  const length = metres * scale;
  g.fillStyle = ink;
  g.fillRect(edge, 1001, length, 12);
  for (let i = 0; i <= 4; i++) g.fillRect(edge + (i * length) / 4 - 1, 996, 2, 20);
  g.fillStyle = paper;
  for (const i of [1, 3]) g.fillRect(edge + (i * length) / 4 + 1, 1003, length / 4 - 2, 8);
  label(metres + ' m', edge + length + 55, 1007, 24, ink);

  for (const o of objectives) {
    const x = X(o.x),
      y = Y(o.z);
    const color = !o.owner || o.owner === 'neutral' ? ink : o.owner === (side ? 'ge' : 'us') ? blue : red;
    if (o.r > 0) {
      circle(x, y, o.r * scale, color + '1b');
      g.setLineDash([10, 7]);
      circle(x, y, o.r * scale, color, 4);
      g.setLineDash([]);
    }
    const corners = [
      [x, y - 37],
      [x + 37, y],
      [x, y + 37],
      [x - 37, y],
      [x, y - 37]
    ];
    path(corners, color);
    path(corners, paper, 7);
    path(corners, color, 2);
    label(o.id, x, y, 35, paper);
  }
  for (const t of contacts) {
    const x = X(t.x),
      y = Y(t.z),
      direct = t.source === 'seen' && t.age < 0.5;
    if (t.source === 'historical') {
      g.save();
      g.globalAlpha = Math.max(0, 1 - t.age / 5);
      g.translate(x, y);
      g.rotate(Math.PI / 4);
      g.strokeStyle = red;
      g.lineWidth = 5;
      g.strokeRect(-13, -13, 26, 26);
      g.restore();
      continue;
    }
    circle(x, y, 23, paper);
    if (!direct) g.setLineDash([9, 5]);
    circle(x, y, 22, red, 5);
    g.setLineDash([]);
    if (direct) circle(x, y, 13, red);
    else label('?', x, y, 32, red);
  }

  for (const [a, b, x, y] of leaders) {
    line(a, b, x, y, blue, 2);
    circle(a, b, 4, blue);
  }
  for (const { id, x, y } of hits) {
    const active = id === selectedGroupId;
    const i = groups.findIndex(group => group.id === id);
    circle(x + 2, y + 4, 35, '#36281f61');
    if (active) {
      circle(x, y, 39, ink);
      circle(x, y, 35, gold);
      circle(x, y, 29, ink, 2);
    } else {
      circle(x, y, 34, paper);
      circle(x, y, 30, blue);
    }
    label(i + 1, x, y, 40, active ? ink : '#fff9e6');
  }
  if (hq) {
    const [x, y] = headquarters;
    g.fillStyle = paper;
    g.fillRect(x - 31, y - 21, 62, 42);
    g.fillStyle = blue;
    g.fillRect(x - 28, y - 18, 56, 36);
    label('HQ', x, y, 26, paper);
  }
  for (const [i, p] of posts.entries()) {
    const [x, y] = flags[i];
    line(x - 10, y + 14, x - 10, y - 14, blue, 4);
    const flag = [
      [x - 10, y - 14],
      [x + 16, y - 7],
      [x - 10, y],
      [x - 10, y - 14]
    ];
    path(flag, p[2] ? blue : paper);
    path(flag, blue, 3);
  }
  for (const [i, v] of vehicles.entries()) {
    const [x, y] = motors[i];
    g.fillStyle = blue;
    if (v[2] === 'tank') {
      g.fillRect(x - 15, y - 10, 30, 20);
      line(x, y, x + 18, y - 13, blue, 5);
      circle(x, y, 6, paper, 2);
    } else {
      g.fillRect(x - 15, y - 9, 20, 15);
      g.fillRect(x + 7, y - 6, 9, 12);
      for (const u of [-9, 10]) circle(x + u, y + 8, 4, blue);
    }
  }
  return hits;
}
