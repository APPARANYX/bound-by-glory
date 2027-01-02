function briefing() {
  closeSides();
  saveDraft();
  const errors = E.validate(mission);
  if (errors.length) {
    modal(
      'CHECK THE MAP',
      '<p>' +
        errors.map(html).join('\n\n') +
        '</p><button data-do="dismiss" class="wide gold">Back to map</button>'
    );
    return;
  }
  window.parent.braidMenu?.builderBriefing?.(true);
  modal(
    'MISSION BRIEFING',
    '<div class="row"><h3>' +
      html(mission.name) +
      '</h3><span class="eyebrow">' +
      timeText(mission.duration) +
      '</span></div>' +
      '<p>' +
      html(mission.brief || 'Secure the objectives before time runs out.') +
      '</p><div class="objectiveSummary">' +
      objects('objective')
        .map(
          (o, i) =>
            '<div>' +
            tag(i, o.initial) +
            '<div class="row">' +
            html(o.name || 'Objective ' + letters[i]) +
            '<small>' +
            sides[o.initial] +
            '</small></div></div>'
        )
        .join('') +
      '</div>' +
      '<p>' +
      html(rules()) +
      '</p>' +
      titleLine('Choose your side') +
      '<div class="pick">' +
      ['us', 'ge']
        .map(
          k =>
            '<button class="card" data-do="start" data-side="' +
            k +
            '">' +
            badge(k) +
            (k === 'us' ? 'Play US' : 'Play German') +
            '<small>' +
            objects(k).length * mission.perSquad +
            ' soldiers' +
            '</small></button>'
        )
        .join('') +
      '</div>'
  );
}
dialog.addEventListener('close', () => window.parent.braidMenu?.builderBriefing?.(false));
function action(k, el) {
  const n = Number(el?.dataset.i),
    side = el?.dataset.side;
  switch (k) {
    case 'orders':
      return ordersUI.open();
    case 'scenario':
      return ordersUI.act(el.dataset.s, el.dataset.v);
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
      const copied = moved(o, o.x > mission.size / 2 ? -d - 5 : d + 5, 0);
      delete copied.uid;
      addObjects([copied]);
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
      // On success the menu immediately unloads this frame.
      dialog.close();
      try {
        if (!window.parent.braidMenu.playMission(E.sanitize(mission), side === 'us' ? 0 : 1))
          message('Cannot deploy', 'Return to the map and try again.');
      } catch (err) {
        message('Cannot deploy', err.message);
      }
      break;
    case 'back':
      if (loaded) saveDraft();
      window.parent.braidMenu.closeBuilder(loaded ? E.sanitize(mission) : null);
      break;
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!el || el.disabled || (!loaded && el.dataset.do !== 'back')) return;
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
  return importFile(f);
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
  const k = e.key.toLowerCase(),
    cmd = e.metaKey || e.ctrlKey;
  if (e.target.matches('input,textarea,select')) {
    if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
    return;
  }
  if (cmd && ['s', 'z', 'y', 'd'].includes(k)) {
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
  if (k === 'escape') setTool('select');
  if (k === 'backspace' || k === 'delete') {
    e.preventDefault();
    removeAt(sel);
  }
  if (k === 'r') rotate();
  if (k === 'g') action('grid');
  if (k === 'f') action('fit');
  if (k === '+' || k === '=') zoom(1.25);
  if (k === '-') zoom(0.8);
});
document.addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  held.clear();
  cancelPointer();
});
window.addEventListener('pagehide', () => {
  if (loaded) saveDraft();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && loaded) saveDraft();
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
  $('deploy').innerHTML = deployTools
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
  // A return from deployment must recover the exact draft even when local
  // storage is blocked, full, or has since been edited in another tab.
  const pending = window.parent.braidMenu.missionDraft();
  let restored = false;
  try {
    const draft = pending || JSON.parse(localStorage.getItem(draftKey));
    if (draft) {
      mission = E.sanitize(draft);
      restored = true;
    }
  } catch {
    storage = false;
  }
  await Promise.all(
    [
      'terrain-normandy',
      'normandy-village',
      'normandy-grass',
      'normandy-earth',
      'normandy-wheat',
      'normandy-woodland'
    ].map(
      k =>
        new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => {
            Art[k] = image;
            resolve();
          };
          image.onerror = () => reject(Error('Could not read artwork ' + k));
          image.src = 'sprites/terrain/' + k + '.webp?v=1';
        })
    )
  );
  await openBuilderView();
  const palette = () => {
    for (const el of $$('#palette button'))
      paintSwatch(el.querySelector('canvas'), el.dataset.tool, Art, builderView);
  };
  try {
    palette();
  } catch (error) {
    if (!builderView) throw error;
    builderFallback(error);
    palette();
  }
  resize();
  loaded = true;
  resetView(restored || !mission.objects.length);
  refresh(true);
  $('loading').hidden = true;
  if (!storage) {
    $('saveState').className = 'unsaved';
    $('saveState').textContent = 'Use Export to save';
    if (mobile()) toast('Local storage unavailable. Use Export to keep a file.', 4000);
  } else $('saveState').textContent = restored ? 'Draft restored' : 'Ready to edit';
  redraw();
  window.missionReady = true;
}
boot().catch(err => {
  loaded = false;
  $('loading').textContent = 'Unable to load editor. ' + err.message;
  console.error(err);
});
