'use strict';
/* BRAID generals Lab arms for CI: meeting seed 7 and defense, all five switches off vs on.
   Asserts resolved switches, a fresh brief, battle advance, reset, and no page/console errors. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = process.env.BRAID_LAB_ROOT || process.cwd();
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.mp3':'audio/mpeg', '.ogg':'audio/ogg' };
const server = http.createServer((req,res)=>{
  const url = new URL(req.url, 'http://127.0.0.1');
  const file = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, {'content-type': types[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
const switches = ['axisLedger','defendObserve','pullBackObserve','evidenceAge','ownForceReports'];
async function arm(browser, base, scenario, on) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const q = new URLSearchParams({scenario, seed:'7'});
  if (on) switches.forEach(k => q.set(k,'1'));
  await page.goto(`${base}/braid/lab.html?${q}`, {waitUntil:'domcontentloaded', timeout:60000});
  await page.waitForFunction(() => window.braidLab && window.braidLab.battle(), null, {timeout:60000});
  const read = () => page.evaluate(() => {
    const b = window.braidLab.battle();
    return {
      time:b.time, scenario:document.querySelector('#scenario').value, seed:document.querySelector('#seed').value,
      flags:{axisLedger:!!b.rt.flags.axisLedger, defendObserve:!!b.rt.flags.defendObserve,
        pullBackObserve:!!b.rt.flags.pullBackObserve, evidenceAge:!!b.rt.flags.evidenceAge,
        ownForceReports:!!b.rt.cfg.ownForceReports},
      brief:(document.querySelector('#brief')?.textContent || '').trim(),
      plans:(b.rt.plans || []).filter(Boolean).length,
      traces:(b.rt.traces || []).length
    };
  });
  let state = await read();
  for (const k of switches) if (state.flags[k] !== on) throw new Error(`${scenario} ${on?'on':'off'}: ${k}=${state.flags[k]}`);
  if (state.scenario !== scenario || state.seed !== '7') throw new Error(`${scenario}: wrong setup ${JSON.stringify(state)}`);
  if (!state.brief || state.plans < 1) throw new Error(`${scenario} ${on?'on':'off'}: no fresh brief/plans`);
  await page.evaluate(() => window.braidLab.skipTo(120));
  state = await read();
  if (!(state.time >= 119)) throw new Error(`${scenario} ${on?'on':'off'}: battle only reached ${state.time}`);
  await page.click('#reset');
  await page.waitForFunction(() => window.braidLab.battle() && window.braidLab.battle().time < 5, null, {timeout:30000});
  state = await read();
  for (const k of switches) if (state.flags[k] !== on) throw new Error(`${scenario} reset: ${k}=${state.flags[k]}`);
  if (!state.brief) throw new Error(`${scenario} reset: brief missing`);
  if (errors.length) throw new Error(`${scenario} ${on?'on':'off'} errors:\n${errors.join('\n')}`);
  console.log(`ok ${scenario} seed 7 switches ${on?'all on':'all off'} brief/plans/advance/reset clean`);
  await page.close();
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const scenario of ['meeting','defense']) for (const on of [false,true]) await arm(browser,base,scenario,on);
  } finally { await browser.close(); server.close(); }
})().catch(e=>{ console.error(e.stack || e); process.exit(1); });
