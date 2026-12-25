<script>
	import { X, Plus } from '@lucide/svelte';

	/** size 'full' = roomy lanes for /journal */
	let { widget, call, size = 'compact' } = $props();

	let cols = $derived(widget.config.items ?? []);
	/** @type {Record<string, string>} */
	let drafts = $state({});

	/** @param {string} col */
	function add(col) {
		if (!drafts[col]?.trim()) return;
		call('add', { col, text: drafts[col] });
		drafts[col] = '';
	}
</script>

{#if !cols.length}
	<p class="muted empty">Add columns in Edit mode — e.g. Grateful, Intentions, Goals.</p>
{/if}
<div class="board" class:full={size === 'full'}>
	{#each cols as col, i (col)}
		{@const cards = widget.data.filter((/** @type {any} */ c) => c.col === col)}
		<!-- golden-angle hue steps keep neighbouring lanes distinct -->
		<section class="lane" style:--h={(38 + i * 137.5) % 360}>
			<h4><span class="dot"></span>{col}<span class="n">{cards.length || ''}</span></h4>
			<ul>
				{#each cards as c (c.id)}
					<li>
						<span class="text">{c.text}</span>
						<button class="ghost icon x" aria-label="Delete card “{c.text}”" onclick={() => call('remove', { id: c.id })}><X size={13} /></button>
					</li>
				{/each}
			</ul>
			<form onsubmit={(e) => (e.preventDefault(), add(col))}>
				<Plus size={14} />
				<input bind:value={drafts[col]} placeholder={size === 'full' ? `Add to ${col.toLowerCase()}…` : 'Add…'} aria-label="New {col} card" />
			</form>
		</section>
	{/each}
</div>

<style>
	.empty {
		margin: 0;
	}
	.board {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
		gap: 10px;
	}
	.lane {
		--lane: hsl(var(--h) 65% 55%);
		background: color-mix(in srgb, var(--lane) 11%, var(--surface));
		border: 1px solid color-mix(in srgb, var(--lane) 20%, transparent);
		border-radius: var(--radius);
		padding: 10px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	h4 {
		display: flex;
		align-items: center;
		gap: 7px;
		margin: 0 2px 2px;
		font-size: 0.82rem;
		font-weight: 600;
		/* tint mixed toward the text colour → readable on dark and light */
		color: color-mix(in srgb, var(--lane) 55%, var(--text));
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--lane);
		flex: none;
	}
	.n {
		margin-left: auto;
		font-weight: 500;
		font-size: 0.75rem;
		color: var(--faint);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	li {
		position: relative;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 9px;
		padding: 7px 10px;
		font-size: 0.9rem;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}
	.x {
		position: absolute;
		top: 3px;
		right: 3px;
		width: 24px;
		min-height: 24px;
		background: var(--surface);
		color: var(--muted);
		opacity: 0;
	}
	li:hover .x,
	.x:focus-visible {
		opacity: 1;
	}
	@media (hover: none) {
		.x {
			position: static;
			float: right;
			opacity: 0.6;
			margin: -4px -6px 0 4px;
		}
	}
	form {
		display: flex;
		align-items: center;
		gap: 4px;
		padding-left: 8px;
		border-radius: 9px;
		color: var(--faint);
	}
	form:hover,
	form:focus-within {
		background: color-mix(in srgb, var(--lane) 10%, transparent);
		color: var(--muted);
	}
	form input {
		flex: 1;
		min-width: 0;
		background: transparent;
		border: 0;
		padding-left: 4px;
	}
	form input:focus-visible {
		outline: none;
	}
	form:focus-within {
		box-shadow: 0 0 0 1px var(--lane);
	}
	/* roomy variant */
	.full { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
	.full .lane { padding: 16px; gap: 10px; min-height: 200px; }
	.full h4 { font-size: var(--fs-base); margin-bottom: 4px; }
	.full ul { gap: 8px; }
	.full li { padding: 10px 34px 10px 12px; font-size: var(--fs-base); line-height: 1.5; border-radius: 10px; }
	.full form { margin-top: auto; min-height: 40px; }
	.full form input { min-height: 38px; }
	@media (max-width: 700px) { .full .lane { min-height: 0; } }
</style>
