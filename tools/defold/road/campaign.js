// The exporter encloses the data, renderer and rules in this script's private scope.
window.braidRoad = function ({
  root,
  paths,
  btn,
  icon,
  number,
  clock,
  paint,
  home,
  visible,
  soundEnabled,
  score,
  profileSide,
  startField
}) {
  const sheet = document.createElement('style');
  sheet.textContent = campaignStyle;
  document.head.appendChild(sheet);
  const Q = s => root.querySelector(s);
  Object.assign(paths, {
    audio: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
    muted: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
    pause: 'M8 5v14M16 5v14',
    repeat: 'M4 5v6h6M4 11a8 8 0 1 1 1 6',
    skip: 'M5 4l11 8-11 8zM19 4v16',
    help: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M9 9a3 3 0 0 1 6 0c0 3-3 2-3 5m0 3v.1',
    book: 'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14'
  });
  const call = (act, title, cls = '', i, attrs = '') =>
    btn('rd-' + act, title, cls, (i != null ? 'data-i="' + i + '" ' : '') + attrs);
  const glyph = (act, k, label, cls = '') =>
    call(act, icon(k), 'glyph ' + cls, null, 'aria-label="' + label + '" title="' + label + '"');
  const keyRoad = 'bbg.121.b.v1';
  let wins = missions.map(() => 0),
    memory = false,
    sound = true,
    view = '',
    idx = 0,
    m,
    step = 0,
    session = null,
    orders = [],
    boost = false,
    turnBusy = false,
    flight = 0,
    pressed = [],
    clockID = 0,
    playID = 0,
    paused = false,
    time = 0,
    stamp = 0,
    mediaMode = 'idle',
    attempt = 0,
    deadline = 0,
    duration = 0,
    frame,
    finished = false;
  let watching = false,
    ending = false;
  const track = new Audio(),
    reduced = window.matchMedia?.('(prefers-reduced-motion:reduce)') || { matches: true };
  let lastCanvas = -1,
    canvas;
  // The faction selects a narrator preference, independently of the roster portrait.
  const voiceKey = 'bbg.briefing.voices.v1';
  const voices = { us: 'female', ge: 'female' };
  let faction = 'us',
    lastSide = '',
    sampling = false,
    voiceStorage = true;
  function openVoices() {
    const side = profileSide() === 1 ? 'ge' : 'us';
    if (!lastSide) {
      faction = side;
      try {
        const v = JSON.parse(localStorage.getItem(voiceKey) || '{}');
        for (const k of ['us', 'ge']) if (v?.[k] === 'veteran') voices[k] = v[k];
        if (v?.side === side && (v.active === 'us' || v.active === 'ge')) faction = v.active;
      } catch {
        voiceStorage = false;
      }
    } else if (side !== lastSide) faction = side;
    lastSide = side;
  }
  function saveVoices() {
    try {
      localStorage.setItem(voiceKey, JSON.stringify({ ...voices, active: faction, side: lastSide }));
    } catch {
      voiceStorage = false;
    }
  }
  function recording() {
    return voices[faction] === 'veteran' ? veteranSpeech[idx] : speech[idx];
  }
  function timing() {
    return timelines[idx][voices[faction]];
  }
  function voiceHint() {
    const info =
      faction === 'ge'
        ? 'German preset · English narration. You still lead Company B.'
        : 'English narration · Saved per faction';
    return voiceStorage ? info : info.replace('Saved per faction', 'Session only');
  }
  function narrator(sample = false) {
    const pick = (key, label) =>
      call(key, label, 'preset', null, `aria-pressed="${key === faction || key === voices[faction]}"`);
    return `<div class="narrator">
 <div class="narrator-row"><span class="fine ochre">Narrator</span>
 <span class="pair" role="group" aria-label="Faction preset">${pick('us', 'U.S. Army')}${pick('ge', 'German')}</span>
 <span class="pair" role="group" aria-label="Briefing voice">${pick('female', 'Female')}${pick('veteran', 'Male · Veteran')}</span>
 ${sample ? glyph('sample', 'audio', 'Preview narrator', 'sample') : ''}</div>
 <div class="voice-hint" aria-live="polite">${voiceHint()}</div></div>`;
  }
  function updateSample() {
    if (view === 'menu') score.menu(!sound || sampling);
    const el = Q('[data-action="rd-sample"]');
    if (!el) return;
    el.innerHTML = icon(sampling ? 'pause' : 'audio');
    el.title = !sound ? 'Enable audio to preview' : sampling ? 'Stop preview' : 'Preview narrator';
    el.disabled = !sound;
    el.setAttribute('aria-label', el.title);
  }
  function preview() {
    if (!sound || view !== 'menu') return;
    if (sampling) {
      silenceAll();
      updateSample();
      return;
    }
    runClip(recording(), timing().at[1], () => {}, 0, false, true);
    updateSample();
  }
  function changeVoice(key) {
    const before = recording();
    if (key === 'us' || key === 'ge') faction = key;
    else voices[faction] = key;
    saveVoices();
    for (const k of ['us', 'ge', 'female', 'veteran'])
      Q('[data-action="rd-' + k + '"]').setAttribute(
        'aria-pressed',
        String(k === faction || k === voices[faction])
      );
    Q('.voice-hint').textContent = voiceHint();
    if (before === recording()) return;
    if (view === 'menu' && sampling) {
      silenceAll();
      preview();
    }
    if (view === 'brief') {
      const hold = paused && !finished;
      const { at: marks, duration: len } = timing();
      const at = marks[Math.max(0, step)];
      root
        .querySelectorAll('.track s')
        .forEach((el, i) => (el.style.left = (100 * marks[i + 1]) / len + '%'));
      step = -1;
      runClip(recording(), len, frame, at, hold);
      updateTransport();
    }
  }

  function restore() {
    try {
      const save = JSON.parse(localStorage.getItem(keyRoad) || '{}');
      wins = missions.map((m, i) =>
        Number.isInteger(save.best?.[i]) && save.best[i] > 0 && save.best[i] <= m.limit ? save.best[i] : 0
      );
      if (typeof save.sound === 'boolean') sound = save.sound;
      localStorage.setItem(keyRoad, JSON.stringify({ best: wins, sound }));
    } catch {
      memory = true;
    }
  }
  function storeWins() {
    try {
      localStorage.setItem(keyRoad, JSON.stringify({ best: wins, sound }));
    } catch {
      memory = true;
    }
  }
  // Invalidate events from the previous track before moving the shared player to a new screen.
  function silenceAll() {
    cancelAnimationFrame(clockID);
    clearTimeout(flight);
    turnBusy = false;
    playID++;
    mediaMode = 'idle';
    attempt++;
    sampling = false;
    track.pause();
    track.onloadedmetadata = track.onended = track.onerror = track.onplaying = track.onwaiting = null;
  }
  function topbar(backLabel = 'Campaign', end = '') {
    return `<div class="mast"><div class="row"><svg viewBox="0 0 40 40" class="sig" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#bfc3b8"/><path d="M20 0 A20 20 0 1 0 20 40 A10 10 0 1 0 20 20 A10 10 0 1 1 20 0" fill="#304e71"/></svg><div class="brand">Bound by Glory<small>29TH INFANTRY DIVISION</small></div></div>
 <div class="row">${end}${glyph('mute', sound ? 'audio' : 'muted', sound ? 'Mute audio' : 'Enable audio', 'flat')}${call('back', icon('back') + backLabel, 'flat')}</div></div>`;
  }
  function show(page, html, focus) {
    silenceAll();
    if (page !== 'menu') score.stop();
    view = page;
    paint('road', html, focus ? '[data-action="rd-' + focus + '"]' : '[data-action="rd-back"]');
  }
  function folio(body, backLabel, tools = '', cls = '') {
    return `<div class="frame ${cls}">${topbar(backLabel, tools)}${body}</div>`;
  }
  function chooseMission(i) {
    idx = i;
    m = missions[idx];
    step = 0;
  }
  const count = () => wins.filter(Boolean).length;
  // Live deployments go through field.lua. Only its result can award field progress.
  const fieldEnabled = new URLSearchParams(location.search).get('battlefields') !== '0';
  const fieldKey = 'bbg.road.field.v1';
  const fieldWins = new Set();
  let fieldMode = false,
    fieldResult = null,
    fieldStorage = true;
  try {
    const record = JSON.parse(localStorage.getItem(fieldKey) || '[]');
    if (Array.isArray(record))
      for (const n of record) if (Number.isInteger(n) && missions[n]) fieldWins.add(n);
  } catch {
    fieldStorage = false;
  }
  function fieldOrder() {
    if (idx === 0 && new URLSearchParams(location.search).get('beachArmor') !== '0')
      return {
        goal: 'Hold Tools, Stores and the Shingle. Keep 25 of 48 alive. Wounded count. No deadline.',
        jobs: [
          'Collect satchels at both loads. Clear four rows of dragon’s teeth to release two light tanks each. Secure all four trench and pillbox sectors.'
        ]
      };
    return fieldOrders[idx];
  }
  function fieldGoal() {
    const order = fieldOrder();
    return order.goal + (order.jobs.length ? ' ' + order.jobs.join(' · ') : '');
  }
  function openField() {
    if (!fieldEnabled || view !== 'menu') return;
    watching = false;
    fieldMode = true;
    fieldResult = null;
    briefing();
  }
  function deployField() {
    if (!fieldEnabled || !fieldMode || watching || view === 'deployed') return;
    silenceAll();
    view = 'deployed';
    startField(idx + 1, m.title, fieldOrder().goal);
  }
  function returnField(result) {
    if (view !== 'deployed' || !fieldMode || result.chapter !== idx + 1) return;
    if (result.cancelled) return menu();
    fieldResult = result;
    if (result.winner !== 'us') return fieldReport();
    fieldWins.add(idx);
    try {
      localStorage.setItem(fieldKey, JSON.stringify([...fieldWins]));
    } catch {
      fieldStorage = false;
    }
    movie(true);
  }
  function fieldReport() {
    if (!fieldResult) return menu();
    const win = fieldResult.winner === 'us';
    const complete = win && fieldWins.size === missions.length;
    const label = complete ? 'Campaign complete' : win ? 'Mission complete' : 'Mission failed';
    const next = win && !complete ? call('fieldNext', 'Next mission ' + icon('next'), 'hot') : '';
    const roster = fieldResult.survivors;
    const remaining = roster ? ' · ' + roster.alive + '/' + roster.total + ' alive' : '';
    const outcome = win
      ? m.after
      : roster && roster.alive < roster.minimum
        ? 'Too few soldiers survived. Bring at least ' + roster.minimum + ' through the mission.'
        : 'Company B fell short of its objectives. Regroup and try again.';
    const pic = win ? lastShots[idx][1] : shots[idx][1];
    const jobs = fieldResult.jobs || [];
    const tally = jobs.length
      ? ' · ' + jobs.filter(j => j.done).length + ' / ' + jobs.length + ' tasks completed'
      : '';
    show(
      'fieldReport',
      folio(`<div class="document outcome">
    <div class="fine ochre">${label} &nbsp; / &nbsp; ${number(idx)} · ${m.date} 1944</div>
    <h2 class="pagehead">${m.title}</h2>
    <div class="two"><div><img class="resultshot" src="${pic}" alt="">
    <div class="fine ochre">${clock(fieldResult.time)}${remaining}${tally}</div><p class="report">${outcome}</p>
    <div class="row">${next}${call('fieldRetry', win ? 'Replay' : 'Retry mission', win ? '' : 'hot')}${win ? call('ending', 'Watch ending') : call('reviewField', 'Review plan')}</div>
    </div><div class="leaf"><div class="fine">Company B · 121st Engineers</div>
    <p class="read">${fieldGoal()}</p><p class="fine">${fieldWins.size} / 6 battlefields complete${fieldStorage ? '' : ' · This session only'}</p>
    ${call('menu', 'Campaign', complete ? 'hot' : '')}</div></div></div>`),
      next ? 'fieldNext' : complete ? 'menu' : 'fieldRetry'
    );
  }

  function menu(i = idx, scroll = false) {
    watching = false;
    fieldMode = false;
    fieldResult = null;
    ending = false;
    let y = root.scrollTop;
    chooseMission(i);
    const complete = count() === 6;
    const select = missions
      .map((v, n) =>
        call(
          'choose',
          `<img src="${shots[n][0]}" alt=""><span class="grow"><span class="fine">${number(n)} &nbsp; ${v.date}</span><b>${v.title}</b></span>${fieldEnabled && fieldWins.has(n) ? '<small aria-label="Battlefield complete">✓ FIELD</small>' : ''}${wins[n] ? '<small>' + wins[n] + ' T</small>' + icon(wins[n] <= v.par ? 'Star' : 'check') : icon('next')}`,
          'chapter',
          n,
          `aria-pressed="${idx === n}"`
        )
      )
      .join('');
    let body = `<div class="backdrop"><img src="${shots[idx][0]}" alt=""></div>
 <div class="frontgrid"><div class="lead">
 <div class="fine ochre">Company B &nbsp; / &nbsp; 121st Engineer Combat Battalion</div>
 <h1>Open the Road</h1>
 <div class="fine" style="margin-bottom:10px;color:#f8d188">${number(idx)} &nbsp; ${m.title} &nbsp; · &nbsp; ${m.place}</div>
 <p>${m.hook}</p>${narrator(true)}
 <div class="row">${fieldEnabled ? call('field', icon('play') + 'Play battlefield', 'hot') : ''}${call('brief', wins[idx] ? 'Replay orders' : 'Turn-based orders', fieldEnabled ? '' : 'hot')}
 ${call('watch', icon('skip') + 'Watch story')}${call('archive', icon('book') + 'Field record')}${complete ? call('epilogue', 'Epilogue') : ''}</div>
 </div>
 <div class="chapters"><div class="wide row"><span class="fine ochre">Normandy &nbsp; / &nbsp; 1944</span><span class="fine">Orders · ${count()} / 6 complete</span></div>
 ${select}
 <div class="archiveNote">${fieldEnabled ? 'Battlefields ' + fieldWins.size + ' / 6 · ' : ''}${complete ? 'All six missions complete. Choose a mission to replay.' : 'Play in order or select any mission.'} ${memory ? 'Progress lasts for this session.' : 'Best turns save on this device.'}</div></div></div>`;
    show('menu', folio(body, 'Main menu'), fieldEnabled ? 'field' : 'brief');
    updateSample();
    if (scroll && innerWidth > 800) root.scrollTop = y;
  }
  const topInfo = label =>
    `<div class="charttop row wide"><span class="fine ochre">${label}</span><span class="fine">${m.date} ${idx === 3 ? '1944' : '1944 &nbsp; / &nbsp; ' + m.time}</span></div>`;
  const nameplate = () =>
    `<div class="fine ochre bigonly">Mission ${number(idx)} &nbsp; / &nbsp; ${m.tag}</div><h2 class="sidehead">${m.title}</h2><div class="place">${m.place}</div>`;
  function chart() {
    return '<div class="chart"><svg class="draw" viewBox="0 0 800 500" aria-hidden="true"></svg></div>';
  }
  function base() {
    if (lastCanvas !== idx) {
      canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 1000;
      const c = canvas.getContext('2d');
      c.scale(2, 2);
      drawPaper(c, idx);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute(
        'aria-label',
        'Schematic field map of ' + m.place + ' showing ' + m.names.join(', ')
      );
      lastCanvas = idx;
    }
    Q('.chart').prepend(canvas);
  }
  function arrow(d, current, color = '#204765') {
    const id = color === '#98412e' ? 'red' : 'navy';
    return `<path d="${d}" fill="none" stroke="#f6ebc6" stroke-opacity=".61" stroke-width="8"/><path d="${d}" stroke="${color}" fill="none" stroke-width="5.4" stroke-linecap="round" marker-end="url(#${id})" class="${current ? 'fresh' : ''}" pathLength="1"/>`;
  }
  function drawMap(brief, animate = false) {
    const small = Q('.chart').clientWidth < 510;
    let s = [
      '<defs>',
      ...['navy', 'red'].map(
        (name, j) =>
          `<marker id="${name}" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse"><path d="M0 0 L12 6 L0 12 L3 6Z" fill="${j ? '#98412e' : '#204765'}"/></marker>`
      ),
      '</defs>'
    ];
    let upto = brief ? step : 2;
    for (let j = 0; j <= upto; j++)
      for (let d of m.paths[j])
        s.push(arrow(d, animate && j === upto, idx === 2 && j === 0 ? '#98412e' : '#204765'));
    if (brief && idx === 0) {
      s.push(
        `<g fill="#1f4155" stroke="#f4e7b5" stroke-width="1.4"><rect x="347" y="90" width="103" height="38"/><text x="399" y="117" text-anchor="middle" stroke="none" fill="#f4e7b5" font-family="Headline" font-size="26">CO. B</text></g>`
      );
    }
    const ids = brief ? m.groups[step] : active(m, session);
    Q('.chart')
      .querySelectorAll('.hotspot')
      .forEach(b => b.remove());
    m.loc.forEach(([x, y], i) => {
      const open = ids.includes(i),
        done = !brief && session.work[i] === m.goalPts[i],
        under = !brief && open && danger(m, session, i);
      const [off, dy] = m.marks[i],
        clr = done ? '#365a39' : under ? '#983e2b' : open ? '#193e55' : '#574f3c';
      const magnify = small ? 1.22 : 1;
      let fill = done || open ? clr : '#f2e4bf',
        num = done ? '✓' : i + 1;
      const dim = !open && !done && (!brief || !m.groups.slice(0, step).flat().includes(i));
      if (brief && idx === 0 && step === 0) return;
      s.push(`<g transform="translate(${x} ${y}) scale(${magnify})" opacity="${dim ? 0.69 : 1}">`);
      if (open) {
        s.push(
          `<path d="M-1 -29 C23 -31 37 -8 28 11 S-5 36 -24 18 S-31 -25 -3 -29 L10 -28" fill="none" stroke="#a13926" stroke-width="3.5" opacity=".9" class="${animate ? 'fresh' : ''}" pathLength="1"/>`
        );
      }
      s.push(
        `<circle r="23" fill="${fill}" stroke="${done || open ? '#ffecc1' : clr}" stroke-width="2.7"/><text text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" font-size="26" y="9" fill="${done || open ? '#fff4d3' : clr}">${num}</text>`
      );
      if (!brief && orders[i]) {
        s.push(
          `<g transform="translate(0 ${dy < 0 ? 33 : -45})">${Array.from({ length: orders[i] }, (_, k) => `<rect x="${(k - (orders[i] - 1) / 2) * 15 - 6}" y="1" width="12" height="12" fill="${under && k === 0 ? '#a63621' : '#164767'}" stroke="#f7eac4" stroke-width="1.6"/>`).join('')}</g>`
        );
      }
      if (!dim || !small)
        s.push(
          `<text text-anchor="middle" x="${off}" y="${dy}" style="paint-order:stroke;stroke:#f8eabf;stroke-width:5.8;stroke-linejoin:round" font-size="25" font-family="Pen,serif" fill="${clr}">${m.names[i]}</text>`
        );
      s.push('</g>');
      if (!brief && open) {
        Q('.chart').insertAdjacentHTML(
          'beforeend',
          call(
            'add',
            '',
            'hotspot',
            i,
            `aria-label="Assign a crew to ${m.tasks[i]}" style="left:${x / 8}%;top:${y / 5}%" ${orders[i] >= capacity(m, session, i) || free() === 0 ? 'disabled' : ''}`
          )
        );
      }
    });
    Q('.draw').innerHTML = s.join('');
    if (animate && !reduced.matches && Element.prototype.animate)
      for (const p of Q('.draw').querySelectorAll('.fresh')) {
        p.style.strokeDasharray = 1;
        p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
          duration: 1280,
          fill: 'both',
          easing: 'ease-out'
        });
      }
  }
  // Playback owns the clock. Only a rejected, missing or unresponsive clip
  // can switch to elapsed time. Buffering never advances the map by itself.
  function runClip(file, len, fn, at = 0, hold = false, previewOnly = false) {
    silenceAll();
    const version = playID;
    sampling = previewOnly;
    time = at;
    paused = hold;
    finished = false;
    duration = len;
    frame = fn;
    track.src = file;
    track.muted = !sound;
    track.preload = 'auto';
    track.onended = () => {
      if (version === playID && !paused && mediaMode !== 'captions') endClip();
    };
    track.onerror = () => {
      if (version === playID) captionFallback();
    };
    track.onplaying = () => {
      if (version !== playID || paused || finished || mediaMode === 'captions') {
        if (version === playID) track.pause();
        return;
      }
      mediaMode = 'playing';
    };
    track.onwaiting = () => {
      if (
        version === playID &&
        (mediaMode === 'playing' || (mediaMode === 'loading' && track.readyState > 0))
      )
        mediaMode = 'waiting';
    };
    positionMedia(at);
    fn(at);
    if (!hold) resumeMedia();
  }
  function positionMedia(at) {
    const version = playID;
    track.onloadedmetadata = null;
    if (track.readyState > 0) track.currentTime = at;
    else if (at)
      track.onloadedmetadata = () => {
        if (version !== playID || mediaMode === 'captions') return;
        track.onloadedmetadata = null;
        track.currentTime = at;
      };
  }
  function captionFallback() {
    if (finished || mediaMode === 'captions') return;
    if (sampling) {
      silenceAll();
      updateSample();
      Q('.voice-hint').textContent = 'Audio unavailable. Captions are ready.';
      return;
    }
    attempt++;
    mediaMode = 'captions';
    track.pause();
    stamp = performance.now();
    if (Q('#speech')) Q('#speech').textContent = 'Captions';
  }
  function resumeMedia() {
    const version = playID,
      request = ++attempt;
    stamp = performance.now();
    cancelAnimationFrame(clockID);
    clockID = requestAnimationFrame(tick);
    if (mediaMode === 'captions') return;
    mediaMode = 'loading';
    deadline = stamp + 8000;
    if (Q('#speech')) Q('#speech').textContent = sound ? 'Narration' : 'Captions';
    function fallback() {
      if (version === playID && request === attempt && !paused && !finished) captionFallback();
    }
    try {
      track.play()?.catch(fallback);
    } catch {
      fallback();
    }
  }
  function endClip() {
    if (finished) return;
    finished = true;
    time = duration;
    paused = true;
    cancelAnimationFrame(clockID);
    track.pause();
    if (sampling) {
      silenceAll();
      updateSample();
      return;
    }
    frame(duration);
    if (view === 'cinema') return leaveScene();
    else if (view === 'brief' && watching) return movie();
    else {
      if (view === 'brief' && !watching)
        Q('[data-action="rd-movie"]').innerHTML = 'Begin mission ' + icon('next');
      updateTransport();
    }
  }
  function tick(now) {
    if (paused || finished) return;
    const elapsed = (now - stamp) * 0.001;
    stamp = now;
    // A seek within a buffered track need not dispatch another playing event.
    if (
      mediaMode === 'loading' &&
      !track.paused &&
      track.readyState >= 2 &&
      !track.seeking &&
      track.currentTime > time
    )
      mediaMode = 'playing';
    if (mediaMode === 'captions') time += Math.max(0, elapsed);
    else if (mediaMode === 'playing' && !track.seeking && Number.isFinite(track.currentTime))
      time = track.currentTime;
    else if (mediaMode === 'loading' && !track.seeking && now >= deadline) {
      captionFallback();
      if (mediaMode !== 'captions') return;
    }
    if (time >= duration) {
      endClip();
      return;
    }
    frame(time);
    clockID = requestAnimationFrame(tick);
  }
  function updateTransport() {
    const el = Q('[data-action="rd-play"]');
    if (!el) return;
    if (view === 'brief' && !finished)
      Q('[data-action="rd-movie"]').innerHTML = 'Skip briefing ' + icon('next');
    el.innerHTML = icon(finished ? 'repeat' : paused ? 'play' : 'pause');
    el.setAttribute('aria-label', finished ? 'Replay' : paused ? 'Play' : 'Pause');
    el.title = el.getAttribute('aria-label');
  }
  function pause() {
    if (finished) return seek(0);
    paused = !paused;
    if (paused) {
      attempt++;
      track.pause();
      cancelAnimationFrame(clockID);
    } else resumeMedia();
    updateTransport();
  }
  function seek(n) {
    const hold = paused && !finished;
    time = timing().at[n];
    finished = false;
    paused = hold;
    cancelAnimationFrame(clockID);
    step = -1;
    if (mediaMode !== 'captions') positionMedia(time);
    frame(time);
    if (!hold) resumeMedia();
    updateTransport();
  }
  function briefing() {
    ending = false;
    finished = false;
    const len = timing().duration;
    step = -1;
    const left = `<div><div class="cartoblock">${topInfo('Field briefing &nbsp; / &nbsp; ' + number(idx))}${chart()}
 <div class="voicebar"><div class="soundline">${glyph('play', 'pause', 'Pause')}
 <span class="fine ochre" id="speech">${sound ? 'Narration' : 'Captions'}</span>
 <div class="track"><i></i>${timing()
   .at.slice(1)
   .map(t => `<s style="left:${(100 * t) / len}%"></s>`)
   .join('')}</div>
 <span class="fine" id="timeleft"></span></div>
 <div class="subtitle" aria-live="polite"></div></div></div>${narrator()}</div>`;
    const right = `<div>${nameplate()}<div class="phasebox">${m.steps.map((t, i) => call('cue', `<em>${number(i)}</em> ${t} ${icon('play')}`, 'phase', i)).join('')}</div>
 <div class="fine ochre">Mission objective</div><p class="objective">${fieldMode ? fieldGoal() : m.goal}</p>${call('movie', (finished && !watching ? 'Begin mission ' : 'Skip briefing ') + icon('next'), 'hot stretch')}${fieldMode ? call('fieldDeploy', 'Deploy now', 'flat stretch') : ''}</div>`;
    show('brief', folio(`<div class="deskgrid">${left + right}</div>`), 'movie');
    base();
    runClip(recording(), len, t => {
      const { at, duration: len, sentenceAt } = timing();
      const n = t >= at[2] ? 2 : t >= at[1] ? 1 : 0;
      let line = 0;
      while (line + 1 < sentenceAt[n].length && t >= sentenceAt[n][line + 1]) line++;
      const caption = timelines[idx].sentences[n][line];
      const subtitle = Q('.subtitle');
      if (subtitle.textContent !== caption) subtitle.textContent = caption;
      if (step !== n) {
        step = n;
        drawMap(true, true);
        root.querySelectorAll('.phase').forEach((p, i) => {
          p.classList.toggle('here', i === n);
          p.setAttribute('aria-current', i === n ? 'step' : 'false');
        });
      }
      Q('.track i').style.width = (100 * t) / len + '%';
      Q('#timeleft').textContent = clock(Math.ceil(Math.max(0, len - t)));
    });
  }

  function leaveScene() {
    if (ending) return watching ? menu() : fieldMode ? fieldReport() : debrief();
    if (watching) return movie(true);
    if (fieldMode) return deployField();
    startGame();
  }
  function movie(close = false) {
    ending = close;
    const cut = close ? endLines[idx] : m.cut,
      length = close ? 8 : 9,
      split = close ? 3.5 : 4.35;
    const sceneLabel = close
      ? 'AFTER THE ACTION &nbsp; / &nbsp; ' + number(idx) + ' &nbsp; · &nbsp; ' + m.date + ' 1944'
      : m.date + ' 1944 &nbsp; / &nbsp; ' + (idx === 3 ? 'NORMANDY' : m.time);
    const frames = (close ? lastShots : shots)[idx]
      .map((url, i) => `<img src="${url}" alt="${cut[i]}" class="cut${i}">`)
      .join('');
    show(
      'cinema',
      `<div class="cinematic">
 <div class="reel"><div class="still">${frames}<canvas width="1200" height="580" class="fx"></canvas></div></div>
 <div class="intertitle"><div class="fine ochre">${sceneLabel}</div><h2>${close ? endTitles[idx] : m.place}</h2><p></p></div>
 <div class="row controls">${glyph('play', 'pause', 'Pause') + glyph('mute', sound ? 'audio' : 'muted', sound ? 'Mute audio' : 'Enable audio', 'flat')}<div class="track"><i></i></div>${call('skip', (close ? (watching ? 'Missions ' : 'Results ') : 'Skip scene ') + icon('skip'))}</div></div>`,
      'skip'
    );
    const a = Q('.cut0'),
      b = Q('.cut1'),
      title = Q('.intertitle'),
      c = Q('.fx').getContext('2d'),
      sub = Q('.intertitle p');
    const particles = Array.from({ length: 76 }, (_, k) => [
      (k * 547) % 1200,
      (k * k * 17 + 36) % 580,
      ((k * 47) % 100) / 100
    ]);
    runClip(close ? lastAudio[idx] : scenes[idx], length, t => {
      const flip = t >= split,
        portion = flip ? (t - split) / (length - split) : t / split,
        still = reduced.matches;
      Q('.track i').style.width = (100 * t) / length + '%';
      const n = flip ? 1 : 0;
      if (sub.textContent !== cut[n]) sub.textContent = cut[n];
      b.style.opacity = String(still ? +flip : Math.min(1, Math.max(0, (t - split + 0.26) / 0.52)));
      if (!still) {
        let motion = idx % 2 ? 1 : -1;
        a.style.transform = `scale(${1.035 + (0.061 * t) / split}) translateX(${motion * (1.1 - t * 0.54)}%)`;
        b.style.transform = `scale(${1.11 - 0.07 * portion}) translateX(${motion * (-2 + portion * 3)}%)`;
        Q('.still').style.opacity = Math.min(1, Math.max(0.12, t * 2.5), Math.max(0.1, (length - t) * 1.6));
        title.style.opacity = Math.max(
          0,
          Math.min(1, (t - 0.24) * 2, (length - 0.1 - t) * 2, Math.abs(t - split) * 4)
        );
        c.clearRect(0, 0, 1200, 580);
        for (let [x, y, r] of particles) {
          c.fillStyle = `rgba(255,231,182,${(0.12 + 0.15 * r) * (1 + Math.sin(r * 20 + t * 2))})`;
          c.beginPath();
          c.arc(
            (x + (9 + r * 24) * t) % 1200,
            (580 + y - t * (7 + 16 * r) + Math.sin(t * 1.45 + r * 7) * 6) % 580,
            0.55 + 1.8 * r,
            0,
            Math.PI * 2
          );
          c.fill();
        }
        if (!close && (idx === 0 || idx === 1 || idx === 2)) {
          const moment = [2.52, 4.55, 2.44][idx],
            after = t - moment;
          if (after > 0 && after < 0.8) {
            c.fillStyle = 'rgba(255,211,145,' + 0.16 * Math.exp(-after * 7) + ')';
            c.fillRect(0, 0, 1200, 580);
          }
        }
      }
    });
  }
  function resetPicks() {
    orders = m.loc.map(() => 0);
    boost = false;
    pressed = [];
  }
  function startGame() {
    session = blank(m);
    resetPicks();
    board();
  }
  function free() {
    return 3 + 2 * boost - orders.reduce((a, b) => a + b, 0);
  }
  function board() {
    const chartHtml = `<div><div class="cartoblock"><div id="turn"></div>${chart()}<div class="lastOrder" aria-live="polite"></div></div></div>`;
    show(
      'play',
      folio(
        `<div class="deskgrid live">${chartHtml}<div>${nameplate()}<p class="mission-note">${m.goal}</p><div id="gameplay"></div></div></div>`,
        'Pause',
        glyph('help', 'help', 'How to play', 'flat')
      ),
      'help'
    );
    base();
    boardUI(true);
  }
  function boardUI(anim = false, focus = '') {
    const g = session,
      ids = active(m, g),
      assigned = orders.some(Boolean),
      remaining = free();
    const used = 3 + 2 * boost - remaining;
    Q('#turn').innerHTML = topInfo(
      `Turn ${g.turn} of ${m.limit} &nbsp; / &nbsp; Phase ${g.phase + 1} of ${m.phases.length}`
    );
    Q('.lastOrder').innerHTML = g.note
      ? `<span class="fine">Report</span><span>${g.note}</span>`
      : '<span class="fine">Orders</span><span>Tap a numbered point or + to assign a crew.</span>';
    let rows = ids
      .map(i => {
        const hazard = danger(m, g, i),
          n = orders[i],
          noMore = n >= capacity(m, g, i) || !remaining;
        const work =
          i === m.guard ? '1 each turn' : g.work[i] + ' / ' + m.goalPts[i] + (i === m.hold ? ' turns' : '');
        const label = `<span class="index">${i + 1}</span><span><b>${m.tasks[i]}</b><small>${work} ${hazard ? '<span class="acc"> · FIRE −1</span>' : ''}</small></span>`;
        return `<div class="assignment">${call('add', label, 'add', i, noMore ? 'disabled' : '')}
   ${call('sub', '−', 'adjust', i, 'aria-label="Remove crew from ' + m.names[i] + '" ' + (n ? '' : 'disabled'))}
   <span class="qty">${n}</span>${call('add', '+', 'adjust', i, 'aria-label="Assign crew to ' + m.names[i] + '" ' + (noMore ? 'disabled' : ''))}</div>`;
      })
      .join('');
    const planned = resolve(m, g, orders, boost && used > 3);
    const guardWarn = ids.includes(m.guard) && !orders[m.guard],
      loss = ids.some(i => g.work[i] > planned.work[i]);
    const noGain = !planned.won && !planned.work.some((v, i) => v > g.work[i]);
    let tip;
    if (guardWarn)
      tip = `Assign one crew to <b>${m.names[m.guard]}</b> this turn or the other crews cannot advance.`;
    else if (assigned && loss) tip = 'An unattended site loses progress this turn.';
    else if (assigned && noGain && ids.includes(m.guard) && used === 1)
      tip = 'Cover is in place. Assign the rest to the work site. Red means the first crew takes cover.';
    else if (assigned && noGain) tip = 'Fire pins the first crew here. Send one more crew to make progress.';
    else if (ids.includes(m.hold)) tip = 'Hold for two consecutive turns. Count one extra crew under fire.';
    else if (assigned)
      tip =
        'Projected &nbsp; · &nbsp; ' +
        (planned.won ? 'All objectives met' : planned.note) +
        (planned.phase > g.phase && !planned.won ? ' &nbsp; / &nbsp; Next phase' : '');
    else if (g.turn === 1 && idx === 0)
      tip = 'Each crew adds one point. Send two to a load to recover it. Crews return every turn.';
    else
      tip =
        (ids.some(i => danger(m, g, i)) ? 'Fire pins one crew at a red point. Send an extra crew. ' : '') +
          (idx === 3 || idx === 1 || idx === 5 ? m.special : '') || m.special;
    const disabled = used === 0 || guardWarn || noGain;
    Q('#gameplay').innerHTML =
      `<div class="row wide orderhead"><span class="fine ochre">${remaining} ${remaining === 1 ? 'crew' : 'crews'} left</span>
 <div class="row">${call('reserve', g.reserve ? (boost ? 'Reserve on' : 'Reserve +2') : 'Reserve used', 'reserve', null, `title="Two extra crews for one turn" aria-pressed="${boost}" ${g.reserve ? '' : 'disabled'}`)}${glyph('clear', 'repeat', 'Clear orders', 'clear')}</div></div>${rows}
 <div class="advice" role="status">${tip}</div>
 ${call('commit', `Issue orders &nbsp; · &nbsp; ${used} ${used === 1 ? 'crew' : 'crews'} ${icon('next')}`, 'hot stretch', null, disabled ? 'disabled' : '')}`;
    drawMap(false, anim);
    if (focus) {
      let el =
        Q(focus + ':not(:disabled)') ||
        Q('[data-action="rd-commit"]:not(:disabled)') ||
        Q('.adjust:not(:disabled)');
      el?.focus({ preventScroll: true });
    }
  }
  function chooseOrder(a, i) {
    if (a === 'add' && free() > 0 && orders[i] < capacity(m, session, i)) {
      orders[i]++;
      pressed.push(i);
    }
    if (a === 'sub' && orders[i]) {
      orders[i]--;
      pressed.splice(pressed.lastIndexOf(i), 1);
    }
    if (a === 'clear') resetPicks();
    if (a === 'reserve' && session.reserve) {
      boost = !boost;
      while (free() < 0) orders[pressed.pop()]--;
    }
    boardUI(
      false,
      Number.isInteger(i) ? `.adjust[data-action="rd-${a}"][data-i="${i}"]` : `[data-action="rd-${a}"]`
    );
  }
  function commit() {
    if (turnBusy || Q('[data-action="rd-commit"]').disabled) return;
    turnBusy = true;
    const planned = resolve(m, session, orders, boost && pressed.length > 3),
      svg = Q('svg.draw');
    const start =
      session.phase === 0 ? m.start : m.loc[[[0], [0], [1], [0], [1], [1, 3]][idx][session.phase - 1]];
    const next = () => {
      turnBusy = false;
      session = planned;
      resetPicks();
      if (session.won) {
        wins[idx] = Math.min(wins[idx] || 100, session.turn - 1);
        storeWins();
        movie(true);
      } else if (session.over) debrief();
      else boardUI(true, '.adjust[data-action="rd-add"]');
    };
    if (reduced.matches || !Element.prototype.animate) {
      next();
      return;
    }
    Q('#gameplay').style.opacity = '.55';
    Q('.advice').textContent = 'Crews moving…';
    for (const [n, i] of pressed.entries()) {
      const [x, y] = m.loc[i],
        u = ((n % 3) - 1) * 14;
      const targetX = x + u,
        targetY = y - 11 * (n % 2);
      const inPlace = Math.hypot(start[0] - x, start[1] - y) < 42;
      const sx = start[0] + u + (inPlace ? -54 : 0),
        sy = start[1] + (inPlace ? -32 : 0);
      svg.insertAdjacentHTML(
        'beforeend',
        `<g><rect width="30" height="20" x="-15" y="-10" fill="#204361" stroke="#fff3ce" stroke-width="2"/><path d="M-9 5V-5H9V5M0 -5V5" fill="none" stroke="#faebc2" stroke-width="2.2"/></g>`
      );
      svg.lastElementChild.animate(
        [{ transform: `translate(${sx}px,${sy}px)` }, { transform: `translate(${targetX}px,${targetY}px)` }],
        { duration: 680, delay: n * 60, fill: 'both', easing: 'ease-in-out' }
      );
    }
    flight = setTimeout(
      () => {
        Q('#gameplay').style.opacity = '1';
        next();
      },
      760 + pressed.length * 60
    );
  }
  function links(ref) {
    return ref
      .map(i => {
        let [name, t, url] = citations[i];
        return `<a class="source" rel="noopener noreferrer" href="${url}" target="_blank"><span><b>${name}</b>${t}</span>${icon('next')}</a>`;
      })
      .join('');
  }
  function debrief() {
    let g = session,
      t = g.turn - 1,
      win = g.won;

    const action = win ? (count() === 6 ? 'epilogue' : 'next') : 'retry',
      label = win
        ? count() === 6
          ? 'Finish campaign'
          : idx === 5
            ? 'Next unplayed mission'
            : 'Next mission'
        : 'Try again';
    const report = win
      ? m.after
      : `The time limit expired. ${active(m, g)
          .filter(i => i !== m.guard)
          .map(i => m.tasks[i] + ' (' + g.work[i] + '/' + m.goalPts[i] + ')')
          .join(' · ')} remains unfinished. ${m.special}`;
    const photo = `<img class="resultshot" alt="" src="${win ? lastShots[idx][1] : shots[idx][1]}">`;
    show(
      'end',
      folio(`<div class="document outcome"><div class="fine ochre">${win ? 'Mission complete' : 'Out of time'} &nbsp; / &nbsp; ${number(idx)} &nbsp; · &nbsp; ${m.date} 1944</div>
 <h2 class="pagehead">${m.title}</h2><div class="two"><div>${photo}
 <div class="fine ochre" style="margin-bottom:8px">${t} turns &nbsp; / &nbsp; ${g.spent} crews sent ${win && t <= m.par ? ' &nbsp; / &nbsp; ★ Ahead of schedule' : ''}</div>
 <div class="report">${report}</div><div class="row">${call(action, label + icon('next'), 'hot')}${win ? call('retry', 'Replay') + call('ending', 'Watch ending') : call('brief', 'Review plan')}</div></div>
 <div class="leaf"><div class="fine">From the record &nbsp; / &nbsp; Co. B</div>
 <p class="read">${m.history}</p>${links(m.ref)}</div></div></div>`),
      action
    );
  }
  function howTo(pausing = false) {
    show(
      pausing ? 'pause' : 'help',
      folio(
        `<div class="document manual"><div class="fine ochre">Mission ${number(idx)} &nbsp; / &nbsp; ${m.title}</div>
 <h2 class="pagehead">${pausing ? 'Orders paused' : 'Field instructions'}</h2><div class="two"><div class="leaf">
 <div class="fine">How to play</div><p class="read">You have three crews each turn. Tap a numbered site or + to assign one. Tap − to take it back. Each crew fills one point of work. <b>Issue orders</b> moves the crews, then all three return.</p>
 <p class="read"><b>Fire −1</b> means the first crew at that site has to take cover. Send a second crew to make progress. Fire can shift each turn.</p>
 <p class="read"><b>Reserve +2</b> supplies two extra crews for one turn per mission. It is only spent when you send more than three. Finish within ${m.par} turns to earn a star.</p></div>
 <div><div class="fine ochre">Your orders &nbsp; / &nbsp; ${m.limit} turns</div>
 <p class="read">${m.goal} ${m.special}</p>
 <div class="fine">Phase objectives</div>${m.phases.map((p, j) => `<p class="read">${j + 1}. ${p.map(i => m.tasks[i]).join(' · ')}</p>`).join('')}
 <div class="row" style="flex-wrap:wrap">${call('resume', 'Resume ' + icon('next'), 'hot')}${call('retry', 'Restart mission')}${call('menu', 'Leave mission')}</div></div></div></div>`,
        'Resume'
      ),
      'resume'
    );
  }
  function archive() {
    show(
      'archive',
      folio(`<div class="document book"><div class="fine ochre">B Company &nbsp; / &nbsp; 121st Engineer Combat Battalion</div>
 <h2 class="pagehead">The field record</h2><div class="two"><div>${missions.map((v, i) => `<div class="entry"><h3>${number(i)} &nbsp; ${v.title} &nbsp; / &nbsp; ${v.date}</h3><div>${v.history}</div></div>`).join('')}</div>
 <div class="leaf"><div class="fine">About this campaign</div>
 <p class="read">These six episodes follow a U.S. Army engineer company in the 29th Infantry Division. The illustrated scenes and spoken orders dramatize the record. The maps are sketches. The crew numbers, timing, orchard route, road fork and sequence of gaps are game choices.</p>
 <p style="margin-bottom:17px">Both briefing voices are AI narrations. No recording or dialogue is attributed to a veteran. External sources open online.</p>${links([0, 1, 2, 3, 4])}</div></div></div>`)
    );
  }
  function epilogue() {
    show(
      'epilogue',
      folio(`<div class="document"><div class="fine ochre">Six missions complete &nbsp; / &nbsp; Normandy, 1944</div><h2 class="pagehead">The column moves on</h2>
 <div class="two"><div><img class="resultshot" src="${lastShots[5][1]}" alt=""><p class="read">A truck reaches the end of a lane. The driver sees fresh wheel marks passing through the bank. He puts it in gear and follows them.</p>
 <p class="blurb">Our campaign ends on 11 July. The engineers of the 121st continued their work across Europe into 1945.</p></div><div class="leaf">
 <div class="fine" style="margin-bottom:12px">Company B &nbsp; / &nbsp; Best turns</div>
 ${missions.map((v, i) => `<div class="source"><span>${number(i)} &nbsp; ${v.title}</span><b>${wins[i] <= v.par ? '★ ' : ''}${wins[i]} turns</b></div>`).join('')}
 <div class="row" style="margin-top:20px;color:white">${call('menu', 'Campaign', 'hot')}${call('archive', 'Field record')}</div></div></div></div>`),
      'menu'
    );
  }
  function back() {
    if (turnBusy) return;
    if (view === 'menu') {
      silenceAll();
      view = '';
      home();
      return;
    }
    if (view === 'play') return howTo(true);
    if (view === 'pause' || view === 'help') return board();
    if (watching) return menu();
    if (view === 'cinema') return ending ? (fieldMode ? fieldReport() : debrief()) : briefing();
    menu();
  }
  function actRoad(act, i) {
    if (turnBusy) return;
    switch (act) {
      case 'field':
        return openField();
      case 'fieldDeploy':
        if (view === 'brief') return deployField();
        return;
      case 'fieldRetry':
        if (view === 'fieldReport') return deployField();
        return;
      case 'reviewField':
        if (view === 'fieldReport') return briefing();
        return;
      case 'fieldNext': {
        if (view !== 'fieldReport' || fieldResult?.winner !== 'us') return;
        const next = missions.findIndex((_, n) => n > idx && !fieldWins.has(n));
        const remaining = next === -1 ? missions.findIndex((_, n) => !fieldWins.has(n)) : next;
        if (remaining < 0) return menu();
        chooseMission(remaining);
        fieldResult = null;
        return briefing();
      }
      case 'sample':
        return preview();
      case 'us':
      case 'ge':
      case 'female':
      case 'veteran':
        return changeVoice(act);
      case 'choose':
        return menu(i, true);
      case 'back':
        return back();
      case 'menu':
        return menu();
      case 'archive':
        return archive();
      case 'brief':
        watching = false;
        return briefing();
      case 'watch':
        watching = true;
        return briefing();
      case 'ending':
        return movie(true);
      case 'play':
        return pause();
      case 'cue':
        return seek(i);
      case 'movie':
        return movie();
      case 'resume':
        return board();
      case 'help':
        return howTo();
      case 'skip':
        return leaveScene();
      case 'retry':
        return startGame();
      case 'add':
      case 'sub':
      case 'clear':
      case 'reserve':
        return chooseOrder(act, i);
      case 'commit':
        return commit();
      case 'epilogue':
        return epilogue();
      case 'next':
        chooseMission(idx < 5 ? idx + 1 : wins.findIndex(x => !x));
        return briefing();
      case 'mute': {
        sound = !sound;
        storeWins();
        track.muted = !sound;
        if (sampling) silenceAll();
        updateSample();
        const k = Q('[data-action="rd-mute"]');
        k.innerHTML = icon(sound ? 'audio' : 'muted');
        k.title = sound ? 'Mute audio' : 'Enable audio';
        k.setAttribute('aria-label', k.title);
        if (Q('#speech')) Q('#speech').textContent = sound ? 'Narration' : 'Captions';
        if (sound && !paused && (view === 'brief' || view === 'cinema') && track.paused) {
          mediaMode = 'idle';
          positionMedia(time);
          resumeMedia();
        }
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && sampling) {
      silenceAll();
      updateSample();
    }
    if (document.hidden && visible() && (view === 'brief' || view === 'cinema') && !paused) pause();
  });
  window.addEventListener('resize', () => {
    if (visible() && (view === 'brief' || view === 'play') && !turnBusy) drawMap(view === 'brief');
  });
  restore();
  return {
    act: actRoad,
    back,
    close: silenceAll,
    returnField,
    open() {
      if (!soundEnabled()) sound = false;
      openVoices();
      const i =
        fieldEnabled && fieldWins.size
          ? missions.findIndex((_, j) => !fieldWins.has(j))
          : wins.findIndex(n => n === 0);
      menu(i < 0 ? 0 : i);
    },
    key(e) {
      if (
        e.code === 'Space' &&
        (view === 'brief' || view === 'cinema') &&
        document.activeElement?.tagName !== 'BUTTON'
      ) {
        if (!e.repeat) pause();
        return true;
      }
      if (view === 'brief' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        seek(Math.max(0, Math.min(2, step + (e.key === 'ArrowLeft' ? -1 : 1))));
        return true;
      }
      if (view === 'play' && /^[1-6]$/.test(e.key) && !e.repeat) {
        let i = +e.key - 1;
        if (active(m, session).includes(i)) actRoad(e.shiftKey ? 'sub' : 'add', i);
        return true;
      }
      return false;
    }
  };
};
