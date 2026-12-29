// One reusable music element, independent of the campaign's voice and scene audio.
// The worker supplies milestones. Only the media clock decides when a pass ends.
function createFieldScore(tracks, query, key) {
  let audio,
    cue = 'quiet',
    index = 0,
    enabled = query.get('sound') !== '0',
    held = false,
    blocked = false,
    attempt = 0;
  try {
    if (!query.has('sound')) enabled = JSON.parse(localStorage.getItem(key + '.settings'))?.sound !== false;
  } catch {}
  if (query.get('music') !== '0' && typeof Audio !== 'undefined') {
    try {
      audio = new Audio();
      audio.volume = 0.3;
    } catch {}
  }
  // Scenario files carry only catalog IDs. Resolve them against the staged tracks here.
  const catalog = new Map(
    [tracks.landing, tracks.crossing, ...tracks.menu].map(name => [name.slice(0, 2), name])
  );
  function sync() {
    if (!audio) return;
    const id = ++attempt;
    blocked = false;
    if (!enabled || held || document.hidden || cue === 'quiet' || cue === 'waiting' || cue === 'done') {
      audio.pause();
      return;
    }
    function failed(error) {
      if (id === attempt && error?.name === 'NotAllowedError') blocked = true;
    }
    try {
      audio.play()?.catch(failed);
    } catch (err) {
      failed(err);
    }
  }
  function change(next, name) {
    cue = next;
    if (!audio) return;
    audio.pause();
    audio.onended = null;
    blocked = false;
    ++attempt;
    if (!name) return;
    const url = 'Assets/audio/music/ost/' + name + '.mp3?v=' + tracks.commit.slice(0, 12);
    if (audio.getAttribute('src') === url) audio.currentTime = 0;
    else audio.src = url;
    audio.onended = () => {
      if (!audio.ended) return;
      if (cue === 'menu') {
        index = (index + 1) % tracks.menu.length;
        change('menu', tracks.menu[index]);
      } else if (cue === 'landing') change('waiting');
      else if (cue === 'crossing' || cue === 'loop') change(cue, name);
      else if (cue === 'finish') change('last', name);
      else change('done');
    };
    sync();
  }
  function hold(value) {
    if (held === value) return;
    held = value;
    sync();
  }
  if (audio) {
    // Browsers may defer the title until the first user gesture. Never replay a cancelled cue.
    for (const event of ['pointerup', 'keydown', 'click'])
      window.addEventListener(
        event,
        () => {
          if (blocked) sync();
        },
        true
      );
    document.addEventListener('visibilitychange', sync);
  }
  return {
    menu(paused = false) {
      if (cue === 'menu') return hold(paused);
      held = paused;
      index = 0;
      if (tracks.menu.length) change('menu', tracks.menu[index]);
    },
    stop() {
      held = false;
      change('quiet');
    },
    sound(on) {
      if (enabled === on) return;
      enabled = on;
      sync();
    },
    pause() {
      hold(true);
    },
    resume() {
      hold(false);
    },
    trigger({ action, track }) {
      if (action === 'stop') return change('quiet');
      if (action === 'once' || action === 'loop') {
        if (catalog.has(track)) change(action, catalog.get(track));
      } else if (['once', 'loop', 'finish', 'last'].includes(cue)) {
        if (action === 'finish') cue = 'last';
        if (action === 'extra') cue = 'finish';
      }
    },
    deploy() {
      hold(false);
      if (cue === 'quiet') change('landing', tracks.landing);
    },
    progress(phase) {
      if (phase !== 'moving' && phase !== 'across') return;
      if (cue === 'landing' || cue === 'waiting') change('crossing', tracks.crossing);
      if (phase === 'across' && cue === 'crossing') cue = 'finish';
    }
  };
}
