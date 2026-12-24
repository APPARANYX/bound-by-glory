#!/usr/bin/env node
// The desert's dust, and the rest of the effects' layer `x`, in the Defold tick: a before/after census for a slice that
// moves the dust to the graphics card (climate.js `air`'s drifting sand puffs, #905 GPU dust). Bundle in Node, the
// game's own request and effects view (as payload-budget-test.cjs and fxj-census.cjs), so on a later head it measures
// that head's packet. The dust is one 36-vertex radial-gradient square (16 m) per 32 x 16 m cell of the window, so its
// bytes follow the window's area: the view matters as much as the map.
//
//   node fxx-census.cjs                          every cell below, 200 ticks, as a table
//   node fxx-census.cjs --json before.json       also write it (run on the head before the slice, and after)
//   node fxx-census.cjs --compare before.json after.json    the change per cell, and the gate's three numbers
//   node fxx-census.cjs --only desert            cells whose label contains the text
//
// Cells: desert at the payload budget's desktop view (1440x900, 75 m reach) and at a phone's (390x844, 45 m, following the
// man); desert at reach 20, 45, 75, 110 and 150 m (the window curve); controls: desert in rain and in winter (no dust is
// drawn wet or in snow), metropolitan, meeting and trench@250 (their `x` is birds and the like, not dust).
// Per cell: `x` KB and vertices, the dust's own vertices (the dust colour) and puffs (36 vertices each), `j`, every other
// part of `fx` by name (so a descriptor a slice adds shows up), and the whole tick.
const fs = require('node:fs');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const C = require('./fxj-census.cjs');

const args = process.argv.slice(2);
const arg = n => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : null);
const TICKS = Number(arg('ticks') || 200);
const DUST = [1, 0.875, 0.678]; // #ffdfad
const VERTS_PER_PUFF = 36;
const kb = n => n / 1024;
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);

const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const base = {
  ...require('./export.cjs').labOptions(),
  seed: 7,
  squads: 3,
  enemySquads: 3,
  perSquad: 8,
  destruction: true,
  trueFlight: true
};
// A census peeks at the layer: it must not use keepSame (the bundle would send a marker, fx.sm.x = 1, for a layer equal to the
// last one and this script would read that as an empty layer; Sol's review of #1113). phoneView and these drop it.
const pct = (after, before) => {
  const d = 100 * (1 - after / before);
  return `${Math.abs(d).toFixed(1)}% ${d >= 0 ? 'lower' : 'higher'}`;
};
const noKeep = v => {
  const w = { ...v };
  delete w.keepSame;
  return w;
};
const phone = (cx, cz) => C.phoneView(cx, cz);
const DESKTOP = noKeep(C.VIEW);
const reachView = r => noKeep({ ...C.VIEW, reach: r });

// [label, scenario, start tick, scenery, view]: view is 'desktop', 'phone' or a reach in metres.
const CELLS = [
  ['desert, desktop view (75 m)', 'desert', 0, null, 'desktop'],
  ['desert, phone view (45 m)', 'desert', 0, null, 'phone'],
  ['desert, reach 20 m', 'desert', 0, null, 20],
  ['desert, reach 45 m', 'desert', 0, null, 45],
  ['desert, reach 75 m', 'desert', 0, null, 75],
  ['desert, reach 110 m', 'desert', 0, null, 110],
  ['desert, reach 150 m', 'desert', 0, null, 150],
  ['desert in rain (control)', 'desert', 0, { weather: 'rain' }, 'desktop'],
  ['desert in winter (control)', 'desert', 0, { season: 'winter' }, 'desktop'],
  ['metropolitan (control)', 'metropolitan', 0, null, 'desktop'],
  ['meeting (control)', 'meeting', 0, null, 'desktop'],
  ['trench@250 (control)', 'trench', 250, null, 'desktop']
];

function cell([label, scenario, start, scenery, view]) {
  const opts = { ...base, scenario, ...(scenery ? { scenery } : {}) };
  const tick = vm.runInThisContext(bundle(opts, { sheets, atlases }))('{}');
  for (let i = 0; i < start; i++) tick(JSON.stringify({ pl: { now: i * 100 }, views: 0 }));
  const x = [],
    xv = [],
    dustV = [],
    j = [],
    total = [];
  const parts = {};
  let cam = [C.VIEW.cx, C.VIEW.cz];
  for (let i = 0; i < TICKS; i++) {
    const v = view === 'phone' ? phone(cam[0], cam[1]) : typeof view === 'number' ? reachView(view) : DESKTOP;
    const text = tick(
      JSON.stringify({
        pl: {
          now: (start + i) * 100,
          ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}),
          mz: i > 5 && i % 40 < 25 ? 1 : 0,
          turn: i % 17 === 0 ? 0.3 : 0,
          firing: i % 30 < 4
        },
        ...C.REQUEST,
        fog: view === 'phone' ? 55 : 110,
        view: v
      })
    );
    const f = JSON.parse(text);
    if (view === 'phone' && f.player > 0 && f.men[f.player - 1])
      cam = [f.men[f.player - 1][0], f.men[f.player - 1][1]];
    if (f.fx && f.fx.sm && (f.fx.sm.x || f.fx.sm.j))
      throw new Error('a keepSame marker for x or j: the census would read it as an empty layer');
    if (i === 0) continue; // the first answer carries the map's setup
    const layer = k => (f.fx && f.fx[k]) || [];
    x.push(kb(JSON.stringify(layer('x')).length));
    xv.push(C.vertices(layer('x')));
    let d = 0;
    for (const rec of layer('x'))
      if (rec[0] === 4)
        for (let n = 1; n + 5 < rec.length; n += 6)
          if (DUST.every((c, q) => Math.abs(rec[n + 2 + q] - c) < 0.0011)) d++;
    dustV.push(d);
    j.push(kb(JSON.stringify(layer('j')).length));
    total.push(kb(text.length));
    for (const [k, val] of Object.entries(f.fx || {}))
      parts[k] = (parts[k] || 0) + kb(JSON.stringify(val).length);
  }
  const n = total.length;
  for (const k of Object.keys(parts)) parts[k] /= n;
  const other = Object.entries(parts).filter(([k]) => !['x', 'j'].includes(k) && parts[k] >= 0.05);
  return {
    label,
    ticks: n,
    xKB: mean(x),
    xVertices: mean(xv),
    dustVertices: mean(dustV),
    dustPuffs: mean(dustV) / VERTS_PER_PUFF,
    jKB: mean(j),
    otherFx: Object.fromEntries(other.map(([k, v]) => [k, +v.toFixed(2)])),
    totalKB: mean(total),
    maxKB: Math.max(...total)
  };
}

