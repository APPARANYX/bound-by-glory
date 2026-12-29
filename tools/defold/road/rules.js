function blank(m) {
  return { turn: 1, phase: 0, work: m.loc.map(() => 0), reserve: true, note: '', spent: 0 };
}
function active(m, g) {
  return (m.phases[g.phase] || []).filter(i => i === m.guard || g.work[i] < m.goalPts[i]);
}
function danger(m, g, i) {
  return +(m.fire[g.turn - 1] || '').includes(String(i));
}
function capacity(m, g, i) {
  if (!active(m, g).includes(i)) return 0;
  return (i === m.guard || i === m.hold ? 1 : m.goalPts[i] - g.work[i]) + danger(m, g, i);
}
function resolve(m, g, a, boost) {
  const extra = g.reserve && boost,
    spent = a.reduce((x, y) => x + y, 0);
  if (
    g.phase >= m.phases.length ||
    g.turn > m.limit ||
    a.length !== m.loc.length ||
    a.some((x, i) => !Number.isInteger(x) || x < 0 || x > capacity(m, g, i)) ||
    spent > 3 + 2 * extra
  )
    throw Error('Unavailable order');
  const w = g.work.slice(),
    ids = active(m, g),
    guard = ids.includes(m.guard),
    safe = !guard || a[m.guard] > 0,
    events = [];
  let changes = 0;
  for (let i of ids) {
    if (i === m.guard) continue;
    const hits = safe ? Math.max(0, a[i] - danger(m, g, i)) : 0;
    if (hits > 0) {
      w[i] += hits;
      changes += hits;
      events.push(m.names[i] + (w[i] === m.goalPts[i] ? ' ✓' : ' +' + hits));
    } else if (i === m.hold && w[i]) {
      w[i] = 0;
      events.push('Hold interrupted');
    } else if (
      !a[i] &&
      w[i] &&
      ((m === missions[1] && i === 2 && g.turn % 2 === 0) || (m === missions[3] && i > 0))
    ) {
      w[i]--;
      events.push(m.names[i] + ' −1');
    }
  }
  if (!safe) events.push('No cover. The crews stayed put.');
  else if (!changes && !events.length) events.push('No progress. Add another crew under fire.');
  const next = ids.every(i => i === m.guard || w[i] >= m.goalPts[i]);
  if (next && guard && !m.phases[g.phase + 1]?.includes(m.guard)) w[m.guard] = 1;
  const state = {
    turn: g.turn + 1,
    phase: g.phase + Number(next),
    work: w,
    reserve: g.reserve && !extra,
    note: events.join('  ·  '),
    spent: g.spent + spent
  };
  state.won = state.phase === m.phases.length;
  state.over = state.won || state.turn > m.limit;
  return state;
}
