// Run: node src/lib/server/quickadd.test.js
import assert from 'node:assert/strict';
import { parseWhen } from './quickadd.js';

const now = new Date(2026, 8, 27); // Sunday 2026-09-27
const t = (s) => parseWhen(s, now);

assert.deepEqual(t('DSA assignment due friday high priority'), { date: '2026-10-02', rest: 'DSA assignment high priority' });
assert.deepEqual(t('buy milk'), { rest: 'buy milk' });
assert.deepEqual(t('call mom tomorrow at 3pm'), { date: '2026-09-28', time: '15:00', rest: 'call mom' });
assert.deepEqual(t('standup 9:30am today'), { date: '2026-09-27', time: '09:30', rest: 'standup' });
assert.deepEqual(t('gym sunday'), { date: '2026-09-27', rest: 'gym' });
assert.deepEqual(t('gym next sunday'), { date: '2026-10-04', rest: 'gym' });
assert.deepEqual(t('essay in 2 weeks'), { date: '2026-10-11', rest: 'essay' });
assert.deepEqual(t('exam on Oct 5th 14:00'), { date: '2026-10-05', time: '14:00', rest: 'exam' });
assert.deepEqual(t('trip 3 jan'), { date: '2027-01-03', rest: 'trip' });
assert.deepEqual(t('review 2026-11-01'), { date: '2026-11-01', rest: 'review' });
assert.deepEqual(t('read about monthly budgets'), { rest: 'read about monthly budgets' });
console.log('quickadd parseWhen: ok');
