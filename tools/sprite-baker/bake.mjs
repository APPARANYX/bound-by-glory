// BRAID sprite baker (POC): US paratrooper + M1 Garand, single facing (up = forward), clips per Kit 7729013533.
//
//   PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node tools/sprite-baker/bake.mjs [--clips a,b] [--out dir]
//
// For each clip: frames rendered at the master size by bake.html (posed by the battle's own FBX backend), then
// a master sheet, a gameplay sheet (256 default, 192 and 512 also written), a contact sheet and an animated
// preview page, and one manifest.json for the set. Inputs are hashed (git blob hashes) for the sync pass.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const ALL = ['idle', 'walk', 'crouch-walk', 'prone-crawl', 'aim', 'reload'];
const clips = arg('clips', ALL.join(',')).split(',');
const outDir = path.resolve(arg('out', path.join(here, 'poc')));
const FRAMES = 24,
  MASTER = 1024,
  HALF = 1.6, // m: a 3.2 m square frame; prone with the rifle forward is about 2.4 m long
  GAMEPLAY = [256, 192, 512];
const PIN = '9.27.1';
/* Full quality, every frame posed: the battle's LOD/cull/texture-shrink switches are presentation-only. */
const FLAGS = 'animLod=0&soldierCull=0&soldierLod=0&soldierTex=2048';

/* Battle scripts loaded by the page, in the battle's own order (soldier, weapons, then modules sorted). */
const modules = fs
  .readdirSync(path.join(repo, 'battle/modules'))
  .filter(f => /^5[23]-fbx-.*\.js$/.test(f))
  .sort()
  .map(f => 'battle/modules/' + f);
const battleScripts = ['battle/core-runtime.js', 'battle/soldier.js', 'battle/weapons.js', ...modules];

/* Sources whose change must trigger a rebake (sync pass). */
const sources = [
  'Assets/soldiers/us-paratrooper.fbx',
  'Assets/weapons/m1-garand.fbx',
  'Assets/animations/prepared-clips.bin',
  ...battleScripts,
  'tools/sprite-baker/bake.html',
  'tools/sprite-baker/bake.mjs'
].filter(f => fs.existsSync(path.join(repo, f)));
const git = (...a) => execFileSync('git', a, { cwd: repo }).toString().trim();
const hashes = Object.fromEntries(sources.map(f => [f, git('hash-object', f)]));
let commit = 'unknown',
  dirty = true;
try {
  commit = git('rev-parse', 'HEAD');
  dirty = git('status', '--porcelain', '--', ...sources) !== '';
} catch (_) {}

for (const [file, url] of [
  ['babylon.js', `https://cdn.jsdelivr.net/npm/babylonjs@${PIN}/babylon.js`],
  ['loaders.js', `https://cdn.jsdelivr.net/npm/babylonjs-loaders@${PIN}/babylonjs.loaders.min.js`]
]) {
  const f = path.join(here, 'spike', file);
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer()));
}
const page0 = fs
  .readFileSync(path.join(here, 'bake.html'), 'utf8')
  .replace(
    '<!-- SCRIPTS -->',
    ['/spike/babylon.js', '/spike/loaders.js', ...battleScripts.map(s => '/' + s)]
      .map(s => `<script src="${s}"></script>`)
      .join('\n')
  );

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME || undefined,
    env: { ...process.env, HOME: '/tmp' },
    args: [
      '--no-sandbox',
      '--no-zygote',
      '--single-process',
      '--disable-gpu-sandbox',
      '--disable-dev-shm-usage',
      '--disable-crash-reporter',
      '--disable-crashpad-for-testing',
      '--crash-dumps-dir=/tmp',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader'
    ]
  });
async function serve(page, html) {
  await page.route('http://bake.local/**', async r => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === '/bake.html') return r.fulfill({ body: html, contentType: 'text/html' });
    const file = p.startsWith('/spike/') ? path.join(here, 'spike', p.slice(7)) : path.join(repo, p);
    try {
      const type = file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.html')
          ? 'text/html'
          : 'application/octet-stream';
      await r.fulfill({ body: fs.readFileSync(file), contentType: type });
    } catch (e) {
      await r.fulfill({ status: 404, body: '' });
    }
  });
}

