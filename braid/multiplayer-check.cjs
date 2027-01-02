// Included by the existing BRAID offline CI glob. Socket and TLS integration
// run in the dedicated npm package, which also installs the ws transport.
'use strict';
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
for (const test of [
  'runtime-check.cjs',
  'room-check.mjs',
  'snapshot-control-check.mjs',
  'snapshot-wide-check.mjs',
  'assigned-check.mjs',
  'controller-check.mjs',
  'load-window-check.mjs',
  'input-evidence-check.mjs',
  'tick-boundary-check.mjs',
  'voice-check.cjs',
  'client-check.mjs'
]) {
  execFileSync(process.execPath, [join(__dirname, 'multiplayer', test)], { stdio: 'inherit' });
}
