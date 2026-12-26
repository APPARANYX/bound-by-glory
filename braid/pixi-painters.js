// Presentation only. Pixi owns the display objects, the Lab owns visibility and draw order.
// Textures are borrowed from gl-layer's cache. Destroying a node never destroys shared art.
(function (root) {
  'use strict';
  root.BraidPixiPainters = function (P, texture, attach, quad, bindQuad) {
    const groups = new Map(),
      figures = new Map(),
      roofs = new Map(),
      clouds = [];
    const matrix = new P.Matrix();
    let tick = 0,
      cloudCount = 0,
      stats = {};
    function begin() {
      tick++;
      cloudCount = 0;
      stats = {
        created: 0,
        reused: 0,
        actors: 0,
        roofs: 0,
        tiles: 0,
        plants: 0,
        props: 0,
        precipitation: 0,
        fog: 0
      };
    }
    function end() {
      for (const list of [groups, figures, roofs])
        for (const [key, node] of list) {
          if (node.lastSeen === tick) continue;
          node.destroy({ children: true });
          list.delete(key);
        }
    }
    function sprite(tex, cx = 0, cy = 0) {
      const node = new P.Sprite(tex);
      node.anchor.set(cx, cy);
      return node;
    }
    function size(node, w, h) {
      node.scale.set(w / node.texture.width, h / node.texture.height);
    }
    // The parent carries the view transform. Children stay in world space. Preserve
    // identity by source object, including when the visible window crosses a tile.
    function batch(ctx, key, x = 0, y = 0, scale = 1, screen = false) {
      let group = groups.get(key);
      if (!group) {
        group = new P.Container();
        group.items = new Map();
        groups.set(key, group);
      }
      group.lastSeen = tick;
      if (screen) matrix.set(scale, 0, 0, scale, x, y);
      else {
        const [a, b, c, d, e, f] = ctx.m;
        matrix.set(a * scale, b * scale, c * scale, d * scale, a * x + c * y + e, b * x + d * y + f);
      }
      group.setFromMatrix(matrix);
      attach(ctx, group);
      let index = 0;
      return {
        item(id, make) {
          let node = group.items.get(id);
          if (!node) {
            node = make();
            group.items.set(id, node);
            node.itemId = id;
            stats.created++;
          } else stats.reused++;
          if (group.children[index] !== node) group.addChildAt(node, index);
          index++;
          return node;
        },
        done() {
          while (group.children.length > index) {
            const old = group.removeChildAt(group.children.length - 1);
            group.items.delete(old.itemId);
            old.destroy({ children: true });
          }
        }
      };
    }
    function terrain(ctx, layer, view, overview, mapSize, density) {
      const s = view.ppm;
      const list = batch(ctx, 'tiles:' + layer, -view.x0 * s, view.z1 * s, s);
      if (layer === 'ground') {
        const bg = list.item('bg', () => sprite(P.Texture.WHITE));
        bg.tint = 0x26301f;
        bg.position.set(view.x0, -view.z1);
        size(bg, view.w / s, view.h / s);
      }
      list.item(overview, () => {
        const tile = sprite(texture(overview, [0, 0, mapSize * density, mapSize * density]));
        tile.position.set(0, -mapSize);
        size(tile, mapSize, mapSize);
        return tile;
      });
      return {
        tile(img, rect, x, z, w, h, bleed) {
          const tile = list.item(img, () => sprite(texture(img, rect)));
          const pad = bleed / s;
          if (tile.pad !== pad) {
            tile.position.set(x - pad, -z - pad);
            size(tile, w + 2 * pad, h + 2 * pad);
            tile.pad = pad;
          }
          stats.tiles++;
        },
        done: list.done
      };
    }
    function soldier(ctx, id, shadow, sheet, rect, x, y, w, angle, dx, dy, alpha) {
      const tex = texture(sheet, rect);
      if (!tex) return false;
      let key = (shadow ? 'shadow:' : 'body:') + id;
      let node = figures.get(key);
      // Memory silhouettes and a visible body can be painted in the same frame.
      while (node && node.lastSeen === tick) {
        key += '+';
        node = figures.get(key);
      }
      if (!node) {
        node = sprite(tex);
        figures.set(key, node);
        stats.created++;
      } else stats.reused++;
      node.lastSeen = tick;
      if (node.texture !== tex) node.texture = tex;
      node.tint = shadow ? 0x080d08 : 0xffffff;
      node.alpha = alpha;
      const [a, b, c, d, e, f] = ctx.m,
        u = Math.cos(angle),
        v = Math.sin(angle);
      const xx = x + u * dx - v * dy,
        yy = y + v * dx + u * dy;
      const k = w / tex.width,
        l = w / tex.height;
      matrix.set(
        k * (a * u + c * v),
        k * (b * u + d * v),
        l * (c * u - a * v),
        l * (d * u - b * v),
        a * xx + c * yy + e,
        b * xx + d * yy + f
      );
      node.setFromMatrix(matrix);
      attach(ctx, node);
      stats.actors++;
      return true;
    }
    function roof(ctx, building, source, hw, hd) {
      let node = roofs.get(building);
      if (!node) {
        node = sprite(texture(source), 0.5, 0.5);
        roofs.set(building, node);
        stats.created++;
      } else stats.reused++;
      node.lastSeen = tick;
      node.texture = texture(source);
      node.alpha = ctx.alpha;
      const [a, b, c, d, e, f] = ctx.m;
      const sx = (2 * hw) / node.texture.width,
        sy = (2 * hd) / node.texture.height;
      matrix.set(a * sx, b * sx, c * sy, d * sy, e, f);
      node.setFromMatrix(matrix);
      attach(ctx, node);
      stats.roofs++;
    }
    function woodland(ctx, ox, oy, s, sheet, frames, litter, glow, winter) {
      const list = batch(ctx, 'woodland', ox, oy, s);
      return {
        plant(p, k, plant, w, h, bend, sway, breeze) {
          const node = list.item(p, () => {
            const cluster = new P.Container(),
              span = 3.1 + p.phase * 2.8;
            cluster.position.set(p.x, -p.z);
            cluster.rotation = p.a;
            const soil = sprite(texture(litter[p.soil]), 0.5, 0.5);
            size(soil, span, span * 0.68);
            soil.alpha = winter ? 0.21 : 0.67;
            const crown = new P.Container(),
              leaf = sprite(texture(sheet, frames[k]), 0.5, 0.5);
            size(leaf, w, h);
            cluster.addChild(soil, crown);
            crown.addChild(leaf);
            cluster.crown = crown;
            cluster.leaf = leaf;
            if (glow && p.phase < 0.42 && !winter) {
              const light = sprite(texture(glow));
              size(light, 2.3, 1.26);
              crown.addChild(light);
              cluster.glow = light;
            }
            return cluster;
          });
          node.crown.rotation = plant ? sway : 0;
          node.crown.scale.set(1 + 0.12 * bend, 1 - 0.57 * bend);
          node.leaf.alpha = (winter && plant ? 0.41 : 0.96) * (1 - bend * 0.45);
          if (node.glow) {
            node.glow.alpha = 0.72 + breeze * 0.18;
            node.glow.position.set(-1.4 + breeze * 0.09, -0.66);
          }
          stats.plants++;
        },
        done: list.done
      };
    }
    function district(
      ctx,
      items,
      sheet,
      frames,
      marine,
      port,
      gardens,
      gardenCuts,
      winter,
      left,
      right,
      top,
      bottom
    ) {
      const list = batch(ctx, 'district');
      for (const item of items) {
        if (item.x < left - 5 || item.x > right + 5 || item.z < bottom - 5 || item.z > top + 5) continue;
        const k = item.sprite;
        if (winter && (k === 6 || k === 7)) continue;
        const fence = k === 26 && gardens;
        const src = fence ? gardens : k < 16 ? sheet : port;
        const frame = fence ? gardenCuts.fence : k < 16 ? frames[k] : marine[k - 16];
        if (!src || !frame) continue;
        const obj = list.item(item, () => {
          const prop = sprite(texture(src, frame), 0.5, 0.5);
          prop.position.set(item.x, -item.z);
          prop.rotation = item.a;
          size(prop, item.size, item.size);
          prop.art = src;
          return prop;
        });
        if (obj.art !== src) {
          obj.texture = texture(src, frame);
          obj.art = src;
          size(obj, item.size, item.size);
        }
        stats.props++;
      }
      list.done();
    }
    // Static road art is rasterised only when a chunk enters the viewport or
    // a material changes. Include a gutter so rotated edges sample real neighbours.
    function roads(ctx, map, s, left, right, bottom, top, revision, paint, release) {
      const density = Math.max(0.25, Math.pow(2, Math.round(Math.log2(Math.hypot(ctx.m[0], ctx.m[1])))));
      const span = 512 / density;
      const x0 = Math.floor(left / span),
        x1 = Math.floor(right / span);
      const z0 = Math.floor(bottom / span),
        z1 = Math.floor(top / span);
      // Avoid large extra allocations at high DPR. Use the existing vector pass there.
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 16) return false;
      const list = batch(ctx, 'roads');
      const signature = [density, s >= 3, s >= 6, s >= 8, s >= 12, s >= 24, s >= 48, revision].join('/');
      for (let i = x0; i <= x1; i++)
        for (let j = z0; j <= z1; j++) {
          const x = i * span,
            z = j * span;
          const key = signature + '/' + i + '/' + j;
          const node = list.item(key, () => sprite(P.Texture.EMPTY));
          if (node.map === map) continue;
          if (node.art) release(node.art);
          const tile = document.createElement('canvas');
          tile.width = tile.height = 516;
          tile.__glStatic = true;
          const brush = tile.getContext('2d');
          brush.setTransform(density, 0, 0, density, 2 - x * density, 2 + (z + span) * density);
          const pad = 2 / density;
          paint(brush, map, s, x - pad, x + span + pad, z - pad, z + span + pad, 0);
          node.map = map;
          node.art = tile;
          node.texture = texture(tile, [2, 2, 512, 512]);
          node.position.set(x, -z - span);
          size(node, span, span);
          if (!node.freeTile) {
            node.freeTile = () => release(node.art);
            node.once('destroyed', node.freeTile);
          }
        }
      list.done();
      return true;
    }
    // The same noise texture as Canvas daylight, with world-space drift.
    let sun;
    function daylight(ctx, tile, x, y, extent, span, dx, dy) {
      const tex = texture(tile);
      if (!sun) sun = quad(fogFragment, tex);
      bindQuad(sun, tex, [extent / span, 0, 0, extent / span], [-dx / span, -dy / span, 1, 0]);
      const [a, b, c, d, e, f] = ctx.m;
      matrix.set(a * extent, b * extent, c * extent, d * extent, a * x + c * y + e, b * x + d * y + f);
      sun.setFromMatrix(matrix);
      attach(ctx, sun);
    }
    function atmosphere(ctx, w, h, ratio, t, grade, tint, storm, haze) {
      const list = batch(ctx, 'atmosphere', 0, 0, ratio, true);
      if (tint) {
        const wash = list.item('wash', () => sprite(P.Texture.WHITE));
        wash.tint = parseInt(tint.slice(1, 7), 16);
        wash.alpha = parseInt(tint.slice(7), 16) / 255;
        size(wash, w, h);
      }
      if (storm) {
        const flash = list.item('flash', () => sprite(texture(storm.art)));
        size(flash, w, h);
        flash.texture = texture(storm.art);
        flash.alpha = storm.alpha;
      }
      if (grade) {
        const wash = list.item('grade', () => sprite(texture(grade)));
        wash.texture = texture(grade);
        size(wash, w, h);
      }
      if (haze) {
        const offset = Math.floor(((t * 0.018) % 1) * w);
        for (let i = 0; i < 2; i++) {
          const bank = list.item(i, () => sprite(texture(haze)));
          bank.position.set(offset - w * i, 0);
          size(bank, w, h);
        }
      }
      list.done();
    }
    function weather(ctx, w, h, ratio, time, wet, gust, count, random) {
      const list = batch(ctx, 'weather', 0, 0, ratio, true);
      for (let k = 0; k < 3; k++) {
        const drift = (gust ? 390 : wet ? 150 : 21) * (1 + k * 0.3);
        const dx = wet ? (gust ? 9 : 4) : 1,
          dy = wet ? 11 + k * 4 : 1.5;
        for (let i = k; i < count; i += 3) {
          const drop = list.item(i, () => {
            const obj = sprite(P.Texture.WHITE, 0, 0.5);
            obj.rotation = Math.atan2(dy, dx);
            size(obj, Math.hypot(dx, dy), wet ? 0.7 + k * 0.21 : 1 + k * 0.75);
            obj.tint = wet ? 0xdfedff : 0xffffff;
            obj.alpha = (wet ? 80 : 202) / 255;
            obj.sx = random(i);
            obj.sy = random(i + 1117);
            return obj;
          });
          drop.position.set(
            ((drop.sx * w + time * drift + (wet ? 0 : 14 * (1 + Math.sin(time + i)))) % (w + 28)) - 14,
            ((drop.sy * h + time * (wet ? 580 : 31) * (1 + k * 0.42)) % (h + 28)) - 14
          );
          stats.precipitation++;
        }
      }
      list.done();
    }
    // Map the cloud noise to world coordinates, including the rotated player view.
    // Independent texture coordinates avoid a repeating pattern and path rebuild.
    const fogFragment = `
      in vec2 vUV;
      uniform sampler2D uTexture;
      uniform vec4 uParams;
      uniform vec4 uShape;
      out vec4 finalColor;
      void main() {
        vec2 uv = uShape.xy + uParams.xy*vUV.x + uParams.zw*vUV.y;
        finalColor = texture(uTexture,fract(uv))*uShape.z;
      }`;
    function fog(ctx, tile, inverse, time, gain, layers) {
      const { width: w, height: h } = ctx.layer;
      const tex = texture(tile);
      const [a, b, c, d, e, f] = inverse;
      for (const layer of layers) {
        const mesh = clouds[cloudCount] || (clouds[cloudCount] = quad(fogFragment, tex));
        cloudCount++;
        const m = layer.tile;
        bindQuad(
          mesh,
          tex,
          [(a * w) / m, (b * w) / m, (c * h) / m, (d * h) / m],
          [
            (e - ((layer.vx * time) % m)) / m,
            (f - ((layer.vz * time) % m)) / m,
            Math.min(1, layer.alpha * gain),
            0
          ]
        );
        mesh.scale.set(w, h);
        attach(ctx, mesh);
        stats.fog++;
      }
    }
    return {
      begin,
      end,
      terrain,
      soldier,
      roof,
      woodland,
      district,
      roads,
      daylight,
      atmosphere,
      weather,
      fog,
      stats: () => stats
    };
  };
})(globalThis);
