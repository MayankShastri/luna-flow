// Run: node src/lib/widgets/agenda/time.test.js
// @ts-nocheck
import assert from 'node:assert/strict';
import { nowNext, span } from './time.js';

const day = [
	{ name: 'MDM', start: '09:00', end: '10:00' },
	{ name: 'FESIoT', start: '10:00', end: '11:00' },
	{ name: 'Quiz', start: '12:30', end: null }
];
let r = nowNext(day, '08:35');
assert.equal(r.current, null);
assert.equal(r.next.name, 'MDM');
assert.equal(r.until, 25);

r = nowNext(day, '09:15');
assert.equal(r.current.name, 'MDM');
assert.equal(r.progress, 0.25);
assert.equal(r.next.name, 'FESIoT');

r = nowNext(day, '10:00'); // boundary: the class starting now is current, not next
assert.equal(r.current.name, 'FESIoT');
assert.equal(r.next.name, 'Quiz');

r = nowNext(day, '13:00');
assert.equal(r.current, null);
assert.equal(r.next, null);

assert.equal(span(25), '25 min');
assert.equal(span(125), '2h 5m');
assert.equal(span(120), '2h');
console.log('agenda time ok');
