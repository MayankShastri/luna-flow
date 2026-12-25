import { error } from '@sveltejs/kit';
import { db, today } from '$lib/server/db.js';

const prevDay = (/** @type {string} */ ymd) => new Date(Date.parse(ymd) - 864e5).toISOString().slice(0, 10);

/** Current run of consecutive checked days per habit, ending today (or yesterday if today isn't checked yet). */
function streaks(w) {
	/** @type {Map<string, Set<string>>} */
	const by = new Map();
	for (const r of db.prepare('SELECT habit, day FROM habit_checks WHERE widget_id = ?').all(w.id)) {
		const set = by.get(r.habit) ?? new Set();
		by.set(r.habit, set.add(r.day));
	}
	const t = today();
	return Object.fromEntries(
		(w.config.items ?? []).map((h) => {
			const days = by.get(h) ?? new Set();
			let d = days.has(t) ? t : prevDay(t);
			let n = 0;
			for (; days.has(d); d = prevDay(d)) n++;
			return [h, n];
		})
	);
}

// ponytail: fixed ~13-month window (week/month nav + year heatmaps are client-side); widen if people browse further back
export function load(w) {
	const since = today(new Date(Date.now() - 400 * 864e5));
	return {
		checks: db.prepare('SELECT habit, day FROM habit_checks WHERE widget_id = ? AND day >= ?').all(w.id, since),
		streaks: streaks(w)
	};
}

export const ops = {
	toggle(w, { habit, day }) {
		if (!w.config.items?.includes(habit) || !/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) return;
		const del = db.prepare('DELETE FROM habit_checks WHERE widget_id = ? AND habit = ? AND day = ?').run(w.id, habit, day);
		if (!del.changes) db.prepare('INSERT INTO habit_checks (widget_id, habit, day) VALUES (?, ?, ?)').run(w.id, habit, day);
	},
	/** Rename a habit and carry its history over (checks are keyed by name). */
	rename(w, { from, to }) {
		to = typeof to === 'string' ? to.trim() : '';
		const items = w.config.items ?? [];
		if (!to || !items.includes(from) || items.includes(to)) error(400, 'rename needs an existing habit and a new, unused name');
		db.prepare('UPDATE habit_checks SET habit = ? WHERE widget_id = ? AND habit = ?').run(to, w.id, from);
		db.prepare('UPDATE widgets SET config = ? WHERE id = ?').run(JSON.stringify({ ...w.config, items: items.map((h) => (h === from ? to : h)) }), w.id);
	}
};
