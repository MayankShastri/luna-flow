<script>
	import { Check, Plus, X, Sun, CalendarDays, CalendarRange } from '@lucide/svelte';
	import { flip } from 'svelte/animate';
	import { slide } from 'svelte/transition';

	let { widget, call } = $props();

	const BUCKETS = /** @type {const} */ ([
		['today', 'Today', Sun, 'Nothing for today. Enjoy the calm.'],
		['week', 'Week', CalendarDays, 'Week is clear. Plan something small.'],
		['month', 'Month', CalendarRange, 'No monthly goals yet.']
	]);
	/** @type {'today' | 'week' | 'month'} */
	let bucket = $state('today');
	let draft = $state('');

	// svelte transitions run via JS, so the global reduced-motion CSS rule doesn't reach them
	const dur = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;

	let showDone = $state(false);
	/** ids completed this session: they stay visible (struck) instead of vanishing mid-click */
	let justDone = $state(/** @type {number[]} */ ([]));
	let inBucket = $derived(widget.data.filter((/** @type {any} */ t) => t.bucket === bucket));
	let items = $derived(inBucket.filter((/** @type {any} */ t) => !t.done || showDone || justDone.includes(t.id)));
	let bucketDone = $derived(inBucket.filter((/** @type {any} */ t) => t.done).length);
	const open = (/** @type {string} */ b) => widget.data.filter((/** @type {any} */ t) => t.bucket === b && !t.done).length;
	let current = $derived(BUCKETS.find((b) => b[0] === bucket) ?? BUCKETS[0]);

	function add() {
		if (!draft.trim()) return;
		call('add', { text: draft, bucket });
		draft = '';
	}
</script>

<div class="todo">
	<div class="seg" role="tablist" aria-label="To-do bucket">
		{#each BUCKETS as [b, label]}
			{@const n = open(b)}
			<button role="tab" aria-selected={bucket === b} class:sel={bucket === b} onclick={() => (bucket = b)}>
				{label}
				{#if n}<span class="count">{n}</span>{/if}
			</button>
		{/each}
	</div>

	<div role="tabpanel" aria-label={current[1]}><ul>
		{#each items as t (t.id)}
			<li class:done={t.done} animate:flip={{ duration: dur }} transition:slide={{ duration: dur }}>
				<label>
					<input type="checkbox" checked={!!t.done} onchange={() => {
							if (!t.done) justDone.push(t.id);
							call('toggle', { id: t.id });
						}} />
					<span class="box"><Check size={12} strokeWidth={3.2} /></span>
					<span class="text">{t.text}</span>
				</label>
				<button class="ghost icon x" aria-label="Delete {t.text}" onclick={() => call('remove', { id: t.id })}><X size={14} /></button>
			</li>
		{:else}
			{@const Icon = current[2]}
			<li class="empty" transition:slide={{ duration: dur }}><Icon size={18} /> <span>{current[3]}</span></li>
		{/each}
	</ul></div>

	<form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
		<Plus size={16} />
		<input bind:value={draft} placeholder="Add to {current[1].toLowerCase()}…" aria-label="New {current[1]} to-do" enterkeyhint="done" />
	</form>

	{#if bucketDone}
		<div class="foot">
			<button class="ghost" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
				{showDone ? 'Hide' : 'Show'} {bucketDone} completed
			</button>
			<button class="ghost" onclick={() => call('clearDone')} title="Removes completed to-dos from every bucket">Clear all completed</button>
		</div>
	{/if}
</div>

<style>
	.todo {
		display: grid;
		gap: 8px;
	}
	.seg {
		display: flex;
		padding: 3px;
		gap: 2px;
		background: var(--surface-2);
		border-radius: 10px;
	}
	.seg button {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 30px;
		padding: 2px 8px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 500;
	}
	.seg button:hover {
		color: var(--text);
	}
	.seg button.sel {
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 0 0 1px var(--line);
	}
	.count {
		min-width: 18px;
		padding: 0 5px;
		border-radius: 99px;
		font-size: 0.7rem;
		line-height: 18px;
		box-sizing: border-box;
		background: var(--surface-3);
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.sel .count {
		background: var(--accent-soft);
		color: var(--accent);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 4px;
		border-radius: 8px;
	}
	li:hover {
		background: var(--surface-2);
	}
	label {
		position: relative;
		flex: 1;
		min-width: 0;
		display: flex;
		gap: 10px;
		align-items: center;
		padding: 7px 6px;
		cursor: pointer;
	}
	input[type='checkbox'] {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		margin: 0;
		pointer-events: none;
	}
	.box {
		display: grid;
		place-items: center;
		flex: none;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 1.5px solid var(--line-strong);
		box-sizing: border-box;
		color: transparent;
		transition: background 0.15s, border-color 0.15s, color 0.15s;
	}
	label:hover .box {
		border-color: var(--accent);
	}
	input:checked + .box {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
		animation: pop 0.25s ease-out;
	}
	input:focus-visible + .box {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	@keyframes pop {
		50% { transform: scale(1.2); }
	}
	.text {
		min-width: 0;
		overflow-wrap: anywhere;
		text-decoration: line-through transparent;
		transition: color 0.2s, text-decoration-color 0.2s;
	}
	li.done .text {
		color: var(--faint);
		text-decoration-color: var(--faint);
	}
	.x {
		flex: none;
		width: 28px;
		min-height: 28px;
		color: var(--faint);
		opacity: 0;
	}
	li:hover .x,
	.x:focus-visible {
		opacity: 1;
	}
	@media (hover: none) {
		.x {
			opacity: 1;
		}
	}
	.empty {
		gap: 10px;
		padding: 14px 8px;
		color: var(--faint);
		font-size: 0.875rem;
	}
	.empty:hover {
		background: none;
	}
	.add {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 8px;
		border-radius: 8px;
		color: var(--faint);
		border: 1px dashed var(--line-strong);
	}
	.add:focus-within {
		border-style: solid;
		border-color: var(--accent);
		color: var(--accent);
	}
	.add input {
		flex: 1;
		border: 0;
		background: transparent;
		padding: 6px 0;
		outline: none;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.foot button {
		min-height: 28px;
		padding: 0 8px;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.foot button:last-child {
		color: var(--faint);
	}
	@media (prefers-reduced-motion: reduce) {
		input:checked + .box {
			animation: none;
		}
	}
</style>
