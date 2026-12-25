import { listWidgets, getPage } from '$lib/server/widgets.js';

export function load({ params }) {
	const page = getPage(Number(params.id));
	return { page, widgets: listWidgets(page.id) };
}
