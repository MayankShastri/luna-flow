<script>
	import WeekChart from '$lib/charts/WeekChart.svelte';
	import { fmtDate, fmtHours } from '$lib/charts/format.js';

	let { widget } = $props();

	/** @typedef {{week:string, days:number, habits:number, habitSlots:number, tasks:number, focus:number, concepts:number}} Week */
	const TABS = /** @type {const} */ ({
		Focus: { kind: 'bar', value: (/** @type {Week} */ w) => w.focus / 60, format: fmtHours, integer: false, max: undefined, empty: 'No focus sessions in the last 12 weeks — start the timer to see hours here.' },
		Habits: { kind: 'area', value: (/** @type {Week} */ w) => (w.habitSlots ? Math.round((w.habits / w.habitSlots) * 100) : 0), format: (/** @type {number} */ v) => `${v}%`, integer: true, max: 100, empty: 'No habit checks yet — tick some off in the habit grid.' },
		Learning: { kind: 'bar', value: (/** @type {Week} */ w) => w.concepts, format: String, integer: true, max: undefined, empty: 'No concepts confirmed in Pi Learn yet.' },
		Tasks: { kind: 'bar', value: (/** @type {Week} */ w) => w.tasks, format: String, integer: true, max: undefined, empty: 'No completed tasks in the last 12 weeks.' }
	});
	const NAMES = { Focus: 'Focus hours per week', Habits: 'Habit completion per week', Learning: 'Concepts confirmed per week', Tasks: 'Tasks completed per week' };

	let tab = $state(/** @type {keyof typeof TABS} */ ('Focus'));
	let t = $derived(TABS[tab]);
	/** @type {Week[]} */
	let weeks = $derived(widget.data ?? []);
	let points = $derived(
		weeks.map((w, i) => ({
			label: fmtDate(w.week),
			tip: i === weeks.length - 1 ? 'This week so far' : `Week of ${fmtDate(w.week)}`,
			value: t.value(w)
		}))
	);
	let empty = $derived(points.every((p) => !p.value));
</script>

<div class="tabs" role="tablist" aria-label="Chart">
	{#each Object.keys(TABS) as name}
		<button role="tab" class:sel={tab === name} aria-selected={tab === name} onclick={() => (tab = /** @type {keyof typeof TABS} */ (name))}>{name}</button>
	{/each}
</div>
<p class="sub muted">{NAMES[tab]} · last 12 weeks</p>

{#if empty}
	<div class="empty muted">{t.empty}</div>
{:else}
	{#key tab}
		<WeekChart {points} kind={t.kind} format={t.format} integer={t.integer} max={t.max} name={NAMES[tab]} />
	{/key}
{/if}

<style>
	.tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--line); margin-bottom: 8px; flex-wrap: wrap; }
	.tabs button {
		background: transparent;
		border: 0;
		border-bottom: 2px solid transparent;
		border-radius: 0;
		color: var(--muted);
		padding: 6px 10px;
		margin-bottom: -1px;
		min-height: 32px;
	}
	.tabs button:hover { color: var(--text); }
	.tabs button.sel { color: var(--text); border-bottom-color: var(--accent); }
	.sub { margin: 0 0 6px; font-size: 0.8rem; }
	.empty {
		display: grid;
		place-items: center;
		min-height: 170px;
		text-align: center;
		font-size: 0.88rem;
		border: 1px dashed var(--line);
		border-radius: 10px;
		padding: 16px;
	}
</style>
