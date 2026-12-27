(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidTerrainIntel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* Read-only G3 assessment. One scoped approach from the issued brief and the
   * received terrain reports for it. A traversal covers the whole approach,
   * including both endpoints. A closure may be anywhere along it. Reports
   * carry original source and observation IDs through every relay. Supply
   * the last unresolved closure even after it ages out. No world or orders. */
  const AGE = 30;
  const fields = ['side', 'axis', 'approach', 'direction', 'mobility'];
  const valid = x => typeof x === 'string' && x.trim().length > 0;
  const seconds = n => (Number.isFinite(n) && n >= 0 ? n : null);
  // A reference point is provenance, not a second opinion: two soldiers can prove the same crossing against
  // different observed threats. Compare only the facts the assessment actually reports.
  const sameFacts = (a, b) =>
    a.cover === b.cover && a.exposedSeconds === b.exposedSeconds && a.travelSeconds === b.travelSeconds;

  // Independent trips can supply their own fresh reference. Relays of one
  // observation must never extend its clock. Break time ties by the point,
  // independent of delivery order.
  function preferPoint(a, b, relay) {
    if (a.observedAt !== b.observedAt)
      return relay ? a.observedAt < b.observedAt : a.observedAt > b.observedAt;
    return a.x < b.x || (a.x === b.x && a.z < b.z);
  }

  function assess(options, now, scope, reports) {
    return explain(options, now, scope, reports)?.assessment;
  }

  // Diagnostics are caller-local. Never inspect the payload before delivery.
  function explain(options, now, scope, reports) {
    if (options?.terrainIntel !== true) return undefined;
    const unknown = {
      access: 'unknown',
      cover: null,
      exposedSeconds: null,
      travelSeconds: null,
      observedAt: null
    };
    const evidence = [];
    const result = (reason, assessment = unknown) => ({ assessment, reason, evidence });
    if (
      seconds(now) === null ||
      !fields.every(k => valid(scope?.[k])) ||
      !['foot', 'truck', 'armor'].includes(scope.mobility)
    )
      return result('invalid-scope');

    const foot = options.footExposure === true && scope.mobility === 'foot';
    const seen = new Map();
    let conflict = false;
    for (const r of Array.isArray(reports) ? reports : []) {
      if (seconds(r?.receivedAt) === null || r.receivedAt > now) {
        evidence.push({ reading: 'undelivered' });
        continue;
      }
      if (!fields.slice(0, 4).every(k => r[k] === scope[k])) continue;
      if (r.mobility !== scope.mobility) {
        evidence.push({ reading: 'wrong-class' });
        continue;
      }
      if (
        !valid(r.source) ||
        !valid(r.observation) ||
        seconds(r.observedAt) === null ||
        r.observedAt > r.receivedAt
      ) {
        evidence.push({ reading: 'invalid-source' });
        continue;
      }
      const blocked = r.kind === 'blocked';
      const complete = r.kind === 'traversed' && r.complete === true;
      const travel = complete ? seconds(r.travelSeconds) : null;
      const exposure = complete ? seconds(r.exposedSeconds) : null;
      const facts = {
        cover: complete && ['none', 'partial', 'continuous'].includes(r.cover) ? r.cover : null,
        exposedSeconds: travel !== null && exposure > travel ? null : exposure,
        travelSeconds: travel
      };
      // A recent arrival cannot refresh old shelter evidence. Keep the
      // passage and travel clock even when the reference is unknown.
      if (foot && complete) {
        const ref = r.reference;
        if (
          !Number.isFinite(ref?.x) ||
          !Number.isFinite(ref.z) ||
          seconds(ref.observedAt) === null ||
          ref.observedAt > r.observedAt ||
          travel === null ||
          travel <= 0 ||
          Math.round((r.observedAt - ref.observedAt) * 1e6) < Math.round(travel * 1e6) ||
          !facts.cover ||
          facts.exposedSeconds === null ||
          (facts.cover === 'continuous' && exposure !== 0) ||
          (facts.cover === 'none' && exposure !== travel) ||
          (facts.cover === 'partial' && !(exposure > 0 && exposure < travel))
        ) {
          facts.cover = null;
          facts.exposedSeconds = null;
        } else {
          facts.reference = { x: ref.x, z: ref.z, observedAt: ref.observedAt };
        }
      }
      const key = JSON.stringify([r.source, r.observation]);
      const reading = blocked ? 'closure' : complete ? 'complete' : 'incomplete';
      const age = now - r.observedAt;
      const row = {
        source: r.source,
        observation: r.observation,
        observedAt: r.observedAt,
        receivedAt: r.receivedAt,
        age,
        expiresAt: r.observedAt + AGE,
        expired: age > AGE,
        reading,
        facts
      };
      const prior = seen.get(key);
      if (prior) {
        if (
          prior.observedAt !== row.observedAt ||
          prior.reading !== reading ||
          !sameFacts(prior.facts, facts)
        )
          conflict = true;
        // Deduplicate before ageing, so a later copy cannot refresh shelter.
        if (
          facts.reference &&
          prior.facts.reference &&
          preferPoint(facts.reference, prior.facts.reference, true)
        )
          prior.facts = facts;
        prior.receivedAt = Math.min(row.receivedAt, prior.receivedAt);
      } else {
        seen.set(key, row);
        evidence.push(row);
      }
    }
    let latest = null;
    let disputed = false;
    for (const row of seen.values()) {
      const ref = row.facts.reference;
      if (ref && now - ref.observedAt > AGE)
        row.facts = { cover: null, exposedSeconds: null, travelSeconds: row.facts.travelSeconds };
      if (row.reading === 'incomplete') continue;
      if (!latest || row.observedAt > latest.observedAt) {
        latest = row;
        disputed = false;
      } else if (row.observedAt === latest.observedAt) {
        const a = row.facts,
          b = latest.facts;
        if (row.reading !== latest.reading || a.travelSeconds !== b.travelSeconds) disputed = true;
        else if (foot && (!a.reference || !b.reference)) {
          // Missing shelter is no vote on another observer's measurement.
          if (a.reference) latest = row;
        } else if (!sameFacts(a, b)) disputed = true;
        else if (a.reference && preferPoint(a.reference, b.reference, false)) latest = row;
      }
    }
    if (conflict) return result('contradiction');
    if (!latest) return result('no-proof');
    if (disputed) return result('contradiction');
    if (latest.expired) return result('expired');
    const observedAt = latest.observedAt;
    if (latest.reading === 'closure') return result('closure', { ...unknown, access: 'blocked', observedAt });
    return result('complete', { ...latest.facts, access: 'reported-passable', observedAt });
  }
  return Object.freeze({ assess, explain });
});
