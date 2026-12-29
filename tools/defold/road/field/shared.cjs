// Adapt the two shared map queries and the existing gun seats at build time.
// These edits affect only this instance, never the Quick Play worker.
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '../../../../braid');
const libs = [
  'braid',
  'tactics/core/tactics',
  'tactics/fire/tactics',
  'tactics/soldier/tactics',
  'tactics/squad/route-cover',
  'tactics/squad/mutual-support',
  'tactics/squad/tactics',
  'tactics/force/terrain-intel',
  'tactics/force/terrain-ledger',
  'tactics/force/tactics',
  'tactics/post/tactics',
  'tactics',
  'terrain-art',
  'terrain',
  'weapons',
  'nests',
  'presentation',
  'world'
];

function apply(body, match, replacement, count = 1) {
  if (body.split(match).length !== count + 1) throw Error('Campaign adapter needs review at ' + match);
  return body.replaceAll(match, () => replacement);
}
function source(name) {
  let text = fs.readFileSync(path.join(root, name + '.js'), 'utf8');
  if (name === 'world') return require('./studio/hooks.cjs')(text);
  if (name === 'terrain-art') return '(function(Image, location){' + text + '\n})()';
  if (name === 'terrain') {
    text = apply(
      text,
      'function path(ax, az, bx, bz, maxExpand, cost) {',
      'function path(ax, az, bx, bz, maxExpand, cost, allowed) {'
    );
    text = apply(
      text,
      'if (cellBlocked(nx, nz)) continue;',
      'if (cellBlocked(nx, nz)||allowed&&!allowed(nx+.5,nz+.5,cx+.5,cz+.5)) continue;'
    );
    text = apply(
      text,
      'segmentBlocked(cells[anchor].x,',
      '(allowed&&!allowed(cells[i].x,cells[i].z,cells[anchor].x,cells[anchor].z))||segmentBlocked(cells[anchor].x,'
    );
    const point = 'function free(x, z, margin, skip) {';
    const segment = 'function segmentBlocked(ax, az, bx, bz, pad) {';
    text = apply(text, point, point + '\n      if(opts.coast && z>opts.coast-(margin||0))return false;');
    text = apply(
      text,
      segment,
      segment + '\n      if(opts.coast && Math.max(az,bz)>opts.coast-(pad||0))return true;'
    );
  }
  if (name === 'nests') {
    text = apply(text, 'b.gun = { id: g.id, role, at:', 'b.gun = { id: g.id, role, baseHeading: g.a, at:');
    text = apply(text, 'at(g, g.heading, PLACE[', 'at(g, g.a, PLACE[', 4);
    text = apply(
      text,
      'b.x += (p.x - b.x) * k;\n      b.z += (p.z - b.z) * k;',
      'if (k===1) { b.x=p.x; b.z=p.z; }\n      else { b.x+=(p.x-b.x)*k; b.z+=(p.z-b.z)*k; }'
    );
  }
  return text;
}
module.exports = () => libs.map(source);
module.exports.source = source;
