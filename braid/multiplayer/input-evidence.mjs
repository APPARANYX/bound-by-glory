// Local load evidence only. Hash the requests selected at the room tick,
// including idle/inactive seats and the warm-up prefix. No packet contents
// or identities are emitted. A matching hash is not a world-state proof.
import { createHash } from 'node:crypto';

export function inputEvidence(round) {
  const hash = createHash('sha256').update('braid-selected-input-v1\n');
  let rows = [],
    lastTick = 0;
  function record(id, kind, p, pressed) {
    rows.push(
      kind === 'input'
        ? [id, kind, p.seq, p.x, p.z, p.aim, p.stance, !!pressed, !!p.steady, !!p.sprint, !!p.treat]
        : [id, kind]
    );
  }
  function finish(tick) {
    if (tick !== lastTick + 1) throw new Error('Non-contiguous input evidence ticks');
    lastTick = tick;
    // Canonical order independent of connection arrival order. Each seat has
    // a distinct body index; the room owns that invariant.
    rows.sort((a, b) => a[0] - b[0]);
    hash.update(JSON.stringify([round, tick, rows]) + '\n');
    const result = {
      version: 1,
      round,
      tick,
      seats: rows.length,
      selected: rows.filter(row => row[1] === 'input').length,
      historySha256: hash.copy().digest('hex')
    };
    rows = [];
    return result;
  }
  return { record, finish };
}
