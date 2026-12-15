// Phase 1 feasibility spike: one top-down orthographic render of the US paratrooper in headless Chromium,
// through the battle's own Babylon build and FBX loader. Not the baker; see ../RESEARCH.md.
//
//   PLAYWRIGHT_CORE=<path to playwright-core/index.mjs> CHROME=<chromium binary> node tools/sprite-baker/spike/run.mjs
//
// Files are served by request interception (no local server): /spike/* from this folder, everything
// else from the repo root. babylon.js and loaders.js are fetched once from the CDN into this folder
// (git-ignored) at the same pinned version as the battle (9.27.1).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const PIN = '9.27.1';
for (const [file, url] of [
  ['babylon.js', `https://cdn.jsdelivr.net/npm/babylonjs@${PIN}/babylon.js`],
  ['loaders.js', `https://cdn.jsdelivr.net/npm/babylonjs-loaders@${PIN}/babylonjs.loaders.min.js`]
]) {
  const f = path.join(here, file);
  if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer()));
}

/* Single-process flags: in a locked-down Linux sandbox the multi-process renderer never starts
   (navigation times out). SwiftShader gives WebGL2 with no GPU. */
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  env: { ...process.env, HOME: '/tmp' }, // crashpad needs a writable home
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
const page = await browser.newPage();
page.on('console', m => console.log('console:', m.text().slice(0, 200)));
await page.route('http://bake.local/**', async r => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname);
  const f = p.startsWith('/spike/') ? path.join(here, p.slice(7)) : path.join(repo, p);
  const type = f.endsWith('.html')
    ? 'text/html'
    : f.endsWith('.js')
      ? 'text/javascript'
      : 'application/octet-stream';
  try {
    await r.fulfill({ body: fs.readFileSync(f), contentType: type });
  } catch (e) {
    await r.fulfill({ status: 404, body: 'not found' });
  }
});
await page.goto('http://bake.local/spike/spike.html');
await page.waitForFunction(() => window.__done, null, { timeout: 90000 });
const d = await page.evaluate(() => window.__done);
if (d.error) {
  console.log('ERROR', d.error);
  process.exitCode = 1;
} else {
  console.log(JSON.stringify(d.info));
  fs.writeFileSync(path.join(here, 'top.png'), Buffer.from(d.png.split(',')[1], 'base64'));
}
await browser.close();
