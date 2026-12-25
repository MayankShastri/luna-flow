import { db, today } from '$lib/server/db.js';
import { getSettings } from '$lib/server/widgets.js';
import { daily, weekly, habitStreak, readProgress, semester, addDays, monday } from '$lib/server/metrics.js';

const sum = (/** @type {Record<string, any>} */ byDay, /** @type {string} */ k) => Object.values(byDay).reduce((s, v) => s + v[k], 0);
const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((a / b) * 100) : null);

export function load() {
	const t = today();
	const mon = monday(t);
	const weeks = weekly(addDays(mon, -7 * 7), t); // 8 weeks for sparklines, last = this week so far
	// Deltas compare against last week up to the same weekday, so a Monday isn't "down 90%".
	const now = daily(mon, t);
	const then = daily(addDays(mon, -7), addDays(t, -7));
	const last7 = daily(addDays(t, -6), t);

	const sem = semester(getSettings());
	const from = sem && sem.status !== 'upcoming' ? sem.start : '0000-00-00';
	const to = sem && sem.end < t ? sem.end : t;
	const att = db.prepare('SELECT COALESCE(SUM(attended), 0) a, COUNT(*) n FROM attendance WHERE day BETWEEN ? AND ?').get(from, to);

	const learned = readProgress().filter((p) => p.result === 'confirmed');
	const month = t.slice(0, 7);

	return {
		habits: {
			pct: pct(sum(now, 'habits'), sum(now, 'habitSlots')),
			delta: sum(now, 'habitSlots') ? (pct(sum(now, 'habits'), sum(now, 'habitSlots')) ?? 0) - (pct(sum(then, 'habits'), sum(then, 'habitSlots')) ?? 0) : null,
			trend: weeks.map((w) => pct(w.habits, w.habitSlots) ?? 0)
		},
		streak: habitStreak(),
		focus: { mins: sum(now, 'focus'), delta: sum(now, 'focus') - sum(then, 'focus'), trend: Object.values(last7).map((v) => v.focus) },
		tasks: { n: sum(now, 'tasks'), delta: sum(now, 'tasks') - sum(then, 'tasks'), trend: weeks.map((w) => w.tasks) },
		attendance: { pct: pct(att.a, att.n), attended: att.a, held: att.n, scope: sem && sem.status !== 'upcoming' ? sem.name : 'all time' },
		concepts: { n: learned.filter((p) => p.date.startsWith(month)).length, total: learned.length }
	};
}
