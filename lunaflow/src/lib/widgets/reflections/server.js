import { db } from '$lib/server/db.js';

export function load(w) {
	return db.prepare('SELECT id, col, text FROM reflections WHERE widget_id = ? ORDER BY id').all(w.id);
}

export const ops = {
	add(w, { col, text }) {
		if (!col || !text?.trim()) return;
		db.prepare('INSERT INTO reflections (widget_id, col, text) VALUES (?, ?, ?)').run(w.id, col, text.trim());
	},
	remove(w, { id }) {
		db.prepare('DELETE FROM reflections WHERE id = ? AND widget_id = ?').run(id, w.id);
	}
};
