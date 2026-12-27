// North-up overlay. The only source is the field-menu snapshot. All returned
// hit regions are in chart pixels, independently of the CSS display width.
function fieldChart(canvas, snapshot, selectedGroupId) {
  const { size, chart, objectives, side, contacts, groups, hq, posts, vehicles } = snapshot;
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d'),
    hits = [],
    reserved = [];
  const edge = 40,
    span = 1024 - 2 * edge,
    scale = span / size;
  const X = x => edge + x * scale,
    Y = z => edge + span - z * scale;
  const ink = '#342f24',
    paper = '#f6e9bc',
    blue = '#225883',
    red = '#a12e1e',
    gold = '#ffca59';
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
  function label(str, x, y, px, color) {
    g.font = 'bold ' + px + 'px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(str, x, y + 1);
  }
  // Fixed paper grain. No dependence on the simulation RNG or frame timing.
  const sheet = g.createImageData(1024, 1024);
  let seed = 721;
  for (let i = 0; i < sheet.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const fleck = (seed >>> 27) - 16;
    sheet.data[i] = 224 + fleck;
    sheet.data[i + 1] = 210 + fleck;
    sheet.data[i + 2] = 168 + fleck;
    sheet.data[i + 3] = 255;
  }
  g.putImageData(sheet, 0, 0);
  const patina = g.createRadialGradient(512, 512, 90, 512, 512, 700);
  patina.addColorStop(0, '#fff8db40');
  patina.addColorStop(0.8, '#87632612');
  patina.addColorStop(1, '#76502050');
  g.fillStyle = patina;
  g.fillRect(0, 0, 1024, 1024);
  g.save();
  g.beginPath();
  g.rect(edge, edge, span, span);
  g.clip();
  g.lineJoin = g.lineCap = 'round';
  const { banks = [], roads = [], marks = [] } = chart || {};
  if (banks.length) {
    const north = banks.map(([x, z]) => [X(x), Y(z)]);
    const south = banks.map(([x, , z]) => [X(x), Y(z)]).reverse();
    path(north.concat(south), '#789b9cbd');
    for (const bank of [north, south]) path(bank, '#49787a', 3);
  }
  const lanes = roads.map(road => road.map(([x, z]) => [X(x), Y(z)]));
  for (const lane of lanes) path(lane, '#947c55', 10);
  for (const lane of lanes) path(lane, '#f4dfad', 6);
  for (const [type, x, z, w, d, angle] of marks) {
    const a = X(x),
      b = Y(z),
      hw = Math.max(2, w * scale),
      hd = Math.max(2, d * scale);
    if (type === 'line') {
      const line = [
        [a, b],
        [X(w), Y(d)]
      ];
      path(line, '#796347', 7);
      g.setLineDash([8, 6]);
      path(line, '#e8d8aa', 3);
      g.setLineDash([]);
    } else if (type === 'crater' || type === 'foxhole') {
      circle(a, b, hw, '#77532919');
      circle(a, b, hw, '#68412382', 2);
    } else if (/^(tree|hedge|wood|woods|forest)$/.test(type)) {
      const r = Math.max(4, hw);
      circle(a, b, r * 1.3, '#626e372d');
      circle(a, b, r, '#626e37a9');
      circle(a, b, r, '#4a582b93', 1.5);
    } else {
      g.save();
      g.translate(a, b);
      g.rotate(-angle);
      g.fillStyle = type === 'hedgerow' ? '#64703c' : type === 'building' ? '#70523f' : '#655c45';
      g.fillRect(-hw, -hd, 2 * hw, 2 * hd);
      if (type === 'bridge') {
        g.fillStyle = '#ecd5a6';
        g.fillRect(-hw + 2, -hd, 2 * hw - 4, 2 * hd);
      }
      g.restore();
    }
  }
  // Printed grid and the folds of the paper sheet.
  for (let i = 1; i < 20; i++) {
    const p = edge + (i * span) / 20;
    const color = i % 4 ? '#4b422820' : '#51482f65',
      w = i % 4 ? 1 : 2;
    path(
      [
        [p, edge],
        [p, 1024 - edge]
      ],
      color,
      w
    );
    path(
      [
        [edge, p],
        [1024 - edge, p]
      ],
      color,
      w
    );
  }
  for (let i = 0; i < 2; i++) {
    g.translate(1024, 0);
    g.rotate(Math.PI / 2);
    const crease = g.createLinearGradient(490, 0, 530, 0);
    crease.addColorStop(0, '#79552300');
    crease.addColorStop(0.5, '#79552329');
    crease.addColorStop(0.55, '#fffde447');
    crease.addColorStop(1, '#fffde400');
    g.fillStyle = crease;
    g.fillRect(490, edge, 40, span);
  }
  g.restore();
  g.strokeStyle = '#51482f';
  g.lineWidth = 3;
  g.strokeRect(edge, edge, span, span);
  for (let i = 0; i < 5; i++) {
    const at = edge + ((i + 0.5) * span) / 5;
    for (const p of [20, 1004]) {
      if (p === 20) label('ABCDE'[i], at, p, 24, ink);
      label(i + 1, p, at, 24, ink);
    }
  }
  label('N', 925, 82, 28, ink);
  path(
    [
      [925, 98],
      [944, 157],
      [925, 143],
      [906, 157]
    ],
    ink
  );
  path(
    [
      [925, 108],
      [925, 139],
      [913, 148]
    ],
    paper
  );
  reserved.push([925, 112, 50]);
  const metres = [1, 5, 10, 25, 50, 100, 200, 500].filter(v => v * scale <= 200).pop() || 1;
  const length = metres * scale;
  g.fillStyle = ink;
  g.fillRect(edge, 998, length, 12);
  g.fillStyle = paper;
  g.fillRect(edge + length / 2, 1000, length / 2 - 2, 8);
  label(metres + ' m', edge + length + 46, 1004, 22, ink);

  for (const o of objectives) {
    const x = X(o.x),
      y = Y(o.z);
    const color = !o.owner || o.owner === 'neutral' ? ink : o.owner === (side ? 'ge' : 'us') ? blue : red;
    if (o.r > 0) {
      circle(x, y, o.r * scale, color + '12');
      g.setLineDash([9, 6]);
      circle(x, y, o.r * scale, color, 3);
      g.setLineDash([]);
    }
    const corners = [
      [x, y - 37],
      [x + 37, y],
      [x, y + 37],
      [x - 37, y],
      [x, y - 37]
    ];
    path(corners, paper);
    path(corners, color, 5);
    label(o.id, x, y, 33, color);
    reserved.push([x, y, 36]);
  }
  for (const t of contacts) {
    const x = X(t.x),
      y = Y(t.z),
      direct = t.source === 'seen' && t.age < 0.5;
    circle(x, y, 19, paper);
    if (!direct) g.setLineDash([7, 5]);
    circle(x, y, 19, red, 4);
    g.setLineDash([]);
    if (direct) circle(x, y, 10, red);
    else label('?', x, y, 25, red);
    reserved.push([x, y, 19]);
  }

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
        if (n) {
          path(
            [
              [a, b],
              [x, y]
            ],
            blue,
            2
          );
          circle(a, b, 4, blue);
        }
        reserved.push([x, y, r]);
        return [x, y];
      }
    }
    return [a, b];
  }
  groups.forEach((group, i) => {
    if (!group.at) return;
    const [x, y] = place(group.at, 34);
    hits.push({ id: group.id, x, y, r: 36 });
  });
  const headquarters = hq && place(hq, 29);
  const flags = posts.map(p => place(p, 17)),
    motors = vehicles.map(v => place(v, 16));
  for (const { id, x, y } of hits) {
    const active = id === selectedGroupId;
    const i = groups.findIndex(group => group.id === id);
    if (active) circle(x, y, 37, ink);
    circle(x, y, 34, active ? gold : paper);
    circle(x, y, 29, active ? '#162b32' : blue);
    label(i + 1, x, y, 36, active ? gold : '#fff7d9');
  }
  if (hq) {
    const [x, y] = headquarters;
    g.fillStyle = blue;
    g.fillRect(x - 28, y - 17, 56, 34);
    label('HQ', x, y, 21, paper);
  }
  for (const [i, p] of posts.entries()) {
    const [x, y] = flags[i];
    path(
      [
        [x - 10, y + 14],
        [x - 10, y - 14]
      ],
      blue,
      4
    );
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
      path(
        [
          [x, y],
          [x + 18, y - 13]
        ],
        blue,
        5
      );
      circle(x, y, 6, paper, 2);
    } else {
      g.fillRect(x - 15, y - 9, 20, 15);
      g.fillRect(x + 7, y - 6, 9, 12);
      for (const u of [-9, 10]) circle(x + u, y + 8, 4, blue);
    }
  }
  return hits;
}
