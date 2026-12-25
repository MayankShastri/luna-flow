// Cross-widget daily metrics — the one source for heatmap, charts, stats and semester views.
import { readFileSync } from 'node:fs';
import { db, today } from './db.js';
import { addDays, monday } from '../widgets/timetable/occurrences.js';

export const LEARNING_LOG = '../learning/progress.jsonl';

/** Pi Learn log lines; missing file or bad lines are skipped. */
export function readProgress() {
	let text = '';
	try {
		text = readFileSync(LEARNING_LOG, 'utf8');
	} catch {
		return [];
	}
	return text.split('\n').flatMap((l) => {
		try {
			const o = JSON.parse(l);
			return o && typeof o.date === 'string' ? [o] : [];
		} catch {
			return [];
		}
	});
}

/** Every date (YYYY-MM-DD) from `from` to `to` inclusive. */
export function days(from, to) {
	const out = [];
	for (let d = new Date(from + 'T12:00:00'); today(d) <= to; d.setDate(d.getDate() + 1)) out.push(today(d));
	return out;
}

/**
 * Per-day activity between two local dates (inclusive).
 * @returns {Record<string, {habits:number, habitSlots:number, tasks:number, focus:number, concepts:number, attended:number, missed:number, score:number}>}
 *  habits = checks made, habitSlots = habits that existed (for a rate), tasks = to-dos + tracker items completed,
 *  focus = minutes in timer sessions, concepts = Pi Learn nodes confirmed, score = combined activity for heat colour.
 */
export function daily(from, to) {
	const out = /** @type {Record<string, any>} */ ({});
	const habitCount = db
		.prepare("SELECT COALESCE(SUM(json_array_length(config, '$.items')), 0) n FROM widgets WHERE type = 'habits'")
		.get().n;
	for (const d of days(from, to)) out[d] = { habits: 0, habitSlots: habitCount, tasks: 0, focus: 0, concepts: 0, attended: 0, missed: 0, score: 0 };
	const bump = (d, k, n = 1) => out[d] && (out[d][k] += n);

	for (const r of db.prepare('SELECT day, COUNT(*) n FROM habit_checks WHERE day BETWEEN ? AND ? GROUP BY day').all(from, to))
		bump(r.day, 'habits', r.n);
	for (const r of db.prepare('SELECT substr(done_at, 1, 10) day, COUNT(*) n FROM todos WHERE done = 1 AND done_at IS NOT NULL GROUP BY day').all())
		bump(r.day, 'tasks', r.n);
	for (const r of db.prepare("SELECT completed day, COUNT(*) n FROM tracker_items WHERE status = 'done' AND completed IS NOT NULL GROUP BY day").all())
		bump(r.day, 'tasks', r.n);
	for (const r of db.prepare('SELECT day, SUM(attended) a, COUNT(*) n FROM attendance WHERE day BETWEEN ? AND ? GROUP BY day').all(from, to)) {
		bump(r.day, 'attended', r.a);
		bump(r.day, 'missed', r.n - r.a);
	}
	// Sessions are stored as UTC ISO; bucket by local start day. Running sessions count up to now.
	for (const s of db.prepare('SELECT start, end FROM sessions').all()) {
		const start = new Date(s.start);
		const mins = ((s.end ? Date.parse(s.end) : Date.now()) - start.getTime()) / 60000;
		bump(today(start), 'focus', Math.max(0, Math.round(mins)));
	}
	for (const p of readProgress()) if (p.result === 'confirmed') bump(p.date, 'concepts');

	// ponytail: fixed weights, tune after a few weeks of real data
	for (const v of Object.values(out)) v.score = v.habits + v.tasks * 2 + v.focus / 25 + v.concepts * 2 + v.attended;
	return out;
}

/** Map a score to a heat level 0..4 using quartiles of the non-zero scores in the range. */
export function heatLevels(scores) {
	const nz = scores.filter((s) => s > 0).sort((a, b) => a - b);
	const q = (p) => nz[Math.floor(p * (nz.length - 1))];
	const cuts = nz.length ? [q(0.25), q(0.5), q(0.75)] : [];
	return scores.map((s) => (s <= 0 ? 0 : 1 + cuts.filter((c) => s > c).length));
}

// ---- rollups for heatmap / charts / stats / semester -------------------------------------------
export { addDays, monday };

const DAY = 864e5;
/** Whole days from a to b (YYYY-MM-DD). */
export const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const SUMS = /** @type {const} */ (['habits', 'habitSlots', 'tasks', 'focus', 'concepts', 'attended', 'missed']);

