<script>
	// Month overview: 6 Mon-start weeks. Events/deadlines as chips, classes as subject-coloured dots.
	import { tick } from 'svelte';
	import { Flag } from '@lucide/svelte';
	import { hue } from '$lib/widgets/timetable/hue.js';
	import { monthCells, addDays } from './layout.js';
	import { fmtDate } from '$lib/charts/format.js';

	/** @type {{ym:string, today:string, items:import('./layout.js').Item[], snapKey?:number|string, onshift?:(dir:number)=>void, onday:(day:string)=>void}} */
	let { ym, today, items, snapKey = 0, onshift = undefined, onday } = $props();

	const ROW_H = 108;
	let baseStart = $derived(monthCells(ym)[0]);
	// 18 continuous weeks (6 before, 6 current, 6 after) for seamless infinite vertical scroll
	let cells = $derived(Array.from({ length: 18 * 7 }, (_, i) => addDays(baseStart, i - 42)));
	/** @param {string} d */
	const on = (d) => items.filter((i) => i.day === d);
	const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	/** @type {HTMLDivElement | undefined} */
	let scroller = $state();
	let prevBase = '';
	let shifting = false;

	$effect(() => {
		snapKey;
		if (!scroller || shifting) return;
		scroller.scrollTop = 6 * ROW_H;
		prevBase = baseStart;
	});

	async function onScroll() {
		if (!scroller || !onshift || shifting) return;
		if (scroller.scrollTop < 2 * ROW_H) {
			shifting = true;
			prevBase = baseStart;
			onshift(-1);
			await tick();
			const weekDiff = Math.round((Date.parse(baseStart) - Date.parse(prevBase)) / (7 * 864e5));
			scroller.scrollTop -= weekDiff * ROW_H;
			prevBase = baseStart;
			requestAnimationFrame(() => (shifting = false));
		} else if (scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 2 * ROW_H) {
			shifting = true;
			prevBase = baseStart;
			onshift(1);
			await tick();
			const weekDiff = Math.round((Date.parse(baseStart) - Date.parse(prevBase)) / (7 * 864e5));
			scroller.scrollTop -= weekDiff * ROW_H;
			prevBase = baseStart;
			requestAnimationFrame(() => (shifting = false));
		}
	}
</script>

<div class="month-scroll" bind:this={scroller} onscroll={onScroll}>
<div class="month">
	<div class="dow-row">
		{#each DOW as d}<div class="dow">{d}</div>{/each}
	</div>
	<div class="cells">
	{#each cells as d (d)}
		{@const all = on(d)}
		{@const chips = all.filter((i) => i.kind !== 'class')}
		{@const classes = all.filter((i) => i.kind === 'class')}
		<button
			class="cell"
			class:out={!d.startsWith(ym)}
			class:today={d === today}
			class:past={d < today}
			onclick={() => onday(d)}
			aria-label="{fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}: {classes.length} classes{chips.length ? ', ' + chips.map((c) => c.name).join(', ') : ''}. Open week."
		>
			<span class="num" class:first={d.endsWith('-01')}>
				{#if d.endsWith('-01')}{fmtDate(d, { month: 'short' })} {/if}{+d.slice(8)}
			</span>
			{#each chips.slice(0, 2) as c (c.key)}
				<span class="chip {c.kind}" style:--h={/** @type {any} */ (c).color ?? hue(c.name)}>{#if c.kind === 'due'}<Flag size={10} />{/if}<span>{c.name}</span></span>
			{/each}
			{#if chips.length > 2}<span class="more">+{chips.length - 2} more</span>{/if}
			{#if classes.length}
				<span class="dots" title={classes.map((c) => `${c.start} ${c.name}`).join('\n')}>
					{#each classes as c (c.key)}<i style:--h={/** @type {any} */ (c).color ?? hue(c.name)}></i>{/each}
				</span>
			{/if}
		</button>
	{/each}
	</div>
</div>
</div>

<style>
	.month-scroll {
		max-height: 640px;
		overflow-y: auto;
		scrollbar-width: none;
		-ms-overflow-style: none;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--surface);
	}
	.month-scroll::-webkit-scrollbar { display: none; }
	.month { display: grid; }
	.dow-row {
		position: sticky;
		top: 0;
		z-index: 4;
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 1px;
		background: var(--line);
		border-bottom: 1px solid var(--line);
	}
	.cells {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 1px;
		background: var(--line);
	}
	.dow { background: var(--surface); padding: 8px 10px; font-size: var(--fs-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
	.cell {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 3px;
		height: 108px;
		box-sizing: border-box;
		padding: 8px;
		border: 0;
		border-radius: 0;
		background: var(--surface);
		text-align: left;
		min-width: 0;
	}
	.num.first { width: auto; padding: 0 7px; border-radius: 999px; }
	.cell:hover { background: var(--surface-2); }
	.cell.out { background: color-mix(in srgb, var(--surface-2) 50%, var(--surface)); }
	.cell.out .num { color: var(--faint); }
	.cell.today { background: color-mix(in srgb, var(--tint) 9%, var(--surface)); }
	.num { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; font-weight: 600; font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
	.cell.past:not(.today) .num { color: var(--muted); }
	.today .num { background: var(--tint); color: var(--bg); }
	.chip {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 2px 6px;
		border-radius: 5px;
		font-size: 0.72rem;
		font-weight: 600;
		background: hsl(var(--h) 58% 76% / 0.22);
		min-width: 0;
	}
	.chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.chip.due { background: color-mix(in srgb, var(--warn) 18%, transparent); }
	.chip.due :global(svg) { color: var(--warn); flex: none; }
	.more { font-size: 0.7rem; color: var(--muted); padding-left: 4px; }
	.dots { display: flex; flex-wrap: wrap; gap: 4px; margin-top: auto; padding: 2px 2px 0; }
	.dots i { width: 7px; height: 7px; border-radius: 50%; background: hsl(var(--h) 58% 76%); }
	@media (max-width: 700px) {
		.cell { min-height: 64px; padding: 4px; }
		.dow { padding: 6px 4px; text-align: center; font-size: 0.65rem; }
		.chip { font-size: 0; padding: 0; height: 5px; border-radius: 3px; background: hsl(var(--h) 58% 76%); }
		.chip.due { background: var(--warn); }
		.chip :global(svg) { display: none; }
		.more { display: none; }
		.num { width: 22px; height: 22px; font-size: 0.78rem; }
		.dots i { width: 5px; height: 5px; }
		.dots { gap: 2px; }
	}
</style>
