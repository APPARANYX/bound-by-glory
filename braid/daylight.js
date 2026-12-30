// One cloud cache per caller. The caller supplies its own image surface.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.BraidDaylight = factory;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (createCanvas) {
  'use strict';
  /* shadeFog: a tileable cloud texture, made once: fractal value noise
     (6 octaves on a lattice that wraps), so it repeats without a seam.
     White, its alpha the cloud's density, soft-thresholded so it has gaps
     and thick banks rather than an even haze. */
  var fogTile = null;
  var N = 128,
    size = 512;
  function fillCloud(data) {
    var seed = 9137;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    var octaves = [],
      sum = 0;
    for (var o = 0, cells = 4, amp = 1; o < 6; o++, cells *= 2, amp *= 0.42) {
      var lat = new Float32Array(cells * cells);
      for (var i = 0; i < lat.length; i++) lat[i] = rnd();
      octaves.push({ cells: cells, amp: amp, lat: lat });
      sum += amp;
    }
    function smooth(t) {
      return t * t * (3 - 2 * t);
    }
    for (var y = 0; y < N; y++)
      for (var x = 0; x < N; x++) {
        var v = 0;
        for (var k = 0; k < octaves.length; k++) {
          var O = octaves[k],
            fx = (x / N) * O.cells,
            fy = (y / N) * O.cells,
            x0 = Math.floor(fx),
            y0 = Math.floor(fy),
            tx = smooth(fx - x0),
            ty = smooth(fy - y0),
            x1 = (x0 + 1) % O.cells,
            y1 = (y0 + 1) % O.cells,
            a = O.lat[y0 * O.cells + x0],
            bb = O.lat[y0 * O.cells + x1],
            cc = O.lat[y1 * O.cells + x0],
            d = O.lat[y1 * O.cells + x1];
          v += O.amp * (a + (bb - a) * tx + (cc - a) * ty + (a - bb - cc + d) * tx * ty);
        }
        v /= sum;
        var dens = Math.max(0, Math.min(1, (v - 0.3) / 0.45)),
          q = (y * N + x) * 4;
        data[q] = 168;
        data[q + 1] = 172;
        data[q + 2] = 176;
        data[q + 3] = Math.round(255 * dens * dens * (3 - 2 * dens));
      }
  }
  function cloudTile() {
    if (fogTile) return fogTile;
    var c = createCanvas(N, N);
    var g = c.getContext('2d');
    var img = g.createImageData(N, N);
    fillCloud(img.data);
    g.putImageData(img, 0, 0);
    return (fogTile = c);
  }
  // Integer repeats keep opposite edges continuous. Offset each octave.
  var layers = [1, 4, 8].map(function (repeat, i) {
    return { repeat, span: size / repeat, offset: i * 13, opacity: [0.24, 0.56, 0.2][i] };
  });
  function tint(data) {
    for (var k = 0; k < data.length; k += 4) {
      var density = Math.max(-1, Math.min(1, (data[k + 3] / 255 - 0.45) * 2.25));
      var shade = density > 0;
      data[k] = shade ? 13 : 255;
      data[k + 1] = shade ? 25 : 218;
      data[k + 2] = shade ? 40 : 145;
      data[k + 3] = Math.round(Math.abs(density) * (shade ? 98 : 32));
    }
  }
  // Bake the existing seamless cloud noise into a single repeating light map.
  // The alpha curve passes through clear air between warm sun and cool shade.
  function makeDaylight() {
    var tile = createCanvas(size, size);
    var g = tile.getContext('2d'),
      noise = cloudTile();
    g.globalCompositeOperation = 'lighter';
    layers.forEach(function ({ repeat, span, offset, opacity }) {
      g.globalAlpha = opacity;
      for (var y = -1; y < repeat; y++)
        for (var x = -1; x < repeat; x++)
          g.drawImage(noise, x * span + offset, y * span + offset, span, span);
    });
    var image = g.getImageData(0, 0, size, size);
    tint(image.data);
    g.putImageData(image, 0, 0);
    return tile;
  }
  // Export only needs the alpha of each octave before tinting. Keep the
  // reference surface above for the local Lab's own sampling behavior.
  function daylightPixels() {
    const cloud = new Uint8ClampedArray(N * N * 4);
    fillCloud(cloud);
    const data = new Uint8ClampedArray(size * size * 4);
    for (const { span, offset, opacity } of layers) {
      const weight = Math.round(opacity * 255);
      // Filter within each repeat, clamping taps at the source edges.
      const taps = Array.from({ length: size }, (_, i) => {
        const p = ((((i + span - offset) % span) + 0.5) * N) / span - 0.5;
        const j = Math.floor(p);
        return [Math.max(0, j), Math.min(N - 1, j + 1), p - j];
      });
      const alpha = (x, y) => cloud[4 * (y * N + x) + 3];
      for (let y = 0; y < size; y++) {
        const [v, w, dy] = taps[y];
        for (let x = 0; x < size; x++) {
          const [s, t, dx] = taps[x];
          const top = alpha(s, v) * (1 - dx) + alpha(t, v) * dx;
          const bottom = alpha(s, w) * (1 - dx) + alpha(t, w) * dx;
          const sample = Math.round(top * (1 - dy) + bottom * dy);
          // The reference adds the rounded 8-bit contribution, saturating at 255.
          data[4 * (y * size + x) + 3] += (sample * weight + 255) >> 8;
        }
      }
    }
    tint(data);
    return { size, rgba: data };
  }
  function createLayer(search) {
    var daylightOn = /[?&]terrainArt=normandy(&|$)/.test(search) && !/[?&]daylight=0(&|$)/.test(search);
    var sunlight = null,
      sunTile = null;
    // The view already includes camera rotation and screen pixel ratio. Move
    // only the pattern in metres. No terrain cache invalidation or HUD tint.
    function drawDaylight(ctx, xy, scale, MAP, time) {
      if (!daylightOn) return;
      if (!sunTile) sunTile = makeDaylight();
      if (!sunlight) sunlight = ctx.createPattern(sunTile, 'repeat');
      if (!sunlight) return;
      var span = 416,
        unit = (span * scale) / 512,
        start = xy(0, MAP),
        dx = ((time * 1.65) % span) * scale,
        dy = -((time * 0.62) % span) * scale;
      ctx.save();
      ctx.translate(start[0] + dx, start[1] + dy);
      ctx.scale(unit, unit);
      ctx.imageSmoothingEnabled = true;
      ctx.fillStyle = sunlight;
      ctx.fillRect(-dx / unit, -dy / unit, (MAP * scale) / unit, (MAP * scale) / unit);
      ctx.restore();
    }
    return {
      drawDaylight,
      get sunlight() {
        return sunlight;
      }
    };
  }
  return { cloudTile, makeDaylight, daylightPixels, createLayer };
});
