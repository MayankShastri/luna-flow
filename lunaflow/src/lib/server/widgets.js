import fs from 'node:fs';
import path from 'node:path';
import { error } from '@sveltejs/kit';
import { db, LIBRARY } from './db.js';
import { TYPES } from '$lib/widgets/types.js';

// Each widget type's server module: export function load(widget) -> data, export const ops = { name(widget, args) {} }
/** @type {Record<string, {load?: Function, ops?: Record<string, Function>}>} */
const modules = import.meta.glob('$lib/widgets/*/server.js', { eager: true });
const server = (type) => modules[`/src/lib/widgets/${type}/server.js`] ?? {};

/** @param {any} row */
const parse = (row) => ({ ...row, config: JSON.parse(row.config) });

export function getWidget(id) {
	const row = db.prepare('SELECT * FROM widgets WHERE id = ?').get(id);
	if (!row) error(404, 'widget not found');
	return parse(row);
}

export function loadWidget(w) {
	return { ...w, data: server(w.type).load?.(w) ?? null };
}

export function listWidgets(pageId) {
	return db
		.prepare('SELECT * FROM widgets WHERE page_id = ? ORDER BY position, id')
		.all(pageId)
		.map(parse)
		.map(loadWidget);
}

export function runOp(id, op, args) {
	const w = getWidget(id);
	const fn = server(w.type).ops?.[op];
	if (!fn) error(400, `unknown op ${op} for ${w.type}`);
	fn(w, args ?? {});
	return loadWidget(getWidget(id));
}

export const listPages = () => db.prepare('SELECT * FROM pages WHERE hidden = 0 ORDER BY position, id').all();

/**
 * Every widget of a type (across the Library and boards), loaded with data — what the app pages show.
 * If none exist yet, one is created in the Library so a page is never empty-handed.
 */
export function instances(type) {
	const rows = () => db.prepare('SELECT * FROM widgets WHERE type = ? ORDER BY id').all(type);
	if (!rows().length) layout.add({ type, page_id: LIBRARY });
	return rows().map(parse).map(loadWidget);
}

export function getPage(id) {
	const page = db.prepare('SELECT * FROM pages WHERE id = ?').get(id);
	if (!page) error(404, 'page not found');
	return page;
}

const SETTINGS = { name: '', theme: 'dark', accent: 'purple', semester_name: '', semester_start: '', semester_end: '', vault_path: '', books_path: '', supermemory_url: '' };

export function getSettings() {
	const rows = db.prepare('SELECT key, value FROM settings').all();
	const saved = Object.fromEntries(rows.map((r) => [r.key, r.value]));
	return Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, saved[k] ?? SETTINGS[k]]));
}

/** Rewrite positions of `table` rows in the given id order. */
function reorder(table, ids) {
	const set = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
	ids.map(Number).forEach((id, p) => set.run(p, id));
}

