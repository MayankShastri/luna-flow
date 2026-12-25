import { error } from '@sveltejs/kit';
import { db, today } from '$lib/server/db.js';

export function load(w) {
	return db
		.prepare('SELECT * FROM tracker_items WHERE widget_id = ? ORDER BY id')
		.all(w.id)
		.map((r) => ({ ...r, tags: JSON.parse(r.tags) }));
}

// Only these columns may be written by update().
const FIELDS = ['name', 'status', 'priority', 'tags', 'progress', 'due'];
const STATUS = ['not_started', 'in_progress', 'done', 'dropped'];
const PRIORITY = ['high', 'medium', 'low'];

export const ops = {
	add(w, { name, priority = 'medium', due = null, tags = [] }) {
		if (!name?.trim()) return;
		if (!PRIORITY.includes(priority)) error(400, 'bad priority');
		db.prepare('INSERT INTO tracker_items (widget_id, name, priority, due, tags) VALUES (?, ?, ?, ?, ?)').run(
			w.id, name.trim(), priority, due || null, JSON.stringify(Array.isArray(tags) ? tags.map(String) : [])
		);
	},
	update(w, { id, ...fields }) {
		const set = Object.fromEntries(Object.entries(fields).filter(([k]) => FIELDS.includes(k)));
		if ('status' in set && !STATUS.includes(set.status)) error(400, 'bad status');
		if ('priority' in set && !PRIORITY.includes(set.priority)) error(400, 'bad priority');
		if ('name' in set && !String(set.name).trim()) delete set.name;
		if ('tags' in set) set.tags = JSON.stringify(Array.isArray(set.tags) ? set.tags.map(String) : []);
		if ('due' in set) set.due ||= null;
		if ('status' in set) set.completed = set.status === 'done' ? today() : null;
		const keys = Object.keys(set);
		if (!keys.length) return;
		db.prepare(`UPDATE tracker_items SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND widget_id = ?`).run(
			...Object.values(set), id, w.id
		);
	},
	remove(w, { id }) {
		db.prepare('DELETE FROM tracker_items WHERE id = ? AND widget_id = ?').run(id, w.id);
	}
};
