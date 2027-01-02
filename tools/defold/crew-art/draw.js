// Top-down crew artwork. The same time and view always produce the same vertices.
// Source pivots are in the approved 640 px artwork. Only animation offsets move.
const crewModels = [
  {
    pivot: [312, 302],
    foot: [180, 251],
    top: [228, 211],
    shafts: [
      [278, 70],
      [297, 70],
      [322, 70],
      [341, 70]
    ],
    joint: 216,
    seat: [-54, 93],
    size: 1.03
  },
  {
    pivot: [319, 347],
    foot: [209, 201],
    top: [221, 249],
    shafts: [
      [292, 91],
      [308, 91],
      [321, 91],
      [337, 91]
    ],
    joint: 255,
    seat: [0, 105],
    size: 1.03
  },
  {
    pivot: [320, 299],
    foot: [210, 241],
    top: [236, 232],
    shafts: [[309, 17]],
    joint: 242,
    seat: [-52, 84],
    size: 0.97
  },
  {
    pivot: [321, 329],
    foot: [212, 200],
    top: [231, 245],
    shafts: [[307, 30]],
    joint: 264,
    seat: [0, 124],
    size: 0.95
  },
  {
    pivot: [350, 923],
    foot: [145, 825],
    top: [195, 750],
    shafts: [[304, 660]],
    joint: 863,
    seat: [-72, 80],
    size: 0.745
  },
  {
    pivot: [912, 923],
    foot: [768, 850],
    top: [825, 799],
    shafts: [[892, 580]],
    joint: 894,
    seat: [-61, 89],
    size: 0.77
  }
];
const crewWhite = [1, 1, 1],
  crewShade = [0.09, 0.07, 0.04];
