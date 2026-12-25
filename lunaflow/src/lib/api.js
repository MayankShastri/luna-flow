import { invalidateAll } from '$app/navigation';

/** POST to the single hub endpoint, then re-load page data. Widget ops pass `id`; dashboard ops omit it. */
export async function api(body, { reload = true } = {}) {
	const res = await fetch('/api', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? res.statusText);
	const out = await res.json();
	if (reload) await invalidateAll();
	return out;
}

/** Run multiple api ops in parallel and invalidate once at the end. */
export async function apiBatch(bodies) {
	if (!bodies.length) return [];
	const out = await Promise.all(bodies.map((b) => api(b, { reload: false })));
	await invalidateAll();
	return out;
}
