// Run: node src/lib/widgets/deadlines/when.test.js
import assert from 'node:assert/strict';
import { relDay, urgency, daysUntil, summary } from './when.js';

const t = '2026-09-28'; // Monday
assert.equal(relDay('2026-09-26', t), 'Overdue 2d');
assert.equal(relDay(t, t), 'Today');
assert.equal(relDay('2026-09-29', t), 'Tomorrow');
assert.equal(relDay('2026-10-02', t), 'Fri');
assert.equal(relDay('2026-10-05', t), 'in 7 days');
assert.equal(daysUntil('2026-03-30', '2026-03-28'), 2); // across a DST change
assert.deepEqual([-2, 0, 1, 3, 4].map(urgency), ['bad', 'bad', 'warn', 'warn', 'calm']);
assert.deepEqual(summary([{ day: '2026-09-26' }, { day: t }, { day: '2026-09-30' }, { day: '2026-10-09' }], t), { overdue: 1, today: 1, week: 1 });
console.log('deadlines when ok');
