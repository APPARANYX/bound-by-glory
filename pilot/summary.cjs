#!/usr/bin/env node
'use strict';
/* TEMPORARY pilot summary (#976 four-arm cover x tempo pilot; runner branch only, never merged). Reads the four arm
   reports (cover off/on x requested speed 1/16) from EVIDENCE (default ./evidence) and writes result/pilot.md and
   result/pilot.json. Validity failures exit 1; the measured rates and divergences are findings, not failures. */
const fs = require('fs'),
  path = require('path');
const EVIDENCE = process.env.EVIDENCE || 'evidence',
  PILOT = process.env.PILOT_SHA || '',
  SECONDS = +process.env.SECONDS || 600,
  SPEEDS = [1, 16],
  COVERS = ['off', 'on'];
const files = [];
(function walk(p) {
  if (!fs.existsSync(p)) return;
  if (fs.statSync(p).isDirectory()) fs.readdirSync(p).forEach(f => walk(path.join(p, f)));
  else files.push(p);
})(EVIDENCE);
const arms = {},
  served = {};
for (const f of files) {
  let m = /arm-(off|on)-(\d+)\.json$/.exec(f);
  if (m) arms[m[1] + '-' + m[2]] = JSON.parse(fs.readFileSync(f, 'utf8'));
  m = /served-(off|on)-(\d+)\.txt$/.exec(f);
  if (m) served[m[1] + '-' + m[2]] = fs.readFileSync(f, 'utf8');
}
const bad = [],
  L = ['## #976 four-arm pilot: us-defend:12, cover off/on x requested 1x/16x, live speed control', ''];
const key = (c, s) => c + '-' + s;
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : '-');
const frac = (a, b) => `${a}/${b}`;
const sum = o => Object.values(o || {}).reduce((a, b) => a + (typeof b === 'number' ? b : b.n), 0);

/* 1. Validity. */
for (const c of COVERS)
  for (const s of SPEEDS) {
    const k = key(c, s),
      a = arms[k];
    if (!a) {
      bad.push(k + ': arm missing');
      continue;
    }
    if (!(served[k] || '').includes('served ' + PILOT)) bad.push(`${k}: served commit is not ${PILOT}`);
    if (a.arm.cover !== c || +a.arm.speed !== s)
      bad.push(`${k}: report is for ${a.arm.cover}-${a.arm.speed}`);
    if (!a.setup || !a.setup.resumed || a.setup.paused || +a.setup.bridgeTimeScale !== s)
      bad.push(`${k}: setup ${JSON.stringify(a.setup)}`);
    if (a.setup && a.setup.fixedClockInstalled) bad.push(`${k}: the fixed clock was driving the page`);
    if ((a.errors || []).length) bad.push(`${k}: ${a.errors.length} page errors`);
    if ((a.trace.probeErrors || []).length)
      bad.push(`${k}: probe errors ${JSON.stringify(a.trace.probeErrors)}`);
    const wiped = a.winner && a.simSeconds < SECONDS - 0.3;
    if (!(a.simSeconds >= SECONDS - 0.3) && !wiped)
      bad.push(`${k}: stopped at ${a.simSeconds} game s, before the ${SECONDS} s horizon`);
    const cp = a.reports['cover-patch'];
    if (c === 'on' && !(cp && cp.placed && cp.placed.placed === 12 && cp.placed.omitted.length === 0))
      bad.push(`${k}: the patch did not place 12 of 12`);
    if (c === 'off' && cp && cp.placed !== null) bad.push(`${k}: a patch was placed`);
    const sc = a.reports['sc001-episodes'];
    for (const R of ['26m', '50m']) {
      const r = sc.byRadius[R];
      if (r.inCover + r.inStation + r.died + sum(r.causes) !== r.episodes)
        bad.push(`${k} ${R}: SC-001 totals do not reconcile`);
    }
  }
L.push(
  `Served: ${COVERS.flatMap(c => SPEEDS.map(s => `${key(c, s)} ${((served[key(c, s)] || '').match(/served (\w+)/) || [])[1] || '-'}`)).join('; ')}.`,
  ''
);
L.push(
  bad.length
    ? 'Validity FAILED:\n' + bad.map(x => '- ' + x).join('\n')
    : `Validity: all four arms served ${PILOT}, resumed under the live render loop at the requested time scale (bridge setSpeed), reached the game horizon, and had 0 page and probe errors; the cover-on arms placed 12 of 12, the cover-off arms none; SC-001 reconciles.`,
  ''
);

