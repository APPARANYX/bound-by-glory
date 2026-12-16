// Sync pass (Ivan, #905 7718785882): bring the sprite library back in line with the production soldier models,
// textures, animations, calibration and battle animation code.
//
//   PLAYWRIGHT_CORE=... CHROME=... node tools/sprite-baker/sync.mjs [--role rifleman|scout] [--out dir] [--dry-run]
//     [--workers 4]
//     [--assume-changed path,path]   (test hook: treat these source files as changed)
//
// 1. Detect: rehash every input the manifest recorded (shared inputs and each sheet's own model, weapon, clip
//    and sidecar), and list the sheets with a changed input and which input changed. A shared input (battle
//    animation code, the baker) changes every sheet; that is said before baking.
// 2. Rebake only those sheets (bake.mjs --keep --jobs ...); every other sheet is kept byte for byte.
// 3. The manifest is rewritten with the new hashes and commit (by bake.mjs).
// 4. Contact-sheet diff for Ivan: sync-report.html, old | new | changed pixels for every rebaked sheet at the
//    gameplay 256 class, with the per-frame count of changed pixels, and the sheets whose bytes did not change
//    although an input did. Nothing here is promoted to braid/: export.mjs does that, after approval.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const flag = n => process.argv.includes('--' + n);
/* --role: the role whose library this is (library.js roles); its default out dir, and bake.mjs is told it. */
const ROLES = createRequire(import.meta.url)('./library.js').roles,
  ROLE = arg('role', 'rifleman');
if (!ROLES[ROLE]) throw new Error('unknown role ' + ROLE);
const outDir = path.resolve(arg('out', path.join(here, ROLES[ROLE].out)));
const manifestFile = path.join(outDir, 'manifest.json');
if (!fs.existsSync(manifestFile)) {
  console.log('no manifest at', path.relative(repo, manifestFile), '- run bake.mjs first');
  process.exit(2);
}
const m = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const assumed = new Set((arg('assume-changed', '') || '').split(',').filter(Boolean));
const git = (...a) => execFileSync('git', a, { cwd: repo }).toString().trim();
const hashOf = f => (fs.existsSync(path.join(repo, f)) ? git('hash-object', f) : null);
const changed = (f, h) => assumed.has(f) || hashOf(f) !== h;

/* New battle animation modules count as a shared change too (bake.mjs loads every 5[23]-fbx module). */
const nowModules = fs
  .readdirSync(path.join(repo, 'battle/modules'))
  .filter(f => /^5[23]-fbx-.*\.js$/.test(f))
  .map(f => 'battle/modules/' + f);
const sharedChanged = Object.entries(m.sharedInputs)
  .filter(([f, h]) => changed(f, h))
  .map(([f]) => f)
  .concat(nowModules.filter(f => !(f in m.sharedInputs)).map(f => f + ' (new)'));

const jobs = [];
for (const [fac, F] of Object.entries(m.factions))
  for (const [name, c] of Object.entries(F.clips)) {
    const why = sharedChanged.length
      ? sharedChanged
      : Object.entries(c.inputs)
          .filter(([f, h]) => changed(f, h))
          .map(([f]) => f);
    /* A sidecar that appeared since the bake (Motion Lab calibration) changes the grip too. */
    const side = 'Assets/soldiers/' + F.model.replace(/\.fbx$/, '.json');
    if (!(side in c.inputs) && fs.existsSync(path.join(repo, side))) why.push(side + ' (new)');
    if (why.length) jobs.push({ fac, name, why });
  }

if (sharedChanged.length)
  console.log('shared inputs changed, so every sheet rebakes:\n  ' + sharedChanged.join('\n  '));
console.log(
  jobs.length +
    ' of ' +
    Object.values(m.factions).reduce((a, F) => a + Object.keys(F.clips).length, 0) +
    ' sheets need a rebake'
);
if (!sharedChanged.length)
  for (const j of jobs) console.log('  ' + j.fac + ':' + j.name + '  <- ' + j.why.join(', '));
if (flag('dry-run') || !jobs.length) process.exit(0);

/* Keep the old gameplay sheets for the diff. */
const prev = path.join(outDir, '_prev');
fs.rmSync(prev, { recursive: true, force: true });
const before = {};
for (const j of jobs) {
  const s = m.factions[j.fac].clips[j.name].sheets['256'];
  const dst = path.join(prev, j.fac, j.name + '.png');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(outDir, s.file), dst);
  fs.cpSync(path.join(outDir, j.fac, j.name), path.join(prev, j.fac, j.name + '.dir'), { recursive: true });
  before[j.fac + ':' + j.name] = crypto.createHash('sha256').update(fs.readFileSync(dst)).digest('hex');
}

execFileSync(
  process.execPath,
  [
    path.join(here, 'bake.mjs'),
    '--keep',
    '--role',
    ROLE,
    '--out',
    outDir,
    '--workers',
    arg('workers', '4'),
    '--jobs',
    jobs.map(j => j.fac + ':' + j.name).join(',')
  ],
  { stdio: 'inherit', env: process.env }
);
const m2 = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));

