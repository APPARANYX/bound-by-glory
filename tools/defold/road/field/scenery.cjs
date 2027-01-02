// Applied to both the Defold campaign worker and the Builder's static
// terrain pass. Neither source changes its own generator or the map clock.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

exports.terrain = function ({ after, replace }) {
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
  // Animated crowns use the same atlas picture as the static base, without
  // thousands of extra leaf vertices per tree. Keep the ordinary hedge path.
  after('function chooseCrown(f, rnd) {', 'if(beachArt.crowns.has(f))return beachArt.crowns.get(f);');
  replace('else if (species.has(f))', 'else if (f.canopy || species.has(f))');
  replace('stamp(g, species.get(f),', 'stamp(g, beachArt.crowns.get(f) || species.get(f),');
  replace('leaves: f.regional != null', 'leaves: f.canopy ? 0 : f.regional != null');
  replace('f.r * 0.05) * wind', '(f.canopy || f.r) * 0.05) * wind');

  // A trunk has a small collision radius beneath a larger crown.
  replace('(f.r || 1) * 1.5 + 3', '(f.canopy || f.r || 1) * 1.5 + 3');
  replace('r = (f.r || f.w) * scale;', 'r = (f.canopy || f.r || f.w) * scale;');
  replace('var span = f.r * 1.09 * s;', 'var span = (f.canopy || f.r) * 1.09 * s;');
  const inView = read('../../../../braid/terrain-art.js').match(
    /f\.x \+ f\.r < view\.x0 \|\|[\s\S]*?f\.z \+ f\.r < view\.z1 - view\.h \/ s/
  );
  if (!inView) throw Error('Crown visibility changed');
  replace(inView[0], inView[0].replaceAll('f.r', '(f.canopy || f.r)'));
  // Artist-drawn obstacles need neither a generic wall stamp nor its shadow.
  // A pillbox still goes through the standard house index and roof fade.
  after('function drawRect(f) {', 'if((f.works||f.concrete)&&beachArt.local(g,f,xy,scale))return;');
  after('var fs = features[m0];', 'if(fs.works||fs.concrete)continue;');
  after('for (const f of b.terrain.features) {', 'if(f.concrete||f.works)continue;');
};

exports.engine = function () {
  const engine = read('studio/engine.js');
  const marker = 'features.push(...shape);';
  if (engine.split(marker).length !== 2) throw Error('Expected one building compiler');
  return engine.replace(marker, 'if(room.pillbox)for(const part of shape)part.concrete=true;\n' + marker);
};
