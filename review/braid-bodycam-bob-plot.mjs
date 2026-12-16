// bobplot.mjs IN.json SHIFT_PREFIX OUT.png : the recorded bob offset (x sway, y bob, CSS px) per drawn frame by
// phase, above the paused on/off frame pair.
import fs from 'fs';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);
const [inp, shift, out] = process.argv.slice(2);
const o = JSON.parse(fs.readFileSync(inp, 'utf8'));
const rec = o.rec.filter(r => r.ph !== 'load');
const W = 1400, H = 300, pad = 40, n = rec.length, sx = i => pad + (i / (n - 1)) * (W - 2 * pad), sy = v => H / 2 - v * 18;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" style="background:#fff;font:12px system-ui">`;
for (let v = -6; v <= 6; v += 2) svg += `<line x1="${pad}" x2="${W - pad}" y1="${sy(v)}" y2="${sy(v)}" stroke="${v ? '#eee' : '#999'}"/><text x="4" y="${sy(v) + 4}">${v}</text>`;
let last = null;
rec.forEach((r, i) => {
  if (r.ph !== last) {
    svg += `<line x1="${sx(i)}" x2="${sx(i)}" y1="20" y2="${H - 10}" stroke="#ccc"/><text x="${sx(i) + 3}" y="16">${r.ph}${r.aim ? ' (aim)' : ''}</text>`;
    last = r.ph;
  }
});
const path = k => 'M' + rec.map((r, i) => `${sx(i).toFixed(1)},${sy(r[k]).toFixed(1)}`).join(' L');
svg += `<path d="${path('x')}" fill="none" stroke="#c0392b" stroke-width="1.5"/><path d="${path('y')}" fill="none" stroke="#2c6fbb" stroke-width="1.5"/>`;
svg += `<text x="${W - 300}" y="${H - 14}"><tspan fill="#c0392b">x: side sway</tspan>  <tspan fill="#2c6fbb">y: vertical bob</tspan> (CSS px, view short side ${rec[0].short} px; one point per drawn frame)</text></svg>`;
const img = f => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const html = `<body style="margin:0;background:#fff;font:13px system-ui"><div id=w style="display:inline-block;padding:6px">${svg}<div style="display:flex;gap:6px;margin-top:6px"><figure style="margin:0"><img width=690 src="${img(shift + '-on.png')}"><figcaption>sprint, paused, bob on</figcaption></figure><figure style="margin:0"><img width=690 src="${img(shift + '-off.png')}"><figcaption>same paused frame, bob off (HUD in place; world shifted back)</figcaption></figure></div></div></body>`;
const b = await chromium.launch({ executablePath: process.env.CHROME, env: { ...process.env, HOME: '/tmp' }, args: ['--no-sandbox', '--no-zygote', '--single-process', '--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport: { width: 1420, height: 1000 } });
await p.setContent(html);
await p.locator('#w').screenshot({ path: out });
await b.close();
console.log(out);
