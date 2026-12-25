<script>
	import { Check, TriangleAlert, Circle, ChevronRight, GraduationCap } from '@lucide/svelte';

	let { widget } = $props();
	let d = $derived(widget.data);

	const DAY = 864e5;
	/** @param {number} ms */
	const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
	/** @param {string} date */
	function ago(date) {
		const n = Math.round((Date.parse(d.today) - Date.parse(date)) / DAY);
		if (n <= 0) return 'today';
		if (n === 1) return 'yesterday';
		if (n < 14) return `${n}d ago`;
		if (n < 60) return `${Math.floor(n / 7)}w ago`;
		return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	}

	// 12 week-columns × 7 weekday-rows (Mon on top), last cell = today.
	let cells = $derived.by(() => {
		if (!d) return [];
		const end = Date.parse(d.today);
		const dow = (new Date(end).getUTCDay() + 6) % 7;
		const count = 77 + dow + 1;
		const days = Array.from({ length: count }, (_, i) => {
			const date = iso(end - (count - 1 - i) * DAY);
			return { date, n: d.activity?.[date] ?? 0 };
		});
		const max = Math.max(1, ...days.map((x) => x.n));
		return days.map((x) => ({ ...x, lvl: x.n ? Math.min(4, Math.ceil((x.n / max) * 4)) : 0 }));
	});

	let streak = $derived.by(() => {
		if (!d?.activity) return 0;
		let t = Date.parse(d.today);
		if (!d.activity[iso(t)]) t -= DAY; // today not studied yet doesn't break the streak
		let n = 0;
		while (d.activity[iso(t)]) (n++, (t -= DAY));
		return n;
	});
</script>

{#if !d}
	<div class="empty">
		<span class="badge"><GraduationCap size={22} /></span>
		<p>Start a Pi Learn session — progress shows up here.</p>
	</div>
{:else}
	<div class="stats">
		<div><b>{d.confirmed}</b><span>concepts</span></div>
		<div><b>{d.topics.length}</b><span>topics</span></div>
		<div><b>{streak}</b><span>day streak</span></div>
	</div>

	<div class="activity">
		<div class="grid" role="img" aria-label="Study activity, last 12 weeks: {d.days} days studied in total">
			{#each cells as c (c.date)}
				<span class="l{c.lvl}" title="{c.date}: {c.n ? `${c.n} check${c.n > 1 ? 's' : ''}` : 'no study'}"></span>
			{/each}
		</div>
		<div class="legend faint">
			<span>12 weeks · {d.days} days studied</span>
			<span class="scale" aria-hidden="true">less {#each [0, 1, 2, 3, 4] as l}<i class="l{l}"></i>{/each} more</span>
		</div>
	</div>

	<ul class="topics">
		{#each d.topics as t (t.topic)}
			{@const pct = t.nodes.length ? (t.confirmed / t.nodes.length) * 100 : 0}
			<li>
				<details>
					<summary>
						<span class="chev"><ChevronRight size={15} /></span>
						<span class="info">
							<span class="row">
								<span class="name">{t.topic}</span>
								<span class="count">{t.confirmed}<span class="faint">/{t.nodes.length}</span></span>
							</span>
							<span class="bar" role="progressbar" aria-label="{t.topic} progress" aria-valuenow={Math.round(pct)} aria-valuemin="0" aria-valuemax="100">
								<span style:width="{pct}%" class:full={pct === 100}></span>
							</span>
							<span class="last faint">Last studied {ago(t.last)}</span>
						</span>
					</summary>
					<ul class="nodes">
						{#each t.nodes as n (n.name)}
							<li class:ok={n.confirmed}>
								<span class="mark" class:good={n.confirmed} class:warn={!n.confirmed && n.struggled}>
									{#if n.confirmed}<Check size={13} strokeWidth={3} />{:else if n.struggled}<TriangleAlert size={13} />{:else}<Circle size={11} />{/if}
								</span>
								<span class="nname">{n.name}</span>
								{#if n.struggled}<span class="tag" title="Struggled with this at least once">struggled</span>{/if}
							</li>
						{/each}
					</ul>
				</details>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.empty {
		display: grid;
		justify-items: center;
		gap: 8px;
		padding: 18px 8px;
		text-align: center;
		color: var(--muted);
	}
	.empty p {
		margin: 0;
		max-width: 26ch;
	}
	.badge {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent);
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
	}
	.stats div {
		display: grid;
		background: var(--surface-2);
		border-radius: 10px;
		padding: 8px 12px;
		min-width: 0;
	}
	.stats b {
		font: 600 1.6rem/1.15 var(--font-display);
		font-variant-numeric: tabular-nums;
	}
	.stats span {
		font-size: 0.75rem;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.activity {
		margin: 14px 0 6px;
	}
	.grid {
		display: grid;
		grid-template-rows: repeat(7, auto);
		grid-template-columns: repeat(12, minmax(0, 18px));
		justify-content: space-between;
		grid-auto-flow: column;
		gap: 3px;
	}
	.grid span {
		aspect-ratio: 1;
		border-radius: 3px;
	}
	.l0 { background: var(--heat-0); }
	.l1 { background: var(--heat-1); }
	.l2 { background: var(--heat-2); }
	.l3 { background: var(--heat-3); }
	.l4 { background: var(--heat-4); }
	.legend {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: 6px;
		font-size: 0.72rem;
	}
	.scale {
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}
	.scale i {
		width: 9px;
		height: 9px;
		border-radius: 2px;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.topics > li + li {
		border-top: 1px solid var(--line);
	}
	summary {
		display: flex;
		gap: 6px;
		padding: 9px 2px;
		cursor: pointer;
		list-style: none;
		border-radius: 8px;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.chev {
		display: grid;
		place-items: center;
		height: 1.4em;
		color: var(--faint);
		transition: transform 0.15s;
	}
	details[open] .chev {
		transform: rotate(90deg);
	}
	.info {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 5px;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.name {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	summary:hover .name {
		color: var(--accent);
	}
	.count {
		font-variant-numeric: tabular-nums;
		font-size: 0.85rem;
	}
	.bar {
		height: 5px;
		border-radius: 99px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
	}
	.bar .full {
		background: var(--good);
	}
	.last {
		font-size: 0.75rem;
	}

	.nodes {
		display: grid;
		gap: 2px;
		padding: 0 0 10px 23px;
		font-size: 0.88rem;
		color: var(--muted);
	}
	.nodes li {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.nodes .ok {
		color: var(--text);
	}
	.mark {
		display: grid;
		place-items: center;
		width: 18px;
		height: 18px;
		flex: none;
		border-radius: 50%;
		color: var(--faint);
	}
	.mark.good {
		color: var(--good);
		background: color-mix(in srgb, var(--good) 16%, transparent);
	}
	.mark.warn {
		color: var(--warn);
		background: color-mix(in srgb, var(--warn) 16%, transparent);
	}
	.nname {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tag {
		margin-left: auto;
		flex: none;
		font-size: 0.7rem;
		color: var(--warn);
		border: 1px solid color-mix(in srgb, var(--warn) 40%, transparent);
		border-radius: 99px;
		padding: 0 7px;
	}
</style>
