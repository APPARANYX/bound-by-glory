// The blue and red flags show fighting objectives. Gold diamonds are jobs.
const taskButton = $('workPrompt');
function releaseWork() {
  if (game) game.hand = false;
}
taskButton.addEventListener('pointerdown', e => {
  if (!game?.campaign || game.paused || game.b.ended) return;
  e.stopPropagation();
  e.preventDefault();
  taskButton.setPointerCapture(e.pointerId);
  game.hand = true;
});
for (const event of ['pointercancel', 'pointerup', 'lostpointercapture'])
  taskButton.addEventListener(event, releaseWork);
taskButton.oncontextmenu = e => e.preventDefault();
function workHud(h, p) {
  const pod = $('workBox'),
    eng = h.b.engineers;
  pod.hidden = !p || !h.campaign || !eng?.sites.length || h.b.ended;
  if (pod.hidden) return;
  const state = eng.status(p),
    s = state.site;
  const armed = s?.armedUntil != null;
  const timeLeft = armed ? Math.max(0, s.armedUntil - h.b.time) : 0;
  const d = state.distance;
  const near = !!s && d < 4;
  const dir = s
    ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round((state.heading * 4) / Math.PI) + 8) % 8]
    : '';
  $('jobCount').textContent = state.done + ' / ' + state.total;
  $('jobName').textContent = s ? s.flag + '   ' + s.label : 'Work complete';
  $('jobDir').textContent = !s
    ? 'Hold the objectives'
    : armed
      ? 'Step back · ' + timeLeft.toFixed(1) + ' s'
      : state.working
        ? 'Working · ' + Math.round(state.progress * 100) + '%'
        : p.role === 4
          ? 'Switch to a non-medic'
          : p.gun
            ? 'Leave the gun'
            : state.ready
              ? 'Hold to work'
              : near && d < state.reach
                ? 'Approach the marked face'
                : (d < 8 ? d.toFixed(1) : Math.round(d)) + ' m ' + dir;
  taskButton.hidden = !s || !near || armed || p.role === 4 || !!p.gun;
  taskButton.style.setProperty('--work', Math.round((s?.progress || 0) * 100) + '%');
  taskButton.textContent = state.working
    ? 'Keep holding'
    : state.ready
      ? 'Hold E · ' + (s.kind === 'demo' ? 'Set charge' : 'Work')
      : 'Move closer';
  pod.classList.toggle('engaged', state.working || state.ready);
}
function workLayer(b, s) {
  if (!b.engineers) return;
  for (const job of b.engineers.sites) {
    const [x, y] = xy(job.x, job.z);
    if (x < -12 * s || x > W + 12 * s || y < -12 * s || y > H + 12 * s) continue;
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.rotate(-job.a);
    BraidEngineerArt.draw(g, job);
    g.restore();
    if (job.armedUntil != null && job.charge) {
      const bag = job.charge;
      g.save();
      g.translate(...xy(bag.x, bag.z));
      g.scale(s, s);
      g.rotate(bag.heading);
      g.fillStyle = '#251e13';
      g.fillRect(-0.23, -0.14, 0.47, 0.32);
      g.fillStyle = '#b6965f';
      g.fillRect(-0.22, -0.15, 0.44, 0.27);
      g.fillStyle = '#60492e';
      for (const u of [-0.16, 0.12]) g.fillRect(u, -0.15, 0.04, 0.27);
      g.fillStyle = '#ffdda3';
      g.fillRect(0.17, -0.22, 0.06, 0.09);
      g.restore();
    }
    if (job.done) continue;
    const q = job.armedUntil != null ? '#ff8957' : '#ffce6a';
    g.save();
    g.translate(x, y);
    g.lineWidth = 1.6;
    g.strokeStyle = q;
    if (s > 7) {
      circle(0, 0, job.reach * s);
      g.setLineDash([3, 5]);
      g.stroke();
      g.setLineDash([]);
    }
    // Position the marker above the hands so the work itself stays visible.
    const lift = Math.max(18, 1.1 * s);
    g.beginPath();
    g.moveTo(0, -lift + 7);
    g.lineTo(0, -3);
    g.stroke();
    g.translate(0, -lift);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#22271f';
    g.fillRect(-6, -6, 12, 12);
    g.strokeRect(-6, -6, 12, 12);
    g.fillStyle = q;
    g.fillRect(-2.5, -2.5, 5, 5);
    g.restore();
  }
}
function engineerOverview(t, b, k, n) {
  for (const s of b.engineers?.sites || []) {
    if (s.done) continue;
    t.save();
    t.translate(s.x * k, n - s.z * k);
    t.rotate(Math.PI / 4);
    t.fillStyle = '#ffcb67';
    t.strokeStyle = '#423621';
    t.lineWidth = 1.5;
    t.fillRect(-5, -5, 10, 10);
    t.strokeRect(-5, -5, 10, 10);
    t.restore();
  }
}
