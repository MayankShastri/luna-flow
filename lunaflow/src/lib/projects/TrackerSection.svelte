<script>
	import { Flag, Pencil, Trash2, Tag, X, Plus, CalendarDays } from '@lucide/svelte';
	import { flip } from 'svelte/animate';
	import TrackerWidget from '$lib/widgets/tracker/Widget.svelte';
	import { api } from '$lib/api.js';
	import { STATUS, PRIORITY, due } from './due.js';

	/** One tracker on the Projects page: header with progress, tag manager, then Table or Board. */
	/** @type {{ tracker: any, view: 'table' | 'board', ondelete: () => void }} */
	let { tracker, view, ondelete } = $props();

	const dur = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;
	const call = (/** @type {string} */ op, /** @type {any} */ args) => api({ id: tracker.id, op, args });

	/** @type {any[]} */
	let rows = $derived(tracker.data);
	let done = $derived(rows.filter((r) => r.status === 'done').length);
	let counted = $derived(rows.filter((r) => r.status !== 'dropped').length);
	let active = $derived(rows.filter((r) => r.status === 'in_progress').length);
	let pct = $derived(counted ? Math.round((done / counted) * 100) : 0);
	/** @type {string[]} */
	let tags = $derived(tracker.config.items ?? []);

	// rename
	let renaming = $state(false);
	let name = $state('');
	async function rename() {
		renaming = false;
		if (name.trim() && name.trim() !== tracker.title) await api({ op: 'update', args: { id: tracker.id, title: name.trim() } });
	}
	function startRename() {
		name = tracker.title;
		renaming = true;
	}

	// tag options
	let newTag = $state('');
	const saveTags = (/** @type {string[]} */ items) => api({ op: 'update', args: { id: tracker.id, items } });
	function addTag() {
		const t = newTag.trim();
		newTag = '';
		if (t && !tags.includes(t)) saveTags([...tags, t]);
	}

	// board drag & drop
	/** @type {number | null} */
	let dragId = $state(null);
	/** @type {string | null} */
	let over = $state(null);
	function drop(/** @type {string} */ status) {
		const r = rows.find((x) => x.id === dragId);
		if (r && r.status !== status) call('update', { id: r.id, status });
		dragId = over = null;
	}
	const nextPriority = (/** @type {string} */ p) => PRIORITY[(PRIORITY.indexOf(p) + 1) % PRIORITY.length];
	const RANK = { high: 0, medium: 1, low: 2 };
	/** high priority first, then soonest due */
	const order = (/** @type {any} */ a, /** @type {any} */ b) =>
		RANK[/** @type {'high'} */ (a.priority)] - RANK[/** @type {'high'} */ (b.priority)] || (a.due ?? '9').localeCompare(b.due ?? '9');

	let draft = $state('');
	function add() {
		if (draft.trim()) call('add', { name: draft });
		draft = '';
	}

	/** @param {HTMLElement} el */
	const focus = (el) => el.focus();
</script>

