import { db, today } from '$lib/server/db.js';
import { instances } from '$lib/server/widgets.js';
import { streak } from '$lib/focus/streak.js';

export function load() {
	const journal = instances('journal')[0];
	/** @type {{id:number, day:string, prompt:string, mood:string|null, text:string}[]} */
	const history = db
		.prepare(
			`SELECT id, day, prompt, mood, text FROM journal
			 WHERE widget_id = ? AND (text != '' OR mood IS NOT NULL)
			 ORDER BY day DESC, id`
		)
		.all(journal.id);
	return {
		journal,
		reflections: instances('reflections')[0],
		today: today(),
		history,
		streak: streak(new Set(history.map((e) => e.day)), today())
	};
}
