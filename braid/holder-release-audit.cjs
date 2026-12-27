'use strict';

// Test-only observer. No runtime/force imports, state mutation, verdict or
// threshold override. Read actual world state only in this external audit.
function createHolderReleaseAudit() {
  const rows = new Map();
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const key = (force, helper, issue) => [force, helper, issue].join('/');
  function center(rt, j) {
    const men = (rt.children[j] || []).filter(k => rt.i.alive[k]);
    if (!rt.i.alive[j] || !men.length) return null;
    return {
      x: men.reduce((s, k) => s + rt.f.x[k], 0) / men.length,
      z: men.reduce((s, k) => s + rt.f.z[k], 0) / men.length
    };
  }
  function capture(rt, force, helper, mission) {
    const release = mission?.holderRelease;
    if (!release) return;
    const id = key(force, helper, release.at);
    if (rows.has(id)) return rows.get(id);
    const target = (rt.children[force] || []).find(j => rt.ext[j] === mission.reaction.partner);
    const side = rt.i.side[force] === 0 ? 'us' : 'ge';
    const objectives = release.objectives.map(o => {
      const actual = rt.objectives.get(o.id)?.owner ?? null;
      return {
        ...o,
        initialOwner: actual,
        ownerChanges: [],
        wasLost: false,
        recaptured: false,
        lastOwner: actual
      };
    });
    const row = {
      key: id,
      force: rt.ext[force],
      helper: rt.ext[helper],
      target: rt.ext[target],
      forceId: force,
      helperId: helper,
      targetId: target,
      side,
      ...release,
      objectives,
      area: { x: mission.x, z: mission.z, r: mission.r },
      until: mission.until,
      directives: 0,
      firstDirective: null,
      lastDirective: null,
      uncoveredSeconds: 0,
      uncoveredWithinMissionSeconds: 0,
      backfill: [],
      physicalCoPresenceAt: null,
      jointReceipt: null,
      statuses: [],
      commitmentEndedAt: null,
      lastAt: rt.t,
      coveredAtLastSample: true
    };
    rows.set(id, row);
    return row;
  }
  function directive(rt, force, helper, data) {
    const m = rt.plans[force]?.g2?.[helper];
    if (!m?.holderRelease || data.reactionKind !== 'helper' || data.reactionAt !== m.holderRelease.at) return;
    const row = capture(rt, force, helper, m);
    row.directives++;
    row.firstDirective ??= rt.t;
    row.lastDirective = rt.t;
  }
  function sample(rt) {
    for (const [force, p] of rt.plans.entries()) {
      for (const [j, m] of Object.entries(p?.g2 || {})) if (m.holderRelease) capture(rt, force, +j, m);
    }
    for (const row of rows.values()) {
      const p = rt.plans[row.forceId],
        m = p?.g2?.[row.helperId],
        target = p?.g2?.[row.targetId];
      const elapsed = Math.max(0, rt.t - row.lastAt);
      // Integrate intervals using the prior sample's coverage. Sample at
      // the simulation tick; the uncertainty is one tick per transition.
      if (!row.coveredAtLastSample) {
        row.uncoveredSeconds += elapsed;
        row.uncoveredWithinMissionSeconds += Math.max(0, Math.min(rt.t, row.until) - row.lastAt);
      }
      row.lastAt = rt.t;
      const covering = (rt.children[row.forceId] || []).filter(j => {
        const pt = center(rt, j);
        return pt && dist(pt, row.ground) <= row.ground.r;
      });
      row.coveredAtLastSample = covering.length > 0;
      if (!covering.includes(row.helperId)) {
        for (const j of covering)
          if (!row.backfill.some(x => x.squad === rt.ext[j]))
            row.backfill.push({ squad: rt.ext[j], firstAt: rt.t });
      }
      for (const o of row.objectives) {
        const now = rt.objectives.get(o.id)?.owner ?? null;
        if (now !== o.lastOwner) {
          o.ownerChanges.push({ at: rt.t, from: o.lastOwner, to: now });
          if (o.lastOwner === row.side && now !== row.side) o.wasLost = true;
          if (o.wasLost && now === row.side) o.recaptured = true;
          o.lastOwner = now;
        }
      }
      if (rt.t <= row.until) {
        const a = center(rt, row.helperId),
          b = center(rt, row.targetId);
        if (a && b && dist(a, row.area) <= row.area.r && dist(b, row.area) <= row.area.r)
          row.physicalCoPresenceAt ??= rt.t;
      }
      const receipt = target?.jointReceipt;
      if (
        receipt?.issue === row.at &&
        receipt.helper?.squad === row.helper &&
        receipt.target?.squad === row.target
      )
        row.jointReceipt ??= structuredClone(receipt);
      if (m?.holderRelease?.at === row.at) {
        const status = m.reaction?.status || m.reaction?.kind;
        if (status && row.statuses.at(-1)?.status !== status) row.statuses.push({ at: rt.t, status });
      } else row.commitmentEndedAt ??= rt.t;
    }
  }
  function results() {
    return [...rows.values()].map(row => ({
      ...row,
      uncoveredSeconds: +row.uncoveredSeconds.toFixed(2),
      uncoveredWithinMissionSeconds: +row.uncoveredWithinMissionSeconds.toFixed(2),
      objectives: row.objectives.map(o => ({
        ...o,
        outcome: o.recaptured
          ? 'recaptured'
          : o.wasLost
            ? 'lost'
            : o.initialOwner === row.side && o.lastOwner === row.side
              ? 'retained'
              : 'not initially held / no loss'
      }))
    }));
  }
  return { capture, directive, sample, results };
}
module.exports = { createHolderReleaseAudit };
