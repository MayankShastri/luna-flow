<script>
	import { relDay, urgency, daysUntil, summary } from './when.js';

	let { widget, call } = $props();
	let data = $derived(widget.data);
	let sum = $derived(summary(data.rows, data.today));
	let parts = $derived(
		[
			sum.overdue && `${sum.overdue} overdue`,
			sum.today && `${sum.today} today`,
			sum.week && `${sum.week} this week`
		].filter(Boolean)
	);
</script>

{#if data.rows.length}
	<p class="sum">
		{#each parts as p, i}<span class:hot={i === 0 && (sum.overdue || sum.today)}>{p}</span>{/each}
		{#if !parts.length}<span class="muted">{data.rows.length} in the next two weeks</span>{/if}
	</p>
	<ul>
		{#each data.rows as r (r.kind + r.id)}
			{@const n = daysUntil(r.day, data.today)}
			<li class={urgency(n)}>
				{#if r.kind === 'tracker'}
					<input type="checkbox" aria-label="Complete {r.title}" onchange={() => call('complete', { id: r.id })} />
				{:else}
					<span class="ev" title="Event"></span>
				{/if}
				<span class="title">{r.title}</span>
				<span class="src">{r.source}</span>
				<span class="when">{relDay(r.day, data.today)}{r.time ? ` ${r.time}` : ''}</span>
			</li>
		{/each}
	</ul>
{:else}
	<p class="muted empty">Nothing due in the next two weeks.</p>
{/if}

<style>
	.sum {
		margin: 0 0 10px;
		font-size: 0.82rem;
		color: var(--muted);
	}
	.sum span + span::before {
		content: '\a0\b7\a0';
		color: var(--faint);
		font-weight: 400;
	}
	.hot {
		color: var(--bad);
		font-weight: 600;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 8px;
		border-radius: 8px;
		border: 1px solid transparent;
		font-size: 0.9rem;
	}
	.ev {
		width: 17px;
		display: grid;
		place-items: center;
		flex: none;
	}
	.ev::before {
		content: '';
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--info);
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.src {
		flex: none;
		max-width: 8em;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.7rem;
		color: var(--faint);
		background: var(--surface-2);
		border-radius: 999px;
		padding: 1px 7px;
	}
	.when {
		flex: none;
		min-width: 5.5em;
		text-align: right;
		font-size: 0.8rem;
		font-variant-numeric: tabular-nums;
	}
	/* Differentiated alerts: passive -> warn glow -> bad */
	.calm .title,
	.calm .when {
		color: var(--muted);
	}
	.warn {
		border-color: color-mix(in srgb, var(--warn) 35%, transparent);
		background: color-mix(in srgb, var(--warn) 8%, transparent);
		box-shadow: 0 0 12px color-mix(in srgb, var(--warn) 18%, transparent);
	}
	.warn .when {
		color: var(--warn);
		font-weight: 600;
	}
	.bad {
		border-color: color-mix(in srgb, var(--bad) 45%, transparent);
		background: color-mix(in srgb, var(--bad) 12%, transparent);
	}
	.bad .when {
		color: var(--bad);
		font-weight: 600;
	}
	.empty {
		margin: 0;
	}
</style>
