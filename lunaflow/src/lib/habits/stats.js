// Pure per-habit stats for the Habits page. Dates are YYYY-MM-DD strings.
import { addDays, monday } from '../widgets/timetable/occurrences.js';

/**
 * Current + longest streak and completion for one habit.
 * Current counts back from today, or from yesterday while today isn't checked yet.
 * Rate = checked days / days since the first check (capped to the last 365 days).
 * @param {Set<string>} days checked days @param {string} today
 */
export function habitStats(days, today) {
	let current = 0;
	for (let d = days.has(today) ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) current++;
	const sorted = [...days].filter((d) => d <= today).sort();
	let longest = 0, run = 0, prev = '';
	for (const d of sorted) {
		run = prev && addDays(prev, 1) === d ? run + 1 : 1;
		longest = Math.max(longest, run);
		prev = d;
	}
	const from = sorted[0] && sorted[0] > addDays(today, -364) ? sorted[0] : addDays(today, -364);
	const span = Math.round((Date.parse(today) - Date.parse(from)) / 864e5) + 1;
	const hits = sorted.filter((d) => d >= from).length;
	return { current, longest, total: sorted.length, rate: sorted.length ? Math.round((100 * hits) / span) : 0 };
}

/** Every day of month "YYYY-MM". @param {string} ym */
export function monthDays(ym) {
	const out = [];
	for (let d = ym + '-01'; d.startsWith(ym); d = addDays(d, 1)) out.push(d);
	return out;
}

/**
 * Completion % per Mon-start week for the last `n` weeks (only days up to today count).
 * @param {(habit:string, day:string) => boolean} has @param {string[]} habits @param {string} today @param {number} n
 */
export function weeklyRates(has, habits, today, n = 12) {
	return Array.from({ length: n }, (_, i) => {
		const week = addDays(monday(today), -7 * (n - 1 - i));
		let done = 0, slots = 0;
		for (let k = 0; k < 7; k++) {
			const d = addDays(week, k);
			if (d > today) break;
			for (const h of habits) (slots++, has(h, d) && done++);
		}
		return { week, pct: slots ? Math.round((100 * done) / slots) : 0 };
	});
}

export { addDays, monday };
