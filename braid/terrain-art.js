/* Deterministic canvas artwork; drawn once per terrain revision, independent
 * of combat RNG. Every solid silhouette uses the world's collision footprint. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidTerrainArt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function painter() {
    var cache, key;
    /* ratio: device pixels per canvas unit. The cache is painted at device
       resolution and drawn back at logical size, so it stays sharp under the
       caller's transform on high-DPI screens and when zoomed. */
    return function (ctx, viewXy, viewScale, features, size, ratio, roads) {
      roads = roads || [];
      // Ground texture density is per square metre: a bigger map gets more.
      var area = (size / 500) * (size / 500);
      var k = ratio || 1,
        scale = viewScale * k,
        xy =
          k === 1
            ? viewXy
            : function (x, z) {
                return [x * scale, (size - z) * scale];
              };
      var nextKey = scale + ':' + size + ':' + features.length;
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
        for (var i = 0; i < 450 * area; i++) {
          var x = rnd() * w,
            y = rnd() * w,
            r = (8 + rnd() * 45) * scale;
          var wash = g.createRadialGradient(x, y, 0, x, y, r);
          wash.addColorStop(0, i % 3 ? 'rgba(128,120,73,.16)' : 'rgba(31,49,31,.22)');
          wash.addColorStop(1, 'rgba(65,73,42,0)');
          oval(x, y, r, r, wash);
        }
        for (var i = 0; i < 22000 * area; i++) {
          var x = rnd() * w,
            y = rnd() * w;
          g.fillStyle = ['#6c7048', '#404e33', '#87815a', '#55573a'][i % 4];
          g.globalAlpha = 0.15 + rnd() * 0.24;
          g.fillRect(x, y, (0.3 + rnd()) * scale, (0.4 + rnd() * 1.5) * scale);
        }
        g.globalAlpha = 1;
        /* Dirt roads: a worn verge, a packed bed, two wheel ruts and the odd
           puddle-dark patch. Drawn under everything else. */
        roads.forEach(function (rd) {
          var pts = rd.pts.map(function (p) {
              return xy(p[0], p[1]);
            }),
            wpx = rd.w * scale;
          function path(width, col, dash) {
            g.strokeStyle = col;
            g.lineWidth = width;
            g.lineCap = 'round';
            g.lineJoin = 'round';
            g.setLineDash(dash || []);
            g.beginPath();
            g.moveTo(pts[0][0], pts[0][1]);
            for (var q = 1; q < pts.length; q++) g.lineTo(pts[q][0], pts[q][1]);
            g.stroke();
            g.setLineDash([]);
          }
          path(wpx + 2.2 * scale, 'rgba(96,90,58,.55)');
          path(wpx, '#8a7a58');
          path(wpx * 0.82, '#958563');
          // Wheel ruts: two darker lines a cart's width apart.
          for (var s = -1; s <= 1; s += 2) {
            var off = pts.map(function (p, q) {
              var a = pts[Math.max(0, q - 1)],
                b = pts[Math.min(pts.length - 1, q + 1)],
                dx = b[0] - a[0],
                dy = b[1] - a[1],
                l = Math.hypot(dx, dy) || 1;
              return [p[0] - (dy / l) * s * wpx * 0.22, p[1] + (dx / l) * s * wpx * 0.22];
            });
            g.strokeStyle = 'rgba(90,76,52,.55)';
            g.lineWidth = Math.max(1, 0.35 * scale);
            g.beginPath();
            g.moveTo(off[0][0], off[0][1]);
            for (var q2 = 1; q2 < off.length; q2++) g.lineTo(off[q2][0], off[q2][1]);
            g.stroke();
          }
          for (var pd = 0; pd < pts.length; pd += 3) {
            var pp = pts[pd];
            oval(
              pp[0] + (rnd() - 0.5) * wpx * 0.5,
              pp[1],
              wpx * 0.18,
              wpx * 0.1,
              'rgba(70,62,45,.35)',
              rnd() * 3
            );
          }
        });
        /* Oriented rectangles are drawn in their own frame so the picture is
           exactly the collision footprint: concrete, hedgerow, walls, sills. */
        function rectFrame(f, shadow, body) {
          var q = xy(f.x, f.z),
            hw = f.hw * scale,
            hd = f.hd * scale;
          if (shadow) {
            g.save();
            g.translate(q[0] + shadow * scale, q[1] + shadow * scale);
            g.rotate(-(f.a || 0));
            g.fillStyle = 'rgba(14,20,12,.34)';
            g.fillRect(-hw, -hd, hw * 2, hd * 2);
            g.restore();
          }
          g.save();
          g.translate(q[0], q[1]);
          g.rotate(-(f.a || 0));
          body(hw, hd);
          g.restore();
        }
        function drawRect(f) {
          if (f.type === 'floor') {
            rectFrame(f, 0, function (hw, hd) {
              g.fillStyle = f.kind === 'shed' ? '#5d5446' : '#67563f';
              g.fillRect(-hw, -hd, hw * 2, hd * 2);
              g.strokeStyle = 'rgba(30,22,14,.35)';
              g.lineWidth = Math.max(1, 0.12 * scale);
              for (var u = -hw + 1.3 * scale; u < hw; u += 1.3 * scale) {
                g.beginPath();
                g.moveTo(u, -hd);
                g.lineTo(u, hd);
                g.stroke();
              }
              g.strokeStyle = 'rgba(20,14,8,.6)';
              g.lineWidth = 2;
              g.strokeRect(-hw, -hd, hw * 2, hd * 2);
            });
          } else if (f.type === 'cwall') {
            rectFrame(f, 1.6, function (hw, hd) {
              g.fillStyle = '#7d7e76';
              g.fillRect(-hw, -hd, hw * 2, hd * 2);
              g.fillStyle = '#cfd0c6';
              g.fillRect(-hw, -hd, hw * 2, hd * 0.8);
              g.strokeStyle = 'rgba(40,42,38,.55)';
              g.lineWidth = 1;
              for (var u = -hw + 3 * scale; u < hw; u += 3 * scale) {
                g.beginPath();
                g.moveTo(u, -hd);
                g.lineTo(u, hd);
                g.stroke();
              }
              g.strokeStyle = '#34362f';
              g.lineWidth = 2;
              g.strokeRect(-hw, -hd, hw * 2, hd * 2);
            });
          } else if (f.type === 'hedgerow') {
            rectFrame(f, 2, function (hw, hd) {
              g.fillStyle = '#243a26';
              g.fillRect(-hw, -hd, hw * 2, hd * 2);
            });
            var q = xy(f.x, f.z),
              c = Math.cos(f.a || 0),
              s = Math.sin(f.a || 0);
            for (var u = -f.hw; u < f.hw; u += 0.8) {
              for (var n = 0; n < 2; n++) {
                var lz = (rnd() * 2 - 1) * f.hd * 0.8,
                  lx = u + rnd() * 0.8;
                var X = q[0] + (lx * c - lz * s) * scale,
                  Y = q[1] - (lx * s + lz * c) * scale;
                var lr = (0.5 + rnd() * 0.7) * scale;
                oval(
                  X,
                  Y,
                  lr,
                  lr * 0.85,
                  ['#3d5a35', '#4f6c3c', '#31492c', '#667a47'][(u * 7 + n) & 3 || 0],
                  rnd() * 6
                );
              }
            }
          } else if (f.type === 'bwall') {
            rectFrame(f, 2, function (hw, hd) {
              g.fillStyle = '#6b5547';
              g.fillRect(-hw, -hd, hw * 2, hd * 2);
              g.fillStyle = '#b39f8a';
              g.fillRect(-hw, -hd, hw * 2, hd * 0.8);
              g.strokeStyle = '#2b2018';
              g.lineWidth = 2;
              g.strokeRect(-hw, -hd, hw * 2, hd * 2);
            });
          } else if (f.type === 'sill') {
            rectFrame(f, 1, function (hw, hd) {
              g.fillStyle = '#a99f8a';
              g.fillRect(-hw, -hd, hw * 2, hd * 2);
              g.strokeStyle = '#6f8ea3';
              g.lineWidth = Math.max(1, 0.18 * scale);
              g.beginPath();
              g.moveTo(-hw + 2, 0);
              g.lineTo(hw - 2, 0);
              g.stroke();
            });
          }
        }
        for (var k = 0; k < features.length; k++) {
          var f = features[k],
            p = xy(f.x, f.z),
            r = (f.r || f.w) * scale;
          if (f.hw != null) {
            if (f.type === 'floor') drawRect(f);
            continue;
          }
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
            // The floor is most of the trench: a 0.5 m shadowed wall each side.
            stroke(p, q, Math.max(1, r * 2 - 1 * scale), '#494130');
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
        // Solid rectangles last so they sit above the floors they enclose.
        for (var m = 0; m < features.length; m++) {
          if (features[m].hw != null && features[m].type !== 'floor' && features[m].type !== 'building')
            drawRect(features[m]);
        }
        key = nextKey;
      }
      if (k === 1) ctx.drawImage(cache, 0, 0);
      else ctx.drawImage(cache, 0, 0, cache.width / k, cache.height / k);
    };
  }
  return { painter: painter };
});
