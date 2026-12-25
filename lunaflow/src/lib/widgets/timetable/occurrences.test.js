// Run: node src/lib/widgets/timetable/occurrences.test.js
import assert from 'node:assert/strict';
import { occurrences, addDays, monday } from './occurrences.js';

const classes = [
	{ id: 1, name: 'DSA', weekday: 1, start: '10:00', end: '11:00' }, // Mon
	{ id: 2, name: 'MDM', weekday: 1, start: '09:00', end: '10:00', from_date: '2026-09-28', to_date: '2026-10-05' },
	{ id: 3, name: 'ML', weekday: 3, start: '15:00', end: '16:00' } // Wed
];
// 2026-09-21 and 2026-09-28 and 2026-10-05 are Mondays
const occ = occurrences(classes, '2026-09-21', '2026-10-12');
assert.deepEqual(
	occ.map((o) => `${o.day} ${o.name}`),
	[
		'2026-09-21 DSA', '2026-09-23 ML',
		'2026-09-28 MDM', '2026-09-28 DSA', '2026-09-30 ML',
		'2026-10-05 MDM', '2026-10-05 DSA', '2026-10-07 ML',
		'2026-10-12 DSA'
	]
);
assert.equal(addDays('2026-03-28', 2), '2026-03-30'); // across a DST change
assert.equal(monday('2026-09-27'), '2026-09-21'); // Sunday -> previous Monday
console.log('occurrences ok');
