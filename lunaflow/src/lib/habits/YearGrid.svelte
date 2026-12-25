<script>
	// Mini year heatmap for one habit: 53 Mon-start weeks, done = section tint, missed = --heat-0.
	import { addDays, monday } from './stats.js';
	import { fmtDate } from '$lib/charts/format.js';

	/** @type {{days:Set<string>, today:string, label:string}} */
	let { days, today, label } = $props();

	const S = 11; // cell pitch in viewBox units (9 + 2 gap)
	let start = $derived(monday(addDays(today, -364)));
	let cells = $derived(Array.from({ length: 53 * 7 }, (_, i) => addDays(start, i)).filter((d) => d <= addDays(monday(today), 6)));
	let count = $derived(cells.filter((d) => d <= today && days.has(d)).length);
	// month labels at the first column of each month (skip a stub first label)
	let months = $derived.by(() => {
		const out = [];
		for (let c = 0; c < 53; c++) {
			const d = addDays(start, c * 7);
			if (c === 0 || d.slice(8) <= '07') out.push({ c, text: fmtDate(d, { month: 'short' }) });
		}
		return out.filter((m, i) => !out[i + 1] || out[i + 1].c - m.c >= 3);
	});
</script>

<svg viewBox="0 0 {53 * S} {7 * S + 12}" role="img" aria-label="{label}: done on {count} of the last 365 days">
	{#each months as m}<text x={m.c * S} y="8">{m.text}</text>{/each}
	{#each cells as d, i (d)}
		<rect
			x={Math.floor(i / 7) * S}
			y={12 + (i % 7) * S}
			width="9"
			height="9"
			rx="2"
			class:on={days.has(d)}
			class:future={d > today}
			class:today={d === today}
		><title>{fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}: {days.has(d) ? 'done' : d > today ? '' : 'missed'}</title></rect>
	{/each}
</svg>

<style>
	svg { display: block; width: 100%; height: auto; }
	text { fill: var(--muted); font-size: 7.5px; }
	rect { fill: var(--heat-0); }
	rect.on { fill: var(--tint); }
	rect.future { fill: transparent; stroke: var(--line); stroke-width: 0.8; }
	rect.today { stroke: var(--text); stroke-width: 1; }
</style>
