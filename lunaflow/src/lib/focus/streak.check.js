// node src/lib/focus/streak.check.js
import assert from 'node:assert';
import { streak } from './streak.js';

const s = (...d) => new Set(d);
assert.deepEqual(streak(s(), '2026-09-28'), { current: 0, longest: 0 });
assert.deepEqual(streak(s('2026-09-26', '2026-09-27'), '2026-09-28'), { current: 2, longest: 2 }); // today pending
assert.deepEqual(streak(s('2026-09-28', '2026-09-27', '2026-09-20', '2026-09-21', '2026-09-22'), '2026-09-28'), { current: 2, longest: 3 });
assert.deepEqual(streak(s('2026-09-25'), '2026-09-28'), { current: 0, longest: 1 });
assert.deepEqual(streak(s('2026-02-28', '2026-03-01'), '2026-03-01'), { current: 2, longest: 2 });
console.log('streak ok');
