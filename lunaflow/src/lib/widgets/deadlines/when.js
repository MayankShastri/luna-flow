import { weekday } from '../timetable/occurrences.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Whole days from `today` to `day` (both YYYY-MM-DD). @param {string} day @param {string} today */
export const daysUntil = (day, today) => Math.round((Date.parse(day) - Date.parse(today)) / 864e5);

/** "Overdue 2d" / "Today" / "Tomorrow" / "Fri" (within a week) / "in 9 days" @param {string} day @param {string} today */
export function relDay(day, today) {
	const n = daysUntil(day, today);
	if (n < 0) return `Overdue ${-n}d`;
	if (n === 0) return 'Today';
	if (n === 1) return 'Tomorrow';
	if (n < 7) return DAYS[weekday(day)];
	return `in ${n} days`;
}

/** Differentiated alert level: passive far away, warn within 3 days, bad today/overdue. @param {number} n days until */
export const urgency = (n) => (n <= 0 ? 'bad' : n <= 3 ? 'warn' : 'calm');

/** Summary counts for the header line. @param {{day:string}[]} rows @param {string} today */
export function summary(rows, today) {
	const n = rows.map((r) => daysUntil(r.day, today));
	return {
		overdue: n.filter((d) => d < 0).length,
		today: n.filter((d) => d === 0).length,
		week: n.filter((d) => d > 0 && d < 7).length
	};
}
