<script>
	// Semester name + progress ring + "Week N of M" + days left. Shared by the widget and Home.
	import Ring from './Ring.svelte';
	import { fmtDate } from './format.js';

	/**
	 * @type {{sem: {name:string, start:string, end:string, pct:number, week:number, weeks:number, daysLeft:number, status:string, startsIn:number} | null, size?: number, link?: boolean}}
	 */
	let { sem, size = 76, link = false } = $props();
</script>

{#if sem}
	<div class="sum">
		<Ring pct={sem.pct} {size} stroke={size / 10} label="{sem.pct}% of the semester elapsed">
			<span class="pct" style:font-size="{size / 4.2}px">{sem.pct}<small>%</small></span>
		</Ring>
		<div class="text">
			{#if link}<a class="name" href="/progress">{sem.name}</a>{:else}<span class="name">{sem.name}</span>{/if}
			{#if sem.status === 'upcoming'}
				<span class="big">Starts in {sem.startsIn} {sem.startsIn === 1 ? 'day' : 'days'}</span>
			{:else if sem.status === 'done'}
				<span class="big">Finished</span>
			{:else}
				<span class="big">Week {sem.week} <span class="muted">of {sem.weeks}</span></span>
			{/if}
			<span class="muted small">
				{#if sem.status === 'current'}{sem.daysLeft} {sem.daysLeft === 1 ? 'day' : 'days'} left{' · '}{/if}{fmtDate(sem.start)} – {fmtDate(sem.end)}
			</span>
		</div>
	</div>
{:else}
	<p class="muted none">No semester dates yet. <a href="/settings">Set them in Settings</a> to track your progress.</p>
{/if}

<style>
	.sum { display: flex; align-items: center; gap: 16px; min-width: 0; }
	.pct { font-weight: 600; letter-spacing: -0.02em; }
	.pct small { font-size: 0.6em; color: var(--muted); font-weight: 500; }
	.text { display: grid; gap: 1px; min-width: 0; }
	.name { font: 600 0.95rem var(--font); color: var(--text); text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	a.name:hover { color: var(--accent); }
	.big { font-size: 1.35rem; font-weight: 600; letter-spacing: -0.01em; line-height: 1.25; }
	.big .muted { font-weight: 500; font-size: 0.8em; }
	.small { font-size: 0.8rem; }
	.none { margin: 0; font-size: 0.9rem; }
	.none a { color: var(--accent); }
</style>
