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
