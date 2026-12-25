import { listPages, getSettings } from '$lib/server/widgets.js';

export function load() {
	return { pages: listPages(), settings: getSettings() };
}
