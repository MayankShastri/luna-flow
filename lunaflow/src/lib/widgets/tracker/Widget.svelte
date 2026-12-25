<script>
	import { Flag, Plus, X, CalendarDays, Tag } from '@lucide/svelte';
	import { STATUS, PRIORITY, due } from '$lib/projects/due.js';

	/** size='full': roomier rows for the Projects page; default stays compact for boards */
	let { widget, call, size = 'compact' } = $props();

	const FILTERS = {
		all: () => true,
		active: (/** @type {any} */ r) => r.status === 'not_started' || r.status === 'in_progress',
		done: (/** @type {any} */ r) => r.status === 'done'
	};

	/** @type {keyof typeof FILTERS} */
	let filter = $state('all');
	let draft = $state({ name: '', priority: 'medium', due: '' });
	let rows = $derived(widget.data.filter(FILTERS[filter]));
	let tagOptions = $derived(widget.config.items ?? []);

	/** @param {number} id @param {string} field @param {any} value */
	const set = (id, field, value) => call('update', { id, [field]: value });

	/** @param {any} r @param {string} tag */
	const toggleTag = (r, tag) =>
		set(r.id, 'tags', r.tags.includes(tag) ? r.tags.filter((/** @type {string} */ t) => t !== tag) : [...r.tags, tag]);

	const nextPriority = (/** @type {string} */ p) => PRIORITY[(PRIORITY.indexOf(p) + 1) % PRIORITY.length];

	/** open the native picker when the invisible date input is clicked @param {MouseEvent & {currentTarget: HTMLInputElement}} e */
	const pick = (e) => {
		try {
			e.currentTarget.showPicker?.();
		} catch {}
	};

	function add() {
		if (!draft.name.trim()) return;
		call('add', { ...draft });
		draft = { name: '', priority: 'medium', due: '' };
	}
</script>

