<script>
	// Hero semester progress: "Week N of M", % elapsed, days left, and a bar with a tick per week.
	import { fmtDate } from '$lib/charts/format.js';
	import { ArrowRight } from '@lucide/svelte';

	/** @type {{ sem: {name:string, start:string, end:string, pct:number, week:number, weeks:number, daysLeft:number, status:string, startsIn:number} | null }} */
	let { sem } = $props();
</script>

{#if sem}
	<a class="sem" href="/progress" aria-label="{sem.name}: {sem.pct}% elapsed. Open Progress">
		<div class="top">
			<span class="name">{sem.name}</span>
			<span class="big">
				{#if sem.status === 'upcoming'}Starts in {sem.startsIn} {sem.startsIn === 1 ? 'day' : 'days'}
				{:else if sem.status === 'done'}Finished
				{:else}Week {sem.week} <span class="of">of {sem.weeks}</span>{/if}
			</span>
			<span class="right">
				<b>{sem.pct}%</b> elapsed{#if sem.status === 'current'}{' · '}<b>{sem.daysLeft}</b> {sem.daysLeft === 1 ? 'day' : 'days'} left{/if}
				<ArrowRight size={14} />
			</span>
		</div>
		<div class="track" role="progressbar" aria-valuenow={sem.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Semester elapsed">
			<span class="fill" style:width="{sem.pct}%"></span>
			{#each { length: sem.weeks - 1 } as _, i}
				<i style:left="{((i + 1) / sem.weeks) * 100}%"></i>
			{/each}
		</div>
		<div class="ends"><span>{fmtDate(sem.start)}</span><span>{fmtDate(sem.end)}</span></div>
	</a>
{:else}
	<a class="sem none" href="/settings">
		<span>Add your semester dates in <b>Settings</b> to track progress</span>
		<ArrowRight size={14} />
	</a>
{/if}

<style>
	.sem {
		display: grid;
		gap: 10px;
		color: inherit;
		text-decoration: none;
		padding: 16px 18px;
		border-radius: 12px;
		background: color-mix(in srgb, var(--surface-2) 70%, transparent);
		border: 1px solid var(--line);
		transition: border-color 0.2s;
	}
	.sem:hover { border-color: var(--line-strong); }
	.top { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 14px; }
	.name {
		font-size: var(--fs-xs);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--tint);
	}
	.big { font-size: var(--fs-xl); font-weight: 700; letter-spacing: -0.02em; }
	.of { color: var(--muted); font-weight: 500; font-size: 0.8em; }
	.right {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--muted);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}
	.right b { color: var(--text); font-weight: 600; }
	.right :global(svg) { transition: transform 0.2s; }
	.sem:hover .right :global(svg) { transform: translateX(2px); }
	.track {
		position: relative;
		height: 12px;
		border-radius: 999px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.fill {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 999px;
		background: linear-gradient(90deg, hsl(var(--hue) 72% 64% / 0.55), var(--tint));
		box-shadow: 0 0 16px hsl(var(--hue) 72% 64% / 0.45);
	}
	/* week ticks, cut through the bar in the surface colour */
	i { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--surface); opacity: 0.55; }
	.ends { display: flex; justify-content: space-between; font-size: var(--fs-xs); color: var(--faint); }
	.none { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--muted); }
	.none b { color: var(--tint); }
	@media (max-width: 700px) {
		.right { margin-left: 0; width: 100%; }
	}
</style>
