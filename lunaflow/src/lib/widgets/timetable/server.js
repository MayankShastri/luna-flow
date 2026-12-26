import { error } from '@sveltejs/kit';
import { db, today } from '$lib/server/db.js';
import { occurrences, addDays, monday, weekday } from './occurrences.js';

const time = (e) => e.time ?? '';
const byWhen = (a, b) => (a.day + time(a)).localeCompare(b.day + time(b));

export function load(w) {
	const classes = db.prepare('SELECT * FROM classes WHERE widget_id = ? ORDER BY weekday, start').all(w.id);
	const events = db.prepare('SELECT * FROM events WHERE widget_id = ? ORDER BY day, time').all(w.id);
	const marks = db
		.prepare('SELECT a.*, c.name FROM attendance a JOIN classes c ON c.id = a.class_id WHERE c.widget_id = ?')
		.all(w.id);
	const t = today();
	const now = new Date().toTimeString().slice(0, 5);
	const marked = new Map(marks.map((m) => [`${m.class_id}|${m.day}`, m.attended]));

	const upcoming = [
		...occurrences(classes, t, addDays(t, 28))
			.filter((o) => o.day > t || o.end > now)
			.map((o) => ({ name: o.name, day: o.day, time: o.start })),
		...events
			.filter((e) => e.day > t || (e.day === t && (!e.time || e.time >= now)))
			.map((e) => ({ name: e.title, day: e.day, time: e.time, event: true }))
	]
		.sort(byWhen)
		.slice(0, 10);

	const mon = monday(t);
	const week = [0, 1, 2, 3, 4, 5, 6].map((i) => {
		const day = addDays(mon, i);
		const items = [
			...occurrences(classes, day, day).map((o) => ({ name: o.name, time: o.start, end: o.end })),
			...events.filter((e) => e.day === day).map((e) => ({ name: e.title, time: e.time, end: null, event: true }))
		];
		return { day, items: items.sort((a, b) => time(a).localeCompare(time(b))) };
	});

	// Attendance is per subject name (a subject can meet several times a week); held = occurrences marked either way.
	/** @type {Map<string, any>} */
	const stats = new Map();
	for (const c of classes) if ((c.kind ?? 'lecture') !== 'other') stats.set(c.name, { name: c.name, kind: c.kind ?? 'lecture', attended: 0, held: 0 });
	for (const m of marks) {
		const s = stats.get(m.name);
		if (s) {
			s.held++;
			s.attended += m.attended;
		}
	}
	const recent = occurrences(classes, addDays(t, -7), t)
		.map((o) => ({ ...o, attended: marked.get(`${o.class_id}|${o.day}`) ?? null }))
		.reverse();

	// marks: raw attendance rows so pages can show/mark any dated occurrence
	return { today: t, classes, events, upcoming, week, stats: [...stats.values()], recent, marks: marks.map(({ class_id, day, attended }) => ({ class_id, day, attended })) };
}

