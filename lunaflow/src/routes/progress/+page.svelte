<script>
	import { untrack } from 'svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import Tabs from '$lib/ui/Tabs.svelte';
	import Ring from '$lib/charts/Ring.svelte';
	import Heatmap from '$lib/charts/Heatmap.svelte';
	import WeekChart from '$lib/charts/WeekChart.svelte';
	import { fmtDate, fmtHours } from '$lib/charts/format.js';
	import { sectionFor } from '$lib/nav.js';
	import { Activity, CalendarRange, CalendarCheck, Timer, Flame, ListChecks, GraduationCap, TriangleAlert, Settings } from '@lucide/svelte';

	let { data } = $props();
	const s = /** @type {any} */ (sectionFor('/progress'));

	/** @typedef {{week:string, days:number, habits:number, habitSlots:number, tasks:number, focus:number, concepts:number, attended:number, missed:number}} Week */

	let sem = $derived(data.sem);
	let started = $derived(!!sem && sem.status !== 'upcoming');
	let thisMon = $derived(data.recent.at(-1)?.week ?? '');
	/** Semester weeks up to this one — the charts don't plot the empty future. */
	let semSoFar = $derived(data.semWeeks.filter((/** @type {Week} */ w) => w.week <= thisMon));

	// Default to the semester once it has at least two weeks to compare.
	let range = $state(/** @type {'sem' | '12'} */ (untrack(() => (data.sem && data.sem.status !== 'upcoming' && data.sem.week >= 2 ? 'sem' : '12'))));
	/** @type {Week[]} */
	let weeks = $derived(range === 'sem' && started ? semSoFar : data.recent);

	/** Sunday of the week starting `mon`, formatted. @param {string} mon */
	const sunday = (mon) => {
		const d = new Date(mon + 'T12:00:00');
		d.setDate(d.getDate() + 6);
		return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	};
	const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((a / b) * 100) : 0);
	const sum = (/** @type {Week[]} */ ws, /** @type {(w: Week) => number} */ f) => ws.reduce((n, w) => n + f(w), 0);

	const CHARTS = [
		{ key: 'focus', title: 'Focus hours', icon: Timer, kind: 'bar', value: (/** @type {Week} */ w) => w.focus / 60, format: fmtHours, integer: false, max: undefined, total: (/** @type {Week[]} */ ws) => fmtHours(sum(ws, (w) => w.focus) / 60), unit: 'total', empty: 'Start the focus timer to see hours here.' },
		{ key: 'habits', title: 'Habit completion', icon: Flame, kind: 'area', value: (/** @type {Week} */ w) => pct(w.habits, w.habitSlots), format: (/** @type {number} */ v) => `${v}%`, integer: true, max: 100, total: (/** @type {Week[]} */ ws) => `${pct(sum(ws, (w) => w.habits), sum(ws, (w) => w.habitSlots))}%`, unit: 'overall', empty: 'Tick off habits to see your weekly rate.' },
		{ key: 'tasks', title: 'Tasks done', icon: ListChecks, kind: 'bar', value: (/** @type {Week} */ w) => w.tasks, format: String, integer: true, max: undefined, total: (/** @type {Week[]} */ ws) => String(sum(ws, (w) => w.tasks)), unit: 'completed', empty: 'Completed tasks will stack up here.' },
		{ key: 'concepts', title: 'Concepts learned', icon: GraduationCap, kind: 'bar', value: (/** @type {Week} */ w) => w.concepts, format: String, integer: true, max: undefined, total: (/** @type {Week[]} */ ws) => String(sum(ws, (w) => w.concepts)), unit: 'confirmed', empty: 'Concepts confirmed in Pi Learn show up here.' }
	];

	/** @param {Week} w @param {number} i */
	const weekNo = (w, i) => (range === 'sem' && started ? i + 1 : 0);
	let points = $derived(
		Object.fromEntries(
			CHARTS.map((c) => [
				c.key,
				weeks.map((w, i) => ({
					label: weekNo(w, i) ? `W${weekNo(w, i)}` : fmtDate(w.week),
					tip: w.week === thisMon ? 'This week so far' : weekNo(w, i) ? `Week ${weekNo(w, i)} · ${fmtDate(w.week)}` : `Week of ${fmtDate(w.week)}`,
					value: c.value(w)
				}))
			])
		)
	);

	// Timeline: week labels every k weeks so they never crowd.
	let every = $derived(sem ? Math.max(1, Math.ceil(sem.weeks / 10)) : 1);

	// Chapters table.
	let totals = $derived(
		/** @type {Week} */ (
			['days', 'habits', 'habitSlots', 'tasks', 'focus', 'concepts', 'attended', 'missed'].reduce(
				(o, k) => ({ ...o, [k]: sum(data.semWeeks, (/** @type {any} */ w) => w[k]) }),
				{ week: '' }
			)
		)
	);
	let maxFocus = $derived(Math.max(1, ...data.semWeeks.map((/** @type {Week} */ w) => w.focus)));
