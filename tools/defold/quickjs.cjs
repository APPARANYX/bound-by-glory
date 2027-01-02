// Extender passes .c files to its C++ driver. Keep QuickJS translation units
// out of src. Compile each as C and supply a static archive per desktop ABI.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const targets = {
  'arm64-osx': 'aarch64-macos.11.0',
  'x86_64-osx': 'x86_64-macos.10.15',
  'x86_64-linux': 'x86_64-linux-gnu.2.17'
};
const units = ['quickjs', 'cutils', 'dtoa', 'libregexp', 'libunicode'];
const archive = 'libbraidqjs.a';

function compile(source, dest, target) {
  const zig = process.env.ZIG || 'zig';
  const cwd = path.resolve(source);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-qjs-'));
  try {
    const objects = units.map(unit => {
      const obj = path.join(temp, unit + '.o');
      execFileSync(
        zig,
        [
          'cc',
          '-target',
          target,
          '-c',
          '-O2',
          '-g0',
          '-fwrapv',
          '-fPIC',
          '-std=gnu11',
          '-D_GNU_SOURCE',
          '-DCONFIG_VERSION="2025-09-13"',
          unit + '.c',
          '-o',
          obj
        ],
        { cwd, stdio: 'inherit' }
      );
      return obj;
    });
    execFileSync(zig, ['ar', 'rcs', dest, ...objects], { stdio: 'inherit' });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function install(write, tmp, source) {
  const read = name => fs.readFileSync(path.join(source, name));
  if (read('VERSION').toString().trim() !== '2025-09-13') throw Error('Expected QuickJS 2025-09-13');
  fs.mkdirSync(path.join(tmp, 'braidsim/src'), { recursive: true });
  write('braidsim/ext.manifest', 'name: BraidSim\n');
  write('braidsim/src/braid_ext.cpp', fs.readFileSync(path.join(__dirname, 'braid_ext.cpp')));
  // The painter's Canvas 2D: canvas_ext.cpp over canvas_ity (ISC, vendored with BRAID's sRGB and
  // sampling changes marked in it).
  write('braidsim/src/canvas_ext.cpp', fs.readFileSync(path.join(__dirname, 'canvas_ext.cpp')));
  write('braidsim/src/canvas_ext.h', fs.readFileSync(path.join(__dirname, 'canvas_ext.h')));
  write('braidsim/src/canvas_ity.hpp', fs.readFileSync(path.join(__dirname, 'vendor', 'canvas_ity.hpp')));
  // The terrain sheets come as PNG bytes and are decoded on the painter's thread (stb_image, public domain).
  write('braidsim/src/stb_image.h', fs.readFileSync(path.join(__dirname, 'vendor', 'stb_image.h')));
  write('braidsim/src/quickjs.h', read('quickjs.h'));
  write('braidsim/LICENSE', read('LICENSE'));
  for (const [platform, target] of Object.entries(targets)) {
    const dir = path.join(tmp, 'braidsim/lib', platform);
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, archive);
    const prebuilt = path.join(source, 'lib', platform, archive);
    if (fs.existsSync(prebuilt)) fs.copyFileSync(prebuilt, dest);
    else compile(source, dest, target);
    const data = fs.readFileSync(dest);
    if (
      data.length < 1024 ||
      data.toString('ascii', 0, 8) !== '!<arch>\n' ||
      !data.includes('JS_NewRuntime') ||
      !data.includes('JS_Eval')
    ) {
      throw Error('Invalid QuickJS archive for ' + platform);
    }
  }
}
module.exports = { install };
