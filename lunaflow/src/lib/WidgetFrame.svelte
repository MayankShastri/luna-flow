<script>
	import { TYPES } from '$lib/widgets/types.js';
	import { ICONS, GripVertical, Trash } from '$lib/icons.js';

	/** @type {Record<string, import('svelte').Component<any>>} */
	const components = import.meta.glob('$lib/widgets/*/Widget.svelte', { eager: true, import: 'default' });

	let { widget, editing, dash, call, move } = $props();
	let Body = $derived(components[`/src/lib/widgets/${widget.type}/Widget.svelte`]);
	let meta = $derived(TYPES[widget.type]);
	let Icon = $derived(ICONS[meta?.icon] ?? ICONS.layout);
</script>

<section class="card" class:editing aria-label={widget.title}>
	<header>
		{#if editing}<span class="grip" title="Drag to reorder"><GripVertical size={16} /></span>{/if}
		<span class="icon"><Icon size={15} /></span>
		{#if editing}
			<input aria-label="Widget title" value={widget.title} onchange={(e) => dash('update', { id: widget.id, title: e.currentTarget.value })} />
		{:else}
			<h3>{widget.title}</h3>
		{/if}
	</header>

	{#if editing}
		<div class="edit">
			{#if meta?.items}
				<label>{meta.items} <span class="faint">— one per line</span>
					<textarea
						rows="4"
						value={(widget.config.items ?? []).join('\n')}
						onchange={(e) =>
							dash('update', { id: widget.id, items: e.currentTarget.value.split('\n').map((s) => s.trim()).filter(Boolean) })}
					></textarea>
				</label>
			{/if}
			<div class="controls">
				<div class="seg" role="group" aria-label="Width">
					{#each [1, 2, 3] as n}
						<button class:sel={widget.width === n} aria-pressed={widget.width === n} onclick={() => dash('update', { id: widget.id, width: n })}>{n === 1 ? 'S' : n === 2 ? 'M' : 'L'}</button>
					{/each}
				</div>
				<button class="ghost" onclick={() => move(-1)} aria-label="Move earlier">←</button>
				<button class="ghost" onclick={() => move(1)} aria-label="Move later">→</button>
				<button class="ghost danger" onclick={() => confirm(`Remove "${widget.title}" from this board? Its data stays in the app.`) && dash('remove', { id: widget.id })}><Trash size={15} /> Remove</button>
			</div>
		</div>
	{:else if Body}
		<div class="body"><Body {widget} {call} /></div>
	{:else}
		<p class="muted">Coming soon.</p>
	{/if}
</section>

<style>
	.card {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 14px 16px 16px;
		box-shadow: var(--shadow);
		min-width: 0;
		transition: border-color 0.15s;
	}
	.card.editing { cursor: grab; border-style: dashed; }
	header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
		min-height: 26px;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 7px;
		background: var(--accent-soft);
		color: var(--accent);
		flex: none;
	}
	.grip { color: var(--faint); display: grid; }
	h3 { margin: 0; font-size: 0.95rem; }
	header input { flex: 1; min-width: 0; font-weight: 600; }
	.body { min-width: 0; }
	.edit { display: grid; gap: 10px; cursor: default; }
	.edit label { display: grid; gap: 6px; font-size: 0.85rem; }
	.controls { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
	.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
	.seg button { border: 0; border-radius: 0; background: transparent; min-width: 34px; }
	.seg button.sel { background: var(--accent-soft); color: var(--accent); }
	.danger { margin-left: auto; color: var(--bad); display: inline-flex; gap: 6px; align-items: center; }
</style>
