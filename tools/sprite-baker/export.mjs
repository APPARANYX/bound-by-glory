// Batch export: the baked library -> the files BRAID's atlas renderer loads (braid/sprites/rifleman/).
//
//   PLAYWRIGHT_CORE=... CHROME=... node tools/sprite-baker/export.mjs [--role rifleman|scout] [--out dir] [--class 256]
//     [--to braid/sprites/<role>]
//
// Writes one WebP sheet per (faction, clip) at the chosen gameplay class and atlas.json: per clip the frame
// rects, playback mode, duration, ground speed and stride (distance-driven locomotion), loop, and the root and
// muzzle per frame scaled to the exported size. The source manifest's commit is recorded, so the runtime set
// is always traceable to one bake. Run it only on a library Ivan approved (sync-report.html after a sync).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
/* --role: whose library (library.js roles): its out dir and its runtime folder by default (rifleman: out/ to
   braid/sprites/rifleman, scout: out-scout/ to braid/sprites/scout). */
const ROLES = createRequire(import.meta.url)('./library.js').roles,
  ROLE = arg('role', 'rifleman');
if (!ROLES[ROLE]) throw new Error('unknown role ' + ROLE);
const src = path.resolve(arg('out', path.join(here, ROLES[ROLE].out)));
const CLS = arg('class', '256');
const dst = path.resolve(repo, arg('to', ROLES[ROLE].to));
const QUALITY = 0.9;
const m = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json'), 'utf8'));
if ((m.role || 'rifleman') !== ROLE) throw new Error(`${src} holds the ${m.role} library, not the ${ROLE}'s`);

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  env: { ...process.env, HOME: '/tmp' },
  args: [
    '--no-sandbox',
    '--no-zygote',
    '--single-process',
    '--disable-dev-shm-usage',
    '--disable-crash-reporter',
    '--disable-crashpad-for-testing',
    '--crash-dumps-dir=/tmp'
  ]
});
const page = await browser.newPage();
await page.setContent(`<!doctype html><body><script>
window.webp=async function(u,q){const i=new Image();i.src=u;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;
 c.getContext('2d').drawImage(i,0,0);return c.toDataURL('image/webp',q);};
</script></body>`);
/* Cache tags: each sheet keeps the rev it had in the destination's atlas.json and goes up by one when its bytes
   change, so the runtime (atlas.js: file?v=rev) refetches only the sheets that changed. A sheet with no earlier
   rev starts at 1. */
const prev = (() => {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(dst, 'atlas.json'), 'utf8')),
      out = {};
    for (const [fac, F] of Object.entries(a.factions))
      for (const [name, c] of Object.entries(F.clips)) {
        const f = path.join(dst, c.file.replace(/\?.*$/, ''));
        out[fac + '/' + name] = { rev: c.rev || 1, bytes: fs.existsSync(f) ? fs.readFileSync(f) : null };
      }
    return out;
  } catch (e) {
    return {};
  }
})();
fs.rmSync(dst, { recursive: true, force: true });
const atlas = {
  schema: 'braid-sprite-atlas/1',
  sourceCommit: m.sourceCommit,
  sourceDirty: m.sourceDirty,
  role: m.role,
  class: +CLS,
  pxPerMetre: +CLS / m.render.defaultSpanM,
  facing: 'up = forward; rotate by heading',
  factions: {}
};
let bytes = 0;
for (const [fac, F] of Object.entries(m.factions)) {
  fs.mkdirSync(path.join(dst, fac), { recursive: true });
  const out = (atlas.factions[fac] = { model: F.model, weapon: F.weapon, clips: {} });
  for (const [name, c] of Object.entries(F.clips)) {
    const s = c.sheets[CLS],
      master = c.sheets.master,
      k = s.framePx / master.framePx;
    const data = 'data:image/png;base64,' + fs.readFileSync(path.join(src, s.file)).toString('base64');
    const w = await page.evaluate(([u, q]) => window.webp(u, q), [data, QUALITY]);
    const file = `${fac}/${name}.webp`;
    const buf = Buffer.from(w.split(',')[1], 'base64');
    fs.writeFileSync(path.join(dst, file), buf);
    bytes += buf.length;
    const sc = v => (v ? v.map(p => (p ? [+(p[0] * k).toFixed(1), +(p[1] * k).toFixed(1)] : null)) : null);
    const was = prev[fac + '/' + name],
      rev = !was ? 1 : was.bytes && was.bytes.equals(buf) ? was.rev : was.rev + 1;
    out.clips[name] = {
      file,
      rev,
      key: c.clipKey,
      stance: c.stance,
      playback: c.playback,
      loop: c.loop,
      duration: c.duration,
      frames: c.frames,
      groundSpeed: c.groundSpeed,
      strideM: c.strideM,
      framePx: s.framePx,
      rects: s.rects,
      root: sc(c.rootMasterPx),
      muzzle: sc(c.muzzleMasterPx)
    };
  }
}
await browser.close();
fs.writeFileSync(path.join(dst, 'atlas.json'), JSON.stringify(atlas) + '\n');
console.log(
  'exported',
  Object.values(atlas.factions).reduce((a, f) => a + Object.keys(f.clips).length, 0),
  'sheets,',
  (bytes / 1048576).toFixed(1),
  'MB WebP, to',
  path.relative(repo, dst)
);
