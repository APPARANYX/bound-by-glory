/* Optional baked-sprite renderer (?spriteAtlas=1): the rifleman library from tools/sprite-baker, drawn
 * top-down and rotated to each man's heading. Presentation only: it reads render poses, never writes the
 * world. Off by default; with it off, or for anything it has no sheet for (another role, a man down,
 * dragging, climbing a trench edge, a sheet not loaded yet), BraidSprites draws the procedural figure as
 * before. ?spriteAtlas=all uses the rifleman sheets for every role (a preview, until the other roles are baked).
 * Locomotion frames follow distance travelled (body.travel / the clip's stride), never wall time. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAtlas = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var search = (typeof location !== 'undefined' && location.search) || '',
    m = /[?&]spriteAtlas=(1|on|true|all)\b/i.exec(search),
    ON = !!m,
    ALL_ROLES = !!(m && /all/i.test(m[1])),
    BASE = 'sprites/rifleman/',
    RIFLEMAN = 0,
    MIN_PX = 11; // the procedural figure's floor (sprites.js FLOOR_PX): a man never shrinks below an icon
  var atlas = null,
    loading = false,
    images = Object.create(null),
    deathPool = null;
  var FACTION = ['us', 'ge'];

  function load() {
    if (!ON || atlas || loading || typeof fetch === 'undefined') return;
    loading = true;
    fetch(BASE + 'atlas.json')
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (a) {
        atlas = a;
      })
      .catch(function () {
        atlas = null; // no atlas: the procedural figure stays
      });
  }
  function sheet(fac, name) {
    var F = atlas && atlas.factions[fac],
      c = F && F.clips[name];
    if (!c) return null;
    var key = fac + '/' + name,
      im = images[key];
    if (!im) {
      im = images[key] = new Image();
      im.decoding = 'async';
      im.src = BASE + c.file;
    }
    return im.complete && im.naturalWidth ? { clip: c, img: im } : null;
  }
  function frameOf(c, t) {
    var n = c.frames,
      k = Math.floor((t / c.duration) * n);
    return c.loop ? ((k % n) + n) % n : Math.max(0, Math.min(n - 1, k));
  }
  function wrap(a) {
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  /* Which clip and frame a living man shows. Null: leave him to the procedural figure. */
  function choose(body, now) {
    var stance = body.stance || 'stand',
      pre = stance === 'stand' ? '' : stance + '-';
    if (body.stanceFrom && body.stanceAt != null && body.stanceFrom !== stance && now != null) {
      var tname = body.stanceFrom + '-to-' + stance,
        dur = stance === 'prone' || body.stanceFrom === 'prone' ? 0.65 : 0.3,
        p = (now - body.stanceAt) / dur;
      if (p >= 0 && p < 1) return { name: tname, p: p };
    }
    if (body.moving) {
      var v = Math.hypot(body.vx || 0, body.vz || 0),
        h = body.heading || 0,
        back = v > 0.05 && (Math.sin(h) * body.vx + Math.cos(h) * body.vz) / v < -0.3;
      var name =
        stance === 'prone'
          ? back
            ? 'prone-back'
            : 'prone-crawl'
          : stance === 'crouch'
            ? back
              ? 'crouch-walk-back'
              : v > 2.2
                ? 'crouch-run'
                : 'crouch-walk'
            : back
              ? v > 2.4
                ? 'run-back'
                : 'walk-back'
              : v > 4.6
                ? 'sprint'
                : v > 2.4
                  ? 'run'
                  : 'walk';
      return { name: name, travel: body.travel || 0 };
    }
    if (body.reload > 0) return { name: pre + 'reload', reload: body.reload };
    if (body.flash > 0) return { name: pre + 'fire', p: 0.1 };
    if (stance === 'prone') return { name: 'prone-idle', t: now || 0 };
    var aiming = body.aimHeading != null && Math.abs(wrap(body.aimHeading - (body.heading || 0))) < 0.6;
    return { name: aiming ? pre + 'aim' : pre + 'idle', t: now || 0 };
  }
  function pick(c, ch) {
    if (ch.travel != null) return Math.floor((ch.travel / (c.strideM || 1)) * c.frames) % c.frames;
    if (ch.p != null) return Math.max(0, Math.min(c.frames - 1, Math.floor(ch.p * c.frames)));
    if (ch.reload != null) {
      // Reload counts down; show the clip over the reload's own length (2.5 s rifle cycle by default).
      var total = Math.max(ch.reload, 2.5);
      return frameOf(c, (1 - ch.reload / total) * c.duration);
    }
    return frameOf(c, ch.t);
  }
  function blit(ctx, s, k, x, y, scale, facing, mul) {
    var c = s.clip,
      r = c.rects[k],
      px = atlas.pxPerMetre,
      // Screen px per sheet px; never smaller than the procedural figure's floor (2.6 m wide).
      f = (Math.max(scale, MIN_PX / 2.6) / px) * mul,
      w = r[2] * f,
      root = c.root && c.root[k];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facing);
    if (root) ctx.translate(-root[0] * f, -root[1] * f);
    ctx.drawImage(s.img, r[0], r[1], r[2], r[3], -w / 2, -w / 2, w, w);
    ctx.restore();
  }
  function usable(body) {
    return ON && atlas && (ALL_ROLES || body.role === RIFLEMAN) && FACTION[body.side];
  }

  /* The living man's body layer. True when drawn; false leaves him to BraidSprites. */
  function drawBody(ctx, body, x, y, scale, now) {
    load();
    if (!usable(body) || body.downed || body.dragging || body.climb) return false;
    var ch = choose(body, now),
      s = ch && sheet(FACTION[body.side], ch.name);
    if (!s && ch && ch.p != null && ch.name.indexOf('-to-') > 0) {
      ch = choose(Object.assign({}, body, { stanceFrom: null }), now);
      s = sheet(FACTION[body.side], ch.name);
    }
    if (!s) return false;
    var facing = !body.moving && body.aimHeading != null ? body.aimHeading : body.heading || 0;
    blit(ctx, s, pick(s.clip, ch), x, y, scale, facing, (body.build || 1) * (body.inTrench ? 0.9 : 1));
    return true;
  }

  /* The dead: a death clip played once from his death, then its last frame. Deaths whose clip carries him
     more than 1.3 m are left out, and with no room to fall (fallRoom 0) he gets the one that moves least. */
  function deaths(fac, stance) {
    if (!deathPool) deathPool = {};
    var key = fac + stance;
    if (deathPool[key]) return deathPool[key];
    var F = atlas.factions[fac],
      out = [];
    Object.keys(F.clips).forEach(function (n) {
      var c = F.clips[n];
      if (n.indexOf('death-') !== 0 || c.stance !== stance) return;
      var r = c.root && c.root[c.frames - 1],
        d = r ? Math.hypot(r[0], r[1]) / atlas.pxPerMetre : 0;
      if (d <= 1.3) out.push({ name: n, d: d });
    });
    out.sort(function (a, b) {
      return a.d - b.d || (a.name < b.name ? -1 : 1);
    });
    return (deathPool[key] = out);
  }
  function drawCorpse(ctx, body, x, y, scale, now) {
    load();
    if (!usable(body)) return false;
    var fac = FACTION[body.side],
      was = body.deathStance || 'stand',
      pool = deaths(fac, was);
    if (!pool.length && was !== 'stand') pool = deaths(fac, 'stand');
    if (!pool.length) return false;
    var pickD =
        body.fallRoom === 0 ? pool[0] : pool[Math.floor((body.look || 0) * pool.length) % pool.length],
      s = sheet(fac, pickD.name);
    if (!s) return false;
    var age = Math.max(0, (now || 0) - (body.diedAt || 0));
    blit(
      ctx,
      s,
      frameOf(s.clip, age),
      x,
      y,
      scale,
      body.heading || 0,
      (body.build || 1) * (body.inTrench ? 0.9 : 1)
    );
    return true;
  }

  return {
    on: ON,
    load: load,
    drawBody: drawBody,
    drawCorpse: drawCorpse,
    ready: function () {
      return !!atlas;
    }
  };
});