<section class="tracker" aria-label={tracker.title}>
	<header>
		<div class="title">
			{#if renaming}
				<form onsubmit={(e) => (e.preventDefault(), rename())}>
					<input class="rename" bind:value={name} onblur={rename} onkeydown={(e) => e.key === 'Escape' && (renaming = false)} aria-label="Tracker name" use:focus />
				</form>
			{:else}
				<h2>{tracker.title}</h2>
			{/if}
			<p class="sub">
				<strong>{done}</strong> of {counted} done{#if active}<span class="dot">·</span><span class="ip">{active} in progress</span>{/if}
			</p>
		</div>

		<div class="tools">
			<details class="tagmgr">
				<summary class="ghostbtn"><Tag size={15} /> Tags <span class="n">{tags.length}</span></summary>
				<div class="pop">
					<p class="poptitle">Tag options</p>
					<div class="taglist">
						{#each tags as t (t)}
							<span class="chip">{t}<button class="chipx" aria-label="Remove tag {t}" onclick={() => saveTags(tags.filter((x) => x !== t))}><X size={11} /></button></span>
						{:else}
							<span class="faint">No tags yet.</span>
						{/each}
					</div>
					<form onsubmit={(e) => (e.preventDefault(), addTag())}>
						<input bind:value={newTag} placeholder="New tag…" aria-label="New tag" />
					</form>
				</div>
			</details>
			<button class="ghost icon" aria-label="Rename {tracker.title}" title="Rename" onclick={startRename}><Pencil size={15} /></button>
			<button class="ghost icon" aria-label="Delete {tracker.title}" title="Delete tracker" onclick={ondelete}><Trash2 size={15} /></button>
		</div>

		<div class="bar" role="progressbar" aria-label="{tracker.title} progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
			<span style:width="{pct}%"></span>
		</div>
		<span class="pct">{pct}%</span>
	</header>

	{#if view === 'table'}
		<TrackerWidget widget={tracker} call={(/** @type {string} */ op, /** @type {any} */ args) => call(op, args)} size="full" />
	{:else}
		<div class="board">
			{#each Object.entries(STATUS) as [status, label] (status)}
				{@const items = rows.filter((r) => r.status === status).sort(order)}
				<div
					class="col s-{status}"
					class:over={over === status}
					role="group"
					aria-label={label}
					ondragover={(e) => {
						if (dragId == null) return;
						e.preventDefault();
						over = status;
					}}
					ondragleave={(e) => {
						if (!e.currentTarget.contains(/** @type {Node} */ (e.relatedTarget))) over = null;
					}}
					ondrop={(e) => (e.preventDefault(), drop(status))}
				>
					<h3><span class="sdot"></span>{label}<span class="count">{items.length}</span></h3>
					{#each items as r (r.id)}
						{@const d = due(r)}
						<article
							class="card"
							class:dragging={dragId === r.id}
							draggable="true"
							ondragstart={(e) => {
								dragId = r.id;
								e.dataTransfer?.setData('text/plain', r.name);
							}}
							ondragend={() => (dragId = over = null)}
							animate:flip={{ duration: dur }}
						>
							<p class="name">{r.name}</p>
							{#if r.progress}<p class="note">{r.progress}</p>{/if}
							{#if r.tags.length}
								<div class="tags">{#each r.tags as t (t)}<span class="chip">{t}</span>{/each}</div>
							{/if}
							<div class="meta">
								<button
									class="flag p-{r.priority}"
									title="Priority: {r.priority} (click to change)"
									aria-label="Priority {r.priority}, change"
									onclick={() => call('update', { id: r.id, priority: nextPriority(r.priority) })}
								><Flag size={13} fill={r.priority === 'low' ? 'none' : 'currentColor'} /> {r.priority}</button>
								{#if r.due}<span class="due {d.cls}"><CalendarDays size={12} /> {d.label}</span>{/if}
								<!-- touch screens can't drag: a status picker instead -->
								<select class="move" value={r.status} aria-label="Status of {r.name}" onchange={(e) => call('update', { id: r.id, status: e.currentTarget.value })}>
									{#each Object.entries(STATUS) as [v, l] (v)}<option value={v}>{l}</option>{/each}
								</select>
							</div>
						</article>
					{:else}
						<p class="empty">Drop here</p>
					{/each}
					{#if status === 'not_started'}
						<form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
							<Plus size={15} />
							<input bind:value={draft} placeholder="Add item" aria-label="Add item to {tracker.title}" />
						</form>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.tracker {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		padding: 22px 24px 24px;
		display: grid;
		gap: 20px;
		min-width: 0;
	}
	header { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px 16px; align-items: center; }
	.title { min-width: 0; }
	h2 { margin: 0; font-size: var(--fs-xl); font-weight: 650; letter-spacing: -0.015em; }
	.rename { font-size: var(--fs-xl); font-weight: 650; width: 100%; max-width: 420px; }
	.sub { margin: 4px 0 0; color: var(--muted); font-size: var(--fs-sm); }
	.sub strong { color: var(--text); font-weight: 650; }
	.dot { margin: 0 6px; color: var(--faint); }
	.ip { color: var(--info); }
	.tools { display: flex; align-items: center; gap: 2px; color: var(--muted); }
	.tools > button { color: var(--faint); }
	.tools > button:hover { color: var(--text); }
	.bar { height: 8px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
	.bar span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--tint), var(--good)); transition: width 0.4s ease; }
	.pct { font-size: var(--fs-sm); font-weight: 600; color: var(--muted); font-variant-numeric: tabular-nums; justify-self: end; min-width: 34px; text-align: right; }

	/* tag manager */
	.tagmgr { position: relative; }
	.ghostbtn {
		list-style: none; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
		min-height: 34px; padding: 0 10px; border-radius: 8px; font-size: var(--fs-sm);
	}
	.ghostbtn::-webkit-details-marker { display: none; }
	.ghostbtn:hover, .tagmgr[open] .ghostbtn { background: var(--surface-2); color: var(--text); }
	.ghostbtn .n { font-size: var(--fs-xs); color: var(--faint); }
	.pop {
		position: absolute; z-index: 10; right: 0; top: calc(100% + 6px);
		width: 280px; padding: 14px; display: grid; gap: 10px;
		background: var(--surface); border: 1px solid var(--line-strong); border-radius: 12px;
		box-shadow: 0 12px 32px rgb(0 0 0 / 0.3);
	}
	.poptitle { margin: 0; font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint); font-weight: 600; }
	.taglist { display: flex; flex-wrap: wrap; gap: 6px; }
	.pop input { width: 100%; }
	.chip {
		display: inline-flex; align-items: center; gap: 2px;
		background: var(--tint-soft); color: var(--tint);
		border-radius: 6px; padding: 2px 8px; font-size: var(--fs-xs); font-weight: 500; white-space: nowrap;
	}
	.chipx { display: grid; place-items: center; width: 18px; height: 18px; min-height: 0; padding: 0; margin-right: -4px; border: 0; background: transparent; color: inherit; opacity: 0.7; }
	.chipx:hover { opacity: 1; }

	/* board */
	.board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; align-items: start; }
	.col {
		--c: var(--muted);
		display: grid; gap: 10px; align-content: start;
		padding: 12px; min-height: 140px;
		background: var(--surface-2); border: 1px solid transparent; border-radius: 12px;
		transition: border-color 0.15s, background 0.15s;
	}
	.col.over { border-color: var(--c); background: color-mix(in srgb, var(--c) 10%, var(--surface-2)); }
	.s-in_progress { --c: var(--info); }
	.s-done { --c: var(--good); }
	.s-dropped { --c: var(--faint); }
	h3 { margin: 0 0 2px; padding: 2px 4px; display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); font-weight: 600; }
	.sdot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 22%, transparent); }
	.count { margin-left: auto; font-size: var(--fs-xs); color: var(--faint); font-weight: 500; font-variant-numeric: tabular-nums; }

	.card {
		display: grid; gap: 8px; padding: 12px 14px;
		background: var(--surface); border: 1px solid var(--line); border-radius: 10px;
		cursor: grab; box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
		transition: border-color 0.15s, opacity 0.2s;
	}
	.card:hover { border-color: var(--line-strong); }
	.card.dragging { opacity: 0.4; }
	.s-done .name, .s-dropped .name { color: var(--muted); }
	.s-dropped .name { text-decoration: line-through; }
	.name { margin: 0; font-weight: 550; line-height: 1.4; overflow-wrap: anywhere; }
	.note { margin: -4px 0 0; font-size: var(--fs-sm); color: var(--muted); overflow-wrap: anywhere; }
	.tags { display: flex; flex-wrap: wrap; gap: 4px; }
	.meta { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
	.flag {
		display: inline-flex; align-items: center; gap: 5px; min-height: 24px; padding: 0 6px; margin-left: -6px;
		border: 0; background: transparent; border-radius: 6px; font-size: var(--fs-xs); text-transform: capitalize;
	}
	.flag:hover { background: var(--surface-2); }
	.p-high { color: var(--bad); }
	.p-medium { color: var(--warn); }
	.p-low { color: var(--faint); }
	.due { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 6px; font-size: var(--fs-xs); font-weight: 500; color: var(--muted); background: var(--surface-2); white-space: nowrap; }
	.due.bad { color: var(--bad); background: color-mix(in srgb, var(--bad) 13%, transparent); }
	.due.warn { color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); }
	.due.past, .due.none { color: var(--faint); }
	.empty { margin: 0; padding: 18px 8px; text-align: center; font-size: var(--fs-sm); color: var(--faint); border: 1.5px dashed var(--line-strong); border-radius: 10px; }
	.add { display: flex; align-items: center; gap: 8px; padding: 0 10px; border-radius: 8px; color: var(--faint); }
	.add:hover, .add:focus-within { background: var(--surface); }
	.add:focus-within { color: var(--tint); }
	.add input { flex: 1; min-width: 0; border: 0; background: transparent; outline: none; padding: 0; min-height: 36px; }

	.move { display: none; }
	@media (hover: none), (max-width: 700px) {
		.move { display: block; min-height: 30px; font-size: var(--fs-xs); padding: 2px 6px; margin-left: auto; }
	}
	@media (max-width: 1000px) {
		.board { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	}
	@media (max-width: 700px) {
		.tracker { padding: 16px; }
		.title { grid-column: 1 / -1; }
		.tools { grid-column: 1 / -1; margin: -6px 0 0 -10px; }
		.col:has(.empty):not(.s-not_started) { display: none; }
		.pop { right: -40px; width: min(280px, 80vw); }
		.board { grid-template-columns: minmax(0, 1fr); }
		.col { min-height: 0; }
		.col:has(.empty) .empty { padding: 10px; }
	}
</style>
