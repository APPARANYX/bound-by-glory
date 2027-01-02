// Derive a separate, serializable road factory from the actual web export.
// The same function runs in the live worker, the paint worker and their
// on-page fallbacks. Quick Play never loads the derived factory.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

module.exports = function roadFactory(source) {
  function replace(key, value) {
    const n = source.indexOf(key);
    if (n < 0 || source.indexOf(key, n + 1) >= 0)
      throw Error('Review road worker adapter at ' + key.slice(0, 85));
    source = source.replace(key, () => value);
  }
  function after(key, code) {
    replace(key, key + '\n' + code);
  }

  // Preserve the web build's Meeting 7, contact-shadow and damage transforms.
  // The geometry and seat adapters are shared with the map editor.
  const shared = require('./shared.cjs');
  for (const name of ['terrain', 'nests'])
    replace(read('../../../../braid/' + name + '.js'), shared.source(name));
  const first = source.indexOf('/* BRAID reference world');
  const last = source.indexOf('/* Read-only render poses between fixed simulation ticks.', first);
  if (first < 0 || last <= first) throw Error('Missing BRAID world in export');
  const world = source.slice(first, last);
  replace(world, require('./studio/hooks.cjs')(world));

  const chapters = Array.from({ length: 6 }, (_, i) => require('./examples/m0' + (i + 1) + '.braid.json'));
  const engine = read('studio/engine.js');
  const marker = 'features.push(...shape);';
  if (engine.split(marker).length !== 2) throw Error('Expected one building compiler');
  const modules = [
    'studio/defenses.js',
    'studio/field-art.js',
    'studio/engineer-art.js',
    'render.js',
    'props.js'
  ].map(read);
  modules.push(
    engine.replace(marker, 'if(room.pillbox)for(const part of shape)part.concrete=true;\n' + marker)
  );
  modules.push(read('../../mission/orders.js'));
  modules.push('const authored=options.road==null && typeof options.mission==="string";');
  modules.push(
    'const roadChapter=authored ? globalThis.MissionEngine.sanitize(JSON.parse(options.mission)) : ' +
      JSON.stringify(chapters) +
      '[options.road-1];'
  );
  replace(
    'function startBattle(options) {',
    [
      ';\n' + modules.join('\n;\n'),
      'function startBattle(options) {',
      "if(!authored&&(!Number.isInteger(options.road)||!roadChapter||options.road!==roadChapter.chapter))throw Error('Invalid campaign chapter');",
      'Object.assign(options,globalThis.MissionEngine.battleOptions({...roadChapter,campaign:true}));',
      'beachArt.init(roadChapter,options);'
    ].join('\n')
  );

  replace(
    'water: movingWater(),',
    'water: authored ? movingWater() : beachArt.water(roadChapter, movingWater()),'
  );

  // Field snapshot uses the original ownership and intelligence checks.
  replace('let team = null,', 'let team = authored ? null : 0,');
  after('function fieldMenu(b, ctl, life) {', 'if(authored)b.customMission=true;');
  after('if (b.armor) data.armor = armorFrame(m);', 'else if (b.nests) data.armor={t:[], n:nestsSeen(m)};');

  // Supply authored crops and shore at the native paint scale, before the
  // normal road pass. Tile selection, cache, scheduling and zoom are Defold's.
  replace(
    'if (atlas && wheat && !biome) grain(g, xy, scale, features, roads, region);',
    'beachArt.paintFields(g,xy,scale,region,scenery.missionFields,groundPattern,ground,wheat);'
  );
  after('if (climate) climate.meadow(g, xy, scale, region, w, h);', 'beachArt.ground(g,xy,scale);');
  replace(
    "f.hw * f.hd < 50\n        ? 'tin'\n        : ['clay', 'slate', 'clay', 'slate', 'broken'][hash % 5];",
    "gameView.variant('house', f.missionRoof) || (f.hw * f.hd < 50 ? 'tin' : ['clay','slate','clay','slate','broken'][hash % 5]);"
  );

  // Only suppress ambient pollen, after rays and glints. Both air paths
  // use this painter and copy the mission scenery options.
  after("if (wet || winter || weather === 'snow') continue;", 'if (map.scenery.pollen === false) continue;');

  // Animated crowns use the same atlas picture as the static base, without
  // thousands of extra leaf vertices per tree. Keep the ordinary hedge path.
  after('const b = BraidWorld.createBattle(options);', 'beachArt.indexTrees(b.terrain.features);');
  after('function chooseCrown(f, rnd) {', 'if(beachArt.crowns.has(f))return beachArt.crowns.get(f);');
  replace('else if (species.has(f))', 'else if (f.canopy || species.has(f))');
  replace('stamp(g, species.get(f),', 'stamp(g, beachArt.crowns.get(f) || species.get(f),');
  replace('leaves: f.regional != null', 'leaves: f.canopy ? 0 : f.regional != null');
  replace('f.r * 0.05) * wind', '(f.canopy || f.r) * 0.05) * wind');
  replace('f.r,\n          sw.leaves,', 'f.canopy || f.r,\n          sw.leaves,');

  // A trunk has a small collision radius beneath a larger crown.
  replace('(f.r || 1) * 1.5 + 3', '(f.canopy || f.r || 1) * 1.5 + 3');
  replace('r = (f.r || f.w) * scale;', 'r = (f.canopy || f.r || f.w) * scale;');
  replace('var span = f.r * 1.09 * s;', 'var span = (f.canopy || f.r) * 1.09 * s;');
  const inView = read('../../../../braid/terrain-art.js').match(
    /f\.x \+ f\.r < view\.x0 \|\|[\s\S]*?f\.z \+ f\.r < view\.z1 - view\.h \/ s/
  );
  if (!inView) throw Error('Crown visibility changed');
  replace(inView[0], inView[0].replaceAll('f.r', '(f.canopy || f.r)'));

  // Bake these rows once per structural lifetime. Both worker instances
  // must agree on which pictures are absent from the tile layers.
  const retained = source.includes('const useBreakables=');
  replace(
    'function sceneryFrame(b) {',
    'const persistentScenery=' + (retained ? 'useBreakables' : 'false') + ';\nfunction sceneryFrame(b) {'
  );
  after('const b = BraidWorld.createBattle(options);', 'const updateScenery=sceneryFrame(b);');
  after('const data = frame(input);', 'updateScenery(data);');
  replace(
    'if (!q.overview && !q.L && q.roof == null',
    'if (!q.scenery && !q.overview && !q.L && q.roof == null'
  );
  replace(
    'if (q.crops && q.crops.runs)',
    `if (q.scenery) return finish(scenerySheet(document.createElement('canvas'),q.scenery));
    if (q.crops && q.crops.runs)`
  );
  // Artist-drawn obstacles need neither a generic wall stamp nor its shadow.
  // A pillbox still goes through the standard house index and roof fade.
  after('function drawRect(f) {', 'if((f.works||f.concrete)&&beachArt.local(g,f,xy,scale))return;');
  after('var fs = features[m0];', 'if(fs.works||fs.concrete)continue;');
  after('for (const f of b.terrain.features) {', 'if(f.concrete||f.works)continue;');
  replace(
    'if (!Art.roof(g, B, hw, hd)) plainRoof(g, B, hw, hd, q.L);',
    'if (!beachArt.roof(g,B,q.L)&&!Art.roof(g,B,hw,hd)) plainRoof(g,B,hw,hd,q.L);'
  );
  if (source.includes('const useBreakables=')) {
    after('function breakableKind(f) {', 'if(f.works||f.concrete)return 0;');
    replace('w = d = 2.2 * f.r;', 'w = d = 2.2 * (f.canopy || f.r);');
  }
  after(
    'function drawRect(f) {',
    "if(persistentScenery && (f.works==='hedgehog'||f.works==='teeth'))return;"
  );
  require('./higgins.cjs')({ read, replace, after, source });
  require('./beach-range.cjs')({ replace, after });
  require('./shingle.cjs')({ replace, after, read });
  require('./shingle-clearing.cjs')({ replace, after });
  replace(
    '...roadChapter,campaign:true,...',
    '...roadChapter,campaign:true,...(authored?{campaign:false}:{}),...'
  );
  after(
    'beachArt.init(roadChapter,options);',
    'if(authored&&roadChapter.version===1) Object.assign(options,{supportPoints:false,airSupport:false,aaSites:false,supportScene:null});'
  );
  require('../../mission/adapter.cjs').world({ after, replace });
  return require('./work-action.cjs')(source);
};