/* 2. The actual rates. */
L.push(
  '### Actual game speed (live path)',
  '',
  'Effective rate = game seconds advanced / wall seconds from resume to the end. A frame advances at most 0.25 game s (`BattleSim._frame`), so a requested rate is reached only if the browser delivers frames often enough.',
  ''
);
L.push(
  '| arm | requested | effective | wall s | game s | AI ticks | frames/s | frames capped at 0.25 s | 10 s windows: min-max rate | observer share of wall |',
  '|---|---|---|---|---|---|---|---|---|---|'
);
const rate = {};
for (const c of COVERS)
  for (const s of SPEEDS) {
    const a = arms[key(c, s)];
    if (!a) continue;
    const t = a.trace,
      w = t.windows || [];
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 1; i < w.length; i++) {
      const r = (w[i].sim - w[i - 1].sim) / (w[i].wall - w[i - 1].wall);
      lo = Math.min(lo, r);
      hi = Math.max(hi, r);
    }
    rate[key(c, s)] = t.effectiveRate;
    L.push(
      `| ${key(c, s)} | ${t.requestedSpeed}x | ${t.effectiveRate}x | ${t.wallSeconds} | ${t.gameSeconds} | ${t.ticks} | ${t.framesPerWallSecond} | ${t.cappedFrames}/${t.frames} (${pct(t.cappedFrames, t.frames)}) | ${w.length > 1 ? lo.toFixed(2) + '-' + hi.toFixed(2) : '-'} | ${t.observerShare == null ? '-' : pct(t.observerShare, 1)} |`
    );
  }
L.push('');
for (const s of SPEEDS)
  for (const c of COVERS) {
    const r = rate[key(c, s)];
    if (r == null) continue;
    const ok = Math.abs(r - s) / s <= 0.03;
    L.push(
      `- ${key(c, s)}: requested ${s}x, effective ${r}x: ${ok ? 'achieved (within 3%)' : `**NOT achieved**; this arm is a ${r}x arm, not a ${s}x arm`}.`
    );
  }
L.push('');

