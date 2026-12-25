import { json } from '@sveltejs/kit';
import { getSettings } from '$lib/server/widgets.js';
import { smBase, smStatus } from '$lib/server/graph.js';

// GET /api/graph/status -> { ok, url, documents? | error } (never the key)
export const GET = async () => json(await smStatus(smBase(getSettings().supermemory_url)));
