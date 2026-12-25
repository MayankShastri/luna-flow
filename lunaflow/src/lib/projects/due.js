// Shared by the tracker widget and the Projects page.

export const STATUS = { not_started: 'Not started', in_progress: 'In progress', done: 'Done', dropped: 'Dropped' };
export const PRIORITY = ['high', 'medium', 'low'];

const todayMs = () => Date.parse(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
const short = (/** @type {string} */ d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Days from today to a YYYY-MM-DD date (negative = past). @param {string} ymd */
export const daysUntil = (ymd) => Math.round((Date.parse(ymd) - todayMs()) / 864e5);

/** Relative label + urgency class for a tracker row's due date. @param {{ due?: string | null, status: string }} r */
export function due(r) {
	if (!r.due) return { label: 'No date', cls: 'none' };
	const n = daysUntil(r.due);
	if (r.status === 'done' || r.status === 'dropped') return { label: short(r.due), cls: 'past' };
	if (n < 0) return { label: `${-n}d overdue`, cls: 'bad' };
	if (n === 0) return { label: 'Today', cls: 'bad' };
	if (n === 1) return { label: 'Tomorrow', cls: 'warn' };
	if (n <= 7) return { label: `in ${n}d`, cls: 'warn' };
	return { label: n <= 30 ? `in ${n}d` : short(r.due), cls: 'ok' };
}
