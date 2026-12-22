// Called inside the generated game. No timers, DOM or Node dependencies.
/* The browser's canvas, image and document, as far as the Lab's painters use them (terrain-art.js), over
   the native Canvas 2D in braid_ext (canvas_ext.cpp, the global __cv, on canvas_ity). Each context keeps
   its transform here too (getTransform, ellipse); gradients and patterns are applied when they draw, in
   the transform of that moment, as the browser does. An Image's src names a picture the game registered
   (data/terrain/*.png, by its file name); any other src counts as loaded with no pixels (atlas.js's men,
   which the game draws itself). Only for native builds: in the browser the bundle uses the real ones. */
function createCanvasHost(cv) {
  const COMPOSITE = {
    'source-in': 1,
    copy: 2,
    'source-out': 3,
    'destination-in': 4,
    'destination-atop': 7,
    lighter: 10,
    'destination-over': 11,
    'destination-out': 12,
    'source-atop': 13,
    'source-over': 14,
    xor: 15
  };
  const CAP = { butt: 0, square: 1, round: 2 },
    JOIN = { miter: 0, bevel: 1, round: 2 },
    REPEAT = { repeat: 0, 'repeat-x': 1, 'repeat-y': 2, 'no-repeat': 3 };
  const NAMED = {
    black: '#000000',
    white: '#ffffff',
    red: '#ff0000',
    green: '#008000',
    blue: '#0000ff',
    gray: '#808080',
    grey: '#808080',
    yellow: '#ffff00',
    orange: '#ffa500',
    transparent: '#00000000'
  };
  const colors = new Map();
  // A CSS colour to [r, g, b, a] in 0 to 1 (hex 3, 4, 6, 8 digits; rgb(a); hsl(a); a few names).
  function color(text) {
    let c = colors.get(text);
    if (c) return c;
    let s = String(text).trim().toLowerCase();
    if (NAMED[s]) s = NAMED[s];
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length <= 4) h = [...h].map(d => d + d).join('');
      const n = k => parseInt(h.slice(k, k + 2), 16) / 255;
      c = [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
    } else {
      const m = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(s);
      const parts = m ? m[2].split(/[\s,/]+/).filter(Boolean) : [];
      const num = (p, scale) => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
      const alpha = parts.length > 3 ? Math.min(1, Math.max(0, num(parts[3], 1))) : 1;
      if (m && m[1][0] === 'r')
        c = [num(parts[0], 255) / 255, num(parts[1], 255) / 255, num(parts[2], 255) / 255, alpha];
      else if (m) {
        const hue = ((((parseFloat(parts[0]) % 360) + 360) % 360) / 360) * 6,
          sat = num(parts[1], 1),
          lig = num(parts[2], 1),
          q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat,
          p = 2 * lig - q;
        const ch = t => {
          t = (t + 6) % 6;
          return t < 1 ? p + (q - p) * t : t < 3 ? q : t < 4 ? p + (q - p) * (4 - t) : p;
        };
        c = [ch(hue + 2), ch(hue), ch(hue - 2), alpha];
      } else c = [0, 0, 0, 1];
    }
    c = c.map(v => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0));
    colors.set(text, c);
    return c;
  }

  class Gradient {
    constructor(args) {
      this.args = args;
      this.stops = [];
    }
    addColorStop(offset, c) {
      this.stops.push(offset, ...color(c));
    }
  }
  class Pattern {
    constructor(source, repetition) {
      this.source = source;
      this.rep = REPEAT[repetition || 'repeat'] || 0;
      this.matrix = null;
    }
    setTransform(m) {
      this.matrix = m ? [m.a, m.b, m.c, m.d, m.e, m.f] : null;
    }
  }
  function multiply(m, n) {
    return [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5]
    ];
  }
  // The surface id of an image or canvas to draw from (0: nothing to draw, as an unloaded image).
  const surface = s => (s && s.__id) || (s && s.canvas && s.canvas.__id) || 0;

  class Context2D {
    constructor(canvas) {
      this.canvas = canvas;
      this.m = [1, 0, 0, 1, 0, 0];
      this.st = this.fresh();
      this.stack = [];
    }
    fresh() {
      return {
        fillStyle: '#000000',
        strokeStyle: '#000000',
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        miterLimit: 10,
        filter: 'none',
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'low',
        font: '10px sans-serif',
        textAlign: 'start',
        textBaseline: 'alphabetic'
      };
    }
    get id() {
      return this.canvas.__id;
    }
    // Back to a new canvas's state (a resize, as the browser does).
    reset() {
      this.m = [1, 0, 0, 1, 0, 0];
      this.st = this.fresh();
      this.stack = [];
    }
    get fillStyle() {
      return this.st.fillStyle;
    }
    set fillStyle(v) {
      this.st.fillStyle = v;
    }
    get strokeStyle() {
      return this.st.strokeStyle;
    }
    set strokeStyle(v) {
      this.st.strokeStyle = v;
    }
    get globalAlpha() {
      return this.st.globalAlpha;
    }
    set globalAlpha(v) {
      if (!(v >= 0 && v <= 1)) return;
      this.st.globalAlpha = v;
      cv.alpha(this.id, v);
    }
    get globalCompositeOperation() {
      return this.st.globalCompositeOperation;
    }
    set globalCompositeOperation(v) {
      if (!(v in COMPOSITE)) return;
      this.st.globalCompositeOperation = v;
      cv.composite(this.id, COMPOSITE[v]);
    }
    get lineWidth() {
      return this.st.lineWidth;
    }
    set lineWidth(v) {
      if (!(v > 0) || !Number.isFinite(v)) return;
      this.st.lineWidth = v;
      cv.lineWidth(this.id, v);
    }
    get lineCap() {
      return this.st.lineCap;
    }
    set lineCap(v) {
      if (!(v in CAP)) return;
      this.st.lineCap = v;
      cv.lineCap(this.id, CAP[v]);
    }
    get lineJoin() {
      return this.st.lineJoin;
    }
    set lineJoin(v) {
      if (!(v in JOIN)) return;
      this.st.lineJoin = v;
      cv.lineJoin(this.id, JOIN[v]);
    }
    get miterLimit() {
      return this.st.miterLimit;
    }
    set miterLimit(v) {
      if (!(v > 0)) return;
      this.st.miterLimit = v;
      cv.miter(this.id, v);
    }
    // Kept so painters may set and read them; canvas_ity has no filters, smoothing switch or text here.
    get filter() {
      return this.st.filter;
    }
    set filter(v) {
      this.st.filter = v;
    }
    get imageSmoothingEnabled() {
      return this.st.imageSmoothingEnabled;
    }
    set imageSmoothingEnabled(v) {
      this.st.imageSmoothingEnabled = !!v;
    }
    get imageSmoothingQuality() {
      return this.st.imageSmoothingQuality;
    }
    set imageSmoothingQuality(v) {
      this.st.imageSmoothingQuality = v;
    }
    get font() {
      return this.st.font;
    }
    set font(v) {
      this.st.font = v;
    }
    get textAlign() {
      return this.st.textAlign;
    }
    set textAlign(v) {
      this.st.textAlign = v;
    }
    get textBaseline() {
      return this.st.textBaseline;
    }
    set textBaseline(v) {
      this.st.textBaseline = v;
    }
    save() {
      this.stack.push({ st: Object.assign({}, this.st), m: this.m.slice() });
      cv.save(this.id);
    }
    restore() {
      const s = this.stack.pop();
      if (!s) return;
      this.st = s.st;
      this.m = s.m;
      cv.restore(this.id);
    }
    // Transforms.
    put(m) {
      if (!m.every(Number.isFinite)) return;
      this.m = m;
      cv.setTransform(this.id, m[0], m[1], m[2], m[3], m[4], m[5]);
    }
    setTransform(a, b, c, d, e, f) {
      if (a && typeof a === 'object')
        this.put([a.a ?? a.m11 ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0]);
      else if (a === undefined) this.put([1, 0, 0, 1, 0, 0]);
      else this.put([a, b, c, d, e, f]);
    }
    resetTransform() {
      this.put([1, 0, 0, 1, 0, 0]);
    }
    transform(a, b, c, d, e, f) {
      this.put(multiply(this.m, [a, b, c, d, e, f]));
    }
    translate(x, y) {
      this.transform(1, 0, 0, 1, x, y);
    }
    scale(x, y) {
      this.transform(x, 0, 0, y, 0, 0);
    }
    rotate(a) {
      const c = Math.cos(a),
        s = Math.sin(a);
      this.transform(c, s, -s, c, 0, 0);
    }
    getTransform() {
      const m = this.m;
      return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5], is2D: true };
    }
    // Paths (canvas_ity places their points in the transform of the moment, as the browser does).
    beginPath() {
      cv.begin(this.id);
    }
    moveTo(x, y) {
      cv.moveTo(this.id, x, y);
    }
    lineTo(x, y) {
      cv.lineTo(this.id, x, y);
    }
    closePath() {
      cv.close(this.id);
    }
    arc(x, y, r, a0, a1, ccw) {
      cv.arc(this.id, x, y, Math.max(0, r), a0, a1, ccw ? 1 : 0);
    }
    arcTo(x1, y1, x2, y2, r) {
      cv.arcTo(this.id, x1, y1, x2, y2, Math.max(0, r));
    }
    bezierCurveTo(a, b, c, d, e, f) {
      cv.bezier(this.id, a, b, c, d, e, f);
    }
    quadraticCurveTo(a, b, c, d) {
      cv.quad(this.id, a, b, c, d);
    }
    rect(x, y, w, h) {
      cv.rect(this.id, x, y, w, h);
    }
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
      const m = this.m;
      this.translate(x, y);
      this.rotate(rot || 0);
      this.scale(Math.max(1e-9, rx), Math.max(1e-9, ry));
      cv.arc(this.id, 0, 0, 1, a0, a1, ccw ? 1 : 0);
      this.put(m);
    }
    roundRect(x, y, w, h, radii) {
      let r = Array.isArray(radii) ? radii[0] : radii;
      r = Math.max(0, Math.min(Number(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
      if (!r) return this.rect(x, y, w, h);
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    }
    // The style of one brush (0 fill, 1 stroke) onto the native canvas, now. A pattern's own matrix
    // goes on top of the transform for the moment it draws (returns true: put the transform back after).
    brush(type, style) {
      const id = this.id;
      if (typeof style === 'string') {
        const c = color(style);
        cv.color(id, type, c[0], c[1], c[2], c[3]);
      } else if (style instanceof Gradient) {
        const a = style.args;
        if (a.length === 4) cv.linear(id, type, a[0], a[1], a[2], a[3], style.stops);
        else cv.radial(id, type, a[0], a[1], a[2], a[3], a[4], a[5], style.stops);
      } else if (style instanceof Pattern) {
        // Its own matrix maps the picture into the space of the fill or stroke (canvas_ity's pattern space).
        const m = style.matrix;
        if (m) cv.pattern(id, type, surface(style.source), style.rep, m[0], m[1], m[2], m[3], m[4], m[5]);
        else cv.pattern(id, type, surface(style.source), style.rep);
      } else cv.color(id, type, 0, 0, 0, 1);
    }
    // The fill rule as the browser takes it ('nonzero' or 'evenodd'); no Path2D in the painters.
    fill(rule) {
      this.brush(0, this.st.fillStyle);
      cv.fill(this.id, rule === 'evenodd');
    }
    stroke() {
      this.brush(1, this.st.strokeStyle);
      cv.stroke(this.id);
    }
    clip(rule) {
      cv.clip(this.id, rule === 'evenodd');
    }
    fillRect(x, y, w, h) {
      this.brush(0, this.st.fillStyle);
      cv.fillRect(this.id, x, y, w, h);
    }
    strokeRect(x, y, w, h) {
      this.brush(1, this.st.strokeStyle);
      cv.strokeRect(this.id, x, y, w, h);
    }
    clearRect(x, y, w, h) {
      cv.clearRect(this.id, x, y, w, h);
    }
    createLinearGradient(x0, y0, x1, y1) {
      return new Gradient([x0, y0, x1, y1]);
    }
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      return new Gradient([x0, y0, r0, x1, y1, r1]);
    }
    createPattern(source, repetition) {
      return surface(source) ? new Pattern(source, repetition) : null;
    }
    drawImage(img, a, b, c, d, e, f, g, h) {
      const src = surface(img);
      if (!src) return;
      const W = img.width,
        H = img.height;
      if (c === undefined) cv.draw(this.id, src, 0, 0, W, H, a, b, W, H);
      else if (e === undefined) cv.draw(this.id, src, 0, 0, W, H, a, b, c, d);
      else cv.draw(this.id, src, a, b, c, d, e, f, g, h);
    }
    getImageData(x, y, w, h) {
      const buf = cv.getData(this.id, x, y, w, h);
      return { width: w, height: h, data: new Uint8ClampedArray(buf || new ArrayBuffer(w * h * 4)) };
    }
    createImageData(w, h) {
      if (typeof w === 'object') ((h = w.height), (w = w.width));
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    }
    // Writes the pixels as they are (no transform, alpha or compositing), as the browser does.
    putImageData(image, x, y) {
      cv.putData(this.id, image.data.buffer, image.width, image.height, x, y);
    }
    // Text is not drawn by the native painters (the game draws its own HUD).
    fillText() {}
    strokeText() {}
    measureText(t) {
      return { width: String(t).length * 6 };
    }
    setLineDash() {}
    getLineDash() {
      return [];
    }
  }

  // A canvas the painters let go of frees its native pixels when the collector takes it.
  const gone =
    typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(box => cv.free(box.id)) : null;
  class Canvas {
    constructor() {
      this.__w = 300;
      this.__h = 150;
      this.__box = { id: cv.create(300, 150) };
      if (gone) gone.register(this, this.__box);
      this.__ctx = null;
      this.style = {};
    }
    get __id() {
      return this.__box.id;
    }
    get width() {
      return this.__w;
    }
    set width(v) {
      this.resize(v, this.__h);
    }
    get height() {
      return this.__h;
    }
    set height(v) {
      this.resize(this.__w, v);
    }
    resize(w, h) {
      w = Math.max(1, Math.floor(w) || 1);
      h = Math.max(1, Math.floor(h) || 1);
      cv.free(this.__box.id);
      this.__w = w;
      this.__h = h;
      this.__box.id = cv.create(w, h);
      if (this.__ctx) this.__ctx.reset();
    }
    getContext(kind) {
      if (kind !== '2d') return null;
      return this.__ctx || (this.__ctx = new Context2D(this));
    }
    // Frees the native pixels now (the painters drop their scratch canvases; GC would do it later).
    release() {
      cv.free(this.__box.id);
      this.__box.id = 0;
    }
  }

  /* A terrain picture (sprites/terrain/<name>.webp) is the game's decoded sheet of that name (braid_ext's
     braid_sim.image). One not given yet waits, as a picture loading in the browser does: the painter asks
     the game for it (needs()) and poll() lets it load once it is there. */
  class HostImage {
    constructor() {
      this.__id = 0;
      this.width = this.height = this.naturalWidth = this.naturalHeight = 0;
      this.complete = false;
      this.onload = this.onerror = null;
      this.__src = '';
    }
    get src() {
      return this.__src;
    }
    set src(url) {
      this.__src = url = String(url);
      if (!/^sprites\/terrain\//.test(url)) {
        // Any other picture (atlas.js's men): loaded, as far as the bundle cares; the game draws it.
        this.width = this.height = this.naturalWidth = this.naturalHeight = 1;
        this.complete = true;
        Promise.resolve().then(() => this.onload && this.onload());
        return;
      }
      this.__name = url
        .split('?')[0]
        .split('/')
        .pop()
        .replace(/\.\w+$/, '');
      loading++;
      if (!this.__take()) waiting.push(this);
    }
    // Takes the game's sheet if it is there; onload as the browser does, after the script that set src.
    __take(now) {
      const found = cv.image(this.__name);
      if (!found) return false;
      this.__id = found[0];
      this.width = this.naturalWidth = found[1];
      this.height = this.naturalHeight = found[2];
      this.complete = true;
      const done = () => {
        loading--;
        if (this.onload) this.onload();
      };
      if (now) done();
      else Promise.resolve().then(done);
      return true;
    }
  }

  let loading = 0; // terrain pictures whose onload has not run yet
  let waiting = []; // ... of which the game has not given the sheet yet
  const document = {
    createElement(tag) {
      if (String(tag).toLowerCase() === 'canvas') return new Canvas();
      return { style: {}, appendChild() {}, setAttribute() {} };
    }
  };
  return {
    Image: HostImage,
    document,
    Canvas,
    ready: () => loading === 0,
    needs: () => [...new Set(waiting.map(i => i.__name))],
    // Before a paint (not inside a script that set src): the sheets given since load now.
    poll() {
      waiting = waiting.filter(i => !i.__take(true));
    }
  };
}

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