// Dashboard-level ops (pages, layout, settings). Client re-loads page data after each.
export const layout = {
	add({ type, page_id }) {
		if (!TYPES[type]) error(400, 'unknown type');
		getPage(page_id);
		const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 p FROM widgets WHERE page_id = ?').get(page_id).p;
		const t = TYPES[type];
		db.prepare('INSERT INTO widgets (type, title, position, width, config, page_id) VALUES (?, ?, ?, ?, ?, ?)').run(
			type, t.label, pos, t.width ?? 1, JSON.stringify({ items: t.defaults ?? [] }), page_id
		);
	},
	/** On a board: take it off the board (data kept in the Library). In the Library: delete it and its data. */
	remove({ id }) {
		const w = getWidget(id);
		if (w.page_id === LIBRARY) db.prepare('DELETE FROM widgets WHERE id = ?').run(id);
		else db.prepare('UPDATE widgets SET page_id = ? WHERE id = ?').run(LIBRARY, id);
	},
	update({ id, title = undefined, width = undefined, items = undefined }) {
		const w = getWidget(id);
		const config = { ...w.config, items: items ?? w.config.items };
		db.prepare('UPDATE widgets SET title = ?, width = ?, config = ? WHERE id = ?').run(
			title ?? w.title, Math.min(3, Math.max(1, width ?? w.width)), JSON.stringify(config), id
		);
	},
	reorder({ ids }) {
		reorder('widgets', ids);
	},
	addPage({ name = 'New page', icon = 'layout' }) {
		const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 p FROM pages').get().p;
		return { id: Number(db.prepare('INSERT INTO pages (name, icon, position) VALUES (?, ?, ?)').run(name, icon, pos).lastInsertRowid) };
	},
	updatePage({ id, name, icon, cover }) {
		const p = getPage(id);
		db.prepare('UPDATE pages SET name = ?, icon = ?, cover = ? WHERE id = ?').run(name ?? p.name, icon ?? p.icon, cover ?? p.cover, id);
	},
	/** A new list/tracker/… owned by the Library (created from an app page, not a board). */
	create({ type, title }) {
		layout.add({ type, page_id: LIBRARY });
		const id = db.prepare('SELECT MAX(id) id FROM widgets').get().id;
		if (title) layout.update({ id, title });
		return { id };
	},
	removePage({ id }) {
		if (id === LIBRARY) error(400, "can't delete the library");
		// Boards are layouts only: their widgets move to the Library instead of being deleted.
		db.prepare('UPDATE widgets SET page_id = ? WHERE page_id = ?').run(LIBRARY, id);
		db.prepare('DELETE FROM pages WHERE id = ?').run(id);
	},
	reorderPages({ ids }) {
		reorder('pages', ids);
	},
	settings(values) {
		const set = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
		for (const [k, v] of Object.entries(values)) if (k in SETTINGS) set.run(k, String(v));
	},
	addBookSection({ name }) {
		const clean = typeof name === 'string' ? name.trim() : '';
		if (!clean) error(400, 'section name required');
		const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 p FROM book_sections').get().p;
		const id = Number(db.prepare('INSERT INTO book_sections (name, position) VALUES (?, ?)').run(clean, pos).lastInsertRowid);
		return { id };
	},
	renameBookSection({ id, name }) {
		const clean = typeof name === 'string' ? name.trim() : '';
		if (!clean) error(400, 'section name required');
		db.prepare('UPDATE book_sections SET name = ? WHERE id = ?').run(clean, Number(id));
	},
	removeBookSection({ id }) {
		db.prepare('DELETE FROM book_sections WHERE id = ?').run(Number(id));
	},
	reorderBookSections({ ids }) {
		reorder('book_sections', ids);
	},
	addBookSource({ section_id, path: dirPath, title = '' }) {
		const cleanPath = typeof dirPath === 'string' ? dirPath.trim().replace(/^["']|["']$/g, '') : '';
		if (!cleanPath) error(400, 'folder or .md file path required');
		let stat;
		try {
			stat = fs.statSync(cleanPath);
		} catch {
			error(400, `Path not found: ${cleanPath}`);
		}
		if (!stat.isDirectory() && !(stat.isFile() && cleanPath.toLowerCase().endsWith('.md'))) {
			error(400, `Must be a folder or .md file: ${cleanPath}`);
		}
		const cleanTitle = typeof title === 'string' ? title.trim() : '';
		const id = Number(
			db.prepare('INSERT INTO book_sources (section_id, path, title) VALUES (?, ?, ?)').run(Number(section_id), cleanPath, cleanTitle).lastInsertRowid
		);
		return { id };
	},
	removeBookSource({ id }) {
		db.prepare('DELETE FROM book_sources WHERE id = ?').run(Number(id));
	},
	promoteBookGroup({ group, name = '' }) {
		const orig = typeof group === 'string' ? group.trim() : '';
		const cleanName = (typeof name === 'string' && name.trim()) || orig;
		if (!orig || !cleanName) error(400, 'section name required');
		const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 p FROM book_sections').get().p;
		const id = Number(
			db.prepare('INSERT INTO book_sections (name, position, source_group) VALUES (?, ?, ?)').run(cleanName, pos, orig).lastInsertRowid
		);
		const root = getSettings().books_path?.trim();
		if (root) {
			const candidate = path.join(root, ...orig.split(' / '));
			try {
				if (fs.statSync(candidate).isDirectory()) {
					db.prepare('INSERT INTO book_sources (section_id, path, title) VALUES (?, ?, ?)').run(id, candidate, '');
				}
			} catch {
				// ignore if not a direct subfolder
			}
		}
		return { id };
	},
	moveBook({ book_id, section_key, ordered_ids = [] }) {
		if (!book_id || !section_key) error(400, 'book_id and section_key required');
		const upsert = db.prepare('INSERT OR REPLACE INTO book_placements (book_id, section_key, position) VALUES (?, ?, ?)');
		const ids = Array.isArray(ordered_ids) && ordered_ids.length ? ordered_ids : [book_id];
		ids.forEach((id, pos) => upsert.run(String(id), String(section_key), pos));
	}
};
