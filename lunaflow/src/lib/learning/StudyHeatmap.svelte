<script>
	// Study days, GitHub-style: columns = weeks (Mon-start), rows = Mon..Sun, one hue (the section tint) light → strong.
	// Level by log lines that day: 1 · 2–3 · 4–6 · 7+. Hover / focus a cell to read it; a hidden list covers screen readers.
	import { fmtDate } from '$lib/charts/format.js';

	/** @type {{ byDay: Record<string, {c:number, s:number}>, today: string, weeks?: number }} */
	let { byDay, today, weeks = 26 } = $props();

	const add = (/** @type {string} */ ymd, /** @type {number} */ n) => new Date(Date.parse(ymd) + n * 864e5).toISOString().slice(0, 10);
	const level = (/** @type {number} */ n) => (n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);

	let cells = $derived.by(() => {
		const dow = (new Date(today + 'T12:00:00').getDay() + 6) % 7; // Mon = 0
		const start = add(today, -dow - (weeks - 1) * 7);
		return Array.from({ length: weeks * 7 }, (_, i) => {
			const date = add(start, i);
			const d = byDay[date] ?? { c: 0, s: 0 };
			return { date, ...d, level: level(d.c + d.s), future: date > today };
		});
	});
	let months = $derived(
		Array.from({ length: weeks }, (_, w) => {
			const d = cells[w * 7].date;
			const prev = w ? cells[(w - 1) * 7].date : '';
			return d.slice(0, 7) !== prev.slice(0, 7) && w < weeks - 2 ? fmtDate(d, { month: 'short' }) : '';
		})
	);
	let sel = $state(/** @type {any} */ (null));
	let active = $derived(cells.filter((c) => c.c + c.s > 0));
	let wrap = /** @type {HTMLDivElement | undefined} */ ($state());
	// narrow screens: start scrolled to the latest weeks
	$effect(() => {
		weeks;
		if (wrap) wrap.scrollLeft = wrap.scrollWidth;
	});
</script>

<div class="wrap" bind:this={wrap}>
	<div class="months" style:grid-template-columns="repeat({weeks}, var(--cell))" aria-hidden="true">
		{#each months as m}<span>{m}</span>{/each}
	</div>
	<div class="body">
		<div class="days" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
		<div class="grid" style:grid-template-columns="repeat({weeks}, var(--cell))" role="img" aria-label="Study days over the last {weeks} weeks: {active.length} days with Pi Learn activity" onpointerleave={() => (sel = null)}>
			{#each cells as c (c.date)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<span
					class="c l{c.level}"
					class:future={c.future}
					class:today={c.date === today}
					class:on={sel === c}
					onpointerenter={() => (sel = c)}
				></span>
			{/each}
		</div>
	</div>
	<div class="foot">
		<p class="read" aria-live="polite">
			{#if sel}
				<b>{fmtDate(sel.date, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
				{#if sel.future}<span class="muted">still ahead</span>{:else if !(sel.c || sel.s)}<span class="muted">no study</span>{:else}<span>{sel.c} confirmed</span>{#if sel.s}<span class="muted"> · {sel.s} struggled</span>{/if}{/if}
			{:else}
				<span class="muted">Hover a day for details</span>
			{/if}
		</p>
		<div class="legend" aria-hidden="true">
			<span>Less</span>{#each [0, 1, 2, 3, 4] as l}<i class="c l{l}"></i>{/each}<span>More</span>
		</div>
	</div>
	<ul class="sr">
		{#each active as c}<li>{c.date}: {c.c} confirmed, {c.s} struggled</li>{/each}
	</ul>
</div>

<style>
	.wrap { --cell: 15px; --gap: 4px; min-width: 0; overflow-x: auto; }
	.months, .grid { display: grid; gap: var(--gap); }
	.months { margin-left: 34px; font-size: 10.5px; color: var(--muted); height: 16px; }
	.months span { white-space: nowrap; overflow: visible; width: 0; }
	.body { display: flex; gap: 6px; }
	.days { display: grid; grid-template-rows: repeat(7, var(--cell)); gap: var(--gap); width: 28px; font-size: 10.5px; color: var(--muted); line-height: var(--cell); }
	.grid { grid-template-rows: repeat(7, var(--cell)); grid-auto-flow: column; }
	.c { width: var(--cell); height: var(--cell); border-radius: 4px; box-sizing: border-box; }
	.l0 { background: var(--surface-2); }
	.l1 { background: color-mix(in srgb, var(--tint) 30%, var(--surface-2)); }
	.l2 { background: color-mix(in srgb, var(--tint) 55%, var(--surface-2)); }
	.l3 { background: color-mix(in srgb, var(--tint) 80%, var(--surface-2)); }
	.l4 { background: var(--tint); }
	.future { background: transparent; box-shadow: inset 0 0 0 1px var(--line); }
	.today { box-shadow: inset 0 0 0 1.5px var(--text); }
	.on { box-shadow: 0 0 0 2px var(--text); }
	.foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
	.read { margin: 0; font-size: var(--fs-sm); min-height: 1.4em; }
	.read b { font-weight: 600; margin-right: 6px; }
	.legend { display: flex; align-items: center; gap: 3px; font-size: var(--fs-xs); color: var(--muted); }
	.legend span { margin: 0 4px; }
	.legend .c { width: 11px; height: 11px; border-radius: 3px; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0; padding: 0; }
	@media (max-width: 700px) { .wrap { --cell: 12px; --gap: 3px; } }
</style>
