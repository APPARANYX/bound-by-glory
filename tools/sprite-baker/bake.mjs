// BRAID sprite baker: a role's sprite library (the rifleman's, Ivan 7733838293; the scout's with --role scout),
// single facing (up = forward), every clip in library.js, for each faction.
//
//   PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node tools/sprite-baker/bake.mjs
//     [--role rifleman|scout] [--factions us,ge] [--clips a,b] [--jobs us:walk,ge:idle] [--out dir] [--workers 4]
//     [--keep] [--bones]
//
// --role picks the soldier and his loadout (library.js roles) and the default out dir (rifleman: out/, scout:
// out-scout/); every role bakes the same clips.
//
// For each (faction, clip): frames rendered by bake.html, posed by the battle's own FBX backend, then sheets at
// the master scale and the gameplay classes, a contact sheet at gameplay and at master/2, and one manifest.json
// for the whole set (with every bake's input hashes, which sync.mjs compares). --keep keeps the manifest entries
// of jobs not baked this run (sync uses it to rebake only what changed). The approved POC is the same code with
// --factions us --clips idle,walk,crouch-walk,prone-crawl,aim,reload.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const LIB = require('./library.js');
globalThis.window = globalThis;
require(path.join(repo, 'battle/modules/53-fbx-clip-table.js'));
const CLIP_FILES = Object.assign({}, globalThis.BattleFbxClips.clips, LIB.extraClips || {});

const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const flag = n => process.argv.includes('--' + n);
/* --role (library.js roles): whose library this is; the rifleman by default, in his original out/. */
const ROLE = arg('role', 'rifleman');
if (!LIB.roles[ROLE]) throw new Error('unknown role ' + ROLE);
const outDir = path.resolve(arg('out', path.join(here, LIB.roles[ROLE].out)));
/* --anim-dir: a folder of staged motion files (library.js staged clips), served as Assets/animations/<file>
   for this bake only. They are never copied into the repo; the manifest records their sha256 and that they
   were staged. */
const ANIM_DIR = arg('anim-dir', null) ? path.resolve(arg('anim-dir')) : null;
/* Baker-only clips (library.js extraClips) whose file is here: in the repo, or staged in --anim-dir. A staged
   clip with no file is left out of the table, so the backend never asks for it (a missing clip file stops the
   whole soldier library loading). */
const EXTRA_AVAILABLE = Object.fromEntries(
  Object.entries(LIB.extraClips || {}).filter(
    ([, v]) =>
      fs.existsSync(path.join(repo, 'Assets/animations', v[0] + '.fbx')) ||
      (ANIM_DIR && fs.existsSync(path.join(ANIM_DIR, v[0] + '.fbx')))
  )
);
// The clip key a role plays for a library clip (library.js roles[role].keys: the medic's pistol poses).
const keyOf = (name, spec) => (LIB.roles[ROLE].keys && LIB.roles[ROLE].keys[name]) || spec.key;
const WORKERS = +arg('workers', 4);
let jobs;
if (arg('jobs'))
  jobs = arg('jobs')
    .split(',')
    .map(j => j.split(':'));
else {
  const factions = arg('factions', 'us,ge').split(',');
  /* --set (library.js sets), else the role's own set, else every clip (the rifleman: the whole library). */
  const setName = arg('set', LIB.roles[ROLE].set || null),
    set = setName ? LIB.sets[setName] : null;
  if (setName && !set) throw new Error('unknown set ' + setName);
  /* A clip marked only: [roles] (library.js: the medic's staged care poses) belongs to those roles alone, so
     a full-library bake of any other role is unchanged. */
  const mine = n => !LIB.clips[n].only || LIB.clips[n].only.indexOf(ROLE) >= 0;
  const clips = arg('clips', (set || Object.keys(LIB.clips).filter(mine)).join(',')).split(',');
  jobs = factions.flatMap(f => clips.map(c => [f, c]));
}
for (const [f, c] of jobs) {
  if (!LIB.factions[f]) throw new Error('unknown faction ' + f);
  if (!LIB.clips[c]) throw new Error('unknown clip ' + c);
  if (LIB.clips[c].only && LIB.clips[c].only.indexOf(ROLE) < 0)
    throw new Error(c + ' is only for ' + LIB.clips[c].only);
}

