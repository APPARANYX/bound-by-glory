'use strict';
// Synthetic local-owner observations only. Never call from planning.
// Each positive continuity field attests the interval since the previous
// event. Missing telemetry is a failed proof. No time-driven transitions.
const graphs = {
  flank: ['flank', 'effect'],
  building: [
    'flank',
    'corner',
    'blindSide',
    'entry',
    'rooms',
    'frontageClear',
    'armorAccept',
    'advance',
    'effect'
  ],
  gap: ['gapVerified', 'flank', 'cross', 'regroup', 'effect'],
  prong: ['friendlyClear', 'prongAccepted', 'changeConfirmed', 'gapVerified', 'cross', 'regroup', 'effect'],
  satchel: [
    'friendlyClear',
    'engineerAccepted',
    'placed',
    'withdrawn',
    'changeConfirmed',
    'gapVerified',
    'cross',
    'regroup',
    'effect'
  ]
};
function phases(kind) {
  return ['paired', 'screen', 'overwatch', 'suppressed', ...graphs[kind], 'security', 'handover'];
}
const named = x => typeof x === 'string' && x.trim().length > 0;
const time = x => Number.isFinite(x) && x >= 0;
const { constrain, dependencies } = require('./assessment.cjs');
function replay({ flags, plan, picture }, scope, events) {
  const proposal = constrain(flags, plan, picture);
  const { kind, side, site, epoch, frontage, attempt, mobility, profile, now, start } = scope;
  const fail = (reason, index) => ({ complete: false, occupied: false, reason, index });
  if (
    proposal?.procedureLegal !== true ||
    proposal.g5?.kind !== 'candidate' ||
    proposal.g5.site !== site ||
    picture.now !== start ||
    picture.side !== side ||
    picture.epoch !== epoch ||
    picture.mobility !== mobility ||
    picture.effect !== scope.effect ||
    ['frontage', 'attempt', 'kind', 'profile'].some(k => picture.through[k] !== scope[k]) ||
    proposal.g5.focus !== scope.axis ||
    !Object.hasOwn(graphs, kind) ||
    ![side, site, scope.axis, frontage, attempt, profile].every(named) ||
    !Number.isSafeInteger(epoch) ||
    epoch < 0 ||
    !time(now) ||
    !time(start) ||
    start > now ||
    !['foot', 'armor'].includes(mobility) ||
    (['building', 'prong'].includes(kind) && mobility !== 'armor') ||
    !Array.isArray(events)
  )
    return fail('scope', 0);
  const expected = phases(kind);
  let last = start,
    clearance,
    supported = false,
    screened = false;
  const sources = new Set();
  for (const [i, e] of events.entries()) {
    const step = expected[i];
    if (!step || !e || e.phase !== step) return fail('interrupted or out of sequence', i);
    if (
      !named(e.source) ||
      sources.has(e.source) ||
      !time(e.observedAt) ||
      !time(e.receivedAt) ||
      e.observedAt < last ||
      (i > 0 && e.observedAt === last) ||
      e.observedAt > e.receivedAt ||
      e.receivedAt > now ||
      now - e.observedAt > 30 ||
      ['side', 'axis', 'site', 'epoch', 'kind', 'frontage', 'attempt', 'mobility', 'profile'].some(
        k => e[k] !== scope[k]
      )
    )
      return fail('wrong or stale evidence', i);
    sources.add(e.source);
    last = e.observedAt;
    if (
      e.consent !== true ||
      e.abort !== false ||
      e.newThreat !== false ||
      e.profileLegal !== true ||
      e.dangerClear !== true ||
      (screened && e.screenIntact !== true) ||
      (supported && (e.sustained !== true || e.covering !== true))
    )
      return fail('local veto or lost protection', i);
    if (step === 'screen') screened = true;
    if (step === 'suppressed') supported = true;
    if (step === 'effect') supported = false;
    if (kind === 'building') {
      if (i < expected.indexOf('advance') && e.tankWaiting !== true) return fail('early exposure', i);
      if (step === 'frontageClear') clearance = e;
      if (step === 'armorAccept' || step === 'advance') {
        if (
          e.clearSource !== clearance.source ||
          clearance.receivedAt > e.observedAt ||
          e.observedAt - clearance.observedAt > 15
        )
          return fail('unconfirmed clearance', i);
      }
    }
    if (
      (step === 'prongAccepted' && e.prongs !== true) ||
      (step === 'engineerAccepted' && e.charge !== true) ||
      (step === 'changeConfirmed' && e.observedChange !== true) ||
      (step === 'gapVerified' && e.passableFor !== mobility) ||
      (step === 'security' && e.residualUnknown !== false) ||
      (step === 'handover' && e.holdingCapacity !== true)
    )
      return fail('missing capability or effect', i);
    if (i && events[i - 1].receivedAt > e.observedAt) return fail('preceding report still in transit', i);
  }
  if (events.length !== expected.length) return fail('incomplete', events.length);
  return { complete: true, occupied: true, attempt, elapsed: last - start };
}
module.exports = { replay };
if (require.main === module) {
  const assert = require('node:assert/strict');

  const flags = Object.fromEntries(dependencies.map(k => [k, true]));
  const base = {
    side: 'blue',
    site: 'mill',
    axis: 'A',
    epoch: 1,
    effect: 'pass',
    observedAt: 98,
    receivedAt: 99,
    conflict: false
  };
  const plan = {
    key: 'p',
    axis: 'A',
    course: 'hold',
    tasks: [{ key: 'a', axis: 'A', effect: 'seize' }],
    loss: 2,
    seconds: 30,
    procedureLegal: true
  };
  // Independent expected traces, including the two possible equipment profiles.
  const cases = {
    flank: 'flank',
    building: 'flank corner blindSide entry rooms frontageClear armorAccept advance',
    gap: 'gapVerified flank cross regroup',
    prong: 'friendlyClear prongAccepted changeConfirmed gapVerified cross regroup',
    satchel: 'friendlyClear engineerAccepted placed withdrawn changeConfirmed gapVerified cross regroup'
  };
  let faults = 0;
  for (const [kind, middle] of Object.entries(cases)) {
    const mobility = ['building', 'prong'].includes(kind) ? 'armor' : 'foot';
    const p = {
      ...base,
      focus: 'A',
      approach: 'T',
      mobility,
      now: 100,
      around: [],
      force: {
        ...base,
        source: 'f',
        plan: 'p',
        culminated: false,
        distress: false,
        reserveUsed: false,
        singleFocus: true,
        passed: false,
        main: 7,
        eligible: 10,
        screens: 0,
        lossLimit: 3,
        deadline: 45
      },
      defender: { ...base, source: 'd', present: true, strength: 'strong' },
      ground: { ...base, source: 'g', fortified: true, throughKey: 'T', complete: true, alternatives: 0 },
      through: {
        ...base,
        source: 't',
        key: 'T',
        mobility,
        access: 'reported-passable',
        exposure: 3,
        loss: 2,
        seconds: 30,
        required: true,
        combinedReady: true,
        handover: true,
        profileApplicable: true,
        localConsent: true
      }
    };
    Object.assign(p.through, { kind, frontage: 'north', attempt: 'first', profile: 'fixture-' + kind });
    const proposal = { flags, plan, picture: p };
    const scope = {
      ...base,
      kind,
      frontage: 'north',
      attempt: 'first',
      mobility,
      profile: 'fixture-' + kind,
      start: 100,
      now: 125
    };
    const sequence = ('paired screen overwatch suppressed ' + middle + ' effect security handover').split(
      ' '
    );
    const events = sequence.map((phase, i) => ({
      ...scope,
      phase,
      source: phase,
      observedAt: 101 + i,
      receivedAt: 101 + i,
      consent: true,
      abort: false,
      newThreat: false,
      profileLegal: true,
      dangerClear: true,
      screenIntact: true,
      sustained: true,
      covering: true,
      tankWaiting: i < sequence.indexOf('advance'),
      clearSource: 'frontageClear',
      prongs: true,
      charge: true,
      observedChange: true,
      passableFor: mobility,
      residualUnknown: false,
      holdingCapacity: true
    }));
    const check = xs => replay(proposal, scope, xs);
    const reject = xs => {
      assert.equal(check(xs).complete, false, kind);
      assert.equal(check(xs).occupied, false);
      faults++;
    };
    assert.equal(check(events).occupied, true);
    for (const [field, value] of Object.entries({
      epoch: 2,
      side: 'red',
      frontage: 'east',
      attempt: 'other',
      profile: 'other'
    })) {
      assert.equal(
        replay(
          proposal,
          { ...scope, [field]: value },
          events.map(e => ({ ...e, [field]: value }))
        ).reason,
        'scope'
      );
    }
    assert.deepEqual(check(events), check(structuredClone(events)));
    assert.equal(
      replay({ ...proposal, plan: { ...plan, procedureLegal: false } }, scope, events).complete,
      false
    );
    for (let i = 0; i < events.length; i++) {
      reject(events.filter((_, j) => j !== i));
      reject(events.with(i, { ...events[i], abort: true }));
      reject(events.with(i, { ...events[i], consent: false }));
      if (i)
        reject(
          events
            .with(i, { ...events[i], phase: events[i - 1].phase })
            .with(i - 1, { ...events[i - 1], phase: events[i].phase })
        );
    }
    function mutate(phase, patch) {
      const i = sequence.indexOf(phase);
      assert.ok(i >= 0);
      reject(events.with(i, { ...events[i], ...patch }));
    }
    mutate('effect', { sustained: false });
    mutate('security', { residualUnknown: true });
    mutate('handover', { holdingCapacity: false });
    mutate('effect', { newThreat: true });
    mutate('effect', { screenIntact: false });
    mutate('effect', { covering: false });
    if (kind === 'building') {
      mutate('corner', { tankWaiting: false });
      mutate('blindSide', { frontage: 'south' });
      mutate('frontageClear', { attempt: 'prior' });
      mutate('frontageClear', { receivedAt: 124 });
      mutate('advance', { clearSource: 'other' });
      const late = events.map(e =>
        e.observedAt > events[sequence.indexOf('frontageClear')].observedAt
          ? { ...e, observedAt: e.observedAt + 15, receivedAt: e.receivedAt + 15 }
          : e
      );
      assert.equal(replay(proposal, { ...scope, now: 130 }, late).reason, 'unconfirmed clearance');
    }
    if (sequence.includes('gapVerified')) mutate('gapVerified', { passableFor: 'truck' });
    if (sequence.includes('changeConfirmed')) {
      mutate('changeConfirmed', { observedChange: false });
      mutate('friendlyClear', { dangerClear: false });
    }
    if (kind === 'satchel') mutate('engineerAccepted', { charge: false });
    if (kind === 'prong') mutate('prongAccepted', { prongs: false });
  }
  console.log(
    '5 supported traces, ' +
      faults +
      ' rejected mutations, stale clearance rejected, 5 prior vetoes retained, 25 mismatched histories rejected'
  );
}
