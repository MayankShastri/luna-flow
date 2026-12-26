<script>
	import { ChevronLeft, ChevronRight, Flag, UserCheck, Check, X, CalendarDays, Trash2, TriangleAlert, Clock, Repeat, Bell, AlignLeft, MoreHorizontal, Scissors, Copy, CopyPlus, Palette, Maximize2, Minimize2 } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Tabs from '$lib/ui/Tabs.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import WeekGrid from '$lib/calendar/WeekGrid.svelte';
	import MonthGrid from '$lib/calendar/MonthGrid.svelte';
	import { weekOf, monthCells, shiftMonth, addDays } from '$lib/calendar/layout.js';
	import { occurrences } from '$lib/widgets/timetable/occurrences.js';
	import { hue } from '$lib/widgets/timetable/hue.js';
	import { relDay, daysUntil, urgency } from '$lib/widgets/deadlines/when.js';
	import { fmtDate } from '$lib/charts/format.js';
	import { api, apiBatch } from '$lib/api.js';
	import { page } from '$app/state';
	import { sectionFor } from '$lib/nav.js';

	/** @typedef {import('$lib/calendar/layout.js').Item} Item */
	let { data } = $props();
	const s = /** @type {any} */ (sectionFor('/calendar'));

	let view = $state(page.url.searchParams.get('view') === 'month' ? 'month' : 'week');
	let wideView = $state(false);
	$effect(() => {
		if (localStorage.getItem('lunarflow:cal-wide') === '1') wideView = true;
	});
	function toggleWide() {
		wideView = !wideView;
		localStorage.setItem('lunarflow:cal-wide', wideView ? '1' : '0');
	}
	let anchor = $state('');
	let snapSeq = $state(0);
	let day = $derived(anchor || data.today); // selected day (phone agenda) + the week/month shown
	let now = $state(new Date());
	$effect(() => {
		const t = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(t);
	});
	let nowHM = $derived(now.toTimeString().slice(0, 5));

	let marked = $derived(new Map(data.marks.map((/** @type {any} */ m) => [`${m.class_id}|${m.day}`, m.attended])));
	let byId = $derived(new Map(data.classes.map((/** @type {any} */ c) => [c.id, c])));

	/** Expand a single event across [from, to] according to its repeat rule. @param {any} e @param {string} from @param {string} to */
	function expandEvent(e, from, to) {
		const rep = e.repeat || 'none';
		const ex = e.exdates ? new Set(e.exdates.split(',').filter(Boolean)) : null;
		const base = { kind: /** @type {const} */ ('event'), name: e.title, start: e.time || null, end: e.end_time || null, id: e.id, widget_id: e.widget_id, description: e.description || '', repeat: rep, reminder_mins: e.reminder_mins ?? null, color: e.color ?? null };
		if (rep === 'none') {
			return e.day >= from && e.day <= to && !ex?.has(e.day) ? [{ ...base, key: `e${e.id}`, day: e.day }] : [];
		}
		const out = [];
		const startMs = Date.parse(e.day);
		const startWd = new Date(e.day + 'T12:00:00').getDay();
		const startDayNum = +e.day.slice(8);
		const startMo = e.day.slice(5);
		const end = e.until_date && e.until_date < to ? e.until_date : to;
		for (let d = from > e.day ? from : e.day; d <= end; d = addDays(d, 1)) {
			if (ex?.has(d)) continue;
			const diffDays = Math.round((Date.parse(d) - startMs) / 864e5);
			if (diffDays < 0) continue;
			const wd = new Date(d + 'T12:00:00').getDay();
			const hit =
				rep === 'daily' ||
				(rep === 'weekdays' && wd >= 1 && wd <= 5) ||
				(rep === 'weekly' && wd === startWd) ||
				(rep === 'biweekly' && wd === startWd && Math.floor(diffDays / 7) % 2 === 0) ||
				(rep === 'monthly' && +d.slice(8) === startDayNum) ||
				(rep === 'yearly' && d.slice(5) === startMo);
			if (hit) out.push({ ...base, key: `e${e.id}|${d}`, day: d });
		}
		return out;
	}

	/** Everything between two days (inclusive) as calendar items. @param {string} from @param {string} to @returns {Item[]} */
	function itemsIn(from, to) {
		return [
			...occurrences(data.classes, from, to).map((o) => {
				const cls = byId.get(o.class_id);
				return {
					key: `c${o.class_id}|${o.day}`, kind: /** @type {const} */ ('class'), class_kind: cls?.kind ?? 'lecture', name: o.name, day: o.day, start: o.start, end: o.end,
					attended: marked.get(`${o.class_id}|${o.day}`) ?? null, class_id: o.class_id, widget_id: cls?.widget_id, color: cls?.color ?? null, repeat: cls?.repeat ?? 'weekly'
				};
			}),
			...data.events.flatMap((/** @type {any} */ e) => expandEvent(e, from, to)),
			...data.deadlines
				.filter((/** @type {any} */ d) => d.day >= from && d.day <= to)
				.map((/** @type {any} */ d) => ({ key: `d${d.id}`, kind: /** @type {const} */ ('due'), name: d.title, day: d.day, start: null, end: null, source: d.source }))
		].sort((a, b) => (a.day + (a.start ?? '')).localeCompare(b.day + (b.start ?? '')));
	}

	let week = $derived(weekOf(day));
	let extraBefore = $state(14);
	let extraAfter = $state(21);
	let stripDays = $derived(Array.from({ length: extraBefore + extraAfter }, (_, i) => addDays(week[0], i - extraBefore)));
	let ym = $derived(day.slice(0, 7));
	let cells = $derived(monthCells(ym));
	let monthStart = $derived(cells[0]);
	let shown = $derived(view === 'week' ? itemsIn(stripDays[0], stripDays[stripDays.length - 1]) : itemsIn(addDays(monthStart, -42), addDays(monthStart, 18 * 7 - 43)));
	let title = $derived(
		view === 'month'
			? fmtDate(ym + '-01', { month: 'long', year: 'numeric' })
			: `${fmtDate(week[0], { day: 'numeric', month: 'short' })} – ${fmtDate(week[6], { day: 'numeric', month: 'short', year: 'numeric' })}`
	);
	/** @param {number} n */
	const shift = (n) => {
		anchor = view === 'week' ? addDays(day, 7 * n) : shiftMonth(ym, n) + '-01';
		extraBefore = 14;
		extraAfter = 21;
		snapSeq++;
	};
	let isNow = $derived(view === 'week' ? week.includes(data.today) : ym === data.today.slice(0, 7));

	/** @param {Item} it */
	const ended = (it) => it.day < data.today || (it.day === data.today && (it.end ?? '99') <= nowHM);

	// Side column: Attendance (top) + Deadlines (bottom)
	let todayItems = $derived(itemsIn(data.today, data.today));
	let todayClasses = $derived(todayItems.filter((i) => i.kind === 'class'));
	let upcoming = $derived(
		itemsIn(data.today, addDays(data.today, 14))
			.filter((i) => i.kind !== 'due' && (i.day > data.today || !i.start || (i.end ?? i.start) > nowHM))
			.slice(0, 4)
	);
	/** @param {string} d */
	const dayLabel = (d) => (d === data.today ? 'Today' : d === addDays(data.today, 1) ? 'Tomorrow' : fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' }));

	// Attendance day/date selector: defaults to today in the current week, or a custom picked date
	let thisWeek = $derived(weekOf(data.today));
	let pickedWeekDay = $state('');
	let customDate = $state('');
	let attDate = $derived(customDate || pickedWeekDay || data.today);
	let dayLectures = $derived(itemsIn(attDate, attDate).filter((i) => i.kind === 'class' && /** @type {any} */ (i).class_kind !== 'other'));
	const fmtDMY = (/** @type {string} */ ymd) => {
		const [y, m, d] = ymd.split('-');
		return `${d}/${m}/${y}`;
	};
	/** @type {HTMLInputElement | undefined} */
	let attDateInput = $state();

	// Attendance per subject name (across timetables), grouped case-insensitively
	let stats = $derived.by(() => {
		/** @type {Map<string, {name:string, kind:'lecture'|'lab', widget_id:number, attended:number, held:number}>} */
		const m = new Map();
		for (const c of data.classes) {
			const k = c.kind ?? 'lecture';
			if (k === 'other') continue;
			const key = c.name.trim().toLowerCase();
			if (!m.has(key)) m.set(key, { name: c.name.trim(), kind: k, widget_id: c.widget_id, attended: 0, held: 0 });
		}
		for (const k of data.marks) {
			const cls = byId.get(k.class_id);
			const st = cls ? m.get(cls.name.trim().toLowerCase()) : undefined;
			if (st) (st.held++, (st.attended += k.attended));
		}
		return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
	});
	let lectureStats = $derived(stats.filter((x) => x.kind === 'lecture'));
	let labStats = $derived(stats.filter((x) => x.kind === 'lab'));
	/** @param {{ name: string, widget_id: number }} x @param {'lecture'|'lab'|'other'} kind */
	function setSubjectKind(x, kind) {
		return api({ id: x.widget_id, op: 'setSubjectKind', args: { name: x.name, kind } });
	}
	let overall = $derived.by(() => {
		const a = stats.reduce((n, x) => n + x.attended, 0), h = stats.reduce((n, x) => n + x.held, 0);
		return h ? Math.round((100 * a) / h) : null;
	});
	/** @param {{attended:number, held:number}} x */
	const pct = (x) => (x.held ? Math.round((100 * x.attended) / x.held) : null);
	/** Classes you can still skip (≥75%) or must attend in a row to get back to 75%. @param {{attended:number, held:number}} x */
	function margin(x) {
		if (!x.held) return 'No classes marked yet';
		const need = 3 * x.held - 4 * x.attended;
		if (need > 0) return `Attend next ${need} to reach 75%`;
		const skip = Math.floor((4 * x.attended) / 3 - x.held);
		return skip > 0 ? `Can miss ${skip} and stay ≥ 75%` : 'Right at the line';
	}
	// Ended classes to mark: today's (any state) + unmarked from the last week
	let toMark = $derived(
		itemsIn(addDays(data.today, -7), data.today)
			.filter((i) => i.kind === 'class' && /** @type {any} */ (i).class_kind !== 'other' && ended(i) && (i.day === data.today || i.attended == null))
			.reverse()
	);

	/** @param {Item} it @param {boolean} v */
	function mark(it, v) {
		return api({ id: it.widget_id, op: 'mark', args: { class_id: it.class_id, day: it.day, attended: it.attended === +v ? null : v } });
	}

	// Due-item dialog (for tracker deadlines clicked on the grid)
	/** @type {Item | null} */
	let pickedDue = $state(null);
	/** @type {HTMLDialogElement | undefined} */
	let dlg = $state();

	/** @param {Item} it @param {{ colLeft: number, colRight: number, y: number }} [pos] */
	function pick(it, pos) {
		if (it.kind === 'due') {
			pickedDue = it;
			dlg?.showModal();
			return;
		}
		placePop(pos);
		menuOpen = false;
		if (it.kind === 'class') {
			const ck = /** @type {'lecture'|'lab'|'other'} */ (byId.get(it.class_id)?.kind ?? 'lecture');
			const orig = { type: ck, title: it.name, day: it.day, start: it.start ?? '09:00', end: it.end ?? '10:00', allDay: false, repeat: /** @type {any} */ (it).repeat ?? 'weekly', description: '', reminder: '', color: /** @type {any} */ (it).color ?? null };
			editTarget = { kind: 'class', id: /** @type {number} */ (it.class_id), widget_id: /** @type {number} */ (it.widget_id), day: it.day, key: it.key, attended: it.attended ?? null, orig };
			evType = ck;
			evTitle = orig.title;
			evDay = orig.day;
			evStart = orig.start;
			evEnd = orig.end;
			evAllDay = false;
			evRepeat = orig.repeat;
			evDesc = '';
			evReminder = '';
			evColor = orig.color;
		} else {
			const ev = /** @type {any} */ (it);
			const orig = { type: /** @type {'event'} */ ('event'), title: ev.name, day: ev.day, start: ev.start ?? '09:00', end: ev.end ?? '10:00', allDay: !ev.start, repeat: ev.repeat ?? 'none', description: ev.description ?? '', reminder: ev.reminder_mins == null ? '' : String(ev.reminder_mins), color: ev.color ?? null };
			editTarget = { kind: 'event', id: ev.id, widget_id: ev.widget_id, day: ev.day, key: it.key, orig };
			evType = 'event';
			evTitle = orig.title;
			evDay = orig.day;
			evStart = orig.start;
			evEnd = orig.end;
			evAllDay = orig.allDay;
			evRepeat = orig.repeat;
			evDesc = orig.description;
			evReminder = orig.reminder;
			evColor = orig.color;
		}
		createOpen = true;
	}

	let summary = $derived.by(() => {
		const n = todayClasses.length;
		const next = upcoming.find((i) => i.day === data.today && i.start);
		const parts = [n ? `${n} ${n === 1 ? 'class' : 'classes'} today` : 'No classes today'];
		if (next) parts.push(`Next: ${next.name} at ${next.start}`);
		const due = data.deadlines.filter((/** @type {any} */ d) => daysUntil(d.day, data.today) <= 7).length;
		if (due) parts.push(`${due} due this week`);
		return parts.join(' · ');
	});
	let agenda = $derived(shown.filter((i) => i.day === day));

	// Notion-style compact floating popover (Create & Edit + Cut/Copy/Duplicate/Delete)
	let createOpen = $state(false);
	let menuOpen = $state(false);
	let popX = $state(0);
	let popY = $state(0);
	/** @type {null | { kind: 'class' | 'event', id: number, widget_id: number, day: string, key: string, attended?: number | null, orig?: any }} */
	let editTarget = $state(null);
	/** @type {Set<string>} */
	let selectedKeys = $state(new Set());
	/** @type {any[]} */
	let clipboard = $state([]);

	/** @type {null | { title: string, day: string, time: string, count: number, onCombine: () => Promise<void>, onKeepBoth: () => Promise<void> }} */
	let dupPrompt = $state(null);
	let dupSaving = $state(false);

	/** @param {string} title @param {string} targetDay @param {string | null} start @param {string | null} end @param {string | null} [ignoreKey] */
	function findDuplicate(title, targetDay, start, end, ignoreKey = null) {
		const norm = title.trim().toLowerCase();
		if (!norm || !targetDay) return null;
		const s = start ?? '';
		const e = end ?? '';
		return itemsIn(targetDay, targetDay).find(
			(x) =>
				x.key !== ignoreKey &&
				(x.kind === 'class' || x.kind === 'event') &&
				x.name.trim().toLowerCase() === norm &&
				(x.start ?? '') === s &&
				(x.end ?? '') === e
		) ?? null;
	}

	/** @param {'combine' | 'keep'} action */
	async function resolveDup(action) {
		if (!dupPrompt) return;
		dupSaving = true;
		try {
			if (action === 'combine') await dupPrompt.onCombine();
			else await dupPrompt.onKeepBoth();
			dupPrompt = null;
		} finally {
			dupSaving = false;
		}
	}

	/** @type {null | { mode: 'edit' | 'delete', title: string, fromPopover: boolean, diffs: { label: string, oldVal: string, newVal: string }[], apply: (scope: 'this' | 'following' | 'all') => Promise<void> }} */
	let repeatPrompt = $state(null);
	let repeatScope = $state(/** @type {'this' | 'following' | 'all'} */ ('this'));
	let repeatSaving = $state(false);

	/** @param {any} it */
	function isRepeating(it) {
		if (!it) return false;
		if (it.kind === 'class') {
			const c = byId.get(it.class_id ?? it.id);
			if ((c?.repeat ?? it.repeat ?? 'weekly') === 'none') return false;
			return !(c?.from_date && c?.to_date && c.from_date === c.to_date);
		}
		if (it.kind === 'event') return (it.repeat || 'none') !== 'none';
		return false;
	}

	/** @param {number | null | undefined} h */
	function colorLabel(h) {
		if (h == null) return 'Auto';
		return COLOR_SWATCHES.find((c) => c.h === h)?.label ?? `Hue ${h}`;
	}

	/** @param {'this' | 'following' | 'all'} scope */
	async function confirmRepeat(scope) {
		if (!repeatPrompt) return;
		repeatSaving = true;
		try {
			await repeatPrompt.apply(scope);
			repeatPrompt = null;
		} finally {
			repeatSaving = false;
		}
	}

	function discardRepeat() {
		const fromPop = repeatPrompt?.fromPopover;
		repeatPrompt = null;
		if (fromPop) {
			createOpen = false;
			editTarget = null;
			menuOpen = false;
		}
	}

	const COLOR_SWATCHES = [
		{ h: 215, label: 'Moonlight' },
		{ h: 232, label: 'Indigo' },
		{ h: 255, label: 'Lavender' },
		{ h: 195, label: 'Mist' },
		{ h: 174, label: 'Seafoam' },
		{ h: 156, label: 'Sage' },
		{ h: 282, label: 'Plum' },
		{ h: 340, label: 'Rose' },
		{ h: 16, label: 'Peach' },
		{ h: 38, label: 'Harvest' }
	];

	/** @typedef {'event' | 'lecture' | 'lab' | 'other'} ItemType */
	const isClassType = (/** @type {ItemType} */ t) => t !== 'event';
	const typeLabel = (/** @type {ItemType} */ t) => ({ event: 'Event', lecture: 'Lecture', lab: 'Lab', other: 'Break / Other' }[t] ?? 'Event');

	let evType = $state(/** @type {ItemType} */ ('event'));
	let evTitle = $state('');
	let similarSubjects = $derived.by(() => {
		const q = evTitle.trim().toLowerCase().replace(/\s+/g, ' ');
		if (q.length < 2) return [];
		const exact = stats.find((s) => s.name.toLowerCase() === q);
		if (exact) {
			return evType === 'event' || evTitle.trim() !== exact.name ? [{ ...exact, exact: true }] : [];
		}
		return stats
			.filter((s) => {
				const n = s.name.toLowerCase();
				return n.includes(q) || q.includes(n) || n.split(/\s+/)[0] === q.split(/\s+/)[0];
			})
			.slice(0, 2)
			.map((s) => ({ ...s, exact: false }));
	});
	let evDay = $state('');
	let evStart = $state('09:00');
	let evEnd = $state('10:00');
	let evAllDay = $state(false);
	let evRepeat = $state('none');
	let evDesc = $state('');
	let evReminder = $state('30');
	let evColor = $state(/** @type {number | null} */ (null));
	let evSaving = $state(false);

	function placePop(/** @type {{ colLeft: number, colRight: number, y: number } | undefined} */ pos) {
		const w = 310;
		const h = 440;
		const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
		const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
		if (pos) {
			popX = pos.colRight + w + 20 < vw ? pos.colRight + 10 : Math.max(12, pos.colLeft - w - 10);
			popY = Math.max(12, Math.min(vh - h - 12, pos.y - 60));
		} else {
			popX = Math.max(12, Math.round((vw - w) / 2));
			popY = Math.max(12, Math.round((vh - h) / 2));
		}
	}

	/** @param {{ day: string, start: string, end: string, colLeft: number, colRight: number, y: number }} sel */
	function openCreate(sel) {
		placePop(sel);
		editTarget = null;
		menuOpen = false;
		evType = 'event';
		evTitle = '';
		evDay = sel.day;
		evStart = sel.start;
		evEnd = sel.end;
		evAllDay = false;
		evRepeat = 'none';
		evDesc = '';
		evReminder = '30';
		evColor = null;
		createOpen = true;
	}

	function pasteClipboard() {
		if (!clipboard.length) return;
		const c = clipboard[0];
		evType = c.class_kind ?? (c.kind === 'class' ? 'lecture' : 'event');
		evTitle = c.title;
		if (c.start) evStart = c.start;
		if (c.end) evEnd = c.end;
		evAllDay = c.allDay;
		evRepeat = c.repeat;
		evDesc = c.description;
		evReminder = c.reminder;
		evColor = c.color;
	}

	function buildPopoverDiffs() {
		const o = editTarget?.orig;
		if (!o) return [];
		/** @type {{ label: string, oldVal: string, newVal: string }[]} */
		const diffs = [];
		if (evType !== o.type) diffs.push({ label: 'Type', oldVal: typeLabel(o.type), newVal: typeLabel(evType) });
		const t = evTitle.trim();
		if (t !== o.title) diffs.push({ label: 'Title', oldVal: o.title, newVal: t });
		if (evDay !== o.day) diffs.push({ label: 'Date', oldVal: fmtDMY(o.day), newVal: fmtDMY(evDay) });
		const oldTime = o.allDay ? 'All day' : `${o.start}–${o.end}`;
		const newTime = (evType === 'event' && evAllDay) ? 'All day' : `${evStart}–${evEnd}`;
		if (newTime !== oldTime) diffs.push({ label: 'Time', oldVal: oldTime, newVal: newTime });
		if (evRepeat !== o.repeat) diffs.push({ label: 'Repeat', oldVal: o.repeat, newVal: evRepeat });
		if (evColor !== o.color) diffs.push({ label: 'Color', oldVal: colorLabel(o.color), newVal: colorLabel(evColor) });
		if (evType === 'event' && editTarget?.kind === 'event' && evDesc.trim() !== o.description) diffs.push({ label: 'Description', oldVal: o.description || '—', newVal: evDesc.trim() || '—' });
		if (evType === 'event' && editTarget?.kind === 'event' && evReminder !== o.reminder) diffs.push({ label: 'Reminder', oldVal: o.reminder ? `${o.reminder} min` : 'None', newVal: evReminder ? `${evReminder} min` : 'None' });
		return diffs;
	}

	async function saveEvent(e) {
		e.preventDefault();
		const widgetId = editTarget?.widget_id ?? data.tables[0]?.id;
		if (!widgetId || !evTitle.trim() || !evDay) return;

		const targetIsClass = isClassType(evType);
		const wd = new Date(evDay + 'T12:00:00').getDay();

		if (editTarget) {
			const diffs = buildPopoverDiffs();
			if (!diffs.length) {
				createOpen = false;
				editTarget = null;
				return;
			}
			const typeChanged = (editTarget.kind === 'class') !== targetIsClass;
			const repeating = isRepeating({ kind: editTarget.kind, id: editTarget.id, class_id: editTarget.id, repeat: editTarget.orig?.repeat });
			if (repeating) {
				const target = editTarget;
				const convData = {
					title: evTitle.trim(),
					day: evDay,
					weekday: wd,
					start: evStart,
					end: evEnd,
					allDay: targetIsClass ? false : evAllDay,
					description: evDesc.trim(),
					repeat: evRepeat,
					reminder_mins: evReminder === '' ? null : Number(evReminder),
					color: evColor,
					class_kind: targetIsClass ? evType : undefined
				};
				const changes =
					target.kind === 'class'
						? { name: evTitle.trim(), day: evDay, weekday: wd, start: evStart, end: evEnd, color: evColor, repeat: evRepeat, class_kind: evType }
						: { title: evTitle.trim(), day: evDay, time: evAllDay ? null : evStart, end_time: evAllDay ? null : evEnd, description: evDesc.trim(), repeat: evRepeat, reminder_mins: evReminder === '' ? null : Number(evReminder), color: evColor };
				repeatScope = 'this';
				repeatPrompt = {
					mode: 'edit',
					title: target.orig?.title ?? evTitle.trim(),
					fromPopover: true,
					diffs,
					apply: async (scope) => {
						if (typeChanged) {
							await api({ id: widgetId, op: 'convertItem', args: { fromKind: target.kind, id: target.id, occDay: target.day, scope, data: convData } });
						} else {
							await api({ id: widgetId, op: 'editRepeat', args: { kind: target.kind, id: target.id, occDay: target.day, scope, changes } });
						}
						createOpen = false;
						editTarget = null;
					}
				};
				return;
			}
		}

		const runSave = async () => {
			evSaving = true;
			try {
				if (editTarget && (editTarget.kind === 'class') !== targetIsClass) {
					await api({
						id: widgetId,
						op: 'convertItem',
						args: {
							fromKind: editTarget.kind,
							id: editTarget.id,
							occDay: editTarget.day,
							scope: 'all',
							data: {
								title: evTitle.trim(),
								day: evDay,
								weekday: wd,
								start: evStart,
								end: evEnd,
								allDay: targetIsClass ? false : evAllDay,
								description: evDesc.trim(),
								repeat: evRepeat,
								reminder_mins: evReminder === '' ? null : Number(evReminder),
								color: evColor,
								class_kind: targetIsClass ? evType : undefined
							}
						}
					});
				} else if (targetIsClass) {
					await api({
						id: widgetId,
						op: editTarget ? 'updateClass' : 'addClass',
						args: {
							...(editTarget && { id: editTarget.id }),
							name: evTitle.trim(),
							weekday: wd,
							day: evDay,
							start: evStart,
							end: evEnd,
							color: evColor,
							repeat: evRepeat,
							kind: evType,
							...(!editTarget && { from_date: evDay, ...(evRepeat === 'none' && { to_date: evDay }) })
						}
					});
				} else {
					await api({
						id: widgetId,
						op: editTarget ? 'updateEvent' : 'addEvent',
						args: {
							...(editTarget && { id: editTarget.id }),
							title: evTitle.trim(),
							day: evDay,
							time: evAllDay ? null : evStart,
							end_time: evAllDay ? null : evEnd,
							description: evDesc.trim(),
							repeat: evRepeat,
							reminder_mins: evReminder === '' ? null : Number(evReminder),
							color: evColor
						}
					});
				}
				createOpen = false;
				editTarget = null;
			} finally {
				evSaving = false;
			}
		};

		const dupStart = targetIsClass || !evAllDay ? evStart : null;
		const dupEnd = targetIsClass || !evAllDay ? evEnd : null;
		const dup = findDuplicate(evTitle.trim(), evDay, dupStart, dupEnd, editTarget?.key ?? null);
		if (dup) {
			const target = editTarget;
			dupPrompt = {
				title: evTitle.trim(),
				day: evDay,
				time: dupStart ? `${dupStart}–${dupEnd}` : 'All day',
				count: 1,
				onCombine: async () => {
					if (target) {
						await api({ id: target.widget_id, op: target.kind === 'class' ? 'removeClass' : 'removeEvent', args: { id: target.id } });
					}
					createOpen = false;
					editTarget = null;
				},
				onKeepBoth: runSave
			};
			return;
		}
		await runSave();
	}

	function copyCurrent() {
		if (!editTarget) return;
		clipboard = [{
			kind: editTarget.kind,
			class_kind: isClassType(evType) ? evType : undefined,
			title: evTitle.trim(),
			day: evDay,
			start: evAllDay ? null : evStart,
			end: evAllDay ? null : evEnd,
			allDay: evAllDay,
			repeat: 'none',
			description: evDesc,
			reminder: evReminder,
			color: evColor
		}];
		menuOpen = false;
	}

	async function cutCurrent() {
		copyCurrent();
		await deleteCurrent();
	}

	async function duplicateCurrent() {
		if (!editTarget) return;
		evSaving = true;
		try {
			if (editTarget.kind === 'class') {
				const wd = new Date(evDay + 'T12:00:00').getDay();
				await api({ id: editTarget.widget_id, op: 'addClass', args: { name: evTitle.trim(), weekday: wd, start: evStart, end: evEnd, from_date: evDay, to_date: evDay, repeat: 'none', kind: isClassType(evType) ? evType : 'lecture', color: evColor } });
			} else {
				await api({
					id: editTarget.widget_id,
					op: 'addEvent',
					args: {
						title: evTitle.trim(),
						day: evDay,
						time: evAllDay ? null : evStart,
						end_time: evAllDay ? null : evEnd,
						description: evDesc.trim(),
						repeat: 'none',
						reminder_mins: evReminder === '' ? null : Number(evReminder),
						color: evColor
					}
				});
			}
			menuOpen = false;
			createOpen = false;
			editTarget = null;
		} finally {
			evSaving = false;
		}
	}

	async function deleteCurrent() {
		if (!editTarget) return;
		const target = editTarget;
		if (isRepeating({ kind: target.kind, id: target.id, class_id: target.id, repeat: target.orig?.repeat })) {
			repeatScope = 'this';
			repeatPrompt = {
				mode: 'delete',
				title: target.orig?.title ?? evTitle.trim(),
				fromPopover: true,
				diffs: [],
				apply: async (scope) => {
					await api({ id: target.widget_id, op: 'deleteRepeat', args: { kind: target.kind, id: target.id, occDay: target.day, scope } });
					menuOpen = false;
					createOpen = false;
					editTarget = null;
				}
			};
			return;
		}
		evSaving = true;
		try {
			await api({
				id: target.widget_id,
				op: target.kind === 'class' ? 'removeClass' : 'removeEvent',
				args: { id: target.id }
			});
			menuOpen = false;
			createOpen = false;
			editTarget = null;
		} finally {
			evSaving = false;
		}
	}

	/** @type {any} */
	let ctxMenu = $state(null);
	/** @type {any} */
	let hovered = $state(null);

	/** @param {any} info */
	function openContext(info) {
		menuOpen = false;
		const w = 195;
		const h = info.kind === 'slot' ? 86 : 165;
		const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
		const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
		ctxMenu = {
			...info,
			px: Math.min(vw - w - 12, info.x),
			py: Math.min(vh - h - 12, info.y)
		};
	}

	/** @param {any} it */
	function toClip(it) {
		const isClass = it.kind === 'class';
		return {
			kind: it.kind,
			class_kind: isClass ? (it.class_kind ?? byId.get(it.class_id)?.kind ?? 'lecture') : undefined,
			title: it.name,
			day: it.day,
			start: it.start ?? null,
			end: it.end ?? null,
			allDay: !it.start,
			repeat: 'none',
			description: isClass ? '' : (it.description ?? ''),
			reminder: isClass || it.reminder_mins == null ? '' : String(it.reminder_mins),
			color: it.color ?? null
		};
	}

	/** Selected items from the visible calendar strip. */
	function selectedItems() {
		return shown.filter((i) => selectedKeys.has(i.key));
	}

	/** @param {any} it */
	function deleteOp(it) {
		const id = it.kind === 'class' ? it.class_id : it.id;
		return { id: it.widget_id, op: it.kind === 'class' ? 'removeClass' : 'removeEvent', args: { id } };
	}

	/** @param {any} it */
	function duplicateOp(it) {
		if (it.kind === 'class') {
			const wd = new Date(it.day + 'T12:00:00').getDay();
			return { id: it.widget_id, op: 'addClass', args: { name: it.name, weekday: wd, start: it.start, end: it.end, from_date: it.day, to_date: it.day, repeat: 'none', kind: it.class_kind ?? byId.get(it.class_id)?.kind ?? 'lecture', color: it.color ?? null } };
		}
		return {
			id: it.widget_id,
			op: 'addEvent',
			args: {
				title: it.name,
				day: it.day,
				time: it.start || null,
				end_time: it.end || null,
				description: it.description || '',
				repeat: 'none',
				reminder_mins: it.reminder_mins ?? null,
				color: it.color ?? null
			}
		};
	}

	/** @param {any[]} itemsList */
	async function deleteItems(itemsList) {
		if (!itemsList.length) return;
		if (itemsList.some(isRepeating)) {
			repeatScope = 'this';
			repeatPrompt = {
				mode: 'delete',
				title: itemsList.length === 1 ? itemsList[0].name : `${itemsList.length} events`,
				fromPopover: false,
				diffs: [],
				apply: async (scope) => {
					const ops = itemsList.map((it) =>
						isRepeating(it)
							? { id: it.widget_id, op: 'deleteRepeat', args: { kind: it.kind, id: it.kind === 'class' ? it.class_id : it.id, occDay: it.day, scope } }
							: deleteOp(it)
					);
					await apiBatch(ops);
					selectedKeys = new Set();
				}
			};
			return;
		}
		await apiBatch(itemsList.map(deleteOp));
		selectedKeys = new Set();
	}

	/** @param {any[]} itemsList */
	async function duplicateItems(itemsList) {
		if (!itemsList.length) return;
		await apiBatch(itemsList.map(duplicateOp));
	}

	/** @param {any} it @param {number | null} color */
	function recolorOp(it, color) {
		if (it.kind === 'class') {
			const wd = new Date(it.day + 'T12:00:00').getDay();
			return { id: it.widget_id, op: 'updateClass', args: { id: it.class_id, name: it.name, weekday: wd, start: it.start, end: it.end, color, repeat: it.repeat ?? 'weekly' } };
		}
		return {
			id: it.widget_id,
			op: 'updateEvent',
			args: {
				id: it.id,
				title: it.name,
				day: it.day,
				time: it.start || null,
				end_time: it.end || null,
				description: it.description ?? '',
				repeat: it.repeat ?? 'none',
				reminder_mins: it.reminder_mins ?? null,
				color
			}
		};
	}

	/** @param {any[]} itemsList @param {number | null} color */
	async function recolorItems(itemsList, color) {
		if (!itemsList.length) return;
		if (itemsList.some(isRepeating)) {
			const first = itemsList[0];
			repeatScope = 'this';
			repeatPrompt = {
				mode: 'edit',
				title: itemsList.length === 1 ? first.name : `${itemsList.length} events`,
				fromPopover: false,
				diffs: [{ label: 'Color', oldVal: itemsList.length === 1 ? colorLabel(first.color) : 'Mixed', newVal: colorLabel(color) }],
				apply: async (scope) => {
					const ops = itemsList.map((it) =>
						isRepeating(it)
							? { id: it.widget_id, op: 'editRepeat', args: { kind: it.kind, id: it.kind === 'class' ? it.class_id : it.id, occDay: it.day, scope, changes: { color } } }
							: recolorOp(it, color)
					);
					await apiBatch(ops);
				}
			};
			return;
		}
		const ops = itemsList.map((it) => recolorOp(it, color));
		if (ops.length) await apiBatch(ops);
	}

	/** @param {any} it */
	async function deleteItem(it) {
		await deleteItems([it]);
	}

	/** @param {any} it */
	async function duplicateItem(it) {
		await api(duplicateOp(it));
	}

	/** @param {{ item: Item, day: string, start: string, end: string, dayDelta: number, minDelta: number }} info */
	async function moveBlock({ item, day: newDay, start, end, dayDelta, minDelta }) {
		if (dayDelta === 0 && minDelta === 0) return;
		const targets = selectedKeys.has(item.key) && selectedKeys.size > 1 ? selectedItems() : [item];
		const toM = (/** @type {string} */ t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
		const fmtM = (/** @type {number} */ m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

		const buildMove = (/** @type {any} */ t) => {
			if (targets.length === 1) return { td: newDay, s: start, e: end };
			const td = addDays(t.day, dayDelta);
			const sM = Math.max(0, Math.min(24 * 60 - 15, toM(t.start) + minDelta));
			const dur = t.end ? Math.max(15, toM(t.end) - toM(t.start)) : 60;
			const eM = Math.min(24 * 60 - 1, sM + dur);
			return { td, s: fmtM(sM), e: fmtM(eM) };
		};

		const directOp = (/** @type {any} */ t) => {
			const { td, s, e } = buildMove(t);
			if (t.kind === 'class') {
				const wd = new Date(td + 'T12:00:00').getDay();
				return { id: t.widget_id, op: 'updateClass', args: { id: t.class_id, name: t.name, weekday: wd, day: td, start: s, end: e, color: t.color ?? null, repeat: t.repeat ?? 'weekly', kind: t.class_kind ?? 'lecture' } };
			}
			return { id: t.widget_id, op: 'updateEvent', args: { id: t.id, title: t.name, day: td, time: s, end_time: e, description: t.description ?? '', repeat: t.repeat ?? 'none', reminder_mins: t.reminder_mins ?? null, color: t.color ?? null } };
		};

		if (targets.some(isRepeating)) {
			/** @type {{ label: string, oldVal: string, newVal: string }[]} */
			const diffs = [];
			if (targets.length === 1) {
				if (newDay !== item.day) diffs.push({ label: 'Date', oldVal: fmtDMY(item.day), newVal: fmtDMY(newDay) });
				if (`${start}–${end}` !== `${item.start}–${item.end}`) diffs.push({ label: 'Time', oldVal: `${item.start}–${item.end}`, newVal: `${start}–${end}` });
			} else {
				diffs.push({ label: 'Move', oldVal: `${targets.length} events`, newVal: `${dayDelta ? `${dayDelta > 0 ? '+' : ''}${dayDelta}d ` : ''}${minDelta ? `${minDelta > 0 ? '+' : ''}${minDelta}m` : ''}`.trim() });
			}
			repeatScope = 'this';
			repeatPrompt = {
				mode: 'edit',
				title: targets.length === 1 ? item.name : `${targets.length} events`,
				fromPopover: false,
				diffs,
				apply: async (scope) => {
					const ops = [];
					for (const t of targets) {
						if (!t.start) continue;
						if (isRepeating(t)) {
							const { td, s, e } = buildMove(t);
							const changes = t.kind === 'class' ? { day: td, start: s, end: e } : { day: td, time: s, end_time: e };
							ops.push({ id: t.widget_id, op: 'editRepeat', args: { kind: t.kind, id: t.kind === 'class' ? t.class_id : t.id, occDay: t.day, scope, changes } });
						} else {
							ops.push(directOp(t));
						}
					}
					if (ops.length) await apiBatch(ops);
					if (targets.length > 1) selectedKeys = new Set();
				}
			};
			return;
		}

		const ops = targets.filter((t) => t.start).map(directOp);
		if (targets.length === 1 && findDuplicate(item.name, newDay, start, end, item.key)) {
			dupPrompt = {
				title: item.name,
				day: newDay,
				time: `${start}–${end}`,
				count: 1,
				onCombine: async () => {
					await api(deleteOp(item));
				},
				onKeepBoth: async () => {
					if (ops.length) await apiBatch(ops);
				}
			};
			return;
		}
		if (ops.length) await apiBatch(ops);
		if (targets.length > 1) selectedKeys = new Set();
	}

	/** @param {string} targetDay @param {string | null} targetStart @param {string | null} targetEnd */
	async function pasteToSlot(targetDay, targetStart, targetEnd) {
		if (!clipboard.length) return;
		const widgetId = data.tables[0]?.id;
		if (!widgetId) return;
		const anchorClip = clipboard[0];
		const toM = (/** @type {string} */ t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
		const fmtM = (/** @type {number} */ m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
		const dayShift = Math.round((Date.parse(targetDay) - Date.parse(anchorClip.day)) / 864e5);
		const minShift = targetStart && anchorClip.start ? toM(targetStart) - toM(anchorClip.start) : 0;

		const allOps = [];
		const nonDupOps = [];
		/** @type {any[]} */
		const dupHits = [];
		for (const c of clipboard) {
			const destDay = addDays(c.day, dayShift);
			let start = c.allDay ? null : c.start;
			let end = c.allDay ? null : c.end;
			if (!c.allDay && start) {
				const dur = end ? Math.max(15, toM(end) - toM(start)) : 60;
				const sM = Math.max(0, Math.min(24 * 60 - 15, toM(start) + minShift));
				const eM = Math.min(24 * 60 - 1, sM + dur);
				start = fmtM(sM);
				end = fmtM(eM);
			}
			const op =
				c.kind === 'class'
					? { id: widgetId, op: 'addClass', args: { name: c.title, weekday: new Date(destDay + 'T12:00:00').getDay(), start: start ?? '09:00', end: end ?? '10:00', from_date: destDay, to_date: destDay, repeat: 'none', kind: c.class_kind ?? 'lecture', color: c.color } }
					: {
							id: widgetId,
							op: 'addEvent',
							args: {
								title: c.title,
								day: destDay,
								time: start,
								end_time: end,
								description: c.description,
								repeat: 'none',
								reminder_mins: c.reminder === '' ? null : Number(c.reminder),
								color: c.color
							}
						};
			allOps.push(op);
			if (findDuplicate(c.title, destDay, start, end)) {
				dupHits.push({ title: c.title, day: destDay, time: start ? `${start}–${end}` : 'All day' });
			} else {
				nonDupOps.push(op);
			}
		}
		if (dupHits.length) {
			dupPrompt = {
				title: dupHits.length === 1 ? dupHits[0].title : `${dupHits.length} events`,
				day: dupHits[0].day,
				time: dupHits[0].time,
				count: dupHits.length,
				onCombine: async () => {
					if (nonDupOps.length) await apiBatch(nonDupOps);
				},
				onKeepBoth: async () => {
					if (allOps.length) await apiBatch(allOps);
				}
			};
			return;
		}
		if (allOps.length) await apiBatch(allOps);
	}

	/** @param {KeyboardEvent} e */
	function onPopKey(e) {
		if (e.key === 'Escape') {
			if (dupPrompt) {
				dupPrompt = null;
				return;
			}
			if (repeatPrompt) {
				repeatPrompt = null;
				return;
			}
			ctxMenu = null;
			menuOpen = false;
			createOpen = false;
			return;
		}
		const tag = /** @type {HTMLElement} */ (e.target)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

		if (createOpen) {
			if (editTarget) {
				if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') { e.preventDefault(); cutCurrent(); }
				else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); copyCurrent(); }
				else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateCurrent(); }
				else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteCurrent(); }
			} else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboard) {
				e.preventDefault();
				pasteClipboard();
			}
			return;
		}

		// Shortcuts directly on the calendar grid (selected group or hovered item/slot)
		const selList = selectedItems();
		const hItem = hovered?.item;
		const targets = selList.length ? selList : (hItem && (hItem.kind === 'class' || hItem.kind === 'event') ? [hItem] : []);
		const hSlot = hovered?.slot;
		if (targets.length) {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); clipboard = targets.map(toClip); return; }
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') { e.preventDefault(); clipboard = targets.map(toClip); deleteItems(targets); return; }
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateItems(targets); return; }
			if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteItems(targets); return; }
		}
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboard.length) {
			e.preventDefault();
			pasteToSlot(hSlot?.day ?? data.today, hSlot?.start ?? null, hSlot?.end ?? null);
		} else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'c' && view === 'week') {
			e.preventDefault();
			openCreate(hSlot ?? { day: data.today, start: '09:00', end: '10:00', colLeft: 200, colRight: 400, y: 240 });
		}
	}