const FRAMES = 24,
  COLS = 6,
  PXM = 320, // px per metre at master: a 3.2 m frame is 1024 px
  CLASSES = [256, 192, 512]; // gameplay classes: px for a 3.2 m frame (80, 60, 160 px per metre)
const PIN = '9.27.1';
/* Full quality, every frame posed: the battle's LOD/cull/texture-shrink switches are presentation-only. */
const FLAGS = 'animLod=0&soldierCull=0&soldierLod=0&soldierTex=2048';

const modules = fs
  .readdirSync(path.join(repo, 'battle/modules'))
  .filter(f => /^5[23]-fbx-.*\.js$/.test(f))
  .sort()
  .map(f => 'battle/modules/' + f);
const battleScripts = [
  'battle/core-runtime.js',
  'battle/soldier.js',
  'battle/weapons.js',
  ...modules,
  'battle/fbx-mirror-cycle.js'
];
/* Loaded for every bake but an input only of the sheets it builds (library.js blends), so adding it did not
   rebake the rest. */
const blendModule = 'battle/fbx-strafe-blend.js';
/* Inputs every bake shares: a change here rebakes everything (sync.mjs says so before baking). */
const shared = [
  'Assets/animations/prepared-clips.bin',
  ...battleScripts,
  'tools/sprite-baker/bake.html',
  'tools/sprite-baker/bake.mjs',
  'tools/sprite-baker/library.js'
].filter(f => fs.existsSync(path.join(repo, f)));
const git = (...a) => execFileSync('git', a, { cwd: repo }).toString().trim();
const hashOf = f => (fs.existsSync(path.join(repo, f)) ? git('hash-object', f) : null);
let commit = 'unknown',
  dirty = true;
try {
  commit = git('rev-parse', 'HEAD');
  dirty =
    git(
      'status',
      '--porcelain',
      '--',
      ...shared,
      'Assets/soldiers',
      'Assets/weapons',
      'Assets/animations'
    ) !== '';
} catch (_) {}

for (const [file, url] of [
  ['babylon.js', `https://cdn.jsdelivr.net/npm/babylonjs@${PIN}/babylon.js`],
  ['loaders.js', `https://cdn.jsdelivr.net/npm/babylonjs-loaders@${PIN}/babylonjs.loaders.min.js`]
]) {
  const f = path.join(here, 'spike', file);
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer()));
}
const page0 = fs.readFileSync(path.join(here, 'bake.html'), 'utf8').replace(
  '<!-- SCRIPTS -->',
  [
    '/spike/babylon.js',
    '/spike/loaders.js',
    '/tools/sprite-baker/library.js',
    ...battleScripts.map(s => '/' + s),
    '/' + blendModule
  ]
    .map(s => `<script src="${s}"></script>`)
    /* Baker-only clips (library.js extraClips) join the table before the backend reads it. */
    .map(t =>
      /53-fbx-clip-table\.js/.test(t)
        ? t +
          '\n<script>Object.assign(BattleFbxClips.clips, ' +
          JSON.stringify(EXTRA_AVAILABLE) +
          ');</script>'
        : t
    )
    .join('\n')
);

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
/* Single-process flags: in a locked-down Linux sandbox the multi-process renderer never starts. */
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
    let file = p.startsWith('/spike/') ? path.join(here, 'spike', p.slice(7)) : path.join(repo, p);
    if (
      ANIM_DIR &&
      p.startsWith('/Assets/animations/') &&
      fs.existsSync(path.join(ANIM_DIR, path.basename(p)))
    )
      file = path.join(ANIM_DIR, path.basename(p));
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

/* Sheet assembly, scaling and contact sheets in a plain 2D-canvas page (no image dependencies). */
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
const manifestFile = path.join(outDir, 'manifest.json');
const old =
  flag('keep') && fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : null;
