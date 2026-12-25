import { db, today } from '$lib/server/db.js';
import { addDays } from '../timetable/occurrences.js';

// Everything due in the next 14 days across all widgets, plus overdue tracker items (past events just drop off).
export function load() {
	const t = today();
	const end = addDays(t, 14);
	const tracker = db
		.prepare(
			`SELECT i.id, i.name title, i.due day, NULL time, w.title source, 'tracker' kind
			 FROM tracker_items i JOIN widgets w ON w.id = i.widget_id
			 WHERE i.due IS NOT NULL AND i.due <= ? AND i.status NOT IN ('done','dropped')`
		)
		.all(end);
	const events = db
		.prepare(
			`SELECT e.id, e.title, e.day, e.time, w.title source, 'event' kind
			 FROM events e JOIN widgets w ON w.id = e.widget_id WHERE e.day BETWEEN ? AND ?`
		)
		.all(t, end);
	const rows = [...tracker, ...events].sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? '')));
	return { today: t, rows };
}

export const ops = {
	complete(_w, { id }) {
		db.prepare(`UPDATE tracker_items SET status = 'done', completed = ? WHERE id = ?`).run(today(), id);
	}
};
