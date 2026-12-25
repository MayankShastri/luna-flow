import { instances } from '$lib/server/widgets.js';
import { today, LIBRARY } from '$lib/server/db.js';

export function load() {
	return {
		today: today(),
		groups: instances('habits').map((w) => ({
			id: w.id,
			title: w.title,
			habits: /** @type {string[]} */ (w.config.items ?? []),
			checks: /** @type {{habit:string, day:string}[]} */ (w.data.checks),
			library: w.page_id === LIBRARY // only Library groups can be deleted outright (board ones just move to the Library)
		}))
	};
}
