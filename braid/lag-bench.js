/* BRAID Lab lag test (Ivan 2026-12-20, after the reinforcement runs on #1078): one button, like the GPU test,
 * that plays the same battle under each sim setting and takes a snapshot at the start, the middle and late in
 * the battle. Sim on the page (the old path) against the sim in a worker, with and without reinforcements.
 *
 * Each setting is its own page load (the flags are read at load): the plan and results live in sessionStorage
 * and the page reloads itself with the next setting. A setting whose page dies part way (an iPhone memory
 * reset) is recorded as "page reset" and the test goes on.
 *
 * For each snapshot the battle skips to that battle time with nothing drawn (how fast it gets there is the
 * sim's own load: battle seconds per real second), then at 1x on the map at fit for a few seconds of frames:
 * frame times, slow frames, draw time and texture memory (BraidGL.stats), men alive. Nothing here changes the
 * battle. ?benchQuick=1 runs a short version, to check the test itself.
 */
(function () {
  'use strict';
  var KEY = 'braidLagBench',
    QUICK = /[?&]benchQuick=1(&|$)/.test(location.search),
    TIMES = QUICK ? [10, 30, 60] : [60, 600, 1100], // battle seconds of the three snapshots (a battle is 1200 s)
    LABELS = ['start', 'middle', 'late'],
    SETTLE_S = 2,
    MEASURE_S = QUICK ? 3 : 8,
    FLAGS = /^(simWorker|respawn|seed|hitchLog|benchQuick)$/;
  var ARMS = [
    { id: 'page-reinf', label: 'Sim on page (old), reinforcements', q: 'simWorker=0' },
    { id: 'worker-reinf', label: 'Sim in worker (new), reinforcements', q: 'simWorker=1' },
    { id: 'worker-none', label: 'Sim in worker (new), no reinforcements', q: 'simWorker=1&respawn=0' }
  ];

  function load() {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || 'null');
    } catch (e) {
      return null;
    }
  }
  function save(plan) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(plan));
    } catch (e) {}
  }
  function clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch (e) {}
  }
  function urlFor(arm, plan) {
    var keep = (plan.base || '')
      .replace(/^\?/, '')
      .split('&')
      .filter(function (kv) {
        return kv && !FLAGS.test(kv.split('=')[0]);
      });
    return (
      location.pathname +
      '?' +
      keep.concat(['seed=' + plan.seed], arm.q.split('&'), QUICK ? ['benchQuick=1'] : []).join('&')
    );
  }
  function wait(ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  }
  function el(id) {
    return document.getElementById(id);
  }
  function lab() {
    return window.braidLab || null;
  }
  function glStats(reset) {
    try {
      return typeof BraidGL !== 'undefined' && BraidGL.stats ? BraidGL.stats(reset) : null;
    } catch (e) {
      return null;
    }
  }
  function setSpeed(v) {
    var sel = el('speed');
    if (!sel) return;
    for (var i = 0; i < sel.options.length; i++)
      if (+sel.options[i].value === v) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event('change'));
        return;
      }
  }
  function battleNow() {
    var L = lab(),
      b = L && L.battle();
    if (!b) return null;
    var alive = 0;
    for (var id in b.bodies) if (b.bodies[id].alive) alive++;
    return { t: b.time, ended: b.ended, alive: alive };
  }

  function measure(ms) {
    return new Promise(function (done) {
      var times = [],
        last = 0,
        end = performance.now() + ms;
      glStats(true);
      function tick(now) {
        if (last) times.push(now - last);
        last = now;
        if (now < end) return void requestAnimationFrame(tick);
        var s = times.slice().sort(function (a, b) {
            return a - b;
          }),
          pick = function (q) {
            return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(1) : null;
          },
          sum = times.reduce(function (a, b) {
            return a + b;
          }, 0),
          gl = glStats(false);
        done({
          fps: +((times.length * 1000) / Math.max(1, sum)).toFixed(1),
          avgMs: times.length ? +(sum / times.length).toFixed(1) : null,
          p95Ms: pick(0.95),
          worstMs: s.length ? +s[s.length - 1].toFixed(1) : null,
          slow40: times.filter(function (t) {
            return t > 40;
          }).length,
          drawMs: gl ? gl.drawMs : null,
          sheetsMB: gl && gl.ktx2 ? gl.ktx2.MB : null,
          canvasMB: gl && gl.plain ? gl.plain.MB : null
        });
      }
      requestAnimationFrame(tick);
    });
  }

  async function runArm(plan) {
    var arm = ARMS[plan.i],
      res = { arm: arm.id, label: arm.label, snaps: [] };
    // The Lab builds its battle after load (and the sheet preload may hold the clock): wait for it to exist.
    var t0 = performance.now();
    while (!battleNow() && performance.now() - t0 < 30000) await wait(250);
    var L = lab();
    if (!L || !battleNow()) {
      res.note = 'the Lab did not start a battle';
      return res;
    }
    // The preload bar holds the battle clock, and the worker's ticks are not taken in meanwhile (Kit, ce63315).
    while (L.loading && L.loading() && performance.now() - t0 < 90000) await wait(250);
    L.controls.fit();
    for (var k = 0; k < TIMES.length; k++) {
      overlay(
        'Lag test ' +
          (plan.i + 1) +
          '/' +
          ARMS.length +
          ': ' +
          arm.label +
          ' (skipping to ' +
          TIMES[k] +
          ' s, nothing drawn; a few minutes late in a battle)'
      );
      /* Skip: the same seed played to this snapshot's time as fast as the sim goes, nothing drawn (in the
         worker, or on the page in chunks). Battle seconds per real second is the sim's own load. */
      var sk = await L.skipTo(TIMES[k]),
        w0 = performance.now(),
        now = battleNow();
      // In the worker the skip's tick reaches the page's copy on its next frame: wait for it.
      while (sk && now && now.t < sk.time - 0.05 && performance.now() - w0 < 3000) {
        await wait(50);
        now = battleNow();
      }
      setSpeed(1);
      if (!L.controls.running()) L.controls.toggleRun();
      L.controls.fit();
      overlay('Lag test ' + (plan.i + 1) + '/' + ARMS.length + ': ' + arm.label + ' (' + LABELS[k] + ')');
      await wait(SETTLE_S * 1000);
      var m = await measure(MEASURE_S * 1000),
        after = battleNow() || now || {};
      m.snap = LABELS[k];
      m.battleT = Math.round(after.t || 0);
      m.alive = after.alive;
      m.simX = sk && sk.ms > 50 ? +((sk.time - sk.from) / (sk.ms / 1000)).toFixed(1) : null; // battle s per real s
      m.reached = !!(sk && (sk.time >= TIMES[k] || (now && now.ended)));
      res.snaps.push(m);
      plan.partial = res;
      save(plan);
      if (after.ended) break;
    }
    if (L.controls.running()) L.controls.toggleRun();
    return res;
  }

  function table(plan) {
    var rows = [
      'BRAID lag test · seed ' +
        plan.seed +
        ' · ' +
        plan.started.slice(0, 16).replace('T', ' ') +
        ' UTC' +
        (QUICK ? ' · quick' : ''),
      plan.env,
      '',
      'snap    battle s  alive  fps   avg   p95   worst  >40ms  draw  sheets MB  canvas MB  sim speed x'
    ];
    plan.results.forEach(function (r) {
      rows.push('');
      rows.push(r.label + (r.crashed ? ': PAGE RESET (memory?)' : r.note ? ': ' + r.note : ''));
      (r.snaps || []).forEach(function (m) {
        function c(v, w) {
          v = v == null ? '-' : String(v);
          while (v.length < w) v = ' ' + v;
          return v;
        }
        rows.push(
          (m.snap + '        ').slice(0, 7) +
            c(m.battleT + (m.reached ? '' : '*'), 9) +
            c(m.alive, 7) +
            c(m.fps, 6) +
            c(m.avgMs, 6) +
            c(m.p95Ms, 6) +
            c(m.worstMs, 7) +
            c(m.slow40, 7) +
            c(m.drawMs, 6) +
            c(m.sheetsMB, 11) +
            c(m.canvasMB, 11) +
            c(m.simX, 13)
        );
      });
    });
    rows.push('');
    rows.push('sim speed x: battle seconds per real second while skipping to the snapshot, nothing drawn');
    rows.push('(the sim alone; 1x needs 1, higher = lighter). * the battle ended before that time.');
    return rows.join('\n');
  }

  var box = null;
  function overlay(text, actions) {
    if (!box) {
      box = document.createElement('div');
      box.style.cssText =
        'position:fixed;left:8px;right:8px;top:8px;z-index:100;max-height:85vh;overflow:auto;font:11px/1.4 monospace;' +
        'color:#fff;background:rgba(0,0,0,.85);padding:8px;white-space:pre;border-radius:6px';
      document.body.appendChild(box);
    }
    box.textContent = text;
    (actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.textContent = a[0];
      b.style.cssText = 'margin:8px 8px 0 0;font:13px system-ui';
      b.addEventListener('click', a[1]);
      box.appendChild(document.createElement('br'));
      box.appendChild(b);
    });
  }

  function finish(plan) {
    plan.running = false;
    save(plan);
    var text = table(plan);
    overlay(text, [
      [
        'Copy results',
        function () {
          if (navigator.clipboard) navigator.clipboard.writeText(text);
        }
      ],
      [
        'Close',
        function () {
          clear();
          box.remove();
          box = null;
        }
      ]
    ]);
  }

  async function resume() {
    var plan = load();
    if (!plan) return;
    if (!plan.running) return finish(plan);
    if (plan.inArm === plan.i) {
      // This setting's page died part way: keep what it measured, and go on.
      var p = plan.partial && plan.partial.arm === ARMS[plan.i].id ? plan.partial : { snaps: [] };
      plan.results.push({ arm: ARMS[plan.i].id, label: ARMS[plan.i].label, crashed: true, snaps: p.snaps });
      plan.partial = null;
      plan.i++;
      save(plan);
      if (plan.i >= ARMS.length) return finish(plan);
      return void location.replace(urlFor(ARMS[plan.i], plan));
    }
    plan.inArm = plan.i;
    plan.partial = null;
    save(plan);
    var res;
    try {
      res = await runArm(plan);
    } catch (e) {
      res = { arm: ARMS[plan.i].id, label: ARMS[plan.i].label, note: 'test error: ' + e, snaps: [] };
    }
    plan.results.push(res);
    plan.partial = null;
    plan.i++;
    save(plan);
    if (plan.i >= ARMS.length) return finish(plan);
    location.replace(urlFor(ARMS[plan.i], plan));
  }

  function start() {
    if (
      !confirm(
        'Lag test: ' +
          ARMS.length +
          ' settings (sim on page / in a worker, with and without reinforcements), each run to the start, middle ' +
          'and late battle. Each setting skips to battle time 60, 600 and 1100 s without drawing (the same seed each time), so it can take 20-40 minutes on a phone. The page reloads between settings; leave it ' +
          'in front. Start?'
      )
    )
      return;
    var seedBox = el('seed');
    var plan = {
      running: true,
      started: new Date().toISOString(),
      base: location.search,
      seed: (seedBox && +seedBox.value) || 7,
      env:
        navigator.userAgent.replace(/\s+/g, ' ').slice(0, 120) + ' · ' + screen.width + 'x' + screen.height,
      i: 0,
      inArm: -1,
      results: []
    };
    save(plan);
    location.replace(urlFor(ARMS[0], plan));
  }

  function addButton() {
    var anchor = el('gpuTest') || el('export');
    if (!anchor || el('lagTest')) return;
    var b = document.createElement('button');
    b.id = 'lagTest';
    b.textContent = 'Lag test';
    b.title = 'Runs the battle with the sim on the page and in a worker, with and without reinforcements';
    b.addEventListener('click', function () {
      var plan = load();
      if (plan && plan.running) {
        if (confirm('A lag test is running. Stop it?')) {
          clear();
          location.reload();
        }
        return;
      }
      start();
    });
    anchor.insertAdjacentElement('afterend', b);
  }

  function boot() {
    addButton();
    // ?lagTest=1 starts it from a link (a phone's buttons may sit in a closed drawer).
    if (/[?&]lagTest=1(&|$)/.test(location.search) && !load()) {
      var plan = {
        running: true,
        started: new Date().toISOString(),
        base: location.search.replace(/[?&]lagTest=1/, ''),
        seed: +new URLSearchParams(location.search).get('seed') || 7,
        env:
          navigator.userAgent.replace(/\s+/g, ' ').slice(0, 120) + ' · ' + screen.width + 'x' + screen.height,
        i: 0,
        inArm: -1,
        results: []
      };
      save(plan);
      return void location.replace(urlFor(ARMS[0], plan));
    }
    setTimeout(resume, 1500); // after lab.js has started its battle
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
