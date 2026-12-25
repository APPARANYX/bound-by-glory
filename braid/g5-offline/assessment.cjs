'use strict';
// One already proposed passage. Never choose a focus or generate tasks.
// Input rows are upstream deduplicated reports, including the complete
// corridor comparison. Their source clock is the oldest contributing fact.
const dependencies = [
  'strongpointOps',
  'axisLedger',
  'defendObserve',
  'pullBackObserve',
  'reliefReady',
  'caArmor',
  'caMovingCover',
  'caHedge',
  'caStreet',
  'terrainIntel',
  'routeCover',
  'axisScorer'
];
const amount = n => Number.isFinite(n) && n >= 0;
const id = s => typeof s === 'string' && s.trim().length > 0;
function constrain(flags, plan, p) {
  if (!dependencies.every(k => flags?.[k] === true)) return plan;
  // G4 owns protection. Only proposed assaults at a reported site enter here.
  if (!plan.tasks.some(t => t.effect === 'seize')) return plan;
  const {
    now,
    side,
    focus,
    epoch,
    site,
    effect,
    mobility,
    approach,
    defender,
    ground,
    force,
    around,
    through,
    screen
  } = p;
  const evidence = [];
  const end = (kind, reason, extra = {}) => ({
    ...plan,
    procedureLegal: plan.procedureLegal === true && ['bypass', 'contain', 'candidate'].includes(kind),
    g5: { kind, reason, evidence, ...extra }
  });
  const stop = reason => end('observe', reason);
  function fresh(r, age = 30) {
    if (
      !r ||
      !id(r.source) ||
      r.side !== side ||
      r.site !== site ||
      r.epoch !== epoch ||
      r.axis !== focus ||
      r.effect !== effect ||
      r.conflict !== false ||
      !amount(r.observedAt) ||
      !amount(r.receivedAt) ||
      r.observedAt > r.receivedAt ||
      r.receivedAt > now ||
      now - r.observedAt > age
    )
      return false;
    evidence.push([r.source, now - r.observedAt]);
    return true;
  }
  if (
    ![side, site, effect, focus, approach].every(id) ||
    !['foot', 'armor'].includes(mobility) ||
    !amount(now) ||
    !Number.isSafeInteger(epoch) ||
    epoch < 0 ||
    plan.procedureLegal !== true ||
    plan.axis !== focus ||
    !id(plan.key) ||
    !id(ground?.throughKey) ||
    through?.key !== ground.throughKey ||
    plan.tasks.some(t => t.effect === 'seize' && t.axis !== focus)
  )
    return stop('scope or prior veto');
  if (
    !fresh(force) ||
    force.plan !== plan.key ||
    force.culminated !== false ||
    force.distress !== false ||
    force.reserveUsed !== false ||
    force.singleFocus !== true ||
    force.passed !== false ||
    !amount(force.main) ||
    !amount(force.eligible) ||
    force.eligible === 0 ||
    force.main > force.eligible ||
    force.main / force.eligible < 0.6
  )
    return stop('release or consolidate');
  if (
    !fresh(ground) ||
    ground.fortified !== true ||
    !fresh(defender, 15) ||
    defender.present !== true ||
    !['strong', 'moderate'].includes(defender.strength)
  )
    return stop('unknown defense');
  if (
    !amount(force.lossLimit) ||
    !amount(force.deadline) ||
    !Array.isArray(around) ||
    around.length > 3 ||
    ground.complete !== true ||
    ground.alternatives !== around.length ||
    around.some(r => r?.key === ground.throughKey)
  )
    return stop('incomplete graph');
  const seen = new Set();
  const facts = [];
  function route(r) {
    if (!fresh(r) || !id(r.key) || seen.has(r.key) || r.mobility !== mobility) return 'unknown';
    seen.add(r.key);
    facts.push({ key: r.key, access: r.access, loss: r.loss, seconds: r.seconds, exposure: r.exposure });
    if (r.access === 'blocked') return 'closed';
    if (r.access !== 'reported-passable' || !amount(r.loss) || !amount(r.seconds) || !amount(r.exposure))
      return 'unknown';
    return r.loss <= force.lossLimit && r.seconds <= force.deadline ? 'viable' : 'over budget';
  }
  const choices = around.map(r => route(r));
  if (choices.includes('unknown')) return stop('unresolved alternative');
  const clear = around.filter((r, i) => choices[i] === 'viable' && r.threat === 'clear');
  const match = r => r.key === approach && r.loss === plan.loss && r.seconds === plan.seconds;
  const trace = {
    site,
    effect,
    focus,
    main: force.main,
    eligible: force.eligible,
    reserveUsed: false,
    lossLimit: force.lossLimit,
    deadline: force.deadline,
    facts
  };
  if (clear.length)
    return clear.some(match) && force.screens === 0
      ? end('bypass', 'independent access', trace)
      : stop('prefer unscreened bypass');
  if (choices.includes('viable')) {
    const r = around.find((r, i) => choices[i] === 'viable' && match(r));
    if (
      !r ||
      r.threat !== 'interdict' ||
      !fresh(screen) ||
      screen.route !== approach ||
      !id(screen.unit) ||
      !id(screen.sector) ||
      screen.partner !== focus ||
      screen.safe !== true ||
      screen.accepted !== true ||
      screen.freeLine !== true ||
      screen.reserve !== false ||
      screen.protected !== false ||
      screen.distress !== false ||
      force.screens !== 1 ||
      !amount(screen.firstIssued) ||
      screen.firstIssued > now ||
      screen.released !== false ||
      screen.initialUnit !== screen.unit
    )
      return stop('no safe single screen');
    const watchers = plan.tasks.filter(t => t.effect === 'observe');
    const expiresAt = screen.firstIssued + 60;
    if (
      watchers.length !== 1 ||
      watchers[0].key !== screen.unit ||
      watchers[0].axis !== focus ||
      plan.tasks.filter(t => t.key === screen.unit).length !== 1 ||
      now >= expiresAt ||
      now + r.seconds > expiresAt
    )
      return stop('release screen');
    return end('contain', 'protect passage', {
      ...trace,
      expiresAt,
      unit: screen.unit,
      sector: screen.sector,
      partner: focus
    });
  }
  if (
    force.screens !== 0 ||
    plan.course !== 'hold' ||
    route(through) !== 'viable' ||
    !match(through) ||
    through.required !== true ||
    through.combinedReady !== true ||
    through.handover !== true ||
    through.profileApplicable !== true ||
    through.localConsent !== true
  )
    return stop('no supported decisive passage');
  return end('candidate', 'sole feasible effect, still subject to G4', trace);
}
module.exports = { constrain, dependencies: Object.freeze(dependencies) };
if (require.main === module) {
  const assert = require('node:assert/strict');
  const on = Object.fromEntries(dependencies.map(k => [k, true]));
  const report = (source, fields) => ({
    side: 'blue',
    site: 'S',
    epoch: 2,
    axis: 'A',
    effect: 'pass',
    source,
    observedAt: 99,
    receivedAt: 100,
    conflict: false,
    ...fields
  });
  const road = key =>
    report(key, {
      key,
      mobility: 'foot',
      access: 'reported-passable',
      loss: 1,
      seconds: 20,
      exposure: 4,
      threat: 'clear'
    });
  function fixture(threat = false) {
    const plan = {
      key: 'p',
      course: 'hold',
      axis: 'A',
      procedureLegal: true,
      loss: 1,
      seconds: 20,
      tasks: [
        { key: 'm', axis: 'A', effect: 'seize' },
        { key: 's', axis: 'A', effect: threat ? 'observe' : 'hold' }
      ]
    };
    const p = {
      now: 100,
      side: 'blue',
      focus: 'A',
      epoch: 2,
      site: 'S',
      effect: 'pass',
      mobility: 'foot',
      approach: 'B',
      ground: report('map', { fortified: true, throughKey: 'T', complete: true, alternatives: 1 }),
      defender: report('eyes', { present: true, strength: 'strong' }),
      force: report('ledger', {
        plan: 'p',
        culminated: false,
        distress: false,
        reserveUsed: false,
        singleFocus: true,
        passed: false,
        main: 6,
        eligible: 10,
        lossLimit: 3,
        deadline: 60,
        screens: Number(threat)
      }),
      around: [{ ...road('B'), threat: threat ? 'interdict' : 'clear' }],
      through: {
        ...road('T'),
        required: true,
        combinedReady: true,
        handover: true,
        profileApplicable: true,
        localConsent: true,
        loss: 2
      },
      screen: report('screen', {
        route: 'B',
        unit: 's',
        initialUnit: 's',
        sector: 'west',
        partner: 'A',
        safe: true,
        accepted: true,
        freeLine: true,
        reserve: false,
        protected: false,
        distress: false,
        firstIssued: 100,
        released: false
      })
    };
    return { plan, p };
  }
  const run = ({ plan, p }) => constrain(on, plan, p);
  const trap = new Proxy(
    {},
    {
      get() {
        throw Error('off read');
      }
    }
  );
  for (const k of dependencies)
    for (const v of [false, undefined]) assert.equal(constrain({ ...on, [k]: v }, trap, trap), trap);
  assert.equal(constrain(undefined, trap, trap), trap);
  for (let i = 0; i < 10; i++) {
    const c = fixture(i >= 5);
    c.p.around[0].seconds = c.plan.seconds = 15 + i * 2;
    const before = structuredClone(c),
      a = run(c);
    assert.equal(a.g5.kind, i >= 5 ? 'contain' : 'bypass');
    assert.equal(a.procedureLegal, true);
    assert.deepEqual(run(c), a);
    assert.deepEqual(c, before);
    for (const field of ['enemy', 'terrain', 'own'])
      assert.deepEqual(run({ ...c, p: { ...c.p, [field]: trap } }), a);
    c.p.approach = 'T';
    c.plan.loss = 2;
    assert.equal(run(c).procedureLegal, false);
  }
  const sole = () => {
    const c = fixture();
    c.p.around[0].access = 'blocked';
    c.p.approach = 'T';
    c.plan.loss = 2;
    return c;
  };
  const a = run(sole());
  assert.equal(a.g5.kind, 'candidate');
  assert.equal(a.g5.facts.length, 2);
  const faults = [
    c => (c.plan.procedureLegal = false),
    c => (c.plan.tasks[0].axis = 'Z'),
    c => (c.p.defender.strength = 'unknown'),
    c => (c.p.defender.observedAt = 84),
    c => (c.p.ground.conflict = true),
    c => (c.p.force.epoch = 1),
    c => (c.p.force.culminated = true),
    c => (c.p.force.main = 5),
    c => (c.p.force.reserveUsed = true),
    c => (c.p.force.passed = true),
    c => (c.p.force.distress = true),
    c => (c.p.around[0].mobility = 'armor'),
    c => (c.p.around[0].access = 'unknown'),
    c => (c.p.around[0].receivedAt = 101),
    c => (c.p.force.lossLimit = 0),
    c => (c.p.force.deadline = 19)
  ];
  for (const change of faults)
    for (const c of [sole(), fixture(true)]) {
      change(c);
      assert.equal(run(c).procedureLegal, false, String(change));
    }
  for (const k of ['combinedReady', 'required', 'handover', 'profileApplicable', 'localConsent']) {
    const c = sole();
    delete c.p.through[k];
    assert.equal(run(c).procedureLegal, false);
  }
  for (const change of [
    p => (p.screen.reserve = true),
    p => (p.screen.distress = true),
    p => (p.screen.firstIssued = 40),
    p => (p.screen.accepted = false),
    p => (p.screen.released = true),
    p => (p.screen.initialUnit = 'other'),
    p => (p.force.screens = 2),
    p => (p.around[0].threat = 'unknown')
  ]) {
    const c = fixture(true);
    change(c.p);
    assert.equal(run(c).procedureLegal, false);
  }
  const c = fixture(true);
  c.p.screen.firstIssued = 80;
  assert.equal(run(c).g5.expiresAt, 140);
  console.log(
    '5 bypass + 5 contain, 10 direct vetoes, 1 evidenced candidate, 45 fault vetoes, 30 hidden swaps, 25 off checks'
  );
}
