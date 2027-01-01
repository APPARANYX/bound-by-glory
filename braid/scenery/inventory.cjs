'use strict';
// Authoring audit only. Keep the world, editor, and renderer independent of this proposed index.
const assert = require('node:assert/strict');
const catalog = require('./families.cjs');

function audit({ definitions, aliases, exclusions }, rows) {
  const ids = new Map(),
    names = new Set(),
    redirects = new Map(),
    omitted = new Map(),
    picker = [];
  for (const d of definitions) {
    assert.equal(typeof d.id, 'string', 'missing ID');
    assert.match(d.id, /^[a-z][a-z0-9-]*$/);
    assert(!ids.has(d.id), 'duplicate ID ' + d.id);
    assert(
      ['physical', 'composite', 'decorative', 'reference'].includes(d.kind),
      'missing classification ' + d.id
    );
    ids.set(d.id, d);
    if (d.kind === 'reference') continue;
    const name = d.label.trim().toLowerCase();
    assert(name && !names.has(name), 'duplicate picker ' + name);
    names.add(name);
    picker.push({ id: d.id, label: d.label });
  }
  const free = key => {
    assert(
      typeof key === 'string' && key.trim() && !ids.has(key) && !redirects.has(key) && !omitted.has(key),
      'collision ' + key
    );
  };
  for (const e of exclusions) {
    free(e.key);
    assert(e.owner?.trim(), 'missing owner ' + e.key);
    assert(e.reason?.trim(), 'missing reason ' + e.key);
    omitted.set(e.key, e);
  }
  for (const [key, to, variant] of aliases) {
    free(key);
    redirects.set(key, { to, variant });
  }
  function resolve(key) {
    const seen = new Set();
    let variant;
    while (redirects.has(key)) {
      assert(!seen.has(key), 'alias cycle ' + key);
      seen.add(key);
      const edge = redirects.get(key);
      if (edge.variant) {
        assert(!variant || variant === edge.variant, 'variant collision ' + key);
        variant = edge.variant;
      }
      key = edge.to;
    }
    return ids.has(key) ? { id: key, ...(variant ? { variant } : {}) } : null;
  }
  // Check even unreachable aliases, including legacy chains not in the sampled scenes.
  for (const key of redirects.keys()) assert(resolve(key), 'unknown target for ' + key);
  const bySourceId = Object.create(null);
  const resolved = [],
    excluded = [],
    unresolved = [],
    counts = Object.create(null),
    keys = new Set();
  for (const row of rows) {
    const { source, key, count } = row;
    const token = JSON.stringify([source, key]);
    assert(source && key && !keys.has(token), 'source collision ' + token);
    keys.add(token);
    assert(Number.isSafeInteger(count) && count > 0, 'invalid count ' + token);
    const entry = resolve(key);
    const c = (counts[source] ??= { references: 0, keys: 0, ids: new Set(), excluded: 0, unresolved: 0 });
    c.references += count;
    c.keys++;
    if (entry) {
      c.ids.add(entry.id);
      const bucket = (bySourceId[source] ??= Object.create(null));
      bucket[entry.id] = (bucket[entry.id] ?? 0) + count;
      resolved.push({ ...row, ...entry });
    } else if (omitted.has(key)) {
      excluded.push({ ...row, ...omitted.get(key) });
      c.excluded += count;
    } else {
      unresolved.push(row);
      c.unresolved += count;
    }
  }
  for (const c of Object.values(counts)) c.ids = c.ids.size;
  const totals = {
    references: rows.reduce((n, r) => n + r.count, 0),
    sourceKeys: keys.size,
    resolvedKeys: resolved.length,
    excludedKeys: excluded.length,
    unresolvedKeys: unresolved.length,
    ids: new Set(resolved.map(r => r.id)).size,
    picker: picker.length
  };
  return { totals, counts, bySourceId, definitions, picker, resolved, excluded, unresolved };
}
module.exports = { audit, catalog, sources: require('./sources.cjs') };
