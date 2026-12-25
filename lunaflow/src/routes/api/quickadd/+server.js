import { json, error } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';
import { runOp } from '$lib/server/widgets.js';
import { decide } from '$lib/server/quickadd.js';

// POST { text } -> { widget (refreshed), target: {id, title, type}, args, via, note? }
export async function POST({ request }) {
	const text = String((await request.json().catch(() => ({})))?.text ?? '').trim();
	if (!text) error(400, 'text is required');
	const candidates = db
		.prepare(`SELECT id, type, title FROM widgets WHERE type IN ('todo', 'tracker', 'timetable') ORDER BY position, id`)
		.all();
	/** @type {Awaited<ReturnType<typeof decide>>} */
	let d;
	try {
		d = await decide(text, /** @type {any} */ (candidates));
	} catch (e) {
		error(400, /** @type {Error} */ (e).message);
	}
	const widget = runOp(d.target.id, d.op, d.args);
	return json({ widget, target: d.target, args: d.args, via: d.via, note: d.note });
}
