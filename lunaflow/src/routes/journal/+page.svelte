<script>
	import { Smile, Sparkles, History, Search, X, Flame, Check, PenLine } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import Tabs from '$lib/ui/Tabs.svelte';
	import Sparkline from '$lib/charts/Sparkline.svelte';
	import MoodCalendar from '$lib/journal/MoodCalendar.svelte';
	import ReflectionsWidget from '$lib/widgets/reflections/Widget.svelte';
	import { MOODS, score, face, word, moodFor } from '$lib/journal/mood.js';
	import { fmtDate } from '$lib/charts/format.js';
	import { api } from '$lib/api.js';
	import { sectionFor } from '$lib/nav.js';

	const s = /** @type {any} */ (sectionFor('/journal'));
	let { data } = $props();

	let j = $derived(data.journal);
	let prompts = $derived(/** @type {string[]} */ (j.config.items ?? []));
	/** @param {string} prompt */
	const entry = (prompt) => j.data.today.find((/** @type {any} */ e) => e.prompt === prompt);
	/** @param {string} prompt @param {Record<string, string>} fields */
	const save = (prompt, fields) => api({ id: j.id, op: 'save', args: { day: data.today, prompt, ...fields } });

	// One mood per day: it lives on whichever of today's entries already has one, else the first prompt.
	let todayMood = $derived(j.data.today.find((/** @type {any} */ e) => e.mood)?.mood ?? null);
	let moodPrompt = $derived(j.data.today.find((/** @type {any} */ e) => e.mood)?.prompt ?? prompts[0]);

	/** @type {Record<string, 'saving' | 'saved' | 'error'>} */
	let status = $state({});
	/** @param {string} prompt @param {string} text */
	async function saveText(prompt, text) {
		status[prompt] = 'saving';
		try {
			await save(prompt, { text });
			status[prompt] = 'saved';
		} catch {
			status[prompt] = 'error';
		}
	}

	// ---- mood over time
	let moods = $derived.by(() => {
		/** @type {Record<string, string>} */
		const out = {};
		for (const e of data.history) if (e.mood && !out[e.day]) out[e.day] = e.mood;
		return out;
	});
	const add = (/** @type {string} */ ymd, /** @type {number} */ n) => new Date(Date.parse(ymd) + n * 864e5).toISOString().slice(0, 10);
	/** Average score over the `n` days ending `end` (0 = no moods). @param {string} end @param {number} n */
	function avg(end, n) {
		const v = Array.from({ length: n }, (_, i) => score(moods[add(end, -i)])).filter(Boolean);
		return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
	}
	let week = $derived(avg(data.today, 7));
	let prev = $derived(avg(add(data.today, -7), 7));
	// weekly averages for the trend line (weeks without a mood are skipped, not drawn as zero)
	let trend = $derived(Array.from({ length: 10 }, (_, i) => avg(add(data.today, -7 * (9 - i)), 7)).filter(Boolean));
	let counts = $derived(MOODS.map((m) => Object.entries(moods).filter(([d, v]) => v === m && d > add(data.today, -30)).length));

	// ---- past entries
	let q = $state('');
	let moodFilter = $state('all');
	let limit = $state(20);
	let days = $derived.by(() => {
		const needle = q.trim().toLowerCase();
		/** @type {{day:string, mood:string|null, items:any[]}[]} */
		const out = [];
		for (const e of data.history) {
			if (e.day === data.today) continue;
			let g = out.at(-1);
			if (g?.day !== e.day) out.push((g = { day: e.day, mood: moods[e.day] ?? null, items: [] }));
			g.items.push(e);
		}
		return out.filter(
			(g) =>
				(moodFilter === 'all' || g.mood === moodFilter) &&
				(!needle || g.items.some((e) => `${e.prompt} ${e.text}`.toLowerCase().includes(needle)))
		);
	});

	/** @param {string} day */
	function dayName(day) {
		const n = Math.round((Date.parse(data.today) - Date.parse(day)) / 864e5);
		return n === 1 ? 'Yesterday' : fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' });
	}
	let greeting = $derived.by(() => {
		const h = new Date().getHours();
		return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
	});
