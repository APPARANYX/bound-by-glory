// Lab-only presentation. World events and their clocks are read-only.
(function (root) {
  'use strict';
  root.BraidCombatArt = function (query, mobile, still) {
    const on = key => query.get(key) !== '0';
    const blood = on('gore'),
      impacts = on('impacts'),
      tracers = on('tracers');
    const atlas = {
      src: 'sprites/terrain/combat-decals.webp?v=1',
      cell: 256,
      columns: 4,
      frames: {
        poolA: 0,
        poolB: 1,
        sprayA: 2,
        sprayB: 3,
        smear: 4,
        drops: 5,
        trail: 6,
        mist: 7,
        soil: 8,
        sand: 9,
        brick: 10,
        stone: 11,
        timber: 12,
        splash: 13,
        divot: 14,
        chip: 15
      }
    };
    const frame = atlas.frames;
    let sheet;
    if ((blood || impacts) && typeof Image !== 'undefined') {
      const image = new Image();
      image.onload = () => {
        if (image.naturalWidth === 1024 && image.naturalHeight === 1024) sheet = image;
      };
      image.src = atlas.src;
    }
    function stamp(g, id, x, y, w, h, angle, alpha) {
      if (alpha <= 0) return;
      g.save();
      g.globalAlpha *= Math.min(1, alpha);
      g.translate(x, y);
      g.rotate(angle);
      const { cell, columns } = atlas;
      g.drawImage(
        sheet,
        (id % columns) * cell,
        Math.floor(id / columns) * cell,
        cell,
        cell,
        -w / 2,
        -h / 2,
        w,
        h
      );
      g.restore();
    }
    function mark(g, m, p, scale, age) {
      if (!blood || !sheet) return false;
      if (m.kind === 'drip') {
        const d = Math.max(3, (0.22 + 0.23 * m.s) * scale);
        stamp(g, frame.drops, p[0], p[1], d, d, m.h * 6, 1 - age / 90);
      } else {
        const d = Math.max(6, 2.1 * m.s * scale);
        const angle = m.ang - Math.PI / 2;
        stamp(
          g,
          m.h < 0.5 ? frame.sprayA : frame.sprayB,
          p[0],
          p[1],
          d,
          d * 0.75,
          angle,
          1 - Math.min(1, age / 60) * 0.28
        );
      }
      return true;
    }
    function pool(g, p, r, body) {
      if (!blood || !sheet) return false;
      const phase = Math.abs(Math.sin(body.downedAt * 13.1));
      stamp(g, phase < 0.5 ? frame.poolA : frame.poolB, p[0], p[1], r * 2.8, r * 2.3, phase * 6, 0.94);
      return true;
    }
    // Only sample observed movement. Break the trail on changes of observer,
    // missing frames, a new battle, stabilization or a gap in visibility.
    let battle,
      observer,
      last = new Map(),
      smears = [],
      sampled = -1;
    function drag(g, b, all, xy, s, viewer, visible) {
      if (!sheet || !blood) return;
      if (battle !== b || observer !== viewer || b.time < sampled) {
        battle = b;
        observer = viewer;
        last.clear();
        smears.length = 0;
        sampled = -1;
      }
      if (b.time !== sampled) {
        if (b.time - sampled > 1) last.clear();
        sampled = b.time;
        const next = new Map();
        for (const c of all) {
          if (!c.downed || !c.helper || c.stabilized || (visible && !visible(c.x, c.z, 'prone'))) continue;
          const prev = last.get(c.id);
          const d = prev ? Math.hypot(c.x - prev.x, c.z - prev.z) : Infinity;
          if (d >= 0.4 && d <= 1.25) {
            smears.push({ x: prev.x, z: prev.z, t: b.time, a: Math.atan2(prev.z - c.z, c.x - prev.x) });
            if (smears.length > (mobile ? 32 : 80)) smears.shift();
          }
          next.set(c.id, d < 0.4 ? prev : { x: c.x, z: c.z });
        }
        last = next;
      }
      while (smears.length && b.time - smears[0].t > 65) smears.shift();
      for (const m of smears) {
        if (visible && !visible(m.x, m.z, 'prone')) continue;
        const [x, y] = xy(m.x, m.z);
        stamp(g, frame.trail, x, y, 1.2 * s, 0.8 * s, m.a, 0.7 * (1 - (b.time - m.t) / 65));
      }
    }
    function hit(g, fx, p, scale) {
      if (!blood || !sheet) return false;
      const t = 1 - fx.life / fx.max,
        a = fx.ang - Math.PI / 2;
      const size = Math.max(9, scale * (fx.part === 'head' || fx.part === 'torso' ? 1.7 : 1.15));
      const reach = size * (still ? 0.4 : 0.22 + 0.55 * t);
      const d = still ? size : size * (0.7 + t);
      stamp(g, frame.mist, p[0] + Math.cos(a) * reach, p[1] + Math.sin(a) * reach, d, d, a, 1 - t);
      return true;
    }
    function tracer(g, fx, a, b, scale, elapsed = 0) {
      if (!tracers) return false;
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        length = Math.hypot(dx, dy);
      if (length < 1) return true;
      // A 90 ms tracer lives for less than one 100 ms world tick.
      const life = Math.max(0, Math.min(1, (fx.life - (still ? 0 : elapsed)) / 0.09));
      if (!life) return true;
      const end = length * (still ? 0.85 : 1 - 0.52 * life);
      const tail = Math.min(end, Math.max(18, Math.min(145, scale * 7)));
      // FINE (gl-layer, FXAA only): a little wider so the smoothing does not thin it out.
      const fine = (typeof BraidGL !== 'undefined' && BraidGL.FINE) || 1;
      const width = Math.min(2.1, Math.max(0.85, scale * 0.054)) * fine;
      g.save();
      g.translate(a[0], a[1]);
      g.rotate(Math.atan2(dy, dx));
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha *= 0.35 + 0.65 * life;
      const trail = g.createLinearGradient(end - tail, 0, end, 0);
      trail.addColorStop(0, 'rgba(255,104,30,0)');
      trail.addColorStop(0.72, 'rgba(255,159,58,.6)');
      trail.addColorStop(1, '#fff7ce');
      g.fillStyle = trail;
      g.beginPath();
      g.moveTo(end - tail, 0);
      g.lineTo(end, -width * 0.7);
      g.lineTo(end, width * 0.7);
      g.fill();
      const r = width * (mobile ? 3 : 5);
      const halo = g.createRadialGradient(end, 0, 0, end, 0, r);
      halo.addColorStop(0, '#fff5cc');
      halo.addColorStop(0.3, 'rgba(255,147,42,.46)');
      halo.addColorStop(1, 'rgba(255,95,12,0)');
      g.fillStyle = halo;
      g.fillRect(end - r, -r, 2 * r, 2 * r);
      g.restore();
      return true;
    }
    const surfaces = new WeakMap();
    function material(terrain, e) {
      const f = terrain.featureAt(e.x, e.z);
      if (f) {
        if (f.type === 'bwall' || f.type === 'sill') return frame.brick;
        if (f.type === 'cwall' || f.type === 'wall') return frame.stone;
        if (f.type === 'floor' || f.type === 'hedge' || f.type === 'hedgerow') return frame.timber;
      }
      const surface = terrain.watercourse?.surface(e.x, e.z);
      if (surface === 'deck') return frame.timber;
      if (surface === 'ford' || surface === 'surf' || surface === 'deep') return frame.splash;
      if (surface === 'sand') return frame.sand;
      if (e.surface === 'wood') return frame.timber;
      return e.surface === 'masonry' ? frame.stone : frame.soil;
    }
    // Reuse the timestamped impact ring even with audio muted. No second event queue
    // or wall clock: a paused frame, replay or map reset needs no cleanup.
    function strikes(g, b, xy, view, visible, walls) {
      if (!impacts || !sheet || !b.sounds) return;
      const s = view.ppm,
        right = view.x0 + view.w / s,
        bottom = view.z1 - view.h / s;
      const limit = Math.max(0, b.sounds.length - (mobile ? 80 : 180));
      let budget = mobile ? 18 : 42;
      for (let i = b.sounds.length - 1; i >= limit && budget; i--) {
        const e = b.sounds[i],
          age = b.time - e.t;
        if (age > 24) break;
        if (
          e.kind !== 'impact' ||
          age < 0 ||
          e.x < view.x0 - 2 ||
          e.x > right + 2 ||
          e.z < bottom - 2 ||
          e.z > view.z1 + 2
        )
          continue;
        if (age > 0.45 && s < 5) continue;
        let id = surfaces.get(e);
        if (id === undefined) {
          id = material(b.terrain, e);
          surfaces.set(e, id);
        }
        if ((id === frame.brick || id === frame.stone) !== walls) continue;
        if (visible && !visible(e.x, e.z, 'prone')) continue;
        const [x, y] = xy(e.x, e.z),
          angle = (e.seq * 2.4) % (2 * Math.PI);
        if (id !== frame.splash && s >= 5) {
          const size = Math.max(3, s * (walls ? 0.39 : 0.49));
          stamp(g, walls ? frame.chip : frame.divot, x, y, size, size, angle, 0.9 * (1 - age / 24));
        }
        if (age < 0.45) {
          const t = age / 0.45;
          const size =
            Math.max(7, s * (id === frame.splash ? 1.9 : 1.4)) * (still ? 0.9 : 0.45 + Math.sqrt(t));
          stamp(g, id, x, y, size, size, angle, 1 - t);
        }
        budget--;
      }
    }
    return { mark, pool, drag, hit, tracer, strikes };
  };
})(globalThis);
