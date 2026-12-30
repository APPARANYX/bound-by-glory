// Run from anywhere with Node. --inventory prints direct source signals for the migration.
// Source matches guide review. They cannot prove what a browser or a native binary executes.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Match an actual library, loader or package reference, not "Pixi" in historical prose.
const pixi = /\bPIXI\b|\bBraidPixiPainters\b|@pixi\/|\bpixi(?:\.js|[-/]braid|[-/]painters)|['"/]gl-layer\.js/;
const signals = {
  pixi,
  'host-hook': /\bBraidGL\b/,
  'lab-source': /['"][^'"\n]*\blab\.(?:html|js)\b/,
  'canvas-2d': /getContext\s*\(\s*['"]2d['"]|\bnew OffscreenCanvas\b/,
  'node-canvas': /@napi-rs\/canvas\b|require\(['"]canvas['"]\)/,
  'recording-context': /\b(?:createRecorder|artCanvasHost)\s*\(/,
  'native-canvas': /\b(?:canvas_ity|__cv|createCanvasHost)\b|canvas_ext\.(?:h|cpp)/
};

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
      (/\.(?:[cm]?js|ts|html|lua|script|cpp|hpp|h|sh|py)$/.test(file) ||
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
  if (page === 'braid/lab.html') assert(files.has('lab.js'), 'missing Lab entry point');
}

const inventory = [];
for (const file of [...sources('braid'), ...sources('tools/defold')].sort()) {
  const text = read(file);
  assert(!pixi.test(text) && !pixi.test(file), file + ' references the PixiJS renderer');
  if (group(file) !== 'test') assert(!signals['host-hook'].test(text), file + ' reads the Lab renderer');
  const kinds = Object.keys(signals).filter(kind => signals[kind].test(text));
  if (kinds.length) inventory.push({ file, group: group(file), kinds });
}
if (process.argv.includes('--inventory')) console.log(JSON.stringify(inventory, null, 2));
else console.log('Renderer checks passed. Use --inventory to list remaining source references.');
