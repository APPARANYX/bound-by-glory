'use strict';

// Development measurements only. No imports into the game. Keep the decision
// inputs frozen before joining them to independent World capture records.
function chosenRow(brief) {
  return brief?.courseChoice?.candidates.find(c => c.plan === brief.plan && c.axis === brief.focus);
}
// Why a commitment is no sample, or null. The conditions and their order are G5g's.
function skipped(brief) {
  const choice = brief?.courseChoice;
  if (!choice?.opportunity) return 'no review';
  if (choice.at !== brief.committedAt) return 'review of an earlier commitment';
  const row = chosenRow(brief);
  if (!row) return 'no attack chosen';
  if (!row.legal) return 'chosen course vetoed';
  if (!row.members.length || !(row.power.power > 0 && row.power.share >= 0.6))
    return 'concentration unproven';
  if (!Number.isFinite(row.opposition)) return 'opposition unknown';
  if (brief.held.includes(row.axis)) return 'objective believed held';
  if (choice.selected === 'next') return 'follow-on attack';
  return null;
}
function episode(brief) {
  if (skipped(brief)) return null;
  const choice = brief.courseChoice;
  const row = chosenRow(brief);
  return {
    side: brief.side,
    axis: row.axis,
    at: choice.at,
    power: row.power.power,
    opposition: row.opposition
  };
}

function outcomes(episodes, events, end) {
  const seen = new Set();
  const rows = [];
  for (const e of [...episodes].sort((a, b) => a.at - b.at)) {
    const key = e.side + '/' + e.axis;
    if (seen.has(key) || e.at > end) continue;
    const history = events.filter(c => c.id === e.axis && c.t <= end);
    // Already controlled in World, even if HQ hasn't heard yet. The evaluator
    // may remove it from the sample but this never feeds back into the game.
    if (history.filter(c => c.t < e.at).at(-1)?.owner === e.side) continue;
    seen.add(key);
    const got = history.find(c => c.owner === e.side && c.t >= e.at && c.t <= e.at + 120);
    const lost = got && history.find(c => c.t > got.t && c.t <= got.t + 60 && c.owner !== e.side);
    rows.push({
      ...e,
      captured: got ? true : end >= e.at + 120 ? false : null,
      retained: !got ? null : lost ? false : end >= got.t + 60 ? true : null
    });
  }
  return rows;
}

// Descriptive rates only. A hold is conditional on first capturing the point.
// Censored windows and unchosen candidates do not become losses.
function summarize(rows) {
  const bins = new Map();
  for (const row of rows) {
    const key = [Math.floor(row.power / 8), Math.ceil(row.opposition)].join('/');
    if (!bins.has(key)) {
      bins.set(key, {
        powerBand: Math.floor(row.power / 8) * 8,
        oppositionCeiling: Math.ceil(row.opposition),
        rows: []
      });
    }
    bins.get(key).rows.push(row);
  }
  function rate(batch, field) {
    const full = batch.filter(r => r[field] != null);
    const successes = full.filter(r => r[field]).length;
    return {
      successes,
      observed: full.length,
      censored: batch.length - full.length,
      fraction: full.length ? successes / full.length : null
    };
  }
  return [...bins.values()].map(({ powerBand, oppositionCeiling, rows }) => ({
    powerBand,
    oppositionCeiling,
    capture: rate(rows, 'captured'),
    retention: rate(
      rows.filter(r => r.captured),
      'retained'
    )
  }));
}
// Offline only. An entire development battle stays on one side of the split.
// Count at most one eligible sample per battle in each matching group.
// A review can compare predicted values with separate observed outcomes.
// Never install these estimates as gameplay weights.
function estimate(batches, target, minimum) {
  if (!Number.isSafeInteger(minimum) || minimum < 2) throw Error('Need an independent battle minimum');
  function key(b) {
    if (!b.scenario || !Number.isSafeInteger(b.seed)) throw Error('Missing battle identity');
    return JSON.stringify([b.scenario, b.seed]);
  }
  function band(row) {
    if (
      !(Number.isFinite(row.power) && row.power > 0 && Number.isFinite(row.opposition) && row.opposition >= 0)
    )
      throw Error('Missing reported evidence');
    return [Math.floor(row.power / 8), Math.ceil(row.opposition)].join('/');
  }
  const seen = new Set([key(target)]);
  const samples = [];
  const group = band(target);
  for (const batch of batches) {
    const id = key(batch);
    if (seen.has(id)) throw Error('Repeated or overlapping development battle');
    seen.add(id);
    if (batch.scenario !== target.scenario) continue;
    const first = batch.rows.find(row => band(row) === group);
    if (first) samples.push(first);
  }
  const stats = summarize(samples)[0];
  const read = metric => {
    const row = stats?.[metric];
    const n = row?.observed || 0;
    // Refuse partial groups to avoid conditioning on a result arriving early.
    const probability = n >= minimum && !row.censored ? (row.successes + 1) / (n + 2) : null;
    return { n, censored: row?.censored || 0, probability };
  };
  return { capture: read('capture'), retentionGivenCapture: read('retention') };
}
module.exports = { episode, skipped, outcomes, summarize, estimate };
