const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(require.resolve('./field-chart.js'), 'utf8');
const layout = vm.runInNewContext(source + '\nfieldChartLayout');
const cases = [];
for (const size of [500, 1200]) {
  const mid = size / 2;
  const snapshot = {
    size,
    side: 0,
    chart: {},
    objectives: [{ x: mid, z: mid, r: 12, id: 'A' }],
    contacts: [{ x: mid, z: mid + 5, source: 'seen', age: 0.1 }],
    groups: [{ id: 'a', at: [mid, mid] }, { id: 'b', at: [mid, mid] }, { id: 'no-fix' }],
    hq: [mid, mid],
    posts: [[mid, mid, true]],
    vehicles: [[mid, mid, 'tank']]
  };
  const before = JSON.stringify(snapshot);
  const chart = layout(snapshot);
  assert.equal(chart.X(0), 40);
  assert.equal(chart.Y(size), 40);
  assert.equal(chart.X(mid), 512);
  assert.equal(chart.Y(mid), 512);
  assert.deepEqual(
    Array.from(chart.hits, h => h.id),
    ['a', 'b']
  );
  assert.equal(chart.leaders.length, 5);
  const centres = [...chart.hits.map(h => [h.x, h.y]), chart.headquarters, ...chart.flags, ...chart.motors];
  assert.equal(new Set(centres.map(p => p.join(','))).size, 5);
  for (const [i, [a, b, x, y]] of chart.leaders.entries()) {
    assert.equal(a, 512);
    assert.equal(b, 512);
    assert.equal(x, centres[i][0]);
    assert.equal(y, centres[i][1]);
  }
  assert.equal(JSON.stringify(layout(snapshot)), JSON.stringify(chart));
  assert.equal(JSON.stringify(snapshot), before);
  cases.push(snapshot, {
    ...snapshot,
    groups: [],
    hq: null,
    posts: [],
    vehicles: [],
    contacts: [],
    objectives: []
  });
}
module.exports = function compareChart(createCanvas) {
  if (!process.env.CHART_CONTROL) return;
  function render(text, snapshot) {
    const draw = vm.runInNewContext(text + '\nfieldChart');
    const canvas = createCanvas(1, 1);
    const hits = draw(canvas, snapshot, 'b');
    return [JSON.stringify(hits), canvas.toBuffer('image/png')];
  }
  const control = fs.readFileSync(process.env.CHART_CONTROL, 'utf8');
  for (const snapshot of cases) {
    const [hits, image] = render(source, snapshot),
      [old, ref] = render(control, snapshot);
    assert.equal(hits, old);
    assert(image.equals(ref), 'chart pixels changed');
  }
};
console.log('Chart projection, counters, leaders and snapshot isolation passed');