</script>

{#snippet markBtns(/** @type {Item} */ it, big = false)}
	<span class="mk" class:big>
		<button class="yes" class:on={it.attended === 1} aria-pressed={it.attended === 1} aria-label="Attended {it.name} on {it.day}" onclick={() => mark(it, true)}><Check size={big ? 18 : 15} strokeWidth={3} />{#if big}Attended{/if}</button>
		<button class="no" class:on={it.attended === 0} aria-pressed={it.attended === 0} aria-label="Missed {it.name} on {it.day}" onclick={() => mark(it, false)}><X size={big ? 18 : 15} strokeWidth={3} />{#if big}Missed{/if}</button>
	</span>
{/snippet}

<svelte:window onkeydown={onPopKey} />

<Page title={s.label} icon={s.icon} hue={s.hue} subtitle={summary} wide>
	<div class="layout" class:wide-cal={wideView}>
		<Card hero pad={false} class="hero">
			<div class="toolbar">
				<div class="nav">
					<button class="today-btn" disabled={isNow && day === data.today} onclick={() => { anchor = ''; extraBefore = 14; extraAfter = 21; snapSeq++; }}>Today</button>
					<button class="ghost icon" aria-label="Previous {view}" onclick={() => shift(-1)}><ChevronLeft size={18} /></button>
					<button class="ghost icon" aria-label="Next {view}" onclick={() => shift(1)}><ChevronRight size={18} /></button>
					<h2 aria-live="polite">{title}</h2>
				</div>
				<div class="toolbar-right">
					<Tabs options={[['week', 'Week'], ['month', 'Month']]} bind:value={view} label="Calendar view" />
					<button
						type="button"
						class="ghost icon expand-btn"
						title={wideView ? 'Show Attendance sidebar' : 'Full page view'}
						aria-label={wideView ? 'Show Attendance sidebar' : 'Full page view'}
						aria-pressed={wideView}
						onclick={toggleWide}
					>
						{#if wideView}<Minimize2 size={16} />{:else}<Maximize2 size={16} />{/if}
					</button>
				</div>
			</div>

			{#if view === 'week'}
				<div class="desk">
					<WeekGrid
						days={stripDays}
						items={shown}
						today={data.today}
						{now}
						snapKey={snapSeq}
						startOffset={extraBefore}
						activeKey={createOpen && editTarget ? editTarget.key : null}
						{selectedKeys}
						onselect={(keys) => (selectedKeys = keys)}
						onexpand={(dir) => (dir < 0 ? (extraBefore += 14) : (extraAfter += 14))}
						onpick={pick}
						oncreate={openCreate}
						onmove={moveBlock}
						oncontext={openContext}
						onhover={(h) => {
							if (!h) { hovered = null; return; }
							hovered = {
								slot: h.keepSlot ? hovered?.slot : h.slot,
								item: h.keepItem ? hovered?.item : h.item
							};
						}}
						draft={createOpen && !editTarget && !evAllDay ? { day: evDay, start: evStart, end: evEnd, title: evTitle } : null}
					/>
				</div>
				<div class="phone">
					<div class="chips" role="tablist" aria-label="Day">
						{#each week as d}
							{@const n = shown.filter((i) => i.day === d).length}
							<button role="tab" aria-selected={d === day} class:sel={d === day} class:today={d === data.today} onclick={() => (anchor = d)}>
								<span>{fmtDate(d, { weekday: 'narrow' })}</span>
								<b>{+d.slice(8)}</b>
								<i class:has={n}></i>
							</button>
						{/each}
					</div>
					<p class="agenda-day">{dayLabel(day)}</p>
					{#if agenda.length}
						<ul class="agenda">
							{#each agenda as it (it.key)}
								<li style:--h={hue(it.name)} class={it.kind} class:past={ended(it)}>
									<button class="row" onclick={() => pick(it)}>
										<span class="t">{#if it.start}<b>{it.start}</b>{#if it.end}<span>{it.end}</span>{/if}{:else}<b>{it.kind === 'due' ? 'Due' : 'All day'}</b>{/if}</span>
										<span class="bar"></span>
										<span class="nm">{it.name}<small>{it.kind === 'class' ? 'Class' : it.kind === 'event' ? 'Event' : it.source}</small></span>
									</button>
									{#if it.kind === 'class' && ended(it)}{@render markBtns(it)}{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<p class="free">Nothing scheduled — a free day.</p>
					{/if}
				</div>
			{:else}
				<div class="monthwrap">
					<MonthGrid
						{ym}
						today={data.today}
						items={shown}
						snapKey={snapSeq}
						onshift={(dir) => (anchor = shiftMonth(ym, dir) + '-01')}
						onday={(d) => ((anchor = d), (view = 'week'))}
					/>
				</div>
			{/if}
		</Card>

		<div class="side">
			<Card>
				<div class="side-att">
					<div class="side-head">
						<span class="side-title"><UserCheck size={15} /> Attendance</span>
						{#if overall != null}<span class="overall"><b>{overall}%</b></span>{/if}
					</div>

					<div class="att-filters">
						<select
							aria-label="Choose day of this week"
							value={customDate ? '' : attDate}
							onchange={(e) => {
								customDate = '';
								pickedWeekDay = e.currentTarget.value;
							}}
						>
							{#if customDate}
								<option value="">Custom date…</option>
							{/if}
							{#each thisWeek as d}
								<option value={d}>
									{fmtDate(d, { weekday: 'long' })}{d === data.today ? ' (Today)' : ''}
								</option>
							{/each}
						</select>
						<button type="button" class="dmy-btn" aria-label="Pick a specific date" onclick={() => attDateInput?.showPicker?.()}>
							<span>{fmtDMY(attDate)}</span>
							<CalendarDays size={14} />
							<input
								bind:this={attDateInput}
								class="dmy-native"
								type="date"
								tabindex="-1"
								aria-hidden="true"
								value={attDate}
								onchange={(e) => {
									customDate = e.currentTarget.value;
								}}
							/>
						</button>
					</div>

					<div class="side-scroll">
						{#if dayLectures.length}
							<div class="tomark">
								<p class="gl">{dayLabel(attDate)} · {dayLectures.length} {dayLectures.length === 1 ? 'lecture' : 'lectures'}</p>
								<ul>
									{#each dayLectures as it (it.key)}
										<li style:--h={hue(it.name)}>
											<span class="sw"></span>
											<button class="lec-btn" onclick={() => pick(it)}>
												<span class="un">{it.name}<small>{it.start}{it.end ? ` – ${it.end}` : ''}</small></span>
											</button>
											{#if attDate <= data.today}
												{@render markBtns(it)}
											{:else}
												<span class="tag">Scheduled</span>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
						{:else}
							<Empty icon={UserCheck} title="No lectures on {fmtDate(attDate, { weekday: 'long' })}" text="Pick another day or date above." />
						{/if}
					</div>
				</div>

				<div class="side-dl">
					<div class="side-head">
						<span class="side-title"><Flag size={15} /> Deadlines</span>
						<a class="link" href="/projects">Projects →</a>
					</div>
					<div class="side-scroll">
						{#if data.deadlines.length}
							<ul class="dl">
								{#each data.deadlines as d (d.id)}
									{@const n = daysUntil(d.day, data.today)}
									<li>
										<span class="pill {urgency(n)}">{#if n <= 0}<TriangleAlert size={12} />{/if}{relDay(d.day, data.today)}</span>
										<span class="dn">{d.title}<small>{d.source} · {fmtDate(d.day, { day: 'numeric', month: 'short' })}</small></span>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="faint dl-empty">No due dates in the next 2 weeks.</p>
						{/if}
					</div>
				</div>
			</Card>
		</div>
	</div>

	{#if stats.length}
		<Card title="Subject summary" icon={UserCheck}>
			{#snippet action()}{#if overall != null}<span class="overall"><b>{overall}%</b> overall</span>{/if}{/snippet}
			<div class="sum-split" class:both={lectureStats.length && labStats.length}>
				{#if lectureStats.length}
					<div class="sum-group">
						<p class="gl">Lectures</p>
						<ul class="meters">
							{#each lectureStats as x (x.name)}
								{@const p = pct(x)}
								<li style:--h={hue(x.name)}>
									<div class="mrow">
										<span class="sw"></span>
										<span class="un">{x.name}</span>
										<select class="sum-kind" value={x.kind} aria-label="Category for {x.name}" onchange={(e) => setSubjectKind(x, /** @type {'lecture'|'lab'|'other'} */ (e.currentTarget.value))}>
											<option value="lecture">Lecture</option>
											<option value="lab">Lab</option>
											<option value="other">Hide</option>
										</select>
										<span class="frac">{x.attended}/{x.held}</span>
										<b class="p">{p == null ? '–' : `${p}%`}</b>
									</div>
									<div class="meter" role="meter" aria-label="{x.name} attendance" aria-valuemin="0" aria-valuemax="100" aria-valuenow={p ?? 0}>
										<span class="fill" class:low={p != null && p < 75} style:width="{p ?? 0}%"></span>
										<span class="thr" title="75% minimum"></span>
									</div>
									<p class="hint" class:bad={p != null && p < 75}>{#if p != null && p < 75}<TriangleAlert size={12} />{/if}{margin(x)}</p>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
				{#if labStats.length}
					<div class="sum-group">
						<p class="gl">Labs</p>
						<ul class="meters">
							{#each labStats as x (x.name)}
								{@const p = pct(x)}
								<li style:--h={hue(x.name)}>
									<div class="mrow">
										<span class="sw"></span>
										<span class="un">{x.name}</span>
										<select class="sum-kind" value={x.kind} aria-label="Category for {x.name}" onchange={(e) => setSubjectKind(x, /** @type {'lecture'|'lab'|'other'} */ (e.currentTarget.value))}>
											<option value="lecture">Lecture</option>
											<option value="lab">Lab</option>
											<option value="other">Hide</option>
										</select>
										<span class="frac">{x.attended}/{x.held}</span>
										<b class="p">{p == null ? '–' : `${p}%`}</b>
									</div>
									<div class="meter" role="meter" aria-label="{x.name} attendance" aria-valuemin="0" aria-valuemax="100" aria-valuenow={p ?? 0}>
										<span class="fill" class:low={p != null && p < 75} style:width="{p ?? 0}%"></span>
										<span class="thr" title="75% minimum"></span>
									</div>
									<p class="hint" class:bad={p != null && p < 75}>{#if p != null && p < 75}<TriangleAlert size={12} />{/if}{margin(x)}</p>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			</div>
		</Card>
	{/if}
</Page>

<dialog bind:this={dlg} onclose={() => (pickedDue = null)} style:--hue={s.hue}>
	{#if pickedDue}
		<header>
			<span class="big-sw ev"></span>
			<div>
				<p class="kind">Due · {pickedDue.source}</p>
				<h3>{pickedDue.name}</h3>
			</div>
			<button class="ghost icon" aria-label="Close" onclick={() => dlg?.close()}><X size={18} /></button>
		</header>
		<p class="when"><CalendarDays size={16} /> {fmtDate(pickedDue.day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
		<div class="dactions"><a class="btn" href="/projects">Open in Projects →</a></div>
	{/if}
</dialog>

{#if ctxMenu}
	<div class="ctx-catch" onclick={() => (ctxMenu = null)} oncontextmenu={(e) => { e.preventDefault(); ctxMenu = null; }} role="presentation"></div>
	<div class="ctx-menu" style:left="{ctxMenu.px}px" style:top="{ctxMenu.py}px" role="menu">
		{#if ctxMenu.kind === 'slot'}
			{@const slot = { ...ctxMenu }}
			<button type="button" role="menuitem" onclick={() => { ctxMenu = null; openCreate(slot); }}>
				<span>Create event</span><kbd>C</kbd>
			</button>
			<button type="button" role="menuitem" disabled={!clipboard.length} onclick={async () => { ctxMenu = null; await pasteToSlot(slot.day, slot.start, slot.end); }}>
				<span>Paste {clipboard.length > 1 ? `${clipboard.length} events` : 'event'}</span><kbd>Ctrl V</kbd>
			</button>
		{:else}
			{@const it = ctxMenu.item}
			{@const group = selectedKeys.has(it.key) && selectedKeys.size > 1 ? [...selectedItems()] : [it]}
			{@const activeColor = group.every((g) => (g.color ?? null) === (group[0].color ?? null)) ? (group[0].color ?? null) : undefined}
			<div class="ctx-swatches" role="group" aria-label="Change color">
				{#each COLOR_SWATCHES as c (c.h)}
					<button
						type="button"
						class="sw-dot"
						class:sel={activeColor === c.h}
						style:--sh={c.h}
						aria-label={c.label}
						title={c.label}
						onclick={async () => { ctxMenu = null; await recolorItems(group, c.h); }}
					>
						{#if activeColor === c.h}<Check size={11} strokeWidth={3} />{/if}
					</button>
				{/each}
			</div>
			<div class="menu-sep"></div>
			<button type="button" role="menuitem" onclick={async () => { ctxMenu = null; clipboard = group.map(toClip); await deleteItems(group); }}>
				<Scissors size={14} /><span>Cut{group.length > 1 ? ` (${group.length})` : ''}</span><kbd>Ctrl X</kbd>
			</button>
			<button type="button" role="menuitem" onclick={() => { ctxMenu = null; clipboard = group.map(toClip); }}>
				<Copy size={14} /><span>Copy{group.length > 1 ? ` (${group.length})` : ''}</span><kbd>Ctrl C</kbd>
			</button>
			<button type="button" role="menuitem" onclick={async () => { ctxMenu = null; await duplicateItems(group); }}>
				<CopyPlus size={14} /><span>Duplicate{group.length > 1 ? ` (${group.length})` : ''}</span><kbd>Ctrl D</kbd>
			</button>
			<div class="menu-sep"></div>
			<button type="button" role="menuitem" class="danger-item" onclick={async () => { ctxMenu = null; await deleteItems(group); }}>
				<Trash2 size={14} /><span>Delete{group.length > 1 ? ` (${group.length})` : ''}</span><kbd>Del</kbd>
			</button>
		{/if}
	</div>
{/if}

{#if createOpen}
	<div class="pop-catch" onclick={() => ((menuOpen = false), (createOpen = false))} role="presentation"></div>
	<div class="create-pop" style:left="{popX}px" style:top="{popY}px" role="dialog" aria-label={editTarget ? 'Edit item' : 'Create event'}>
		<form onsubmit={saveEvent}>
			<div class="cd-head">
				<select
					class="cd-kind"
					bind:value={evType}
					aria-label="Type"
					onchange={() => {
						if (isClassType(evType)) evAllDay = false;
					}}
				>
					<option value="event">Event</option>
					<option value="lecture">Lecture</option>
					<option value="lab">Lab</option>
					<option value="other">Break / Other</option>
				</select>

				<div class="cd-head-actions">
					{#if !editTarget && clipboard.length}
						<button type="button" class="paste-pill" onclick={pasteClipboard} title="Paste {clipboard[0].title}">
							Paste
						</button>
					{/if}
					{#if editTarget}
						<div class="more-wrap">
							<button type="button" class="ghost icon" aria-label="More actions" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
								<MoreHorizontal size={16} />
							</button>
							{#if menuOpen}
								<div class="action-menu" role="menu">
									<button type="button" role="menuitem" onclick={cutCurrent}><Scissors size={14} /><span>Cut</span><kbd>Ctrl X</kbd></button>
									<button type="button" role="menuitem" onclick={copyCurrent}><Copy size={14} /><span>Copy</span><kbd>Ctrl C</kbd></button>
									{#if clipboard.length}
										<button type="button" role="menuitem" onclick={() => { menuOpen = false; pasteClipboard(); }}><Copy size={14} /><span>Paste</span><kbd>Ctrl V</kbd></button>
									{/if}
									<button type="button" role="menuitem" onclick={duplicateCurrent}><CopyPlus size={14} /><span>Duplicate</span><kbd>Ctrl D</kbd></button>
									<div class="menu-sep"></div>
									<button type="button" role="menuitem" class="danger-item" onclick={deleteCurrent}><Trash2 size={14} /><span>Delete</span><kbd>Del</kbd></button>
								</div>
							{/if}
						</div>
					{/if}
					<button type="button" class="ghost icon" aria-label="Close" onclick={() => ((menuOpen = false), (createOpen = false))}><X size={15} /></button>
				</div>
			</div>

			<input
				class="cd-title"
				bind:value={evTitle}
				list={isClassType(evType) ? 'cal-subject-list' : undefined}
				placeholder={isClassType(evType) ? 'Subject / class name…' : 'Event title…'}
				required
			/>
			{#if isClassType(evType)}
				<datalist id="cal-subject-list">
					{#each stats as st (st.name)}<option value={st.name}></option>{/each}
				</datalist>
			{/if}
			{#if similarSubjects.length}
				<div class="sub-hint">
					<span>{similarSubjects[0].exact ? 'In Subject summary:' : 'Similar subject:'}</span>
					{#each similarSubjects as sub (sub.name)}
						<button
							type="button"
							class="sub-pill"
							onclick={() => {
								evTitle = sub.name;
								evType = sub.kind;
								evAllDay = false;
							}}
						>
							{sub.name} <small>({sub.kind})</small>
						</button>
					{/each}
				</div>
			{/if}

			<div class="cd-row">
				<Clock size={14} />
				<div class="cd-time">
					{#if !evAllDay || isClassType(evType)}
						<div class="cd-times">
							<input type="time" bind:value={evStart} aria-label="Start time" required />
							<span class="faint">→</span>
							<input type="time" bind:value={evEnd} aria-label="End time" required />
						</div>
					{/if}
					<div class="cd-date-row">
						<input type="date" bind:value={evDay} aria-label="Date" required />
						{#if evType === 'event'}
							<label class="allday-chk"><input type="checkbox" bind:checked={evAllDay} /> All-day</label>
						{/if}
					</div>
				</div>
			</div>

			<label class="cd-field">
				<Repeat size={14} />
				<select bind:value={evRepeat} aria-label="Repeat">
					<option value="none">Does not repeat</option>
					<option value="daily">Every day</option>
					<option value="weekdays">Every weekday (Mon – Fri)</option>
					<option value="weekly">Every week on {fmtDate(evDay || data.today, { weekday: 'short' })}</option>
					<option value="biweekly">Every 2 weeks on {fmtDate(evDay || data.today, { weekday: 'short' })}</option>
					<option value="monthly">Every month on day {+(evDay || data.today).slice(8)}</option>
					<option value="yearly">Every year on {fmtDate(evDay || data.today, { month: 'short', day: 'numeric' })}</option>
				</select>
			</label>

			{#if evType === 'event'}
				<label class="cd-field top">
					<AlignLeft size={14} />
					<textarea bind:value={evDesc} rows="2" placeholder="Description…"></textarea>
				</label>

				<label class="cd-field">
					<Bell size={14} />
					<select bind:value={evReminder} aria-label="Reminder">
						<option value="">No reminder</option>
						<option value="0">At time of event</option>
						<option value="5">5 min before</option>
						<option value="10">10 min before</option>
						<option value="15">15 min before</option>
						<option value="30">30 min before</option>
						<option value="60">1 hour before</option>
					</select>
				</label>
			{:else if editTarget?.kind === 'class' && evType !== 'other' && editTarget.day <= data.today}
				<div class="cd-field">
					<UserCheck size={14} />
					<span class="cd-note">Attendance</span>
					{@render markBtns({ key: `c${editTarget.id}|${editTarget.day}`, kind: 'class', widget_id: editTarget.widget_id, class_id: editTarget.id, day: editTarget.day, name: evTitle, start: evStart, end: evEnd, attended: editTarget.attended ?? null }, false)}
				</div>
			{/if}

			<div class="cd-field">
				<Palette size={14} />
				<div class="swatches" role="group" aria-label="Color">
					{#if !editTarget}
						<button type="button" class="sw-auto" class:sel={evColor == null} onclick={() => (evColor = null)} title="Auto color">Auto</button>
					{/if}
					{#each COLOR_SWATCHES as c (c.h)}
						<button
							type="button"
							class="sw-dot"
							class:sel={evColor === c.h}
							style:--sh={c.h}
							aria-label={c.label}
							title={c.label}
							onclick={() => (evColor = c.h)}
						></button>
					{/each}
				</div>
			</div>

			<div class="cd-foot">
				<button type="button" class="ghost" onclick={() => ((menuOpen = false), (createOpen = false))}>Cancel</button>
				<button type="submit" class="primary" disabled={evSaving || !evTitle.trim()}>{evSaving ? 'Saving…' : editTarget ? 'Save' : 'Create'}</button>
			</div>
		</form>
	</div>
{/if}

{#if repeatPrompt}
	<div class="rp-backdrop" role="presentation" onclick={() => (repeatPrompt = null)}>
		<div class="rp-modal" role="dialog" aria-modal="true" aria-labelledby="rp-title" onclick={(e) => e.stopPropagation()}>
			<h3 id="rp-title">{repeatPrompt.mode === 'delete' ? 'Delete' : 'Edit'} repeat event "{repeatPrompt.title}"</h3>

			<div class="rp-radios">
				<label class="rp-opt">
					<input type="radio" name="rp-scope" value="this" bind:group={repeatScope} />
					<span>This event</span>
				</label>
				<label class="rp-opt">
					<input type="radio" name="rp-scope" value="following" bind:group={repeatScope} />
					<span>This and following events</span>
				</label>
				<label class="rp-opt">
					<input type="radio" name="rp-scope" value="all" bind:group={repeatScope} />
					<span>All events</span>
				</label>
			</div>

			{#if repeatPrompt.diffs.length}
				<div class="rp-diffs">
					{#each repeatPrompt.diffs as d}
						<div class="rp-diff-row">
							<span class="rp-diff-lbl">{d.label}</span>
							<div class="rp-diff-vals">
								<div class="rp-new">{d.newVal} <span class="rp-dot"></span></div>
								<div class="rp-old">{d.oldVal}</div>
							</div>
						</div>
					{/each}
				</div>
			{/if}

			<div class="rp-foot">
				<button type="button" class="rp-discard" disabled={repeatSaving} onclick={discardRepeat}>Discard change</button>
				<div class="rp-actions">
					{#if repeatPrompt.fromPopover}
						<button type="button" class="rp-cont" disabled={repeatSaving} onclick={() => (repeatPrompt = null)}>Continue editing</button>
					{/if}
					<button
						type="button"
						class="rp-save"
						class:danger={repeatPrompt.mode === 'delete'}
						disabled={repeatSaving}
						onclick={() => confirmRepeat(repeatScope)}
					>
						{repeatSaving ? 'Saving…' : repeatPrompt.mode === 'delete' ? 'Delete event' : 'Save event'}
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

{#if dupPrompt}
	<div class="rp-backdrop" role="presentation" onclick={() => (dupPrompt = null)}>
		<div class="rp-modal" role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="dup-title" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.key === 'Escape' && (dupPrompt = null)}>
			<h3 id="dup-title">Duplicate event detected</h3>
			<p class="dup-msg">
				<strong>"{dupPrompt.title}"</strong> ({dupPrompt.time} on {fmtDMY(dupPrompt.day)}) already exists. Combine into one event?
			</p>
			<div class="rp-foot">
				<button type="button" class="rp-discard" disabled={dupSaving} onclick={() => (dupPrompt = null)}>Cancel</button>
				<div class="rp-actions">
					<button type="button" class="rp-cont" disabled={dupSaving} onclick={() => resolveDup('keep')}>Keep both</button>
					<button type="button" class="rp-save" disabled={dupSaving} onclick={() => resolveDup('combine')}>
						{dupSaving ? 'Combining…' : 'Combine into one'}
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	.layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 24px; align-items: stretch; }
	.layout.wide-cal { grid-template-columns: minmax(0, 1fr); }
	.layout.wide-cal .side { display: none; }
	.toolbar-right { display: flex; align-items: center; gap: 8px; }
	.expand-btn {
		width: 34px;
		height: 34px;
		min-height: 0;
		border-radius: 9px;
		border: 1px solid var(--line);
		background: var(--surface-2);
		color: var(--muted);
	}
	.expand-btn:hover, .expand-btn[aria-pressed='true'] { color: var(--text); border-color: var(--line-strong); }
	.side { display: grid; min-width: 0; }
	.side :global(.card) { height: 100%; max-height: 760px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; }
	.side-att { flex: 3 1 0; min-height: 0; display: flex; flex-direction: column; }
	.side-dl { flex: 1 0 auto; min-height: 120px; max-height: 220px; padding-top: 14px; border-top: 1px solid var(--line); display: flex; flex-direction: column; }
	.side-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; flex: none; }
	.side-title { display: inline-flex; align-items: center; gap: 8px; font-size: var(--fs-base); font-weight: 650; }
	.side-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: thin; padding-right: 2px; }
	.dl-empty { margin: 4px 0 0; font-size: var(--fs-xs); }
	.dup-msg { margin: 0 0 16px; font-size: var(--fs-sm); color: var(--muted); line-height: 1.45; }
	.dup-msg strong { color: var(--text); font-weight: 600; }
	.sub-hint {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 5px;
		font-size: 11px;
		color: var(--muted);
	}
	.sub-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 22px;
		padding: 1px 7px;
		border-radius: 999px;
		background: var(--surface-2);
		border: 1px solid var(--line-strong);
		color: var(--text);
		font-size: 11px;
		font-weight: 550;
	}
	.sub-pill:hover { border-color: var(--accent); }
	.sub-pill small { color: var(--muted); font-weight: 400; }
	@media (max-width: 1200px) {
		.layout { grid-template-columns: minmax(0, 1fr); }
	}
	.att-filters { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 8px; margin-bottom: 14px; flex: none; }
	.att-filters select { width: 100%; font-size: var(--fs-xs); padding: 6px 8px; min-height: 34px; }
	.dmy-btn {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		width: 100%;
		min-height: 34px;
		padding: 6px 10px;
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
	}
	.dmy-btn :global(svg) { color: var(--muted); flex: none; }
	.dmy-native {
		position: absolute;
		inset: 0;
		opacity: 0;
		width: 100%;
		height: 100%;
		cursor: pointer;
	}
	.lec-btn { flex: 1; min-width: 0; border: 0; background: transparent; padding: 0; text-align: left; min-height: 0; }

	.btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 38px;
		padding: 0 14px;
		border-radius: 10px;
		border: 1px solid var(--line);
		background: var(--surface);
		color: var(--text);
		text-decoration: none;
		font-weight: 500;
	}
	.btn:hover { border-color: var(--tint); }
	.link { color: var(--muted); font-size: var(--fs-sm); text-decoration: none; }
	.link:hover { color: var(--tint); }

	.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 18px 20px 16px; }
	.nav { display: flex; align-items: center; gap: 4px; min-width: 0; }
	.nav h2 { margin: 0 0 0 10px; font-size: var(--fs-xl); font-weight: 650; letter-spacing: -0.015em; white-space: nowrap; }
	.today-btn { min-height: 36px; padding: 0 14px; border-radius: 9px; font-weight: 600; margin-right: 6px; }
	.today-btn:disabled { opacity: 0.5; cursor: default; }
	.today-btn:disabled:hover { border-color: var(--line); }
	.desk { padding: 0 16px 20px 4px; min-width: 0; overflow: hidden; }
	.monthwrap { padding: 0 20px 20px; }
	.phone { display: none; }

	/* phone agenda */
	.chips { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; padding: 0 12px; }
	.chips button {
		display: grid;
		justify-items: center;
		gap: 2px;
		padding: 8px 0 6px;
		min-height: 64px;
		border-radius: 12px;
		border: 0;
		background: transparent;
		color: var(--muted);
	}
	.chips span { font-size: var(--fs-xs); font-weight: 600; }
	.chips b { font-size: var(--fs-lg); color: var(--text); font-variant-numeric: tabular-nums; }
	.chips i { width: 5px; height: 5px; border-radius: 50%; }
	.chips i.has { background: var(--tint); }
	.chips .today b { color: var(--tint); }
	.chips .sel { background: var(--tint); color: var(--bg); }
	.chips .sel b { color: var(--bg); }
	.chips .sel i.has { background: var(--bg); }
	.agenda-day { margin: 18px 16px 8px; font-weight: 650; font-size: var(--fs-lg); }
	.agenda { list-style: none; margin: 0; padding: 0 12px 16px; display: grid; gap: 6px; }
	.agenda li { display: flex; align-items: center; gap: 8px; border-radius: 12px; background: var(--surface-2); padding-right: 8px; }
	.agenda li.past { opacity: 0.7; }
	.row { flex: 1; display: flex; align-items: stretch; gap: 12px; border: 0; background: transparent; padding: 12px; text-align: left; min-width: 0; }
	.row .t { display: grid; align-content: center; width: 48px; flex: none; font-variant-numeric: tabular-nums; }
	.row .t b { font-size: var(--fs-sm); }
	.row .t span { font-size: var(--fs-xs); color: var(--muted); }
	.row .bar { width: 4px; border-radius: 2px; background: hsl(var(--h) 62% 58%); flex: none; }
	.due .row .bar { background: var(--warn); }
	.row .nm { display: grid; font-weight: 600; min-width: 0; }
	.nm small, .un small, .dn small { font-weight: 400; color: var(--muted); font-size: var(--fs-xs); }
	.free { margin: 0; padding: 12px 16px 24px; color: var(--muted); }

	@media (max-width: 700px) {
		.desk { display: none; }
		.phone { display: block; }
		.toolbar { padding: 14px 12px 12px; }
		.nav h2 { font-size: var(--fs-lg); margin-left: 4px; }
		.monthwrap { padding: 0 8px 12px; }
	}

	/* side column */
	.gl { margin: 0 0 6px; font-size: var(--fs-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
	ul { list-style: none; margin: 0; padding: 0; }
	.sw { width: 10px; height: 10px; border-radius: 3px; background: hsl(var(--h) 58% 76%); flex: none; }
	.un { flex: 1; min-width: 0; display: grid; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.tag { font-size: 0.7rem; font-weight: 600; padding: 2px 8px; border-radius: 99px; background: var(--surface-3); color: var(--muted); white-space: nowrap; }
	.tag.live { background: var(--tint-soft); color: var(--tint); }

	.dl { display: grid; gap: 10px; }
	.dl li { display: flex; align-items: center; gap: 12px; }
	.pill { display: inline-flex; align-items: center; gap: 4px; min-width: 76px; justify-content: center; padding: 3px 8px; border-radius: 99px; font-size: var(--fs-xs); font-weight: 650; white-space: nowrap; background: var(--surface-3); color: var(--muted); }
	.pill.warn { background: color-mix(in srgb, var(--warn) 16%, transparent); color: var(--warn); }
	.pill.bad { background: color-mix(in srgb, var(--bad) 16%, transparent); color: var(--bad); }
	.dn { display: grid; font-weight: 600; min-width: 0; }

	.overall { font-size: var(--fs-sm); color: var(--muted); }
	.overall b { color: var(--text); font-size: var(--fs-lg); }
	.tomark { padding-top: 2px; }
	.tomark li { display: flex; align-items: center; gap: 10px; padding: 5px 0; }
	.sum-split { display: grid; gap: 24px; align-items: start; }
	.sum-split.both { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.sum-split.both .sum-group:first-child { padding-right: 24px; border-right: 1px solid var(--line); }
	.sum-group { min-width: 0; }
	.meters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
	.meters li {
		padding: 12px 14px;
		border-radius: 10px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		min-width: 0;
	}
	@media (max-width: 1100px) {
		.sum-split.both { grid-template-columns: minmax(0, 1fr); }
		.sum-split.both .sum-group:first-child { padding-right: 0; padding-bottom: 20px; border-right: 0; border-bottom: 1px solid var(--line); }
	}
	@media (max-width: 600px) { .meters { grid-template-columns: minmax(0, 1fr); } }
	.mrow { display: flex; align-items: center; gap: 10px; }
	.sum-kind { font-size: 11px; padding: 2px 6px; min-height: 22px; border-radius: 5px; background: var(--surface-2); color: var(--muted); border: 1px solid var(--line); }
	.sum-kind:hover { color: var(--text); border-color: var(--line-2); }
	.frac { color: var(--faint); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	.p { font-variant-numeric: tabular-nums; min-width: 42px; text-align: right; }
	.meter { position: relative; height: 8px; margin: 8px 0 5px; border-radius: 99px; background: var(--surface-3); }
	.fill { position: absolute; inset: 0 auto 0 0; border-radius: 99px; background: hsl(var(--h) 58% 76%); transition: width 0.3s ease; }
	.fill.low { background: var(--bad); }
	.thr { position: absolute; left: 75%; top: -3px; bottom: -3px; width: 2px; border-radius: 1px; background: var(--text); opacity: 0.55; }
	.hint { margin: 0; font-size: var(--fs-xs); color: var(--muted); display: flex; align-items: center; gap: 4px; }
	.hint.bad { color: var(--bad); }

	.mk { display: inline-flex; gap: 6px; flex: none; }
	.mk button { display: inline-grid; place-items: center; width: 34px; height: 34px; padding: 0; border-radius: 9px; color: var(--muted); background: var(--surface-2); }
	.mk .yes:hover, .mk .yes.on { border-color: var(--good); }
	.mk .no:hover, .mk .no.on { border-color: var(--bad); }
	.mk .yes.on { background: var(--good); color: var(--bg); }
	.mk .no.on { background: var(--bad); color: var(--bg); }
	.mk.big { gap: 10px; margin-top: 8px; }
	.mk.big button { display: inline-flex; gap: 8px; width: auto; height: 44px; padding: 0 18px; font-weight: 600; }

	dialog {
		width: min(440px, calc(100vw - 32px));
		box-sizing: border-box;
		padding: 22px;
		border: 1px solid var(--line-strong);
		border-radius: 18px;
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 24px 60px rgb(0 0 0 / 0.35);
	}
	dialog::backdrop { background: rgb(0 0 0 / 0.45); backdrop-filter: blur(2px); }
	dialog header { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 14px; }
	dialog header div { flex: 1; min-width: 0; }
	.big-sw { width: 14px; height: 40px; border-radius: 5px; background: hsl(var(--h) 58% 76%); flex: none; }
	.big-sw.ev { background: repeating-linear-gradient(135deg, hsl(var(--h) 58% 76%) 0 5px, hsl(var(--h) 58% 76% / 0.5) 5px 10px); }
	.kind { margin: 0; font-size: var(--fs-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
	h3 { margin: 2px 0 0; font-size: var(--fs-xl); }
	.when { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; color: var(--muted); }
	.small { font-size: var(--fs-sm); margin: 8px 0 0; }
	.dactions { margin-top: 12px; display: flex; gap: 8px; }
	.ev-desc { display: flex; align-items: flex-start; gap: 10px; margin: 0 0 12px; color: var(--text); font-size: var(--fs-sm); white-space: pre-wrap; }
	.ev-desc :global(svg) { color: var(--muted); flex: none; margin-top: 2px; }
	.danger { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; color: var(--bad); }
	.danger:hover { border-color: var(--bad); }

	/* Notion-style compact floating event popover */
	.pop-catch { position: fixed; inset: 0; z-index: 40; }
	.create-pop {
		position: fixed;
		z-index: 45;
		width: 310px;
		box-sizing: border-box;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
	}
	.create-pop form { display: grid; gap: 9px; }
	.cd-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.cd-head-actions { display: flex; align-items: center; gap: 2px; }
	.cd-kind { font-size: var(--fs-xs); font-weight: 600; padding: 3px 8px; min-height: 26px; border-radius: 6px; }
	.cd-badge { font-size: var(--fs-xs); font-weight: 650; color: var(--muted); padding: 2px 8px; border-radius: 6px; background: var(--surface-2); border: 1px solid var(--line); }
	.paste-pill { font-size: var(--fs-xs); min-height: 24px; padding: 2px 8px; border-radius: 6px; color: var(--text); }
	.more-wrap { position: relative; }
	.action-menu {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		z-index: 60;
		width: 185px;
		padding: 4px;
		border-radius: 10px;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
		display: grid;
		gap: 2px;
	}
	.action-menu button {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 30px;
		padding: 5px 8px;
		border: 0;
		border-radius: 7px;
		background: transparent;
		font-size: var(--fs-xs);
		text-align: left;
	}
	.action-menu button span { flex: 1; }
	.action-menu button:hover { background: var(--surface-2); }
	.action-menu .danger-item, .ctx-menu .danger-item { color: var(--bad); }
	.menu-sep { height: 1px; background: var(--line); margin: 3px 4px; }
	.ctx-catch { position: fixed; inset: 0; z-index: 90; }
	.ctx-menu {
		position: fixed;
		z-index: 100;
		width: 245px;
		padding: 6px;
		border-radius: 10px;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
		display: grid;
		gap: 2px;
	}
	.ctx-swatches { display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 4px 6px; }
	.ctx-swatches .sw-auto { flex: none; }
	.ctx-swatches .sw-dot {
		width: 18px;
		height: 18px;
		display: grid;
		place-items: center;
		color: #09090b;
	}
	.ctx-menu > button {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 32px;
		padding: 5px 9px;
		border: 0;
		border-radius: 7px;
		background: transparent;
		font-size: var(--fs-xs);
		text-align: left;
	}
	.ctx-menu > button span { flex: 1; }
	.ctx-menu > button:hover:not(:disabled) { background: var(--surface-2); }
	.ctx-menu > button:disabled { opacity: 0.4; cursor: default; }
	.cd-note { flex: 1; font-size: var(--fs-xs); color: var(--muted); }
	.swatches { display: flex; align-items: center; justify-content: space-between; gap: 4px; flex: 1; flex-wrap: wrap; }
	.sw-auto {
		min-height: 22px;
		padding: 0 7px;
		font-size: 0.7rem;
		border-radius: 999px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		color: var(--muted);
	}
	.sw-auto.sel { border-color: var(--text); color: var(--text); }
	.sw-dot {
		width: 18px;
		height: 18px;
		min-height: 0;
		padding: 0;
		border-radius: 5px;
		background: hsl(var(--sh) 58% 76%);
		border: 2px solid transparent;
	}
	.sw-dot.sel { border-color: #ffffff; transform: scale(1.12); }
	.cd-title {
		width: 100%;
		font-size: var(--fs-base);
		font-weight: 600;
		padding: 7px 10px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		border-radius: 8px;
	}
	.cd-row, .cd-field {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-top: 8px;
		border-top: 1px solid var(--line);
		color: var(--muted);
	}
	.cd-row { align-items: flex-start; }
	.cd-row :global(svg), .cd-field :global(svg) { flex: none; margin-top: 6px; }
	.cd-field :global(svg) { margin-top: 0; }
	.cd-field.top { align-items: flex-start; }
	.cd-field.top :global(svg) { margin-top: 7px; }
	.cd-time { flex: 1; display: grid; gap: 6px; min-width: 0; }
	.cd-times { display: flex; align-items: center; gap: 6px; }
	.cd-times input { flex: 1; min-width: 0; font-size: var(--fs-xs); padding: 4px 6px; min-height: 30px; }
	.cd-date-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
	.cd-date-row input[type='date'] { flex: 1; min-width: 120px; font-size: var(--fs-xs); padding: 4px 6px; min-height: 30px; }
	.allday-chk { display: inline-flex; align-items: center; gap: 5px; font-size: var(--fs-xs); color: var(--text); cursor: pointer; }
	.cd-field select, .cd-field textarea { flex: 1; min-width: 0; color: var(--text); font-size: var(--fs-xs); padding: 5px 8px; min-height: 30px; }
	.cd-field textarea { resize: vertical; }
	.cd-foot { display: flex; justify-content: flex-end; gap: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
	.cd-foot button { min-height: 30px; padding: 4px 12px; font-size: var(--fs-xs); }

	.rp-backdrop {
		position: fixed;
		inset: 0;
		z-index: 60;
		background: rgba(0, 0, 0, 0.55);
		display: grid;
		place-items: center;
		padding: 16px;
	}
	.rp-modal {
		width: min(440px, 100%);
		background: #1b1b1f;
		border: 1px solid var(--line);
		border-radius: 12px;
		padding: 20px;
		box-shadow: 0 22px 54px rgba(0, 0, 0, 0.6);
		display: grid;
		gap: 16px;
	}
	.rp-modal h3 {
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
		color: var(--text);
	}
	.rp-radios {
		display: grid;
		gap: 10px;
	}
	.rp-opt {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: var(--fs-sm);
		color: var(--text);
		cursor: pointer;
	}
	.rp-opt input[type='radio'] {
		accent-color: #3b9eff;
		width: 16px;
		height: 16px;
		margin: 0;
		cursor: pointer;
	}
	.rp-diffs {
		border-top: 1px solid var(--line);
		padding-top: 12px;
		display: grid;
		gap: 8px;
	}
	.rp-diff-row {
		display: grid;
		grid-template-columns: 78px minmax(0, 1fr);
		gap: 10px;
		font-size: var(--fs-xs);
		align-items: start;
	}
	.rp-diff-lbl { color: var(--muted); }
	.rp-diff-vals { display: grid; gap: 2px; min-width: 0; }
	.rp-new {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text);
		word-break: break-word;
	}
	.rp-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--muted);
		flex: none;
	}
	.rp-old {
		color: var(--muted);
		text-decoration: line-through;
		word-break: break-word;
	}
	.rp-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding-top: 4px;
		flex-wrap: wrap;
	}
	.rp-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: auto;
	}
	.rp-foot button {
		min-height: 32px;
		padding: 6px 12px;
		font-size: var(--fs-xs);
		border-radius: 7px;
		font-weight: 500;
	}
	.rp-discard {
		background: #27272c;
		border: 1px solid var(--line);
		color: #e06c65;
	}
	.rp-discard:hover { background: #303036; }
	.rp-cont {
		background: #27272c;
		border: 1px solid var(--line);
		color: var(--text);
	}
	.rp-cont:hover { background: #303036; }
	.rp-save {
		background: #3b9eff;
		border: 1px solid #3b9eff;
		color: #ffffff;
	}
	.rp-save:hover { background: #2d8ef0; }
	.rp-save.danger {
		background: #d9534f;
		border-color: #d9534f;
	}
</style>
