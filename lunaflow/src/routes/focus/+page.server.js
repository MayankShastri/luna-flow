import { db, today } from '$lib/server/db.js';
import { instances } from '$lib/server/widgets.js';
import { addDays, monday } from '$lib/server/metrics.js';
import { streak } from '$lib/focus/streak.js';

// ponytail: reads every session each load; fine for a personal log, window the query past ~50k rows
export function load() {
	const timer = instances('timer')[0];
	const t = today();
	const now = Date.now();
	/** @type {{id:number, widget_id:number, label:string, mode:string, start:string, end:string|null, day:string, mins:number}[]} */
	const rows = db.prepare('SELECT id, widget_id, label, mode, start, end FROM sessions ORDER BY start DESC').all();
	/** @type {Record<string, number>} minutes per local day (a session counts toward the day it started) */
	const byDay = {};
	for (const s of rows) {
		s.day = today(new Date(s.start));
		s.mins = Math.max(0, ((s.end ? Date.parse(s.end) : now) - Date.parse(s.start)) / 60000);
		byDay[s.day] = (byDay[s.day] ?? 0) + s.mins;
	}
	const sum = (/** @type {string} */ from, /** @type {string} */ to) =>
		Object.entries(byDay).reduce((n, [d, m]) => (d >= from && d <= to ? n + m : n), 0);

	const wk = monday(t);
	const weeks = Array.from({ length: 12 }, (_, i) => {
		const w = addDays(wk, (i - 11) * 7);
		return { week: w, mins: sum(w, addDays(w, 6)) };
	});

	const from30 = addDays(t, -29);
	/** @type {Map<string, {label:string, mins:number, n:number}>} */
	const labels = new Map();
	for (const s of rows)
		if (s.day >= from30) {
			const k = s.label || 'Untitled';
			const l = labels.get(k) ?? { label: k, mins: 0, n: 0 };
			l.mins += s.mins;
			l.n++;
			labels.set(k, l);
		}

	return {
		timer,
		today: t,
		stats: {
			today: byDay[t] ?? 0,
			sessionsToday: rows.filter((s) => s.day === t).length,
			week: sum(wk, t),
			// same weekdays of last week, for a fair "vs last week"
			lastWeek: sum(addDays(wk, -7), addDays(t, -7)),
			month: sum(from30, t),
			...streak(new Set(Object.keys(byDay)), t)
		},
		weeks,
		labels: [...labels.values()].sort((a, b) => b.mins - a.mins),
		log: rows.filter((s) => s.end && s.day >= addDays(t, -13))
	};
}
