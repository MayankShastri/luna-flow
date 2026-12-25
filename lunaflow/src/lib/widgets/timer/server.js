import { error } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';

const DAY = 86400000;
const minutes = (w) => ({ work: w.config.work ?? 25, brk: w.config.brk ?? 5 });

// A pomodoro can't outlast its work period, even if nobody had the page open when it ended.
function close(w, s, now = Date.now()) {
	const cap = s.mode === 'structured' ? Date.parse(s.start) + minutes(w).work * 60000 : Infinity;
	db.prepare('UPDATE sessions SET end = ? WHERE id = ?').run(new Date(Math.min(now, cap)).toISOString(), s.id);
}

const running = (w) => db.prepare('SELECT * FROM sessions WHERE widget_id = ? AND end IS NULL').get(w.id);

export function load(w) {
	let run = running(w);
	if (run?.mode === 'structured' && Date.now() - Date.parse(run.start) >= minutes(w).work * 60000) {
		close(w, run);
		run = null;
	}
	const done = 'SELECT id, label, mode, start, end FROM sessions WHERE widget_id = ? AND end IS NOT NULL';
	return {
		...minutes(w),
		running: run ?? null,
		// 8 days so the client can bucket the last 7 local days regardless of timezone
		week: db.prepare(`${done} AND start >= ?`).all(w.id, new Date(Date.now() - 8 * DAY).toISOString()),
		recent: db.prepare(`${done} ORDER BY start DESC LIMIT 5`).all(w.id),
		// label suggestions, most recently used first
		labels: db
			.prepare("SELECT label FROM sessions WHERE widget_id = ? AND label != '' GROUP BY label ORDER BY MAX(start) DESC LIMIT 8")
			.all(w.id)
			.map((/** @type {any} */ r) => r.label)
	};
}

export const ops = {
	start(w, { mode, label = '' }) {
		if (!['structured', 'freerun'].includes(mode)) error(400, 'bad mode');
		if (running(w)) error(409, 'a session is already running');
		db.prepare('INSERT INTO sessions (widget_id, label, mode, start) VALUES (?, ?, ?, ?)').run(
			w.id, String(label).trim(), mode, new Date().toISOString()
		);
	},
	stop(w) {
		const s = running(w);
		if (s) close(w, s);
	},
	remove(w, { id }) {
		db.prepare('DELETE FROM sessions WHERE id = ? AND widget_id = ?').run(id, w.id);
	},
	durations(w, { work, brk }) {
		const clamp = (n, d) => Math.min(180, Math.max(1, Math.round(Number(n ?? d)) || d));
		const config = { ...w.config, work: clamp(work, 25), brk: clamp(brk, 5) };
		db.prepare('UPDATE widgets SET config = ? WHERE id = ?').run(JSON.stringify(config), w.id);
	}
};
