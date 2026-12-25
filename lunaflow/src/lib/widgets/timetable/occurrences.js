// Pure date helpers on local YYYY-MM-DD strings (parsed as UTC midnight so DST never shifts a day).

/** @param {string} ymd @param {number} n */
export const addDays = (ymd, n) => new Date(Date.parse(ymd) + n * 864e5).toISOString().slice(0, 10);

/** 0 = Sun .. 6 = Sat @param {string} ymd */
export const weekday = (ymd) => new Date(ymd).getUTCDay();

/** Monday of the week containing ymd. @param {string} ymd */
export const monday = (ymd) => addDays(ymd, -((weekday(ymd) + 6) % 7));

/**
 * Expand class rules into dated occurrences within [from, to] (inclusive),
 * honouring each class's optional from_date..to_date, repeat rule, and exdates. Sorted by day, then start.
 * @param {{id:number, name:string, weekday:number, start:string, end:string, from_date?:string|null, to_date?:string|null, exdates?:string|null, repeat?:string|null}[]} classes
 * @param {string} from @param {string} to
 */
export function occurrences(classes, from, to) {
	const sorted = [...classes].sort((a, b) => a.start.localeCompare(b.start)).map((c) => ({
		c,
		rep: c.repeat || 'weekly',
		ex: c.exdates ? new Set(c.exdates.split(',').filter(Boolean)) : null,
		anchorMs: c.from_date ? Date.parse(c.from_date) : null
	}));
	const out = [];
	for (let d = from; d <= to; d = addDays(d, 1)) {
		const wd = weekday(d);
		const dMs = Date.parse(d);
		const dNum = +d.slice(8);
		const dMo = d.slice(5);
		for (const { c, rep, ex, anchorMs } of sorted) {
			if ((c.from_date && d < c.from_date) || (c.to_date && d > c.to_date) || ex?.has(d)) continue;
			let hit = false;
			if (rep === 'none') hit = c.from_date ? d === c.from_date : wd === c.weekday;
			else if (rep === 'daily') hit = true;
			else if (rep === 'weekdays') hit = wd >= 1 && wd <= 5;
			else if (rep === 'weekly') hit = wd === c.weekday;
			else if (rep === 'biweekly') {
				const baseMs = anchorMs ?? dMs;
				hit = wd === c.weekday && Math.floor(Math.round((dMs - baseMs) / 864e5) / 7) % 2 === 0;
			} else if (rep === 'monthly') hit = c.from_date ? dNum === +c.from_date.slice(8) : wd === c.weekday;
			else if (rep === 'yearly') hit = c.from_date ? dMo === c.from_date.slice(5) : false;
			if (hit) out.push({ class_id: c.id, name: c.name, day: d, start: c.start, end: c.end });
		}
	}
	return out;
}
