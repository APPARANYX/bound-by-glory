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
    let src = '';
    img.complete = true;
    img.naturalWidth = img.naturalHeight = 0;
    Object.defineProperty(img, 'src', {
      get: () => src,
      set(url) {
        src = String(url);
        if (!/^sprites\/terrain\//.test(src)) {
          img.naturalWidth = img.naturalHeight = 1;
          Promise.resolve().then(() => img.onload && img.onload());
          return;
        }
        loading++;
        img.complete = false;
        self
          .fetch(new URL(src, base))
          .then(r => {
            if (!r.ok) throw new Error(src + ' ' + r.status);
            return r.blob();
          })
          .then(b => self.createImageBitmap(b))
          .then(bitmap => {
            img.width = img.naturalWidth = bitmap.width;
            img.height = img.naturalHeight = bitmap.height;
            img.getContext('2d').drawImage(bitmap, 0, 0);
            bitmap.close();
            return true;
          })
          .catch(e => {
            console.warn('BRAID no terrain sheet ' + src + ': ' + e.message);
            return false;
          })
          .then(ok => {
            img.complete = true;
            try {
              const then = ok ? img.onload : img.onerror;
              if (then) then.call(img);
            } finally {
              loading--;
            }
          });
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
    Object.defineProperty(img, 'src', {
      configurable: true,
      get: () => real.get.call(img),
      set(url) {
        url = String(url);
        if (/^sprites\/terrain\//.test(url)) {
          loading++;
          img.addEventListener('load', () => loading--, { once: true });
          img.addEventListener('error', () => loading--, { once: true });
          return real.set.call(img, url);
        }
        for (const k of ['naturalWidth', 'naturalHeight', 'width', 'height'])
          Object.defineProperty(img, k, { value: 1, configurable: true });
        Object.defineProperty(img, 'complete', { value: true, configurable: true });
        Promise.resolve().then(() => img.onload && img.onload());
      }
    });
    return img;
  }
  return { document: doc, Image: WebImage, ready: () => loading === 0 };
}
