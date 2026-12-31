/* The ground's painter off the page's thread (live.script runs this in the page at each battle's start): the
   bundle's factory in a Web Worker, on OffscreenCanvas (web-canvas.js workerCanvasHost), so the game's frames never
   wait for a tile. window.__paint answers as the page's own painter does (battle.js paint and blobs): paint(q)
   gives {blob: id} at once, and blobs() lists [id, url, revision]. Cropped tiles append false and
   [left, bottom]. While sheets load, the reply has an empty URL and {need}. IDs count down from -1.
   Returns 'worker', or 'page' when this browser cannot (the caller then starts the page's painter). If the
   worker fails later, back() goes on with the page's: the battle's impacts are replayed on it, and what was
   being painted is asked for again. */
(function (opts) {
  if (window.__paint && window.__paint.stop) window.__paint.stop();
  const able =
    typeof OffscreenCanvas !== 'undefined' &&
    OffscreenCanvas.prototype.convertToBlob &&
    typeof createImageBitmap !== 'undefined' &&
    typeof Worker !== 'undefined';
  if (!able) return 'page';
  /* In the worker: every request answered once, in {id, out, png}: out is paint()'s own answer, png the picture
     when there is one. */
  const serve = function (factory) {
    // Keep a two-pixel transparent apron for linear sampling.
    // Only crop storage: never resample artwork or change the logical tile footprint.
    function trimOverlay(c, q, out) {
      if (
        !q ||
        q.overview ||
        !q.trim ||
        !q.L ||
        (q.layer !== 'tops' && q.layer !== 'over') ||
        !c.convertToBlob ||
        c.width !== 512 ||
        c.height !== 512
      )
        return c;
      try {
        const pixels = c.getContext('2d').getImageData(0, 0, 512, 512).data;
        let left = 512,
          right = -1,
          top = 512,
          bottom = -1;
        for (let y = 0; y < 512; y++) {
          const start = y * 2048 + 3;
          let x = 0;
          while (x < 512 && !pixels[start + x * 4]) x++;
          if (x === 512) continue;
          left = Math.min(left, x);
          top = Math.min(top, y);
          bottom = y;
          x = 511;
          while (!pixels[start + x * 4]) x--;
          right = Math.max(right, x);
        }
        if (right < 0) {
          left = top = 0;
          right = bottom = 1;
        }
        // Even dimensions keep the pivot at a pixel boundary.
        left = Math.max(0, (left - 2) & ~1);
        top = Math.max(0, (top - 2) & ~1);
        const w = Math.min(512, (right + 4) & ~1) - left;
        const h = Math.min(512, (bottom + 4) & ~1) - top;
        if (w * h > 512 * 512 * 0.85) return c;
        const tile = new OffscreenCanvas(w, h);
        tile.getContext('2d').drawImage(c, left, top, w, h, 0, 0, w, h);
        out.trim = [left, 512 - top - h];
        out.w = w;
        out.h = h;
        return tile;
      } catch (_) {
        // Readback may be unavailable. The original painter remains authoritative.
        return c;
      }
    }
    let tick;
    const waiting = new Map();
    self.onmessage = e => {
      const d = e.data;
      if (d.opts !== undefined) {
        tick = factory(d.opts);
        tick.trimOverlay = trimOverlay;
        tick.made = (blob, png) => {
          const w = waiting.get(blob);
          waiting.delete(blob);
          self.postMessage({ id: w.id, out: w.out, png });
        };
        return;
      }
      const out = JSON.parse(tick.paint(d.q));
      if (out.blob) waiting.set(out.blob, { id: d.id, out });
      else self.postMessage({ id: d.id, out });
    };
  };
  let worker, url;
  try {
    if (!new OffscreenCanvas(1, 1).getContext('2d')) return 'page';
    url = URL.createObjectURL(
      new Blob(['(' + serve.toString() + ')(' + window.__braid_factory.toString() + ');'], {
        type: 'text/javascript'
      })
    );
    worker = new Worker(url);
    worker.postMessage({
      opts: JSON.stringify(Object.assign(JSON.parse(opts), { __base: document.baseURI }))
    });
  } catch (e) {
    if (worker) worker.terminate();
    return 'page';
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
  const flying = new Set(),
    impacts = []; // for back()
  let made = [],
    last = 0,
    page = null;
  const stop = () => {
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    for (const m of made) if (m[1]) URL.revokeObjectURL(m[1]);
    made = [];
  };
  const back = why => {
    if (page) return;
    console.warn('BRAID ground painter: back on the page (' + why + ')');
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    page = window.__braid_factory(opts);
    for (const q of impacts) page.paint(q);
    for (const id of flying) made.push([id, '']);
    flying.clear();
  };
  worker.onmessage = e => {
    const { id, out, png } = e.data;
    if (!flying.has(id)) return;
    // A rejected convertToBlob cannot be retried indefinitely on the
    // same worker. Let the page take over, retaining the edit history.
    if (out.blob && !png) return back('picture encoding');
    // Keep the request outstanding until we have a usable answer. On
    // failure the page can then retry it with every other pending layer.
    try {
      if (out.need || out.cropRuns) made.push([id, '', 0, out]);
      else {
        const reply = [id, png ? URL.createObjectURL(png) : '', out.rev || 0];
        if (out.trim) reply.push(false, out.trim);
        made.push(reply);
      }
      flying.delete(id);
    } catch (e) {
      back('picture transfer');
    }
  };
  worker.onerror = e => {
    if (e.preventDefault) e.preventDefault();
    back((e.message || 'error') + ' ' + (e.lineno || 0));
  };
  worker.onmessageerror = () => back('unreadable reply');
  window.__paint = {
    paint(q) {
      if (page) return page.paint(q);
      const id = --last;
      flying.add(id);
      if (JSON.parse(q).impacts) impacts.push(q);
      try {
        worker.postMessage({ id, q });
      } catch (e) {
        back('request transfer');
      }
      return '{"blob":' + id + '}';
    },
    blobs() {
      const list = made;
      made = [];
      return JSON.stringify(page ? list.concat(JSON.parse(page.blobs())) : list);
    },
    back,
    stop
  };
  return 'worker';
});
