// Write a content-addressed script beside the Defold page. Only the Campaign button loads it.
// Bob copies bundle/web into both web builds. Keep the recordings separate for on-demand playback.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const briefings = require('./briefings.json');
const audioRoot = path.resolve(__dirname, '../../../Assets/audio');
const {
  categories: { openTheRoad }
} = require(path.join(audioRoot, 'manifest.json'));
const { commit } = require(path.join(audioRoot, 'private-audio.lock.json'));

function read(name, encoding = 'utf8') {
  return fs.readFileSync(path.join(__dirname, name), encoding);
}
function sheet() {
  const fonts = [
    ['Headline', 'BebasNeue_400Regular', 400],
    ['Pen', 'Caveat_700Bold', 400],
    ['Road', 'Lato_400Regular', 400],
    ['Road', 'Lato_700Bold', 700]
  ];
  const notices = ['bebas-neue', 'caveat', 'lato'].map(name => read('fonts/' + name + '-OFL.txt'));
  const faces = fonts.map(
    ([family, name, weight]) =>
      `@font-face{font-family:${family};font-weight:${weight};font-display:swap;src:url(data:font/ttf;base64,${read('fonts/' + name + '.ttf', 'base64')}) format('truetype')}`
  );
  return ['/*' + notices.join('\n') + '*/', ...faces, read('skin.css')].join('\n');
}

module.exports = function exportRoad(write) {
  function clip(rel) {
    // Local exports can use the usual private overlay. CI stages these files after the engine build.
    if (!/^open-the-road\/(ambience|voices)\/m0[1-6]\.mp3$/.test(rel))
      throw Error('Invalid campaign audio path');
    const local = path.join(audioRoot, rel);
    if (fs.existsSync(local)) write('bundle/web/Assets/audio/' + rel, fs.readFileSync(local));
    return 'Assets/audio/' + rel + '?v=' + commit.slice(0, 12);
  }
  const data = {
    campaignStyle: sheet(),
    shots: briefings.map((_, i) =>
      ['a', 'b'].map(k => 'data:image/webp;base64,' + read('art/' + (i + 1) + k + '.webp', 'base64'))
    ),
    speech: openTheRoad.orders.map(clip),
    scenes: openTheRoad.scenes.map(clip),
    lengths: briefings.map(b => b.duration),
    cues: briefings.map(b => b.at),
    ordersText: briefings.map(b => b.captions)
  };
  const body = [
    "(function(){'use strict';",
    read('history.js'),
    read('rules.js'),
    read('map.js'),
    ...Object.entries(data).map(([k, value]) => 'const ' + k + '=' + JSON.stringify(value) + ';'),
    read('campaign.js'),
    '})();'
  ].join('\n');
  const filename = 'road-' + createHash('sha256').update(body).digest('hex').slice(0, 12) + '.js';
  write('bundle/web/' + filename, body);
  return filename;
};
