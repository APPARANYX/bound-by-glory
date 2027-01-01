/* BRAID lab sound — the main game's clips, heard from the camera.
 *
 * Plays the same files the 3D game plays (Assets/audio/manifest.json, served
 * by the deployed site; nothing is copied or re-hosted here), with the
 * game's own numbers:
 *   gunshots   near clip, linear to 145 m (rolloff 1.5); distant clip to
 *              3500 m; equal-power crossfade 70-145 m
 *   voices     linear to 95 m (rolloff 1.7), dropped beyond 120 m;
 *              6 s per man, 2.5 s per squad, at most 4 at once
 *   combat fx  flyby 10 m, impacts 40 m, ricochet 60 m, flesh 40 m, pain 60 m
 *   foley 30 m, grenade explosion 800 m, weapon tails 1500 m
 *   soldiers   footsteps by the ground under each man, a stride per 0.75 m
 *              walking to 1.4 m sprinting; cloth at a change of stance; gear
 *              rattle and buckles now and then, more the faster he goes
 *              (all foley, 30 m; ?foley=0 off)
 *   delay      distance / 343 m/s; air absorption as a distance low-pass
 *   mix        weapon 1.8, voice 1.65, foley 1.25, combat 1.3 (00a-audio-mix)
 *
 * The listener is the camera centre, a little above the ground: the higher
 * the view (zoomed out), the farther everything is. It never reads or
 * changes the simulation: it consumes battle.sounds (world events), and
 * watches actions and postures for callouts and foley.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAudio = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // BRAID role -> the fielded weapon model it carries, per side.
  var WEAPON = [
    { 0: 'm1-garand', 1: 'm1919a6', 2: 'm1-carbine', 3: 'thompson' },
    { 0: 'kar98k', 1: 'mg42', 2: 'fg42', 3: 'mp40' }
  ];
  var AUTOMATIC = { m1919a6: 1, thompson: 1, mg42: 1, mp40: 1, fg42: 1 };
  // Reload stages, in order, per mechanism (15-weapon-foley-audio).
  var RELOAD = {
    'm1-garand': ['clipPing', 'reloadClipInsert', 'reloadBoltRelease'],
    kar98k: ['reloadBoltOpen', 'reloadStripperClip', 'reloadBoltClose'],
    'm1-carbine': ['reloadMagOut', 'reloadMagIn', 'reloadCharge'],
    thompson: ['reloadMagOut', 'reloadMagIn', 'reloadCharge'],
    mp40: ['reloadMagOut', 'reloadMagIn', 'reloadCharge'],
    fg42: ['reloadMagOut', 'reloadMagIn', 'reloadCharge'],
    mg42: ['reloadCoverOpen', 'reloadBeltLay', 'reloadCoverClose', 'reloadCharge'],
    m1919a6: ['reloadCoverOpen', 'reloadBeltLay', 'reloadCoverClose', 'reloadCharge']
  };
  var MIX = { weapon: 1.8, voice: 1.65, foley: 1.25, combat: 1.3 };
  var NEAR = { max: 145, rolloff: 1.5 },
    FAR = { max: 3500, rolloff: 1 };

  function defaultBase() {
    var q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('audioBase') : null;
    if (q) return q.replace(/\/?$/, '/');
    var p = location.pathname,
      i = p.indexOf('/preview/');
    // A preview lives at /<root>/preview/<slug>/braid/; the clips at /<root>/Assets/audio/.
    if (i >= 0) return p.slice(0, i + 1) + 'Assets/audio/';
    return new URL('../Assets/audio/', location.href).href;
  }
  function hash(n) {
    var s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }
  function linear(d, max, rolloff) {
    var ref = 1;
    if (d <= ref) return 1;
    return Math.max(0, 1 - (rolloff * (Math.min(d, max) - ref)) / (max - ref));
  }

  // Ground -> the footsteps category's key (+ 'Walk' or 'Run'). The first three are recorded sets.
  var STEP_KEY = {
    grass: 'pastureGrass',
    cobbles: 'cobbledStreet',
    rubble: 'rubble',
    dirt: 'dirt',
    mud: 'mud',
    water: 'water',
    wood: 'wood',
    metal: 'metal',
    sand: 'sand',
    snow: 'snow'
  };
  var PAVED = { 'urban-village': 1, 'urban-town': 1, metropolitan: 1, station: 1, port: 1 };
  var HOLE = { trench: 1, foxhole: 1, crater: 1 };
  /* What a man's boots are on, read from the terrain (never changed): water, a bridge's deck, a house's
     floor, a hole, a road or the field, and the weather the menu chose (climate.js: snow lies everywhere
     outdoors; rain turns dirt to mud). A bridge's deck is the art climate.js draws on it: planks, stone
     or a steel girder deck (its deck(): index + rotation). */
  function groundAt(T, x, z) {
    var c = typeof globalThis !== 'undefined' ? globalThis.BraidClimate : null,
      o = c && c.enabled && c.options ? c.options : {},
      snow = o.weather === 'snow' || o.season === 'winter',
      wet = o.weather === 'rain' || o.weather === 'storm',
      w = T.watercourse,
      s = w ? w.surface(x, z) : 'land';
    if (s === 'deep' || s === 'surf' || s === 'ford') return 'water';
    if (s === 'deck') {
      if (w.sea || !c || !c.enabled) return 'wood';
      var rot = w.bridges.length ? Math.abs(Math.round(w.bridges[0].x)) % 3 : 0;
      for (var k = 0; k < w.bridges.length; k++) {
        var b = w.bridges[k];
        if (Math.abs(x - b.x) <= b.hw && Math.abs(z - b.z) <= b.hd)
          return ['wood', 'cobbles', 'metal'][(k + rot) % 3];
      }
      return 'wood';
    }
    var f = T.featureAt(x, z),
      sc = T.scenery || {},
      region = sc.region || sc.kind || '',
      // Towns, the station and the port lay setts on their streets; the country's lanes are earth.
      paved = !!(sc.urban || sc.city || sc.port || PAVED[region]);
    if (f && f.type === 'floor') return 'wood';
    if (snow) return 'snow';
    if (s === 'sand') return wet ? 'dirt' : 'sand';
    if (f && HOLE[f.type]) return wet || region === 'polders' ? 'mud' : 'dirt';
    if (T.onRoad(x, z)) return paved ? 'cobbles' : region === 'desert' ? 'sand' : wet ? 'mud' : 'dirt';
    if (region === 'desert') return 'sand';
    if (region === 'polders') return 'mud';
    if (region === 'ardennes') return 'dirt';
    return 'grass';
  }
  /* How loud a man's foley is at h metres (across the ground) from the listener, heard at a man's ear height:
     the inverse-distance law, -6 dB each time the distance doubles (1.7 m 0 dB, 3.4 m -6, 6.8 m -12, 10 m
     -15, 20 m -21), faded out over the last 5 m before 30 m so a step never pops in. The camera's height is not
     the ear: with it (the old linear 30 m ramp from the camera, ?foleyFalloff=linear) a man 10 m off sounded
     barely quieter than the played man. Only in a view near the ground (FOLEY_ALT): the map view hears none. */
  var EAR = 1.7,
    FOLEY_REACH = 30,
    FOLEY_ALT = 20,
    OWN = 0.75; // the played man's own steps sit where the ramp had them (0.72 at a desktop's 9 m view height)
  function foleyLevel(h) {
    var d = Math.hypot(h, EAR);
    return OWN * Math.min(1, EAR / d) * Math.max(0, Math.min(1, (FOLEY_REACH - h) / 5));
  }
  /* Measured on the mastered takes (first takes, never re-rolled): the near silence one starts with (s), skipped so
     the step lands with the foot; and how much louder a quiet take plays, to match its set. A game build's own
     manifest may name the same clip with a local/ prefix (sound.js: where the site's manifest has none). */
  var TRIM = {
    'footsteps/dirt/walk-03.mp3': [0.22, 1],
    'footsteps/metal/walk-02.mp3': [0, 2],
    'footsteps/mud/walk-02.mp3': [0.4, 1]
  };
  function foleyTrim(path) {
    return (path && (TRIM[path] || TRIM[path.replace(/^local\//, '')])) || null;
  }
  function create(opts) {
    opts = opts || {};
    var base = opts.base || defaultBase(),
      manifest = null,
      manifestErr = null,
      unlockErr = null,
      ac = null,
      master = null,
      enabled = false,
      volume = 0.8,
      buffers = Object.create(null), // url -> AudioBuffer | Promise | 'bad'
      active = 0,
      MAX_ACTIVE = 48,
      seen = { battle: null, seq: 0 },
      airSources = new Set(),
      airEnabled = false,
      airEpoch = 0,
      skipAir = false,
      watch = [], // per soldier: last action, stance, last fire
      voiceAt = [],
      squadVoiceAt = [],
      voicesNow = 0,
      lastVoice = 0,
      lastWatch = 0,
      counters = { played: 0, dropped: 0, missing: 0, foley: 0 },
      // Soldier foley (footsteps, cloth, gear): opts.foley, else ?foley=0 turns it off.
      foleyOn =
        opts.foley != null
          ? !!opts.foley
          : !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('foley') === '0'),
      // ?foleyFalloff=linear: the first falloff (a linear 30 m ramp from the camera) instead of foleyLevel.
      linearFalloff =
        (opts.foleyFalloff ||
          (typeof location !== 'undefined' && new URLSearchParams(location.search).get('foleyFalloff'))) ===
        'linear';

    // A PR preview normally shares the site's audio. Only its air clips may
    // come from the separately verified Defold build on the same site.
    function airPreviewBase() {
      if (opts.base || typeof location === 'undefined' || !location.pathname) return null;
      var i = location.pathname.indexOf('/preview/');
      if (i < 0) return null;
      var q = new URLSearchParams(location.search),
        build = q.get('airAudioBuild');
      if (q.get('audioBase') || !build || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(build)) return null;
      return location.pathname.slice(0, i + 1) + 'defold/' + build + '/air-audio/';
    }
    var airBase = airPreviewBase();
    function hasAir(battle) {
      return !!battle?.airRequested?.();
    }
    // Lab builds the two cue families locally. The Defold sound host asks its own
    // page to build them and acknowledges them through the normal clip queue.
    var lastFall = 0,
      mortarEpoch = -1;
    function prepareMortar(burstsOnly = false) {
      for (const kind of burstsOnly ? ['burst'] : ['fall', 'burst'])
        for (let i = 0; i < 3; i++) {
          const key = 'mortar/' + kind + '-' + i;
          if (buffers[base + key]) continue;
          if (!ac.createBuffer) {
            load(key);
            continue;
          }
          try {
            buffers[base + key] = globalThis.BraidMortar.synth(ac, key) || 'bad';
          } catch (_) {
            buffers[base + key] = 'bad';
          }
        }
    }
    function loadManifest(battle) {
      if (manifest || manifestErr) return Promise.resolve(manifest);
      return fetch(base + 'manifest.json', { cache: 'no-cache' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (m) {
          manifest = m;
          // Put the enabled mission clips ahead of general foley in the native fetch queue.
          if (battle?.mortar) prepareMortar();
          if (hasAir(battle)) preloadAir(battle);
          preload();
          return m;
        })
        .catch(function (e) {
          manifestErr = String(e.message || e);
          return null;
        });
    }
    function cat(name) {
      return (manifest && manifest.categories && manifest.categories[name]) || null;
    }
    function list(catName, key) {
      var c = cat(catName);
      return (c && c[key]) || [];
    }
    function load(path) {
      var url = base + path,
        b = buffers[url];
      if (b) return b;
      var airClip =
        airBase &&
        /^aircraft\/(?:bomber-pass-0[12]|bomb-drop-01|bomb-explosion-0[12]|transport-pass-0[12]|canopy-open-01|canopy-cloth-01|touchdown-01|fighter-pass-0[12]|dive-01|strafing-0[12]|p47-an-m2|fw190-a8-mg131|fw190-a8-mg151-20)\.mp3$/.test(
          path
        );
      var p = fetch(airClip ? airBase + path : url)
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.arrayBuffer();
        })
        .then(function (ab) {
          return new Promise(function (res, rej) {
            ac.decodeAudioData(ab, res, rej);
          });
        })
        .then(function (buf) {
          buffers[url] = buf;
          return buf;
        })
        .catch(function () {
          buffers[url] = 'bad';
          counters.missing++;
          return null;
        });
      buffers[url] = p;
      return p;
    }
    // Gunshots, tails, combat and grenades are loaded up front; voices and
    // most foley load the first time they are needed.
    function preload() {
      if (!ac || !manifest) return;
      WEAPON.forEach(function (side) {
        Object.keys(side).forEach(function (r) {
          var w = 'weapon.' + side[r];
          list(w, 'fire').concat(list(w, 'fireDistant'), list(w, 'fireTail')).forEach(load);
        });
      });
      ['flyby', 'ricochet', 'impacts', 'flesh', 'pain', 'grenades']
        .concat(foleyOn ? ['footsteps', 'foley'] : [])
        .forEach(function (k) {
          var c = cat(k);
          if (c)
            Object.keys(c).forEach(function (key) {
              c[key].forEach(load);
            });
        });
    }
    function pick(files, n) {
      if (!files || !files.length) return null;
      return files[Math.floor(hash(n) * files.length) % files.length];
    }

    /* One playback. g: gain before distance; pos: world x, z; d: distance;
       pan from the screen-x offset; delay by the speed of sound. Returns
       false if dropped (not loaded yet, or too many playing). */
    function play(path, g, src, L, o) {
      if (!path || g <= 0.002) return false;
      var url = base + path,
        buf = buffers[url];
      if (!buf || buf === 'bad' || typeof buf.then === 'function') {
        if (!buf) load(path);
        counters.dropped++;
        return false;
      }
      if (active >= MAX_ACTIVE) {
        counters.dropped++;
        return false;
      }
      var s = ac.createBufferSource(),
        gn = ac.createGain(),
        lp = ac.createBiquadFilter(),
        pn = ac.createStereoPanner ? ac.createStereoPanner() : null,
        d = o.d;
      s.buffer = buf;
      if (o.rate) s.playbackRate.value = o.rate;
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(900, 20000 * Math.exp(-d / 420));
      gn.gain.value = g;
      s.connect(lp);
      lp.connect(gn);
      if (pn) {
        pn.pan.value = Math.max(-0.85, Math.min(0.85, (src.x - L.x) / Math.max(25, L.alt * 1.4)));
        gn.connect(pn);
        pn.connect(master);
      } else gn.connect(master);
      active++;
      if (o.voice) voicesNow++;
      if (o.air) airSources.add(s);
      s.onended = function () {
        active--;
        if (o.voice) voicesNow--;
        if (o.air) airSources.delete(s);
      };
      s.start(ac.currentTime + (o.delay || 0) + Math.min(0.3, d / 343) * (o.noDelay ? 0 : 1), o.skip || 0);
      counters.played++;
      return true;
    }
    function distTo(L, x, z) {
      var dx = x - L.x,
        dz = z - L.z;
      return Math.sqrt(dx * dx + dz * dz + L.alt * L.alt);
    }
    function horiz(L, x, z) {
      return Math.hypot(x - L.x, z - L.z);
    }

    /* ---- events from the world ---- */
    function gunshot(e, L, n, speed) {
      var model = WEAPON[e.side][e.role] || WEAPON[e.side][0],
        w = 'weapon.' + model,
        d = distTo(L, e.x, e.z),
        base = 0.18 * MIX.weapon;
      // Equal-power crossfade between the near and distant recordings.
      var t = Math.max(0, Math.min(1, (d - 70) / 75)),
        gn = Math.cos((t * Math.PI) / 2),
        gf = Math.sin((t * Math.PI) / 2);
      var delay = e.delay ? e.delay / (speed > 0 ? speed : 1) : 0;
      if (gn > 0.01)
        play(pick(list(w, 'fire'), n), base * gn * linear(d, NEAR.max, NEAR.rolloff), e, L, {
          d: d,
          delay: delay
        });
      if (gf > 0.01)
        play(pick(list(w, 'fireDistant'), n + 1), base * gf * linear(d, FAR.max, FAR.rolloff), e, L, {
          d: d,
          delay: delay
        });
      // A round passing close by the listener: supersonic crack, or the
      // whiz of a pistol-calibre SMG round.
      var lx = L.x - e.x,
        lz = L.z - e.z,
        sx = e.tx - e.x,
        sz = e.tz - e.z,
        sl = Math.hypot(sx, sz) || 1,
        along = (lx * sx + lz * sz) / sl;
      if (along > 5 && along < sl + 15 && L.alt < 60) {
        var perp = Math.abs(lx * sz - lz * sx) / sl;
        if (perp < 6) {
          var subsonic = model === 'thompson' || model === 'mp40';
          play(
            pick(list('flyby', subsonic ? 'whiz' : 'crack'), n + 2),
            0.55 * MIX.combat * (1 - perp / 7),
            L,
            L,
            {
              d: perp,
              noDelay: true,
              delay: delay
            }
          );
        }
      }
      // Kar98k: work the bolt after each shot.
      if (model === 'kar98k') foley(w, 'boltCycle', e, L, n + 3, 0.45);
      var wt = watch[e.from] || (watch[e.from] = {});
      wt.lastFire = performanceNow();
      wt.model = model;
      wt.fx = e.x;
      wt.fz = e.z;
      wt.side = e.side;
    }
    function foley(w, key, e, L, n, delay) {
      var d = distTo(L, e.x, e.z);
      if (d > 30) return;
      play(pick(list(w, key), n), 0.5 * MIX.foley * linear(d, 30, 1), e, L, { d: d, delay: delay || 0 });
    }
    function impact(e, L, n) {
      var d = distTo(L, e.x, e.z);
      if (d > 40) return;
      var surf = e.surface === 'solid' ? 'masonry' : e.surface || 'dirt';
      play(pick(list('impacts', surf), n), 0.4 * MIX.combat * Math.pow(linear(d, 40, 1), 1.3), e, L, {
        d: d
      });
      // A glancing round off stone sometimes whines away.
      if (surf === 'masonry' && hash(n * 1.7) < 0.2 && d < 60)
        play(pick(list('ricochet', 'whine'), n + 5), 0.45 * MIX.combat * linear(d, 60, 1), e, L, {
          d: d,
          delay: 0.02
        });
    }
    function flesh(e, L, n) {
      var d = distTo(L, e.x, e.z);
      if (d < 40) play(pick(list('flesh', 'hit'), n), 0.45 * MIX.combat * linear(d, 40, 1), e, L, { d: d });
      if (e.pain && d < 60)
        play(pick(list('pain', e.pain), n + 1), 0.5 * MIX.combat * linear(d, 60, 1), e, L, {
          d: d,
          delay: 0.08
        });
    }
    function grenadeThrow(e, L, n) {
      var d = distTo(L, e.x, e.z);
      if (d > 30) return;
      var g = 0.55 * MIX.foley * linear(d, 30, 1);
      if (e.side === 0) {
        play(pick(list('grenades', 'pin'), n), g, e, L, { d: d });
        play(pick(list('grenades', 'spoon'), n + 1), g, e, L, { d: d, delay: 0.35 });
      } else play(pick(list('grenades', 'igniter'), n), g, e, L, { d: d });
    }
    function stopAir() {
      airSources.forEach(function (s) {
        if (s.stop) s.stop();
      });
      airSources.clear();
    }
    // The hosted catalog can predate drops. The pinned build supplies these
    // five names even when the site still has only bombers and fighters.
    var dropClips = {
      transportPass: ['aircraft/transport-pass-01.mp3', 'aircraft/transport-pass-02.mp3'],
      canopyOpen: ['aircraft/canopy-open-01.mp3'],
      canopyCloth: ['aircraft/canopy-cloth-01.mp3'],
      touchdown: ['aircraft/touchdown-01.mp3']
    };
    var batteryClips = {
      'anM2': ['aircraft/p47-an-m2.mp3'],
      'mg131': ['aircraft/fw190-a8-mg131.mp3'],
      'mg151': ['aircraft/fw190-a8-mg151-20.mp3']
    };
    function aircraftClips(key) {
      var files = list('aircraft', key);
      return files.length ? files : dropClips[key] || batteryClips[key] || [];
    }
    function preloadAir(battle) {
      function loadKey(key) {
        aircraftClips(key).forEach(load);
      }
      if (battle.airBombing) ['bomberPass', 'bombDrop', 'bombExplosion'].forEach(loadKey);
      if (battle.airDrop) Object.keys(dropClips).forEach(loadKey);
      if (battle.airStrafe)
        ['fighterPass', 'dive', ...(battle.airBattery ? Object.keys(batteryClips) : ['strafing'])].forEach(
          loadKey
        );
    }
    var airGain = {
      bombExplosion: 0.9,
      bombDrop: 0.35,
      bomberPass: 0.5,
      transportPass: 0.46,
      canopyOpen: 0.26,
      canopyCloth: 0.15,
      touchdown: 0.26,
      fighterPass: 0.5,
      dive: 0.28,
      strafing: 0.45,
      anM2: 0.5,
      mg131: 0.36,
      mg151: 0.48
    };
    // Three pitches for one two-second clip. Rotate per side without drawing simulation RNG.
    const whistleRates = [1, 1.07, 1.035];
    const nextWhistle = [0, 1];
    function airCue(e, L, n) {
      // Only the bomber art has an upstream offset. Other cues already carry their source position.
      var blast = e.air === 'bombExplosion',
        offset = e.air === 'bomberPass' || e.air === 'bombDrop',
        src = offset ? { x: e.x + (e.side === 0 ? -16 : 16), z: e.z } : e,
        d = distTo(L, src.x, src.z),
        reach = blast ? 800 : (manifest.runtime && manifest.runtime.aircraftMaxDistance) || 420,
        gain = airGain[e.air],
        clips = aircraftClips(e.air),
        path = clips[e.side] || clips[0];
      // Unavailable or cold clip: use a ready sibling, then the original explosion, never both.
      function ready(p) {
        var b = p && buffers[base + p];
        return b && b !== 'bad' && !b.then;
      }
      if (!ready(path)) path = clips.find(ready);
      if (!path && blast) path = pick(list('grenades', 'explosion'), n);
      if (!path) return;
      const options = { d, air: true };
      if (e.air === 'bombDrop') {
        options.rate = whistleRates[nextWhistle[e.side]];
        nextWhistle[e.side] = (nextWhistle[e.side] + 1) % whistleRates.length;
      }
      play(path, gain * MIX.combat * linear(d, reach, 1), src, L, options);
    }
    function explosion(e, L, n) {
      const d = distTo(L, e.x, e.z);
      const gain = 0.9 * MIX.combat * linear(d, 800, 1);
      const options = { d, rate: e.demolition ? 0.8 : 1 };
      // Pick one clip before playback. Native and still-loading mixers use the standard blast.
      if (L.handSound && e.frag && (e.side === 0 || e.side === 1)) {
        const takes = list('grenades', 'explosion');
        const ready = path => {
          const buf = path && buffers[base + path];
          return buf && buf !== 'bad' && !buf.then;
        };
        // Use separate takes, retaining the pitch contrast on a partial or still-loading manifest.
        const take = takes[e.side];
        const clip = ready(take) ? take : takes.find(ready);
        options.rate = (e.side === 0 ? 1.08 : 0.91) + (hash(n) - 0.5) * 0.04;
        play(clip || pick(takes, n), gain, e, L, options);
        return;
      }
      const key = 'mortar/burst-' + (n % 3);
      const burst = e.demolition && buffers[base + key];
      const clip = burst && burst !== 'bad' && !burst.then ? key : pick(list('grenades', 'explosion'), n);
      play(clip, gain, e, L, options);
    }
    function reload(e, L, n, speed) {
      var model = WEAPON[e.side][e.role] || WEAPON[e.side][0],
        stages = RELOAD[model] || [],
        dur = (e.dur || 2.5) / Math.max(0.25, speed);
      stages.forEach(function (k, s) {
        foley('weapon.' + model, k, e, L, n + s, (dur * (s + 0.5)) / stages.length);
      });
    }

    /* ---- callouts ---- */
    function voice(battle, idx, event, L, n) {
      if (!manifest || !manifest.callouts) return;
      var rt = battle.rt,
        side = rt.i.side[idx],
        x = rt.f.x[idx],
        z = rt.f.z[idx];
      if (horiz(L, x, z) > 120) return;
      var now = performanceNow(),
        sq = rt.i.parent[idx];
      if (now - (voiceAt[idx] || -1e9) < 6000) return;
      if (sq >= 0 && now - (squadVoiceAt[sq] || -1e9) < 2500) return;
      if (voicesNow >= 4 || now - lastVoice < 220) return;
      var files = ((manifest.callouts[side ? 'ge' : 'us'] || {}).events || {})[event];
      var path = pick(files, n);
      if (!path) return;
      // The deploy builds two pitch variants of every voice; each man keeps one.
      var prof = idx % 3,
        variant =
          prof === 0 ? path : path.replace(/\.mp3$/, prof === 1 ? '.pitch-low.mp3' : '.pitch-high.mp3');
      if (buffers[base + variant] === 'bad') variant = path;
      var d = distTo(L, x, z);
      // Fetch the clip even when it is too far to hear this time, so the
      // next call of this line plays once the camera is close.
      if (!buffers[base + variant]) load(variant);
      if (play(variant, 0.24 * MIX.voice * linear(d, 95, 1.7), { x: x, z: z }, L, { d: d, voice: true })) {
        voiceAt[idx] = now;
        if (sq >= 0) squadVoiceAt[sq] = now;
        lastVoice = now;
      }
    }
    var ACTION_CALL = {
      cover: function (c) {
        return c.underFire ? 'takeCover' : null;
      },
      bound: function () {
        return 'movingCover';
      },
      support: function () {
        return 'baseOfFire';
      },
      grenade: function () {
        return 'grenadeIncoming';
      },
      break: function () {
        return 'breaking';
      },
      fallback: function () {
        return 'retreat';
      },
      clear: function () {
        return 'clearHouse';
      },
      displace: function () {
        return 'reposition';
      },
      drag: function () {
        return 'woundedFriend';
      }
    };
    function watchSoldiers(battle, L, speed) {
      var rt = battle.rt,
        now = performanceNow(),
        // The wall time since the last look (s), over which this look's footsteps are spread; foley plays.
        wall = lastWatch ? Math.max(0, Math.min(0.3, (now - lastWatch) / 1000)) : 0,
        budget = { n: 8 };
      for (var k = 0; k < battle.order.length; k++) {
        var body = battle.bodies[battle.order[k]],
          i = body.idx,
          w = watch[i] || (watch[i] = {});
        if (!body.alive) continue;
        var act = rt.actionName[i],
          contact = rt.isContact(i);
        if (w.act != null && act !== w.act && ACTION_CALL[act]) {
          var ev = ACTION_CALL[act]({ underFire: !!rt.i.underFire[i] });
          if (ev) voice(battle, i, ev, L, i * 7 + Math.floor(battle.time));
        }
        // First sight of the enemy: called by direction relative to him. Not by a man who has broken or panics
        // (fleeSilence: he reports nothing).
        var fleeing = !!rt.flags.fleeSilence && (act === 'break' || act === 'panic');
        if (w.contact === false && contact && !fleeing) {
          var th = rt.bestTrack(i),
            ev2 = 'contactFront';
          if (th) {
            var bearing = Math.atan2(th.x - body.x, th.z - body.z) - (body.heading || 0),
              rel = Math.atan2(Math.sin(bearing), Math.cos(bearing));
            ev2 = rel > 0.8 ? 'contactRight' : rel < -0.8 ? 'contactLeft' : 'contactFront';
            /* trackMotion: a man seen moving is called by the way he goes: across his front, left or right; at a
               run toward or away from him. */
            var sp = rt.flags.trackMotion ? Math.hypot(th.vx || 0, th.vz || 0) : 0;
            if (sp > 0.8) {
              var across = (th.vx * Math.cos(body.heading || 0) - th.vz * Math.sin(body.heading || 0)) / sp;
              ev2 =
                across > 0.6
                  ? 'enemyMovingRight'
                  : across < -0.6
                    ? 'enemyMovingLeft'
                    : sp > 2.5
                      ? 'enemyRunning'
                      : ev2;
            }
          }
          voice(battle, i, ev2, L, i * 11 + Math.floor(battle.time));
        }
        // friendSight: a man who finds himself cut off (nobody seen or heard, no answer) calls out for his squad.
        var cut = !!rt.i.isolated[i];
        if (rt.flags.friendSight && w.isolated === false && cut)
          voice(battle, i, 'cutOff', L, i * 13 + Math.floor(battle.time));
        w.isolated = cut;
        // Machine gunners: bipod down when they go prone, up when they rise.
        if (
          body.role === 1 &&
          w.stance &&
          w.stance !== body.stance &&
          (w.stance === 'prone' || body.stance === 'prone')
        ) {
          var model = WEAPON[body.side][1];
          foley(
            'weapon.' + model,
            body.stance === 'prone' ? 'bipodDeploy' : 'bipodFold',
            body,
            L,
            i + k,
            0.1
          );
        }
        // The tail of an automatic burst once the trigger is released.
        if (
          w.lastFire &&
          AUTOMATIC[w.model] &&
          !w.tailDone &&
          now - w.lastFire > 180 / Math.max(0.5, speed)
        ) {
          var d = distTo(L, w.fx, w.fz);
          if (d < 1500)
            play(
              pick(list('weapon.' + w.model, 'fireTail'), i + Math.floor(now)),
              0.18 * 1.35 * linear(d, 1500, 1),
              { x: w.fx, z: w.fz },
              L,
              { d: d }
            );
          w.tailDone = true;
        }
        if (w.lastFire && now - w.lastFire < 100) w.tailDone = false;
        w.act = act;
        w.contact = contact;
        w.stance = body.stance;
        if (foleyOn) bodyFoley(battle, body, w, L, i, wall, budget);
      }
      lastWatch = now;
    }

    /* ---- soldier foley ---- */
    // A step's clip: the ground's run or walk takes, else its walk takes played a touch quicker, else dirt,
    // else grass (whatever the manifest has).
    function stepClip(ground, run, n) {
      var tries = [ground, 'dirt', 'grass'];
      for (var t = 0; t < tries.length; t++) {
        var key = STEP_KEY[tries[t]];
        if (run && list('footsteps', key + 'Run').length) return [pick(list('footsteps', key + 'Run'), n), 1];
        if (list('footsteps', key + 'Walk').length)
          return [pick(list('footsteps', key + 'Walk'), n), run ? 1.08 : 1];
      }
      return null;
    }
    /* One man's foley since the last look: his strides (distance walked, so a step falls where the foot
       would), spread over the time since then so they keep their beat; his cloth when his stance changed;
       and, on a step, gear rattle and buckles at random, more often the faster he moves. Nothing when he
       is out of earshot (30 m), and never more than budget.n plays a look, leaving room for the guns. */
    function fplay(path, g, src, L, o) {
      var t = foleyTrim(path);
      if (t) {
        o.skip = t[0];
        g *= t[1];
      }
      if (!play(path, g, src, L, o)) return false;
      counters.foley++;
      return true;
    }
    function bodyFoley(battle, body, w, L, i, wall, budget) {
      var x = body.x,
        z = body.z,
        t = battle.time;
      if (w.ft == null || t < w.ft || t - w.ft > 2) {
        w.fx = x;
        w.fz = z;
        w.ft = t;
        w.fStance = body.stance;
        w.stride = 0;
        return;
      }
      var dt = t - w.ft,
        moved = Math.hypot(x - w.fx, z - w.fz),
        was = w.fStance;
      w.fx = x;
      w.fz = z;
      w.ft = t;
      w.fStance = body.stance;
      if (dt <= 0) return;
      var h = horiz(L, x, z),
        d = linearFalloff ? distTo(L, x, z) : Math.hypot(h, EAR),
        near = (linearFalloff ? d < 30 : h < FOLEY_REACH && L.alt <= FOLEY_ALT) && active < MAX_ACTIVE - 12,
        g = 0.5 * MIX.foley * (linearFalloff ? linear(d, 30, 1) : foleyLevel(h)),
        n0 = i * 131 + Math.floor(t * 10);
      if (was && was !== body.stance && near && budget.n > 0) {
        var key =
          body.stance === 'prone'
            ? 'proneDrop'
            : body.stance === 'crouch' && was === 'stand'
              ? 'stanceDown'
              : 'stanceUp';
        if (fplay(pick(list('foley', key), n0), g * (key === 'proneDrop' ? 1 : 0.8), body, L, { d: d })) {
          budget.n--;
        }
      }
      if (moved < 0.02 || moved > 8) return;
      var v = moved / dt,
        prone = body.stance === 'prone',
        run = v >= 2,
        len = prone ? 1.2 : v < 2 ? 0.75 : v < 3.6 ? 1.05 : 1.4,
        s0 = w.stride || 0;
      w.stride = s0 + moved;
      if (!near) {
        w.stride %= len;
        return;
      }
      var ground = null;
      for (var k = 1; w.stride >= len && k <= 3; k++) {
        w.stride -= len;
        if (budget.n <= 0) continue;
        var at = (len * k - s0) / moved,
          delay = Math.max(0, Math.min(0.3, at * wall)),
          n = n0 + k * 17 + (w.steps = (w.steps || 0) + 1);
        if (prone) {
          if (fplay(pick(list('foley', 'crawl'), n), g * 0.7, body, L, { d: d, delay: delay })) budget.n--;
          continue;
        }
        if (!ground) ground = groundAt(battle.terrain, x, z);
        var clip = stepClip(ground, run, n),
          pace = v < 2 ? 0.8 : v < 3.6 ? 1 : 1.15;
        if (
          clip &&
          fplay(clip[0], g * pace * (body.stance === 'crouch' ? 0.65 : 1), body, L, {
            d: d,
            delay: delay,
            rate: clip[1] * (0.95 + 0.1 * hash(n * 1.3))
          })
        ) {
          budget.n--;
        }
        // Gear: the faster he goes, the more it rattles; buckles only at a run, and not every stride.
        var gear = v < 2 ? 0.06 : v < 3.6 ? 0.18 : 0.35;
        if (budget.n > 0 && hash(n * 2.1) < gear && t - (w.gearAt || -9) > 0.7) {
          w.gearAt = t;
          if (
            fplay(pick(list('foley', 'gearRattle'), n + 3), g * 0.2, body, L, { d: d, delay: delay + 0.04 })
          )
            budget.n--;
        }
        var buckle = !run ? 0 : v < 3.6 ? 0.12 : 0.25;
        if (budget.n > 0 && hash(n * 3.7) < buckle && t - (w.buckleAt || -9) > 1.1) {
          w.buckleAt = t;
          if (fplay(pick(list('foley', 'buckle'), n + 5), g * 0.15, body, L, { d: d, delay: delay + 0.09 }))
            budget.n--;
        }
      }
    }
    function performanceNow() {
      return typeof performance !== 'undefined' ? performance.now() : Date.now();
    }

    /* ---- per frame ---- */
    function update(battle, L, speed) {
      if (!enabled || !ac || !manifest || !battle) return;
      var reset =
        seen.battle !== battle ||
        (airEnabled && airEpoch !== battle.rt.epoch) ||
        (battle.mortar && mortarEpoch !== battle.mortar.epoch);
      // Campaign demolition can use the local impacts even without a mortar scene.
      if (reset && !battle.mortar && battle.engineers?.sites.some(site => site.kind === 'demo'))
        prepareMortar(true);
      if (reset && battle.mortar) {
        prepareMortar();
        mortarEpoch = battle.mortar.epoch;
        lastFall = battle.mortar.seq;
      }
      if (reset) {
        stopAir();
        nextWhistle[0] = 0;
        nextWhistle[1] = 1;
        airEnabled = false;
      }
      // The first request can arrive well after the battle starts. Load during the launch delay.
      if (!airEnabled && hasAir(battle)) {
        airEnabled = true;
        airEpoch = battle.rt.epoch;
        preloadAir(battle);
      }
      if (reset) {
        skipAir = false;
        seen.battle = battle;
        seen.seq = battle.sounds && battle.sounds.length ? battle.sounds[battle.sounds.length - 1].seq : 0;
        watch = [];
        voiceAt = [];
        squadVoiceAt = [];
        return;
      }
      var list0 = battle.sounds || [],
        start = 0,
        silentAir = skipAir || battle.ended;
      skipAir = false;
      if ((airEnabled || battle.mortar) && (speed > 2 || battle.ended)) stopAir();
      if (battle.mortar) {
        for (const e of battle.mortar.falls) {
          if (e.id <= lastFall) continue;
          lastFall = e.id;
          const late = battle.time - e.t;
          if (silentAir || speed <= 0 || speed > 2 || late < 0 || late > 0.25) continue;
          // Listener-centred. There is no position or side on the incoming cue.
          play('mortar/fall-' + (e.id % 3), 0.86 * MIX.combat, L, L, {
            d: 0,
            air: true,
            rate: speed,
            noDelay: true,
            skip: late
          });
        }
      }
      while (start < list0.length && list0[start].seq <= seen.seq) start++;
      // Above 2x the battle is too fast to hear: skip, do not pile up.
      if (speed > 2) {
        if (list0.length) seen.seq = list0[list0.length - 1].seq;
        return;
      }
      for (var k = start; k < list0.length; k++) {
        var e = list0[k],
          n = e.seq;
        if (e.mortar) {
          if (!silentAir && battle.time - e.t <= 0.25) {
            const d = distTo(L, e.x, e.z);
            const key = 'mortar/burst-' + (n % 3);
            if (!play(key, 0.92 * MIX.combat * linear(d, 800, 1), e, L, { d, air: true, noDelay: true }))
              explosion(e, L, n);
          }
        } else if (e.air) {
          // A resume or a long skip consumes old events silently. No delayed retry on decode.
          if (airEnabled && !silentAir && battle.time - e.t <= 0.4) airCue(e, L, n);
        } else if (e.kind === 'fire') gunshot(e, L, n, speed);
        else if (e.kind === 'impact') impact(e, L, n);
        else if (e.kind === 'flesh') flesh(e, L, n);
        else if (e.kind === 'throw') {
          grenadeThrow(e, L, n);
          if (e.from != null) voice(battle, e.from, 'grenadeOut', L, n);
        } else if (e.kind === 'explosion') explosion(e, L, n);
        // "Man down!" from a friend, "Medic!" from a man lying wounded.
        else if (e.kind === 'callout' && e.from != null) voice(battle, e.from, e.event, L, n);
        else if (e.kind === 'reload') {
          reload(e, L, n, speed);
          if (hash(n) < 0.35) voice(battle, e.from, 'reload', L, n);
        }
        seen.seq = e.seq;
      }
      watchSoldiers(battle, L, speed);
    }

    function setEnabled(on, battle) {
      enabled = !!on;
      if (!enabled) {
        skipAir = true;
        stopAir();
        if (master) master.gain.value = 0;
        return Promise.resolve(true);
      }
      if (!ac) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) {
          unlockErr = 'Web Audio not available';
          enabled = false;
          return Promise.resolve(false);
        }
        /* Construct and resume in this click's user-activation task. Safari
           will not unlock an AudioContext created later by the manifest
           request. */
        ac = new AC();
        master = ac.createGain();
        // A gentle limiter so a firefight cannot clip.
        var comp = ac.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.ratio.value = 6;
        master.connect(comp);
        comp.connect(ac.destination);
        master.gain.value = volume;
      }
      var unlock = ac.state === 'running' ? Promise.resolve() : ac.resume();
      return Promise.resolve(unlock)
        .then(function () {
          if (ac.state !== 'running') throw new Error('AudioContext is ' + ac.state);
          unlockErr = null;
          master.gain.value = volume;
          return loadManifest(battle);
        })
        .then(function (m) {
          if (!m) enabled = false;
          return !!m;
        })
        .catch(function (e) {
          unlockErr = String((e && e.message) || e || 'audio unlock failed');
          enabled = false;
          if (master) master.gain.value = 0;
          return false;
        });
    }
    function setFoley(on, falloff) {
      foleyOn = !!on;
      if (falloff != null) linearFalloff = falloff === 'linear';
    }
    function setVolume(v) {
      volume = v;
      if (master && enabled) master.gain.value = v;
    }
    function status() {
      if (unlockErr) return 'sound blocked (' + unlockErr + ')';
      if (manifestErr) return 'sound unavailable (' + manifestErr + ')';
      if (!enabled) return 'sound off';
      if (!manifest) return 'loading sounds';
      return 'sound on · ' + counters.played + ' played';
    }
    function contextState() {
      return ac ? ac.state : 'none';
    }
    var root = typeof window !== 'undefined' ? window : {};
    return {
      setEnabled: setEnabled,
      setVolume: setVolume,
      setFoley: setFoley,
      update: update,
      status: status,
      contextState: contextState,
      base: base,
      counters: counters
    };
  }

  return { create: create, WEAPON: WEAPON, groundAt: groundAt, foleyLevel: foleyLevel, foleyTrim: foleyTrim };
});
