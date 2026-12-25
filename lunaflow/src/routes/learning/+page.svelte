<script>
	import { BookOpen, ChartColumn, TriangleAlert, FileText, Check, ChevronDown, Sparkles, Terminal, ListChecks } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import WeekChart from '$lib/charts/WeekChart.svelte';
	import StudyHeatmap from '$lib/learning/StudyHeatmap.svelte';
	import NotesWidget from '$lib/widgets/notes/Widget.svelte';
	import { fmtDate } from '$lib/charts/format.js';
	import { sectionFor } from '$lib/nav.js';

	const s = /** @type {any} */ (sectionFor('/learning'));
	let { data } = $props();
	let L = $derived(data.learning.data);

	const add = (/** @type {string} */ ymd, /** @type {number} */ n) => new Date(Date.parse(ymd) + n * 864e5).toISOString().slice(0, 10);
	// server buckets are rolling 7-day windows ending today, oldest first
	let points = $derived(
		(L?.weeks ?? []).map((/** @type {number} */ v, /** @type {number} */ i, /** @type {number[]} */ a) => {
			const from = add(data.today, -7 * (a.length - 1 - i) - 6);
			return { label: fmtDate(from), tip: `${fmtDate(from)} – ${fmtDate(add(from, 6))}`, value: v };
		})
	);
	let thisWeek = $derived(L?.weeks.at(-1) ?? 0);
	let open = $state(/** @type {string | null} */ (null));

	/** @param {string} day */
	function ago(day) {
		const n = Math.round((Date.parse(data.today) - Date.parse(day)) / 864e5);
		return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? `${n} days ago` : fmtDate(day);
	}
</script>