/* Sheet assembly, scaling, contact sheet: done in a plain page with 2D canvas (no extra image deps). */
const COMPOSE = `<!doctype html><body><script>
async function img(u){const i=new Image();i.src=u;await i.decode();return i;}
window.compose=async function(frames,size,cols){const ims=await Promise.all(frames.map(img));const rows=Math.ceil(ims.length/cols);
 const c=document.createElement('canvas');c.width=cols*size;c.height=rows*size;const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 const rects=[];ims.forEach((im,k)=>{const x=(k%cols)*size,y=Math.floor(k/cols)*size;g.drawImage(im,x,y,size,size);rects.push([x,y,size,size]);});
 return {png:c.toDataURL('image/png'),w:c.width,h:c.height,rects};};
window.contact=async function(frames,size,cols,label,muzzle,scale){const ims=await Promise.all(frames.map(img));const rows=Math.ceil(ims.length/cols),pad=18;
 const c=document.createElement('canvas');c.width=cols*size;c.height=rows*(size+pad)+pad;const g=c.getContext('2d');g.fillStyle='#5b6640';g.fillRect(0,0,c.width,c.height);
 g.fillStyle='#fff';g.font='13px sans-serif';g.fillText(label,6,13);g.imageSmoothingQuality='high';
 ims.forEach((im,k)=>{const x=(k%cols)*size,y=pad+Math.floor(k/cols)*(size+pad);g.drawImage(im,x,y+pad,size,size);g.fillStyle='#fff';g.fillText(String(k),x+4,y+pad-3);
  g.strokeStyle='rgba(255,255,255,.35)';g.beginPath();g.moveTo(x+size/2-5,y+pad+size/2);g.lineTo(x+size/2+5,y+pad+size/2);g.moveTo(x+size/2,y+pad+size/2-5);g.lineTo(x+size/2,y+pad+size/2+5);g.stroke();
  const m=muzzle[k];if(m){g.fillStyle='#ff4040';g.beginPath();g.arc(x+size/2+m[0]*scale,y+pad+size/2+m[1]*scale,2.5,0,7);g.fill();}});
 return c.toDataURL('image/png');};
</script></body>`;

const write = (f, dataUrl) => fs.writeFileSync(f, Buffer.from(dataUrl.split(',')[1], 'base64'));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
fs.mkdirSync(outDir, { recursive: true });
const manifest = {
  schema: 'braid-sprite-manifest/1',
  sourceCommit: commit,
  sourceDirty: dirty,
  sourceHashes: hashes,
  model: { file: 'us-paratrooper.fbx', faction: 'us', role: 'rifleman', weapon: 'm1-garand.fbx' },
  facing:
    'up = soldier forward (+Z); the runtime rotates the sprite to his heading (360 degrees, no directional sheets)',
  render: {
    engine:
      'Babylon.js ' + PIN + ' (battle build), FBX through the battle backend (battle/modules/5[23]-fbx-*)',
    camera: 'orthographic, straight down (-Y), up = +Z',
    lights: { sky: 0.75, sun: { dir: [-0.5, -1, -0.35], intensity: 1.1 } },
    background: 'transparent',
    battleFlags: FLAGS,
    masterPx: MASTER,
    spanM: 2 * HALF,
    pxPerMetreMaster: MASTER / (2 * HALF),
    gameplayPx: GAMEPLAY,
    gameplayDefaultPx: 256,
    pivot: 'frame centre = the soldier ground point under the root'
  },
  clips: {}
};

