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
  const score = require('../field-score.json');
  for (const name of new Set([...score.menu, score.landing, score.crossing])) {
    const rel = 'music/ost/' + name + '.mp3';
    const local = path.join(audioRoot, rel);
    if (fs.existsSync(local)) write('bundle/web/Assets/audio/' + rel, fs.readFileSync(local));
  }
  function clips(group, folder, suffix = '') {
    // Local exports can use the usual private overlay. CI stages these files after the engine build.
    const list = openTheRoad[group];
    const expected = briefings.map((brief, i) => {
      const path = `open-the-road/${folder}/m0${i + 1}${suffix}.mp3`;
      if (group !== 'veteran') return path;
      if (brief.veteran_voice !== path) throw Error('Invalid veteran briefing: ' + path);
      return path;
    });
    if (!Array.isArray(list) || list.length !== expected.length)
      throw Error('Missing campaign audio: ' + group);
    return expected.map(rel => {
      if (!list.includes(rel)) throw Error('Missing campaign audio: ' + rel);
      const local = path.join(audioRoot, rel);
      if (fs.existsSync(local)) write('bundle/web/Assets/audio/' + rel, fs.readFileSync(local));
      return 'Assets/audio/' + rel + '?v=' + commit.slice(0, 12);
    });
  }
  const plates = keys =>
    briefings.map((_, i) =>
      keys.map(k => 'data:image/webp;base64,' + read('art/' + (i + 1) + k + '.webp', 'base64'))
    );
  const data = {
    campaignStyle: sheet(),
    shots: plates(['a', 'b']),
    lastShots: plates(['c', 'd']),
    speech: clips('orders', 'voices'),
    veteranSpeech: clips('veteran', 'voices', '-veteran'),
    scenes: clips('scenes', 'ambience'),
    lastAudio: clips('endings', 'ambience', '-ending'),
    endTitles: briefings.map(b => b.ending.title),
    endLines: briefings.map(b => b.ending.captions),
    timelines: briefings.map(brief => {
      const sentences = brief.captions.map(s => s.split(/(?<=\.) /));
      function timeline({ at, duration, sentenceAt }) {
        const times = sentenceAt.flat();
        if (
          at.length !== 3 ||
          sentenceAt.length !== 3 ||
          times[0] !== 0 ||
          !Number.isFinite(duration) ||
          times.some((t, i) => !Number.isFinite(t) || t >= duration || (i > 0 && t <= times[i - 1])) ||
          sentenceAt.some((line, i) => line[0] !== at[i] || line.length !== sentences[i].length)
        )
          throw Error('Invalid briefing cues for ' + brief.veteran_voice);
        return { at, duration, sentenceAt };
      }
      return { sentences, female: timeline(brief), veteran: timeline(brief.veteran) };
    })
  };
  const host = {};
  require('node:vm').compileFunction(read('field/studio/engineers.js'), ['globalThis'])(host);
  data.fieldOrders = require('./field/surveys/orders.json').map((c, i) => ({
    goal: c.goal,
    jobs: host.BraidEngineers.sites(i + 1).map(j => j.flag + ' · ' + j.label)
  }));
  const body = [
    "(function(){'use strict';",
    read('history.js'),
    read('rules.js'),
    read('map.js'),
    ...Object.entries(data).map(([k, value]) => 'const ' + k + '=' + JSON.stringify(value) + ';'),
    read('movie.js'),
    read('campaign.js'),
    '})();'
  ].join('\n');
  const filename = 'road-' + createHash('sha256').update(body).digest('hex').slice(0, 12) + '.js';
  write('bundle/web/' + filename, body);
  return filename;
};
