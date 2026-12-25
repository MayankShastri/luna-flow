import { addDays } from '../widgets/timetable/occurrences.js';

/**
 * Runs of consecutive days (YYYY-MM-DD) in `set`. Today not done yet doesn't break the current run.
 * @param {Set<string>} set @param {string} t today
 */
export function streak(set, t) {
	let current = 0;
	for (let d = set.has(t) ? t : addDays(t, -1); set.has(d); d = addDays(d, -1)) current++;
	let longest = 0;
	for (const d of set)
		if (!set.has(addDays(d, -1))) {
			let n = 0;
			for (let x = d; set.has(x); x = addDays(x, 1)) n++;
			longest = Math.max(longest, n);
		}
	return { current, longest };
}
