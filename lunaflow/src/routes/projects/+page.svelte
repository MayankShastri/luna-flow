<script>
	import { Plus, AlarmClock, CalendarDays } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Tabs from '$lib/ui/Tabs.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import TrackerSection from '$lib/projects/TrackerSection.svelte';
	import { due, daysUntil } from '$lib/projects/due.js';
	import { sectionFor } from '$lib/nav.js';
	import { api } from '$lib/api.js';

	let { data } = $props();
	const s = /** @type {any} */ (sectionFor('/projects'));

	/** @type {'board' | 'table'} */
	let view = $state('board');
	$effect(() => {
		try {
			const v = localStorage.getItem('projects.view');
			if (v === 'table' || v === 'board') view = v;
		} catch {}
	});
	const setView = (/** @type {'board' | 'table'} */ v) => {
		view = v;
		try {
			localStorage.setItem('projects.view', v);
		} catch {}
	};

	/** @type {any[]} */
	let all = $derived(data.trackers.flatMap((/** @type {any} */ t) => t.data.map((/** @type {any} */ r) => ({ ...r, tracker: t.title }))));
	let done = $derived(all.filter((r) => r.status === 'done').length);
	let counted = $derived(all.filter((r) => r.status !== 'dropped').length);
	let inProgress = $derived(all.filter((r) => r.status === 'in_progress').length);
	let openItems = $derived(all.filter((r) => r.status === 'not_started' || r.status === 'in_progress'));
	let overdue = $derived(openItems.filter((r) => r.due && daysUntil(r.due) < 0).length);
	let dueSoon = $derived(openItems.filter((r) => r.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6));
	let pct = $derived(counted ? Math.round((done / counted) * 100) : 0);

	const newTracker = () => api({ op: 'create', args: { type: 'tracker', title: 'New tracker' } });

	/** @param {any} t */
	async function remove(t) {
		if (!confirm(`Delete “${t.title}” and its ${t.data.length} items? This can't be undone.`)) return;
		await api({ op: 'remove', args: { id: t.id } });
		// a tracker placed on a board is only taken off the board by the first remove
		if (data.trackers.some((/** @type {any} */ x) => x.id === t.id)) await api({ op: 'remove', args: { id: t.id } });
	}
</script>

{#snippet actions()}
	<Tabs label="View" options={[['board', 'Board'], ['table', 'Table']]} bind:value={() => view, setView} />
	<button class="primary new" onclick={newTracker}><Plus size={16} /> New tracker</button>
{/snippet}

<Page title={s.label} subtitle="Courses, uni projects and everything with a status." icon={s.icon} hue={s.hue} wide {actions}>
	<div class="top">
		<Card hero>
			<div class="overview">
				<div class="big">
					<span class="n">{done}<span class="of">/{counted}</span></span>
					<span class="l">done across {data.trackers.length} {data.trackers.length === 1 ? 'tracker' : 'trackers'}</span>
				</div>
				<div class="bar" role="progressbar" aria-label="Overall progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style:width="{pct}%"></span></div>
				<div class="minis">
					<div><span class="mn info">{inProgress}</span><span class="ml">In progress</span></div>
					<div><span class="mn">{openItems.length - inProgress}</span><span class="ml">Not started</span></div>
					<div><span class="mn" class:bad={overdue}>{overdue}</span><span class="ml">Overdue</span></div>
					<div><span class="mn">{pct}%</span><span class="ml">Complete</span></div>
				</div>
			</div>
		</Card>

		<Card title="Due soon" icon={AlarmClock}>
			{#if dueSoon.length}
				<ul class="soon">
					{#each dueSoon as r (r.id)}
						{@const d = due(r)}
						<li>
							<span class="pdot p-{r.priority}" title="{r.priority} priority"></span>
							<span class="what"><span class="nm">{r.name}</span><span class="tr">{r.tracker}</span></span>
							<span class="due {d.cls}"><CalendarDays size={12} /> {d.label}</span>
						</li>
					{/each}
				</ul>
			{:else}
				<Empty icon={AlarmClock} title="Nothing due" text="Items with a due date show up here." />
			{/if}
		</Card>
	</div>

	{#each data.trackers as t (t.id)}
		<TrackerSection tracker={t} {view} ondelete={() => remove(t)} />
	{/each}
</Page>

<style>
	.new { display: inline-flex; align-items: center; gap: 6px; }
	.top { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 24px; align-items: stretch; }

	.overview { display: grid; gap: 18px; height: 100%; align-content: space-between; }
	.big { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
	.n { font-size: var(--fs-3xl); font-weight: 700; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
	.of { color: var(--faint); font-weight: 600; }
	.l { color: var(--muted); }
	.bar { height: 10px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
	.bar span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--tint), var(--good)); transition: width 0.4s ease; }
	.minis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
	.minis div { display: grid; gap: 2px; padding-left: 16px; border-left: 1px solid var(--line); }
	.minis div:first-child { padding-left: 0; border-left: 0; }
	.mn { font-size: var(--fs-xl); font-weight: 700; font-variant-numeric: tabular-nums; }
	.mn.info { color: var(--info); }
	.mn.bad { color: var(--bad); }
	.ml { font-size: var(--fs-sm); color: var(--muted); }

	.soon { list-style: none; margin: 0; padding: 0; display: grid; }
	.soon li { display: flex; align-items: center; gap: 12px; padding: 9px 0; border-top: 1px solid var(--line); }
	.soon li:first-child { border-top: 0; padding-top: 0; }
	.pdot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
	.p-high { color: var(--bad); }
	.p-medium { color: var(--warn); }
	.p-low { color: var(--faint); }
	.what { flex: 1; min-width: 0; display: grid; }
	.nm { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.tr { font-size: var(--fs-xs); color: var(--faint); }
	.due { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; font-size: var(--fs-xs); font-weight: 500; color: var(--muted); background: var(--surface-2); white-space: nowrap; }
	.due.bad { color: var(--bad); background: color-mix(in srgb, var(--bad) 13%, transparent); }
	.due.warn { color: var(--warn); background: color-mix(in srgb, var(--warn) 12%, transparent); }

	@media (max-width: 1000px) {
		.top { grid-template-columns: minmax(0, 1fr); }
	}
	@media (max-width: 700px) {
		.minis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 0; }
		.minis div:nth-child(3) { padding-left: 0; border-left: 0; }
		.n { font-size: var(--fs-2xl); }
	}
</style>
