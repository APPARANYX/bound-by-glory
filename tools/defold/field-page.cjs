// Keep the generated HTML5 bundle self-contained on a branch preview or a local server.
const fs = require('node:fs');
const path = require('node:path');
module.exports = function fieldPage(roadBundle = 'road.js') {
  const read = (name, encoding = 'utf8') => fs.readFileSync(path.join(__dirname, 'field-' + name), encoding);
  const css = (read('menu.css') + '\n' + read('studio.css'))
    .replace('TITLE_WEBP', () => read('title.webp', 'base64'))
    .replace('PORTRAITS_WEBP', () => read('portraits.webp', 'base64'))
    .replace('LOGO_PNG', () => read('logo.png', 'base64'));
  return `<style>${css}</style>
<main id="field-menu" hidden aria-label="Bound by Glory"></main>
<script>
(function () {
${read('chart.js')}
${read('kit.js')}
${read('whiskers.js')}
${read('uniform.js')}
${read('roster.js')}
${read('ears.js')}
${read('hair.js')}
${read('face.js')
  .replace('FACES_WEBP', () => read('faces.webp', 'base64'))
  .replace('ARMIES_WEBP', () => read('armies.webp', 'base64'))
  .replace('GERMAN_WEBP', () => read('german.webp', 'base64'))
  .replace('BRITISH_WEBP', () => read('british.webp', 'base64'))
  .replace('SOVIET_WEBP', () => read('soviet.webp', 'base64'))
  .replace('WOMEN_WEBP', () => read('women.webp', 'base64'))}
${read('studio.js')}
${read('score.js')}
${read('engineer.js')}
${read('missions.js')}
${read('page.js')
  .replace('SCORE_CONFIG', () => JSON.stringify(require('./field-score.json')))
  .replace('ROAD_BUNDLE', () => roadBundle)}
})();
</script>`;
};
