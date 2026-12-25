// Run: node src/lib/habits/stats.test.js
import assert from 'node:assert/strict';
import { habitStats, monthDays, weeklyRates } from './stats.js';

const t = '2026-09-28';
// run of 3 ending yesterday (today unchecked) + an older run of 4
const s = habitStats(new Set(['2026-09-25', '2026-09-26', '2026-09-27', '2026-09-10', '2026-09-11', '2026-09-12', '2026-09-13']), t);
assert.equal(s.current, 3);
assert.equal(s.longest, 4);
assert.equal(s.total, 7);
assert.equal(s.rate, Math.round((100 * 7) / 19)); // 10 Sep .. 28 Sep = 19 days
assert.equal(habitStats(new Set([t]), t).current, 1);
assert.equal(habitStats(new Set(['2026-09-26']), t).current, 0); // gap yesterday breaks it
assert.deepEqual(habitStats(new Set(), t), { current: 0, longest: 0, total: 0, rate: 0 });
assert.equal(monthDays('2026-02').length, 28);
assert.equal(monthDays('2028-02').at(-1), '2028-02-29');
// today is Monday 28 Sep: this week has 1 slot per habit
const w = weeklyRates((h, d) => h === 'a' && d >= '2026-09-21', ['a', 'b'], t, 2);
assert.deepEqual(w, [{ week: '2026-09-21', pct: 50 }, { week: '2026-09-28', pct: 50 }]);
console.log('habit stats ok');
