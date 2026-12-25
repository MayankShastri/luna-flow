import { db, today } from '$lib/server/db.js';
import { occurrences, addDays } from '../timetable/occurrences.js';

const time = (/** @type {any} */ e) => e.start ?? '';
const byStart = (/** @type {any} */ a, /** @type {any} */ b) => time(a).localeCompare(time(b));

// Aggregates across every widget on every page; "now" is computed client-side.
export function load() {
	const t = today();
	const tm = addDays(t, 1);
	const classes = db.prepare('SELECT * FROM classes').all();
	const marked = new Map(
		db.prepare('SELECT class_id, attended FROM attendance WHERE day = ?').all(t).map((/** @type {any} */ m) => [m.class_id, m.attended])
	);
	const events = db.prepare('SELECT id, title, day, time FROM events WHERE day IN (?, ?)').all(t, tm);

	/** @param {string} d */
	const dayItems = (d) =>
		[
			...occurrences(classes, d, d).map((o) => ({ ...o, kind: 'class', attended: d === t ? (marked.get(o.class_id) ?? null) : null })),
			...events.filter((/** @type {any} */ e) => e.day === d).map((/** @type {any} */ e) => ({ name: e.title, day: d, start: e.time, end: null, kind: 'event' }))
		].sort(byStart);

	const tracker = db
		.prepare(
			`SELECT i.id, i.name, i.due, w.title source FROM tracker_items i JOIN widgets w ON w.id = i.widget_id
			 WHERE i.due IS NOT NULL AND i.due <= ? AND i.status NOT IN ('done','dropped') ORDER BY i.due`
		)
		.all(tm);
	const todos = db
		.prepare(`SELECT t.id, t.text, w.title source FROM todos t JOIN widgets w ON w.id = t.widget_id WHERE t.bucket = 'today' AND t.done = 0 ORDER BY t.id`)
		.all();
	// A pomodoro past its work period is only closed when the timer widget next loads, so hide it here.
	const s = db.prepare('SELECT s.label, s.mode, s.start, w.config FROM sessions s LEFT JOIN widgets w ON w.id = s.widget_id WHERE s.end IS NULL ORDER BY s.start DESC LIMIT 1').get();
	const work = (JSON.parse(s?.config ?? '{}').work ?? 25) * 60000;
	const running = s && !(s.mode === 'structured' && Date.now() - Date.parse(s.start) >= work) ? { label: s.label, mode: s.mode, start: s.start } : null;

	return { today: t, items: dayItems(t), tomorrow: dayItems(tm), tracker, todos, running };
}

export const ops = {
	completeTodo(_w, { id }) {
		db.prepare(`UPDATE todos SET done = 1, done_at = datetime('now','localtime') WHERE id = ?`).run(id);
	},
	completeTracker(_w, { id }) {
		db.prepare(`UPDATE tracker_items SET status = 'done', completed = ? WHERE id = ?`).run(today(), id);
	},
	// Same semantics as the timetable widget's mark op (null clears), but for any class.
	mark(_w, { class_id, day, attended }) {
		if (attended == null) db.prepare('DELETE FROM attendance WHERE class_id = ? AND day = ?').run(class_id, day);
		else db.prepare('INSERT OR REPLACE INTO attendance (class_id, day, attended) VALUES (?, ?, ?)').run(class_id, day, attended ? 1 : 0);
	}
};
