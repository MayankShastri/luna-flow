// Run from mycelial-hub/: node src/lib/widgets/semester/semester.test.js
// @ts-nocheck — assertion script, nulls are the point
import assert from 'node:assert/strict';
import { semester, streaks } from '../../server/metrics.js';
import { ticks } from '../../charts/format.js';

const s = { semester_name: 'Sem 3', semester_start: '2026-07-20', semester_end: '2026-11-30' }; // Mon .. Mon
assert.equal(semester({ ...s, semester_start: '' }), null);
assert.deepEqual(
	(({ week, weeks, pct, daysLeft, status }) => ({ week, weeks, pct, daysLeft, status }))(semester(s, '2026-09-28')),
	{ week: 11, weeks: 20, pct: 53, daysLeft: 63, status: 'current' }
);
assert.equal(semester(s, '2026-07-01').status, 'upcoming');
assert.equal(semester(s, '2026-07-01').week, 0);
assert.equal(semester(s, '2026-12-05').daysLeft, 0);

const day = (score) => ({ score });
// inactive today doesn't break the streak; longest counts the earlier run
assert.deepEqual(streaks({ '2026-01-01': day(1), '2026-01-02': day(1), '2026-01-03': day(1), '2026-01-04': day(0), '2026-01-05': day(2), '2026-01-06': day(0) }), { active: 4, current: 1, longest: 3 });
assert.deepEqual(streaks({}), { active: 0, current: 0, longest: 0 });

assert.deepEqual(ticks(13.2), [0, 5, 10, 15]);
assert.deepEqual(ticks(3, true), [0, 1, 2, 3]);
assert.deepEqual(ticks(100, true), [0, 25, 50, 75, 100]);
console.log('ok');
