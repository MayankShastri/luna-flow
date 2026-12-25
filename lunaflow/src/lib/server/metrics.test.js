// node src/lib/server/metrics.test.js — self-check for the pure helpers (run from mycelial-hub/).
import assert from 'node:assert/strict';
import { days, heatLevels } from './metrics.js';

assert.deepEqual(days('2026-02-27', '2026-03-02'), ['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
assert.equal(days('2026-10-24', '2026-10-27').length, 4); // across a DST change in many zones
assert.deepEqual(heatLevels([0, 0, 0]), [0, 0, 0]);
assert.deepEqual(heatLevels([0, 1, 2, 3, 4]), [0, 1, 2, 3, 4]);
assert.deepEqual(heatLevels([0, 7]), [0, 1]);
console.log('metrics ok');
