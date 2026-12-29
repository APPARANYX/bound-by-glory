/* The front sheet is printed once to a backing canvas. All tactical marks go on top. */
function drawPaper(ctx, index) {
  const c = ctx,
    { sin, cos, PI, abs, floor, hypot } = Math,
    tau = PI * 2,
    coastal = index < 2;
  let state = 19440606 + 413 * index;
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const jitter = n => n * (2 * rand() - 1),
    choose = a => a[floor(a.length * rand())];
  const ink = '#514637',
    white = '#f4e6bf';
  c.save();
  c.beginPath();
  c.rect(0, 0, 800, 500);
  c.clip();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  function pen(k, w) {
    c.lineWidth = w;
    c.strokeStyle = k;
    c.stroke();
  }
  function wash(k) {
    c.fillStyle = k;
    c.fill();
  }
  function rect(x, y, w, h, k, s, l = 1) {
    if (k) {
      c.fillStyle = k;
      c.fillRect(x, y, w, h);
    }
    if (s) {
      c.lineWidth = l;
      c.strokeStyle = s;
      c.strokeRect(x, y, w, h);
    }
  }
  function at(x, y, r, f) {
    c.save();
    c.translate(x, y);
    if (r) c.rotate(r);
    f();
    c.restore();
  }
  function path(a, close = false) {
    c.beginPath();
    c.moveTo(...a[0]);
    for (let i = 1; i < a.length; i++) c.lineTo(...a[i]);
    if (close) c.closePath();
  }
  function line(a, k, w = 1, dash) {
    path(a);
    if (dash) c.setLineDash(dash);
    pen(k, w);
    if (dash) c.setLineDash([]);
  }
  function poly(a, k, s, w = 0.8) {
    path(a, true);
    if (k) wash(k);
    if (s) pen(s, w);
  }
  function ring(x, y, r, k, s, w = 0.7) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    if (k) wash(k);
    if (s) pen(s, w);
  }
  function text(str, x, y, sz, rot = 0, k = ink, style = 'italic', halo = '#ecdeafca') {
    at(x, y, rot, () => {
      c.font = style + ' ' + sz + 'px Georgia,"Times New Roman",serif';
      if (halo) {
        c.strokeStyle = halo;
        c.lineWidth = 2.9;
        c.strokeText(str, 0, 0);
      }
      c.fillStyle = k;
      c.fillText(str, 0, 0);
    });
  }
  function grad(x, y, w, h, stops) {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    for (const [p, k] of stops) g.addColorStop(p, k);
    return g;
  }
  function tree(x, y, r) {
    const t = rand();
    ring(x + 1, y + 0.9, r * 0.96, '#413e252a');
    ring(x, y, r, t < 0.4 ? '#8b9259' : t < 0.7 ? '#9aa062' : '#abb07b', '#475139', 0.72);
    c.beginPath();
    c.arc(x - 0.1 * r, y - 0.1 * r, r * 0.64, 0.12, 1.98);
    pen('#4e5338ac', 0.71);
    if (r > 4.3) {
      for (let j = 0; j < 6; j++) {
        const a = t * tau + j * 1.043;
        c.beginPath();
        c.arc(x + 0.54 * r * cos(a), y + 0.54 * r * sin(a), r * 0.45, a - 0.92, a + 0.76);
        pen('#424726b9', 0.73);
      }
      ring(x + 0.03 * r, y - 0.07 * r, 0.19 * r, '#5163356d');
    }
    if (r > 3) {
      c.beginPath();
      c.arc(x, y, r * 0.75, 3.32, 4.68);
      pen('#e4d69bba', 0.8);
    }
  }
  function treeLine(a, b, width = 3) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = hypot(dx, dy) / (width * 1.33);
    line([a, b], '#64673680', width * 1.34);
    for (let i = 0.2; i < n; i += 0.55 + rand()) {
      const x = a[0] + (dx * i) / n + jitter(width * 0.44),
        y = a[1] + (dy * i) / n + jitter(width * 0.44);
      if (x > 0 && x < 800 && y > 0 && y < 500) tree(x, y, width * (0.71 + rand() * 0.55));
    }
  }
  // Field boundaries form continuous broken lines. Orchard symbols follow each field's own axis.
  rect(0, 0, 800, 500, '#e2d2a7');
  function parcels() {
    const row = [-85, 12, 113, 206, 309, 425, 562].map(y => y + jitter(24));
    let prev;
    for (let j = 0; j < row.length; j++) {
      const next = [];
      for (let i = 0; i < 11; i++) {
        const x = -70 + 94 * i + jitter(25),
          y = row[j] + jitter(19);
        next.push([x, y]);
        if (!i || !j) continue;
        const p = [prev[i - 1], prev[i], next[i], next[i - 1]],
          [left, right] = p;
        const r = rand(),
          green = index > 1;
        const tint =
          r < 0.095
            ? '#a0ac74'
            : r < 0.22
              ? '#c6c38c'
              : r < 0.36
                ? '#d8c58d'
                : r < 0.57
                  ? '#e5d3a8'
                  : r < 0.74
                    ? '#e8dbb0'
                    : r < 0.88
                      ? '#ddd1a2'
                      : green
                        ? '#aeb77a'
                        : '#d1ce96';
        poly(p, tint, '#81754ea0', 0.8);
        c.save();
        c.clip();
        const theta = Math.atan2(right[1] - left[1], right[0] - left[0]);
        const cx = p.reduce((s, v) => s + v[0], 0) / 4,
          cy = p.reduce((s, v) => s + v[1], 0) / 4;
        at(cx, cy, theta, () => {
          if (r < 0.095) {
            for (let a = -75; a < 80; a += 6)
              for (let b = -75; b < 80; b += 6) {
                if (rand() < 0.36) {
                  const x = a + jitter(3),
                    y = b + jitter(3),
                    f = 2 + rand() * 2.3;
                  if (x * x + y * y < 82 * 82) tree(x, y, f);
                }
              }
          } else if (r < 0.22) {
            for (let a = -84; a <= 84; a += 12)
              for (let b = -84; b <= 84; b += 10) {
                if (rand() > 0.16) {
                  let x = a + (b % 20 === 6 ? 4 : 0) + jitter(0.7),
                    y = b + jitter(0.8);
                  ring(x, y, 1.78, '#a4a26b', '#636841b3', 0.65);
                  ring(x + 0.7, y + 0.8, 0.71, '#64663c');
                }
              }
          } else if (r < 0.58) {
            c.rotate(choose([0, PI * 0.5, PI * 0.26, -PI * 0.23]));
            const step = 3 + rand() * 2.1;
            c.beginPath();
            for (let a = -98; a < 100; a += step) {
              c.moveTo(-95, a);
              c.lineTo(95, a + 0.8);
            }
            pen('#89632730', 0.5);
          } else if (r < 0.71) {
            for (let i = 0; i < 50; i++) {
              const x = jitter(69),
                y = jitter(68);
              line(
                [
                  [x - 1.6, y - 2],
                  [x, y],
                  [x + 2, y - 2.1]
                ],
                '#73774875',
                0.52
              );
            }
          }
          if (rand() < 0.52) {
            const u = jitter(12);
            line(
              [
                [-135, u],
                [130, u + 7]
              ],
              '#796c4990',
              0.74,
              [5, 1.2]
            );
          }
        });
        c.restore();
        if (index < 3 && rand() < 0.24) treeLine(p[0], p[3], 2.65);
        if (rand() < 0.15 && index < 3) treeLine(p[0], p[1], 2.25);
      }
      prev = next;
    }
  }
  parcels();
  // Fine sepia elevation contours laid down before the road and hydrographic plates.
  function heights() {
    const d = 5,
      W = 161,
      H = 101,
      vals = new Float32Array(W * H);
    for (let iy = 0; iy < H; iy++)
      for (let ix = 0; ix < W; ix++) {
        const x = ix * d,
          y = iy * d,
          u = x + index * 754,
          v = y - index * 108;
        const low =
          2.1 * sin(u * 0.018 + sin(v * 0.012)) +
          0.9 * sin(u * 0.033 + v * 0.015) +
          1.7 * cos(v * 0.028 + u * 0.009) +
          0.5 * sin(v * 0.038 - u * 0.026);
        const detail =
          0.15 * sin(u * 0.071 + v * 0.061) +
          0.095 * cos(u * 0.046 - v * 0.109) +
          0.045 * sin(u * 0.206) * sin(v * 0.193);
        vals[iy * W + ix] = coastal ? y * 0.031 + (low + detail) * 0.87 : 6.8 + low * 0.87 + detail;
      }
    for (let g = 0; g < 3; g++) {
      c.beginPath();
      for (let j = 0; j < H - 1; j++)
        for (let i = 0; i < W - 1; i++) {
          const p = j * W + i,
            a = vals[p],
            b = vals[p + 1],
            d0 = vals[p + W + 1],
            e = vals[p + W];
          const min = Math.ceil(Math.min(a, b, d0, e)),
            max = Math.max(a, b, d0, e),
            x = i * d,
            y = j * d;
          for (let l = min; l <= max; l++) {
            if (((l % 3) + 3) % 3 !== g) continue;
            let n = 0;
            function crossing(u, v) {
              if ((n++ & 1) === 0) c.moveTo(x + d * u, y + d * v);
              else c.lineTo(x + d * u, y + d * v);
            }
            if (a < l !== b < l) crossing((l - a) / (b - a), 0);
            if (b < l !== d0 < l) crossing(1, (l - b) / (d0 - b));
            if (d0 < l !== e < l) crossing((l - e) / (d0 - e), 1);
            if (e < l !== a < l) crossing(0, (l - a) / (e - a));
          }
        }
      pen(g ? '#a55e3275' : '#a05b3989', g ? 0.65 : 1.02);
    }
    for (let n = 0; n < 16; n++) {
      const x = 20 + rand() * 760,
        y = 28 + rand() * 450;
      ring(x, y, 1.1, '#755335de');
      text(
        (7 + floor(vals[Math.round(y / d) * W + Math.round(x / d)] * 2) + index * 3).toString(),
        x + 9,
        y - 2,
        10,
        -0.12,
        '#75482f',
        'italic',
        '#ead9ab93'
      );
    }
  }
  heights();
  function pathLane(p, thick = 3.8) {
    line(p, '#806546', thick + 1.5);
    line(p, '#eddfb5', thick);
    line(p, '#81684e80', 0.65, [3, 5]);
  }
  function building(x, y, rx, ry, rad) {
    at(x, y, rad, () => {
      const tone = choose(['#815f4e', '#795749', '#9e6650', '#776355', '#94644b']);
      rect(-rx + 2, -ry + 2, rx * 2, ry * 2, '#46382256');
      rect(-rx, -ry, 2 * rx, ry * 2, tone, '#44392c', 1.15);
      poly(
        [
          [-rx, -ry],
          [rx, -ry],
          [rx * 0.68, 0],
          [-rx * 0.68, 0]
        ],
        '#c184626e'
      );
      line(
        [
          [-rx, -ry],
          [-rx * 0.68, 0],
          [rx * 0.68, 0],
          [rx, -ry]
        ],
        '#e2c995ab',
        0.77
      );
      line(
        [
          [-rx, ry],
          [-rx * 0.68, 0],
          [rx * 0.68, 0],
          [rx, ry]
        ],
        '#44392cc4',
        0.79
      );
      if (rx > 8) rect(-rx * 0.6, -ry - 1.4, 3, 3, '#493c30');
    });
  }
  function hedgeLine(p, size = 5) {
    line(p, '#43492690', size * 2.8);
    line(p, '#323424bd', size * 0.95);
    for (let i = 1; i < p.length; i++) {
      treeLine(p[i - 1], p[i], size);
      const x = p[i - 1][0],
        y = p[i - 1][1],
        dx = p[i][0] - x,
        dy = p[i][1] - y;
      for (let j = 0; j < hypot(dx, dy) / 23; j++) {
        const f = rand();
        tree(x + f * dx + jitter(size), y + f * dy + jitter(size), size * (1 + rand() * 0.54));
      }
    }
  }
  function hedges(lines, size = 5) {
    for (const a of lines) hedgeLine(a, size);
  }
  function surf() {
    const base = index === 0 ? 150 : 80,
      shingle = index === 0 ? 324 : 153;
    const coast = i =>
      base + 5 * sin(i * 0.019) + 2.3 * cos(i * 0.078) + 1.25 * sin(i * 0.136) + jitter(0.85);
    const shore = Array.from({ length: 201 }, (_, i) => [i * 4, coast(i * 4)]);
    const dunes = shore.map(([x, y]) => [
      x,
      shingle + 8 * sin((x - 385) * 0.019) + 3.4 * cos(x * 0.058) + jitter(2)
    ]);
    const sea = shore.concat([
      [800, 0],
      [0, 0]
    ]);
    const shoreTop = dunes.concat([
      [800, 0],
      [0, 0]
    ]);
    poly(
      shoreTop,
      grad(0, base, 0, shingle - base, [
        [0, '#d4be8e'],
        [0.23, '#e4cd9e'],
        [0.74, '#ecd9a9'],
        [1, '#dfc890']
      ]),
      '#665b44',
      1.5
    );
    c.save();
    c.clip();
    for (let i = 0; i < (index === 0 ? 6900 : 3900); i++) {
      const x = rand() * 800,
        y = base - 10 + rand() * (shingle - base + 28);
      rect(x, y, 0.4 + rand() * 0.78, rand() * 1.15 + 0.3, '#674b278a');
    }
    for (let j = 0; j < 4; j++) {
      const a = shore.map(([x, y]) => [
        x,
        y + (8 + j * 7) * (index === 0 ? 1 : 0.6) + jitter(0.8) + sin(x * 0.04) * j
      ]);
      line(a, j === 0 ? '#9070428f' : '#8a69356b', 0.67, [2, 1 + j * 0.5]);
    }
    for (let j = 0; j < 3; j++) {
      const a = dunes.map(([x, y]) => [x, y - j * 4 - 3 + jitter(2) + 2 * cos(x * 0.03)]);
      line(a, '#925d30a1', 0.76, [1, 1 + j]);
    }
    for (let i = 0; i < 120; i++) {
      const [x, y] = dunes[floor(rand() * 199)];
      for (let j = 0; j < 6; j++)
        ring(x + jitter(15), y - 5 + jitter(10), rand() * 1.5 + 0.39, '#998358a1', '#614928aa', 0.5);
    }
    c.restore();
    poly(
      sea,
      grad(0, 0, 0, base, [
        [0, '#6a909b'],
        [0.54, '#87acaf'],
        [1, '#b5c7af']
      ])
    );
    c.save();
    c.clip();
    for (let j = 0; j < 27; j++) {
      const f = j / 8;
      const a = shore.map(([x, y]) => [
        x,
        y -
          3 -
          j * 4 -
          f * (3 * sin(x * 0.018) + 13 * sin(x * 0.012 + j * 0.023) + 2 * cos(x * 0.035 + j * 0.04))
      ]);
      if (j < 7 || j % 4 === 0)
        line(a, j < 5 ? '#fbf0d2b5' : '#345d6e91', j < 2 ? 1.35 : 0.75, j < 6 ? null : [4, 2.3]);
    }
    for (let i = 0; i < 420; i++) {
      const x = rand() * 800,
        y = rand() * base;
      line(
        [
          [x - 2, y + 1],
          [x, y + 0.2],
          [x + rand() * 9 + 3, y - 0.2]
        ],
        rand() < 0.65 ? '#f5efd74b' : '#2e4f5b45',
        0.3 + rand() * 0.67
      );
    }
    for (const [x, y] of [
      [61, 58],
      [121, 112],
      [214, 76],
      [283, 110],
      [360, 40],
      [482, 88],
      [620, 45],
      [707, 115],
      [761, 132]
    ]) {
      if (abs(x - 390) > 110 || (index === 0 && y > 89))
        text((floor(84 - y * 0.39) / 10).toFixed(1), x, y, 11, -0.23, '#345460', 'italic', null);
    }
    c.restore();
    line(shore, '#335f68', 1.57);
    for (let i = 0; i < 200; i++) {
      const [x, y] = dunes[i],
        dd = 4 + rand() * 7;
      line(
        [
          [x, y],
          [x + sin(i * 0.09) * 2.3, y + dd],
          [x + sin(i * 0.09) * 2.3 + cos(i * 7) * 2, y + dd * 0.99]
        ],
        '#74572bce',
        0.8
      );
    }
    text('L A    M A N C H E', 387, index === 0 ? 68 : 44, 19, 0, '#2f4b53', 'normal', '#b9cdbe69');
  }
  // Hachures trace the escarpment. The shallow valley in the second sheet
  // bends the contours inland on each side of the exit road.
  function scarp(data) {
    const ridge = data.map(([x, y, nx, ny]) => [x + nx * 7.8, y + ny * 7.8]);
    const foot = data.map(([x, y]) => [x, y]);
    poly(foot.concat(ridge.slice().reverse()), '#cfaa7adb');
    line(foot, '#795132a1', 1.01, [3, 1]);
    line(ridge, '#5d3927de', 1.38);
    for (let i = 0; i < data.length; i++) {
      const [x, y, nx, ny] = data[i],
        dx = cos(0.11 * i) * 3,
        dy = sin(0.17 * i) * 3;
      const l = 1.1 + rand() * 3.9 - (i % 2) * 1.3,
        topX = x + nx * 7.8,
        topY = y + ny * 7.8;
      const baseX = x + nx * l + dx,
        baseY = y + ny * l + dy;
      poly(
        [
          [topX + ny * 0.18, topY - nx * 0.18],
          [baseX, baseY],
          [topX - ny * 0.18, topY + nx * 0.18]
        ],
        '#764829df'
      );
      if (rand() < 0.64)
        line(
          [
            [x + dx, y + dy],
            [x + nx * (l - 0.59) + dx, y + ny * (l - 0.59) + dy]
          ],
          '#95623cbe',
          0.86
        );
      if (rand() < 0.3) tree(x + nx * 9, y + ny * 9, 2 + rand() * 2.5);
    }
  }
  function roadways(paths) {
    for (const [margin, k] of [
      [2.2, '#604630'],
      [0.1, '#fbebbd'],
      [-3.1, '#d8966b']
    ])
      for (const [p, w] of paths) line(p, k, w + margin);
    for (const [p, w] of paths) if (w > 10) line(p, '#8e5d457b', 0.9, [5, 5]);
  }
  function homes(list) {
    for (const arg of list) building(...arg);
  }
  function farmhouse(x, y, r) {
    at(x, y, r, () => {
      rect(-22, -21, 42, 42, '#e1d0a7', '#4b4a3385', 0.85);
      building(-5, -13, 12, 4.5, 0);
      building(13, 6, 8, 4.7, PI / 2);
      building(-10, 13, 7, 4.1, 0);
      tree(-20, 3, 4.7);
      tree(-19, 14, 3.7);
    });
  }
  if (coastal) surf();
  if (index === 0) {
    const bluffs = Array.from({ length: 230 }, (_, i) => {
      const x = i * 3.5,
        y = 394 + 6 * cos(x * 0.03) - 12 * sin((x - 36) * 0.018) + 4 * sin(x * 0.08) + 2 * cos(x * 0.11);
      return [x, y, -1.62 * sin(x * 0.048), 5.4 + 1.4 * sin(x * 0.04)];
    });
    scarp(bluffs);
    pathLane(
      [
        [-5, 361],
        [104, 370],
        [216, 365],
        [383, 351],
        [493, 359],
        [573, 355],
        [746, 368],
        [812, 366]
      ],
      6
    );
    for (const [x, y, t] of [
      [76, 355, 0.02],
      [100, 357, 0.09],
      [129, 359, 0.1],
      [548, 345, -0.15],
      [671, 350, 0.08],
      [710, 354, 0.12]
    ])
      building(x, y, 9, 5.1, t);
    for (let i = 0; i < 16; i++) {
      let x = rand() * 800,
        y = 338 + 9 * sin((x - 395) * 0.016) + 14 * rand();
      for (let i = 0; i < 4; i++) {
        let u = x + jitter(10),
          v = y + jitter(3),
          r = 2.3 + rand() * 1.91;
        if (u < 63 || (u > 145 && u < 530) || (u > 575 && u < 650) || u > 730) tree(u, v, r);
      }
    }
    // Surf cuts and wind-drifted sand.
    for (let i = 0; i < 19; i++) {
      const x = i * 45 + jitter(27),
        y = 170 + rand() * 103;
      for (let j = 0; j < 5; j++) {
        const p = Array.from({ length: 15 }, (_, k) => [
          x + k * 4 + j,
          y + 2 * j + 5 * sin(k * 0.22 + j * 0.14 + i) + jitter(0.5)
        ]);
        line(p, '#a269313c', 0.86);
      }
    }
    text('G a l e t s', 283, 292, 17, -0.069);
    text('F a l a i s e s', 160, 455, 18, 0.08);
  }
  if (index === 1) {
    const left = Array.from({ length: 167 }, (_, i) => {
      const f = i / 167,
        t = f * 1.55,
        u = 406 * sin(t),
        v = 136 * (1 - cos(t));
      return [u - 10 + 7 * sin(f * 31), 223 + v + 7 * cos(f * 30), -5 * sin(t), 6.35 * cos(t)];
    });
    const right = Array.from({ length: 132 }, (_, i) => {
      const f = i / 131,
        t = f * 1.6;
      return [
        815 - 374 * sin(t) + sin(37 * f) * 6,
        195 + 73 * (1 - cos(t)) + sin(41 * f) * 4,
        4 * sin(t),
        4.1 * cos(t)
      ];
    });
    scarp(left);
    scarp(right);
    hedges(
      [
        [
          [324, 503],
          [362, 443],
          [391, 374],
          [398, 348]
        ],
        [
          [450, 262],
          [505, 315],
          [591, 325],
          [642, 306],
          [775, 313],
          [809, 302]
        ],
        [
          [548, 377],
          [601, 356],
          [753, 366],
          [803, 328]
        ],
        [
          [443, 384],
          [376, 417],
          [286, 402],
          [261, 438],
          [284, 510]
        ]
      ],
      4.05
    );
    roadways([
      [
        [
          [-5, 179],
          [121, 184],
          [198, 174],
          [249, 154],
          [278, 151],
          [357, 167],
          [455, 171],
          [571, 178],
          [788, 175],
          [806, 162]
        ],
        7
      ],
      [
        [
          [235, 145],
          [264, 162],
          [280, 181],
          [293, 197],
          [312, 212],
          [339, 216],
          [361, 229],
          [375, 250],
          [394, 272],
          [410, 310],
          [428, 329],
          [447, 339],
          [471, 344],
          [513, 359],
          [550, 380],
          [576, 401],
          [599, 433],
          [681, 504]
        ],
        12
      ],
      [
        [
          [406, 304],
          [435, 365],
          [448, 403],
          [441, 465],
          [421, 507]
        ],
        7.5
      ]
    ]);
    homes([
      [53, 194, 12, 6, 0.07],
      [87, 201, 8, 5, 0.03],
      [124, 200, 9, 6, 0.2],
      [157, 195, 7, 6, -0.2],
      [201, 189, 10, 5, -0.3],
      [242, 196, 12, 7, 0.3],
      [272, 217, 9, 4, 0.49],
      [410, 193, 14, 6, 0.06],
      [439, 192, 9, 5, 0.12],
      [617, 193, 9, 6, 0.04],
      [693, 192, 12, 4, -0.04],
      [748, 193, 9, 7, 0.07],
      [487, 370, 9, 6, 0.24],
      [504, 378, 7, 6, 0.42],
      [509, 402, 7, 5, -0.26],
      [522, 342, 9, 6, 0.17],
      [541, 354, 8, 7, 0.6],
      [552, 420, 14, 5, -0.32],
      [616, 410, 7, 6, 0.66],
      [624, 431, 7, 6, 0.63]
    ]);
    at(375, 250, -0.57, () => {
      rect(-35, -3.8, 68, 7.6, '#93856b', '#413d33', 1.3);
      for (let x = -34; x < 33; x += 6)
        line(
          [
            [x, -3],
            [x, 3]
          ],
          ink,
          0.68
        );
    });
    text('F a l a i s e s', 160, 311, 17, 0.12);
    text('Vierville', 667, 406, 18, 0.14);
  }
  if (index === 2) {
    const village = [
      [94, 68],
      [166, 45],
      [302, 52],
      [399, 97],
      [384, 153],
      [301, 204],
      [214, 204],
      [130, 166]
    ];
    poly(village, '#e6d1a5de', '#a17b4cbf', 1.28);
    // Orchard enclosed by a gate and an avenue of trees.
    at(430, 258, -0.3, () => {
      rect(-76, -59, 150, 119, '#bdbe80', '#706c46', 1.07);
      for (let y = -46; y <= 51; y += 15)
        for (let x = -64; x < 69; x += 14)
          if (abs(x) > 7 && rand() > 0.06) tree(x + jitter(1.2), y + jitter(1.2), 3.9 + rand() * 0.78);
      for (const a of [-1, 1]) treeLine([a * 75, -60], [a * 75, 60], 3.95);
    });
    hedges(
      [
        [
          [46, 203],
          [124, 186],
          [216, 223],
          [333, 219],
          [380, 210]
        ],
        [
          [326, 220],
          [366, 345],
          [501, 316]
        ],
        [
          [292, 199],
          [295, 277],
          [130, 326],
          [88, 314]
        ],
        [
          [518, 267],
          [599, 236],
          [643, 293],
          [575, 328]
        ],
        [
          [499, 321],
          [430, 390],
          [468, 438],
          [483, 506]
        ],
        [
          [486, 421],
          [572, 465],
          [687, 423],
          [727, 512]
        ],
        [
          [518, 158],
          [570, 128],
          [650, 161],
          [603, 243]
        ],
        [
          [129, 322],
          [152, 433],
          [236, 421],
          [295, 465]
        ]
      ],
      3.91
    );
    roadways([
      [
        [
          [-5, 102],
          [98, 112],
          [179, 126],
          [255, 130],
          [307, 128],
          [398, 108],
          [445, 91],
          [555, 77],
          [637, 39],
          [729, 16],
          [779, -4]
        ],
        10
      ],
      [
        [
          [305, -2],
          [295, 49],
          [255, 130],
          [257, 173],
          [291, 212],
          [325, 309],
          [339, 356],
          [349, 427],
          [377, 510]
        ],
        9
      ],
      [
        [
          [103, 69],
          [172, 53],
          [295, 49],
          [358, 78],
          [398, 108],
          [381, 152],
          [292, 192],
          [257, 173],
          [183, 177],
          [123, 149],
          [103, 69]
        ],
        6
      ]
    ]);
    pathLane(
      [
        [307, 128],
        [351, 169],
        [411, 199],
        [430, 258],
        [447, 317],
        [499, 352],
        [552, 383]
      ],
      5.5
    );
    pathLane(
      [
        [502, 354],
        [440, 356],
        [397, 340],
        [339, 356]
      ],
      3.2
    );
    pathLane(
      [
        [585, 389],
        [634, 374],
        [684, 335],
        [744, 315],
        [806, 314]
      ],
      4.6
    );
    homes([
      [129, 88, 11, 6, -0.14],
      [151, 78, 6, 4, -0.13],
      [156, 98, 9, 6, 0.17],
      [184, 83, 9, 6, 1.24],
      [222, 71, 14, 5, -0.04],
      [246, 71, 7, 5, -0.2],
      [242, 94, 7, 6, 0.2],
      [213, 111, 11, 5, 0.04],
      [301, 79, 9, 5, 0.3],
      [322, 94, 10, 6, 0.28],
      [344, 98, 6, 4, 0.51],
      [307, 110, 8, 4, -0.11],
      [396, 138, 9, 5, -1.14],
      [350, 152, 12, 6, -0.64],
      [323, 164, 7, 5, -0.56],
      [317, 144, 6, 5, -0.07],
      [286, 147, 12, 6, -0.01],
      [229, 153, 8, 6, 0.07],
      [211, 159, 6, 5, -0.03],
      [163, 148, 9, 6, 0.09],
      [173, 188, 9, 5, 0.37],
      [212, 192, 10, 5, -0.04],
      [270, 217, 9, 5, 0.91]
    ]);
    at(550, 386, -0.26, () => {
      rect(-59, -47, 128, 94, '#c5bd87', '#5e513d', 2.15);
      rect(-44, -28, 87, 55, '#ecdbb6', '#76543d', 0.82);
      building(42, 1, 29, 9, PI / 2);
      building(26, -25, 17, 6, 0);
      building(26, 25, 17, 6, 0);
      building(-40, -22, 16, 6, PI / 2);
      building(-40, 22, 16, 6, PI / 2);
      for (const f of [-1, 1]) for (const t of [-1, 1]) ring(f * 45, t * 25, 5.7, '#89604b', ink, 1.24);
    });
    farmhouse(689, 395, 0.12);
    text('V I E R V I L L E', 185, 36, 17, -0.041, ink, 'normal');
    text('Verger', 467, 183, 17, -0.23);
    text('Vaumicel', 596, 463, 18, -0.24);
  }
  if (index === 3) {
    const p1 = [
      [-8, 182],
      [43, 157],
      [119, 140],
      [178, 119],
      [210, 120],
      [270, 130],
      [304, 153],
      [322, 204],
      [329, 255],
      [360, 300],
      [370, 340],
      [357, 419],
      [392, 472],
      [419, 504]
    ];
    const p2 = [
      [210, 120],
      [266, 95],
      [297, 92],
      [348, 104],
      [409, 146],
      [464, 158],
      [531, 159],
      [560, 172],
      [590, 195],
      [600, 220],
      [625, 250],
      [690, 269],
      [733, 273],
      [812, 258]
    ];
    const p3 = [
      [113, -7],
      [126, 46],
      [171, 65],
      [210, 120],
      [208, 163],
      [189, 232],
      [130, 259],
      [84, 326],
      [57, 410],
      [40, 503]
    ];
    const edges = [
      p1.map(([x, y], i) => [x - (i >= 7 ? 16 : 0), y + (i < 6 ? 12 : 3)]),
      p2.map(([x, y]) => [x + 6, y - 14]),
      p3.map(([x, y]) => [x - 15, y - 2])
    ];
    hedges(edges, 4.68);
    hedges(
      [
        [
          [40, 150],
          [32, 42],
          [112, 22]
        ],
        [
          [209, 185],
          [286, 203],
          [304, 245],
          [202, 302],
          [138, 275]
        ],
        [
          [133, 270],
          [116, 317],
          [197, 427],
          [258, 412],
          [334, 428]
        ],
        [
          [208, 299],
          [265, 412],
          [245, 501]
        ],
        [
          [296, 135],
          [347, 190],
          [409, 159],
          [465, 187],
          [542, 187],
          [591, 236],
          [533, 312],
          [446, 335],
          [378, 327]
        ],
        [
          [296, -2],
          [326, 83],
          [381, 42],
          [446, 31],
          [487, 80],
          [462, 144]
        ],
        [
          [555, -3],
          [549, 84],
          [603, 112],
          [553, 151]
        ],
        [
          [450, 176],
          [464, 235],
          [531, 311],
          [490, 409],
          [482, 507]
        ],
        [
          [338, 219],
          [424, 257],
          [477, 247]
        ],
        [
          [599, 237],
          [611, 331],
          [652, 397],
          [629, 476],
          [635, 502]
        ],
        [
          [611, 335],
          [696, 306],
          [722, 284]
        ],
        [
          [618, 217],
          [707, 183],
          [802, 200]
        ],
        [
          [712, 188],
          [693, 101],
          [770, 84],
          [803, 94]
        ],
        [
          [400, 438],
          [480, 413],
          [579, 375],
          [650, 391]
        ]
      ],
      4.68
    );
    roadways([
      [p1, 10],
      [p2, 9],
      [p3, 6.5]
    ]);
    farmhouse(244, 53, -0.28);
    farmhouse(665, 215, 0.13);
    farmhouse(257, 361, 0.03);
    text('Couvains', 472, 305, 19, -0.12);
    text('Les Prés', 715, 404, 17, 0.19);
  }
  if (index === 4) {
    const p = [
      [-6, 38],
      [77, 83],
      [177, 130],
      [239, 161],
      [327, 207],
      [343, 214]
    ];
    const bank = [
      [236, 385],
      [287, 356],
      [314, 306],
      [362, 252],
      [393, 202],
      [464, 154],
      [472, 129]
    ];
    const field = [
      [359, 252],
      [401, 181],
      [478, 215],
      [542, 241],
      [619, 270],
      [687, 301],
      [618, 403],
      [535, 464],
      [449, 442],
      [387, 416],
      [289, 359]
    ];
    poly(field, '#d7ce8dec', '#6b663b', 1.4);
    c.save();
    c.clip();
    for (let i = 0; i < 160; i++) {
      const x = 310 + rand() * 355,
        y = 208 + rand() * 235;
      line(
        [
          [x - 1, y - 2],
          [x, y],
          [x + 2, y - 3]
        ],
        '#716d39a8',
        0.78
      );
    }
    c.restore();
    hedges(
      [
        [
          [5, 53],
          [163, 136],
          [236, 175],
          [304, 209],
          [347, 237]
        ],
        [
          [269, 160],
          [306, 109],
          [336, 35],
          [365, -3]
        ],
        [
          [166, 103],
          [203, 37],
          [226, -6]
        ],
        [
          [107, 114],
          [90, 187],
          [64, 220],
          [11, 225]
        ],
        [
          [85, 188],
          [157, 206],
          [239, 258],
          [286, 328]
        ],
        [
          [65, 224],
          [112, 287],
          [198, 323],
          [261, 363]
        ],
        [
          [108, 286],
          [29, 412],
          [-6, 414]
        ],
        [
          [26, 408],
          [152, 458],
          [230, 387],
          [313, 420],
          [333, 507]
        ],
        [
          [331, 37],
          [450, 76],
          [535, 110],
          [567, 65],
          [609, -4]
        ],
        [
          [456, 140],
          [566, 197],
          [648, 151],
          [718, 95],
          [801, 117]
        ],
        [
          [391, 206],
          [484, 219],
          [569, 266],
          [607, 279],
          [688, 301],
          [737, 234],
          [803, 224]
        ],
        [
          [603, 274],
          [691, 176],
          [648, 151]
        ],
        [
          [291, 358],
          [390, 415],
          [529, 471],
          [614, 410],
          [690, 305],
          [738, 344],
          [807, 353]
        ],
        [
          [559, 457],
          [579, 504]
        ],
        [
          [620, 418],
          [745, 462],
          [767, 505]
        ]
      ],
      5.5
    );
    line(bank, '#674426a0', 24);
    line(bank, '#9849317e', 20, [1.5, 3.5]);
    hedgeLine(bank, 7.3);
    roadways([[p, 8.8]]);
    pathLane([
      [57, 506],
      [219, 382],
      [294, 415],
      [336, 470],
      [406, 508]
    ]);
    pathLane([
      [550, 111],
      [632, 140],
      [719, 83],
      [781, 96],
      [808, 99]
    ]);
    farmhouse(159, 54, 0.38);
    farmhouse(71, 338, 0.46);
    farmhouse(704, 412, 0.49);
    text('Talus', 290, 275, 18, -0.81);
    text('Pâture', 488, 324, 19, 0.4);
  }
  if (index === 5) {
    // Six separate banks, in sequence along an S-shaped route.
    const banks = [
      [
        [126, 204],
        [138, 166],
        [164, 102],
        [192, 55],
        [208, -3]
      ],
      [
        [271, 245],
        [295, 206],
        [323, 162],
        [336, 127],
        [362, 89],
        [393, -3]
      ],
      [
        [491, 307],
        [506, 250],
        [536, 198],
        [553, 127],
        [573, 44],
        [589, -3]
      ],
      [
        [540, 267],
        [571, 279],
        [615, 294],
        [674, 304],
        [744, 328],
        [806, 328]
      ],
      [
        [499, 289],
        [490, 335],
        [480, 375],
        [473, 443],
        [446, 506]
      ],
      [
        [287, 258],
        [271, 312],
        [259, 402],
        [267, 445],
        [236, 507]
      ]
    ];
    hedges(
      [
        [
          [-3, 172],
          [77, 194],
          [126, 204],
          [271, 245],
          [384, 263],
          [488, 306]
        ],
        [
          [273, 247],
          [284, 259],
          [417, 283],
          [490, 308]
        ],
        [
          [-6, 289],
          [47, 299],
          [129, 326],
          [182, 312],
          [268, 327]
        ],
        [
          [79, 190],
          [61, 293],
          [23, 343],
          [-5, 346]
        ],
        [
          [-3, 417],
          [57, 410],
          [133, 434],
          [180, 508]
        ],
        [
          [71, 414],
          [101, 322]
        ],
        [
          [189, 55],
          [277, 86],
          [341, 99]
        ],
        [
          [348, 106],
          [469, 112],
          [555, 126]
        ],
        [
          [567, 93],
          [689, 115],
          [743, 143],
          [813, 121]
        ],
        [
          [691, 113],
          [668, 207],
          [733, 251],
          [783, 251],
          [811, 265]
        ],
        [
          [676, 305],
          [636, 414],
          [692, 440],
          [804, 426]
        ],
        [
          [637, 415],
          [592, 456],
          [551, 503]
        ],
        [
          [484, 433],
          [364, 447],
          [266, 432]
        ]
      ],
      3.4
    );
    for (const p of banks) {
      line(p, '#56422c9e', 19);
      hedgeLine(p, 6.6);
    }
    pathLane(
      [
        [-4, 187],
        [80, 202],
        [134, 219],
        [277, 255],
        [381, 271],
        [484, 319]
      ],
      4.8
    );
    pathLane(
      [
        [803, 154],
        [703, 128],
        [666, 212],
        [685, 289],
        [668, 364],
        [648, 404],
        [678, 431],
        [773, 504]
      ],
      4.65
    );
    farmhouse(117, 259, 0.28);
    text('Martinville', 110, 368, 18, 0.15);
    text('C r ê t e', 390, 384, 19, 0.035);
  }
  // Schematic grid subdivisions, printed registration, local scale and a magnetic needle.
  for (let x = 0; x <= 800; x += 80)
    line(
      [
        [x, 0],
        [x, 500]
      ],
      '#40585b78',
      0.75
    );
  for (let y = 10; y <= 490; y += 80)
    line(
      [
        [0, y],
        [800, y]
      ],
      '#40585b78',
      0.75
    );
  for (let x = 80; x < 800; x += 80)
    for (let y = 90; y < 490; y += 80) {
      line(
        [
          [x - 4, y],
          [x + 4, y]
        ],
        '#354345bb',
        1.05
      );
      line(
        [
          [x, y - 4],
          [x, y + 4]
        ],
        '#354345bb',
        1.05
      );
    }
  rect(9, 9, 782, 482, null, '#453d30', 1.1);
  rect(12, 12, 776, 476, null, '#433d316e', 0.6);
  for (let x = 80; x < 800; x += 80) {
    const label = (23 + index + x / 80).toString();
    text(label, x, 21, 11, 0, '#433d31', 'bold', '#efe0b893');
    text(label, x, 480, 11, 0, '#433d31', 'bold', '#efe0b893');
  }
  for (let y = 90; y < 488; y += 80) {
    const label = (63 + index - (y - 10) / 80).toString();
    for (const x of [24, 776]) text(label, x, y, 11, 0, '#433d31', 'bold', '#efe0b893');
  }
  at(741, 59, index === 5 ? PI / 2 : 0, () => {
    ring(0, 0, 32, '#f2e5bfdb', ink, 1.1);
    ring(0, 0, 29.7, null, ink, 0.64);
    ring(0, 0, 23.1, null, ink, 0.9);
    for (let j = 0; j < 32; j++) {
      let a = (j * tau) / 32,
        r = j % 4 ? 27 : 24;
      line(
        [
          [r * cos(a), r * sin(a)],
          [30 * cos(a), 30 * sin(a)]
        ],
        ink,
        0.76
      );
    }
    for (let j = 0; j < 8; j++)
      at(0, 0, (j * tau) / 8, () => {
        const len = j % 2 ? 13.6 : j % 4 ? 22 : 26,
          w = j % 2 ? 2.5 : 4.1;
        poly(
          [
            [0, -len],
            [w, 0],
            [0, 0]
          ],
          j === 0 ? '#973f2b' : ink,
          ink,
          0.62
        );
        poly(
          [
            [0, -len],
            [-w, 0],
            [0, 0]
          ],
          white,
          ink,
          0.62
        );
      });
    ring(0, 0, 3.5, ink, white, 0.75);
    text('N', 0, -34, 14, index === 5 ? -PI / 2 : 0, ink, 'bold', white);
  });
  // Paper seams and uneven ink density. This layer never changes the world or combat seed.
  function crease(length, depth) {
    rect(
      -24,
      0,
      47,
      length,
      grad(-24, 0, 47, 0, [
        [0, '#60392300'],
        [0.46, '#55341e16'],
        [0.497, '#54362038'],
        [0.52, '#fff6db79'],
        [0.6, '#fff4d828'],
        [1, '#fffce500']
      ])
    );
    line(
      [
        [0, 0],
        [0, length]
      ],
      '#66542e4b',
      0.67,
      [3, 2]
    );
    for (let i = 0; i < depth; i++)
      rect(jitter(1), rand() * length, 0.3 + rand(), 0.7 + rand() * 5, '#fff9d7a6');
  }
  at(274, 0, 0.003, () => crease(500, 35));
  at(539, 0, -0.005, () => crease(500, 35));
  at(800, 246, PI / 2 - 0.004, () => crease(800, 66));
  const shade = c.createRadialGradient(400, 250, 155, 400, 250, 460);
  shade.addColorStop(0, '#58370a00');
  shade.addColorStop(0.77, '#6d47180e');
  shade.addColorStop(1, '#50240746');
  rect(0, 0, 800, 500, shade);
  // Two scales of dry ink grain.
  c.save();
  c.globalCompositeOperation = 'overlay';
  for (const n of [105, 440]) {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = n;
    const brush = sheet.getContext('2d'),
      pix = brush.createImageData(n, n),
      a = pix.data;
    for (let j = 0; j < a.length; j += 4) {
      const v = rand() * 255;
      a[j] = a[j + 1] = a[j + 2] = v;
      a[j + 3] = n < 200 ? 26 : 52;
    }
    brush.putImageData(pix, 0, 0);
    const size = n < 200 ? 905 : 329;
    for (let y = 0; y < 500; y += size)
      for (let x = 0; x < 800; x += size) c.drawImage(sheet, x, y, size, size);
  }
  c.restore();
  for (let i = 0; i < 2600; i++) {
    const x = rand() * 800,
      y = rand() * 500;
    rect(x, y, rand() * 0.97, rand() * 1.4, rand() > 0.5 ? '#2d29163f' : '#ffffdb66');
  }
  c.restore();
}
