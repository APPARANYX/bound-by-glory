/* The ground's painter off the page's thread (live.script runs this in the page at each battle's start): the
   bundle's factory in a Web Worker, on OffscreenCanvas (canvas.js workerCanvasHost), so the game's frames never
   wait for a tile. window.__paint answers as the page's own painter does (battle.js paint and blobs): paint(q)
   gives {blob: id} at once, and blobs() lists what came since: [id, url, revision], or with url '' and, while its
   sheets load, {need}. Ids count down from -1, apart from the page's painter's.
   Returns 'worker', or 'page' when this browser cannot (the caller then starts the page's painter). If the
   worker fails later, back() goes on with the page's: the battle's impacts are replayed on it, and what was
   being painted is asked for again. */
(function (opts) {
  if (window.__paint && window.__paint.stop) window.__paint.stop();
  const able =
    typeof OffscreenCanvas !== 'undefined' &&
    OffscreenCanvas.prototype.convertToBlob &&
    typeof createImageBitmap !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    new OffscreenCanvas(1, 1).getContext('2d');
  if (!able) return 'page';
  /* In the worker: every request answered once, in {id, out, png}: out is paint()'s own answer, png the picture
     when there is one. */
  const serve = function (factory) {
    let tick;
    const waiting = new Map();
    self.onmessage = e => {
      const d = e.data;
      if (d.opts !== undefined) {
        tick = factory(d.opts);
        tick.made = (blob, png) => {
          const w = waiting.get(blob);
          waiting.delete(blob);
          self.postMessage({ id: w.id, out: w.out, png });
        };
        return;
      }
      const out = JSON.parse(tick.paint(d.q));
      if (d.trace) console.log('BRAID tile paint', d.trace, d.id, out.blob, out.rev);
      if (out.blob) waiting.set(out.blob, { id: d.id, out });
      else self.postMessage({ id: d.id, out });
    };
  };
  let worker;
  try {
    const url = URL.createObjectURL(
      new Blob(['(' + serve.toString() + ')(' + window.__braid_factory.toString() + ');'], {
        type: 'text/javascript'
      })
    );
    worker = new Worker(url);
    URL.revokeObjectURL(url);
  } catch (e) {
    return 'page';
  }
  const flying = new Set(),
    impacts = []; // for back()
  let made = [],
    last = 0,
    page = null;
  const stop = () => {
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    for (const m of made) if (m[1]) URL.revokeObjectURL(m[1]);
    made = [];
  };
  const back = why => {
    if (page) return;
    console.warn('BRAID ground painter: back on the page (' + why + ')');
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    page = window.__braid_factory(opts);
    for (const q of impacts) page.paint(q);
    for (const id of flying) made.push([id, '']);
    flying.clear();
  };
  worker.onmessage = e => {
    const { id, out, png } = e.data;
    flying.delete(id);
    if (out.need) made.push([id, '', 0, out]);
    else made.push([id, png ? URL.createObjectURL(png) : '', out.rev || 0]);
  };
  worker.onerror = e => {
    if (e.preventDefault) e.preventDefault();
    back((e.message || 'error') + ' ' + (e.lineno || 0));
  };
  worker.postMessage({ opts: JSON.stringify(Object.assign(JSON.parse(opts), { __base: document.baseURI })) });
  window.__paint = {
    paint(q) {
      if (page) return page.paint(q);
      const id = --last;
      flying.add(id);
      const request = JSON.parse(q);
      if (request.impacts) impacts.push(q);
      worker.postMessage({ id, q, trace: request.trace && q });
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
