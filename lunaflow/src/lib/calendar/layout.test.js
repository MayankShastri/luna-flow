// Run: node src/lib/calendar/layout.test.js
import assert from 'node:assert/strict';
import { lanes, monthCells, shiftMonth, weekOf, mins } from './layout.js';

const l = lanes([
	{ n: 'a', start: '09:00', end: '10:00' },
	{ n: 'b', start: '09:30', end: '11:00' },
	{ n: 'c', start: '10:00', end: '10:30' }, // clashes with b only → reuses lane 0
	{ n: 'd', start: '11:00', end: '12:00' } // touches b's end: new cluster
]);
const by = Object.fromEntries(l.map((x) => [x.n, [x.lane, x.lanes]]));
assert.deepEqual(by, { a: [0, 2], b: [1, 2], c: [0, 2], d: [0, 1] });
assert.equal(mins('13:45'), 825);
const cells = monthCells('2026-09');
assert.equal(cells.length, 42);
assert.equal(cells[0], '2026-08-31'); // Monday before 1 Sep 2026 (a Tuesday)
assert.equal(shiftMonth('2026-12', 1), '2027-01');
assert.equal(shiftMonth('2026-01', -1), '2025-12');
assert.deepEqual([weekOf('2026-10-04')[0], weekOf('2026-10-04')[6]], ['2026-09-28', '2026-10-04']);
console.log('calendar layout ok');
