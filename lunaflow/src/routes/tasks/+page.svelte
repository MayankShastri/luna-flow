<script>
	import { Sun, CalendarDays, CalendarRange, Plus, Pencil, Trash2, Check, X, CircleCheckBig, CornerDownLeft } from '@lucide/svelte';
	import { flip } from 'svelte/animate';
	import { fade, slide } from 'svelte/transition';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Tabs from '$lib/ui/Tabs.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import { sectionFor } from '$lib/nav.js';
	import { api } from '$lib/api.js';
	import { ago, localYmd, weekStart } from '$lib/tasks/time.js';

	let { data } = $props();
	const s = /** @type {any} */ (sectionFor('/tasks'));

	const BUCKETS = /** @type {const} */ ([
		['today', 'Today', Sun, 'Nothing left for today.'],
		['week', 'This week', CalendarDays, 'The week is clear.'],
		['month', 'This month', CalendarRange, 'No goals for the month yet.']
	]);
	const bucketLabel = (/** @type {string} */ b) => BUCKETS.find((x) => x[0] === b)?.[1] ?? b;
	// svelte transitions run in JS, so the global reduced-motion CSS rule doesn't reach them
	const dur = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;

	/** @type {number | null} */
	let picked = $state(null);
	let list = $derived(data.lists.find((/** @type {any} */ l) => l.id === picked) ?? data.lists[0]);
	/** @type {any[]} */
	let todos = $derived(list.data);
	let open = $derived(todos.filter((t) => !t.done));
	let done = $derived(todos.filter((t) => t.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')));

	const now = new Date();
	const todayYmd = localYmd(now);
	const weekYmd = weekStart(now);
	let doneToday = $derived(done.filter((t) => t.done_at?.startsWith(todayYmd)).length);
	let doneWeek = $derived(done.filter((t) => (t.done_at ?? '') >= weekYmd).length);

	const call = (/** @type {string} */ op, /** @type {any} */ args = {}) => api({ id: list.id, op, args });

	// quick add
	/** @type {'today' | 'week' | 'month'} */
	let bucket = $state('today');
	let draft = $state('');
	function add() {
		if (!draft.trim()) return;
		call('add', { text: draft, bucket });
		draft = '';
	}

	// completing: show the tick for a beat before the task leaves its column
	let leaving = $state(/** @type {number[]} */ ([]));
	function complete(/** @type {any} */ t) {
		leaving.push(t.id);
		setTimeout(async () => {
			await call('toggle', { id: t.id });
			leaving = leaving.filter((id) => id !== t.id);
		}, dur ? 450 : 0);
	}

	// drag between columns
	/** @type {number | null} */
	let dragId = $state(null);
	/** @type {string | null} */
	let over = $state(null);
	function drop(/** @type {string} */ b) {
		const t = open.find((x) => x.id === dragId);
		if (t && t.bucket !== b) call('move', { id: t.id, bucket: b });
		dragId = over = null;
	}

	// phone: one column at a time
	let tab = $state('today');

	// per-column inline add
	let colDraft = $state({ today: '', week: '', month: '' });
	function addTo(/** @type {'today' | 'week' | 'month'} */ b) {
		if (!colDraft[b].trim()) return;
		call('add', { text: colDraft[b], bucket: b });
		colDraft[b] = '';
	}

	// lists
	let renaming = $state(false);
	let name = $state('');
	function startRename() {
		name = list.title;
		renaming = true;
	}
	async function rename() {
		renaming = false;
		if (name.trim() && name.trim() !== list.title) await api({ op: 'update', args: { id: list.id, title: name.trim() } });
	}
	async function newList() {
		const { id } = await api({ op: 'create', args: { type: 'todo', title: 'New list' } });
		picked = id;
		startRename();
	}
	async function deleteList() {
		if (!confirm(`Delete “${list.title}” and all ${todos.length} of its tasks? This can't be undone.`)) return;
		const id = list.id;
		await api({ op: 'remove', args: { id } });
		// a list placed on a board is only taken off the board by the first remove
		if (data.lists.some((/** @type {any} */ l) => l.id === id)) await api({ op: 'remove', args: { id } });
		picked = null;
	}

	let showAllDone = $state(false);
	let shownDone = $derived(showAllDone ? done : done.slice(0, 8));

	/** @param {HTMLElement} el */
	const focus = (el) => el.focus();
</script>

{#snippet listActions()}
	{#if data.lists.length > 1}
		<Tabs label="List" options={data.lists.map((/** @type {any} */ l) => [l.id, l.title])} bind:value={() => list.id, (v) => (picked = v)} />
	{/if}
	<button class="ghost newlist" onclick={newList}><Plus size={16} /> New list</button>
{/snippet}

<Page title={s.label} subtitle="Today, this week, this month. Drag tasks between them." icon={s.icon} hue={s.hue} actions={listActions}>
	<Card hero>
		<div class="hero">
			<div class="left">
				<div class="listname">
					{#if renaming}
						<form onsubmit={(e) => (e.preventDefault(), rename())}>
							<input class="rename" bind:value={name} onblur={rename} onkeydown={(e) => e.key === 'Escape' && (renaming = false)} aria-label="List name" use:focus />
						</form>
					{:else}
						<h2>{list.title}</h2>
						<button class="ghost icon sm" aria-label="Rename list" title="Rename" onclick={startRename}><Pencil size={15} /></button>
						<button class="ghost icon sm" aria-label="Delete list" title="Delete list" onclick={deleteList}><Trash2 size={15} /></button>
					{/if}
				</div>
				<form class="quick" onsubmit={(e) => (e.preventDefault(), add())}>
					<Plus size={20} />
					<input bind:value={draft} placeholder="Add a task…" aria-label="New task" enterkeyhint="done" />
					<div class="buckets" role="radiogroup" aria-label="Add to">
						{#each BUCKETS as [b, label, Icon]}
							<button type="button" role="radio" aria-checked={bucket === b} class:sel={bucket === b} onclick={() => (bucket = b)} title="Add to {label.toLowerCase()}">
								<Icon size={14} /> <span>{b === 'today' ? 'Today' : b === 'week' ? 'Week' : 'Month'}</span>
							</button>
						{/each}
					</div>
					<kbd class="enter" aria-hidden="true"><CornerDownLeft size={12} /></kbd>
				</form>
			</div>
			<div class="stats">
				<div><span class="n">{open.length}</span><span class="l">Open</span></div>
				<div><span class="n good">{doneToday}</span><span class="l">Done today</span></div>
				<div><span class="n">{doneWeek}</span><span class="l">This week</span></div>
			</div>
		</div>
	</Card>

	<div class="phone-tabs">
		<Tabs label="Column" options={BUCKETS.map(([b, label]) => [b, `${label} · ${open.filter((t) => t.bucket === b).length}`])} bind:value={tab} />
	</div>

	<div class="board">
		{#each BUCKETS as [b, label, Icon, emptyText]}
			{@const items = open.filter((t) => t.bucket === b)}
			<section
				class="col"
				class:over={over === b}
				class:off={tab !== b}
				aria-label={label}
				ondragover={(e) => {
					if (dragId == null) return;
					e.preventDefault();
					over = b;
				}}
				ondragleave={(e) => {
					if (!e.currentTarget.contains(/** @type {Node} */ (e.relatedTarget))) over = null;
				}}
				ondrop={(e) => (e.preventDefault(), drop(b))}
			>
				<header>
					<span class="ic"><Icon size={16} /></span>
					<h3>{label}</h3>
					<span class="count">{items.length}</span>
				</header>
				<ul>
					{#each items as t (t.id)}
						{@const going = leaving.includes(t.id)}
						<li
							class="task"
							class:going
							class:dragging={dragId === t.id}
							draggable="true"
							ondragstart={(e) => {
								dragId = t.id;
								e.dataTransfer?.setData('text/plain', t.text);
							}}
							ondragend={() => (dragId = over = null)}
							animate:flip={{ duration: dur }}
							transition:slide={{ duration: dur }}
						>
							<button class="tick" class:on={going} aria-label="Complete {t.text}" onclick={() => complete(t)}><Check size={12} strokeWidth={3.2} /></button>
							<span class="text">{t.text}</span>
							<button class="ghost icon x" aria-label="Delete {t.text}" onclick={() => call('remove', { id: t.id })}><X size={14} /></button>
						</li>
					{:else}
						<li class="empty" in:fade={{ duration: dur }}>{emptyText}</li>
					{/each}
				</ul>
				<form class="coladd" onsubmit={(e) => (e.preventDefault(), addTo(b))}>
					<Plus size={15} />
					<input bind:value={colDraft[b]} placeholder="Add task" aria-label="Add task to {label.toLowerCase()}" />
				</form>
			</section>
		{/each}
	</div>

	<Card title="Completed" icon={CircleCheckBig} action={done.length ? clearBtn : null}>
		{#if done.length}
			<ul class="done">
				{#each shownDone as t (t.id)}
					<li animate:flip={{ duration: dur }} transition:slide={{ duration: dur }}>
						<button class="tick on" aria-label="Mark “{t.text}” as not done" title="Undo" onclick={() => call('toggle', { id: t.id })}><Check size={12} strokeWidth={3.2} /></button>
						<span class="text">{t.text}</span>
						<span class="chip">{bucketLabel(t.bucket)}</span>
						<time datetime={t.done_at} title={t.done_at}>{ago(t.done_at)}</time>
					</li>
				{/each}
			</ul>
			{#if done.length > 8}
				<button class="ghost more" onclick={() => (showAllDone = !showAllDone)}>{showAllDone ? 'Show fewer' : `Show all ${done.length}`}</button>
			{/if}
		{:else}
			<Empty icon={CircleCheckBig} title="Nothing completed yet" text="Ticked-off tasks land here." />
		{/if}
	</Card>
</Page>

{#snippet clearBtn()}
	<button class="ghost clear" onclick={() => confirm(`Clear all ${done.length} completed tasks?`) && call('clearDone')}>Clear</button>
{/snippet}

<style>
	.newlist { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }

	/* hero: list name + quick add | stats */
	.hero { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 32px; align-items: end; }
	.listname { display: flex; align-items: center; gap: 4px; margin-bottom: 14px; min-height: 36px; }
	.listname h2 { margin: 0 6px 0 0; font-size: var(--fs-xl); font-weight: 650; letter-spacing: -0.015em; }
	.listname form { flex: 1; }
	.rename { font-size: var(--fs-xl); font-weight: 650; width: 100%; max-width: 420px; background: var(--surface); }
	.sm { width: 30px; min-height: 30px; color: var(--faint); }
	.sm:hover { color: var(--text); }

	.quick {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 6px 8px 6px 16px;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		border-radius: 12px;
		color: var(--faint);
		transition: border-color 0.15s, box-shadow 0.15s;
	}
	.quick:focus-within { border-color: var(--tint); box-shadow: 0 0 0 4px var(--tint-soft); color: var(--tint); }
	.quick input { flex: 1; min-width: 0; border: 0; background: transparent; font-size: var(--fs-lg); min-height: 44px; padding: 0; outline: none; }
	.buckets { display: flex; gap: 2px; padding: 3px; background: var(--surface-2); border-radius: 9px; }
	.buckets button {
		display: inline-flex; align-items: center; gap: 6px;
		border: 0; background: transparent; color: var(--muted);
		min-height: 30px; padding: 0 10px; border-radius: 7px; font-size: var(--fs-sm); font-weight: 500;
	}
	.buckets button:hover { color: var(--text); }
	.buckets button.sel { background: var(--surface); color: var(--tint); box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / 0.15); }
	.enter { display: inline-grid; place-items: center; padding: 3px 5px; }

	.stats { display: flex; gap: 0; }
	.stats div { display: grid; padding: 0 22px; border-left: 1px solid var(--line); }
	.stats div:first-child { border-left: 0; }
	.n { font-size: var(--fs-3xl); font-weight: 700; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
	.n.good { color: var(--good); }
	.l { margin-top: 6px; font-size: var(--fs-sm); color: var(--muted); white-space: nowrap; }

	/* board */
	.phone-tabs { display: none; }
	.board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; align-items: start; }
	.col {
		display: grid;
		gap: 10px;
		padding: 16px;
		min-height: 280px;
		align-content: start;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		transition: border-color 0.15s, background 0.15s;
	}
	.col.over { border-color: var(--tint); background: color-mix(in srgb, var(--tint-soft) 50%, var(--surface)); }
	.col header { display: flex; align-items: center; gap: 10px; padding: 2px 4px 6px; }
	.col .ic { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; color: var(--tint); background: var(--tint-soft); }
	.col h3 { margin: 0; flex: 1; font-size: var(--fs-lg); font-weight: 650; }
	.count {
		min-width: 24px; padding: 0 8px; box-sizing: border-box; text-align: center;
		border-radius: 99px; line-height: 24px; font-size: var(--fs-xs); font-weight: 600;
		background: var(--surface-2); color: var(--muted); font-variant-numeric: tabular-nums;
	}

	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
	.task {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 12px 8px 12px 14px;
		background: var(--surface-2);
		border: 1px solid transparent;
		border-radius: 10px;
		cursor: grab;
		transition: border-color 0.15s, opacity 0.2s, transform 0.15s;
	}
	.task:hover { border-color: var(--line-strong); }
	.task.dragging { opacity: 0.4; }
	.task.going .text { color: var(--faint); text-decoration: line-through; }
	.text { flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.45; padding-top: 1px; }

	.tick {
		flex: none;
		display: grid; place-items: center;
		width: 20px; height: 20px; min-height: 0; padding: 0; margin-top: 1px;
		border-radius: 50%;
		border: 1.5px solid var(--line-strong);
		background: transparent;
		color: transparent;
		transition: background 0.15s, border-color 0.15s, color 0.15s;
	}
	.tick:hover { border-color: var(--tint); color: var(--tint); }
	.tick.on { background: var(--tint); border-color: var(--tint); color: var(--on-accent); animation: pop 0.25s ease-out; }
	@keyframes pop { 50% { transform: scale(1.2); } }

	.x { flex: none; width: 26px; min-height: 26px; color: var(--faint); opacity: 0; }
	.task:hover .x, .x:focus-visible { opacity: 1; }
	@media (hover: none) { .x { opacity: 1; } }

	.empty {
		padding: 28px 12px;
		text-align: center;
		color: var(--faint);
		font-size: var(--fs-sm);
		border: 1.5px dashed var(--line);
		border-radius: 10px;
	}
	.coladd { display: flex; align-items: center; gap: 10px; padding: 0 10px 0 14px; border-radius: 10px; color: var(--faint); }
	.coladd:hover { background: var(--surface-2); }
	.coladd:focus-within { background: var(--surface-2); color: var(--tint); }
	.coladd input { flex: 1; border: 0; background: transparent; outline: none; min-height: 40px; padding: 0; }
	.coladd input::placeholder { color: var(--faint); }

	/* completed log */
	.done { gap: 0; }
	.done li { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-top: 1px solid var(--line); }
	.done li:first-child { border-top: 0; }
	.done .text { color: var(--muted); padding: 0; }
	.done .tick { margin: 0; animation: none; }
	.done .tick:hover { background: transparent; color: var(--tint); }
	.chip { font-size: var(--fs-xs); color: var(--muted); background: var(--surface-2); padding: 2px 8px; border-radius: 6px; white-space: nowrap; }
	time { font-size: var(--fs-sm); color: var(--faint); min-width: 72px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.more { margin-top: 8px; color: var(--muted); font-size: var(--fs-sm); }
	.clear { color: var(--muted); font-size: var(--fs-sm); min-height: 30px; }

	@media (max-width: 1000px) {
		.hero { grid-template-columns: minmax(0, 1fr); gap: 20px; }
		.stats div:first-child { padding-left: 0; }
	}
	@media (max-width: 700px) {
		.quick { flex-wrap: wrap; padding: 6px 6px 6px 14px; }
		.quick input { min-width: calc(100% - 40px); }
		.buckets { flex: 1; }
		.buckets button { flex: 1; justify-content: center; min-height: 36px; }
		.enter { display: none; }
		.stats div { padding: 0 14px; flex: 1; }
		.n { font-size: var(--fs-2xl); }
		.phone-tabs { display: block; }
		.phone-tabs :global(.seg) { display: flex; }
		.phone-tabs :global(.seg button) { flex: 1; min-height: 38px; }
		.board { grid-template-columns: minmax(0, 1fr); }
		.col { min-height: 0; }
		.col.off { display: none; }
		.task { padding: 14px 8px 14px 14px; }
		.chip { display: none; }
	}
</style>
