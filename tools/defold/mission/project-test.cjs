// Compare two locally assembled web projects. Use the installed editor,
// terrain sheets and road factory on each side, never the source factory.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const editor = require('./editor-test.cjs');

function project(root) {
  const web = path.resolve(root, 'bundle/web');
  const source = fs.readFileSync(path.resolve(root, 'data/road-battle.js'), 'utf8');
  return {
    open: () => editor(null, false, null, web),
    start: vm.runInNewContext(source, { URLSearchParams })
  };
}

function play(projects, mission, side) {
  const opts = JSON.stringify({
    scenario: 'mission',
    mission: JSON.stringify(mission),
    side,
    seed: mission.seed
  });
  const runs = projects.map(p => p.start(opts));
  function pair(input) {
    const [a, b] = runs.map(run => run(JSON.stringify(input)));
    assert(a === b, mission.name + ' side ' + side + ' changed packet at ' + JSON.stringify(input));
    return JSON.parse(b);
  }
  const first = pair({ peek: true });
  assert.equal(first.setup.size, mission.size);
  const roster = pair({ field: { side } });
  assert.equal(roster.locked, false);
  const group = roster.groups[0];
  assert(pair({ field: { side, id: group.men[0].id, group: group.id } }).ok);
  for (let i = 1; i <= 12; i++) assert(pair({ pl: { now: 100 * i }, views: 2, packet: 2 }).player > 0);
}

async function compare(name, projects) {
  const source = await projects[0].open();
  if (name === 'custom') {
    source.nodes.size = { value: '400' };
    source.click('blank');
    source.place('road', 140, 200, 350, 200);
    source.place('us', 240, 320);
    source.place('ge', 240, 80);
    source.place('objective', 240, 200);
    source.click('undo');
    source.click('redo');
  } else source.click('template', { template: name });
  source.nodes.name = { value: 'Round trip ' + name };
  source.nodes.brief = { value: 'Testing the editor.' };
  source.click('store');
  source.click('export');
  const file = source.result.exported;
  const mission = JSON.parse(await file.text());
  assert.equal(mission.name, 'Round trip ' + name);

  // A new frame sees the shared in-memory storage. Also load the transfer
  // file over a different map so an ignored import cannot pass this check.
  const target = await projects[1].open();
  target.click('files');
  assert(target.nodes.modal.innerHTML.includes(mission.name));
  target.click('load', { i: 0 });
  target.click('export');
  assert.deepEqual(JSON.parse(await target.result.exported.text()), mission);
  target.click('template', { template: name === 'ridge' ? 'hamlet' : 'ridge' });
  await target.nodes.upload.onchange({ target: { files: [file] } });
  target.click('export');
  assert.deepEqual(JSON.parse(await target.result.exported.text()), mission);
  for (const [side, word] of ['us', 'ge'].entries()) {
    target.click('play');
    assert.match(target.nodes.modal.innerHTML, /MISSION BRIEFING/);
    target.click('start', { side: word });
    assert.equal(target.result.side, side);
    assert.deepEqual(structuredClone(target.result.m), mission);
    play(projects, mission, side);
  }
  console.log(name, 'save, reopen, transfer and both deployments matched');
}

async function main() {
  if (process.argv[2] === '--game-view') return require('./game-view-test.cjs')();
  assert.equal(process.argv.length, 4, 'Pass control and candidate project roots');
  const projects = process.argv.slice(2).map(project);
  for (const name of ['bocage', 'ridge', 'hamlet', 'custom']) await compare(name, projects);
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
