// Pure date/layout helpers for the Calendar page. Dates are YYYY-MM-DD, times HH:MM.
import { addDays, monday } from '../widgets/timetable/occurrences.js';

/** One thing on the calendar. start null = all-day. @typedef {{key:string, kind:'class'|'event'|'due', name:string, day:string, start:string|null, end:string|null, attended?:number|null, class_id?:number, widget_id?:number, id?:number, source?:string}} Item */

/** "09:30" → 570 @param {string} t */
export const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

/**
 * Side-by-side lanes for clashing blocks. Each cluster of (transitively) overlapping items
 * shares its lane count, so blocks in a cluster have equal width.
 * @template {{start:string, end:string}} T @param {T[]} items
 * @returns {(T & {lane:number, lanes:number})[]}
 */
export function lanes(items) {
	const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
	/** @type {any[]} */ const out = [];
	/** @type {any[]} */ let cluster = [];
	let clusterEnd = '';
	const flush = () => {
		const n = Math.max(0, ...cluster.map((c) => c.lane)) + 1;
		for (const c of cluster) c.lanes = n;
		cluster = [];
	};
	for (const it of sorted) {
		if (cluster.length && it.start >= clusterEnd) flush();
		const taken = new Set(cluster.filter((c) => c.end > it.start).map((c) => c.lane));
		let lane = 0;
		while (taken.has(lane)) lane++;
		const o = { ...it, lane, lanes: 1 };
		cluster.push(o);
		out.push(o);
		if (it.end > clusterEnd) clusterEnd = it.end;
	}
	flush();
	return out;
}

/** 42 days (6 Mon-start weeks) covering month "YYYY-MM". @param {string} ym */
export const monthCells = (ym) => Array.from({ length: 42 }, (_, i) => addDays(monday(ym + '-01'), i));

/** "2026-09" ± n months. @param {string} ym @param {number} n */
export function shiftMonth(ym, n) {
	const d = new Date(ym + '-01');
	d.setUTCMonth(d.getUTCMonth() + n);
	return d.toISOString().slice(0, 7);
}

/** The 7 days of the week containing ymd, Mon first. @param {string} ymd */
export const weekOf = (ymd) => Array.from({ length: 7 }, (_, i) => addDays(monday(ymd), i));

export { addDays, monday };