<Page title={s.label} subtitle="What Pi Learn has helped you actually understand." icon={s.icon} hue={s.hue}>
	{#if L}
		<Card hero>
			<div class="hero">
				<div class="summary">
					<p class="eyebrow">Concepts confirmed</p>
					<p class="big">{L.confirmed}</p>
					<p class="muted lead">
						{thisWeek ? `${thisWeek} checks passed this week · ` : ''}last studied {ago(L.topics[0]?.last ?? data.today)}
					</p>
					<dl class="kpis">
						<div><dt>Topics</dt><dd>{L.topics.length}</dd></div>
						<div><dt>Study streak</dt><dd>{L.streak.current}<small>{L.streak.current === 1 ? 'day' : 'days'}</small></dd></div>
						<div><dt>Study days</dt><dd>{L.days}</dd></div>
					</dl>
				</div>
				<div class="heat">
					<StudyHeatmap byDay={L.byDay} today={data.today} />
				</div>
			</div>
		</Card>

		<section class="block" aria-labelledby="topics-h">
			<h2 id="topics-h" class="section"><BookOpen size={16} /> Topics</h2>
			<div class="topics">
				{#each L.topics as t (t.topic)}
					{@const pct = Math.round((t.confirmed / t.nodes.length) * 100)}
					{@const weak = t.nodes.filter((/** @type {any} */ n) => n.struggled && !n.confirmed).length}
					<article class="topic" class:open={open === t.topic}>
						<button class="ghost head" aria-expanded={open === t.topic} onclick={() => (open = open === t.topic ? null : t.topic)}>
							<span class="tname">{t.topic}</span>
							<ChevronDown size={18} class="chev" />
						</button>
						<div class="meter" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100" aria-label="{t.topic}: {pct}% of nodes confirmed">
							<div class="fill" style:width="{pct}%"></div>
						</div>
						<p class="tmeta">
							<span><b>{t.confirmed}</b>/{t.nodes.length} confirmed</span>
							{#if weak}<span class="warn"><TriangleAlert size={13} /> {weak} to revisit</span>{/if}
							<span class="faint when">{ago(t.last)}</span>
						</p>
						{#if open === t.topic}
							<ul class="nodes">
								{#each t.nodes as n (n.name)}
									<li class:ok={n.confirmed} class:weak={n.struggled && !n.confirmed}>
										<span class="mark" aria-label={n.confirmed ? 'Confirmed' : 'Struggled'}>
											{#if n.confirmed}<Check size={13} strokeWidth={3} />{:else}<TriangleAlert size={13} />{/if}
										</span>
										<span class="nname">{n.name}</span>
										{#if n.confirmed && n.struggled}<span class="tag">after a struggle</span>{/if}
									</li>
								{/each}
							</ul>
						{/if}
					</article>
				{/each}
			</div>
		</section>

		<Card title="Concepts per week" icon={ChartColumn}>
			<p class="sub">Checks passed · last 12 weeks · a concept confirmed twice counts twice</p>
			<div class="tint">
				<WeekChart {points} integer name="Concepts confirmed per week, last 12 weeks" height={240} />
			</div>
		</Card>

		<div class="row">
			<Card title="Struggled with" icon={TriangleAlert}>
				{@const todo = L.struggled.filter((/** @type {any} */ n) => !n.confirmed)}
				{@const done = L.struggled.filter((/** @type {any} */ n) => n.confirmed)}
				{#if todo.length}
					<ul class="struggled">
						{#each todo as n (n.topic + n.name)}
							<li>
								<span class="mark weak"><TriangleAlert size={13} /></span>
								<div class="sn">
									<span class="nname">{n.name}</span>
									<span class="faint small">{n.topic} · {ago(n.last)}</span>
								</div>
								<span class="state">Revisit</span>
							</li>
						{/each}
					</ul>
				{:else}
					<Empty icon={Sparkles} title="Nothing to revisit" text="Concepts that need a second pass will gather here." />
				{/if}
				{#if done.length}
					<h3 class="since">Mastered after a struggle</h3>
					<ul class="chips">
						{#each done as n (n.topic + n.name)}<li title={n.topic}><Check size={12} strokeWidth={3} /> {n.name}</li>{/each}
					</ul>
				{/if}
			</Card>
			<Card title="Recent Obsidian notes" icon={FileText}>
				<NotesWidget widget={data.notes} />
			</Card>
		</div>
	{:else}
		<Card hero>
			<div class="empty">
				<span class="eic"><s.icon size={28} /></span>
				<h2>Your learning log is empty</h2>
				<p class="muted">Run a Pi Learn session in pi — each concept you confirm shows up here, with topics, streaks and the ideas worth revisiting.</p>
				<ol class="steps">
					<li><span class="n"><Terminal size={16} /></span><div><b>Start pi</b><span class="muted">in the Pi Learn folder and ask it to teach you a topic.</span></div></li>
					<li><span class="n"><ListChecks size={16} /></span><div><b>Answer the checks</b><span class="muted">after each concept — a quick MCQ, chat or code task.</span></div></li>
					<li><span class="n"><Sparkles size={16} /></span><div><b>Watch it grow</b><span class="muted">every result is logged to <code>learning/progress.jsonl</code> and lands here.</span></div></li>
				</ol>
			</div>
		</Card>
		<Card title="Recent Obsidian notes" icon={FileText}>
			<NotesWidget widget={data.notes} />
		</Card>
	{/if}
</Page>

<style>
	.hero { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.4fr); gap: 40px; align-items: center; }
	.eyebrow { margin: 0; font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.08em; color: var(--tint); font-weight: 600; }
	.big { margin: 4px 0 0; font-size: 4.2rem; font-weight: 700; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums; }
	.lead { margin: 10px 0 0; }
	.kpis { display: flex; gap: 32px; margin: 28px 0 0; padding-top: 20px; border-top: 1px solid var(--line); }
	.kpis div { display: grid; gap: 2px; }
	dt { font-size: var(--fs-sm); color: var(--muted); }
	dd { margin: 0; font-size: var(--fs-xl); font-weight: 650; font-variant-numeric: tabular-nums; }
	dd small { font-size: var(--fs-sm); color: var(--muted); font-weight: 500; margin-left: 3px; }
	.heat { min-width: 0; display: flex; justify-content: flex-end; }

	.block { display: grid; gap: 14px; }
	.section { display: flex; align-items: center; gap: 8px; margin: 8px 0 0; font-size: var(--fs-lg); }
	.section :global(svg) { color: var(--tint); }
	.topics { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; align-items: start; }
	.topic {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		padding: 18px 20px;
		display: grid;
		gap: 12px;
		transition: border-color 0.2s;
	}
	.topic:hover, .topic.open { border-color: var(--line-strong); }
	.head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 0; min-height: 0; text-align: left; }
	.head:hover { background: transparent; }
	.tname { flex: 1; min-width: 0; font-weight: 650; font-size: var(--fs-lg); }
	.head :global(.chev) { color: var(--muted); transition: transform 0.2s; flex: none; }
	.open .head :global(.chev) { transform: rotate(180deg); }
	.meter { height: 8px; background: var(--surface-2); border-radius: 4px; overflow: hidden; }
	.fill { height: 100%; background: var(--tint); border-radius: 4px; }
	.tmeta { display: flex; align-items: center; gap: 12px; margin: 0; font-size: var(--fs-sm); color: var(--muted); flex-wrap: wrap; }
	.tmeta b { color: var(--text); font-weight: 600; }
	.tmeta .when { margin-left: auto; }
	.warn { display: inline-flex; align-items: center; gap: 4px; color: var(--warn); }
	.nodes { list-style: none; margin: 4px 0 0; padding: 12px 0 0; border-top: 1px solid var(--line); display: grid; gap: 4px; }
	.nodes li, .struggled li { display: flex; align-items: center; gap: 10px; min-height: 32px; }
	.mark { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; flex: none; }
	.ok .mark { background: color-mix(in srgb, var(--good) 18%, transparent); color: var(--good); }
	.weak .mark, .mark.weak { background: color-mix(in srgb, var(--warn) 18%, transparent); color: var(--warn); }
	.nname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.tag { margin-left: auto; font-size: var(--fs-xs); color: var(--faint); white-space: nowrap; }

	.sub { margin: -8px 0 16px; color: var(--muted); font-size: var(--fs-sm); }
	.tint { --accent: var(--tint); --accent-strong: hsl(var(--hue) 72% 72%); }
	.row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: start; }
	.struggled { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	.struggled li { min-height: 48px; padding: 6px 0; border-top: 1px solid var(--line); }
	.struggled li:first-child { border-top: 0; }
	.sn { flex: 1; min-width: 0; display: grid; }
	.small { font-size: var(--fs-xs); }
	.state { font-size: var(--fs-xs); font-weight: 600; padding: 3px 10px; border-radius: 999px; white-space: nowrap; background: color-mix(in srgb, var(--warn) 15%, transparent); color: var(--warn); }
	.since { margin: 20px 0 10px; font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.07em; color: var(--faint); font-weight: 600; }
	.chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
	.chips li { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; background: var(--surface-2); font-size: var(--fs-sm); color: var(--muted); }
	.chips :global(svg) { color: var(--good); }

	.empty { display: grid; justify-items: center; text-align: center; padding: 28px 12px 16px; }
	.eic { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 20px; background: var(--tint-soft); color: var(--tint); margin-bottom: 18px; }
	.empty h2 { margin: 0; font-size: var(--fs-xl); }
	.empty > p { margin: 8px 0 0; max-width: 52ch; font-size: var(--fs-lg); }
	.steps { list-style: none; margin: 32px 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; width: 100%; max-width: 860px; text-align: left; }
	.steps li { display: flex; gap: 12px; padding: 16px; border-radius: 12px; background: var(--surface-2); }
	.steps .n { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; background: var(--tint-soft); color: var(--tint); flex: none; }
	.steps div { display: grid; gap: 2px; font-size: var(--fs-sm); }
	.steps b { font-size: var(--fs-base); }
	code { font-size: 0.92em; background: var(--surface-3); padding: 1px 5px; border-radius: 4px; }

	@media (max-width: 1000px) {
		.hero { grid-template-columns: minmax(0, 1fr); gap: 28px; }
		.heat { justify-content: flex-start; }
		.row { grid-template-columns: minmax(0, 1fr); }
	}
	@media (max-width: 700px) {
		.big { font-size: 3.2rem; }
		.kpis { gap: 20px; }
		.steps { grid-template-columns: minmax(0, 1fr); }
	}
</style>
