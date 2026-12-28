// Only an authored US campaign deployment can advance these field records.
const campaignKey = 'bbg.road.field.v1';
let campaignMode = false,
  storyOnly = false,
  roadResult = null;
const completed = new Set();
let persistWins = true;
try {
  const data = JSON.parse(localStorage.getItem(campaignKey) || '[]');
  for (const i of data) if (Number.isInteger(i) && i >= 0 && i < 6) completed.add(i);
} catch {
  persistWins = false;
}
const resumeChapter = () => charts.findIndex((_, i) => !completed.has(i));
const asMenu = () => embeddedGame && new URLSearchParams(location.search).get('campaign') === '1';
const flight = () =>
  !embeddedGame && new URLSearchParams(location.search).get('field') === '1' && parent !== window;
function showRoad(i = resumeChapter()) {
  if (game) toEditor();
  stopTape();
  dialog.close();
  hideWork();
  campaignMode = true;
  storyOnly = false;
  roadResult = null;
  i = clamp(i < 0 ? 0 : i, 0, 5);
  openSurvey(i);
  const c = charts[i],
    jobs = BraidEngineers.sites(i + 1);
  const items = charts
    .map((m, j) =>
      act(
        'chapter',
        '<small>' +
          num(j) +
          '</small><b>' +
          html(m.title) +
          '</b><span class="' +
          (completed.has(j) ? 'passed' : '') +
          '">' +
          (completed.has(j) ? '✓' : m.date) +
          '</span>',
        'indexLine',
        'data-i="' + j + '" aria-pressed="' + (i === j) + '"'
      )
    )
    .join('');
  const stamps = jobs.map(v => '<div><b>' + html(v.flag) + '</b>' + html(v.label) + '</div>').join('');
  const title = completed.size === 6 ? 'Campaign complete' : 'Company B · 121st Engineers';
  modal(
    'Open the Road',
    '<div class="journal"><div class="cList"><div class="micro">' +
      html(title) +
      '</div>' +
      items +
      '<div class="micro doneCount">' +
      completed.size +
      ' / 6 complete' +
      (!persistWins ? ' · This session only' : '') +
      '</div></div>' +
      '<div class="dispatch"><div class="cover"><img alt="" src="' +
      plates[i].cuts[0] +
      '"><div><small>' +
      html(c.date) +
      ' 1944 &nbsp; / &nbsp; ' +
      html(c.place) +
      '</small><h2>' +
      html(c.title) +
      '</h2></div></div>' +
      '<p>' +
      html(c.goal) +
      '</p><div class="jobList">' +
      (stamps || '<div>Hold until relief arrives.</div>') +
      '</div>' +
      '<div class="roadActions">' +
      act('roadBrief', icon('play') + 'Start briefing', 'gold') +
      act('roadStart', 'Deploy') +
      act('roadWatch', 'Watch story') +
      '</div></div></div>'
  );
  dialog.classList.add('roadIndex');
  dialog.querySelector('.cap button').dataset.do = 'roadBack';
  dialog.querySelector('[data-do="roadBrief"]').focus({ preventScroll: true });
}
function leaveRoad() {
  stopTape();
  dialog.close();
  campaignMode = false;
  storyOnly = false;
  roadResult = null;
  if (asMenu()) window.parent.braidMenu.closeBuilder(null);
  else if (flight())
    parent.postMessage(
      { type: 'road-exit', voice, quiet, chapter: sector + 1, finished: [...completed] },
      location.origin
    );
  else openSurvey(sector);
}
function roadDeploy() {
  dialog.close();
  const targets = BraidEngineers.sites(sector + 1);
  const list = targets
    .map(s => '<div><b>' + s.flag + '</b>' + html(s.label) + '<small>' + s.seconds + ' s</small></div>')
    .join('');
  modal(
    'Deployment',
    '<div class="row"><h3>' +
      html(mission.name) +
      '</h3><span class="eyebrow">' +
      timeText(mission.duration) +
      '</span></div>' +
      '<p>' +
      html(charts[sector].goal) +
      '</p>' +
      (targets.length
        ? '<div class="jobList">' +
          list +
          '</div><p>Complete the marked work and hold the objectives. Move close to the gold diamond, stop and hold <b>E</b> or the work button. Your soldier turns to face the target. Moving, firing or taking a hit interrupts the work.</p>' +
          (targets.some(s => s.kind === 'demo')
            ? '<p>After setting a charge, step back and wait for the breach.</p>'
            : '') +
          '<p class="fileNote">Use a U.S. soldier on foot. Medics stay on casualty duty.</p>'
        : '<p>Defend at least one position until time runs out. No engineering work is required.</p>') +
      '<div class="roadActions">' +
      act('roadFight', 'Deploy Company B', 'gold') +
      act('roadBackToList', 'Campaign') +
      '</div>'
  );
  dialog.querySelector('.cap button').dataset.do = 'roadBackToList';
}
function roadFinish(result) {
  if (!result || !Number.isInteger(result.chapter) || result.chapter < 1 || result.chapter > 6)
    return showRoad();
  const i = result.chapter - 1;
  if (game) toEditor();
  openSurvey(i);
  if (result.cancelled) return showRoad(i);
  campaignMode = true;
  storyOnly = false;
  roadResult = result;
  if (result.winner === 'us') {
    completed.add(i);
    try {
      localStorage.setItem(campaignKey, JSON.stringify([...completed]));
    } catch {
      persistWins = false;
    }
    runScene(true);
  } else roadDebrief();
}
function roadDebrief() {
  if (!roadResult) return showRoad(sector);
  const win = roadResult.winner === 'us';
  const next = sector < 5 ? sector + 1 : resumeChapter();
  const wrap = win && completed.size === 6;
  const text = wrap
    ? 'The road to Saint-Lô is open. Company B has completed all six missions.'
    : win
      ? 'Company B held the ground and completed its orders.'
      : 'Company B fell short of its objectives. Regroup and try again.';
  modal(
    wrap ? 'Campaign complete' : win ? 'Mission complete' : 'Mission failed',
    '<div class="micro">' +
      num(sector) +
      ' &nbsp; / &nbsp; ' +
      html(charts[sector].title) +
      ' &nbsp; · &nbsp; ' +
      timeText(Math.max(0, Number(roadResult.time) || 0)) +
      '</div><p>' +
      text +
      '</p>' +
      '<div class="micro">' +
      completed.size +
      ' / 6 complete' +
      (!persistWins ? ' · This session only' : '') +
      '</div><div class="roadActions">' +
      (win
        ? (wrap ? '' : act('roadNext', 'Next mission', 'gold', 'data-i="' + next + '"')) +
          act('roadReplay', 'Replay ending')
        : act('roadStart', 'Retry mission', 'gold')) +
      act('roadBackToList', 'Campaign', wrap ? 'gold' : '') +
      '</div>'
  );
  dialog.querySelector('.cap button').dataset.do = 'roadBackToList';
}
function campaignAction(k, el, n) {
  switch (k) {
    case 'campaign':
      showRoad();
      break;
    case 'chapter':
      showRoad(n);
      break;
    case 'roadBack':
      leaveRoad();
      break;
    case 'roadBackToList':
      showRoad(sector);
      break;
    case 'roadNext':
      openSurvey(n);
      campaignMode = true;
      beginPlan();
      break;
    case 'roadWatch':
    case 'roadBrief':
      dialog.close();
      storyOnly = k === 'roadWatch';
      campaignMode = true;
      beginPlan();
      break;
    case 'roadStart':
      campaignMode = true;
      storyOnly = false;
      roadDeploy();
      break;
    case 'roadFight':
      play('us', true);
      break;
    case 'roadReplay':
      dialog.close();
      runScene(true);
      break;
    case 'exit':
      if (!game?.campaign) return false;
      toEditor();
      showRoad(sector);
      break;
    case 'restart':
      if (!game?.campaign) return false;
      play('us', true);
      break;
    case 'tapeClose':
      if (!campaignMode) return false;
      stopTape();
      showRoad(sector);
      break;
    default:
      return false;
  }
  return true;
}
function campaignBoot(restored) {
  if (asMenu())
    window.resumeRoadCampaign = () => {
      const r = window.parent.braidMenu.campaignResult();
      if (r) roadFinish(r);
      else showRoad();
    };
  if (asMenu()) {
    const r = window.parent.braidMenu.campaignResult();
    if (r) roadFinish(r);
    else showRoad();
  } else if (flight()) {
    const n = Number(new URLSearchParams(location.search).get('chapter'));
    const q = new URLSearchParams(location.search);
    quiet = q.get('mute') === '1';
    for (const n of (q.get('done') || '').split(',')) if (/^[0-5]$/.test(n)) completed.add(+n);
    voice.active = q.get('side') === 'ge' ? 'ge' : 'us';
    for (const side of ['us', 'ge'])
      if (q.has(side)) voice[side] = q.get(side) === 'veteran' ? 'veteran' : 'female';
    showRoad(Number.isInteger(n) && n > 0 && n <= 6 ? n - 1 : resumeChapter());
  } else if (embeddedGame && restored && window.parent.braidMenu.missionDraft()) enterDraft(false);
}
dialog.addEventListener('cancel', e => {
  if (!campaignMode) return;
  e.preventDefault();
  if (dialog.classList.contains('roadIndex')) leaveRoad();
  else showRoad(sector);
});