const clean = (s) => (typeof s === 'string' && s.trim()) || null;
const cleanHue = (v) => (v === '' || v == null ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const cleanClassKind = (v) => (v === 'lecture' || v === 'lab' || v === 'other' ? v : 'lecture');
const parseEx = (s) => (typeof s === 'string' && s ? s.split(',').filter(Boolean) : []);
const addEx = (s, d) => [...new Set([...parseEx(s), d])].sort().join(',');
const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

export const ops = {
	addClass(w, { name, weekday, start, end, from_date, to_date, color = null, repeat = 'weekly', kind = 'lecture' }) {
		weekday = Number(weekday);
		if (!clean(name) || !clean(start) || !clean(end) || !(weekday >= 0 && weekday <= 6)) error(400, 'name, weekday, start, end required');
		db.prepare(
			'INSERT INTO classes (widget_id, name, weekday, start, end, from_date, to_date, color, repeat, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).run(w.id, name.trim(), weekday, start, end, clean(from_date), clean(to_date), cleanHue(color), clean(repeat) ?? 'weekly', cleanClassKind(kind));
	},
	updateClass(w, { id, name, weekday, start, end, color = null, repeat = 'weekly', kind = 'lecture', day = null }) {
		weekday = Number(weekday);
		if (!clean(name) || !clean(start) || !clean(end) || !(weekday >= 0 && weekday <= 6)) error(400, 'name, weekday, start, end required');
		const orig = db.prepare('SELECT from_date, to_date, repeat FROM classes WHERE id = ? AND widget_id = ?').get(id, w.id);
		const rep = clean(repeat) ?? 'weekly';
		const isSingle = rep === 'none' || (orig?.from_date && orig?.to_date && orig.from_date === orig.to_date);
		const targetDay = clean(day);
		const fromDate = targetDay && isSingle ? targetDay : (orig?.from_date ?? null);
		const toDate = targetDay && isSingle ? targetDay : (rep === 'none' && orig?.from_date ? orig.from_date : (orig?.to_date ?? null));
		db.prepare('UPDATE classes SET name = ?, weekday = ?, start = ?, end = ?, from_date = ?, to_date = ?, color = ?, repeat = ?, kind = ? WHERE id = ? AND widget_id = ?').run(
			name.trim(),
			weekday,
			start,
			end,
			fromDate,
			toDate,
			cleanHue(color),
			rep,
			cleanClassKind(kind),
			id,
			w.id
		);
	},
	removeClass(w, { id }) {
		db.prepare('DELETE FROM classes WHERE id = ? AND widget_id = ?').run(id, w.id);
	},
	addEvent(w, { title, day, time, end_time = null, description = '', reminder_mins = null, repeat = 'none', color = null }) {
		if (!clean(title) || !clean(day)) error(400, 'title and day required');
		const rem = reminder_mins === '' || reminder_mins == null ? null : Number(reminder_mins);
		const rep = clean(repeat) ?? 'none';
		db.prepare(
			'INSERT INTO events (widget_id, title, day, time, end_time, description, reminder_mins, repeat, color) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).run(w.id, title.trim(), day, clean(time), clean(end_time), typeof description === 'string' ? description.trim() : '', Number.isFinite(rem) ? rem : null, rep, cleanHue(color));
	},
	updateEvent(w, { id, title, day, time, end_time = null, description = '', reminder_mins = null, repeat = 'none', color = null }) {
		if (!clean(title) || !clean(day)) error(400, 'title and day required');
		const rem = reminder_mins === '' || reminder_mins == null ? null : Number(reminder_mins);
		const rep = clean(repeat) ?? 'none';
		db.prepare(
			'UPDATE events SET title = ?, day = ?, time = ?, end_time = ?, description = ?, reminder_mins = ?, repeat = ?, color = ? WHERE id = ? AND widget_id = ?'
		).run(title.trim(), day, clean(time), clean(end_time), typeof description === 'string' ? description.trim() : '', Number.isFinite(rem) ? rem : null, rep, cleanHue(color), id, w.id);
	},
	removeEvent(w, { id }) {
		db.prepare('DELETE FROM events WHERE id = ? AND widget_id = ?').run(id, w.id);
	},
	editRepeat(w, { kind, id, occDay, scope, changes }) {
		if (!occDay || !['this', 'following', 'all'].includes(scope)) error(400, 'invalid repeat scope');
		if (kind === 'class') {
			const orig = db.prepare('SELECT * FROM classes WHERE id = ? AND widget_id = ?').get(id, w.id);
			if (!orig) return;
			const name = clean(changes.name) ?? orig.name;
			const start = clean(changes.start) ?? orig.start;
			const end = clean(changes.end) ?? orig.end;
			const color = changes.color !== undefined ? cleanHue(changes.color) : orig.color;
			const targetDay = clean(changes.day) ?? occDay;
			const wd = changes.weekday != null ? Number(changes.weekday) : weekday(targetDay);
			const repeat = clean(changes.repeat) ?? orig.repeat ?? 'weekly';
			const classKind = changes.class_kind !== undefined ? cleanClassKind(changes.class_kind) : cleanClassKind(orig.kind);
			if (scope === 'all') {
				db.prepare('UPDATE classes SET name = ?, weekday = ?, start = ?, end = ?, color = ?, repeat = ?, kind = ? WHERE id = ? AND widget_id = ?').run(name, wd, start, end, color, repeat, classKind, id, w.id);
			} else if (scope === 'this') {
				db.prepare('UPDATE classes SET exdates = ? WHERE id = ? AND widget_id = ?').run(addEx(orig.exdates, occDay), id, w.id);
				db.prepare('INSERT INTO classes (widget_id, name, weekday, start, end, from_date, to_date, color, repeat, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, name, wd, start, end, targetDay, targetDay, color, 'none', classKind
				);
			} else {
				// following: from occDay onwards
				if (orig.from_date && occDay <= orig.from_date) {
					db.prepare('UPDATE classes SET name = ?, weekday = ?, start = ?, end = ?, color = ?, repeat = ?, kind = ? WHERE id = ? AND widget_id = ?').run(name, wd, start, end, color, repeat, classKind, id, w.id);
				} else {
					const ex = parseEx(orig.exdates);
					const before = ex.filter((d) => d < occDay).join(',');
					const delta = dayDiff(targetDay, occDay);
					const after = ex.filter((d) => d > occDay).map((d) => addDays(d, delta)).join(',');
					db.prepare('UPDATE classes SET to_date = ?, exdates = ? WHERE id = ? AND widget_id = ?').run(addDays(occDay, -1), before, id, w.id);
					db.prepare('INSERT INTO classes (widget_id, name, weekday, start, end, from_date, to_date, color, repeat, exdates, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
						w.id, name, wd, start, end, targetDay, orig.to_date ?? null, color, repeat, after, classKind
					);
				}
			}
			return;
		}
		if (kind === 'event') {
			const orig = db.prepare('SELECT * FROM events WHERE id = ? AND widget_id = ?').get(id, w.id);
			if (!orig) return;
			const title = clean(changes.title) ?? orig.title;
			const time = changes.time !== undefined ? clean(changes.time) : orig.time;
			const end_time = changes.end_time !== undefined ? clean(changes.end_time) : orig.end_time;
			const description = typeof changes.description === 'string' ? changes.description.trim() : orig.description;
			const remRaw = changes.reminder_mins !== undefined ? changes.reminder_mins : orig.reminder_mins;
			const rem = remRaw === '' || remRaw == null ? null : Number(remRaw);
			const reminder_mins = Number.isFinite(rem) ? rem : null;
			const repeat = (changes.repeat !== undefined ? clean(changes.repeat) : orig.repeat) ?? 'none';
			const color = changes.color !== undefined ? cleanHue(changes.color) : orig.color;
			const targetDay = clean(changes.day) ?? occDay;
			const delta = dayDiff(targetDay, occDay);

			if (scope === 'all') {
				const newStart = delta !== 0 ? addDays(orig.day, delta) : orig.day;
				db.prepare('UPDATE events SET title = ?, day = ?, time = ?, end_time = ?, description = ?, reminder_mins = ?, repeat = ?, color = ? WHERE id = ? AND widget_id = ?').run(
					title, newStart, time, end_time, description, reminder_mins, repeat, color, id, w.id
				);
			} else if (scope === 'this') {
				db.prepare('UPDATE events SET exdates = ? WHERE id = ? AND widget_id = ?').run(addEx(orig.exdates, occDay), id, w.id);
				db.prepare('INSERT INTO events (widget_id, title, day, time, end_time, description, reminder_mins, repeat, color) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, title, targetDay, time, end_time, description, reminder_mins, 'none', color
				);
			} else {
				if (occDay <= orig.day) {
					db.prepare('UPDATE events SET title = ?, day = ?, time = ?, end_time = ?, description = ?, reminder_mins = ?, repeat = ?, color = ? WHERE id = ? AND widget_id = ?').run(
						title, targetDay, time, end_time, description, reminder_mins, repeat, color, id, w.id
					);
				} else {
					const ex = parseEx(orig.exdates);
					const before = ex.filter((d) => d < occDay).join(',');
					const after = ex.filter((d) => d > occDay).map((d) => addDays(d, delta)).join(',');
					db.prepare('UPDATE events SET until_date = ?, exdates = ? WHERE id = ? AND widget_id = ?').run(addDays(occDay, -1), before, id, w.id);
					db.prepare('INSERT INTO events (widget_id, title, day, time, end_time, description, reminder_mins, repeat, color, until_date, exdates) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
						w.id, title, targetDay, time, end_time, description, reminder_mins, repeat, color, orig.until_date ?? null, after
					);
				}
			}
		}
	},
	deleteRepeat(w, { kind, id, occDay, scope }) {
		if (!occDay || !['this', 'following', 'all'].includes(scope)) error(400, 'invalid repeat scope');
		if (kind === 'class') {
			const orig = db.prepare('SELECT * FROM classes WHERE id = ? AND widget_id = ?').get(id, w.id);
			if (!orig) return;
			if (scope === 'all' || (scope === 'following' && orig.from_date && occDay <= orig.from_date)) {
				db.prepare('DELETE FROM classes WHERE id = ? AND widget_id = ?').run(id, w.id);
			} else if (scope === 'this') {
				db.prepare('UPDATE classes SET exdates = ? WHERE id = ? AND widget_id = ?').run(addEx(orig.exdates, occDay), id, w.id);
			} else {
				db.prepare('UPDATE classes SET to_date = ? WHERE id = ? AND widget_id = ?').run(addDays(occDay, -1), id, w.id);
			}
			return;
		}
		if (kind === 'event') {
			const orig = db.prepare('SELECT * FROM events WHERE id = ? AND widget_id = ?').get(id, w.id);
			if (!orig) return;
			if (scope === 'all' || (scope === 'following' && occDay <= orig.day)) {
				db.prepare('DELETE FROM events WHERE id = ? AND widget_id = ?').run(id, w.id);
			} else if (scope === 'this') {
				db.prepare('UPDATE events SET exdates = ? WHERE id = ? AND widget_id = ?').run(addEx(orig.exdates, occDay), id, w.id);
			} else {
				db.prepare('UPDATE events SET until_date = ? WHERE id = ? AND widget_id = ?').run(addDays(occDay, -1), id, w.id);
			}
		}
	},
	setSubjectKind(w, { name, kind }) {
		if (!clean(name)) error(400, 'name required');
		db.prepare('UPDATE classes SET kind = ? WHERE name = ? AND widget_id = ?').run(cleanClassKind(kind), name.trim(), w.id);
	},
	convertItem(w, { fromKind, id, occDay, scope = 'all', data }) {
		if (!['all', 'this', 'following'].includes(scope)) error(400, 'invalid scope');
		const targetDay = clean(data.day) ?? occDay;
		if (!targetDay) error(400, 'day required');

		if (fromKind === 'event') {
			const orig = db.prepare('SELECT * FROM events WHERE id = ? AND widget_id = ?').get(id, w.id);
			if (!orig) return;
			const name = clean(data.title) ?? orig.title;
			const start = clean(data.start) ?? clean(orig.time) ?? '09:00';
			const end = clean(data.end) ?? clean(orig.end_time) ?? '10:00';
			const color = data.color !== undefined ? cleanHue(data.color) : orig.color;
			const repeat = clean(data.repeat) ?? orig.repeat ?? 'none';
			const classKind = cleanClassKind(data.class_kind);
			const wd = data.weekday != null ? Number(data.weekday) : weekday(targetDay);

			if (scope === 'this' && (orig.repeat || 'none') !== 'none') {
				db.prepare('UPDATE events SET exdates = ? WHERE id = ? AND widget_id = ?').run(addEx(orig.exdates, occDay), id, w.id);
				db.prepare('INSERT INTO classes (widget_id, name, weekday, start, end, from_date, to_date, color, repeat, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, name, wd, start, end, targetDay, targetDay, color, 'none', classKind
				);
			} else if (scope === 'following' && (orig.repeat || 'none') !== 'none' && occDay > orig.day) {
				const ex = parseEx(orig.exdates);
				const before = ex.filter((d) => d < occDay).join(',');
				const delta = dayDiff(targetDay, occDay);
				const after = ex.filter((d) => d > occDay).map((d) => addDays(d, delta)).join(',');
				db.prepare('UPDATE events SET until_date = ?, exdates = ? WHERE id = ? AND widget_id = ?').run(addDays(occDay, -1), before, id, w.id);
				db.prepare('INSERT INTO classes (widget_id, name, weekday, start, end, from_date, to_date, color, repeat, exdates, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, name, wd, start, end, targetDay, orig.until_date ?? null, color, repeat, after, classKind
				);
			} else {
				const toDate = repeat === 'none' ? targetDay : orig.until_date ?? null;
				db.prepare('DELETE FROM events WHERE id = ? AND widget_id = ?').run(id, w.id);
				db.prepare('INSERT INTO classes (widget_id, name, weekday, start, end, from_date, to_date, color, repeat, exdates, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, name, wd, start, end, targetDay, toDate, color, repeat, orig.exdates ?? '', classKind
				);
			}
			return;
		}

		if (fromKind === 'class') {
			const orig = db.prepare('SELECT * FROM classes WHERE id = ? AND widget_id = ?').get(id, w.id);
			if (!orig) return;
			const title = clean(data.title) ?? orig.name;
			const time = data.allDay ? null : (clean(data.start) ?? orig.start);
			const endTime = data.allDay ? null : (clean(data.end) ?? orig.end);
			const description = typeof data.description === 'string' ? data.description.trim() : '';
			const remRaw = data.reminder_mins;
			const rem = remRaw === '' || remRaw == null ? null : Number(remRaw);
			const reminder_mins = Number.isFinite(rem) ? rem : null;
			const repeat = clean(data.repeat) ?? orig.repeat ?? 'none';
			const color = data.color !== undefined ? cleanHue(data.color) : orig.color;
			const isSingle = (orig.repeat || 'weekly') === 'none' || (orig.from_date && orig.to_date && orig.from_date === orig.to_date);

			if (scope === 'this' && !isSingle) {
				db.prepare('UPDATE classes SET exdates = ? WHERE id = ? AND widget_id = ?').run(addEx(orig.exdates, occDay), id, w.id);
				db.prepare('INSERT INTO events (widget_id, title, day, time, end_time, description, reminder_mins, repeat, color) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, title, targetDay, time, endTime, description, reminder_mins, 'none', color
				);
			} else if (scope === 'following' && !isSingle && (!orig.from_date || occDay > orig.from_date)) {
				const ex = parseEx(orig.exdates);
				const before = ex.filter((d) => d < occDay).join(',');
				const delta = dayDiff(targetDay, occDay);
				const after = ex.filter((d) => d > occDay).map((d) => addDays(d, delta)).join(',');
				db.prepare('UPDATE classes SET to_date = ?, exdates = ? WHERE id = ? AND widget_id = ?').run(addDays(occDay, -1), before, id, w.id);
				db.prepare('INSERT INTO events (widget_id, title, day, time, end_time, description, reminder_mins, repeat, color, until_date, exdates) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, title, targetDay, time, endTime, description, reminder_mins, repeat, color, orig.to_date ?? null, after
				);
			} else {
				db.prepare('DELETE FROM classes WHERE id = ? AND widget_id = ?').run(id, w.id);
				db.prepare('INSERT INTO events (widget_id, title, day, time, end_time, description, reminder_mins, repeat, color, until_date, exdates) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
					w.id, title, targetDay, time, endTime, description, reminder_mins, repeat, color, orig.to_date ?? null, orig.exdates ?? ''
				);
			}
		}
	},
	mark(w, { class_id, day, attended }) {
		if (attended == null) {
			db.prepare(
				'DELETE FROM attendance WHERE class_id = ? AND day = ? AND class_id IN (SELECT id FROM classes WHERE widget_id = ?)'
			).run(class_id, day, w.id);
		} else {
			db.prepare(
				'INSERT OR REPLACE INTO attendance (class_id, day, attended) SELECT id, ?, ? FROM classes WHERE id = ? AND widget_id = ?'
			).run(day, attended ? 1 : 0, class_id, w.id);
		}
	}
};