function table(rows) {
  const out = [
    '| cell | `x` KB / tick | dust vertices | dust puffs | `j` KB | other fx parts | whole tick KB | `x` share |',
    '| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: |'
  ];
  for (const r of rows)
    out.push(
      `| ${r.label} | ${r.xKB.toFixed(2)} | ${r.dustVertices.toFixed(0)} | ${r.dustPuffs.toFixed(0)} | ${r.jKB.toFixed(2)} | ${
        Object.entries(r.otherFx)
          .map(([k, v]) => k + ' ' + v)
          .join(', ') || '-'
      } | ${r.totalKB.toFixed(1)} | ${((100 * r.xKB) / r.totalKB).toFixed(0)}% |`
    );
  return out.join('\n');
}

if (arg('compare')) {
  const [a, b] = [args[args.indexOf('--compare') + 1], args[args.indexOf('--compare') + 2]].map(
    f => JSON.parse(fs.readFileSync(f, 'utf8')).rows
  );
  const out = [
    '| cell | `x` before | `x` after | `x` change | other fx parts after | whole tick before | after | tick change |',
    '| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |'
  ];
  for (const r of a) {
    const q = b.find(s => s.label === r.label);
    if (!q) continue;
    const pct = (u, v) => (u ? ((100 * (v - u)) / u).toFixed(1) + '%' : '-');
    out.push(
      `| ${r.label} | ${r.xKB.toFixed(2)} | ${q.xKB.toFixed(2)} | ${pct(r.xKB, q.xKB)} | ${
        Object.entries(q.otherFx)
          .map(([k, v]) => k + ' ' + v)
          .join(', ') || '-'
      } | ${r.totalKB.toFixed(1)} | ${q.totalKB.toFixed(1)} | ${pct(r.totalKB, q.totalKB)} |`
    );
  }
  console.log(out.join('\n'));
  const d0 = a.find(r => r.label.startsWith('desert, desktop')),
    d1 = b.find(r => r.label.startsWith('desert, desktop'));
  const p0 = a.find(r => r.label.startsWith('desert, phone')),
    p1 = b.find(r => r.label.startsWith('desert, phone'));
  console.log(
    `\ndesert desktop: ${d0.xKB.toFixed(1)} -> ${d1.xKB.toFixed(1)} KB of \`x\`, dust vertices ${d0.dustVertices.toFixed(0)} -> ${d1.dustVertices.toFixed(0)}, whole tick ${d0.totalKB.toFixed(1)} -> ${d1.totalKB.toFixed(1)} KB (${pct(d1.totalKB, d0.totalKB)})\ndesert phone:   ${p0.xKB.toFixed(1)} -> ${p1.xKB.toFixed(1)} KB, whole tick ${p0.totalKB.toFixed(1)} -> ${p1.totalKB.toFixed(1)} KB (${pct(p1.totalKB, p0.totalKB)})`
  );
  const controls = a.filter(r => r.label.includes('control'));
  const moved = controls.filter(
    r => Math.abs(b.find(s => s.label === r.label).totalKB - r.totalKB) > 0.05 * r.totalKB
  );
  console.log(
    moved.length
      ? `CONTROLS THAT MOVED over 5%: ${moved.map(r => r.label).join(', ')}`
      : 'controls (rain, winter, metropolitan, meeting, trench) within 5% of before'
  );
} else {
  const rows = CELLS.filter(c => !arg('only') || c[0].includes(arg('only'))).map(c => {
    const r = cell(c);
    console.error(`${r.label}: ${r.xKB.toFixed(1)} KB`);
    return r;
  });
  console.log(
    `fxx-census: ${TICKS} ticks a cell; the game's request (${Object.keys(C.REQUEST).join(', ')}) and effects view (switches: ${Object.keys(
      C.VIEW
    )
      .filter(k => C.VIEW[k] === true)
      .join(', ')})`
  );
  console.log(table(rows));
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify({ ticks: TICKS, rows }, null, 2) + '\n');
}
