import { today } from '$lib/server/db.js';
import { getSettings, instances } from '$lib/server/widgets.js';
import { heatmap, daily, semester, addDays } from '$lib/server/metrics.js';
import { load as stats } from '$lib/widgets/stats/server.js';
import { load as learning } from '$lib/widgets/learning/server.js';

// Home: one overview built from the same loaders the widgets/pages use.
export function load() {
	const t = today();
	const settings = getSettings();
	const [agenda] = instances('agenda');
	const [deadlines] = instances('deadlines');
	const [timer] = instances('timer');
	const habits = instances('habits').map((w) => ({
		id: w.id,
		title: w.title,
		items: /** @type {string[]} */ (w.config.items ?? []),
		done: w.data.checks.filter((/** @type {any} */ c) => c.day === t).map((/** @type {any} */ c) => c.habit),
		streaks: w.data.streaks
	}));
	const week = daily(addDays(t, -6), t);

	return {
		today: t,
		name: settings.name,
		sem: semester(settings),
		// 53 weeks; the chart scrolls to the latest weeks when the card is narrower.
		heat: heatmap(addDays(t, -364), t),
		stats: stats(),
		agenda: { id: agenda.id, ...agenda.data },
		deadlines: { id: deadlines.id, ...deadlines.data },
		timer: { id: timer.id, work: timer.data.work, running: timer.data.running },
		habits,
		focusWeek: Object.entries(week).map(([date, v]) => ({ date, mins: v.focus })),
		learning: learning()
	};
}
