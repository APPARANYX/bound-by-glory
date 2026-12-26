#!/usr/bin/env node
// phone-perf fails a run it cannot judge (perf-summary.cjs blind). No browser.
const assert = require('node:assert/strict');
const { parse, blind } = require('./perf-summary.cjs');

assert.match(blind(parse('')), /0 PERF windows/);
assert.match(blind(parse('BRAID PERF FPS 30\n'.repeat(6))), /not found on any PERF line/);
assert.equal(blind({ windows: 5, missing: [] }), null);
console.log('phone-perf-check: ok');
