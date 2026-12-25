<script>
	/** KPI tile: label, big value (+unit), optional delta line and a `children` slot (e.g. a sparkline). */
	/** @type {{ label: string, value: string | number, unit?: string, delta?: string, tone?: 'good' | 'bad' | 'warn' | 'muted', icon?: any, children?: import('svelte').Snippet }} */
	let { label, value, unit = '', delta = '', tone = 'muted', icon: Icon = null, children } = $props();
</script>

<div class="stat">
	<p class="label">{#if Icon}<Icon size={14} />{/if}{label}</p>
	<p class="value">{value}{#if unit}<span class="unit">{unit}</span>{/if}</p>
	{#if delta}<p class="delta {tone}">{delta}</p>{/if}
	{@render children?.()}
</div>

<style>
	.stat {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 16px 18px;
		display: grid;
		gap: 4px;
		align-content: start;
		min-width: 0;
		box-shadow: var(--shadow);
	}
	.label { margin: 0; display: flex; align-items: center; gap: 6px; font-size: var(--fs-sm); color: var(--muted); }
	.label :global(svg) { color: var(--tint, var(--accent)); }
	.value { margin: 2px 0 0; font-size: var(--fs-2xl); font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }
	.unit { font-size: var(--fs-base); font-weight: 500; color: var(--muted); margin-left: 3px; }
	.delta { margin: 0; font-size: var(--fs-xs); }
	.good { color: var(--good); }
	.bad { color: var(--bad); }
	.warn { color: var(--warn); }
	.muted { color: var(--muted); }
</style>
