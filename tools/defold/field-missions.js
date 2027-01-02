// Loaded with the title. Only the editor frame loads the tools and previews.
// Store the sanitized source as text so neither play nor a later edit mutates it.
function builder() {
  if (!builderEnabled || pending) return;
  if (customMission) {
    made = false;
    score.menu();
  }
  customMission = null;
  const view = query.get('sharedBuilderView') === '1' ? '?sharedBuilderView=1' : '';
  paint(
    'builder',
    '<iframe id="fm-builder" title="Mission Builder" src="mission-builder.html' + view + '"></iframe>'
  );
  const frame = get('builder');
  frame.addEventListener('load', () => {
    if (screen !== 'builder' || frame !== get('builder')) return;
    try {
      if (frame.contentWindow.MissionEngine) {
        frame.focus();
        return;
      }
    } catch {}
    home('Could not load Mission Builder. Reload the game to try again.');
  });
}

function closeBuilder(draft) {
  if (screen !== 'builder') return;
  if (draft) {
    const engine = get('builder').contentWindow.MissionEngine;
    draftJSON = JSON.stringify(engine.sanitize(draft));
  }
  home();
}

// The Explorer is an opt-in view of the same scene catalog used by mission
// authoring. Keep it behind its own flag until the playable landscape slices
// are released; opening it must never alter the normal title-screen path.
function explorer() {
  if (!explorerEnabled || pending) return;
  if (customMission) {
    made = false;
    score.menu();
  }
  customMission = null;
  paint(
    'explorer',
    '<iframe id="fm-explorer" title="Hinterland Explorer" src="hinterland-preview.html?sharedExplorerView=1"></iframe>'
  );
  const frame = get('explorer');
  frame.addEventListener('load', () => {
    if (screen !== 'explorer' || frame !== get('explorer')) return;
    try {
      // Loading the page only mounts controls. Focus follows the first presented viewport.
      if (frame.contentDocument?.getElementById('exitExplorer')?.hidden === false) return;
    } catch {}
    home('Could not load Hinterland Explorer. Reload the game to try again.');
  });
}

function closeExplorer() {
  if (screen === 'explorer') home();
}

// A single unconsumed frame. Only the mounted same-origin editor can publish.
let explorerSequence = 0,
  explorerPending,
  explorerActive;
function explorerTile(source, blob, rect, current, done, pixelWidth, pixelHeight) {
  if (screen !== 'explorer' || get('explorer')?.contentWindow !== source || !current()) return;
  explorerPending = { source, blob, rect, current, done, pixelWidth, pixelHeight, id: ++explorerSequence };
}
function takeExplorer() {
  if (screen !== 'explorer') {
    explorerPending = null;
    if (!explorerActive) return '';
    explorerActive = null;
    return JSON.stringify({ action: 'explorerClose' });
  }
  if (!explorerPending) return '';
  const next = explorerPending;
  explorerPending = null;
  if (!next.current() || next.source !== get('explorer')?.contentWindow) return '';
  explorerActive = next;
  const { left, bottom, width, height } = next.rect;
  const frame = get('explorer').getBoundingClientRect();
  const target = document.getElementById('canvas').getBoundingClientRect();
  const x = left + frame.left - target.left;
  const y = target.bottom - frame.top - bottom;
  // A letterboxed engine cannot present a full-window editor. Keep the
  // working preview and draft instead of acknowledging a clipped map.
  if (
    !target.width ||
    !target.height ||
    x < -0.5 ||
    y < -0.5 ||
    x + width > target.width + 0.5 ||
    y + height > target.height + 0.5
  ) {
    explorerReady(next.id, false);
    return '';
  }
  const url = URL.createObjectURL(next.blob);
  next.blob = null;
  return JSON.stringify({
    action: 'explorerTile',
    id: next.id,
    url,
    width: next.pixelWidth,
    height: next.pixelHeight,
    x: x / target.width,
    y: y / target.height,
    w: width / target.width,
    h: height / target.height
  });
}
function explorerCurrent(id) {
  const active = explorerActive;
  if (
    screen !== 'explorer' ||
    active?.id !== id ||
    !active.current() ||
    get('explorer')?.contentWindow !== active.source
  )
    return 'stale';
  return 'ok';
}
function explorerReady(id, ok) {
  if (explorerCurrent(id) !== 'ok' || explorerActive.answered) return 'stale';
  explorerActive.answered = true;
  explorerActive.done(ok);
  const frame = get('explorer');
  if (ok && !frame.presented) {
    frame.presented = true;
    frame.focus();
  }
  return 'ok';
}

function playMission(raw, faction) {
  if (screen !== 'builder' || pending || (faction !== 0 && faction !== 1)) return false;
  const engine = get('builder').contentWindow.MissionEngine;
  if (!engine || engine.validate(raw).length) return false;
  draftJSON = JSON.stringify(engine.sanitize(raw));
  customMission = JSON.parse(draftJSON);
  side = faction;
  beginMission();
  return true;
}

function beginMission() {
  score.stop();
  // The first worker tick can arrive under the deployment screen.
  score.pause();
  roadJob = null;
  made = false;
  request({ action: 'mission', mission: draftJSON, side, seed: customMission.seed });
}

function missionOrders() {
  const { name, brief, duration, victory, objects } = customMission;
  const aim =
    victory === 'points'
      ? 'Score 20 points for each objective held at the deadline and one for each opponent out of action.'
      : victory === (side ? 'ge' : 'us')
        ? 'Capture all objectives before time runs out.'
        : 'Keep the attackers from holding every objective at once until time runs out.';
  const goals = objects
    .filter(o => o.type === 'objective')
    .map(
      (o, i) =>
        '<li><b>' +
        'ABCDEF'[i] +
        '</b> · ' +
        esc(o.name || 'Objective') +
        ' · ' +
        grid(o.x, o.z, battle.size) +
        '</li>'
    )
    .join('');
  paint(
    'orders',
    '<section class="paper"><div class="kicker">Mission orders · ' +
      clock(duration) +
      '</div><h1>' +
      esc(name) +
      '</h1><p>' +
      aim +
      ' Eliminate the opposing force for an immediate win.</p><ul>' +
      goals +
      '</ul>' +
      (brief ? '<p class="brief">' + esc(brief) + '</p>' : '') +
      '<div class="actions">' +
      btn('back', icon('back') + 'Deployment', 'gold') +
      '</div></section>'
  );
}