/* 3. Matched ticks, 1x against 16x for each cover arm (and off against on at each speed). */
function compare(a, b) {
  const A = a.trace,
    B = b.trace,
    n = Math.min(A.ticks, B.ticks);
  let pos = null,
    dec = null;
  for (let i = 0; i < n; i++) {
    if (pos == null && A.pos[i] !== B.pos[i]) pos = i;
    if (dec == null && A.dec[i] !== B.dec[i]) dec = i;
    if (pos != null && dec != null) break;
  }
  const snapsA = new Map(A.snaps.map(x => [x.tick, x])),
    diffs = [];
  let firstSnap = null,
    decSnaps = 0,
    maxMove = [];
  for (const sb of B.snaps) {
    const sa = snapsA.get(sb.tick);
    if (!sa) continue;
    const ma = new Map(sa.men.map(m => [m[0], m])),
      d = [];
    let worst = 0;
    for (const m of sb.men) {
      const o = ma.get(m[0]);
      if (!o) continue;
      const moved = o[1] == null || m[1] == null ? 0 : Math.hypot(o[1] - m[1], o[2] - m[2]);
      worst = Math.max(worst, moved);
      const fields = [];
      if (o[3] !== m[3]) fields.push(`state ${o[3]}->${m[3]}`);
      if (o[4] !== m[4]) fields.push(`target ${o[4]}->${m[4]}`);
      if (o[5] !== m[5]) fields.push(`hp ${o[5]}->${m[5]}`);
      if (o[6] !== m[6]) fields.push(`dead ${o[6]}->${m[6]}`);
      if (o[7] !== m[7]) fields.push(`cover ${o[7]}->${m[7]}`);
      if (fields.length) d.push(`man ${m[0]}: ${fields.join(', ')}`);
      else if (moved > 0.5) d.push(`man ${m[0]}: ${moved.toFixed(2)} m apart`);
    }
    const qa = new Map(sa.squads.map(q => [q[0], q]));
    for (const q of sb.squads) {
      const o = qa.get(q[0]);
      if (o && (o[1] !== q[1] || o[2] !== q[2])) d.push(`squad ${q[0]}: ${o[1]}/${o[2]} -> ${q[1]}/${q[2]}`);
    }
    if (d.some(x => !/m apart$/.test(x))) decSnaps++;
    if (sb.tick % 400 === 0) maxMove.push(`${sb.tick}:${worst.toFixed(2)}`);
    if (d.length && firstSnap == null) {
      firstSnap = { tick: sb.tick, timeA: sa.time, timeB: sb.time };
      diffs.push(...d.slice(0, 12));
    }
  }
  return {
    ticks: n,
    firstPos: pos == null ? null : { tick: pos, timeA: A.tickTime[pos], timeB: B.tickTime[pos] },
    firstDec: dec == null ? null : { tick: dec, timeA: A.tickTime[dec], timeB: B.tickTime[dec] },
    firstSnap,
    diffs,
    decSnaps,
    snaps: Math.min(A.snaps.length, B.snaps.length),
    maxMove,
    sameEnd: a.fingerprint === b.fingerprint
  };
}
const cmp = {};
L.push(
  '### Matched AI ticks',
  '',
  "A tick is one 0.15 s AI update inside `BattleSim._frame`. The digests compare every man's position (0.1 m) and every decision field (Engagement state, target, hp, death, cover slot; squad phase and mission) at the same tick index; snapshots every 20 ticks name what differs. Game time at a matched tick can differ by up to one frame (at most 0.25 s), which the table shows.",
  ''
);
L.push(
  '| pair | ticks compared | first position difference (tick: time A / B) | first decision difference | snapshots with a decision difference | end fingerprints |',
  '|---|---|---|---|---|---|'
);
const pairs = [
  ['off-1', 'off-16'],
  ['on-1', 'on-16'],
  ['off-1', 'on-1'],
  ['off-16', 'on-16']
];
for (const [x, y] of pairs) {
  if (!arms[x] || !arms[y]) continue;
  const r = (cmp[x + ' vs ' + y] = compare(arms[x], arms[y]));
  const f = v => (v ? `${v.tick}: ${v.timeA} / ${v.timeB} s` : 'none');
  L.push(
    `| ${x} vs ${y} | ${r.ticks} | ${f(r.firstPos)} | ${f(r.firstDec)} | ${r.decSnaps}/${r.snaps} | ${r.sameEnd ? 'same' : 'differ'} |`
  );
}
L.push('');
for (const [k, r] of Object.entries(cmp)) {
  if (!r.firstSnap) continue;
  L.push(
    `- **${k}**, first snapshot that differs (tick ${r.firstSnap.tick}, ${r.firstSnap.timeA} / ${r.firstSnap.timeB} s): ${r.diffs.join('; ')}. Largest position gap at ticks 0, 400, ...: ${r.maxMove.join(' ')} m.`
  );
}
const tempoDiverges = ['off-1 vs off-16', 'on-1 vs on-16'].some(k => cmp[k] && cmp[k].firstDec);
L.push(
  '',
  tempoDiverges
    ? '**Fast-forward changes decisions at matched ticks**, so the patch effect below is reported separately at each speed and never pooled.'
    : 'No decision difference between the speeds at matched ticks; the patch effect is still reported per speed.',
  ''
);

/* 4. Cover availability, success and deaths by side, per arm (the previous request), never pooled. */
const scSide = (a, f) => {
  const r = a.reports['sc001-episodes'].byRadius['26m'],
    s = r.bySide[f] || { episodes: 0, inCover: 0, inStation: 0, died: 0, causeKind: {}, byNearest: {} },
    bn = s.byNearest || {};
  let n15 = 0,
    c15 = 0;
  for (const k of ['<5m', '5-10m', '10-15m']) if (bn[k]) (n15 += bn[k].episodes), (c15 += bn[k].inCover);
  return {
    n: s.episodes,
    inCover: s.inCover,
    inStation: s.inStation,
    died: s.died,
    never: (s.causeKind || {})['not-attempted'] || 0,
    n15,
    c15
  };
};
const cgSide = (a, f) => {
  const x = (a.reports['cover-gaps'].bySide || {})[f];
  if (!x) return { n: 0, inCover: 0, died: 0, inel: 0, inelCover: 0, inelDied: 0 };
  const o = (t, k) => Object.values(t.byGap).reduce((s, g) => s + g[k], 0);
  return {
    n: x.exposures.n,
    inCover: o(x.exposures, 'in-cover'),
    died: o(x.exposures, 'died'),
    inel: x.ineligible.n,
    inelCover: o(x.ineligible, 'in-cover'),
    inelDied: o(x.ineligible, 'died')
  };
};
const ARMS = COVERS.flatMap(c => SPEEDS.map(s => key(c, s))).filter(k => arms[k]);
for (const f of ['ge', 'us']) {
  L.push(
    `### ${f === 'ge' ? 'Attackers (ge)' : 'Defenders (us)'}`,
    '',
    `| | ${ARMS.join(' | ')} |`,
    `|---|${ARMS.map(() => '---').join('|')}|`
  );
  const row = (label, fn) => L.push(`| ${label} | ${ARMS.map(k => fn(arms[k])).join(' | ')} |`);
  row('SC-001 episodes (26 m)', a => scSide(a, f).n);
  row('usable cover within 15 m: strict in cover in 10 s', a => frac(scSide(a, f).c15, scSide(a, f).n15));
  row('strict in cover in 10 s, all episodes', a => frac(scSide(a, f).inCover, scSide(a, f).n));
  row('never attempted', a => scSide(a, f).never);
  row('SC-001 episodes died', a => scSide(a, f).died);
  row('exposures (separate cohort)', a => cgSide(a, f).n);
  row('all-exposure in cover in 10 s', a => frac(cgSide(a, f).inCover, cgSide(a, f).n));
  row(
    'no usable cover within 26 m: in cover / died',
    a => `${frac(cgSide(a, f).inelCover, cgSide(a, f).inel)} / ${cgSide(a, f).inelDied}`
  );
  row('exposures died', a => cgSide(a, f).died);
  L.push('');
}