for (const name of clips) {
  const browser = await launch();
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message)));
  await serve(page, page0);
  await page.goto(
    `http://bake.local/bake.html?${FLAGS}&clip=${encodeURIComponent(name)}&frames=${FRAMES}&master=${MASTER}&half=${HALF}`
  );
  await page.waitForFunction(() => window.__done, null, { timeout: 240000 });
  const d = await page.evaluate(() => window.__done);
  await browser.close();
  if (d.error) throw new Error(name + ': ' + d.error);
  if (errs.length) throw new Error(name + ': page errors ' + errs.join(' | '));

  const b2 = await launch();
  const p2 = await b2.newPage();
  await p2.setContent(COMPOSE);
  const cols = 6;
  const dir = path.join(outDir, name);
  fs.mkdirSync(dir, { recursive: true });
  const files = {};
  const master = await p2.evaluate(([f, s, c]) => window.compose(f, s, c), [d.frames, MASTER, cols]);
  write(path.join(dir, `sheet-${MASTER}.png`), master.png);
  files[MASTER] = { file: `${name}/sheet-${MASTER}.png`, w: master.w, h: master.h, rects: master.rects };
  for (const g of GAMEPLAY) {
    const s = await p2.evaluate(([f, sz, c]) => window.compose(f, sz, c), [d.frames, g, cols]);
    write(path.join(dir, `sheet-${g}.png`), s.png);
    files[g] = { file: `${name}/sheet-${g}.png`, w: s.w, h: s.h, rects: s.rects };
  }
  for (const [sz, lab, out] of [
    [256, 'gameplay 256', 'contact-256.png'],
    [MASTER / 2, 'master 1024 (shown at 1/2)', 'contact-master.png']
  ]) {
    const png = await p2.evaluate(
      ([f, s, c, l, m, sc]) => window.contact(f, s, c, l, m, sc),
      [d.frames, sz, cols, `${name} - ${lab} - ${FRAMES} frames, ${d.info.mode}`, d.muzzle, sz / MASTER]
    );
    write(path.join(dir, out), png);
  }
  await b2.close();
  for (const k of Object.keys(files)) files[k].sha256 = sha(path.join(outDir, files[k].file));
  const dt = d.info.duration / FRAMES;
  manifest.clips[name] = {
    clipKey: d.info.key,
    source: 'battle clip table key ' + d.info.key,
    playback: d.info.mode,
    loop: d.info.mode !== 'once',
    duration: +d.info.duration.toFixed(4),
    frames: FRAMES,
    timestamps: Array.from({ length: FRAMES }, (_, k) => +((k + 1) * dt).toFixed(4)),
    groundSpeed: +d.info.speed.toFixed(4),
    strideM: +d.info.stride.toFixed(4),
    sheets: files,
    muzzleMasterPx: d.muzzle,
    events:
      d.info.mode === 'once'
        ? [
            { t: 0, name: 'start' },
            { t: +d.info.duration.toFixed(4), name: 'end' }
          ]
        : []
  };
  console.log(
    name,
    'unique',
    d.info.uniqueFrames,
    'state',
    d.info.playing.join(' '),
    '|',
    d.info.weapon,
    d.info.duration.toFixed(2) + 's',
    'speed',
    d.info.speed.toFixed(2)
  );
}

/* Animated preview page: every clip at master and gameplay size, played by its own mode. */
const preview = `<!doctype html><meta charset="utf-8"><title>BRAID sprite POC preview</title>
<style>body{background:#5b6640;color:#fff;font:13px sans-serif}div.c{display:inline-block;margin:8px;text-align:center}canvas{background:#6b7650;display:block;margin:4px auto}</style>
<p>BRAID sprite POC, source ${commit.slice(0, 8)}${dirty ? ' (dirty)' : ''}. Left: gameplay 256. Right: master 1024 at half size. Locomotion plays by distance at the clip's ground speed.</p>
<div id="root"></div><script>
const M=${JSON.stringify(manifest.clips)};const root=document.getElementById('root');
for(const [name,c] of Object.entries(M)){for(const sz of [256,1024]){const s=c.sheets[sz];const im=new Image();im.src=s.file;const d=document.createElement('div');d.className='c';
 const cv=document.createElement('canvas');const show=sz===1024?512:256;cv.width=cv.height=show;d.append(cv,document.createTextNode(name+' @'+sz+' ('+c.playback+')'));root.append(d);
 let t0=performance.now();(function f(){const t=(performance.now()-t0)/1000;let k;
  if(c.playback==='distance'){const dist=t*c.groundSpeed;k=Math.floor((dist/c.strideM)*c.frames)%c.frames;}
  else if(c.playback==='once'){k=Math.min(c.frames-1,Math.floor((t%(c.duration+0.8))/c.duration*c.frames));}
  else k=Math.floor((t/c.duration)*c.frames)%c.frames;
  const r=s.rects[k];const g=cv.getContext('2d');g.clearRect(0,0,show,show);if(im.complete)g.drawImage(im,r[0],r[1],r[2],r[3],0,0,show,show);requestAnimationFrame(f);})();}}
</script>`;
fs.writeFileSync(path.join(outDir, 'preview.html'), preview);
manifest.preview = 'preview.html';
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log('wrote', path.relative(repo, outDir));
