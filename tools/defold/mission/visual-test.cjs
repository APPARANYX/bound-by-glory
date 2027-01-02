'use strict';
const editor = require('./editor-test.cjs'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
async function check() {
  const { nodes, click, place, prop, property, result, engine, navigator, scenario } = await editor(
    null,
    false,
    null,
    process.argv[2]
  );
  const act = (s, v) => click('scenario', { s, v }),
    map = (...coords) => place(null, ...coords);
  const read = async () => {
    click('export');
    return JSON.parse(await result.exported.text());
  };
  click('orders');
  assert.match(nodes.details.innerHTML, /ORDERS &amp; TRIGGERS/);
  act('tab', 'vehicles');
  act('add');
  map(140, 200);
  const vehicle = (await read()).plan.vehicles[0];
  assert(vehicle);
  act('route', vehicle.id);
  act('add');
  map(215, 200);
  map(270, 160);
  map(300, 215);
  let route = (await read()).plan.orders[0];
  assert.equal(route.points.length, 3);
  map(215, 200, 190, 220);
  let changed = (await read()).plan.orders[0];
  assert.notEqual(route.points[0].x, changed.points[0].x);
  act('down', 0);
  act('point', 0);
  act('insert');
  map(260, 280);
  const moved = (await read()).plan.orders[0];
  assert.equal(moved.points.length, 4);
  assert.equal(moved.points[2].id, route.points[0].id);
  act('remove', 1);
  act('when');
  prop('when.0.event', 'time');
  prop('when.0.seconds', 6);
  prop('logic', 'any');
  prop('delay', 2);
  prop('mode', 'once');
  prop('resume', false);
  act('tab', 'groups');
  act('add');
  prop('member.' + vehicle.id, true);
  prop('color', '#fea345');
  act('tab', 'zones');
  act('add');
  map(170, 90);
  map(320, 90);
  map(300, 310);
  map(180, 310);
  prop('name', 'Perimeter');
  prop('mode', 'lock');
  prop('member.' + vehicle.id, true);
  act('tab', 'jobs');
  act('add');
  map(150, 180);
  prop('marker', true);
  act('tab', 'music');
  act('add');
  assert.match(nodes.details.innerHTML, /Over the Shingle/);
  prop('name', 'The gate');
  prop('side', 'us');
  prop('action', 'loop');
  prop('track', '02');
  prop('when.0.event', 'engineer');
  prop('when.0.ref', (await read()).plan.jobs[0].id);
  prop('delay', 2);
  act('clone');
  prop('action', 'extra');
  prop('when.0.event', 'time');
  prop('when.0.seconds', 40);
  const copy = (await read()).plan.music[1];
  act('earlier', copy.id);
  assert.equal((await read()).plan.music[0].action, 'extra');
  act('later', copy.id);
  act('clone');
  act('delete');
  act('tab', 'policy');
  prop('air', true);
  prop('roster', 'dynamic');
  prop('replacements', true);
  prop('us.respawn', true);
  prop('ge.pool', 8);
  prop('map.duration', 420);
  const edited = await read(),
    p = edited.plan;
  assert.equal(p.music.length, 2);
  assert.equal(p.music[0].action, 'loop');
  assert.equal(p.music[0].track, '02');
  assert.equal(p.music[0].delay, 2);
  assert.equal(p.music[0].side, 'us');
  assert.equal(p.music[0].when[0].ref, p.jobs[0].id);
  assert.equal(p.music[1].action, 'extra');
  assert.equal(p.music[1].when[0].seconds, 40);
  assert.deepEqual(structuredClone(engine.sanitize(edited)).plan.music, p.music);
  assert.equal(p.orders[0].points.length, 3);
  assert(!p.orders[0].resume);
  assert.equal(p.orders[0].when[0].seconds, 6);
  assert.equal(p.zones[0].points.length, 4);
  assert.deepEqual(p.groups[0].members, [vehicle.id]);
  assert.equal(p.policy.ge.pool, 8);
  assert(p.policy.air && p.policy.replacements && p.policy.us.respawn && p.jobs[0].marker);
  assert.equal(edited.duration, 420);
  const scoredFile = result.exported;
  act('example');
  click('play');
  assert.match(nodes.modal.innerHTML, /MISSION BRIEFING/);
  click('start', { side: 'us' });
  const demo = structuredClone(result.m);
  assert.equal(demo.plan.vehicles.length, 8);
  assert.equal(demo.plan.orders.length, 16);
  assert.equal(demo.plan.zones.length, 4);
  assert.deepEqual(demo, await read());
  const file = result.exported;
  click('undo');
  assert.deepEqual(await read(), edited);
  await nodes.upload.onchange({ target: { files: [file] } });
  assert.deepEqual(await read(), demo);
  assert.equal(engine.validate(demo).length, 0);
  // Four Crossings at Fit. The corner is empty and the first nest has a marker.
  click('fit');
  for (const touch of [0, 1]) {
    navigator.maxTouchPoints = touch;
    place('erase', 432, 8);
    assert.deepEqual(await read(), demo, 'empty space cannot erase a distant object');
  }
  place('select', 283, 263);
  assert.match(nodes.details.innerHTML, /NEST/);
  assert.match(nodes.details.innerHTML, /Auto-fill/);
  property('autoFill', 1);
  const filled = await read();
  assert.equal(filled.objects.filter(o => o.type === 'nest' && o.autoFill).length, 1);
  assert.equal(engine.compile(filled).nests.filter(n => n.autoFill).length, 1);
  click('undo');
  assert.deepEqual(await read(), demo);
  assert.match(nodes.deploy.innerHTML, /data-tool="nest"/);
  place('nest', 389, 80);
  property('side', 1);
  property('autoFill', 1);
  const added = (await read()).objects.at(-1);
  assert.equal(added.type, 'nest');
  assert.equal(added.side, 1);
  assert.equal(added.autoFill, true);
  property('autoFill', 0);
  assert.equal((await read()).objects.at(-1).autoFill, false);
  await nodes.upload.onchange({ target: { files: [file] } });
  click('fit');
  place('erase', 283, 263);
  assert.equal((await read()).objects.filter(o => o.type === 'nest').length, 1);
  click('undo');
  assert.deepEqual(await read(), demo);
  await nodes.upload.onchange({ target: { files: [scoredFile] } });
  assert.deepEqual((await read()).plan.music, p.music);
  click('orders');
  act('tab', 'music');
  assert.match(nodes.details.innerHTML, /Iron Tide/);
  assert.match(nodes.details.innerHTML, /Finish, then play once more/);
  const chapter = require('../road/field/examples/m06.braid.json');
  await nodes.upload.onchange({ target: { files: [new Blob([JSON.stringify(chapter)])] } });
  assert.match(nodes.details.innerHTML, /6 \/ 6/);
  click('play');
  assert.match(nodes.modal.innerHTML, /<b>F<\/b>/);
  assert.doesNotMatch(nodes.modal.innerHTML, /undefined/);
  const source = name => fs.readFileSync(__dirname + '/' + name, 'utf8');
  let sheet;
  vm.runInNewContext(source('../field-missions.js') + '\nmissionOrders();', {
    customMission: chapter,
    side: 0,
    battle: { size: chapter.size },
    esc: v => v,
    grid: () => '',
    clock: () => '',
    btn: () => '',
    icon: () => '',
    paint: (_, body) => (sheet = body)
  });
  assert.match(sheet, /<b>F<\/b> · Bank VI/);
  // Capture the actual arrows. Two different starts, one group, then a private override.
  const mission = engine.sanitize({
    format: 'braid-mission',
    version: 2,
    name: 'Routes',
    size: 250,
    objects: [
      { type: 'us', x: 35, z: 30, uid: 'a' },
      { type: 'us', x: 57, z: 30, uid: 'b' }
    ],
    plan: {
      groups: [{ id: 'g', members: ['a', 'b'] }],
      orders: [
        { id: 'move', target: 'g', mode: 'move', points: [{ id: 'p', x: 100, z: 100 }] },
        { id: 'return', target: 'g', mode: 'home' }
      ]
    }
  });
  const lines = [];
  const draw = vm.runInNewContext(source('orders-ui.js') + '\nordersUI.draw', {
    mission,
    ScenarioOrders: scenario,
    gesture: null,
    xy: (x, z) => [x, z],
    line: (...args) => lines.push(args),
    circle() {},
    g: new Proxy({}, { get: (obj, k) => obj[k] ?? (() => {}) })
  });
  draw();
  assert.deepEqual(lines.splice(-2), [
    [100, 100, 35, 30],
    [100, 100, 57, 30]
  ]);
  lines.length = 0;
  mission.plan.orders.push({ id: 'own', target: 'b', mode: 'move', points: [{ id: 'p2', x: 130, z: 140 }] });
  draw();
  assert.deepEqual(lines.splice(0), [
    [35, 30, 100, 100],
    [100, 100, 35, 30],
    [57, 30, 130, 140]
  ]);
  mission.plan.general.push('a');
  draw();
  assert.deepEqual(lines, [[57, 30, 130, 140]]);
  console.log(
    'Orders UI passed. Placement, drag, reorder, insert, remove, delays, groups, polygons, jobs, music, settings, undo, import, export and play.'
  );
}
check().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
