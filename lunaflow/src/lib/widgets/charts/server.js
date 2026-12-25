import { today } from '$lib/server/db.js';
import { weekly, addDays, monday } from '$lib/server/metrics.js';

// Last 12 weeks (this week included, partial).
export function load() {
	const t = today();
	return weekly(addDays(monday(t), -11 * 7), t);
}