</script>

<Page title={s.label} subtitle="A few honest lines a day." icon={s.icon} hue={s.hue}>
	<div class="top">
		<Card hero>
			<div class="today-head">
				<div>
					<p class="eyebrow">{greeting}</p>
					<h2 class="date">{fmtDate(data.today, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
				</div>
				{#if data.streak.current}
					<span class="streak" title="Longest: {data.streak.longest} days"><Flame size={15} /> {data.streak.current}-day streak</span>
				{/if}
			</div>

			{#if prompts.length}
				<fieldset class="moodpick">
					<legend>How are you feeling?</legend>
					<div class="moods" role="radiogroup" aria-label="Today's mood">
						{#each MOODS as m}
							<button
								class="mood"
								class:sel={todayMood === m}
								role="radio"
								aria-checked={todayMood === m}
								onclick={() => save(moodPrompt, { mood: todayMood === m ? '' : m })}
							>
								<span class="e">{face(m)}</span>
								<span class="w">{word(m)}</span>
							</button>
						{/each}
					</div>
				</fieldset>

				{#each prompts as prompt, i (prompt)}
					{@const e = entry(prompt)}
					<div class="prompt">
						<label for="jp-{i}">{prompt}</label>
						<textarea
							id="jp-{i}"
							rows="4"
							placeholder="Write a few lines…"
							value={e?.text ?? ''}
							oninput={() => (status[prompt] = /** @type {any} */ (undefined))}
							onchange={(ev) => saveText(prompt, ev.currentTarget.value)}
						></textarea>
						<p class="saved" aria-live="polite">
							{#if status[prompt] === 'saving'}Saving…{:else if status[prompt] === 'saved'}<Check size={13} /> Saved{:else if status[prompt] === 'error'}<span class="bad">Couldn't save — try again</span>{:else}<span class="faint">Saves when you click away</span>{/if}
						</p>
					</div>
				{/each}
			{:else}
				<Empty icon={PenLine} title="No prompts yet" text="Add a prompt or two to the Journal widget (Edit mode on a board) to start writing here." />
			{/if}
		</Card>

		<Card title="Mood" icon={Smile}>
			{#snippet action()}<span class="faint small">Last 5 weeks</span>{/snippet}
			<MoodCalendar {moods} today={data.today} />
			<div class="trend">
				{#if week}
					<div class="avg">
						<span class="big">{face(moodFor(week))}</span>
						<div>
							<b>{word(moodFor(week))} week</b>
							<span class="muted small">
								avg {week.toFixed(1)} / 5{#if prev}{' · '}{week > prev + 0.05 ? 'up' : week < prev - 0.05 ? 'down' : 'steady'} from {prev.toFixed(1)}{/if}
							</span>
						</div>
					</div>
				{:else}
					<p class="muted small none">Pick a mood each day to see your trend.</p>
				{/if}
				{#if trend.length > 1}
					<div class="spark tint"><Sparkline values={trend} label="Weekly average mood, last {trend.length} weeks" height={40} /></div>
					<p class="faint small cap">Weekly average · last {trend.length} weeks</p>
				{/if}
			</div>
			<ul class="counts" aria-label="Moods in the last 30 days">
				{#each MOODS as m, i}
					<li class:zero={!counts[i]}><span>{face(m)}</span><b>{counts[i]}</b></li>
				{/each}
			</ul>
		</Card>
	</div>

	<Card title="Reflections" icon={Sparkles}>
		<ReflectionsWidget widget={data.reflections} size="full" call={(/** @type {string} */ op, /** @type {any} */ args) => api({ id: data.reflections.id, op, args })} />
	</Card>

	<Card title="Past entries" icon={History}>
		{#snippet action()}<span class="faint small">{data.history.filter((e) => e.day !== data.today).length} entries</span>{/snippet}
		{#if data.history.some((e) => e.day !== data.today)}
		<div class="filters">
			<label class="search">
				<Search size={15} />
				<input bind:value={q} placeholder="Search entries…" aria-label="Search entries" />
			</label>
			<Tabs label="Filter by mood" bind:value={moodFilter} options={[['all', 'All'], ...MOODS.map((m) => /** @type {[string, string]} */ ([m, face(m)]))]} />
		</div>
		{/if}
		{#if days.length}
			<ol class="timeline">
				{#each days.slice(0, limit) as g (g.day)}
					<li>
						<span class="node s{score(g.mood)}" title={g.mood ? word(g.mood) : 'No mood'}>{face(g.mood)}</span>
						<div class="entry">
							<h3>{dayName(g.day)}{#if g.mood}<span class="faint mw"> · {word(g.mood)}</span>{/if}</h3>
							{#each g.items as e (e.id)}
								<div class="item">
									{#if e.text}
										<p class="q">{e.prompt}</p>
										<p class="text">{e.text}</p>
									{:else}
										<p class="q">Mood only</p>
									{/if}
									<button class="ghost icon del" aria-label="Delete entry from {g.day}: {e.prompt}" onclick={() => api({ id: j.id, op: 'remove', args: { id: e.id } })}><X size={15} /></button>
								</div>
							{/each}
						</div>
					</li>
				{/each}
			</ol>
			{#if days.length > limit}
				<button class="more" onclick={() => (limit += 20)}>Show older entries</button>
			{/if}
		{:else if data.history.some((e) => e.day !== data.today)}
			<Empty icon={Search} title="No matching entries" text="Try another word or mood." />
		{:else}
			<Empty icon={History} title="Your story starts today" text="Past days show up here as a timeline you can search." />
		{/if}
	</Card>
</Page>

<style>
	.top { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 24px; align-items: start; }
	.today-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 24px; }
	.eyebrow { margin: 0; font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.08em; color: var(--tint); font-weight: 600; }
	.date { margin: 4px 0 0; font-size: var(--fs-2xl); font-weight: 700; letter-spacing: -0.02em; }
	.streak { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; background: var(--tint-soft); color: var(--tint); font-size: var(--fs-sm); font-weight: 600; white-space: nowrap; }

	.moodpick { border: 0; padding: 0; margin: 0 0 28px; min-width: 0; }
	legend, .prompt label { padding: 0; margin-bottom: 12px; font-size: var(--fs-lg); font-weight: 500; color: var(--text); }
	.moods { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; max-width: 560px; }
	.mood {
		display: grid;
		justify-items: center;
		gap: 6px;
		padding: 14px 4px 10px;
		border-radius: 14px;
		border: 1.5px solid var(--line);
		background: var(--surface-2);
		transition: transform 0.15s, border-color 0.15s, background 0.15s;
	}
	.mood:hover { transform: translateY(-2px); border-color: var(--line-strong); }
	.mood .e { font-size: 2.3rem; line-height: 1; filter: grayscale(0.35); transition: filter 0.15s, transform 0.15s; }
	.mood:hover .e, .mood.sel .e { filter: none; }
	.mood.sel .e { transform: scale(1.1); }
	.mood .w { font-size: var(--fs-sm); color: var(--muted); }
	.mood.sel { border-color: var(--tint); background: var(--tint-soft); }
	.mood.sel .w { color: var(--text); font-weight: 600; }

	.prompt { display: grid; }
	.prompt + .prompt { margin-top: 24px; }
	.prompt label { font-style: italic; color: var(--muted); }
	textarea {
		width: 100%;
		min-height: 12em;
		field-sizing: content; /* autosize where supported; rows=4 elsewhere */
		resize: vertical;
		font-size: var(--fs-lg);
		line-height: 1.65;
		padding: 14px 16px;
		border-radius: 12px;
		background: var(--surface-2);
	}
	textarea:focus-visible { outline: none; border-color: var(--tint); box-shadow: 0 0 0 3px var(--tint-soft); }
	.saved { display: flex; align-items: center; gap: 5px; margin: 8px 2px 0; min-height: 1.4em; font-size: var(--fs-xs); color: var(--good); }
	.bad { color: var(--bad); }

	.small { font-size: var(--fs-sm); }
	.trend { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--line); }
	.avg { display: flex; align-items: center; gap: 12px; }
	.avg .big { font-size: 2.2rem; line-height: 1; }
	.avg div { display: grid; }
	.none { margin: 0; }
	.spark { margin-top: 14px; }
	.tint { --accent: var(--tint); }
	.cap { margin: 4px 0 0; font-size: var(--fs-xs); }
	.counts { list-style: none; margin: 18px 0 0; padding: 0; display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
	.counts li { display: grid; justify-items: center; gap: 2px; padding: 8px 0; border-radius: 10px; background: var(--surface-2); font-size: 1.1rem; }
	.counts b { font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
	.counts .zero { opacity: 0.45; }

	.filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 24px; }
	.search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 8px; padding-left: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); color: var(--muted); }
	.search:focus-within { border-color: var(--tint); }
	.search input { flex: 1; min-width: 0; border: 0; background: transparent; min-height: 40px; }
	.search input:focus-visible { outline: none; }

	.timeline { list-style: none; margin: 0; padding: 0; max-width: 820px; }
	.timeline > li { position: relative; display: flex; gap: 18px; padding-bottom: 28px; }
	.timeline > li:not(:last-child)::before { content: ''; position: absolute; left: 19px; top: 44px; bottom: 4px; width: 2px; border-radius: 1px; background: var(--line); }
	.node { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 50%; background: var(--surface-2); font-size: 1.3rem; }
	.node.s5 { background: color-mix(in srgb, var(--tint) 42%, var(--surface-2)); }
	.node.s4 { background: color-mix(in srgb, var(--tint) 20%, var(--surface-2)); }
	.node.s3 { background: var(--surface-3); }
	.node.s2 { background: color-mix(in srgb, hsl(215 70% 60%) 20%, var(--surface-2)); }
	.node.s1 { background: color-mix(in srgb, hsl(215 70% 60%) 42%, var(--surface-2)); }
	.node.s0::after { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--faint); }
	.entry { flex: 1; min-width: 0; padding-top: 8px; }
	h3 { margin: 0 0 8px; font-size: var(--fs-lg); font-weight: 650; }
	.mw { font-weight: 400; font-size: var(--fs-base); }
	.item { position: relative; padding-right: 36px; }
	.item + .item { margin-top: 14px; }
	.q { margin: 0; font-size: var(--fs-sm); font-style: italic; color: var(--faint); }
	.text { margin: 4px 0 0; font-size: var(--fs-base); line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
	.del { position: absolute; top: -4px; right: 0; width: 30px; min-height: 30px; color: var(--muted); opacity: 0; }
	.item:hover .del, .del:focus-visible { opacity: 1; }
	.more { margin-left: 58px; }

	@media (hover: none) { .del { opacity: 0.6; } }
	@media (max-width: 1000px) { .top { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 700px) {
		.date { font-size: var(--fs-xl); }
		.moods { gap: 6px; }
		.mood { padding: 10px 2px 8px; }
		.mood .e { font-size: 1.9rem; }
		.mood .w { font-size: var(--fs-xs); }
		.timeline > li { gap: 12px; }
		.timeline > li:not(:last-child)::before { left: 15px; top: 36px; }
		.node { width: 32px; height: 32px; font-size: 1.05rem; }
		.more { margin-left: 0; }
	}
</style>
