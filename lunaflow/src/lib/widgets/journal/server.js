import { db, today } from '$lib/server/db.js';

export function load(w) {
	const day = today();
	return {
		day,
		today: db.prepare('SELECT id, prompt, mood, text FROM journal WHERE widget_id = ? AND day = ?').all(w.id, day),
		past: db
			.prepare(
				`SELECT id, day, prompt, mood, text FROM journal
				 WHERE widget_id = ? AND day < ? AND (text != '' OR mood IS NOT NULL)
				 ORDER BY day DESC, id DESC LIMIT 14`
			)
			.all(w.id, day)
	};
}

export const ops = {
	// Upsert by (widget, day, prompt); only the fields passed are changed.
	save(w, { day = today(), prompt, mood, text }) {
		if (!prompt) return;
		const row = db.prepare('SELECT id FROM journal WHERE widget_id = ? AND day = ? AND prompt = ?').get(w.id, day, prompt);
		if (!row) {
			db.prepare('INSERT INTO journal (widget_id, day, prompt, mood, text) VALUES (?, ?, ?, ?, ?)').run(
				w.id, day, prompt, mood || null, text ?? ''
			);
			return;
		}
		if (mood !== undefined) db.prepare('UPDATE journal SET mood = ? WHERE id = ?').run(mood || null, row.id);
		if (text !== undefined) db.prepare('UPDATE journal SET text = ? WHERE id = ?').run(text, row.id);
	},
	remove(w, { id }) {
		db.prepare('DELETE FROM journal WHERE id = ? AND widget_id = ?').run(id, w.id);
	}
};
