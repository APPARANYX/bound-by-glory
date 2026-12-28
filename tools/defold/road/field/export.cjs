// A lazy, same-origin real-time campaign. Bob copies these files to the web output.
// Reuse the menu's voice and ambience URLs. Never bundle recordings in the page.
'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../../..');
const studio = path.join(__dirname, 'studio');
const read = f => fs.readFileSync(path.join(studio, f), 'utf8');
const b64 = f => fs.readFileSync(path.join(studio, f), 'base64');
const metadata = require('./units/poses.json');
const crew = require('./units/traverse/traverse.json');
const charts = require('./surveys/orders.json');
const presetMaps = charts.map((_, i) => require('./examples/m0' + (i + 1) + '.braid.json'));
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 12);
module.exports = function exportBattlefields(write, audio) {
  const shared = require('./shared.cjs')();
  function webp(name, file) {
    const data = fs.readFileSync(file);
    const url = 'road-' + name + '-' + hash(data) + '.webp';
    write('bundle/web/' + url, data);
    return url;
  }
  const media = {};
  const local = (name, subdir = '') =>
    (media[name] = webp(name, path.join(__dirname, 'units', subdir, name + '.webp')));
  for (const id of Object.keys(metadata)) local(id);
  for (const id of Object.keys(crew.roles)) local(id, 'traverse');
  for (const name of ['shore-1', 'shore-2']) local(name);
  const base = path.join(root, 'braid/sprites');
  for (const side of ['us', 'ge'])
    for (const [role, action] of [
      ['medic', 'treat'],
      ['rifleman', 'satchel-place']
    ]) {
      const key = side + '-' + action;
      media[key] = webp(key, path.join(base, role, side, action + '.webp'));
    }
  for (const n of [
    'terrain-normandy',
    'normandy-village',
    'normandy-grass',
    'normandy-earth',
    'normandy-wheat',
    'normandy-woodland',
    'normandy-tide'
  ]) {
    media[n] = webp(n, path.join(base, 'terrain', n + '.webp'));
  }
  const plates = charts.map((_, i) => ({
    orders: audio.speech[i],
    veteran: audio.veteranSpeech[i],
    scene: audio.scenes[i],
    ending: audio.lastAudio[i],
    cuts: ['a', 'b', 'c', 'd'].map(letter => {
      const id = i + 1 + letter;
      return webp(id, path.join(__dirname, '../art', id + '.webp'));
    })
  }));
  const fonts = [
    ['BarlowCondensed_700Bold', 'Display', 700],
    ['DMSans_400Regular', 'Sans', 400],
    ['DMSans_700Bold', 'Sans', 700],
    ['DMMono_400Regular', 'Mono', 400]
  ]
    .map(
      ([file, name, weight]) =>
        '@font-face{font-family:' +
        name +
        ';font-weight:' +
        weight +
        ';src:url(data:font/woff;base64,' +
        b64('fonts/' + file + '.woff') +
        ') format("woff")}'
    )
    .join('\n');
  const code = shared.concat(
    ['engine', 'shore', 'defenses', 'field-art', 'engineer-art', 'paint', 'templates', 'units'].map(f =>
      read(f + '.js')
    )
  );
  code.push(
    '(()=>{ "use strict"; const UnitMeta=' +
      JSON.stringify(metadata) +
      ', fieldMarks=' +
      JSON.stringify(require('./surveys/sites.json')) +
      ', Crew=' +
      JSON.stringify(crew) +
      ', charts=' +
      JSON.stringify(charts) +
      ',roadClocks=' +
      JSON.stringify(require('./surveys/cues.json')) +
      ',presetMaps=' +
      JSON.stringify(presetMaps) +
      ',plates=' +
      JSON.stringify(plates) +
      ', assets=' +
      JSON.stringify(media) +
      ';\n' +
      ['editor', 'viewport', 'play', 'atlas', 'works', 'campaign', 'work-hud', 'init']
        .map(f => read(f + '.js'))
        .join('\n') +
      '\n})();'
  );
  const result = read('shell.html')
    .replace('/*CSS*/', () => fonts + read('style.css') + read('atlas.css') + read('campaign.css'))
    .replace(
      '<!--NOTICE-->',
      () =>
        '<!--\n' +
        [
          fs.readFileSync(path.join(root, 'LICENSE'), 'utf8'),
          ...fs
            .readdirSync(path.join(studio, 'fonts'))
            .filter(s => s.endsWith('.txt'))
            .map(n => read('fonts/' + n))
        ]
          .join('\n')
          .replaceAll('--', '- -') +
        '\n-->'
    )
    .replace('/*JS*/', () => code.join('\n;\n').replace(/<\/script/gi, '<\\/script'));

  const filename = 'road-field-' + hash(result) + '.html';
  write('bundle/web/' + filename, result);
  return filename;
};
