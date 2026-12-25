import { readFileSync } from 'node:fs';
import { today } from '$lib/server/db.js';
import { streak } from '$lib/focus/streak.js';

const FILE = '../learning/progress.jsonl';
const WEEKS = 12;

export function load() {
	let lines;
	try {
		lines = readFileSync(FILE, 'utf8').split('\n');
	} catch {
		return null;
	}
	const rows = lines.flatMap((l) => {
		try {
			const r = JSON.parse(l);
			return r?.date && r.topic && r.node ? [r] : [];
		} catch {
			return [];
		}
	});
	if (!rows.length) return null;

	const day = today();
	const now = Date.parse(day);
	/** @type {Record<string, number>} */
	const activity = {}; // date -> log lines that day (confirmed + struggled)
	/** @type {Record<string, {c: number, s: number}>} */
	const byDay = {}; // date -> confirmed / struggled lines
	const weeks = Array(WEEKS).fill(0); // oldest → newest
	/** @type {Map<string, {topic: string, last: string, nodes: Map<string, {name: string, confirmed: boolean, struggled: boolean, last: string}>}>} */
	const topics = new Map();
	for (const r of rows) {
		activity[r.date] = (activity[r.date] ?? 0) + 1;
		const b = (byDay[r.date] ??= { c: 0, s: 0 });
		if (r.result === 'confirmed') b.c++;
		else if (r.result === 'struggled') b.s++;
		const t = topics.get(r.topic) ?? { topic: r.topic, last: '', nodes: new Map() };
		topics.set(r.topic, t);
		if (r.date > t.last) t.last = r.date;
		const n = t.nodes.get(r.node) ?? { name: r.node, confirmed: false, struggled: false, last: '' };
		t.nodes.set(r.node, n);
		if (r.date > n.last) n.last = r.date;
		if (r.result === 'confirmed') {
			n.confirmed = true;
			const ago = Math.floor((now - Date.parse(r.date)) / 864e5 / 7);
			if (ago >= 0 && ago < WEEKS) weeks[WEEKS - 1 - ago]++;
		} else if (r.result === 'struggled') n.struggled = true;
	}

	const list = [...topics.values()]
		.map((t) => {
			const nodes = [...t.nodes.values()];
			return { topic: t.topic, last: t.last, nodes, confirmed: nodes.filter((n) => n.confirmed).length };
		})
		.sort((a, b) => b.last.localeCompare(a.last));
	return {
		today: day,
		activity,
		confirmed: list.reduce((s, t) => s + t.confirmed, 0),
		days: new Set(rows.map((r) => r.date)).size,
		weeks,
		topics: list,
		byDay,
		streak: streak(new Set(Object.keys(activity)), day),
		// struggled nodes, still-unconfirmed first, then most recent
		struggled: list
			.flatMap((t) => t.nodes.filter((n) => n.struggled).map((n) => ({ topic: t.topic, ...n })))
			.sort((a, b) => Number(a.confirmed) - Number(b.confirmed) || b.last.localeCompare(a.last))
	};
}