if (old && (old.role || 'rifleman') !== ROLE)
  throw new Error(
    `${manifestFile} is the ${old.role} library, not the ${ROLE}'s: pick its --role or another --out`
  );
const manifest = {
  schema: 'braid-sprite-manifest/2',
  sourceCommit: commit,
  sourceDirty: dirty,
  role: ROLE,
  facing:
    'up = soldier forward (+Z); the runtime rotates the sprite to his heading (360 degrees, no directional sheets)',
  render: {
    engine:
      'Babylon.js ' +
      PIN +
      ' (battle build), FBX posed through the battle backend (battle/modules/5[23]-fbx-*)',
    camera: 'orthographic, straight down (-Y), up = +Z',
    lights: { sky: 0.75, sun: { dir: [-0.5, -1, -0.35], intensity: 1.1 } },
    background: 'transparent',
    battleFlags: FLAGS,
    frames: FRAMES,
    columns: COLS,
    pxPerMetreMaster: PXM,
    defaultSpanM: LIB.SPAN,
    gameplayClasses: CLASSES,
    gameplayDefault: 256,
    gameplayNote:
      'a class is px for a 3.2 m frame; a clip with a wider span gets a proportionally larger frame at the same px per metre',
    pivot:
      'frame centre = the soldier ground point under the root, except clips with follow: true, which are framed on his hips and give rootMasterPx per frame (where the root sits, master px from the frame centre); the runtime places that point on the man'
  },
  sharedInputs: Object.fromEntries(shared.map(f => [f, hashOf(f)])),
  factions: (old && old.factions) || {}
};

