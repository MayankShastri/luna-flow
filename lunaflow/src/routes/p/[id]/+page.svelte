<script>
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { api } from '$lib/api.js';
	import { TYPES } from '$lib/widgets/types.js';
	import { ICONS, PAGE_ICONS, Pencil, Trash } from '$lib/icons.js';
	import WidgetFrame from '$lib/WidgetFrame.svelte';

	let { data } = $props();
	let editing = $state(page.url.searchParams.has('edit'));
	let dragId = $state(/** @type {number|null} */ (null));
	let overId = $state(/** @type {number|null} */ (null));
	let PageIcon = $derived(ICONS[data.page.icon] ?? ICONS.layout);

	const dash = (op, args) => api({ op, args });
	const updatePage = (args) => dash('updatePage', { id: data.page.id, ...args });

	function drop(targetId) {
		const ids = data.widgets.map((w) => w.id);
		const from = ids.indexOf(dragId), to = ids.indexOf(targetId);
		if (from < 0 || to < 0 || from === to) return;
		ids.splice(to, 0, ids.splice(from, 1)[0]);
		dash('reorder', { ids });
	}

	function move(id, dir) {
		const ids = data.widgets.map((w) => w.id);
		const i = ids.indexOf(id), j = i + dir;
		if (j < 0 || j >= ids.length) return;
		[ids[i], ids[j]] = [ids[j], ids[i]];
		dash('reorder', { ids });
	}

	async function deletePage() {
		if (!confirm(`Delete page "${data.page.name}" and all its widgets?`)) return;
		await dash('removePage', { id: data.page.id });
		goto('/');
	}
</script>

<svelte:head><title>{data.page.name} · Mycelial Hub</title></svelte:head>

<div class="page">
	{#if data.page.cover}
		<div class="cover" style:background-image="url({data.page.cover})"></div>
	{/if}

	<div class="title-row">
		<PageIcon size={22} />
		{#if editing}
			<input class="title" aria-label="Page name" value={data.page.name} onchange={(e) => updatePage({ name: e.currentTarget.value })} />
		{:else}
			<h2>{data.page.name}</h2>
		{/if}
		<button class:primary={editing} onclick={() => (editing = !editing)}>
			{#if editing}Done{:else}<Pencil size={15} /> Customize{/if}
		</button>
	</div>

	{#if editing}
		<section class="editor" aria-label="Page settings">
			<div class="fields">
				<div class="field">
					<span class="label">Icon</span>
					<div class="icons">
						{#each PAGE_ICONS as key}
							{@const I = ICONS[key]}
							<button class="icon" class:sel={data.page.icon === key} aria-label="Icon {key}" aria-pressed={data.page.icon === key} onclick={() => updatePage({ icon: key })}><I size={16} /></button>
						{/each}
					</div>
				</div>
				<label class="field grow">
					<span class="label">Cover image URL</span>
					<input value={data.page.cover} placeholder="https://… (leave empty for none)" onchange={(e) => updatePage({ cover: e.currentTarget.value.trim() })} />
				</label>
				<button class="ghost danger" onclick={deletePage}><Trash size={15} /> Delete page</button>
			</div>

			<p class="label">Add a widget</p>
			<div class="gallery">
				{#each Object.entries(TYPES) as [type, t]}
					{@const I = ICONS[t.icon]}
					<button class="tile" onclick={() => dash('add', { type, page_id: data.page.id })}>
						<span class="tile-icon"><I size={18} /></span>
						<span><b>{t.label}</b><small>{t.desc}</small></span>
					</button>
				{/each}
			</div>
			<p class="faint hint">Drag cards to reorder. Widgets remember their data even after you move them.</p>
		</section>
	{/if}

	{#if data.widgets.length === 0 && !editing}
		<div class="empty">
			<p>This page is empty.</p>
			<button class="primary" onclick={() => (editing = true)}>Add widgets</button>
		</div>
	{/if}

	<div class="grid">
		{#each data.widgets as w (w.id)}
			<div
				class="slot w{w.width}"
				class:dragging={dragId === w.id}
				class:over={overId === w.id && dragId !== w.id}
				draggable={editing}
				role="listitem"
				ondragstart={(e) => { dragId = w.id; e.dataTransfer?.setData('text/plain', String(w.id)); }}
				ondragover={(e) => { if (dragId != null) { e.preventDefault(); overId = w.id; } }}
				ondragleave={() => overId === w.id && (overId = null)}
				ondrop={(e) => { e.preventDefault(); drop(w.id); dragId = overId = null; }}
				ondragend={() => (dragId = overId = null)}
			>
				<WidgetFrame widget={w} {editing} {dash} call={(op, args) => api({ id: w.id, op, args })} move={(dir) => move(w.id, dir)} />
			</div>
		{/each}
	</div>
</div>

<style>
	.page {
		width: 100%;
		box-sizing: border-box;
		padding: 16px 32px 64px;
	}
	.cover {
		height: 200px;
		border-radius: var(--radius);
		background: center / cover;
		margin-bottom: 18px;
	}
	.title-row {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 8px 0 18px;
		color: var(--accent);
	}
	.title-row h2 { margin: 0; flex: 1; color: var(--text); font-size: 1.25rem; }
	.title-row .title { flex: 1; font-size: 1.1rem; font-weight: 600; }
	.title-row button { display: inline-flex; align-items: center; gap: 6px; }

	.editor {
		background: var(--surface);
		border: 1px dashed var(--line-strong);
		border-radius: var(--radius);
		padding: 16px;
		margin-bottom: 20px;
	}
	.fields { display: flex; flex-wrap: wrap; gap: 16px; align-items: end; margin-bottom: 16px; }
	.field { display: grid; gap: 6px; }
	.grow { flex: 1 1 260px; }
	.label { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint); margin: 0 0 8px; }
	.field .label { margin: 0; }
	.icons { display: flex; flex-wrap: wrap; gap: 4px; }
	.icons .sel { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
	.danger { color: var(--bad); display: inline-flex; align-items: center; gap: 6px; }
	.gallery {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 8px;
	}
	.tile {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		text-align: left;
		padding: 10px 12px;
		background: var(--surface-2);
	}
	.tile b { display: block; font-weight: 600; }
	.tile small { color: var(--muted); font-size: 0.8rem; line-height: 1.35; }
	.tile-icon {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 8px;
		background: var(--accent-soft);
		color: var(--accent);
	}
	.hint { margin: 12px 0 0; font-size: 0.85rem; }

	.empty { text-align: center; padding: 64px 0; color: var(--muted); }
	.grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 18px;
		align-items: start;
		grid-auto-flow: dense;
	}
	.slot { min-width: 0; transition: opacity 0.15s, transform 0.15s; }
	.w2 { grid-column: span 2; }
	.w3 { grid-column: span 3; }
	.slot.dragging { opacity: 0.4; }
	.slot.over { transform: scale(0.98); outline: 2px dashed var(--accent); outline-offset: 4px; border-radius: var(--radius); }
	@media (max-width: 1100px) {
		.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.w3 { grid-column: span 2; }
	}
	@media (max-width: 700px) {
		.page { padding: 8px 16px 48px; }
		.grid { grid-template-columns: minmax(0, 1fr); }
		.slot.w2, .slot.w3 { grid-column: auto; }
		.cover { height: 130px; }
	}
</style>