/**
 * Active-day streaks over daily() output. A day is active when score > 0;
 * an inactive last day (today, not started yet) doesn't break the current streak.
 * @param {Record<string, {score:number}>} byDay
 */
export function streaks(byDay) {
	const list = Object.keys(byDay).sort().map((d) => byDay[d].score > 0);
	let longest = 0, run = 0, current = 0;
	for (const on of list) longest = Math.max(longest, (run = on ? run + 1 : 0));
	for (let i = list.length - (list.at(-1) ? 1 : 2); i >= 0 && list[i]; i--) current++;
	return { active: list.filter(Boolean).length, current, longest };
}

/**
 * Heatmap cells for from..to. Days up to today carry activity + heat level (quartiles within the range);
 * days after today are `future` (drawn as empty outlines).
 */
export function heatmap(from, to) {
	const t = today();
	const end = to < t ? to : t;
	const byDay = from <= end ? daily(from, end) : /** @type {ReturnType<typeof daily>} */ ({});
	const vals = Object.entries(byDay);
	const levels = heatLevels(vals.map(([, v]) => v.score));
	const cells = vals.map(([date, v], i) => ({ date, level: levels[i], habits: v.habits, tasks: v.tasks, focus: v.focus, concepts: v.concepts, future: false }));
	const next = addDays(end, 1) > from ? addDays(end, 1) : from;
	if (to >= next) for (const date of days(next, to)) cells.push({ date, level: 0, habits: 0, tasks: 0, focus: 0, concepts: 0, future: true });
	return { cells, ...streaks(byDay) };
}

/** Monday-start weekly sums for weeks overlapping from..to; only days up to today count (`days` = how many). */
export function weekly(from, to) {
	const t = today();
	const end = to < t ? to : t;
	const first = monday(from);
	const out = [];
	for (let w = first; w <= to; w = addDays(w, 7)) out.push({ week: w, days: 0, habits: 0, habitSlots: 0, tasks: 0, focus: 0, concepts: 0, attended: 0, missed: 0 });
	if (from <= end)
		for (const [d, v] of Object.entries(daily(from, end))) {
			const row = out[Math.floor(dayDiff(first, d) / 7)];
			row.days++;
			for (const k of SUMS) row[k] += v[k];
		}
	return out;
}

/** Longest current streak among configured habits (today counts if checked, else it runs to yesterday). */
export function habitStreak() {
	const t = today();
	const checked = new Set(db.prepare('SELECT widget_id, habit, day FROM habit_checks').all().map((r) => `${r.widget_id}|${r.habit}|${r.day}`));
	let best = { days: 0, habit: '' };
	for (const w of db.prepare("SELECT id, config FROM widgets WHERE type = 'habits'").all())
		for (const h of JSON.parse(w.config).items ?? []) {
			const has = (d) => checked.has(`${w.id}|${h}|${d}`);
			let n = 0;
			for (let d = has(t) ? t : addDays(t, -1); has(d); d = addDays(d, -1)) n++;
			if (n > best.days) best = { days: n, habit: h };
		}
	return best;
}

/**
 * Where we are in the semester, or null when dates aren't set. Weeks are Monday-aligned
 * (week 1 = the week containing the start date) so they line up with weekly().
 * @param {Record<string, string>} s @param {string} [t] today
 */
export function semester(s, t = today()) {
	const { semester_start: start, semester_end: end } = s;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) return null;
	const total = dayDiff(start, end) + 1;
	const elapsed = clamp(dayDiff(start, t) + 1, 0, total);
	const weeks = dayDiff(monday(start), monday(end)) / 7 + 1;
	return {
		name: s.semester_name || 'Semester',
		start, end, total, elapsed, weeks,
		pct: Math.round((elapsed / total) * 100),
		week: clamp(dayDiff(monday(start), monday(t)) / 7 + 1, 0, weeks),
		daysLeft: total - elapsed,
		status: t < start ? 'upcoming' : t > end ? 'done' : 'current',
		startsIn: dayDiff(t, start)
	};
}

/**
 * Attendance per class name between two dates (inclusive), most classes held first.
 * Classes with the same name (e.g. a lecture on two weekdays) are one subject.
 * @returns {{name:string, attended:number, held:number, pct:number}[]}
 */
export function attendanceBySubject(from, to) {
	return db
		.prepare(
			`SELECT c.name, SUM(a.attended) attended, COUNT(*) held FROM attendance a JOIN classes c ON c.id = a.class_id
			 WHERE a.day BETWEEN ? AND ? GROUP BY c.name ORDER BY held DESC, c.name`
		)
		.all(from, to)
		.map((r) => ({ name: r.name, attended: r.attended, held: r.held, pct: Math.round((r.attended / r.held) * 100) }));
}
