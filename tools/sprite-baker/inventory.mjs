// Inventory: which library clips BRAID's atlas renderer (braid/atlas.js) can pick, grouped by who reaches them,
// and the size of each bake option per role, measured on an exported library (the rifleman's by default:
// every long-gun role bakes the same clips at the same frame sizes, so its WebP bytes are the estimate for a
// role not baked yet).
//
//   node tools/sprite-baker/inventory.mjs [--atlas braid/sprites/rifleman/atlas.json] [--json]
//
// Groups follow atlas.js choose(): AI locomotion (8 sectors walk / run / crouch-walk / crouch-run, sprint, prone
// crawl and back), stance idles / aims / fire / reload, stance changes, deaths (only those whose fall carries him
// at most 1.3 m: drawCorpse), player-only (aim-walk families: steadying while he walks; prone rolls:
// ?proneRoll=1), and clips in the library atlas.js never picks. Decoded is the RGBA memory a sheet takes once
// the browser has decoded it (w x h x 4); the WebP bytes are the download.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url)),
  repo = path.resolve(here, '../..');
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const atlasFile = path.resolve(repo, arg('atlas', '../bound-by-glory/braid/sprites/rifleman/atlas.json'));
const A = JSON.parse(fs.readFileSync(atlasFile, 'utf8')),
  dir = path.dirname(atlasFile);
const SECT = ['fwd-right', 'right', 'back-right', 'back-left', 'left', 'fwd-left'];
const fam = f => [f, f + '-back', ...SECT.map(s => f + '-' + s)];
const GROUPS = {
  'AI locomotion': [
    ...fam('walk'),
    ...fam('run'),
    ...fam('crouch-walk'),
    ...fam('crouch-run'),
    'sprint',
    'prone-crawl',
    'prone-back'
  ],
  'AI stance poses': [
    'idle',
    'aim',
    'crouch-idle',
    'crouch-aim',
    'prone-idle',
    'fire',
    'crouch-fire',
    'prone-fire',
    'reload',
    'crouch-reload',
    'prone-reload'
  ],
  'stance changes': ['stand-to-crouch', 'crouch-to-stand', 'crouch-to-prone', 'prone-to-crouch'],
  deaths: null, // filled below
  'player only': [...fam('aim-walk'), ...fam('crouch-aim-walk'), 'prone-roll-left', 'prone-roll-right']
};
const F = A.factions.us.clips,
  px = A.pxPerMetre;
GROUPS.deaths = Object.keys(F).filter(n => {
  if (n.indexOf('death-') !== 0) return false;
  const c = F[n],
    r = c.root && c.root[c.frames - 1];
  return (r ? Math.hypot(r[0], r[1]) / px : 0) <= 1.3;
});
const used = new Set(Object.values(GROUPS).flat());
GROUPS['never picked'] = Object.keys(F).filter(n => !used.has(n));
const size = names => {
  let webp = 0,
    dec = 0,
    n = 0,
    missing = [];
  for (const fac of Object.keys(A.factions))
    for (const name of names) {
      const c = A.factions[fac].clips[name];
      if (!c) {
        missing.push(fac + '/' + name);
        continue;
      }
      n++;
      webp += fs.statSync(path.join(dir, c.file.replace(/\?.*$/, ''))).size;
      const w = c.framePx * 6,
        h = c.framePx * 4;
      dec += w * h * 4;
    }
  return { sheets: n, webpMB: +(webp / 1048576).toFixed(2), decodedMB: +(dec / 1048576).toFixed(0), missing };
};
const out = { atlas: path.relative(repo, atlasFile), groups: {}, options: {} };
for (const [g, names] of Object.entries(GROUPS))
  out.groups[g] = { clips: names.length, ...size(names), names };
const pick = gs => gs.flatMap(g => GROUPS[g]);
const AI = ['AI locomotion', 'AI stance poses', 'stance changes', 'deaths'];
out.options = {
  'A: full library': size(Object.keys(F)),
  'B: everything atlas.js can pick (AI + possessed scout)': size(pick([...AI, 'player only'])),
  'C: AI scout only (possessed: no aim-walk or roll sheets)': size(pick(AI))
};
// The 192 px class (a 3.2 m frame at 60 px per metre instead of 80): WebP measured on the rifleman's masters is
// not exported, so it is scaled by area (0.5625); decoded memory scales exactly.
for (const k of Object.keys(out.options)) {
  const o = out.options[k];
  out.options[k.replace(/^(\w):/, '$1 at 192 px:')] = {
    sheets: o.sheets,
    webpMB: +(o.webpMB * 0.5625).toFixed(2) + ' (area estimate)',
    decodedMB: Math.round(o.decodedMB * 0.5625)
  };
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else {
  for (const [g, v] of Object.entries(out.groups))
    console.log(
      `${g.padEnd(16)} ${String(v.clips).padStart(3)} clips x 2 factions = ${String(v.sheets).padStart(3)} sheets, ${String(v.webpMB).padStart(5)} MB WebP, ${String(v.decodedMB).padStart(5)} MB decoded${v.missing.length ? ', missing ' + v.missing.join(' ') : ''}`
    );
  console.log('never picked:', GROUPS['never picked'].join(', '));
  for (const [k, v] of Object.entries(out.options))
    console.log(
      `${k.padEnd(62)} ${String(v.sheets).padStart(3)} sheets, ${v.webpMB} MB WebP, ${v.decodedMB} MB decoded`
    );
}
