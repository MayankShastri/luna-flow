import { today } from '$lib/server/db.js';
import { getSettings } from '$lib/server/widgets.js';
import { semester, heatmap, weekly, attendanceBySubject, addDays, monday, dayDiff } from '$lib/server/metrics.js';

export function load() {
	const t = today();
	const mon = monday(t);
	const sem = semester(getSettings(), t);
	const started = sem && sem.status !== 'upcoming';
	return {
		today: t,
		sem,
		// Where today sits on the Monday-aligned week timeline, 0..1.
		todayPos: sem ? Math.min(1, Math.max(0, (dayDiff(monday(sem.start), t) + 0.5) / (sem.weeks * 7))) : 0,
		year: heatmap(addDays(mon, -52 * 7), t),
		recent: weekly(addDays(mon, -11 * 7), t),
		// Every semester week, future ones included (zeros) — the chapters table dims them.
		semWeeks: sem ? weekly(sem.start, sem.end) : [],
		attendance: attendanceBySubject(started ? sem.start : '0000-00-00', sem && sem.end < t ? sem.end : t),
		attendanceScope: started ? sem.name : 'all time'
	};
}