async function bakeOne(faction, name) {
  const spec = LIB.clips[name];
  const browser = await launch();
  let d;
  try {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e.message)));
    await serve(page, page0);
    await page.goto(
      `http://bake.local/bake.html?${FLAGS}&faction=${faction}&clip=${encodeURIComponent(name)}&frames=${FRAMES}&pxm=${PXM}${ROLE === 'rifleman' ? '' : '&role=' + ROLE}${process.env.NOKIT ? '&noKit=1' : ''}${process.env.TRIES || LIB.roles[ROLE].tries ? '&tries=' + (process.env.TRIES || LIB.roles[ROLE].tries) : ''}`
    );
    await page.waitForFunction(() => window.__done, null, { timeout: 300000 });
    d = await page.evaluate(() => window.__done);
    if (flag('bones') && d.limbs)
      fs.writeFileSync(path.join(outDir, `${faction}-${name}.limbs.json`), JSON.stringify(d.limbs));
    if (d.error) throw new Error(faction + ':' + name + ': ' + d.error);
    if (errs.length) throw new Error(faction + ':' + name + ': page errors ' + errs.join(' | '));
  } finally {
    await browser.close();
  }
  const span = d.info.span,
    master = d.info.master;
  const b2 = await launch();
  const dir = path.join(outDir, faction, name),
    rel = faction + '/' + name;
  fs.mkdirSync(dir, { recursive: true });
  const sheets = {};
  try {
    const p2 = await b2.newPage();
    await p2.setContent(COMPOSE);
    const sizes = [['master', master], ...CLASSES.map(c => [String(c), Math.round((c * span) / LIB.SPAN)])];
    for (const [cls, px] of sizes) {
      const s = await p2.evaluate(([f, sz, c]) => window.compose(f, sz, c), [d.frames, px, COLS]);
      const file = `sheet-${cls}.png`;
      write(path.join(dir, file), s.png);
      sheets[cls] = {
        file: `${rel}/${file}`,
        framePx: px,
        w: s.w,
        h: s.h,
        rects: s.rects,
        sha256: sha(path.join(dir, file))
      };
    }
    const g = sheets['256'].framePx;
    for (const [px, lab, file] of [
      [g, 'gameplay 256', 'contact-256.png'],
      [Math.round(master / 2), 'master (shown at 1/2)', 'contact-master.png']
    ]) {
      const png = await p2.evaluate(
        ([f, s, c, l, m, sc]) => window.contact(f, s, c, l, m, sc),
        [
          d.frames,
          px,
          COLS,
          `${faction} ${name} (${d.info.key}) - ${lab} - ${FRAMES} frames, ${d.info.mode}, span ${span} m`,
          d.muzzle,
          px / master
        ]
      );
      write(path.join(dir, file), png);
    }
  } finally {
    await b2.close();
  }
  const KEY = keyOf(name, spec),
    fbxOf = k => (CLIP_FILES[k] ? 'Assets/animations/' + CLIP_FILES[k][0] + '.fbx' : null),
    blend = LIB.blends && LIB.blends[KEY],
    clipFile = blend ? null : fbxOf(KEY);
  /* A blend's sources: both FBX takes and the blend module, so sync rebakes it when any of them changes. */
  const blendFiles = blend ? [fbxOf(blend.legs), fbxOf(blend.upper), blendModule] : [];
  const inputs = [
    'Assets/soldiers/' + d.info.model,
    'Assets/soldiers/' + d.info.model.replace(/\.fbx$/, '.json'),
    'Assets/weapons/' + d.info.weapon,
    clipFile,
    ...blendFiles
  ].filter(f => f && fs.existsSync(path.join(repo, f)));
  const dt = d.info.duration / FRAMES;
  const F = (manifest.factions[faction] = manifest.factions[faction] || {
    label: (LIB.roles[ROLE].labels || {})[faction] || LIB.factions[faction].label,
    clips: {}
  });
  F.model = d.info.model;
  F.weapon = d.info.weapon;
  /* A staged motion file (--anim-dir) is not in the repo: its own hash and the fact it was staged are kept. */
  const staged =
    ANIM_DIR && clipFile && fs.existsSync(path.join(ANIM_DIR, path.basename(clipFile)))
      ? {
          file: path.basename(clipFile),
          sha256: crypto
            .createHash('sha256')
            .update(fs.readFileSync(path.join(ANIM_DIR, path.basename(clipFile))))
            .digest('hex')
        }
      : undefined;
  F.clips[name] = {
    clipKey: d.info.key,
    staged,
    clipFile: clipFile,
    stance: spec.stance,
    path: spec.path,
    playback: d.info.mode,
    loop: d.info.mode !== 'once',
    duration: +d.info.duration.toFixed(4),
    frames: FRAMES,
    timestamps: Array.from({ length: FRAMES }, (_, k) => +((k + 1) * dt).toFixed(4)),
    groundSpeed: +d.info.speed.toFixed(4),
    strideM: +d.info.stride.toFixed(4),
    mirrorCycle: d.info.mirror || undefined,
    blend: blend ? { legs: fbxOf(blend.legs), upper: fbxOf(blend.upper), module: blendModule } : undefined,
    spanM: span,
    sheets,
    contact: { gameplay: `${rel}/contact-256.png`, master: `${rel}/contact-master.png` },
    muzzleMasterPx: d.muzzle,
    follow: d.info.follow,
    rootMasterPx: d.info.follow ? d.info.offsets : null,
    events:
      d.info.mode === 'once'
        ? [
            { t: 0, name: 'start' },
            { t: +d.info.duration.toFixed(4), name: 'end' }
          ]
        : [],
    inputs: Object.fromEntries(inputs.map(f => [f, hashOf(f)])),
    bakedAt: commit
  };
  console.log(
    faction,
    name,
    d.info.key,
    'unique',
    d.info.uniqueFrames + '/' + FRAMES,
    d.info.mode,
    d.info.duration.toFixed(2) + 's',
    'span',
    span,
    d.info.unstable ? 'unstable-retries ' + d.info.unstable : ''
  );
  return d.info.uniqueFrames;
}

const queue = jobs.slice(),
  failures = [];
await Promise.all(
  Array.from({ length: Math.min(WORKERS, queue.length) }, async () => {
    for (let j; (j = queue.shift()); ) {
      try {
        await bakeOne(j[0], j[1]);
      } catch (e) {
        failures.push(j.join(':') + ' ' + String(e.message).slice(0, 300));

        console.log('FAIL', j.join(':'), String(e.message).slice(0, 300));
      }
    }
  })
);

