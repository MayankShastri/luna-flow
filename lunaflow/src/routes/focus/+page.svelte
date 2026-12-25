<script>
	import { Sun, CalendarDays, Flame, ChartColumn, Tag, History, X, Timer } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Stat from '$lib/ui/Stat.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import WeekChart from '$lib/charts/WeekChart.svelte';
	import TimerWidget from '$lib/widgets/timer/Widget.svelte';
	import { fmtDate, fmtMins, fmtHours } from '$lib/charts/format.js';
	import { api } from '$lib/api.js';
	import { sectionFor } from '$lib/nav.js';

	const s = /** @type {any} */ (sectionFor('/focus'));
	let { data } = $props();
	let st = $derived(data.stats);

	let delta = $derived.by(() => {
		if (!st.lastWeek) return st.week ? 'First focus this week vs last' : 'Nothing yet this week';
		const d = st.week - st.lastWeek;
		return `${d >= 0 ? '+' : '−'}${fmtMins(Math.abs(d))} vs last week so far`;
	});

	let points = $derived(
		data.weeks.map((w) => ({ label: fmtDate(w.week), tip: `Week of ${fmtDate(w.week, { day: 'numeric', month: 'long' })}`, value: w.mins / 60 }))
	);
	let labelMax = $derived(Math.max(1, ...data.labels.map((l) => l.mins)));

	// Session log grouped by local day, newest first.
	let groups = $derived.by(() => {
		/** @type {{day:string, mins:number, items:any[]}[]} */
		const out = [];
		for (const x of data.log) {
			let g = out.at(-1);
			if (g?.day !== x.day) out.push((g = { day: x.day, mins: 0, items: [] }));
			g.mins += x.mins;
			g.items.push(x);
		}
		return out;
	});

	/** @param {string} day */
	function dayName(day) {
		const n = Math.round((Date.parse(data.today) - Date.parse(day)) / 864e5);
		return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : fmtDate(day, { weekday: 'long', day: 'numeric', month: 'short' });
	}
	const clock = (/** @type {string} */ iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
</script>

<Page title={s.label} subtitle="Deep work, one session at a time." icon={s.icon} hue={s.hue}>
	<Card hero>
		<TimerWidget widget={data.timer} size="full" call={(/** @type {string} */ op, /** @type {any} */ args) => api({ id: data.timer.id, op, args })} />
	</Card>

	<div class="stats">
		<Stat label="Today" icon={Sun} value={fmtMins(st.today)} delta="{st.sessionsToday} {st.sessionsToday === 1 ? 'session' : 'sessions'}" />
		<Stat label="This week" icon={CalendarDays} value={fmtMins(st.week)} {delta} tone={st.week >= st.lastWeek ? 'good' : 'muted'} />
		<Stat label="Streak" icon={Flame} value={st.current} unit={st.current === 1 ? 'day' : 'days'} delta="Longest {st.longest} days" />
		<Stat label="Last 30 days" icon={Timer} value={fmtHours(st.month / 60)} delta="≈ {fmtMins(st.month / 30)} a day" />
	</div>

	<div class="row">
		<Card title="Focus hours per week" icon={ChartColumn}>
			<p class="sub">Last 12 weeks · this week so far on the right</p>
			<div class="tint">
				<WeekChart {points} name="Focus hours per week, last 12 weeks" format={fmtHours} height={300} />
			</div>
		</Card>

		<Card title="Time by label" icon={Tag}>
			<p class="sub">Last 30 days</p>
			{#if data.labels.length}
				<ul class="bars">
					{#each data.labels.slice(0, 8) as l (l.label)}
						<li title="{l.label}: {fmtMins(l.mins)} over {l.n} {l.n === 1 ? 'session' : 'sessions'}">
							<div class="bar-head">
								<span class="name">{l.label}</span>
								<span class="val">{fmtMins(l.mins)} <span class="pct">{Math.round((l.mins / st.month) * 100)}%</span></span>
							</div>
							<div class="track"><div class="fill" style:width="{(l.mins / labelMax) * 100}%"></div></div>
						</li>
					{/each}
				</ul>
				{#if data.labels.length > 8}<p class="sub more">+ {data.labels.length - 8} more labels</p>{/if}
			{:else}
				<Empty icon={Tag} title="No sessions yet" text="Give each session a label and see where your time goes." />
			{/if}
		</Card>
	</div>

	<Card title="Session log" icon={History}>
		{#snippet action()}<span class="faint small">Last 14 days</span>{/snippet}
		{#if groups.length}
			<div class="log">
				{#each groups as g (g.day)}
					<section class="day">
						<header>
							<h3>{dayName(g.day)}</h3>
							<span class="total">{fmtMins(g.mins)}</span>
						</header>
						<ul>
							{#each g.items as x (x.id)}
								<li>
									<span class="dot" class:pomo={x.mode === 'structured'} title={x.mode === 'structured' ? 'Pomodoro' : 'Stopwatch'}></span>
									<span class="lbl">{x.label || 'Untitled'}</span>
									<span class="when">{clock(x.start)} – {clock(x.end)}</span>
									<span class="dur">{fmtMins(x.mins)}</span>
									<button
										class="ghost icon del"
										aria-label="Delete session {x.label || 'Untitled'} at {clock(x.start)}"
										onclick={() => api({ id: x.widget_id, op: 'remove', args: { id: x.id } })}><X size={15} /></button
									>
								</li>
							{/each}
						</ul>
					</section>
				{/each}
			</div>
			<p class="legend"><span class="dot pomo"></span> Pomodoro <span class="dot"></span> Stopwatch</p>
		{:else}
			<Empty icon={History} title="No sessions in the last two weeks" text="Start the timer above — finished sessions land here." />
		{/if}
	</Card>
</Page>

<style>
	.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
	.row { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 24px; align-items: start; }
	.sub { margin: -8px 0 16px; color: var(--muted); font-size: var(--fs-sm); }
	.sub.more { margin: 12px 0 0; }
	.small { font-size: var(--fs-sm); }
	.tint { --accent: var(--tint); --accent-strong: hsl(var(--hue) 80% 74%); }

	.bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
	.bar-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px; font-size: var(--fs-sm); }
	.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
	.val { font-variant-numeric: tabular-nums; white-space: nowrap; }
	.pct { color: var(--faint); margin-left: 4px; }
	.track { height: 8px; border-radius: 4px; background: var(--surface-2); overflow: hidden; }
	.fill { height: 100%; border-radius: 4px; background: var(--tint); transition: width 0.3s ease; }
	li:hover .fill { background: hsl(var(--hue) 80% 72%); }

	.log { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 20px 32px; }
	.day header { display: flex; align-items: baseline; justify-content: space-between; padding-bottom: 8px; margin-bottom: 4px; border-bottom: 1px solid var(--line); }
	h3 { margin: 0; font-size: var(--fs-base); font-weight: 600; }
	.total { font-variant-numeric: tabular-nums; color: var(--muted); font-size: var(--fs-sm); }
	.day ul { list-style: none; margin: 0; padding: 0; }
	.day li { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 0 4px 0 8px; margin: 0 -8px; border-radius: 8px; }
	.day li:hover { background: var(--surface-2); }
	.dot { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--info); display: inline-block; }
	.dot.pomo { background: var(--tint); }
	.lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.when { color: var(--faint); font-size: var(--fs-xs); white-space: nowrap; font-variant-numeric: tabular-nums; }
	.dur { min-width: 3.6em; text-align: right; font-variant-numeric: tabular-nums; font-weight: 500; white-space: nowrap; }
	.del { width: 30px; min-height: 30px; color: var(--muted); opacity: 0; }
	.day li:hover .del, .del:focus-visible { opacity: 1; }
	.legend { display: flex; align-items: center; gap: 8px; margin: 18px 0 0; font-size: var(--fs-xs); color: var(--muted); }
	.legend .dot:last-of-type { margin-left: 10px; }

	@media (hover: none) { .del { opacity: 0.6; } }
	@media (max-width: 1000px) {
		.stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.row { grid-template-columns: minmax(0, 1fr); }
	}
	@media (max-width: 700px) {
		.stats { gap: 12px; }
		.log { grid-template-columns: minmax(0, 1fr); }
		.when { display: none; }
	}
</style>
