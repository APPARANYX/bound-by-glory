// Run from anywhere with Node. --inventory prints direct source signals for the migration.
// Source matches guide review. They cannot prove what a browser or a native binary executes.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Match an actual library, loader or package reference, not "Pixi" in historical prose.
const pixi = /\bPIXI\b|\bBraidPixiPainters\b|@pixi\/|\bpixi(?:\.js|[-/]braid|[-/]painters)|['"/]gl-layer\.js/;
const signals = {
  pixi,
  'host-hook': /\bBraidGL\b/,
  'lab-source':
    /\b(?:read|source)\(\s*['"`]lab['"`]\s*\)|['"`](?:[^'"`\s]*\/)?lab\.(?:html|js)(?:[?#][^'"`\s]*)?['"`]/,
  'canvas-2d':
    /(?:\bgetContext|\[\s*['"`]getContext['"`]\s*\])\s*(?:\?\.\s*)?\(\s*['"`]2d['"`]|\bnew\s+(?:\w+\.)?OffscreenCanvas\b/,
  'node-canvas': /@napi-rs\/canvas\b|require\(['"]canvas['"]\)/,
  'recording-context': /\b(?:createRecorder|artCanvasHost)\s*\(/,
  'native-canvas': /\b(?:canvas_ity|__cv|createCanvasHost)\b|canvas_ext\.(?:h|cpp)/
};

// Audit a generated live Defold project independently from the source tree.
// Never execute the project or interpret a WebGL display as a 2D dependency.
function generated(file, text, desktop, retired) {
  // An explanatory comment in the shared paint protocol names the desktop
  // implementation. Require a bridge symbol, quoted import or actual file.
  const kinds = Object.keys(signals).filter(kind =>
    kind === 'native-canvas'
      ? /\b(?:canvas_ity|__cv|createCanvasHost)\b|["'<][^"'<>\s]*canvas_ext\.(?:h|cpp)["'>]/.test(text)
      : signals[kind].test(text)
  );
  const entry = path.posix.basename(file);
  assert(!/^lab\.(?:html|js)$/i.test(entry), file + ' staged a Lab entry');
  assert(!pixi.test('/' + file) && !kinds.includes('pixi'), file + ' packaged a retired library');
  for (const kind of ['lab-source', 'host-hook', 'node-canvas'])
    assert(!kinds.includes(kind), file + ' contains ' + kind);
  if (/^(?:canvas_ext\.(?:h|cpp)|canvas_ity\.hpp)$/.test(entry) && !kinds.includes('native-canvas'))
    kinds.push('native-canvas');
  if (!desktop) assert(!kinds.includes('native-canvas'), file + ' packaged the desktop adapter');
  if (retired) assert(!kinds.length, file + ' still uses ' + kinds.join(', '));
  return kinds.sort();
}

// Both lazy entry points must still be reachable. Omitting their bundles
// from an export would otherwise make the 2D inventory look healthier.
function checkMenu(page, campaigns) {
  assert(/\bsrc\s*=\s*['"]mission-builder\.html['"]/.test(page), 'Missing mission builder link');
  const match = /\.src\s*=\s*['"](road-[a-f0-9]{12}\.js)['"]/.exec(page);
  assert(match, 'Missing campaign link');
  assert(campaigns.has(match[1]), 'Missing campaign bundle ' + match[1]);
  assert.equal(campaigns.get(match[1]), match[1].slice(5, 17), 'Campaign bundle content changed');
}

// A complete directory can still produce a build without its menus or
// factories if the engine resource roots or bootstrap settings change.
function checkBootstrap(project) {
  const settings = new Map();
  let section = '';
  for (const raw of project.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('[')) section = line;
    const pair = /^(\w+)\s*=\s*(.*)$/.exec(line);
    if (pair) settings.set(section + '.' + pair[1], pair[2]);
  }
  for (const [key, root] of [
    ['[project].custom_resources', '/data'],
    ['[project].bundle_resources', '/bundle']
  ]) {
    const paths = (settings.get(key) || '').split(',').map(p => p.trim());
    assert(paths.includes(root), key + ' missing ' + root);
  }
  assert.equal(settings.get('[html5].htmlfile'), '/page.html', 'Wrong HTML5 shell');
  assert.equal(settings.get('[bootstrap].main_collection'), '/main.collectionc', 'Wrong scene');
  assert.equal(settings.get('[bootstrap].render'), '/fx/braid.renderc', 'Wrong render setup');
}

const bootstrap = `[project]
custom_resources = /data, /more
bundle_resources = /bundle
[bootstrap]
main_collection = /main.collectionc
render = /fx/braid.renderc
[html5]
htmlfile = /page.html`;
checkBootstrap(bootstrap);
for (const path of ['/data', '/bundle', '/page.html', '/main.collectionc', '/fx/braid.renderc'])
  assert.throws(() => checkBootstrap(bootstrap.replace(path, path + '-old')), assert.AssertionError);
assert.throws(() => checkBootstrap(bootstrap.replace('[project]', '[display]')), /custom_resources/);

// Follow the links emitted by project.cjs. A directory full of unreferenced
// scripts would otherwise pass even if the HUD or view never starts.
const sceneLinks = new Map([
  ['main.collection', [/^\s*instances\s*\{\s*id:\s*"view"\s+prototype:\s*"\/view\.go"/m]],
  [
    'view.go',
    [
      /^\s*components\s*\{\s*id:\s*"view"\s+component:\s*"\/view\.script"/m,
      /^\s*components\s*\{\s*id:\s*"hud"\s+component:\s*"\/hud\.gui"/m
    ]
  ],
  ['hud.gui', [/^\s*script:\s*"\/hud\.gui_script"/m]],
  ['fx/braid.render', [/^\s*script:\s*"\/fx\/braid\.render_script"/m]]
]);
function checkScene(file, text) {
  for (const link of sceneLinks.get(file) || [])
    assert.match(text, link, file + ' disconnected a live component ' + link);
}
const exampleView =
  'components { id: "view" component: "/view.script" }\ncomponents { id: "hud" component: "/hud.gui" }';
checkScene('view.go', exampleView);
for (const old of ['"view"', '"hud"', '/view.script', '/hud.gui'])
  assert.throws(() => checkScene('view.go', exampleView.replace(old, 'other')), /disconnected/);
assert.throws(() => checkScene('hud.gui', '# script: "/hud.gui_script"'), /disconnected/);
assert.throws(() => checkScene('fx/braid.render', 'script: "/fx/stale.render_script"'), /disconnected/);
assert.throws(
  () => checkScene('main.collection', 'instances { id: "old" prototype: "/view.go" }'),
  /disconnected/
);

function auditProject(dir, desktop, retired) {
  assert(dir && !dir.startsWith('--'), 'Supply the path to a generated live project');
  const required = new Set([
    'game.project',
    ...sceneLinks.keys(),
    'hud.gui_script',
    'fx/braid.render_script',
    'view.script',
    'page.html',
    'data/battle.js',
    'data/road-battle.js',
    'bundle/web/mission-builder.html'
  ]);
  if (!retired) required.add('data/page-paint.js');
  if (desktop) required.add('braidsim/src/braid_ext.cpp');
  const findings = [],
    campaigns = new Map();
  let page;
  function visit(parent) {
    for (const item of fs.readdirSync(path.join(dir, parent), { withFileTypes: true })) {
      const file = path.posix.join(parent, item.name);
      assert(!item.isSymbolicLink(), 'Audit a materialized project without symlinks: ' + file);
      if (item.isDirectory()) visit(file);
      else if (
        item.isFile() &&
        /\.(?:[cm]?js|html?|lua|script|gui|gui_script|render_script|render|go|collection|cpp|hpp|h|project|manifest|json)$/i.test(
          file
        )
      ) {
        const text = fs.readFileSync(path.join(dir, file), 'utf8');
        checkScene(file, text);
        if (file === 'game.project') checkBootstrap(text);
        if (file === 'page.html') page = text;
        if (/^bundle\/web\/road-[a-f0-9]{12}\.js$/.test(file)) {
          assert(text.trim(), file + ' is empty');
          campaigns.set(item.name, createHash('sha256').update(text).digest('hex').slice(0, 12));
        }
        if (required.has(file)) {
          assert(text.trim(), file + ' is empty');
          required.delete(file);
        }
        const kinds = generated(file, text, desktop, retired);
        if (kinds.length) findings.push({ file, group: 'generated', kinds });
      }
    }
  }
  visit('');
  assert(!required.size, 'Incomplete live project. Missing ' + [...required].join(', '));
  checkMenu(page, campaigns);
  return findings.sort((a, b) => a.file.localeCompare(b.file, 'en'));
}

for (const [file, text] of [
  ['bundle/web/lab.html', ''],
  ['bundle/web/gl-layer.js', ''],
  ['data/battle.js', "fetch('./lab.js?v=212')"],
  ['page.html', '<script src="vendor/pixi-braid.min.js"></script>'],
  ['bundle/web/mission-builder.html', 'window.BraidGL'],
  ['package-lock.json', '"@napi-rs/canvas"'],
  ['braidsim/src/canvas_ity.hpp', ''],
  ['data/road-battle.js', 'createCanvasHost(__cv)']
])
  assert.throws(() => generated(file, text, false, false), assert.AssertionError);
assert.deepEqual(generated('data/battle.js', '/* see canvas_ext.cpp */', false, true), []);
assert.deepEqual(generated('page.html', "display.getContext('webgl2')", false, true), []);
assert.deepEqual(generated('data/battle.js', 'createCanvasHost(__cv)', true, false), ['native-canvas']);
for (const text of [
  "g.getContext('2d')",
  'new OffscreenCanvas(1, 1)',
  'new self.OffscreenCanvas(1,1)',
  "screen['getContext']?.('2d', opts)",
  'screen.getContext(`2d`)',
  'createRecorder(true)',
  '__cv.output(id)'
])
  assert.throws(() => generated('data/battle.js', text, true, true), assert.AssertionError);

const menu = `<iframe src="mission-builder.html"></iframe> script.src='road-0123456789ab.js'`;
const complete = new Map([['road-0123456789ab.js', '0123456789ab']]);
checkMenu(menu, complete);
assert.throws(() => checkMenu(menu, new Map()), /Missing campaign bundle/);
assert.throws(
  () => checkMenu(menu.replace('mission-builder.html', ''), complete),
  /Missing mission builder link/
);
assert.throws(() => checkMenu(menu.replace('.src', ''), complete), /Missing campaign link/);
assert.throws(() => checkMenu(menu, new Map([['road-0123456789ab.js', 'abcdef012345']])), /content changed/);

const projectIndex = process.argv.indexOf('--project');
if (projectIndex >= 0) {
  const project = auditProject(
    process.argv[projectIndex + 1],
    process.argv.includes('--desktop'),
    process.argv.includes('--require-retired')
  );
  console.log(JSON.stringify(project, null, 2));
  return;
}
assert(!process.argv.includes('--require-retired') && !process.argv.includes('--desktop'), 'Use --project');

function group(file) {
  if (/\/(?:package(?:-lock)?\.json)$/.test(file)) return 'package';
  if (/(?:-check|-test|\/test|\/screen-parity)\.cjs$/.test(file)) return 'test';
  if (/^braid\/(?:lab\.|index\.html|.*-bench\.js|gl-layer|pixi-painters|vendor\/)/.test(file)) return 'lab';
  if (/\.(?:cjs|mjs|sh|py)$/.test(file)) return 'tool';
  return file.startsWith('braid/') ? 'shared' : 'game';
}

function* sources(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) yield* sources(file);
    else if (
      entry.isFile() &&
      file !== 'braid/renderer-check.cjs' &&
      (/\.(?:[cm]?js|ts|html|lua|script|gui|gui_script|render_script|render|go|collection|cpp|hpp|h|sh|py)$/.test(
        file
      ) ||
        /\/package(?:-lock)?\.json$/.test(file))
    )
      yield file;
  }
}

function checkPreview(file, text) {
  // Match the retired staging directory, old PHP selector and direct Lab links.
  const commands = text.replace(/^\s*#.*$/gm, '');
  const staged = /\bbraid(?:\/|Lab\b|=1\b)|\$_GET\[['"]braid['"]\]|\b(?:cp|rsync)\b[^\n]*\sbraid\s/i;
  assert(!staged.test(commands), file + ' would republish the BRAID Lab');
}

for (const file of [
  '.github/workflows/deploy-50webs-preview.yml',
  '.github/workflows/preview-on-demand.yml',
  'preview.php'
])
  checkPreview(file, read(file));

for (const bad of ['cp -r braid .preview/', 'mkdir .preview/braid/', "$_GET['braid']", '/braid/lab.html'])
  assert.throws(() => checkPreview('fixture', bad), assert.AssertionError);
checkPreview('fixture', 'cp labs/vehicle-animation-lab.html .preview/labs/');
for (const bad of ["require('pixi.js')", 'vendor/pixi-braid.min.js', '"gl-layer.js?v=28"', 'window.PIXI'])
  assert.match(bad, pixi);
assert.doesNotMatch("canvas.getContext('webgl2')", signals['canvas-2d']);

for (const example of [
  "read('lab.js')",
  "read('lab')",
  "source('lab')",
  "require('../../braid/lab.js')",
  'src="lab.html?v=5"'
])
  assert.match(example, signals['lab-source']);
assert.doesNotMatch("// The Lab's old lab.js draw order", signals['lab-source']);

// Until the local reference Lab retires, every script in its load list must
// still exist and parse without the old loader. No browser globals are executed.
for (const page of ['braid/lab.html', 'braid/index.html']) {
  const scripts = [...read(page).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const files = new Set();
  for (const [, attrs, body] of scripts) {
    const src = /\bsrc=["']([^"'?#]+)/i.exec(attrs)?.[1];
    if (src) files.add(src);
    new vm.Script(src ? read('braid/' + src) : body, { filename: src || page });
  }
  assert(files.has('atlas.js') && files.has('world.js'), page + ' lost its shared scripts');
  if (page === 'braid/lab.html') {
    assert(read(page).includes('value="twin-valleys"'), 'Missing Twin Valleys option');
    const entry = read('braid/lab.js');
    const blur = entry.indexOf('if (CONE_BLUR) drawBlindSoft()');
    const lens = entry.indexOf('cameraView.paint(');
    const hud = entry.indexOf('if (HIT_FEEL) drawFeel()');
    assert(blur >= 0 && blur < lens && lens < hud, 'Camera pass must follow blur and precede feedback');
    const order = [...files];
    const globals = {};
    for (const [file, key] of [
      ['battle-setup.js', 'BraidSetup'],
      ['daylight.js', 'BraidDaylight'],
      ['player-view.js', 'BraidPlayerView'],
      ['worker-view.js', 'BraidWorkerView'],
      ['roof-view.js', 'BraidRoofView'],
      ['pose-cache.js', 'BraidPoseCache'],
      ['ground-marks.js', 'BraidGroundMarks'],
      ['camera-view.js', 'BraidCameraView'],
      ['squad-symbols.js', 'BraidSquadSymbols']
    ]) {
      assert(
        files.has(file) && order.indexOf(file) < order.indexOf('lab.js'),
        file + ' must load before lab.js'
      );
      vm.runInNewContext(read('braid/' + file), globals, { filename: file });
      assert(globals[key], file + ' missing ' + key);
    }
    for (const name of ['simApply', 'briefOf', 'renderBrief'])
      assert.equal(typeof globals.BraidWorkerView[name], 'function');
    assert.equal(typeof globals.BraidDaylight, 'function');
    assert.equal(typeof globals.BraidPlayerView.createMemory, 'function');
    assert.equal(typeof globals.BraidPlayerView.scanFeedback, 'function');
    assert.equal(typeof globals.BraidSquadSymbols.spreadIcons, 'function');
    const { scenarios, battleOptions } = globals.BraidSetup;
    assert(scenarios.meeting && scenarios.ardennes && scenarios.trench, 'Missing standard scenarios');
    for (const [id, row] of Object.entries(scenarios)) {
      const opts = battleOptions({ scenario: id, seed: 7 });
      assert.equal(opts.scenario, id);
      assert.equal(opts.seed, 7);
      for (const key of ['squads', 'enemySquads', 'perSquad']) assert.equal(opts[key], row[key]);
    }
    const input = { scenario: 'meeting', seed: 7 };
    const baseline = battleOptions(input);
    const alternate = battleOptions({ ...input, comparing: true, variant: 'cautious' });
    assert.equal(baseline.doctrine, null);
    assert.equal(alternate.doctrine, globals.BraidSetup.doctrines.cautious.doctrine);
    assert.equal(battleOptions({ ...input, search: '?general=off' }).axisLedger, false);
    assert.deepEqual(battleOptions(input), baseline, 'A comparison leaked into the default settings');
  }
}

// Keep the migrated fixture and pixel helpers independent of drawing surfaces.
const noRaster = new Set([
  'tools/defold/climate-air-fixture.cjs',
  'tools/defold/dust-spec-test.cjs',
  'tools/defold/pollen-spec-test.cjs',
  'tools/defold/smoke-test.cjs',
  'tools/defold/read-png.cjs',
  'tools/defold/live.cjs',
  'tools/defold/road/field/crew.cjs',
  'tools/defold/role-pixels.cjs',
  'tools/defold/truck-pack.cjs',
  'tools/defold/fx-pixels.cjs',
  'tools/defold/haze-pixels.cjs',
  'tools/defold/road/movie.js',
  'tools/defold/half-sheet.cjs',
  'tools/defold/mission/terrain-plan.js',
  'tools/defold/mission/view-plan.js',
  'tools/defold/webp-sheet.cjs',
  'tools/defold/pixel-readback.cjs',
  'tools/defold/tanks-test.cjs',
  'tools/defold/project-pixels.cjs',
  'tools/defold/project-pixels-test.cjs',
  'tools/defold/test.cjs',
  'tools/defold/road/field/crew-test.cjs',
  'tools/defold/screen-pixels-test.cjs',
  'tools/defold/fog-mask.cjs'
]);
const inventory = [];
for (const file of [...sources('braid'), ...sources('tools/defold')].sort()) {
  const text = read(file);
  assert(!pixi.test(text) && !pixi.test(file), file + ' references the PixiJS renderer');
  if (group(file) !== 'test') assert(!signals['host-hook'].test(text), file + ' reads the Lab renderer');
  if (file !== 'braid/index.html' && file !== 'braid/lab.html')
    assert(!signals['lab-source'].test(text), file + ' depends on the Lab entry point');
  const kinds = Object.keys(signals).filter(kind => signals[kind].test(text));
  if (noRaster.has(file))
    assert(!kinds.includes('node-canvas') && !kinds.includes('canvas-2d'), file + ' needs a raster surface');
  if (kinds.length) inventory.push({ file, group: group(file), kinds });
}
if (process.argv.includes('--inventory')) console.log(JSON.stringify(inventory, null, 2));
else console.log('Renderer checks passed. Use --inventory to list remaining source references.');
