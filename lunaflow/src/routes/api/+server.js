import { json, error } from '@sveltejs/kit';
import { layout, runOp } from '$lib/server/widgets.js';

// POST { op, args }       -> dashboard op (pages/layout/settings); returns op result or {}
// POST { id, op, args }   -> widget op, returns the refreshed widget
export async function POST({ request }) {
	const { id, op, args } = await request.json();
	if (id != null) return json(runOp(Number(id), op, args));
	if (!Object.hasOwn(layout, op)) error(400, `unknown op ${op}`);
	return json(layout[op](args ?? {}) ?? {});
}