/* Stable order so a rebake of the same inputs writes the same manifest. */
for (const f of Object.keys(manifest.factions)) {
  const c = manifest.factions[f].clips;
  manifest.factions[f].clips = Object.fromEntries(
    Object.keys(c)
      .sort()
      .map(k => [k, c[k]])
  );
}
manifest.factions = Object.fromEntries(
  Object.keys(manifest.factions)
    .sort()
    .map(k => [k, manifest.factions[k]])
);

/* Animated preview (gameplay and master/2) and a contact-sheet index, one page each. */
const preview = `<!doctype html><meta charset="utf-8"><title>BRAID sprite library preview</title>
<style>body{background:#5b6640;color:#fff;font:13px sans-serif}div.c{display:inline-block;margin:6px;text-align:center;vertical-align:top}canvas{background:#6b7650;display:block;margin:4px auto}h2{clear:both}</style>
<p>BRAID ${ROLE} sprite library, source ${commit.slice(0, 8)}${dirty ? ' (dirty)' : ''}. Gameplay 256 class, then master at half size (?master=1). Locomotion plays by distance at the clip's ground speed; once-clips replay with a 0.8 s pause.</p>
<div id="root"></div><script>
const F=${JSON.stringify(Object.fromEntries(Object.entries(manifest.factions).map(([f, v]) => [f, v.clips])))};const big=/master=1/.test(location.search);const root=document.getElementById('root');
for(const [fac,clips] of Object.entries(F)){const h=document.createElement('h2');h.textContent=fac;root.append(h);
for(const [name,c] of Object.entries(clips)){const s=big?c.sheets.master:c.sheets['256'];const im=new Image();im.src=s.file;const d=document.createElement('div');d.className='c';
 const cv=document.createElement('canvas');const show=big?Math.round(s.framePx/2):s.framePx;cv.width=cv.height=show;d.append(cv,document.createTextNode(name+' ('+c.playback+')'));root.append(d);
 const t0=performance.now();(function f(){const t=(performance.now()-t0)/1000;let k;
  if(c.playback==='distance'){k=Math.floor((t*c.groundSpeed/c.strideM)*c.frames)%c.frames;}
  else if(c.playback==='once'){k=Math.min(c.frames-1,Math.floor((t%(c.duration+0.8))/c.duration*c.frames));}
  else k=Math.floor((t/c.duration)*c.frames)%c.frames;
  const r=s.rects[k];const g=cv.getContext('2d');g.clearRect(0,0,show,show);if(im.complete)g.drawImage(im,r[0],r[1],r[2],r[3],0,0,show,show);requestAnimationFrame(f);})();}}
</script>`;
fs.writeFileSync(path.join(outDir, 'preview.html'), preview);
const index = `<!doctype html><meta charset="utf-8"><title>BRAID sprite library contact sheets</title>
<style>body{background:#333;color:#eee;font:13px sans-serif}img{max-width:100%;display:block;margin:4px 0 18px}</style>
<p>Contact sheets, gameplay 256 class. Source ${commit.slice(0, 8)}. Pivot cross and red muzzle dot on every frame.</p>
${Object.entries(manifest.factions)
  .map(
    ([f, v]) =>
      `<h2>${f}: ${v.label}</h2>` +
      Object.entries(v.clips)
        .map(
          ([n, c]) =>
            `<h3>${n} (${c.clipKey}, ${c.playback})</h3><img src="${c.contact.gameplay}" loading="lazy">`
        )
        .join('\n')
  )
  .join('\n')}`;
fs.writeFileSync(path.join(outDir, 'index.html'), index);
manifest.preview = 'preview.html';
manifest.index = 'index.html';
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + '\n');
console.log('wrote', path.relative(repo, outDir), 'jobs', jobs.length, 'failures', failures.length);
if (failures.length) process.exitCode = 1;
