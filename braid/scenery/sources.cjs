'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = path.resolve(__dirname, '../../tools/defold');
const read = file => fs.readFileSync(path.resolve(dir, file), 'utf8');
const setup = require('../battle-setup.js');
const { createBattle } = require('../world.js');
const terrain = require('../terrain.js');
const art = require('../terrain-art.js');
const layout = require('../../tools/defold/fieldworks/layout.cjs');
const seeds = [0, 7, 107, 4294967295];

// Read otherwise private, literal art tables. An exporter rename must be reviewed.
function table(file, name, pattern) {
  const code = read(file);
  const m = code.match(new RegExp('\\b' + name + '\\s*=\\s*(' + pattern + ')\\s*;'));
  assert(m, 'missing ' + file + ' ' + name);
  return vm.runInNewContext('(' + m[1] + ')');
}
function named(file, name) {
  return table(file, name, '\\{[^}]*\\}');
}
function frames(file, name) {
  return table(file, name, '\\[[\\d.,\\s\\[\\]]+\\]');
}

function collect(add) {
  function features(group, list) {
    for (const f of list) {
      // A point called hedge is a crown, a line called hedgerow is a boundary.
      // For skinned geometry, record the carrier separately from the artwork.
      const carrier = f.skin != null || f.works || f.parked || f.bench || f.regional != null;
      add(
        carrier ? group + '.carriers' : group,
        'terrain/' + (f.type === 'hedge' && f.h < 4 ? 'shrub' : f.type)
      );
      if (f.regional != null) add(group + '.parts', 'regional/' + f.regional);
      if (f.works) add(group + '.parts', 'works/' + f.works);
      if (f.skin != null) add(group + '.parts', 'prop/' + f.skin);
      if (f.parked) add(group + '.parts', 'car/' + f.parked);
      if (f.bench) add(group + '.parts', 'bench');
      if (f.roofSkin != null) add(group + '.parts', 'prop/' + f.roofSkin);
      if (f.blockRoof != null) add(group + '.parts', 'roof/' + f.blockRoof);
      if (f.kind) add(group + '.parts', 'kind/' + f.kind);
      if (f.shop) add(group + '.parts', 'shop');
      if (f.ruin) add(group + '.parts', 'ruin');
      if (f.doors) add(group + '.parts', 'door', f.doors.length);
      if (f.posts) add(group + '.parts', 'opening', f.posts.length);
    }
    for (const f of list) {
      const source = group === 'maps.features' ? 'maps.stamps' : group + '.stamps';
      add(source, 'stamp/' + f.type, art.worldStamps([f], group !== 'maps.features').length);
    }
  }
  // Include damage transitions and moving collision proxies without stepping a battle.
  const changes = [...read('../../braid/terrain.js').matchAll(/\bf\.type\s*=\s*'([^']+)'/g)];
  assert(changes.length, 'missing terrain transitions');
  for (const m of changes) add('maps.transitions', 'terrain/' + m[1]);
  assert(read('../../braid/armor.js').includes("type: 'hull'"));
  add('maps.transitions', 'terrain/hull');
  const plants = {};
  vm.runInNewContext(
    read('../../braid/woodland.js').replace('  function plan(map) {', '  root.plan = function plan(map) {'),
    plants
  );
  const life = require('../street-life.js')({
    options: { season: 'summer', weather: 'clear', light: 'noon' }
  });
  for (const scenario of Object.keys(setup.scenarios))
    for (const seed of seeds) {
      // Initial placement only. No stepping or gameplay benchmark.
      const b = createBattle(setup.battleOptions({ scenario, seed, search: '' }));
      const t = b.terrain,
        sc = t.scenery || {},
        w = t.watercourse;
      features('maps.features', t.features);
      for (const key of Object.keys(sc)) {
        if (Array.isArray(sc[key]))
          assert(
            ['litter', 'blocks', 'landmarks', 'smoke', 'posts', 'hub'].includes(key),
            'unknown scenery array ' + key
          );
      }
      if (sc.hub) add('maps.layout', 'landmark');
      for (const group of plants.plan(t).values())
        for (const item of group) {
          add('maps.woodland', 'woodland/' + item.kind);
          add('maps.woodland', 'woodland/' + item.soil);
        }
      add('maps.layout', 'objective', b.objectives.length);
      add('maps.layout', 'road', t.roads.length);
      if (w) {
        add('maps.layout', w.sea ? 'coast' : 'river');
        add('maps.layout', 'bridge', w.bridges.length);
        add('maps.layout', 'dock', w.piers.length);
      }
      for (const o of sc.litter || []) add('maps.litter', 'prop/' + o.sprite);
      for (const o of sc.blocks || []) {
        add('maps.layout', 'block');
        if (o.garden) add('maps.layout', 'garden');
        add('maps.layout', 'road', o.lanes.length);
      }
      add('maps.layout', 'landmark', sc.landmarks?.length || 0);
      add('maps.layout', 'smoke', sc.smoke?.length || 0);
      add('maps.layout', 'post', sc.posts?.length || 0);
      if (sc.urban || sc.city || sc.port) for (const o of life.plan(t)) add('maps.street', 'street/' + o.id);
      if (scenario === 'meeting') for (const o of layout(b).props) add('maps.camp', o.kind);
    }
  const ground = named('../../braid/terrain-art.js', 'frames');
  frames('../../braid/terrain-art.js', 'regionalFrames').forEach((_, i) =>
    add('art.regional', 'regional/' + i)
  );
  for (const key of Object.keys(named('../../braid/terrain-art.js', 'villageFrames')))
    add('art.village', 'village/' + key);
  for (const key of Object.keys(ground)) add('art.frames', key);
  for (const [name, start] of [
    ['frames', 0],
    ['marine', 16]
  ])
    frames('../../braid/climate.js', name).forEach((_, i) => add('art.props', 'prop/' + (i + start)));
  frames('../../braid/street-life.js', 'frames').forEach((_, i) => add('art.street', 'street/' + i));
  frames('../../braid/woodland.js', 'frames').forEach((_, i) => add('art.woodland', 'woodland/' + i));
  frames('../../braid/climate.js', 'carCuts').forEach((_, i) => add('art.cars', 'car/' + (i + 1)));
  for (const key of Object.keys(named('../../braid/climate.js', 'gardenCuts'))) add('art.garden', key);
  for (const frame of frames('mission/paint.js', 'frames')) {
    const keys = Object.keys(ground).filter(key => String(ground[key]) === String(frame));
    assert.equal(keys.length, 1, 'unresolved or ambiguous Builder frame ' + frame);
    add('builder.frames', keys[0]);
  }

  const context = vm.createContext({ BraidTerrain: terrain, BraidNests: require('../nests.js') });
  const engine = read('road/field/studio/engine.js');
  assert(engine.includes('  const types = ['));
  vm.runInContext(engine.replace('  const types = [', '  const types = root.authoringTypes = ['), context);
  vm.runInContext(read('mission/orders.js'), context);
  vm.runInContext(read('road/field/studio/engineers.js'), context);
  const editor = read('mission/editor.js');
  const palette = editor.slice(editor.indexOf('const lineTypes ='), editor.indexOf('const defaults ='));
  const tools = vm.runInNewContext(palette + ';[...terrainTypes,...deployTools]');
  assert.deepEqual(
    [...tools].sort(),
    [...context.authoringTypes].sort(),
    'picker/schema drift or duplicate tool'
  );
  assert.equal(new Set(tools).size, tools.length, 'duplicate Builder tool');
  for (const k of tools) add('builder.tools', k);
  for (const k of Object.values(context.ScenarioOrders.kinds).flat()) add('builder.vehicles', 'vehicle/' + k);
  function mission(source, m) {
    for (const o of m.objects) {
      add(source, o.skin ? o.type + '/' + o.skin : o.type);
      if (o.roof) add(source + '.style', 'house/' + o.roof);
      if (o.crop) add(source + '.style', 'field/' + o.crop);
    }
    for (const v of m.plan?.vehicles || []) add(source + '.plan', 'vehicle/' + v.kind);
    for (const key of ['orders', 'groups', 'zones'])
      if (m.plan?.[key]) add(source + '.plan', key, m.plan[key].length);
    const result = context.MissionEngine.compile(m);
    features('compiled.' + source.split('.')[0], result.features);
  }
  const template = require('../../tools/defold/mission/templates.js');
  const presets = [...read('mission/templates.js').matchAll(/kind === '([^']+)'/g)].map(m => m[1]);
  assert(presets.length, 'no templates');
  for (const p of presets) mission('builder.templates', template(p, p === 'hamlet' ? 250 : 400));
  const crossing = require('../../tools/defold/mission/crossings.json');
  mission('builder.crossings', crossing);
  const live = require('../../tools/defold/live.cjs');
  const bundle = live.bundle(require('../../tools/defold/export.cjs').labOptions());
  const road = require('../../tools/defold/road/field/build.cjs')(bundle);
  const chapters = fs
    .readdirSync(path.join(dir, 'road/field/examples'))
    .filter(x => x.endsWith('.braid.json'))
    .sort();
  assert(chapters.length, 'empty campaign');
  for (const file of chapters) {
    const m = JSON.parse(read('road/field/examples/' + file));
    mission('campaign.' + file.split('.')[0], m);
    assert(road.includes(JSON.stringify(m)), 'missing emitted campaign ' + file);
    for (const site of context.BraidEngineers.sites(m.chapter)) add('campaign.sites', 'site/' + site.skin);
    if (m.chapter === 1) {
      const code = read('road/field/shingle.cjs');
      const fn = code.slice(code.indexOf('function shingleMission('), code.indexOf('function sweep('));
      const staged = vm.runInContext(fn + ';shingleMission', context)(m, true, true);
      mission('campaign.staged', m);
      for (const site of staged.jobs) add('campaign.sites', 'site/' + site.skin);
      for (const kind of staged.us) add('campaign.sites', 'vehicle/' + kind);
    }
  }
  let emitted = 0;
  require('../../tools/defold/mission/export.cjs')((file, page) => {
    assert(page.includes(JSON.stringify(crossing)) && page.includes(palette), 'Builder package drift');
    add('packages', 'package/' + path.basename(file));
    emitted++;
  });
  assert.equal(emitted, 1, 'review newly emitted packages');
  const files = [...read('live.cjs').matchAll(/\bwrite\(\s*'data\/([^']+)'/g)].map(m => m[1]);
  for (const name of ['battle.js', 'road-battle.js', 'sheets.json', 'sheets/settled.png', 'ahead.json'])
    assert(files.includes(name), 'missing package ' + name);
  for (const name of files) {
    add('packages', 'package/' + name);
  }
  for (const s of require('../../tools/defold/road/field/crew.cjs').sheets) add('packages', 'crew/' + s.file);
  const clips = new Map();
  for (const book of live.roleBooks) {
    const atlas = JSON.parse(read('../../braid/sprites/' + book + '/atlas.json'));
    for (const side of Object.values(atlas.factions))
      for (const [name, clip] of Object.entries(side.clips)) {
        const file = book + '/' + clip.file;
        assert(!clips.has(file), 'duplicate emitted clip ' + file);
        const kind = name.startsWith('death-') ? 'settled-body' : 'actor';
        clips.set(file, kind);
        add('packages', kind);
      }
  }
  for (const file of JSON.parse(read('sheets-ahead.json'))) {
    assert(clips.has(file), 'missing preload clip ' + file);
    add('packages.preload', clips.get(file));
  }
  const packet = read('battle.js');
  const initial = packet.match(/const data = \{\n([\s\S]+?)\n    \};/);
  assert(initial, 'missing Defold packet');
  const fields = new Set([...initial[1].matchAll(/^      (\w+):/gm)].map(m => m[1]));
  assert(fields.has('men'), 'missing Defold actors');
  for (const m of packet.matchAll(/\bdata\.(\w+)\s*(?:\|\|)?=(?!=)/g)) fields.add(m[1]);
  for (const k of fields) add('packet', 'packet/' + k);
}

module.exports = function sources(hinterland) {
  const pending = new Map();
  function add(source, key, n = 1) {
    if (n === 0) return;
    const pair = JSON.stringify([source, key]);
    if (!pending.has(pair)) pending.set(pair, { source, key, count: 0 });
    pending.get(pair).count += n;
  }
  collect(add);
  const saved = require('./hinterland-sources.json');
  assert.equal(saved.revision, require('./hinterland-pin.json').revision);
  if (hinterland) assert.deepEqual(require('./hinterland.cjs')(hinterland), saved, '#1418 source drift');
  for (const [source, entries] of Object.entries(saved.counts))
    for (const [key, n] of Object.entries(entries)) add(source, key, n);
  return [...pending.values()];
};
