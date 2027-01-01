'use strict';
// Every letter the HUD writes is in the font that draws it. A letter that is not there shows as a ~.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FONTS } = require('./live.cjs');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const extra = font => new Set(FONTS[font].match(/extra_characters: "(.*)"/)[1]);
// Comment lines are not drawn.
const letters = f =>
  new Set(
    read(f)
      .split('\n')
      .filter(l => !/^\s*(\/\/|\/?\*|--)/.test(l))
      .join('')
      .match(/[^\x00-\x7f]/g)
  );

const gui = read('hud.gui');
// The one line and the dials are drawn in "hud", the hints and menus in "default".
for (const [name, font, files] of [
  ['hud', 'fonts/hud.font', ['battle.js', 'hud.gui_script']],
  ['default', 'fonts/text.font', ['player.js', 'live.script']]
]) {
  assert.ok(gui.includes(`fonts { name: "${name}" font: "/${font}" }`), name);
  for (const f of files)
    assert.deepEqual(
      [...letters(f)].filter(c => !extra(font).has(c)),
      [],
      `${f} writes letters that ${font} does not have`
    );
}
assert.ok(letters('player.js').has('\u00f6') && letters('battle.js').has('\u00d6'));
console.log('The HUD has every letter it writes');
