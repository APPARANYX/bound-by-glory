// Keep the selected chapter outside the stock scenario menu. Lua consumes the
// same serialized command queue and sends results from the real field worker.
let roadChapter = 0,
  roadTitle = '',
  roadGoal = '';
let roadHud,
  roadPoint,
  roadJob,
  roadPointer = null;
function startField(chapter, title, goal) {
  if (pending || screen !== 'road' || !Number.isInteger(chapter) || chapter < 1 || chapter > 6) return;
  side = 0;
  made = false;
  score.stop();
  roadChapter = chapter;
  roadTitle = title;
  roadGoal = goal;
  request({ action: 'road', road: chapter });
}
function returnToRoad(cancelled) {
  score.stop();
  const result = {
    chapter: roadChapter,
    cancelled,
    winner: cancelled ? null : battle.winner,
    time: battle.time,
    jobs: battle.jobs,
    survivors: battle.survivors
  };
  resetRoadHud();
  made = false;
  battle = null;
  status = '';
  road.returnField(result);
}
function showFieldOrders() {
  panel(
    'orders',
    esc(roadTitle),
    '<p>' + esc(roadGoal) + '</p>' + roadOrders(),
    'rosterBack',
    'Select soldier'
  );
}

function roadOrders() {
  if (!battle.jobs?.length) return '';
  const jobs = battle.jobs
    .map(
      job =>
        '<li><b>' + esc(job.flag) + '</b> · ' + esc(job.label) + (job.done ? ' · Complete' : '') + '</li>'
    )
    .join('');
  return (
    '<p>Complete the engineer tasks and secure the objectives. Move close to the marked point with a non-medic on foot. Stop and hold E, D-pad right or the engineer prompt.</p><ul>' +
    jobs +
    '</ul>' +
    (battle.survivors
      ? '<p>Each lane releases two light tanks. After all four, enter each trench and pillbox sector and clear its defenders.</p>'
      : '') +
    '<p>Move or release to cancel. After setting a charge step back during its three-second fuse.</p>'
  );
}
function hideRoadHud() {
  roadPointer = null;
  if (roadHud) roadHud.hidden = roadPoint.hidden = true;
}
function resetRoadHud() {
  roadChapter = 0;
  roadJob = null;
  hideRoadHud();
}
function roadHeld() {
  return screen === 'play' && roadPointer !== null;
}
function makeRoadHud() {
  const style = document.createElement('style');
  style.textContent = `
    #road-work,#road-point {position:fixed;z-index:10;pointer-events:none;box-sizing:border-box}
    #road-work {top:calc(env(safe-area-inset-top) + 6px);left:50%;transform:translateX(-50%);
      max-width:min(56vw,360px);display:grid;grid-template-columns:22px 1fr;
      align-items:center;gap:5px;padding:5px 12px 6px 8px;color:#f7efdc;
      background:#151d19dc;border:1px solid #bca67990;border-radius:4px;
      font:600 clamp(11px,1.4vw,14px)/1.27 system-ui,sans-serif;letter-spacing:.015em;
      text-align:left;touch-action:none;user-select:none;-webkit-touch-callout:none}
    #road-work i {grid-row:1 / 3;color:#ffd780;text-align:center;font:700 21px/1 sans-serif}
    #road-work small {grid-column:2;color:#e6dbc2;font-size:.88em;line-height:1.1}
    #road-work em {position:absolute;bottom:0;left:0;height:3px;background:#ffd780}
    #road-work.ready {pointer-events:auto;cursor:pointer;border-color:#ffd780}
    #road-work.ready small {color:#ffd780}
    #road-point {width:14px;height:14px;transform:translate(-50%,-50%) rotate(45deg);
      border:2px solid #ffda87;box-shadow:0 0 0 1px #171b18,inset 0 0 0 1px #171b18}
    #road-work[hidden],#road-point[hidden] {display:none}
  `;
  roadHud = document.createElement('button');
  roadPoint = document.createElement('span');
  roadPoint.id = 'road-point';
  roadPoint.hidden = true;
  roadHud.id = 'road-work';
  roadHud.type = 'button';
  roadHud.tabIndex = -1;
  roadHud.innerHTML = '<i aria-hidden="true">↑</i><b></b><small></small><em></em><small hidden></small>';
  document.head.appendChild(style);
  document.body.append(roadPoint, roadHud);
  roadHud.addEventListener('pointerdown', e => {
    if (roadPointer !== null || e.button !== 0 || !roadJob?.ready) return;
    e.preventDefault();
    e.stopPropagation();
    roadPointer = e.pointerId;
    roadHud.setPointerCapture(roadPointer);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    roadHud.addEventListener(type, e => {
      if (e.pointerId === roadPointer) roadPointer = null;
    });
  roadHud.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', () => {
    roadPointer = null;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) roadPointer = null;
  });
}
function roadFrame(info) {
  if (!roadChapter && !customMission) return;
  // A music-only mission has no work sites. Apply its event even under a paused roster.
  if (customMission && info?.music) score.trigger(info.music);
  if (!info?.total) {
    hideRoadHud();
    return;
  }
  // Repainting the work HUD on resume must never replay the cue.
  roadJob = info.music ? { ...info, music: undefined } : info;
  if (screen !== 'play') return;
  if (roadChapter === 1) score.progress(info.crossingMusic);
  if (!roadHud) makeRoadHud();
  const [pointer, title, detail, bar, count] = roadHud.children;
  const roster = info.survivors;
  count.hidden = !roster;
  if (roster) {
    const supply = info.satchels == null ? '' : ' · Satchels ' + info.satchels;
    const line = roster.alive + '/' + roster.total + ' alive · Keep ' + roster.minimum + '+' + supply;
    if (count.textContent !== line) count.textContent = line;
    count.style.color = roster.alive <= roster.minimum ? '#ffae94' : '#cfeba9';
  }
  if (info.landing) {
    roadPointer = null;
    roadHud.hidden = false;
    roadPoint.hidden = true;
    roadHud.classList.remove('ready', 'working');
    pointer.style.transform = 'none';
    pointer.textContent = '≈';
    title.textContent = 'Omaha Beach · Higgins boat';
    detail.textContent =
      info.landing === 'open'
        ? 'Walk down the ramp to land'
        : info.landing === 'lowering'
          ? 'Ramp lowering…'
          : 'Move freely on deck';
    bar.style.width = '0%';
    return;
  }
  const done = info.done === info.total,
    fuse = info.fuse > 0;
  const available = !!(info.ready || info.working);
  if (!available) roadPointer = null;
  roadHud.hidden = false;
  roadHud.classList.toggle('ready', available);
  roadHud.classList.toggle('working', !!info.working);
  const heading = done
    ? roster
      ? 'All sectors clear'
      : 'Engineer tasks complete'
    : info.flag + ' · ' + info.label;
  let caption;
  if (done) caption = 'Secure the remaining objectives';
  else if (info.sector) caption = Math.ceil(info.distance) + ' m · Clear trenches and pillbox';
  else if (fuse) caption = 'Charge set · ' + Math.ceil(info.fuse) + ' s';
  else if (info.medic) caption = 'Choose a non-medic to work';
  else if (info.mounted) caption = 'Dismount to work';
  else if (info.working) caption = 'Working · ' + Math.floor(info.fraction * 100) + '%';
  else if (available) caption = cfg?.mobile ? 'Hold here to work' : 'Hold E or D-pad →';
  else if (info.distance <= info.reach) caption = 'Find a clear approach';
  else caption = Math.ceil(info.distance) + ' m · Move within ' + info.reach.toFixed(1) + ' m';
  const line = (info.phase || info.done + '/' + info.total) + ' · ' + caption;
  if (title.textContent !== heading) title.textContent = heading;
  if (detail.textContent !== line) detail.textContent = line;
  bar.style.width = (done ? 100 : 100 * info.fraction) + '%';
  if (done || available || fuse) {
    roadPoint.hidden = true;
    pointer.style.transform = 'none';
    pointer.textContent = done ? '✓' : fuse ? '!' : '◆';
  } else if (pointer.textContent !== '↑') pointer.textContent = '↑';
}
function roadMark(x, y, bearing) {
  if (
    !roadHud ||
    roadHud.hidden ||
    !roadJob ||
    roadJob.landing ||
    roadJob.done === roadJob.total ||
    roadJob.ready ||
    roadJob.working ||
    roadJob.fuse > 0
  )
    return;
  roadHud.firstElementChild.style.transform = 'rotate(' + bearing + 'rad)';
  roadPoint.hidden = x < 0 || y < 0 || x > 1 || y > 1;
  if (!roadPoint.hidden) {
    roadPoint.style.left = 100 * x + '%';
    roadPoint.style.top = 100 * y + '%';
  }
}
