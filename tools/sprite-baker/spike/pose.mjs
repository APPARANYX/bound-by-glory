import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  repo = path.resolve(here, '../../..');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const browser = await chromium.launch({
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
const page = await browser.newPage();
page.on('console', m => {
  if (m.type() === 'error') console.log('console:', m.text().slice(0, 200));
});
await page.route('http://bake.local/**', async r => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname);
  const f = p.startsWith('/spike/') ? path.join(here, p.slice(7).split('?')[0]) : path.join(repo, p);
  try {
    await r.fulfill({
      body: fs.readFileSync(f),
      contentType: f.endsWith('.html')
        ? 'text/html'
        : f.endsWith('.js')
          ? 'text/javascript'
          : 'application/octet-stream'
    });
  } catch (e) {
    await r.fulfill({ status: 404, body: '' });
  }
});
await page.goto('http://bake.local/spike/pose.html?' + (process.argv[2] || ''));
await page.waitForFunction(() => window.__done, null, { timeout: 120000 });
const d = await page.evaluate(() => window.__done);
if (d.error) {
  console.log('ERROR', d.error);
  process.exitCode = 1;
} else {
  console.log(JSON.stringify(d.info));
  fs.mkdirSync(path.join(here, 'out'), { recursive: true });
  d.frames.forEach((u, k) =>
    fs.writeFileSync(path.join(here, 'out', 'f' + k + '.png'), Buffer.from(u.split(',')[1], 'base64'))
  );
}
await browser.close();