const crewColors = [crewWhite, crewWhite, [1, 0.94, 0.81], [0.94, 0.95, 0.78]];
const crewCues = [[42, 46, 50, 54, 65, 69, 73], [57], [45, 72]];
const crewSignal = [
  [
    [137, 111],
    [-135, 103],
    [-127, 119],
    [-132, 99]
  ],
  [
    [-143, 64],
    [-150, 89],
    [-126, 113],
    [-141, 86]
  ],
  [
    [-76, 118],
    [-69, 128],
    [-121, 130],
    [-68, 144]
  ]
];
function drawCrew(list, scale, center, time, heading, side, model, demo) {
  const kind = Math.max(0, model - 3),
    spec = crewModels[model];
  const unit = (10 * scale) / 640,
    deg = Math.PI / 180;
  const t = (time * 24) % 120;
  const ease = x => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, x)))) / 2;
  const sweep = 0.82 * ease((t - 5) / 37) + 0.18 * ease((t - 44) / 31) - ease((t - 78) / 38);
  const turn =
    heading + deg * (side === 0 || side === 3 ? 1 : -1) * ([-28, -6, -9][kind] + sweep * [54, 13, 18][kind]);
  const lift = 1 - [0.39, 0.25, 0.21][kind] * (ease((t - 12) / 35) - ease((t - 77) / 33));
  // Action cues belong to the spectator gallery only. A live post has an idle loop.
  let kick = 0;
  if (demo)
    for (const cue of crewCues[kind]) {
      const age = t - cue;
      if (age >= 0) kick += Math.exp(-age / [1.38, 3.8, 2.92][kind]) * [5, 21, 16][kind];
    }
  function rotate(x, y, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return [c * x - s * y, s * x + c * y];
  }
  function tile(cell, x, y, w, h, a, shadow = 0, tint = crewWhite, alpha = 1) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const corner = (dx, dy) => [
      center[0] + unit * (x + c * dx - s * dy),
      center[1] + unit * (y + s * dx + c * dy)
    ];
    const points = [
      corner(-w / 2, -h / 2),
      corner(w / 2, -h / 2),
      corner(w / 2, h / 2),
      corner(-w / 2, h / 2)
    ];
    if (shadow)
      fxQuad(
        list,
        scale,
        false,
        0.48,
        cell,
        0,
        0,
        cell[2],
        cell[3],
        points.map(([u, v]) => [u + 0.62 * unit * shadow, v + unit * shadow]),
        crewShade
      );
    fxQuad(list, scale, false, alpha, cell, 0, 0, cell[2], cell[3], points, tint);
  }
  const net = side === 0 || side === 3;
  const siteAngle = heading + ([-12, 3, -11, 14][side] + [0, 7, -5][kind]) * deg;
  tile(net ? CREW_CELLS.net : CREW_CELLS.plank, 0, 0, side < 2 ? 602 : -602, 588, siteAngle, 6);
  const boxX = (net ? -159 : 143) * (side < 2 ? 1 : -1);
  tile(CREW_CELLS.box, ...rotate(boxX, net ? -19 : -109, siteAngle), 48, 67, siteAngle + 0.15, 4);
  const size = spec.size;
  function part(name, pos, a, height = 1, offset = 0) {
    const tex = CREW_CELLS[name + model],
      w = tex[4],
      h = tex[5];
    const x = pos[0] + w / 2 - spec.pivot[0];
    const y = spec.joint + (pos[1] + h / 2 - spec.joint) * height - spec.pivot[1] + offset;
    tile(tex, ...rotate(size * x, size * y, a), size * w, size * h * height, a, name === 'foot' ? 7 : 10);
  }
  const beat = Math.sin((t * Math.PI) / 60);
  function soldier(pose, point, a, span, phase) {
    const anim = CREW_CELLS[(side % 2 ? 'ge' : 'us') + pose],
      k = span / 224;
    const [x, y, w, h] = anim.rect;
    const [dx, dy] = rotate((x + w / 2 - 112) * k, (y + h / 2 - 112) * k, a);
    const cell = anim.frames[(Math.floor(t / 5) + phase) % 24];
    tile(cell, point[0] + dx, point[1] + dy, w * k, h * k, a, 7, crewColors[side]);
  }
  part('foot', spec.foot, heading);
  const facing = model === 0 ? -1 : 0.63;
  const [sx, sy] = crewSignal[kind][side];
  soldier(
    'signal',
    rotate(sx + beat * 4, sy + kick * 0.18, heading),
    heading + facing + beat * 0.16,
    161,
    side * 3
  );
  const twin = model === 0 || model === 2;
  if (!twin)
    soldier(
      'brace',
      rotate((model === 4 ? 148 : 132) + beat * 4, (model === 4 ? 86 : 98) + kick * 0.34, heading),
      heading - 0.95 + beat * 0.11,
      159,
      0
    );
  if (model !== 4) part('top', spec.top, turn, 1, kick * 0.13);
  for (const [i, pos] of spec.shafts.entries()) {
    const tex = CREW_CELLS['shaft' + model + i];
    const x = pos[0] + tex[4] / 2 - spec.pivot[0];
    const y = spec.joint + (pos[1] - spec.joint) * lift - spec.pivot[1] + kick;
    tile(
      tex,
      ...rotate(x * size, (y + (tex[5] * lift) / 2) * size, turn),
      tex[4] * size,
      tex[5] * size * lift,
      turn,
      10 + 20 * (1 - lift)
    );
  }
  if (model === 4) part('top', spec.top, turn, 1, kick * 0.13);
  soldier(
    'seat',
    rotate(spec.seat[0] * size, spec.seat[1] * size + kick * 0.3, turn),
    turn + (kind ? 0.06 : 0),
    151,
    0
  );
  if (twin) soldier('seat', rotate(52 * size, spec.seat[1] * size + kick * 0.21, turn), turn - 0.1, 146, 9);
  if (!demo) return;
  for (const [index, cue] of crewCues[kind].entries()) {
    const age = t - cue;
    if (age < 0 || age >= 24) continue;
    const big = [0.58, 1.35, 1][kind];
    const y = size * (spec.joint + (spec.shafts[0][1] - spec.joint) * lift - spec.pivot[1]);
    if (age < 3)
      for (const [i, pos] of spec.shafts.entries()) {
        if (spec.shafts.length === 4 && (i + index) % 2) continue;
        const x = (pos[0] + CREW_CELLS['shaft' + model + i][4] / 2 - spec.pivot[0]) * size;
        tile(
          CREW_CELLS.fx4,
          ...rotate(x, y - 19 * big, turn),
          90 * big,
          140 * big,
          turn,
          0,
          crewWhite,
          1 - age / 3
        );
      }
    const [px, py] = rotate(0, y - 25 * big, turn);
    const span = (40 + Math.sqrt(age) * 22) * big;
    tile(
      CREW_CELLS.fx16,
      px + 1.6 * age,
      py - age,
      span,
      span,
      index + age * 0.03,
      0,
      crewWhite,
      0.44 * (1 - age / 24)
    );
  }
}

// Preview occupies fixed map coordinates so that camera pan and zoom work normally.
// Reading order is US, Germany, Britain, Soviet Union across each of the three rows.
function drawCrewGallery(list, scale, xy, offView, mid, time, pick) {
  if (!Number.isFinite(mid)) return;
  for (let i = 0; i < 12; i++) {
    if (pick !== -1 && pick !== i + 1) continue;
    const side = i % 4,
      kind = Math.floor(i / 4);
    const x = mid + (pick === -1 ? (side - 1.5) * 11 : 0);
    const z = mid + (pick === -1 ? (1 - kind) * 11 : 0);
    if (offView(x, z, 6)) continue;
    const model = kind ? kind + 3 : [0, 1, 2, 3][side];
    const heading = (([4, -14, 9, -7][side] + [0, 23, -22][kind]) * Math.PI) / 180;
    drawCrew(list, scale, xy(x, z), time, heading, side, model, true);
  }
}
