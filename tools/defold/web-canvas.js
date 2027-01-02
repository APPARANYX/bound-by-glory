/* In the browser (HTML5): its own document and canvas. Terrain pictures load from the page's
   sprites/terrain/ folder as real images (the browser's canvas draws only those); any other picture
   (atlas.js's men, which the game draws itself) counts as loaded with no pixels, so the bundle never
   fetches the men's sheets. */
/* The same in a worker of the page's (page-paint.js), which has no document: OffscreenCanvas for its canvases,
   and each sheet fetched and decoded there. A sheet is an OffscreenCanvas with an <img>'s fields, as the
   painters draw it, measure it and wait on it; base: the page's address, which its sheets are relative to. */
function workerCanvasHost(base) {
  let loading = 0;
  function WorkerImage() {
    const img = new OffscreenCanvas(1, 1);
    let src = '',
      generation = 0;
    img.complete = true;
    img.naturalWidth = img.naturalHeight = 0;
    Object.defineProperty(img, 'src', {
      get: () => src,
      set(url) {
        src = String(url);
        const current = ++generation;
        if (!img.complete) loading--;
        if (!/^sprites\/terrain\//.test(src)) {
          img.complete = true;
          img.naturalWidth = img.naturalHeight = 1;
          Promise.resolve().then(() => current === generation && img.onload && img.onload());
          return;
        }
        loading++;
        img.complete = false;
        // Only the current request can publish pixels or signal readiness.
        // A decode already in flight still owns its bitmap until close().
        async function decode(file) {
          let ok = false;
          try {
            const response = await self.fetch(new URL(file, base));
            if (!response.ok) throw new Error(file + ' ' + response.status);
            const bytes = await response.blob();
            if (current !== generation) return;
            const bitmap = await self.createImageBitmap(bytes);
            try {
              if (current !== generation) return;
              img.width = bitmap.width;
              img.height = bitmap.height;
              img.getContext('2d').drawImage(bitmap, 0, 0);
              img.naturalWidth = bitmap.width;
              img.naturalHeight = bitmap.height;
              ok = true;
            } finally {
              bitmap.close();
            }
          } catch (e) {
            if (current !== generation) return;
            img.naturalWidth = img.naturalHeight = 0;
            console.warn('BRAID no terrain sheet ' + file + ': ' + e.message);
          }
          img.complete = true;
          try {
            const then = ok ? img.onload : img.onerror;
            if (then) then.call(img);
          } finally {
            loading--;
          }
        }
        decode(src);
      }
    });
    return img;
  }
  return {
    document: { createElement: () => new OffscreenCanvas(300, 150) },
    Image: WorkerImage,
    ready: () => loading === 0
  };
}
function webCanvasHost(base) {
  const doc = typeof self !== 'undefined' && self.document;
  function StubImage() {
    this.complete = true;
    this.width = this.height = this.naturalWidth = this.naturalHeight = 1;
  }
  if (!doc && base && typeof OffscreenCanvas !== 'undefined') return workerCanvasHost(base);
  if (!doc)
    return {
      document: { createElement: () => ({ getContext: () => null }) },
      Image: StubImage,
      ready: () => false
    };
  let loading = 0;
  const real = Object.getOwnPropertyDescriptor(self.HTMLImageElement.prototype, 'src');
  function WebImage() {
    const img = new self.Image();
    let pending = null,
      generation = 0,
      stub = false;
    Object.defineProperty(img, 'src', {
      configurable: true,
      get: () => real.get.call(img),
      set(url) {
        url = String(url);
        const current = ++generation;
        if (pending) pending();
        if (/^sprites\/terrain\//.test(url)) {
          if (stub) {
            for (const k of ['naturalWidth', 'naturalHeight', 'width', 'height', 'complete']) delete img[k];
            stub = false;
          }
          loading++;
          // Retire both listeners on either outcome, before an onload
          // callback can assign the next picture.
          function done() {
            if (pending !== done) return;
            pending = null;
            loading--;
            img.removeEventListener?.('load', done, true);
            img.removeEventListener?.('error', done, true);
          }
          pending = done;
          img.addEventListener('load', done, true);
          img.addEventListener('error', done, true);
          try {
            return real.set.call(img, url);
          } catch (e) {
            done();
            throw e;
          }
        }
        stub = true;
        for (const k of ['naturalWidth', 'naturalHeight', 'width', 'height'])
          Object.defineProperty(img, k, { value: 1, configurable: true });
        Object.defineProperty(img, 'complete', { value: true, configurable: true });
        Promise.resolve().then(() => current === generation && img.onload && img.onload());
      }
    });
    return img;
  }
  return { document: doc, Image: WebImage, ready: () => loading === 0 };
}

// The browser and OffscreenCanvas can downsample a non-overlapping
// rectangle of their own surface. Keep the level positions in water.lua:
// 512 on the left, then 256, 128, ... 1 in the right column.
function webWaterMips(target, image) {
  const g = target.getContext('2d');
  g.drawImage(image, 0, 0, 512, 512);
  let x = 0,
    y = 0;
  for (let size = 256; size >= 1; size /= 2) {
    const top = 512 - 2 * size;
    g.drawImage(target, x, y, size * 2, size * 2, 512, top, size, size);
    x = 512;
    y = top;
  }
}
