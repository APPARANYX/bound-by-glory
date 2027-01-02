// Makes sheets-ahead.json: the soldiers' sheets a battle is likely to draw, soonest needed first, for the game to
// load a few at a time before they are needed (actors.lua M.ahead). Run again when the sprites' clips change much.
// Usage: node sheets-ahead.cjs            every battle below, at most four at once (about two minutes)
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const BATTLES = [
    ['meeting', 7],
    ['meeting', 11],
    ['ardennes', 7],
    ['ardennes', 5],
    ['village', 7],
    ['village', 12],
    ['crossing', 7],
    ['port', 3]
  ],
  SECONDS = 90;

// One battle: each sheet drawn, by the tick it is first drawn in.
function battle(scenario, seed) {
  const atlases = {},
    sheets = [];
  for (const book of roleBooks) {
    atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
    for (const side of ['us', 'ge'])
      for (const c of Object.values(atlases[book].factions[side].clips)) sheets.push({ book, file: c.file });
  }
  const opts = {
    ...exported.labOptions(),
    ...exported.scenarios().get(scenario),
    scenario,
    seed,
    destruction: true,
    trueFlight: true
  };
  const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }), { URLSearchParams })('{}'),
    first = {};
  tick(JSON.stringify({ peek: true }));
  for (let t = 0; t < SECONDS * 10; t++)
    for (const view of JSON.parse(tick(JSON.stringify({ views: 6 }))).views)
      for (const man of view.m)
        if (man[4]) first[sheets[man[4] - 1].book + '/' + sheets[man[4] - 1].file] ??= t;
  return first;
}

if (process.argv[2]) console.log(JSON.stringify(battle(process.argv[2], +process.argv[3])));
else
  (async () => {
    const left = BATTLES.slice(),
      seen = new Map();
    const one = async () => {
      while (left.length) {
        const b = left.shift();
        const out = await new Promise((done, fail) =>
          execFile(process.execPath, [__filename, ...b], { maxBuffer: 1 << 24 }, (e, text) =>
            e ? fail(e) : done(text)
          )
        );
        for (const [name, t] of Object.entries(JSON.parse(out)))
          seen.set(name, [...(seen.get(name) || []), t]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, one));
    // Those two battles or more draw, by the earliest any did.
    const list = [...seen].filter(([, at]) => at.length > 1).map(([name, at]) => [name, Math.min(...at)]);
    list.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    fs.writeFileSync(
      path.join(__dirname, 'sheets-ahead.json'),
      JSON.stringify(
        list.map(e => e[0]),
        null,
        2
      ) + '\n'
    );
    console.log(list.length + ' sheets of ' + seen.size + ' seen');
  })();
