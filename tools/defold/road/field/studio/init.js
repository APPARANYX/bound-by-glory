function action(k, el) {
  const n = Number(el?.dataset.i),
    side = el?.dataset.side;
  if (campaignAction(k, el, n) || workAction(k, el) || surveyAction(k, el, n)) return;
  switch (k) {
    case 'close':
      closeSides();
      break;
    case 'dismiss':
      dialog.close();
      break;
    case 'tools':
      openSide('tools');
      break;
    case 'properties':
      openSide('details');
      break;
    case 'mission':
      setTool('select', -1, true);
      break;
    case 'picking':
      closeSides();
      break;
    case 'deselect':
      setTool('select');
      break;
    case 'help':
      help();
      break;
    case 'rules':
      message(
        'VICTORY CONDITION',
        rules() + ' A flag flips once your side has spent five uncontested seconds in its circle.'
      );
      break;
    case 'files':
      showLibrary();
      break;
    case 'new':
      newMission();
      break;
    case 'template':
      adopt(example(el.dataset.template));
      break;
    case 'blank':
      adopt({ ...template('blank', +$('size').value), name: $('name').value });
      break;
    case 'load':
      adopt(copies[n].m);
      break;
    case 'forget': {
      const copy = copies[n];
      confirmBox(
        'DELETE SAVED COPY',
        'Remove “' + copy.m.name + '” from this browser? Your open draft will stay intact.',
        () => {
          localStorage.removeItem(copy.key);
          showLibrary();
        },
        'Delete copy'
      );
      break;
    }
    case 'rename':
      naming(false);
      break;
    case 'save':
      naming(true);
      break;
    case 'renameDone':
    case 'store':
      finishName(k === 'store');
      break;
    case 'export':
      exportFile();
      break;
    case 'import':
      $('upload').click();
      break;
    case 'remove':
      removeAt(sel);
      break;
    case 'rotate':
      rotate();
      break;
    case 'duplicate': {
      const o = mission.objects[sel];
      if (!o) break;
      const d = placements.includes(o.type) ? 30 : o.w || 12;
      addObjects([moved(o, o.x > mission.size / 2 ? -d - 5 : d + 5, 0)]);
      break;
    }
    case 'force': {
      const units = objects(side);
      modal(
        side === 'us' ? 'UNITED STATES' : 'GERMANY',
        units
          .map(
            (o, i) =>
              '<button class="lineItem" data-do="find" data-i="' +
              mission.objects.indexOf(o) +
              '">' +
              badge(side) +
              '<span class="name">Squad ' +
              (i + 1) +
              '<small>' +
              o.x +
              ' E · ' +
              o.z +
              ' N · ' +
              mission.perSquad +
              ' soldiers</small></span>' +
              icon('right') +
              '</button>'
          )
          .join('') +
          '<button class="wide" data-tool="' +
          side +
          '">' +
          icon('plus') +
          'Place another squad</button>'
      );
      break;
    }
    case 'find':
      dialog.close();
      findObject(n);
      break;
    case 'grid':
      grid = !grid;
      refresh();
      break;
    case 'snap':
      snap = !snap;
      refresh();
      toast(snap ? 'Snap to 5 m on' : 'Snap off');
      break;
    case 'undo':
    case 'redo':
      historyStep(k === 'undo');
      break;
    case 'fit':
      resetView(true);
      redraw();
      break;
    case 'in':
    case 'out':
      zoom(k === 'in' ? 1.35 : 1 / 1.35);
      break;
    case 'play':
      briefing();
      break;
    case 'start':
      play(side);
      break;
    case 'exit':
      toEditor();
      break;
    case 'restart':
      play(game.watch ? 'watch' : game.side);
      break;
    case 'sound':
      sound();
      break;
    case 'take':
      if (!game.b.ended) takeSoldier(side);
      break;
    case 'switch':
      takeSoldier(game.side);
      break;
    case 'observe':
      observe();
      break;
    case 'speed':
      game.speed = game.speed === 4 ? 1 : game.speed * 2;
      updateHud();
      break;
    case 'pause':
      togglePause();
      break;
    case 'stance':
      game.stance = (game.stance + 1) % 3;
      updateHud();
      break;
    case 'grenade':
      game.grenade = !game.grenade;
      updateHud();
      break;
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!el || el.disabled || !loaded) return;
  if (el.dataset.tool) {
    dialog.close();
    setTool(el.dataset.tool);
    return;
  }
  if (el.dataset.do) action(el.dataset.do, el);
});
$('upload').onchange = e => {
  const f = e.target.files[0];
  e.target.value = '';
  importFile(f);
};
panel.addEventListener('change', e => property(e.target));
dialog.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'name') {
    e.preventDefault();
    dialog.querySelector('.endRow .gold,button.gold')?.click();
  }
});
document.addEventListener('keydown', e => {
  if (!loaded || dialog.open) return;
  if (surveyKey(e)) return;
  const k = e.key.toLowerCase(),
    cmd = e.metaKey || e.ctrlKey;
  if (e.target.matches('input,textarea,select')) {
    if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
    return;
  }
  if (cmd && ['s', 'z', 'y', 'd'].includes(k) && !game) {
    e.preventDefault();
    if (k === 's') naming(true);
    else if (k === 'd') action('duplicate');
    else historyStep(k === 'z' && !e.shiftKey);
    return;
  }
  if (cmd || e.altKey) return;
  if (k === ' ') {
    e.preventDefault();
  }
  held.add(k);
  if (e.repeat) return;
  if (game) {
    if (game.b.ended) {
      if (k === 'escape') toEditor();
      return;
    }
    if (k === ' ' || k === 'escape') togglePause();
    if (k === 'v') {
      if (game.player) observe();
      else takeSoldier(game.side === 'ge' ? 'ge' : 'us');
    }
    if (game.player) {
      if (k === 'f') toggleGun();
      if (k === 'x') dismount();
      if (k === 'c') game.stance = game.stance === 1 ? 0 : 1;
      if (k === 'z') game.stance = game.stance === 2 ? 0 : 2;
      if (k === 'g' && !game.paused) setThrow();
      if (k === 'p') takeSoldier(game.side);
    }
  } else {
    if (k === 'escape') setTool('select');
    if (k === 'backspace' || k === 'delete') {
      e.preventDefault();
      removeAt(sel);
    }
    if (k === 'r') rotate();
    if (k === 'g') action('grid');
    if (k === 'f') action('fit');
  }
  if (k === '+' || k === '=') zoom(1.25);
  if (k === '-') zoom(0.8);
});
document.addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  releaseWork();
  held.clear();
  cancelPointer();
  if (game) {
    releaseFire();
    game.stick = [0, 0];
  }
});
window.addEventListener('pagehide', () => {
  if (loaded && !exploring) saveDraft();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (loaded && !exploring) saveDraft();
    if (game && !game.paused) togglePause();
  }
});
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe($('view'));
async function boot() {
  for (const el of $$('[data-icon]')) el.outerHTML = icon(el.dataset.icon);
  for (const el of $$('button[title]'))
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.title);
  $('basic').innerHTML = ['select', 'pan', 'erase']
    .map(
      (k, i) =>
        '<button data-tool="' + k + '">' + icon(['select', 'hand', 'erase'][i]) + labels[k] + '</button>'
    )
    .join('');
  $('palette').innerHTML = terrainTypes
    .map(
      k =>
        '<button data-tool="' +
        k +
        '" title="' +
        intro[k] +
        '"><canvas width="160" height="104"></canvas>' +
        labels[k] +
        '</button>'
    )
    .join('');
  $('deploy').innerHTML = placements
    .map(
      k =>
        '<button data-tool="' +
        k +
        '">' +
        badge(k) +
        labels[k] +
        '<span class="end" id="num-' +
        k +
        '"></span></button>'
    )
    .join('');
  let restored = false;
  try {
    const pending = embeddedGame && window.parent.braidMenu.missionDraft();
    const d = pending ? JSON.stringify(pending) : localStorage.getItem(draftKey);
    if (d) {
      mission = E.sanitize(JSON.parse(d));
      restored = true;
    }
  } catch {
    storage = false;
  }
  await Promise.all(
    Object.entries(assets).map(
      ([k, url]) =>
        new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => {
            Art[k] = image;
            resolve();
          };
          image.onerror = () => reject(Error('Could not read artwork ' + k));
          image.src = url;
        })
    )
  );
  await document.fonts.ready;
  for (const el of $$('#palette button')) paintSwatch(el.querySelector('canvas'), el.dataset.tool, Art);
  resize();
  loaded = true;
  document.body.classList.add('ready');
  openSurvey();
  campaignBoot(restored);
  window.missionReady = true;
  if (flight()) parent.postMessage({ type: 'road-ready' }, location.origin);
  $('loading').hidden = true;
  if (!storage) {
    $('saveState').className = 'unsaved';
    $('saveState').textContent = 'Use Export to save';
  } else $('saveState').textContent = restored ? 'Draft restored' : 'Ready to edit';
  redraw();
}
boot().catch(err => {
  document.querySelector('#paperFallback p').textContent = 'Could not open the battlefields. ' + err.message;
  if (flight()) parent.postMessage({ type: 'road-error' }, location.origin);
  console.error(err);
});
