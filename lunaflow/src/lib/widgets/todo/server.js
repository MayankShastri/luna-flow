import { error } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';

export function load(w) {
	return db.prepare('SELECT id, text, bucket, done, created, done_at FROM todos WHERE widget_id = ? ORDER BY done, id').all(w.id);
}

export const ops = {
	add(w, { text, bucket = 'today' }) {
		if (!text?.trim()) return;
		db.prepare('INSERT INTO todos (widget_id, text, bucket) VALUES (?, ?, ?)').run(w.id, text.trim(), bucket);
	},
	toggle(w, { id }) {
		db.prepare(`UPDATE todos SET done = 1 - done, done_at = CASE WHEN done = 0 THEN datetime('now','localtime') END WHERE id = ? AND widget_id = ?`).run(id, w.id);
	},
	move(w, { id, bucket }) {
		if (!['today', 'week', 'month'].includes(bucket)) error(400, 'bad bucket');
		db.prepare('UPDATE todos SET bucket = ? WHERE id = ? AND widget_id = ?').run(bucket, id, w.id);
	},
	remove(w, { id }) {
		db.prepare('DELETE FROM todos WHERE id = ? AND widget_id = ?').run(id, w.id);
	},
	clearDone(w) {
		db.prepare('DELETE FROM todos WHERE widget_id = ? AND done = 1').run(w.id);
	}
};
