import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';

// kind, title column, subtitle SQL, table — every table has widget_id; page_id comes from the widget.
const SOURCES = [
	['todo', 't.text', "'To-do · ' || t.bucket || CASE WHEN t.done THEN ' · done' ELSE '' END", 'todos'],
	['tracker', 't.name', "'Tracker · ' || replace(t.status, '_', ' ') || COALESCE(' · due ' || t.due, '')", 'tracker_items'],
	['class', 't.name', "'Class · ' || t.start || '–' || t.end", 'classes'],
	['event', 't.title', "'Event · ' || t.day || COALESCE(' ' || t.time, '')", 'events'],
	['journal', 't.text', "'Journal · ' || t.day", 'journal'],
	['reflection', 't.text', "'Reflection · ' || t.col", 'reflections']
];
const SQL =
	SOURCES.map(
		([kind, title, sub, table]) =>
			`SELECT '${kind}' kind, ${title} title, ${sub} subtitle, w.page_id page_id FROM ${table} t JOIN widgets w ON w.id = t.widget_id WHERE ${title} LIKE ? ESCAPE '!'`
	).join(' UNION ALL ') + ' LIMIT 12';
const stmt = db.prepare(SQL);

// GET /api/search?q= -> [{kind, title, subtitle, page_id}]
export function GET({ url }) {
	const q = url.searchParams.get('q')?.trim();
	if (!q) return json([]);
	const like = `%${q.replace(/[!%_]/g, '!$&')}%`;
	return json(stmt.all(...SOURCES.map(() => like)));
}