/* 5. Near-cover defender exposures, tick timeline. */
L.push('### Near-cover defender exposures (us, nearest usable cover within 15 m): tick timeline', '');
const med = v => (v.length ? v.slice().sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)] : null);
L.push(
  '| arm | n | arrived (in 10 s) | left | blocked | no request | died | median s to request / first move / arrival | median ticks to request / first move / arrival |',
  '|---|---|---|---|---|---|---|---|---|---|'
);
const timelines = {};
for (const k of ARMS) {
  const eps = (arms[k].reports['cover-timeline'].episodes || []).filter(e => e.side === 'us'),
    o = {};
  eps.forEach(e => (o[e.outcome] = (o[e.outcome] || 0) + 1));
  const lat = (from, to, unit) =>
    med(eps.filter(e => e[from] && e[to]).map(e => +(e[to][unit] - e[from][unit]).toFixed(3)));
  timelines[k] = eps;
  L.push(
    `| ${k} | ${eps.length} | ${o.arrived || 0} (${eps.filter(e => e.within10s).length}) | ${o.left || 0} | ${o.blocked || 0} | ${o['no-request'] || 0} | ${o.died || 0} | ${lat('start', 'requested', 'time')} / ${lat('requested', 'moved', 'time')} / ${lat('start', 'arrived', 'time')} | ${lat('start', 'requested', 'tick')} / ${lat('requested', 'moved', 'tick')} / ${lat('start', 'arrived', 'tick')} |`
  );
}
L.push(
  '',
  'Each episode (start, requested, moved, arrived as tick @ game s) is in result/pilot.json under `timelines`.',
  ''
);

/* 6. The patch zone. */
L.push(
  '### Patch zone (within 15 m of a planned item)',
  '',
  '| arm | side | man-s in zone | in cover | men | patch slot reserved s | occupied s | men who occupied one |',
  '|---|---|---|---|---|---|---|---|'
);
for (const k of ARMS)
  for (const f of ['ge', 'us']) {
    const q = ((arms[k].reports['cover-patch'] || {}).bySide || {})[f] || {};
    L.push(
      `| ${k} | ${f} | ${q.zoneSeconds || 0} | ${q.zoneInCoverSeconds || 0} | ${q.zoneMen || 0} | ${q.slotReservedSeconds || 0} | ${q.slotOccupiedSeconds || 0} | ${q.slotMen || 0} |`
    );
  }
L.push(
  '',
  `Wall time is kept apart from game time: ${ARMS.map(k => `${k} ${arms[k].trace.wallSeconds} s`).join(', ')}. Page asset errors: ${ARMS.map(k => `${k} ${(arms[k].assetErrors || {}).count || 0}`).join(', ')}. Winners: ${ARMS.map(k => `${k} ${arms[k].winner}`).join(', ')}.`,
  ''
);

const md = L.join('\n');
fs.mkdirSync('result', { recursive: true });
fs.writeFileSync('result/pilot.md', md + '\n');
fs.writeFileSync('result/pilot.json', JSON.stringify({ bad, rate, compare: cmp, timelines }, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
console.log(md);
if (bad.length || ARMS.length < 4) process.exitCode = 1;
