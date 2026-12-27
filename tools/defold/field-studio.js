// The profile form stays mounted while a reversible draft is being edited.
let studio;
const portraitGroups = ['Face', 'Eyes', 'Nose & mouth', 'Hair'];
const skinLabels = ['Porcelain', 'Fair', 'Warm beige', 'Golden', 'Tan', 'Chestnut', 'Umber', 'Deep'];
const tintLabels = ['Black', 'Dark brown', 'Chestnut', 'Auburn', 'Sandy', 'Blond', 'Ash', 'Silver'];
const eyeLabels = ['Dark brown', 'Brown', 'Hazel', 'Green', 'Blue', 'Grey'];
function thumb(n) {
  return btn(
    'base',
    '<canvas width="112" height="112" data-index="' + n + '" aria-hidden="true"></canvas>',
    '',
    'data-i="' +
      n +
      '" aria-label="Base face ' +
      (n + 1) +
      '" aria-pressed="' +
      (n === studio.face.head) +
      '"'
  );
}
function faceChoice(key, label) {
  return select(label, 'look-' + key, faceOptions[key], studio.face[key]);
}
function palette(key, label, colors, names) {
  const pick = studio.face[key];
  return (
    '<div class="palette" role="group" aria-label="' +
    label +
    '"><div class="line"><b>' +
    label +
    '</b><span>' +
    names[pick] +
    '</span></div><div>' +
    colors
      .map((rgb, i) =>
        btn(
          key,
          '<span style="background:rgb(' + rgb.join(',') + ')"></span>',
          '',
          'data-i="' +
            i +
            '" aria-label="' +
            names[i] +
            '" title="' +
            names[i] +
            '" aria-pressed="' +
            (pick === i) +
            '"'
        )
      )
      .join('') +
    '</div></div>'
  );
}
function adjust(key, label) {
  const value = studio.face[key];
  return (
    '<label class="slider"><span class="line"><b>' +
    label +
    '</b><output>' +
    value +
    '</output></span>' +
    '<input id="fm-look-' +
    key +
    '" type="range" min="0" max="100" step="1" value="' +
    value +
    '"></label>'
  );
}
function faceControls() {
  switch (studio.tab) {
    case 0:
      return (
        palette('skin', 'Skin tone', skinTones, skinLabels) +
        faceChoice('shape', 'Face shape') +
        adjust('jaw', 'Jaw width') +
        adjust('chin', 'Chin length')
      );
    case 1:
      return (
        palette('iris', 'Eye color', eyeTones, eyeLabels) +
        faceChoice('eyes', 'Eye shape') +
        faceChoice('brows', 'Eyebrows') +
        adjust('spacing', 'Eye spacing')
      );
    case 2:
      return (
        adjust('nose', 'Nose width') +
        adjust('bridge', 'Nose length') +
        adjust('mouth', 'Mouth width') +
        adjust('lips', 'Lip fullness') +
        adjust('expression', 'Mouth corners')
      );
    case 3:
      return (
        faceChoice('hair', 'Hairstyle') +
        palette('tint', 'Hair color', hairTones, tintLabels) +
        faceChoice('beard', 'Facial hair')
      );
  }
}
function editPortrait() {
  studio = { face: { ...appearance }, tab: 0, undo: [], drag: null };
  screen = 'studio';
  root.className = 'studio';
  root.scrollTop = 0;
  root.insertAdjacentHTML(
    'beforeend',
    '<section class="atelier"><div class="kicker">Character customization</div><h1>Edit portrait</h1>' +
      '<div class="bench"><div class="proof"><div class="print"><canvas id="fm-proof" width="512" height="512" aria-label="Live portrait"></canvas></div>' +
      '<div class="bases" role="group" aria-label="Base face">' +
      facePoints.map((_, i) => thumb(i)).join('') +
      '</div></div>' +
      '<div class="features"><div class="sections" role="group" aria-label="Portrait features">' +
      portraitGroups
        .map((label, i) => btn('section', label, '', 'data-i="' + i + '" aria-pressed="' + (i === 0) + '"'))
        .join('') +
      '</div><div class="options">' +
      faceControls() +
      '</div>' +
      '<div class="tools">' +
      btn('undo', 'Undo', '', 'disabled') +
      btn('reset', 'Reset') +
      btn('shuffle', 'Randomize') +
      '</div></div></div>' +
      '<div class="portrait-error" role="status"></div><div class="actions">' +
      btn('cancel-face', icon('back') + 'Cancel') +
      btn('use-face', 'Use portrait' + icon('check'), 'gold', 'disabled') +
      '</div></section>'
  );
  showPortrait(get('proof'), studio.face);
  root.querySelector('.sections button').focus({ preventScroll: true });
}
function checkPortraitButtons() {
  for (const el of root.querySelectorAll('.faces button'))
    el.setAttribute('aria-pressed', +el.dataset.i === portrait);
}
function finishPortrait(apply) {
  if (apply) {
    appearance = { ...studio.face };
    portrait = 4;
  }
  studio = null;
  root.querySelector('.atelier').remove();
  screen = root.className = 'profile';
  checkPortraitButtons();
  updateRecord();
  root.querySelector('[data-action="portrait"]').focus();
}
function keepUndo() {
  if (studio.undo.length >= 30) studio.undo.shift();
  studio.undo.push({ ...studio.face });
}
function refreshProof() {
  root.querySelector('[data-action="undo"]').disabled = !studio.undo.length;
  for (const el of root.querySelectorAll('.bases button'))
    el.setAttribute('aria-pressed', +el.dataset.i === studio.face.head);
  showPortrait(get('proof'), studio.face);
}
function changePortrait(el, commit) {
  if (!el.id?.startsWith('fm-look-')) return;
  const k = el.id.slice(8),
    value = +el.value,
    s = studio;
  if (value !== s.face[k]) {
    if (s.drag !== k) keepUndo();
    s.drag = k;
    s.face[k] = value;
    if (el.type === 'range') el.closest('label').querySelector('output').textContent = value;
    refreshProof();
  }
  if (commit) s.drag = null;
}
function studioAction(action, i) {
  const s = studio;
  s.drag = null;
  if (action === 'cancel-face' || action === 'use-face') return finishPortrait(action === 'use-face');
  if (action === 'section') {
    s.tab = i;
    for (const tab of root.querySelectorAll('.sections button'))
      tab.setAttribute('aria-pressed', +tab.dataset.i === i);
  } else if (action === 'undo') {
    if (!s.undo.length) return;
    s.face = s.undo.pop();
  } else if (action === 'shuffle') {
    keepUndo();
    for (const key of Object.keys(faceOptions))
      s.face[key] = Math.floor(Math.random() * faceOptions[key].length);
    for (const key of proportions) s.face[key] = 15 + Math.floor(Math.random() * 71);
  } else if (action === 'reset') {
    keepUndo();
    s.face = cleanFace();
  } else if (['base', 'iris', 'skin', 'tint'].includes(action)) {
    const k = action === 'base' ? 'head' : action;
    if (s.face[k] === i) return;
    keepUndo();
    s.face[k] = i;
  } else return;
  const options = root.querySelector('.options');
  options.innerHTML = faceControls();
  if (['skin', 'iris', 'tint'].includes(action))
    options.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  if (action === 'undo' && !s.undo.length)
    root.querySelector('.sections [aria-pressed="true"]').focus({ preventScroll: true });
  refreshProof();
}
