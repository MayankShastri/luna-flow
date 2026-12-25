<script>
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import Sparkline from '$lib/charts/Sparkline.svelte';
	import { fmtDate, fmtHours } from '$lib/charts/format.js';
	import { relDay, urgency, daysUntil } from '$lib/widgets/deadlines/when.js';
	import SemesterBar from '$lib/home/SemesterBar.svelte';
	import Today from '$lib/home/Today.svelte';
	import QuickFocus from '$lib/home/QuickFocus.svelte';
	import { api } from '$lib/api.js';
	import {
		ArrowUpRight, Plus, BookOpen, CalendarDays, Sun, Flame, Timer,
		AlarmClock, GraduationCap, Check, ListChecks, UserCheck, Zap
	} from '@lucide/svelte';

	let { data } = $props();

	const hour = new Date().getHours();
	const greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
	let dateLine = $derived(fmtDate(data.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

	let classes = $derived(data.agenda.items.filter((/** @type {any} */ i) => i.kind === 'class').length);
	let due = $derived(data.agenda.todos.length + data.deadlines.rows.filter((/** @type {any} */ r) => r.day <= data.today).length);
	let s = $derived(data.stats);

	// Habits
	let habitTotal = $derived(data.habits.reduce((n, h) => n + h.items.length, 0));
	let habitDone = $derived(data.habits.reduce((n, h) => n + h.items.filter((i) => h.done.includes(i)).length, 0));
	let pending = $state(/** @type {Set<string>} */ (new Set()));
	/** @param {number} id @param {string} habit */
	async function toggle(id, habit) {
		const k = `${id}|${habit}`;
		pending = new Set(pending).add(k);
		try {
			await api({ id, op: 'toggle', args: { habit, day: data.today } });
		} finally {
			pending.delete(k);
			pending = new Set(pending);
		}
	}

	// Deadlines
	let deadlines = $derived(data.deadlines.rows.slice(0, 4));
	/** @param {number} id */
	const complete = (id) => api({ id: data.deadlines.id, op: 'complete', args: { id } });

	let learn = $derived(data.learning);

	const openQuickAdd = () => window.dispatchEvent(new CustomEvent('lunarflow:palette'));
</script>

<svelte:head><title>Home · Mycelial Hub</title></svelte:head>

<div class="page">
	<!-- 1 · Inline Telemetry Pills -->
	<div class="telemetry" aria-label="Status overview">
		<a class="tpill" href="/calendar"><CalendarDays size={13} /> <span>Classes</span> <b>{classes}</b></a>
		<a class="tpill" href="/projects"><AlarmClock size={13} /> <span>Due</span> <b>{due}</b></a>
		<a class="tpill" href="/habits"><Flame size={13} /> <span>Habits</span> <b>{s.habits.pct ?? '–'}{s.habits.pct == null ? '' : '%'}</b></a>
		<a class="tpill" href="/focus"><Timer size={13} /> <span>Focus</span> <b>{+(s.focus.mins / 60).toFixed(1)}h</b></a>
		<a class="tpill" href="/tasks"><ListChecks size={13} /> <span>Tasks</span> <b>{s.tasks.n}</b></a>
		<a class="tpill" href="/calendar"><UserCheck size={13} /> <span>Attendance</span> <b>{s.attendance.pct ?? '–'}{s.attendance.pct == null ? '' : '%'}</b></a>
	</div>

	<!-- 2 · Dashboard Title Header -->
	<header class="dash-head">
		<div>
			<h1>{greeting}{data.name ? `, ${data.name}` : ''}</h1>
			<p class="sub">{dateLine} · Real-time overview</p>
		</div>
		<div class="head-actions">
			<a class="pill-btn" href="/progress">Last 7 days · Progress <ArrowUpRight size={14} /></a>
		</div>
	</header>

	<SemesterBar sem={data.sem} />

	<!-- 3 · Asymmetric Two-Column Bento Grid -->
	<div class="bento">
		<!-- Left Column -->
		<div class="col">
			<Card title="Quick Actions" icon={Zap}>
				<div class="qa-grid">
					<button class="qa-tile" onclick={openQuickAdd}>
						<Plus size={15} />
						<span>Quick Add</span>
					</button>
					<a class="qa-tile" href="/books">
						<BookOpen size={15} />
						<span>Open Books</span>
					</a>
					<a class="qa-tile" href="/calendar">
						<CalendarDays size={15} />
						<span>Timetable</span>
					</a>
				</div>
			</Card>

			<Card title="Priority Deadlines" icon={AlarmClock}>
				{#snippet action()}<a class="see-all" href="/projects">See all</a>{/snippet}
				{#if deadlines.length}
					<ul class="queue">
						{#each deadlines as r (`${r.kind}${r.id}`)}
							{@const n = daysUntil(r.day, data.today)}
							{@const u = urgency(n)}
							<li class="q-row {u}">
								<div class="q-main">
									<div class="q-top">
										<strong>{r.title}</strong>
										<span class="badge {u}">{relDay(r.day, data.today)}</span>
									</div>
									<p class="q-sub">{r.source}{r.time ? ` · ${r.time}` : ''}</p>
								</div>
								{#if r.kind === 'tracker'}
									<button class="q-done" title="Mark done" aria-label="Mark {r.title} done" onclick={() => complete(r.id)}>
										<Check size={14} />
									</button>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<Empty icon={AlarmClock} title="All clear" text="Nothing due in the next two weeks." />
				{/if}
			</Card>

			<Card title="Today's Schedule" icon={Sun}>
				{#snippet action()}<a class="see-all" href="/calendar">See all</a>{/snippet}
				<Today agenda={data.agenda} />
			</Card>
		</div>

		<!-- Right Column -->
		<div class="col">
			<Card title="Focus & Habits" icon={Timer}>
				{#snippet action()}<a class="circle-go" href="/progress" title="Open Progress" aria-label="Open Progress"><ArrowUpRight size={15} /></a>{/snippet}
				<QuickFocus timer={data.timer} week={data.focusWeek} />

				<div class="habits-block">
					<div class="hb-head">
						<span>Today's habits</span>
						{#if habitTotal}<span class="faint">{habitDone}/{habitTotal}</span>{/if}
					</div>
					{#if habitTotal}
						<div class="chips">
							{#each data.habits as h (h.id)}
								{#each h.items as item}
									{@const on = h.done.includes(item)}
									<button class="chip" class:on aria-pressed={on} disabled={pending.has(`${h.id}|${item}`)} onclick={() => toggle(h.id, item)}>
										<span class="box">{#if on}<Check size={12} strokeWidth={3} />{/if}</span>
										<span class="nm">{item}</span>
										{#if h.streaks[item]}<span class="st"><Flame size={11} />{h.streaks[item]}</span>{/if}
									</button>
								{/each}
							{/each}
						</div>
					{:else}
						<p class="faint empty-inline">No habits configured yet · <a href="/habits">Set up</a></p>
					{/if}
				</div>
			</Card>

			<Card title="Learning Performance" icon={GraduationCap}>
				{#snippet action()}<a class="circle-go" href="/learning" title="Open Learning" aria-label="Open Learning"><ArrowUpRight size={15} /></a>{/snippet}
				{#if learn}
					<div class="learn-top">
						<div class="lnums">
							<p><b>{learn.confirmed}</b><span>concepts</span></p>
							<p><b>{learn.topics.length}</b><span>{learn.topics.length === 1 ? 'topic' : 'topics'}</span></p>
							<p><b>{learn.days}</b><span>study days</span></p>
						</div>
						<Sparkline height={52} values={learn.weeks} label="Concepts confirmed per week, last 12 weeks" />
					</div>
					<ul class="topics">
						{#each learn.topics.slice(0, 3) as t (t.topic)}
							<li>
								<div class="trow"><span class="tn">{t.topic}</span><span class="faint">{t.confirmed}/{t.nodes.length}</span></div>
								<div class="bar"><span style:width="{(t.confirmed / Math.max(1, t.nodes.length)) * 100}%"></span></div>
							</li>
						{/each}
					</ul>
				{:else}
					<Empty icon={GraduationCap} title="No Pi Learn sessions yet" text="Confirmed concepts and weekly study trends will appear here.">
						<a class="see-all" href="/learning">Open Learning</a>
					</Empty>
				{/if}
			</Card>
		</div>
	</div>
</div>

<style>
	.page {
		width: 100%;
		padding: 16px 32px 72px;
		box-sizing: border-box;
		display: grid;
		gap: 18px;
		align-content: start;
	}

	/* Telemetry Pills */
	.telemetry { display: flex; flex-wrap: wrap; gap: 8px; }
	.tpill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 5px 12px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--muted);
		text-decoration: none;
		font-size: var(--fs-xs);
		transition: border-color 0.15s, color 0.15s;
	}
	.tpill b { color: var(--text); font-weight: 650; font-variant-numeric: tabular-nums; }
	.tpill:hover { border-color: var(--line-strong); color: var(--text); }

	/* Dashboard Header */
	.dash-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
	h1 { margin: 0; font-size: var(--fs-2xl); font-weight: 650; letter-spacing: -0.025em; line-height: 1.15; }
	.sub { margin: 4px 0 0; font-size: var(--fs-sm); color: var(--muted); }
	.pill-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 7px 14px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--text);
		text-decoration: none;
		font-size: var(--fs-xs);
		font-weight: 550;
	}
	.pill-btn:hover { border-color: var(--line-strong); background: var(--surface-2); }

	/* Bento Grid */
	.bento {
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: 18px;
		align-items: start;
	}
	.col { display: grid; gap: 18px; min-width: 0; }

	.see-all { font-size: var(--fs-xs); font-weight: 600; color: var(--muted); text-decoration: none; }
	.see-all:hover { color: var(--text); }
	.circle-go {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: var(--surface-2);
		border: 1px solid var(--line);
		color: var(--muted);
		text-decoration: none;
	}
	.circle-go:hover { color: var(--text); border-color: var(--line-strong); }

	/* Quick Actions */
	.qa-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
	.qa-tile {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 13px 12px;
		border-radius: 12px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		color: var(--text);
		text-decoration: none;
		font-size: var(--fs-sm);
		font-weight: 550;
		transition: background 0.15s, border-color 0.15s;
	}
	.qa-tile:hover { background: var(--surface-3); border-color: var(--line-strong); }

	/* Priority Deadlines Queue */
	.queue { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
	.q-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 11px 14px;
		border-radius: 12px;
		background: var(--surface-2);
		border: 1px solid var(--line);
	}
	.q-row.warn {
		background: rgba(245, 158, 11, 0.07);
		border-color: rgba(245, 158, 11, 0.25);
	}
	.q-row.bad {
		background: rgba(239, 68, 68, 0.08);
		border-color: rgba(239, 68, 68, 0.28);
	}
	.q-main { flex: 1; min-width: 0; display: grid; gap: 2px; }
	.q-top { display: flex; align-items: center; gap: 8px; }
	.q-top strong { font-size: var(--fs-sm); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.badge {
		font-size: 0.7rem;
		font-weight: 650;
		padding: 2px 7px;
		border-radius: 6px;
		background: var(--surface-3);
		color: var(--muted);
		white-space: nowrap;
	}
	.badge.warn { background: rgba(245, 158, 11, 0.18); color: #fbbf24; }
	.badge.bad { background: rgba(239, 68, 68, 0.2); color: #f87171; }
	.q-sub { margin: 0; font-size: var(--fs-xs); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.q-done {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		min-height: 0;
		padding: 0;
		border-radius: 50%;
		background: var(--surface-3);
		border: 1px solid var(--line);
		color: var(--muted);
		flex: none;
	}
	.q-done:hover { color: var(--good); border-color: var(--good); }

	/* Habits inside Focus card */
	.habits-block { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--line); display: grid; gap: 10px; }
	.hb-head { display: flex; justify-content: space-between; font-size: var(--fs-xs); font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
	.chips { display: flex; flex-wrap: wrap; gap: 7px; }
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 32px;
		padding: 4px 10px 4px 7px;
		border-radius: 999px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		font-size: var(--fs-xs);
	}
	.box {
		display: grid;
		place-items: center;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		border: 1.5px solid var(--line-strong);
	}
	.chip.on { background: var(--surface-3); border-color: var(--line-strong); }
	.chip.on .box { background: var(--text); border-color: var(--text); color: var(--bg); }
	.st { display: inline-flex; align-items: center; gap: 2px; color: var(--warn); font-weight: 600; }
	.empty-inline { margin: 0; font-size: var(--fs-xs); }
	.empty-inline a { color: var(--text); }

	/* Learning */
	.learn-top { display: grid; gap: 12px; margin-bottom: 14px; }
	.lnums { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
	.lnums p { margin: 0; display: grid; }
	.lnums b { font-size: var(--fs-xl); font-weight: 700; font-variant-numeric: tabular-nums; }
	.lnums span { font-size: var(--fs-xs); color: var(--muted); }
	.topics { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
	.trow { display: flex; justify-content: space-between; font-size: var(--fs-sm); margin-bottom: 5px; }
	.tn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
	.bar { height: 5px; border-radius: 999px; background: var(--surface-3); overflow: hidden; }
	.bar span { display: block; height: 100%; border-radius: 999px; background: var(--text); }

	@media (max-width: 960px) {
		.bento { grid-template-columns: minmax(0, 1fr); }
	}
	@media (max-width: 640px) {
		.page { padding: 14px 16px 64px; }
		.qa-grid { grid-template-columns: minmax(0, 1fr); }
	}
</style>
