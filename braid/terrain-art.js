/* Deterministic canvas artwork; drawn once per terrain revision, independent
 * of combat RNG. Every solid silhouette uses the world's collision footprint. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidTerrainArt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function painter() {
    var cache, key;
    return function (ctx, xy, scale, features, size) {
      var nextKey = scale + ':' + size + ':' + JSON.stringify(features);
      if (nextKey !== key) {
        cache = document.createElement('canvas');
        cache.width = cache.height = Math.ceil(size * scale);
        var g = cache.getContext('2d'),
          seed = 37119;
        function rnd() {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        }
        function oval(x, y, rx, ry, fill, rot) {
          g.fillStyle = fill;
          g.beginPath();
          g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
          g.fill();
        }
        function stroke(a, b, width, col) {
          g.strokeStyle = col;
          g.lineWidth = width;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(a[0], a[1]);
          g.lineTo(b[0], b[1]);
          g.stroke();
        }
        var w = cache.width;
        g.fillStyle = '#555d3c';
        g.fillRect(0, 0, w, w);
        // Broad soil and meadow washes, then fine grass, gravel and leaf litter.
        for (var i = 0; i < 450; i++) {
          var x = rnd() * w,
            y = rnd() * w,
            r = (8 + rnd() * 45) * scale;
          var wash = g.createRadialGradient(x, y, 0, x, y, r);
          wash.addColorStop(0, i % 3 ? 'rgba(128,120,73,.16)' : 'rgba(31,49,31,.22)');
          wash.addColorStop(1, 'rgba(65,73,42,0)');
          oval(x, y, r, r, wash);
        }
        for (var i = 0; i < 22000; i++) {
          var x = rnd() * w,
            y = rnd() * w;
          g.fillStyle = ['#6c7048', '#404e33', '#87815a', '#55573a'][i % 4];
          g.globalAlpha = 0.15 + rnd() * 0.24;
          g.fillRect(x, y, (0.3 + rnd()) * scale, (0.4 + rnd() * 1.5) * scale);
        }
        g.globalAlpha = 1;
        for (var k = 0; k < features.length; k++) {
          var f = features[k],
            p = xy(f.x, f.z),
            r = (f.r || f.w) * scale;
          if (f.type === 'trench') {
            var q = xy(f.x2, f.z2),
              dx = q[0] - p[0],
              dy = q[1] - p[1];
            var len = Math.hypot(dx, dy),
              nx = -dy / len,
              ny = dx / len;
            stroke(p, q, r * 2 + 7 * scale, '#6e6248');
            stroke(p, q, r * 2 + 3 * scale, '#998365');
            stroke(p, q, r * 2, '#292a20');
            stroke(p, q, Math.max(1, r * 2 - 3 * scale), '#494130');
            // Duckboards sit on the floor; revetments follow the banks, not across the opening.
            for (var d = 1; d < len; d += 2.2 * scale) {
              var x = p[0] + (dx * d) / len,
                y = p[1] + (dy * d) / len;
              stroke(
                [x - nx * r * 0.48, y - ny * r * 0.48],
                [x + nx * r * 0.48, y + ny * r * 0.48],
                scale,
                '#786a50'
              );
            }
            for (var side = -1; side <= 1; side += 2) {
              stroke(
                [p[0] + nx * r * side, p[1] + ny * r * side],
                [q[0] + nx * r * side, q[1] + ny * r * side],
                1.2 * scale,
                '#b09a70'
              );
              for (var d = 0; d < len; d += 5 * scale) {
                var x = p[0] + (dx * d) / len + nx * (r + 1.6 * scale) * side;
                var y = p[1] + (dy * d) / len + ny * (r + 1.6 * scale) * side;
                oval(x + scale, y + scale, 2.7 * scale, 1.4 * scale, '#504632', Math.atan2(dy, dx));
                oval(x, y, 2.5 * scale, 1.2 * scale, '#9b8961', Math.atan2(dy, dx));
              }
            }
          } else if (f.type === 'foxhole' || f.type === 'crater') {
            // Ejected dirt halo surrounds a shaded, physically enterable depression.
            for (var j = 0; j < 24; j++) {
              var a = rnd() * Math.PI * 2,
                rr = r * (1 + rnd() * 0.45);
              oval(
                p[0] + Math.cos(a) * rr,
                p[1] + Math.sin(a) * rr,
                scale * (0.4 + rnd()),
                scale * 0.55,
                '#776447',
                a
              );
            }
            oval(p[0], p[1], r + 1.3 * scale, r + 1.3 * scale, '#9a8159');
            var pit = g.createRadialGradient(p[0] - r * 0.25, p[1] - r * 0.3, r * 0.1, p[0], p[1], r);
            pit.addColorStop(0, '#22271f');
            pit.addColorStop(0.65, '#3e392b');
            pit.addColorStop(1, '#776246');
            oval(p[0], p[1], r, r, pit);
            oval(p[0] + r * 0.2, p[1] + r * 0.35, r * 0.48, r * 0.2, 'rgba(155,130,85,.25)');
          } else if (f.type === 'wall') {
            // Existing walls have circular footprints: draw a ruined stone pile,
            // never a thin decorative wall that misrepresents solid terrain.
            oval(p[0] + 2 * scale, p[1] + 2 * scale, r, r, 'rgba(20,25,17,.3)');
            oval(p[0], p[1], r, r, '#55564a');
            g.save();
            g.beginPath();
            g.arc(p[0], p[1], r, 0, Math.PI * 2);
            g.clip();
            for (var yy = -r; yy < r; yy += 2.4 * scale) {
              for (var xx = -r; xx < r; xx += 3.5 * scale) {
                var offset = (Math.round(yy / (2.4 * scale)) % 2) * 1.6 * scale;
                g.fillStyle = ['#97917b', '#7f806b', '#aaa18a'][Math.floor(rnd() * 3)];
                g.fillRect(p[0] + xx + offset, p[1] + yy, 3 * scale, 1.9 * scale);
              }
            }
            g.restore();
          } else {
            // Dense hedgerow crowns, not decorative trees with invisible trunks.
            oval(p[0] + 2 * scale, p[1] + 3 * scale, r, r, 'rgba(14,24,14,.35)');
            oval(p[0], p[1], r, r, '#283d29');
            g.save();
            g.beginPath();
            g.arc(p[0], p[1], r, 0, Math.PI * 2);
            g.clip();
            for (var j = 0; j < 60; j++) {
              var a = rnd() * Math.PI * 2,
                rr = Math.sqrt(rnd()) * r;
              var x = p[0] + Math.cos(a) * rr,
                y = p[1] + Math.sin(a) * rr;
              var leaf = (0.5 + rnd() * 1.5) * scale;
              oval(x + scale, y + scale, leaf, leaf, '#263b27');
              oval(x, y, leaf, leaf * 0.8, ['#526340', '#647449', '#3d5535', '#768052'][j % 4], a);
            }
            g.restore();
          }
        }
        key = nextKey;
      }
      ctx.drawImage(cache, 0, 0);
    };
  }
  return { painter: painter };
});
