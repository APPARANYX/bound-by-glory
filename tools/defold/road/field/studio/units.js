// Compact playback of the project's top-down character sheets.
// Scope is the editor's playtest. All poses sample the world, never mutate it.
(function () {
  'use strict';
  const shadows = new WeakMap();
  const fade = v => Math.max(0, Math.min(1, v));
  const heights = { stand: 1, crouch: 0.56, prone: 0.13 };

  // One small, soft silhouette atlas per character. Sun stays fixed as men turn.
  function silhouette(image) {
    if (shadows.has(image)) return shadows.get(image);
    const c = document.createElement('canvas');
    c.width = image.naturalWidth / 2;
    c.height = image.naturalHeight / 2;
    const g = c.getContext('2d');
    g.drawImage(image, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#090f08';
    g.fillRect(0, 0, c.width, c.height);
    shadows.set(image, c);
    return c;
  }
  function motion(b, st) {
    const vx = b.vx || 0,
      vz = b.vz || 0;
    const rel = Math.atan2(vx, vz) - (b.heading || 0);
    const back = Math.cos(rel) < -0.67;
    if (st === 'prone') return back ? 'prone-back' : 'prone-crawl';
    const speed = Math.hypot(vx, vz);
    const running = b.gait ? b.gait !== 'walk' : speed > (st === 'crouch' ? 2.2 : 2.4);
    if (st === 'crouch') return running ? 'crouch-run' : 'crouch-walk';
    if (back) return 'walk-back';
    const side = Math.sin(rel);
    if (Math.abs(side) > 0.72) return side > 0 ? 'walk-right' : 'walk-left';
    return b.gait === 'sprint' || speed > 4.6 ? 'sprint' : running ? 'run' : 'walk';
  }
  function pose(b, t, clips) {
    const st = b.stance || 'stand',
      prev = b.stanceFrom;
    const pre = st === 'stand' ? '' : st + '-';
    let height = heights[st];
    if (b.downed || !b.alive) {
      const wasProne = b.downed ? b.stanceAt !== b.downedAt : b.deathStance === 'prone';
      const key = wasProne ? 'death-prone' : 'death-front';
      const at = b.downed ? b.downedAt : b.diedAt;
      const p = at == null ? 1 : fade((t - at) / clips[key].duration);
      return [key, p, wasProne ? 0.13 : 1 - 0.87 * fade(p * 2)];
    }
    if (b.role === 4 && b.treatingAt != null && t - b.treatingAt < 0.2)
      return ['treat', ((t - b.treatFrom) / clips.treat.duration) % 1, 0.5];

    const fired = b.poseFiredAt > 0 ? t - b.poseFiredAt : b.flash > 0 ? 0 : Infinity;
    if (fired >= 0 && fired < 0.23 && (!b.moving || b.flash > 0))
      return [pre + 'fire', 0.1 + (0.9 * fired) / 0.23, height];

    if (prev && prev !== st && b.stanceAt != null) {
      const d = prev === 'prone' || st === 'prone' ? 0.65 : 0.3;
      const p = fade((t - b.stanceAt) / d);
      if (p < 1) {
        height = heights[prev] + (height - heights[prev]) * p;
        const key = prev + '-to-' + st;
        if (clips[key]) return [key, p, height];
        return p < 0.5 ? [prev + '-to-crouch', p * 2, height] : ['crouch-to-' + st, p * 2 - 1, height];
      }
    }
    if (b.moving) {
      const key = motion(b, st);
      return [key, ((b.travel || 0) / (clips[key].stride || 1)) % 1, height];
    }
    if (b.reload > 0) {
      const weapon = b.weapon || b.sidearm?.w;
      const duration = weapon?.reloadTime || 2.5;
      return [pre + 'reload', fade(1 - b.reload / duration), height];
    }
    const aiming = b.steady ?? b.aimHeading != null;
    const key = pre + (aiming && st !== 'prone' ? 'aim' : 'idle');
    return [key, (t / clips[key].duration + (b.idx || 0) * 0.379) % 1, height];
  }
  // The tripod fixes the seat. Blend complete rig poses so the hip roll,
  // knee bend, hand reach and shadow always agree through a change of aim.
  const crewCache = new WeakMap();
  function crewFrame(seat, src, set, time, heading, meta) {
    let cache = crewCache.get(seat);
    const { w, h, cols, steps } = meta;
    if (!cache) {
      const surface = () => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c.getContext('2d');
      };
      cache = { ink: surface(), shade: surface(), last: time, feed: 0 };
      crewCache.set(seat, cache);
    }
    const { ink, shade } = cache;
    const a = heading - seat.baseHeading,
      turn = Math.atan2(Math.sin(a), Math.cos(a));
    const p = fade(0.5 + (0.5 * turn) / BraidNests.ARC) * (steps - 1);
    let clip,
      phase = 0;
    if (seat.role === 'gunner') {
      // A quick shoulder impulse then a quieter return. Keep the hands
      // on the grips even for consecutive rounds.
      const dt = Math.max(0, time - seat.firedAt);
      clip = dt < 0.14 ? 'gun-fire' : 'gun-hold';
      if (dt < 0.14) phase = dt < 0.064 ? 1 + dt / 0.064 : 2 + (dt - 0.064) / 0.076;
    } else {
      // Complete the reach on a short burst instead of snapping back.
      const delta = Math.max(0, Math.min(0.12, time - cache.last));
      const step = cache.feed + delta * 9;
      cache.feed = seat.feeding ? step % 12 : cache.feed > 0 && step < 12 ? step : 0;
      phase = cache.feed;
      clip = phase ? 'gun-feed' : 'gun-wait';
    }
    cache.last = time;
    if (cache.p === p && cache.clip === clip && cache.phase === phase) return cache;
    const reel = set.frames[clip];
    const low = Math.floor(p),
      high = Math.min(steps - 1, low + 1),
      frac = p - low;
    const frame = Math.floor(phase),
      next = (frame + 1) % reel[0].length,
      blend = phase - frame;
    ink.clearRect(0, 0, w, h);
    ink.save();
    ink.globalCompositeOperation = 'lighter';
    function put(i, weight) {
      if (weight <= 0) return;
      ink.globalAlpha = weight;
      ink.drawImage(src, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, w, h);
    }
    put(reel[low][frame], (1 - frac) * (1 - blend));
    put(reel[high][frame], frac * (1 - blend));
    put(reel[low][next], (1 - frac) * blend);
    put(reel[high][next], frac * blend);
    ink.restore();
    shade.clearRect(0, 0, w, h);
    shade.drawImage(ink.canvas, 0, 0);
    shade.save();
    shade.globalCompositeOperation = 'source-in';
    shade.fillStyle = '#090e08';
    shade.fillRect(0, 0, w, h);
    shade.restore();
    cache.p = p;
    cache.clip = clip;
    cache.phase = phase;
    return cache;
  }
  window.drawSoldier = function (ctx, body, time, Art, UnitMeta, ppm, Crew) {
    if (body.engineering && body.alive && !body.downed) {
      const task = body.engineering,
        demo = task.kind === 'demo';
      const src = Art[(body.side ? 'ge-' : 'us-') + (demo ? 'satchel-place' : 'treat')];
      const frame = Math.min(23, Math.floor(fade((time - task.at) / task.seconds) * 24));
      // The original 256px atlas is 80 px/m, with a hand lead to the right.
      const offset = demo ? 0.045 : 0.1 + 0.16 * Math.sin((Math.PI * frame) / 23);
      const x = (frame % 6) * 256,
        y = Math.floor(frame / 6) * 256;
      const angle = task.heading - offset;
      ctx.save();
      ctx.translate(0.08, 0.1);
      ctx.rotate(angle);
      ctx.globalAlpha *= 0.5;
      ctx.drawImage(silhouette(src), x / 2, y / 2, 128, 128, -1.6, -1.6, 3.2, 3.2);
      ctx.restore();
      ctx.save();
      ctx.rotate(angle);
      ctx.drawImage(src, x, y, 256, 256, -1.6, -1.6, 3.2, 3.2);
      ctx.restore();
      return;
    }
    if (body.gun && body.alive && !body.downed && time - body.gun.at >= 0.35 && Crew) {
      const r = body.gun,
        id = (body.side ? 'ge' : 'us') + '-' + r.role;
      const src = Art[id],
        set = Crew.roles[id];
      if (src?.naturalWidth && set && Number.isFinite(r.baseHeading)) {
        const c = crewFrame(r, src, set, time, body.heading, Crew);
        const w = Crew.w * BraidNests.M,
          h = Crew.h * BraidNests.M;
        ctx.save();
        ctx.translate(0.052, 0.075);
        ctx.rotate(r.baseHeading);
        ctx.globalAlpha *= 0.64;
        ctx.drawImage(c.shade.canvas, -w / 2, -h / 2, w, h);
        ctx.restore();
        ctx.save();
        ctx.rotate(r.baseHeading);
        ctx.drawImage(c.ink.canvas, -w / 2, -h / 2, w, h);
        ctx.restore();
        return;
      }
    }
    const id = 'unit' + body.side + '_' + (body.role || 0);
    const book = UnitMeta[id],
      image = Art[id];
    if (!book || !image?.naturalWidth || body.aboard) return;
    const [key, p, height] = pose(body, time, book.clips);
    const c = book.clips[key];
    const frame = Math.min(c.n - 1, Math.floor(c.n * fade(p)));
    const root = c.roots?.[frame];
    const rx = (root?.[0] || 0) / book.ppm,
      ry = (root?.[1] || 0) / book.ppm;
    const x = (c.left - c.dim / 2) / c.ppm - rx,
      y = (c.top - c.dim / 2) / c.ppm - ry;
    const w = c.w / c.ppm,
      h = c.h / c.ppm,
      sx = c.pitch * frame;
    const heading = body.heading || 0;
    const size = (body.build || 1) * (body.inTrench ? 0.9 : 1) * Math.min(4.4, Math.max(1, 8.5 / ppm));
    const offset = height * 0.43;
    ctx.save();
    ctx.scale(size, size);
    ctx.save();
    ctx.translate(offset * 0.8, offset);
    ctx.rotate(heading);
    ctx.globalAlpha *= 0.5;
    ctx.drawImage(silhouette(image), sx / 2, c.y / 2, c.w / 2, c.h / 2, x, y, w, h);
    ctx.restore();
    ctx.rotate(heading);
    if (!body.alive) ctx.globalAlpha *= 0.73;
    ctx.drawImage(image, sx, c.y, c.w, c.h, x, y, w, h);
    if (body.flash > 0 && c.muzzles && body.alive && !body.downed) {
      const muzzle = c.muzzles[frame];
      ctx.translate(muzzle[0] / book.ppm - rx, muzzle[1] / book.ppm - ry);
      ctx.fillStyle = 'rgba(255,170,47,.58)';
      ctx.beginPath();
      ctx.arc(0, -0.08, 0.19, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fff2b5';
      ctx.beginPath();
      ctx.moveTo(-0.08, 0.03);
      ctx.lineTo(0, -0.48);
      ctx.lineTo(0.08, 0.03);
      ctx.fill();
    }
    ctx.restore();
  };
})();
