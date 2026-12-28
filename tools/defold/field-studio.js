// The profile form stays mounted while a reversible draft is being edited.
let studio;
const portraitGroups = ['Face', 'Eyes', 'Nose & mouth', 'Hair'];
const tintLabels = ['Black', 'Dark brown', 'Chestnut', 'Auburn', 'Sandy', 'Blond', 'Ash', 'Silver'];
const eyeLabels = ['Dark brown', 'Brown', 'Hazel', 'Green', 'Blue', 'Grey'];
const sexLabels = ['Male', 'Female'];
const portraitPreset = (uniform, head) => cleanFace({ head, uniform, origin: uniform });
function sexPicker(head, action) {
  return (
    '<div class="sex-picker" role="group" aria-label="Sex"><span>Sex</span>' +
    sexLabels
      .map((label, i) =>
        btn(action, label, '', 'data-i="' + i + '" aria-pressed="' + (i === faceSet(head)) + '"')
      )
      .join('') +
    '</div>'
  );
}
function baseFaces(face, action) {
  const set = faceSet(face.head);
  return Array.from({ length: facesPerSheet }, (_, i) => {
    const n = set * facesPerSheet + i;
    const label = portraitForces[face.uniform] + ' ' + sexLabels[set] + ' base face ' + (i + 1);
    return btn(
      action,
      '<canvas width="112" height="112" data-index="' +
        n +
        '" aria-hidden="true"></canvas>' +
        (action === 'face' ? icon('check') : ''),
      '',
      'data-i="' +
        n +
        '" aria-label="' +
        label +
        '" aria-pressed="' +
        (n === face.head && face.origin === face.uniform) +
        '"'
    );
  }).join('');
}
function faceChoice(key, label) {
  const options = key === 'hair' && faceSet(studio.face.head) ? womenHairStyles : faceOptions[key];
  return select(label, 'look-' + key, options, studio.face[key]);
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
function toneLabel(value) {
  if (value === 0) return '0% · Base';
  return Math.abs(value) + (value < 0 ? '% darker' : '% lighter');
}
function skinControl() {
  const { skinDelta } = studio.face;
  const skin = faceLandmarks(studio.face)[9];
  const colors = [-skinLimit, 0, skinLimit].map(
    delta => 'rgb(' + skin.map(v => Math.round(skinChannel(v, delta))).join(',') + ')'
  );
  return (
    '<div class="skin-control"><label class="slider"><span class="line"><b>Skin tone</b><output>' +
    toneLabel(skinDelta) +
    '</output></span>' +
    '<input id="fm-look-skinDelta" aria-label="Skin tone" aria-valuetext="' +
    toneLabel(skinDelta) +
    '" type="range" min="-' +
    skinLimit +
    '" max="' +
    skinLimit +
    '" step="1" value="' +
    skinDelta +
    '" style="--skin-scale:linear-gradient(90deg,' +
    colors.join(',') +
    ')"></label>' +
    '<div class="skin-scale"><span>Darker</span>' +
    btn('base-tone', 'Base', '', 'aria-label="Restore base skin tone"') +
    '<span>Lighter</span></div></div>'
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
        skinControl() +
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
        (faceSet(studio.face.head) ? '' : faceChoice('beard', 'Facial hair'))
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
    '<section class="atelier"><div class="studio-head"><div><div class="kicker">Character customization</div><h1>Edit portrait</h1></div>' +
      sexPicker(studio.face.head, 'sex') +
      '</div>' +
      '<div class="bench"><div class="proof"><div class="print"><canvas id="fm-proof" width="512" height="512" aria-label="Live portrait"></canvas></div>' +
      '<div class="bases" role="group" aria-label="Base face" data-set="' +
      studio.face.uniform +
      '/' +
      faceSet(studio.face.head) +
      '">' +
      baseFaces(studio.face, 'base') +
      '</div></div>' +
      '<div class="features">' +
      select('Portrait collection', 'look-uniform', portraitForces, studio.face.uniform) +
      '<div class="sections" role="group" aria-label="Portrait features">' +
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
    el.setAttribute(
      'aria-pressed',
      +el.dataset.i === (appearance.uniform ? appearance.head : portrait) &&
        appearance.origin === appearance.uniform
    );
}
function finishPortrait(apply) {
  if (apply) {
    appearance = { ...studio.face };
    portrait = 4;
    get('collection').options[appearance.uniform].selected = true;
    refreshCollection();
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
  const uniform = get('look-uniform');
  if (+uniform.value !== studio.face.uniform) uniform.options[studio.face.uniform].selected = true;
  const set = faceSet(studio.face.head);
  const collection = studio.face.uniform + '/' + set;
  const bases = root.querySelector('.bases');
  if (bases.dataset.set !== collection) {
    bases.dataset.set = collection;
    bases.innerHTML = baseFaces(studio.face, 'base');
    for (const el of root.querySelectorAll('.studio-head .sex-picker button'))
      el.setAttribute('aria-pressed', +el.dataset.i === set);
  }
  for (const el of root.querySelectorAll('.bases button'))
    el.setAttribute(
      'aria-pressed',
      +el.dataset.i === studio.face.head && studio.face.origin === studio.face.uniform
    );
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
    if (k === 'uniform') {
      s.face = portraitPreset(value, s.face.head);
      root.querySelector('.options').innerHTML = faceControls();
    } else s.face[k] = value;
    if (el.type === 'range') {
      const display = k === 'skinDelta' ? toneLabel(value) : value;
      el.closest('label').querySelector('output').textContent = display;
      if (k === 'skinDelta') el.setAttribute('aria-valuetext', display);
    }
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
    const set = faceSet(s.face.head);
    s.face = portraitPreset(s.face.uniform, set * facesPerSheet + Math.floor(Math.random() * facesPerSheet));
    for (const key of Object.keys(faceOptions)) {
      if (key === 'head' || (set && key === 'beard')) continue;
      s.face[key] = Math.floor(Math.random() * faceOptions[key].length);
    }
    for (const key of proportions) s.face[key] = 15 + Math.floor(Math.random() * 71);
    s.face.skinDelta = Math.floor(Math.random() * (skinLimit + 1)) - skinLimit / 2;
  } else if (action === 'base' || action === 'reset' || action === 'sex') {
    let head = s.face.head;
    if (action === 'sex') {
      if (i === faceSet(head)) return;
      head = i * facesPerSheet + (head % facesPerSheet);
    } else if (action === 'base') head = i;
    const preset =
      action === 'reset'
        ? cleanFace({ head, uniform: s.face.uniform, origin: s.face.origin })
        : portraitPreset(s.face.uniform, head);
    if (Object.keys(preset).every(key => s.face[key] === preset[key])) return;
    keepUndo();
    s.face = preset;
  } else if (action === 'base-tone') {
    const slider = get('look-skinDelta');
    slider.value = '0';
    changePortrait(slider, true);
    slider.focus({ preventScroll: true });
    return;
  } else if (action === 'iris' || action === 'tint') {
    if (s.face[action] === i) return;
    keepUndo();
    s.face[action] = i;
  } else return;
  const options = root.querySelector('.options');
  options.innerHTML = faceControls();
  if (['iris', 'tint'].includes(action))
    options.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  if (action === 'undo' && !s.undo.length)
    root.querySelector('.sections [aria-pressed="true"]').focus({ preventScroll: true });
  refreshProof();
}