/* Pixel diff, in a 2D-canvas page. */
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
async function img(u){const i=new Image();i.src=u;await i.decode();return i;}
window.diff=async function(a,b,rects){const A=await img(a),B=await img(b),w=B.width,h=B.height;
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 g.drawImage(A,0,0);const da=g.getImageData(0,0,w,h).data;g.clearRect(0,0,w,h);g.drawImage(B,0,0);const db=g.getImageData(0,0,w,h);
 const out=g.createImageData(w,h),per=rects.map(()=>0);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let d=0;for(let k=0;k<4;k++)d=Math.max(d,Math.abs(da[i+k]-db.data[i+k]));
  if(d>8){out.data[i]=255;out.data[i+1]=40;out.data[i+2]=40;out.data[i+3]=255;const f=rects.findIndex(r=>x>=r[0]&&x<r[0]+r[2]&&y>=r[1]&&y<r[1]+r[3]);if(f>=0)per[f]++;}
  else{out.data[i]=db.data[i]>>1;out.data[i+1]=db.data[i+1]>>1;out.data[i+2]=db.data[i+2]>>1;out.data[i+3]=db.data[i+3];}}
 g.putImageData(out,0,0);return {png:c.toDataURL('image/png'),per};};
</script></body>`);
const diffDir = path.join(outDir, '_diff');
fs.rmSync(diffDir, { recursive: true, force: true });
fs.mkdirSync(diffDir, { recursive: true });
const rows = [];
const url = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
for (const j of jobs) {
  const c = m2.factions[j.fac].clips[j.name],
    s = c.sheets['256'],
    key = j.fac + ':' + j.name;
  const same = before[key] === s.sha256;
  let per = null,
    dfile = null;
  if (!same) {
    const r = await page.evaluate(
      ([a, b, rects]) => window.diff(a, b, rects),
      [url(path.join(prev, j.fac, j.name + '.png')), url(path.join(outDir, s.file)), s.rects]
    );
    dfile = `_diff/${j.fac}-${j.name}.png`;
    fs.writeFileSync(path.join(outDir, dfile), Buffer.from(r.png.split(',')[1], 'base64'));
    per = r.per;
  }
  /* No pixel moved by more than 8 levels in any frame: the old bake stands (its files and manifest entry),
     so a rebake that changed nothing visible leaves the library byte for byte as it was. */
  let kept = false;
  if (!same && per.every(n => n === 0)) {
    fs.rmSync(path.join(outDir, j.fac, j.name), { recursive: true, force: true });
    fs.cpSync(path.join(prev, j.fac, j.name + '.dir'), path.join(outDir, j.fac, j.name), { recursive: true });
    const fresh = m2.factions[j.fac].clips[j.name];
    m2.factions[j.fac].clips[j.name] = {
      ...m.factions[j.fac].clips[j.name],
      inputs: fresh.inputs,
      bakedAt: fresh.bakedAt
    };
    kept = true;
  }
  rows.push({
    key,
    why: j.why,
    same: same || kept,
    kept,
    per,
    old: `_prev/${j.fac}/${j.name}.png`,
    now: s.file,
    diff: dfile
  });
}
await browser.close();
if (rows.some(r => r.kept)) fs.writeFileSync(manifestFile, JSON.stringify(m2, null, 1) + '\n');
const report = `<!doctype html><meta charset="utf-8"><title>BRAID sprite sync report</title>
<style>body{background:#333;color:#eee;font:13px sans-serif}td{vertical-align:top;padding:4px}img{max-width:32vw}</style>
<p>Sync at ${m2.sourceCommit.slice(0, 8)}: ${rows.length} sheets rebaked, ${rows.filter(r => r.same).length} byte-identical. Old | new | changed pixels (red), gameplay 256 class. Not promoted to braid/ until approved (export.mjs).</p>
<table>${rows
  .map(
    r =>
      `<tr><td colspan=3><b>${r.key}</b> &larr; ${r.why.join(', ')}${r.same ? (r.kept ? ' <i>(no pixel changed by more than 8 levels: old bake kept)</i>' : ' <i>(bytes unchanged: the change is not visible from above)</i>') : ' changed pixels per frame: ' + r.per.join(' ')}</td></tr>` +
      (r.same
        ? ''
        : `<tr><td><img src="${r.old}"></td><td><img src="${r.now}"></td><td><img src="${r.diff}"></td></tr>`)
  )
  .join('\n')}</table>`;
fs.writeFileSync(path.join(outDir, 'sync-report.html'), report);
console.log(
  'sync: rebaked',
  rows.length,
  'unchanged (kept old bytes ' + rows.filter(r => r.kept).length + ')',
  rows.filter(r => r.same).length,
  '-> sync-report.html'
);
