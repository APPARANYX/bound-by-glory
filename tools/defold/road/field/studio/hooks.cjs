// Build-time additions to the campaign instance only. The live game keeps its own world.
// Fail on upstream drift rather than shipping a game that silently loads a Lab map.
module.exports = function withMissions(source) {
  function replace(needle, replacement) {
    const start = source.indexOf(needle);
    if (start < 0 || source.indexOf(needle, start + 1) >= 0)
      throw new Error('Expected one BRAID integration point at ' + needle);
    source = source.replace(needle, () => replacement);
  }

  replace('var country =', 'var country = opts.missionMap ? opts.missionMap :');
  replace(
    'watercourse: country && country.watercourse,',
    'coast: country && country.coast, watercourse: country && country.watercourse,'
  );
  // Each HQ takes the mean of the authored squad markers. Fit all writers
  // (squad, assembly, soldier, safe position) from the same deployment.
  replace(
    'startLine[side] = { x: size / 2,',
    'startLine[side] = { x: opts.missionMap ? sp.centres[side] : size / 2,'
  );
  replace('x: size / 2,\n          z: sp ?', 'x: startLine[side].x,\n          z: sp ?');
  const slot = 'if (slots) slots.push({ x: sx, z: sz });';
  replace(
    slot,
    `const placement = opts.missionMap && sp.positions[side][s];
          if (placement) ({x: sx, z: sz} = placement);
          ${slot}`
  );
  replace('spawnMen(side, sqId, sx, sz, north, s);', 'spawnMen(side, sqId, sx, sz, north, s, null, placement);');
  replace(
    'function spawnMen(side, sqId, sx, sz, north, statKey, landing) {',
    'function spawnMen(side, sqId, sx, sz, north, statKey, landing, placement) {'
  );
  const row = 'var z = landing ? landing[m][1] : sz - row * 4.5 * (north ? -1 : 1);';
  replace(row, row + '\n          if (placement) ({x, z} = placement.members[m]);');
  replace('heading: north ? Math.PI : 0,', 'heading: placement ? placement.heading : north ? Math.PI : 0,');
  // Authored forces can be unequal. Report their actual starting roster.
  replace('start: perSide * 2', 'start: opts.missionMap ? perSide + enemySquads * perSquad : perSide * 2');
  // Match the defense scenario. Only the owning HQ starts with a report.
  replace(
    'setupScenario();',
    `setupScenario();
      if (opts.missionMap) {
        for (const objective of objectives) {
          if (objective.initial === 'neutral') continue;
          const side = objective.initial;
          objective.owner = rt.objective(objective.id).owner = side;
          const hq = rt.idOf(side + '-hq');
          const prior = rt.objBelief[hq] || (rt.objBelief[hq] = Object.create(null));
          prior[objective.id] = { owner: side, t: 0 };
        }
      }`
  );
  // Only assault scenarios change the victory condition. The world's existing
  // elimination rule takes precedence, even on the final tick.
  const endGate = 'if (us === 0 || ge === 0 || time >= duration) {';
  replace(
    endGate,
    `const attacker = opts.missionMap && opts.missionMap.victory;
        if (us !== 0 && ge !== 0 && (attacker === 'us' || attacker === 'ge')) {
          const taken = objectives.every(o => o.owner === attacker);
          if (taken || time >= duration) {
            ended = true;
            winner = taken ? attacker : (attacker === 'us' ? 'ge' : 'us');
          }
          return;
        }
        ${endGate}`
  );
  // The authored map already contains the nest foundations. The same solids must
  // remain in the live battle, and the world must not clear existing scenery.
  replace('opts.armor && Nests &&', '(opts.armor || opts.missionMap) && Nests &&');
  replace('? nestPlaces.length', '? nestPlaces.length && !opts.missionMap');
  // A nearby walker yields to the anchored crew, including on the final
  // separation pass after the simulation has already seated the gunner.
  replace('function shoveOk(m, x, z) {', 'function shoveOk(m, x, z) {\n        if (m.gun) return false;');
  return addEngineerSites(source, false);
};

// This transformer sees the standalone world, or the complete mission
// factory after insertion of the Fieldworks engine and fixed gun seats.
function addEngineerSites(source, worker) {
  function insert(needle, before, after = '') {
    const n = source.indexOf(needle);
    if (n === -1 || source.indexOf(needle, n + 1) !== -1)
      throw Error('Expected one worksite hook at ' + needle);
    source = source.slice(0, n) + before + needle + after + source.slice(n + needle.length);
  }
  const shared = require('node:fs').readFileSync(require.resolve('./engineers.js'), 'utf8');
  if (worker) insert('// Bidirectional v1 data boundary', shared + '\n;\n');
  else source = shared + '\n;\n' + source;
  insert(
    '      setupScenario();',
    `      const chapter = opts.missionMap && opts.missionMap.campaign;
      const engineers = chapter
        ? globalThis.BraidEngineers.create(chapter, terrain, rt, ROLE.medic, effects)
        : null;
`
  );
  insert(
    '          // Who he is going to help: his move may come right up to that man.',
    '          if (engineers && b.idx === rt.player) engineers.before(b,it);\n'
  );
  insert('        if (m.gun) return false;', '        if (m.engineering) return false;\n');
  insert('        execute(dt);', '', '\n        if (engineers) engineers.finish(time);');
  insert(
    '        const attacker = ',
    `        // Securing all flags cannot complete a campaign work order. A
        // defeated defending force leaves the surviving engineers time to
        // finish. The rear guard, custom maps and Quick Play are unchanged.
        if (engineers && engineers.sites.length) {
          const cleared = engineers.complete && objectives.every(o => o.owner === 'us');
          if (us === 0 || cleared || time >= duration) {
            ended = true;
            winner = us !== 0 && cleared ? 'us' : 'ge';
          }
          return;
        }
`
  );
  insert('        nests: nests, // the guns in their nests', '        engineers,\n');
  return source;
}
module.exports.engineers = addEngineerSites;
