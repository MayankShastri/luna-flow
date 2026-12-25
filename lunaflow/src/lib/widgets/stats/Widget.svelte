<script>
	import { TrendingUp, TrendingDown, Minus, TriangleAlert } from '@lucide/svelte';
	import Sparkline from '$lib/charts/Sparkline.svelte';
	import { fmtHours } from '$lib/charts/format.js';

	let { widget } = $props();
	let d = $derived(widget.data);

	/** @param {number|null} n @param {(n:number) => string} f */
	const signed = (n, f = String) => (n == null ? '' : `${n > 0 ? '+' : n < 0 ? '−' : '±'}${f(Math.abs(n))}`);
</script>

{#snippet delta(/** @type {number|null} */ n, /** @type {string} */ text)}
	{#if n != null}
		{@const Icon = n > 0 ? TrendingUp : n < 0 ? TrendingDown : Minus}
		<span class="delta" class:up={n > 0} class:down={n < 0}><Icon size={13} /> {text}</span>
	{/if}
{/snippet}

<div class="tiles">
	<div class="tile">
		<span class="label">Habits this week</span>
		<span class="value">{d.habits.pct ?? '–'}{d.habits.pct != null ? '%' : ''}</span>
		<span class="foot">
			{#if d.habits.pct == null}<span class="muted">No habits set up</span>{:else}{@render delta(d.habits.delta, `${signed(d.habits.delta)} pts vs last week`)}{/if}
		</span>
		<Sparkline values={d.habits.trend} label="Weekly habit completion, last 8 weeks" />
	</div>

	<div class="tile">
		<span class="label">Best habit streak</span>
		<span class="value">{d.streak.days}<small>{d.streak.days === 1 ? 'day' : 'days'}</small></span>
		<span class="foot muted">{d.streak.days ? d.streak.habit : 'Check a habit today to start one'}</span>
	</div>

	<div class="tile">
		<span class="label">Focus this week</span>
		<span class="value">{fmtHours(d.focus.mins / 60)}</span>
		<span class="foot">{@render delta(d.focus.delta, `${signed(d.focus.delta, (m) => fmtHours(m / 60))} vs last week`)}</span>
		<Sparkline values={d.focus.trend} label="Focus minutes per day, last 7 days" />
	</div>

	<div class="tile">
		<span class="label">Tasks done this week</span>
		<span class="value">{d.tasks.n}</span>
		<span class="foot">{@render delta(d.tasks.delta, `${signed(d.tasks.delta)} vs last week`)}</span>
		<Sparkline values={d.tasks.trend} label="Tasks completed per week, last 8 weeks" />
	</div>

	<div class="tile">
		<span class="label">Attendance</span>
		<span class="value">{d.attendance.pct ?? '–'}{d.attendance.pct != null ? '%' : ''}</span>
		<span class="foot muted">
			{#if d.attendance.held}
				{d.attendance.attended} of {d.attendance.held} {d.attendance.held === 1 ? 'class' : 'classes'} · {d.attendance.scope}
			{:else}
				No classes marked yet
			{/if}
		</span>
		{#if d.attendance.pct != null && d.attendance.pct < 75}
			<span class="warn"><TriangleAlert size={13} /> Below 75%</span>
		{/if}
	</div>

	<div class="tile">
		<span class="label">Concepts this month</span>
		<span class="value">{d.concepts.n}</span>
		<span class="foot muted">{d.concepts.total} learned in total</span>
	</div>
</div>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 10px;
	}
	.tile {
		display: grid;
		align-content: start;
		gap: 2px;
		background: var(--surface-2);
		border-radius: 10px;
		padding: 12px 14px;
		min-width: 0;
	}
	.label { font-size: 0.8rem; color: var(--muted); }
	.value { font-size: 1.75rem; font-weight: 600; line-height: 1.2; letter-spacing: -0.02em; }
	.value small { margin-left: 3px; font-size: 0.85rem; font-weight: 500; color: var(--muted); letter-spacing: 0; }
	.foot { font-size: 0.76rem; min-height: 1.2em; margin-bottom: 4px; }
	.delta { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); }
	.delta.up { color: var(--good); }
	.delta.down { color: var(--bad); }
	.warn { display: inline-flex; align-items: center; gap: 4px; font-size: 0.76rem; color: var(--warn); }
	@media (max-width: 480px) {
		.tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	}
</style>
