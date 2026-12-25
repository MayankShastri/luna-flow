import { today } from '$lib/server/db.js';
import { heatmap, addDays, monday } from '$lib/server/metrics.js';

// Last 53 weeks: from the Monday 52 weeks before this week's Monday, through today.
export function load() {
	const t = today();
	return heatmap(addDays(monday(t), -52 * 7), t);
}
