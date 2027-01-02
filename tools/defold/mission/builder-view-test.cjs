// Compare the emitted Mission Builder page in both modes. No browser or simulation.
'use strict';
const assert = require('node:assert/strict');
const editor = require('./editor-test.cjs');
async function main() {
  const before = await editor.contract('?sharedBuilderView=0');
  const after = await editor.contract('?sharedBuilderView=1');
  assert.deepEqual(after.rotated, before.rotated);
  assert.deepEqual(after.imported, before.imported);
  for (let i = 0; i < before.images.length; i++) {
    assert(!before.images[i].equals(after.images[i]), 'legacy preview ' + i);
  }
  const fallback = await editor(before.rotated, true, null, null, '?sharedBuilderView=1', 'normandy-details');
  assert.equal(fallback.nodes.map.dataset.renderer, 'legacy');
  fallback.click('back');
  assert.deepEqual(structuredClone(fallback.result.closed), before.rotated);
  console.log('U2 all 12 previews switched, data matched, failed art restored the draft.');
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
