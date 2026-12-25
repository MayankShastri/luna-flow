import { instances } from '$lib/server/widgets.js';
import { today } from '$lib/server/db.js';
import { load as deadlines } from '$lib/widgets/deadlines/server.js';

// Every timetable widget merged; classes/events carry widget_id (ops go to their own widget).
export function load() {
	const tables = instances('timetable');
	return {
		today: today(),
		tables: tables.map((w) => ({ id: w.id, title: w.title })),
		classes: tables.flatMap((w) => w.data.classes),
		events: tables.flatMap((w) => w.data.events),
		marks: tables.flatMap((w) => w.data.marks),
		deadlines: deadlines().rows.filter((r) => r.kind === 'tracker')
	};
}