</script>

<Page title={s.label} subtitle="How the semester is going, week by week." icon={s.icon} hue={s.hue}>
	<!-- Hero: semester -->
	<Card hero>
		{#if sem}
			<div class="hero">
				<Ring pct={sem.pct} size={148} stroke={12} label="{sem.pct}% of the semester elapsed">
					<span class="ring-pct">{sem.pct}<small>%</small></span>
					<span class="ring-sub">elapsed</span>
				</Ring>
				<div class="hero-text">
					<p class="eyebrow">{sem.name}</p>
					<h2 class="big">
						{#if sem.status === 'upcoming'}Starts in {sem.startsIn} {sem.startsIn === 1 ? 'day' : 'days'}
						{:else if sem.status === 'done'}Finished
						{:else}Week {sem.week} <span class="of">of {sem.weeks}</span>{/if}
					</h2>
					<p class="range">{fmtDate(sem.start, { weekday: 'short', day: 'numeric', month: 'short' })} – {fmtDate(sem.end, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
					<div class="chips">
						<span class="chip"><b>{sem.elapsed}</b> days in</span>
						<span class="chip"><b>{sem.daysLeft}</b> {sem.daysLeft === 1 ? 'day' : 'days'} left</span>
						<span class="chip"><b>{sem.weeks}</b> weeks</span>
					</div>
				</div>
			</div>

			<div class="tl" role="img" aria-label="Semester timeline: {sem.weeks} weeks, today in week {sem.week}">
				<div class="track" style:--n={sem.weeks}>
					{#each Array(sem.weeks) as _, i}
						{@const f = Math.min(1, Math.max(0, data.todayPos * sem.weeks - i))}
						<span class="seg" class:now={i + 1 === sem.week && sem.status === 'current'}><i style:width="{f * 100}%"></i></span>
					{/each}
					{#if sem.status === 'current'}
						<span class="today" style:left="{data.todayPos * 100}%"><em>Today</em></span>
					{/if}
				</div>
				<div class="ticks" style:--n={sem.weeks}>
					{#each Array(sem.weeks) as _, i}
						<span class:cur={i + 1 === sem.week}>{i % every === 0 || i + 1 === sem.week ? `W${i + 1}` : ''}</span>
					{/each}
				</div>
			</div>
		{:else}
			<Empty icon={CalendarRange} title="No semester dates yet" text="Set your semester's start and end dates to see where you are, week by week. Everything else below works without them.">
				<a class="btn" href="/settings"><Settings size={15} /> Set dates in Settings</a>
			</Empty>
		{/if}
	</Card>

	<!-- Year heatmap -->
	<Card title="Activity · last 12 months" icon={Activity}>
		<div class="streaks">
			<div><b>{data.year.current}</b><span>day current streak</span></div>
			<div><b>{data.year.longest}</b><span>day longest streak</span></div>
			<div><b>{data.year.active}</b><span>active days</span></div>
		</div>
		<Heatmap {...data.year} head={false} maxCell={24} label="Activity over the last year" />
	</Card>

	<!-- Weekly charts -->
	<section class="block" aria-labelledby="wk">
		<div class="block-head">
			<h2 id="wk">Week by week</h2>
			{#if started}
				<Tabs label="Range" bind:value={range} options={[['sem', 'This semester'], ['12', 'Last 12 weeks']]} />
			{:else}
				<span class="muted small">Last 12 weeks</span>
			{/if}
		</div>
		<div class="grid2">
			{#each CHARTS as c (c.key)}
				{@const ps = points[c.key]}
				<Card title={c.title} icon={c.icon}>
					{#snippet action()}
						<span class="kpi"><b>{c.total(weeks)}</b> {c.unit}</span>
					{/snippet}
					{#if ps.every((/** @type {{value:number}} */ p) => !p.value)}
						<div class="none">{c.empty}</div>
					{:else}
						{#key range}
							<WeekChart points={ps} kind={c.kind === 'area' ? 'area' : 'bar'} format={c.format} integer={c.integer} max={c.max} name="{c.title} per week" height={210} />
						{/key}
					{/if}
				</Card>
			{/each}
		</div>
	</section>

	<!-- Chapters -->
	{#if sem}
		<Card title="Semester chapters" icon={CalendarRange} pad={false}>
			<div class="tscroll">
				<table class="chapters">
					<thead>
						<tr>
							<th scope="col">Week</th>
							<th scope="col">Dates</th>
							<th scope="col" class="n">Focus</th>
							<th scope="col" class="n">Habits</th>
							<th scope="col" class="n">Tasks</th>
							<th scope="col" class="n">Concepts</th>
							<th scope="col" class="n">Classes</th>
						</tr>
					</thead>
					<tbody>
						{#each data.semWeeks as w, i (w.week)}
							{@const future = w.week > thisMon}
							{@const cur = w.week === thisMon}
							{@const held = w.attended + w.missed}
							<tr class:future class:cur aria-current={cur ? 'date' : undefined}>
								<th scope="row"><span class="wk">W{i + 1}</span>{#if cur}<span class="pill">Now</span>{/if}</th>
								<td class="dates">{fmtDate(w.week)} – {sunday(w.week)}</td>
								<td class="n">
									{#if future}–{:else}
										<span class="fbar"><i style:width="{(w.focus / maxFocus) * 100}%"></i></span><span class="fnum">{w.focus ? fmtHours(w.focus / 60) : '0h'}</span>
									{/if}
								</td>
								<td class="n">{future || !w.habitSlots ? '–' : `${pct(w.habits, w.habitSlots)}%`}</td>
								<td class="n">{future ? '–' : w.tasks}</td>
								<td class="n">{future ? '–' : w.concepts}</td>
								<td class="n">{future || !held ? '–' : `${w.attended}/${held}`}</td>
							</tr>
						{/each}
					</tbody>
					<tfoot>
						<tr>
							<th scope="row">Total</th>
							<td class="dates">{sem.status === 'current' ? 'so far' : ''}</td>
							<td class="n">{fmtHours(totals.focus / 60)}</td>
							<td class="n">{totals.habitSlots ? `${pct(totals.habits, totals.habitSlots)}%` : '–'}</td>
							<td class="n">{totals.tasks}</td>
							<td class="n">{totals.concepts}</td>
							<td class="n">{totals.attended + totals.missed ? `${totals.attended}/${totals.attended + totals.missed}` : '–'}</td>
						</tr>
					</tfoot>
				</table>
			</div>
		</Card>
	{/if}

	<!-- Attendance -->
	<Card title="Attendance by subject" icon={CalendarCheck}>
		{#snippet action()}<span class="muted small">{data.attendanceScope} · 75% target</span>{/snippet}
		{#if data.attendance.length}
			<ul class="att">
				{#each data.attendance as a (a.name)}
					{@const low = a.pct < 75}
					<li class:low>
						<span class="subj">{a.name}</span>
						<span class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow={a.pct} aria-label="{a.name} attendance">
							<i style:width="{a.pct}%"></i>
							<span class="line" title="75% target"></span>
						</span>
						<span class="val">
							{#if low}<TriangleAlert size={14} aria-label="Below 75%" />{/if}
							<b>{a.pct}%</b> <span class="muted">{a.attended}/{a.held}</span>
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<Empty icon={CalendarCheck} title="No attendance logged yet" text="Mark classes as attended or missed on the Calendar to track each subject against the 75% line.">
				<a class="btn" href="/calendar">Open Calendar</a>
			</Empty>
		{/if}
	</Card>
</Page>

<style>
	.muted { color: var(--muted); }
	.small { font-size: var(--fs-sm); }
	.btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 600;
		font-size: var(--fs-sm);
		text-decoration: none;
	}
	.btn:hover { background: var(--accent-strong); }

	/* hero */
	.hero { display: flex; align-items: center; gap: 36px; padding: 8px 4px 4px; }
	.ring-pct { display: block; font-size: 2.4rem; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
	.ring-pct small { font-size: 0.5em; color: var(--muted); font-weight: 500; }
	.ring-sub { display: block; font-size: var(--fs-xs); color: var(--muted); margin-top: 2px; }
	.hero-text { display: grid; gap: 4px; min-width: 0; }
	.eyebrow { margin: 0; color: var(--tint); font-weight: 600; font-size: var(--fs-sm); text-transform: uppercase; letter-spacing: 0.08em; }
	.big { margin: 0; font-size: var(--fs-3xl); font-weight: 700; letter-spacing: -0.03em; line-height: 1.1; }
	.of { color: var(--muted); font-weight: 500; font-size: 0.6em; letter-spacing: -0.01em; }
	.range { margin: 2px 0 0; color: var(--muted); }
	.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
	.chip { padding: 5px 12px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line); font-size: var(--fs-sm); color: var(--muted); }
	.chip b { color: var(--text); font-weight: 650; font-variant-numeric: tabular-nums; }

	.tl { margin-top: 32px; }
	.track { position: relative; display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: 3px; padding-top: 22px; }
	.seg { height: 12px; border-radius: 3px; background: var(--surface-3); overflow: hidden; }
	.seg:first-child { border-radius: 6px 3px 3px 6px; }
	.seg:last-child { border-radius: 3px 6px 6px 3px; }
	.seg i { display: block; height: 100%; background: var(--accent); }
	.seg.now { box-shadow: 0 0 0 1.5px var(--accent) inset; }
	.today { position: absolute; top: 0; bottom: -4px; width: 2px; margin-left: -1px; background: var(--text); border-radius: 1px; }
	.today em { position: absolute; top: -2px; left: 50%; transform: translateX(-50%); font-style: normal; font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; background: var(--text); color: var(--bg); padding: 0 6px; border-radius: 4px; line-height: 16px; }
	.ticks { display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: 3px; margin-top: 8px; font-size: var(--fs-xs); color: var(--muted); font-variant-numeric: tabular-nums; }
	.ticks span { white-space: nowrap; }
	.ticks .cur { color: var(--text); font-weight: 600; }

	/* heatmap */
	.streaks { display: flex; flex-wrap: wrap; gap: 12px 44px; margin: -2px 0 20px; }
	.streaks div { display: grid; }
	.streaks b { font-size: var(--fs-2xl); font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }
	.streaks span { color: var(--muted); font-size: var(--fs-sm); }

	/* weekly charts */
	.block { display: grid; gap: 14px; min-width: 0; }
	.block-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
	.block-head h2 { margin: 0; font-size: var(--fs-xl); font-weight: 700; letter-spacing: -0.02em; }
	.grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
	.kpi { font-size: var(--fs-sm); color: var(--muted); }
	.kpi b { font-size: var(--fs-xl); color: var(--text); font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; margin-right: 2px; }
	.none { display: grid; place-items: center; min-height: 210px; text-align: center; color: var(--muted); font-size: var(--fs-sm); border: 1px dashed var(--line-strong); border-radius: var(--radius-sm); padding: 16px; }

	/* chapters */
	.tscroll { overflow-x: auto; padding: 0 8px 12px; }
	.chapters { width: 100%; border-collapse: collapse; font-size: var(--fs-base); font-variant-numeric: tabular-nums; min-width: 640px; }
	.chapters th, .chapters td { padding: 11px 14px; text-align: left; white-space: nowrap; }
	.chapters thead th { font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 600; border-bottom: 1px solid var(--line); }
	.chapters tbody tr { border-bottom: 1px solid var(--line); }
	.chapters tbody tr:last-child { border-bottom: 0; }
	.chapters tbody th { font-weight: 600; }
	.chapters .n { text-align: right; }
	.chapters .dates { color: var(--muted); }
	.chapters tr.future td, .chapters tr.future th { color: var(--faint); }
	.chapters tr.cur { background: var(--accent-soft); }
	.chapters tr.cur th:first-child { box-shadow: 3px 0 0 var(--accent) inset; }
	.pill { margin-left: 8px; padding: 1px 7px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-size: var(--fs-xs); font-weight: 600; }
	.fbar { display: inline-block; vertical-align: middle; width: 56px; height: 6px; margin-right: 10px; border-radius: 3px; background: var(--surface-3); overflow: hidden; }
	.fnum { display: inline-block; min-width: 3.4em; }
	.fbar i { display: block; height: 100%; background: var(--accent); border-radius: 3px; }
	.chapters tfoot th, .chapters tfoot td { border-top: 1px solid var(--line-strong); font-weight: 700; padding-top: 14px; }

	/* attendance */
	.att { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
	.att li { display: grid; grid-template-columns: minmax(120px, 220px) 1fr auto; align-items: center; gap: 20px; }
	.subj { font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.meter { position: relative; height: 10px; border-radius: 5px; background: var(--surface-3); }
	.meter i { display: block; height: 100%; border-radius: 5px; background: var(--good); }
	.low .meter i { background: var(--warn); }
	.line { position: absolute; left: 75%; top: -5px; bottom: -5px; width: 2px; margin-left: -1px; background: var(--text); opacity: 0.55; border-radius: 1px; }
	.val { display: inline-flex; align-items: center; gap: 6px; min-width: 104px; justify-content: flex-end; font-variant-numeric: tabular-nums; }
	.val :global(svg) { color: var(--warn); }

	@media (max-width: 900px) {
		.grid2 { grid-template-columns: minmax(0, 1fr); }
	}
	@media (max-width: 700px) {
		.hero { flex-direction: column; align-items: flex-start; gap: 20px; }
		.big { font-size: var(--fs-2xl); }
		.streaks { gap: 12px 28px; }
		.streaks b { font-size: var(--fs-xl); }
		.att li { grid-template-columns: 1fr auto; gap: 8px 12px; }
		.meter { grid-column: 1 / -1; grid-row: 2; }
		.ticks { font-size: 0.65rem; }
	}
</style>