<div class="tracker" class:full={size === 'full'}>
	<div class="seg" role="group" aria-label="Filter">
		{#each Object.keys(FILTERS) as f (f)}
			<button aria-pressed={filter === f} class:sel={filter === f} onclick={() => (filter = /** @type {any} */ (f))}>
				{f[0].toUpperCase() + f.slice(1)}
				<span class="count">{widget.data.filter(FILTERS[/** @type {keyof typeof FILTERS} */ (f)]).length}</span>
			</button>
		{/each}
	</div>

	<div class="table" role="table" aria-label={widget.title}>
		<div class="row head" role="row">
			<span role="columnheader">Name</span><span role="columnheader">Status</span><span role="columnheader">Tags</span>
			<span role="columnheader">Progress</span><span role="columnheader">Due</span><span role="columnheader"><span class="sr">Actions</span></span>
		</div>
		{#each rows as r (r.id)}
			{@const d = due(r)}
			<div class="row item" class:finished={r.status === 'done' || r.status === 'dropped'} role="row">
				<span class="c-name" role="cell">
					<button
						class="flag p-{r.priority}"
						title="Priority: {r.priority} (click to change)"
						aria-label="Priority {r.priority}, change"
						onclick={() => set(r.id, 'priority', nextPriority(r.priority))}
					><Flag size={14} fill={r.priority === 'low' ? 'none' : 'currentColor'} /></button>
					<input class="name" value={r.name} aria-label="Name" onchange={(e) => set(r.id, 'name', e.currentTarget.value)} />
				</span>
				<span class="c-status" role="cell">
					<select class="pill s-{r.status}" value={r.status} aria-label="Status" onchange={(e) => set(r.id, 'status', e.currentTarget.value)}>
						{#each Object.entries(STATUS) as [v, label] (v)}<option value={v}>{label}</option>{/each}
					</select>
				</span>
				<span class="c-tags" role="cell">
					<details>
						<summary aria-label="Tags for {r.name}">
							{#each r.tags as t (t)}<span class="chip">{t}</span>{:else}<span class="add-tag"><Tag size={12} /> Tag</span>{/each}
						</summary>
						<div class="pop">
							{#each tagOptions as t (t)}
								<label><input type="checkbox" checked={r.tags.includes(t)} onchange={() => toggleTag(r, t)} /> {t}</label>
							{:else}
								<span class="muted">No tag options yet.</span>
							{/each}
						</div>
					</details>
				</span>
				<span class="c-progress" role="cell">
					<input value={r.progress} aria-label="Progress note" placeholder="Add a note…" onchange={(e) => set(r.id, 'progress', e.currentTarget.value)} />
				</span>
				<span class="c-due" role="cell">
					<span class="due {d.cls}" title={r.completed ? `Done ${r.completed}` : (r.due ?? 'Set a due date')}>
						<CalendarDays size={13} />
						{d.label}
						<input type="date" value={r.due ?? ''} aria-label="Due date" onclick={pick} onchange={(e) => set(r.id, 'due', e.currentTarget.value)} />
					</span>
				</span>
				<span class="c-x" role="cell">
					<button class="ghost icon x" aria-label="Delete {r.name}" onclick={() => call('remove', { id: r.id })}><X size={14} /></button>
				</span>
			</div>
		{:else}
			<p class="empty">{filter === 'all' ? 'Nothing tracked yet — add a course or project below.' : `No ${filter} items.`}</p>
		{/each}
	</div>

	<form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
		<Plus size={16} />
		<input class="grow" bind:value={draft.name} placeholder="New item…" aria-label="New item name" />
		<select bind:value={draft.priority} aria-label="New item priority">
			{#each PRIORITY as p (p)}<option value={p}>{p[0].toUpperCase() + p.slice(1)}</option>{/each}
		</select>
		<input type="date" bind:value={draft.due} aria-label="New item due date" />
		<button class="primary" aria-label="Add item" disabled={!draft.name.trim()}>Add</button>
	</form>
</div>

<style>
	.tracker {
		container-type: inline-size;
		display: grid;
		gap: 10px;
	}
	.seg {
		display: inline-flex;
		justify-self: start;
		padding: 3px;
		gap: 2px;
		background: var(--surface-2);
		border-radius: 10px;
	}
	.seg button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 28px;
		padding: 2px 10px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 500;
	}
	.seg button.sel {
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 0 0 1px var(--line);
	}
	.count {
		font-size: 0.72rem;
		color: var(--faint);
		font-variant-numeric: tabular-nums;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(150px, 1.6fr) 124px minmax(90px, 1fr) minmax(90px, 1fr) 118px 30px;
		align-items: center;
		gap: 6px;
	}
	.head {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--faint);
		padding: 0 4px 6px;
		border-bottom: 1px solid var(--line);
	}
	.item {
		padding: 4px;
		border-bottom: 1px solid var(--line);
		border-radius: 8px;
		transition: background 0.15s;
	}
	.item:hover {
		background: var(--surface-2);
	}
	.item.finished .name {
		color: var(--muted);
	}
	.row > span {
		min-width: 0;
	}

	/* cells look like text until hovered/focused */
	.item input:not([type='date']):not([type='checkbox']) {
		width: 100%;
		background: transparent;
		border-color: transparent;
		min-height: 30px;
		padding: 2px 6px;
	}
	.item input:not([type='date']):hover,
	.item input:not([type='date']):focus {
		border-color: var(--line-strong);
		background: var(--surface);
	}
	.c-name {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.name {
		font-weight: 500;
		text-overflow: ellipsis;
	}
	.c-progress input {
		color: var(--muted);
		font-size: 0.85rem;
	}

	.flag {
		flex: none;
		display: grid;
		place-items: center;
		width: 26px;
		min-height: 26px;
		padding: 0;
		border: 0;
		background: transparent;
		border-radius: 6px;
	}
	.flag:hover {
		background: var(--surface-3);
	}
	.p-high { color: var(--bad); }
	.p-medium { color: var(--warn); }
	.p-low { color: var(--faint); }

	.pill {
		appearance: none;
		-webkit-appearance: none;
		width: 100%;
		min-height: 26px;
		padding: 0 10px;
		border-radius: 99px;
		border: 0;
		font-size: 0.8rem;
		font-weight: 600;
		text-align: center;
		text-align-last: center;
		--c: var(--muted);
		color: var(--c);
		background: color-mix(in srgb, var(--c) 16%, transparent);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 28%, transparent);
	}
	.pill:hover {
		background: color-mix(in srgb, var(--c) 24%, transparent);
	}
	.s-not_started { --c: var(--muted); }
	.s-in_progress { --c: var(--info); }
	.s-done { --c: var(--good); }
	.s-dropped { --c: var(--faint); text-decoration: line-through; }
	.pill option {
		background: var(--surface);
		color: var(--text);
	}

	details {
		position: relative;
	}
	summary {
		list-style: none;
		cursor: pointer;
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 3px 4px;
		border-radius: 6px;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover {
		background: var(--surface-3);
	}
	.chip {
		background: var(--accent-soft);
		color: var(--accent);
		border-radius: 6px;
		padding: 1px 7px;
		font-size: 0.75rem;
		font-weight: 500;
		white-space: nowrap;
	}
	.add-tag {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.78rem;
		color: var(--faint);
	}
	.pop {
		position: absolute;
		z-index: 5;
		top: calc(100% + 4px);
		left: 0;
		min-width: 160px;
		display: grid;
		gap: 2px;
		padding: 6px;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		border-radius: 10px;
		box-shadow: var(--shadow);
	}
	.pop label {
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 4px 6px;
		border-radius: 6px;
		cursor: pointer;
	}
	.pop label:hover {
		background: var(--surface-2);
	}

	.due {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 8px;
		min-height: 26px;
		box-sizing: border-box;
		border-radius: 7px;
		font-size: 0.8rem;
		font-weight: 500;
		white-space: nowrap;
		--c: var(--muted);
		color: var(--c);
	}
	.due:hover {
		background: var(--surface-3);
	}
	.due.bad { --c: var(--bad); background: color-mix(in srgb, var(--bad) 13%, transparent); }
	.due.warn { --c: var(--warn); }
	.due.none, .due.past { --c: var(--faint); }
	/* invisible native date input on top of the label: click opens the picker */
	.due input {
		position: absolute;
		inset: 0;
		width: 100%;
		min-height: 0;
		opacity: 0;
		cursor: pointer;
		padding: 0;
		border: 0;
	}
	.due:has(input:focus-visible) {
		outline: 2px solid var(--accent);
	}

	.x {
		width: 28px;
		min-height: 28px;
		color: var(--faint);
		opacity: 0;
	}
	.item:hover .x,
	.x:focus-visible {
		opacity: 1;
	}
	@media (hover: none) {
		.x { opacity: 1; }
	}
	.empty {
		margin: 0;
		padding: 16px 4px;
		color: var(--faint);
		font-size: 0.875rem;
	}

	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		padding: 4px 4px 4px 10px;
		border: 1px dashed var(--line-strong);
		border-radius: 10px;
		color: var(--faint);
	}
	.add:focus-within {
		border-style: solid;
		border-color: var(--accent);
	}
	.add .grow {
		flex: 1 1 140px;
		border: 0;
		background: transparent;
		padding-left: 0;
		outline: none;
	}
	.add select,
	.add input[type='date'] {
		min-height: 30px;
		font-size: 0.85rem;
	}
	.add button {
		min-height: 30px;
		padding: 0 14px;
	}
	.add button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}

	.full .item {
		padding: 8px 6px;
	}
	.full .head {
		padding: 0 6px 8px;
	}
	.full .row {
		grid-template-columns: minmax(200px, 2fr) 130px minmax(110px, 1fr) minmax(110px, 1.2fr) 124px 30px;
		gap: 10px;
	}

	/* narrow (phone / small card): rows become stacked cards */
	@container (max-width: 620px) {
		.head {
			display: none;
		}
		.row.item {
			grid-template-columns: minmax(0, 1fr) auto auto;
			grid-template-areas:
				'name name x'
				'status due due'
				'tags tags tags'
				'progress progress progress';
			gap: 6px 8px;
			padding: 10px;
			margin-bottom: 8px;
			border: 1px solid var(--line);
			border-radius: 12px;
			background: var(--surface-2);
		}
		.c-name { grid-area: name; }
		.c-status { grid-area: status; }
		.c-tags { grid-area: tags; }
		.c-progress { grid-area: progress; }
		.c-due { grid-area: due; justify-self: end; }
		.c-x { grid-area: x; }
		.pill { width: auto; }
		.x { opacity: 1; }
		.item input:not([type='date']):hover,
		.item input:not([type='date']):focus {
			background: var(--surface);
		}
	}
</style>
