#!/usr/bin/env node
// Summarize the console of a ?perf=1 run (perf.lua's "BRAID PERF ..." and "BRAID SLOW ..." lines) the same way
// every time, so two runs (arms, heads, machines) are compared on the same figures rather than on whoever
// pasted the lines. Offline; no game, no browser.
//
//   node perf-summary.cjs console.log [more.log ...]      markdown table
//   node perf-summary.cjs --json console.log              the same as JSON
//   node perf-summary.cjs --skip 10 console.log           leave out the first 10 PERF lines (load, warm-up)
//   cat console.log | node perf-summary.cjs -
//
// Each figure is one window's value (a window is the second or more perf.lua averages over), summarized over
// the run's windows: n, median, p95, max. "Sums" (dropped, capped, late, uploads) are totals over the windows
// as well. Lines may carry a timestamp or a console prefix before "BRAID PERF"; any text is accepted.
//
// perf.lua prints rounded figures (FPS to a whole number, the slow-frame counts, ms to one decimal), and no
// per-frame distribution, so this reports the run's frame rate by window and its slow-frame counts, not a
// 1% low. The window's own length and the battle seconds it ran are not printed either.
const fs = require('node:fs');

// name: [pattern, unit]. Each pattern's first group is the figure.
const FIELDS = {
  fps: [/FPS (\d+)/, ''],
  maxMs: [/ max (\d+) ms/, 'ms'],
  lua: [/lua\/frame ([\d.]+) ms/, 'ms'],
  decode: [/ decode ([\d.]+) men/, 'ms'],
  men: [/ men ([\d.]+) fx/, 'ms'],
  fx: [/ fx ([\d.]+) fog/, 'ms'],
  fog: [/ fog ([\d.]+) ground/, 'ms'],
  ground: [/ ground ([\d.]+) \|/, 'ms'],
  paintWorst: [/paint x\d+ [\d.]+ worst (\d+)/, 'ms'],
  pictureWorst: [/picture x\d+ [\d.]+ worst (\d+)/, 'ms'],
  sheetWorst: [/sheet x\d+ [\d.]+ worst (\d+)/, 'ms'],
  ticks: [/tick x(\d+):/, ''],
  sim: [/ sim ([\d.]+) views/, 'ms/tick'],
  views: [/ views ([\d.]+) json/, 'ms/tick'],
  json: [/ json ([\d.]+) ms /, 'ms/tick'],
  kb: [/ ms (\d+) KB/, 'KB/tick'],
  mesh: [/ mesh ([\d.]+) \(kept/, 'ms/tick'],
  turn: [/ turn (\d+) wait/, 'ms'],
  wait: [/ wait ([\d.]+) late/, 'ms'],
  late: [/ late (\d+) \|/, 'sum'],
  uploads: [/ up (\d+) skip/, 'sum'],
  skipped: [/ skip (\d+) \|/, 'sum'],
  over17: [/slow >17 x(\d+)/, 'frames'],
  over33: [/>33 x(\d+)/, 'frames'],
  gcMBs: [/gc ([\d.]+) MB\/s/, 'MB/s'],
  gcRuns: [/ MB\/s x(\d+)/, ''],
  owed: [/ owed (\d+)/, 'ms'],
  dropped: [/ dropped (\d+)/, 'sum ms'],
  capped: [/ capped (\d+)/, 'sum ms'],
  ask: [/ ask ([\d.]+)/, 'ms'],
  pickup: [/ pickup ([\d.]+)/, 'ms']
};
const SUMS = new Set(['late', 'uploads', 'skipped', 'dropped', 'capped']);

function stats(values) {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const at = p => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  return {
    n: a.length,
    median: a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2,
    p95: at(0.95),
    max: a[a.length - 1],
    sum: a.reduce((s, v) => s + v, 0)
  };
}

function parse(text, { skip = 0 } = {}) {
  const lines = text.split(/\r?\n/);
  const perf = lines.filter(l => l.includes('BRAID PERF ')).slice(skip);
  const out = { windows: perf.length, fields: {}, missing: [], slow: [] };
  for (const [name, [re]] of Object.entries(FIELDS)) {
    const values = perf.map(l => {
      const m = l.match(re);
      return m ? Number(m[1]) : NaN;
    });
    const got = values.filter(Number.isFinite).length;
    if (perf.length && !got) out.missing.push(name);
    out.fields[name] = stats(values);
  }
  // "BRAID SLOW 67 ms = lua 40 (mesh 30 decode 8) rest 27": the frames over 33 ms and what they were made of.
  for (const l of lines) {
    const m = l.match(/BRAID SLOW (\d+) ms = lua (\d+) \(([^)]*)\) rest (\d+)/);
    if (!m) continue;
    const parts = {};
    for (const p of m[3].matchAll(/([a-z_]+) (\d+)/g)) parts[p[1]] = Number(p[2]);
    out.slow.push({ ms: Number(m[1]), lua: Number(m[2]), rest: Number(m[4]), parts });
  }
  const rest = out.slow.map(s => s.rest),
    luaMs = out.slow.map(s => s.lua);
  out.slowSummary = {
    frames: out.slow.length,
    ms: stats(out.slow.map(s => s.ms)),
    lua: stats(luaMs),
    rest: stats(rest),
    // Frames whose time is mostly outside Lua (the engine, rendering, GC, the display, a worker's wait).
    mostlyRest: out.slow.filter(s => s.rest > s.lua).length
  };
  return out;
}

function markdown(r) {
  const f = x => (x == null ? '-' : Number.isInteger(x) ? String(x) : x.toFixed(1));
  const rows = [
    '| figure | unit | windows | median | p95 | max | sum |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: |'
  ];
  for (const [name, [, unit]] of Object.entries(FIELDS)) {
    const s = r.fields[name];
    if (!s) continue;
    rows.push(
      `| ${name} | ${unit} | ${s.n} | ${SUMS.has(name) ? '-' : f(s.median)} | ${SUMS.has(name) ? '-' : f(s.p95)} | ${SUMS.has(name) ? '-' : f(s.max)} | ${SUMS.has(name) ? f(s.sum) : '-'} |`
    );
  }
  const s = r.slowSummary;
  const out = [`${r.windows} PERF windows, ${s.frames} BRAID SLOW frames (over 33 ms).`, '', ...rows];
  if (s.frames)
    out.push(
      '',
      `Slow frames: median ${f(s.ms.median)} ms, max ${f(s.ms.max)} ms; Lua median ${f(s.lua.median)} ms, outside Lua median ${f(s.rest.median)} ms; ${s.mostlyRest} of ${s.frames} mostly outside Lua.`
    );
  if (r.missing.length)
    out.push('', `Not found on any PERF line: ${r.missing.join(', ')} (a format change, or an older build).`);
  return out.join('\n');
}

module.exports = { parse, markdown, FIELDS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const si = args.indexOf('--skip');
  const skip = si >= 0 ? Number(args.splice(si, 2)[1]) : 0;
  const files = args.filter(a => a !== '--json');
  if (!files.length) {
    console.error('usage: node perf-summary.cjs [--json] [--skip N] console.log [...]  (- reads stdin)');
    process.exit(2);
  }
  const text = files.map(f => fs.readFileSync(f === '-' ? 0 : f, 'utf8')).join('\n');
  const r = parse(text, { skip });
  console.log(json ? JSON.stringify(r, null, 2) : markdown(r));
}
