// Pure "now / next" helpers on HH:MM strings (shared by server-free client code and the self-check).

/** "09:30" -> 570 @param {string} hhmm */
export const mins = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);

/** 25 -> "25 min", 125 -> "2h 5m", 120 -> "2h" @param {number} m */
export const span = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);

/**
 * Given today's timed items (sorted by start), find what's on now and what's next.
 * @template {{start:string, end?:string|null}} T
 * @param {T[]} items @param {string} now HH:MM
 */
export function nowNext(items, now) {
	const n = mins(now);
	const current = items.find((i) => i.end && mins(i.start) <= n && n < mins(i.end)) ?? null;
	const next = items.find((i) => mins(i.start) > n) ?? null;
	return {
		current,
		progress: current?.end ? (n - mins(current.start)) / (mins(current.end) - mins(current.start)) : 0,
		next,
		until: next ? mins(next.start) - n : 0
	};
}
