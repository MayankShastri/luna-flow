<script>
	import { Check, Flame, ChevronLeft, ChevronRight, Plus, Pencil, Trophy, TrendingUp, CalendarRange, Trash2, MoreHorizontal, X, Sparkles } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Tabs from '$lib/ui/Tabs.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import Stat from '$lib/ui/Stat.svelte';
	import Ring from '$lib/charts/Ring.svelte';
	import WeekChart from '$lib/charts/WeekChart.svelte';
	import YearGrid from '$lib/habits/YearGrid.svelte';
	import { habitStats, monthDays, weeklyRates, addDays, monday } from '$lib/habits/stats.js';
	import { shiftMonth } from '$lib/calendar/layout.js';
	import { fmtDate } from '$lib/charts/format.js';
	import { api } from '$lib/api.js';
	import { sectionFor } from '$lib/nav.js';

	let { data } = $props();
	const s = /** @type {any} */ (sectionFor('/habits'));
	const T = $derived(data.today);

	let sel = $state(0);
	let group = $derived(data.groups.find((g) => g.id === sel) ?? data.groups[0]);
	let habits = $derived(group?.habits ?? []);
	/** habit → set of checked days */
	let byHabit = $derived.by(() => {
		/** @type {Map<string, Set<string>>} */
		const m = new Map(habits.map((h) => [h, new Set()]));
		for (const c of group?.checks ?? []) m.get(c.habit)?.add(c.day);
		return m;
	});
	/** @param {string} h @param {string} d */
	const has = (h, d) => byHabit.get(h)?.has(d) ?? false;
	let stats = $derived(Object.fromEntries(habits.map((h) => [h, habitStats(byHabit.get(h) ?? new Set(), T)])));

	// Today
	let doneToday = $derived(habits.filter((h) => has(h, T)).length);
	let todayPct = $derived(habits.length ? Math.round((100 * doneToday) / habits.length) : 0);
	let last7 = $derived(Array.from({ length: 7 }, (_, i) => addDays(T, i - 6)));
	let best = $derived(habits.reduce((b, h) => (stats[h].current > (stats[b]?.current ?? -1) ? h : b), ''));

	/** @param {string} habit @param {string} day */
	const toggle = (habit, day) => api({ id: group.id, op: 'toggle', args: { habit, day } });

	// Month grid
	let ym = $state('');
	let month = $derived(ym || T.slice(0, 7));
	let mdays = $derived(monthDays(month));
	let perfect = $derived(mdays.filter((d) => d <= T && habits.length && habits.every((h) => has(h, d))).length);
	let monthRate = $derived.by(() => {
		const past = mdays.filter((d) => d <= T);
		const slots = past.length * habits.length;
		return slots ? Math.round((100 * past.reduce((n, d) => n + habits.filter((h) => has(h, d)).length, 0)) / slots) : 0;
	});

	// Weekly trend
	// today only counts once something is checked, so a fresh morning doesn't read as a 0% week
	let weeks = $derived(weeklyRates(has, habits, doneToday ? T : addDays(T, -1), 16));
	let weekLabel = $derived(weeks.at(-1)?.week === monday(T) ? 'This week' : 'Last week');
	let points = $derived(weeks.map((w) => ({ label: fmtDate(w.week, { day: 'numeric', month: 'short' }), tip: `Week of ${fmtDate(w.week, { day: 'numeric', month: 'short' })}`, value: w.pct })));
	let thisWeek = $derived(weeks.at(-1)?.pct ?? 0);
	let change = $derived(thisWeek - (weeks.at(-2)?.pct ?? 0));

	// Inline editing, menu & drag-to-reorder
	let addingHabit = $state(false);
	let newHabit = $state('');
	let menuHabit = $state(/** @type {string | null} */ (null));
	let renamingHabit = $state(/** @type {string | null} */ (null));
	let renameVal = $state('');
	let dragHabit = $state(/** @type {string | null} */ (null));
	let dropHabitIdx = $state(/** @type {number | null} */ (null));
	let err = $state('');
	/** @param {any} body */
	async function run(body) {
		err = '';
		try {
			return await api(body);
		} catch (e) {
			err = /** @type {Error} */ (e).message;
		}
	}
	const setItems = (/** @type {string[]} */ items) => run({ op: 'update', args: { id: group.id, items } });
	async function addHabit(/** @type {SubmitEvent} */ e) {
		e.preventDefault();
		const name = newHabit.trim();
		if (!name || habits.includes(name)) return;
		await setItems([...habits, name]);
		newHabit = '';
		addingHabit = false;
	}
	async function saveRename(/** @type {string} */ from) {
		const to = renameVal.trim();
		renamingHabit = null;
		if (to && to !== from && !habits.includes(to)) {
			await run({ id: group.id, op: 'rename', args: { from, to } });
		}
	}
	function removeHabit(/** @type {string} */ h) {
		menuHabit = null;
		setItems(habits.filter((x) => x !== h));
	}
	async function moveHabitTo(/** @type {string} */ fromHabit, /** @type {number | null} */ insertAt) {
		if (!fromHabit || insertAt == null) return;
		const origIdx = habits.indexOf(fromHabit);
		if (origIdx < 0) return;
		const list = habits.filter((h) => h !== fromHabit);
		const adj = origIdx < insertAt ? insertAt - 1 : insertAt;
		list.splice(Math.max(0, Math.min(list.length, adj)), 0, fromHabit);
		if (list.every((h, i) => h === habits[i])) return;
		await setItems(list);
	}
	async function newGroup() {
		const name = prompt('New group name:', 'New group')?.trim();
		if (!name) return;
		const out = await run({ op: 'create', args: { type: 'habits', title: name } });
		if (!out) return;
		await run({ op: 'update', args: { id: out.id, items: [] } });
		sel = out.id;
	}
	async function deleteGroup() {
		if (!confirm(`Delete the empty group "${group.title}"?`)) return;
		await run({ op: 'remove', args: { id: group.id } });
		sel = 0;
	}
</script>

<svelte:window onclick={() => (menuHabit = null)} />

{#snippet actions()}
	{#if group?.library && !group.checks.length && data.groups.length > 1}
		<button class="btn danger-btn" onclick={deleteGroup}><Trash2 size={15} /> Delete empty group</button>
	{/if}
	<button class="btn" onclick={newGroup}><Plus size={16} /> New group</button>
{/snippet}

<Page
	title={s.label}
	icon={s.icon}
	hue={s.hue}
	wide
	subtitle={habits.length ? `${doneToday} of ${habits.length} done today${best && stats[best].current ? ` · best streak ${stats[best].current} days (${best})` : ''}` : 'Build streaks, one day at a time'}
	{actions}
>
	<div class="habits-page">
		{#if data.groups.length > 1}
			<div class="groups">
				<Tabs options={data.groups.map((g) => [g.id, `${g.title} · ${g.habits.length}`])} bind:value={() => group.id, (v) => (sel = v)} label="Habit group" />
			</div>
		{/if}

		{#if err}<p class="err" role="alert">{err}</p>{/if}

		<!-- Hero: today's check-in -->
		<Card hero pad={false}>
			<div class="checkin">
				<div class="ringbox">
					<Ring pct={todayPct} size={168} stroke={14} label="{doneToday} of {habits.length} habits done today">
						<div class="ringin">
							<b>{doneToday}<span>/{habits.length}</span></b>
							<small>{habits.length && todayPct === 100 ? 'all done!' : 'today'}</small>
						</div>
					</Ring>
					<p class="date">{fmtDate(T, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
					{#if habits.length && todayPct === 100}<p class="perfect"><Sparkles size={15} /> Perfect day</p>{/if}
				</div>
				<div class="cards">
					{#each habits as h, i (h)}
						{@const on = has(h, T)}
						{@const st = stats[h]}
						<div
							class="hcard-slot"
							class:dragging={dragHabit === h}
							class:drop-before={dragHabit != null && dropHabitIdx === i}
							class:drop-after={dragHabit != null && dropHabitIdx === habits.length && i === habits.length - 1}
							draggable={renamingHabit !== h}
							ondragstart={(e) => {
								dragHabit = h;
								menuHabit = null;
								if (e.dataTransfer) {
									e.dataTransfer.effectAllowed = 'move';
									e.dataTransfer.setData('text/plain', h);
								}
							}}
							ondragover={(e) => {
								if (!dragHabit) return;
								e.preventDefault();
								const rect = e.currentTarget.getBoundingClientRect();
								dropHabitIdx = e.clientX < rect.left + rect.width / 2 ? i : i + 1;
							}}
							ondrop={(e) => {
								if (!dragHabit) return;
								e.preventDefault();
								moveHabitTo(dragHabit, dropHabitIdx);
								dragHabit = null;
								dropHabitIdx = null;
							}}
							ondragend={() => {
								dragHabit = null;
								dropHabitIdx = null;
							}}
						>
							<div
								class="hcard"
								class:on
								role="button"
								tabindex="0"
								aria-pressed={on}
								onclick={() => {
									if (renamingHabit !== h) toggle(h, T);
								}}
								onkeydown={(e) => {
									if ((e.key === 'Enter' || e.key === ' ') && renamingHabit !== h) {
										e.preventDefault();
										toggle(h, T);
									}
								}}
							>
								<span class="top">
									<span class="tick"><Check size={20} strokeWidth={3} /></span>
									<span class="top-r">
										<span class="streak" class:hot={st.current > 0} title="{st.current}-day streak">
											<Flame size={16} />{st.current}
										</span>
										<button
											type="button"
											class="h-more"
											aria-label="Habit options for {h}"
											aria-expanded={menuHabit === h}
											onclick={(e) => {
												e.stopPropagation();
												menuHabit = menuHabit === h ? null : h;
											}}
										>
											<MoreHorizontal size={15} />
										</button>
									</span>
								</span>
								{#if renamingHabit === h}
									<!-- svelte-ignore a11y_autofocus -->
									<input
										class="hn-edit"
										bind:value={renameVal}
										autofocus
										onclick={(e) => e.stopPropagation()}
										onkeydown={(e) => {
											e.stopPropagation();
											if (e.key === 'Enter') saveRename(h);
											else if (e.key === 'Escape') renamingHabit = null;
										}}
										onblur={() => saveRename(h)}
									/>
								{:else}
									<span class="hn">{h}</span>
								{/if}
								<span class="strip" aria-label="Last 7 days: {last7.filter((d) => has(h, d)).length} of 7">
									{#each last7 as d (d)}
										<i class:done={has(h, d)} class:now={d === T} title={fmtDate(d, { weekday: 'short', day: 'numeric' })}></i>
									{/each}
								</span>
							</div>

							{#if menuHabit === h}
								<div class="h-menu" role="menu" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.key === 'Escape' && (menuHabit = null)}>
									<button
										type="button"
										role="menuitem"
										onclick={() => {
											menuHabit = null;
											renamingHabit = h;
											renameVal = h;
										}}
									>
										<Pencil size={13} /> Rename
									</button>
									<button type="button" role="menuitem" class="danger-item" onclick={() => removeHabit(h)}>
										<Trash2 size={13} /> Delete
									</button>
								</div>
							{/if}
						</div>
					{/each}

					{#if addingHabit}
						<form class="hcard hcard-form" onsubmit={addHabit}>
							<!-- svelte-ignore a11y_autofocus -->
							<input
								bind:value={newHabit}
								placeholder="Habit name…"
								aria-label="New habit"
								autofocus
								onkeydown={(e) => e.key === 'Escape' && ((addingHabit = false), (newHabit = ''))}
							/>
							<div class="hcard-form-actions">
								<button type="submit" class="btn-xs primary">Add</button>
								<button type="button" class="btn-xs" onclick={() => ((addingHabit = false), (newHabit = ''))}>Cancel</button>
							</div>
						</form>
					{:else}
						<button type="button" class="hcard-add" onclick={() => (addingHabit = true)}>
							<Plus size={18} />
							<span>Add habit</span>
						</button>
					{/if}
				</div>
			</div>
		</Card>

		{#if habits.length}

			<!-- Month grid -->
			<Card title="Month" icon={CalendarRange}>
				{#snippet action()}
					<span class="mstat"><b>{monthRate}%</b> done · <b>{perfect}</b> perfect {perfect === 1 ? 'day' : 'days'}</span>
					<button class="ghost icon" aria-label="Previous month" onclick={() => (ym = shiftMonth(month, -1))}><ChevronLeft size={18} /></button>
					<strong class="mname">{fmtDate(month + '-01', { month: 'long', year: 'numeric' })}</strong>
					<button class="ghost icon" aria-label="Next month" onclick={() => (ym = shiftMonth(month, 1))}><ChevronRight size={18} /></button>
				{/snippet}
				<div class="mscroll">
					<div class="mgrid" style:--n={mdays.length} role="grid" aria-label="Habits in {fmtDate(month + '-01', { month: 'long' })}">
						<div class="mrow head" role="row">
							<span class="mh" role="columnheader"></span>
							{#each mdays as d (d)}
								<span class="dh" class:today={d === T} class:wk={['Sat', 'Sun'].includes(fmtDate(d, { weekday: 'short' }))} role="columnheader">
									<small>{fmtDate(d, { weekday: 'narrow' })}</small>{+d.slice(8)}
								</span>
							{/each}
						</div>
						{#each habits as h (h)}
							<div class="mrow" role="row">
								<span class="mh" role="rowheader" title={h}>{h}</span>
								{#each mdays as d (d)}
									{@const on = has(h, d)}
									<span role="gridcell" class="mc">
										<button
											class:on
											class:today={d === T}
											disabled={d > T}
											aria-pressed={on}
											aria-label="{h}, {fmtDate(d, { day: 'numeric', month: 'long' })}"
											onclick={() => toggle(h, d)}
										>{#if on}<Check size={12} strokeWidth={3.5} />{/if}</button>
									</span>
								{/each}
							</div>
						{/each}
					</div>
				</div>
			</Card>

			<!-- Trend + key numbers -->
			<div class="trendrow">
				<Card title="Weekly completion" icon={TrendingUp}>
					{#snippet action()}<span class="mstat">last 16 weeks</span>{/snippet}
					<div class="tinted">
						<WeekChart {points} kind="area" max={100} format={(v) => `${Math.round(v)}%`} name="Weekly habit completion, {group.title}" height={290} />
					</div>
				</Card>
				<div class="kpis">
					<Stat label={weekLabel} value={thisWeek} unit="%" delta="{change >= 0 ? '+' : ''}{change} pts vs the week before" tone={change >= 0 ? 'good' : 'muted'} />
					<Stat label="Longest streak" icon={Trophy} value={Math.max(0, ...habits.map((h) => stats[h].longest))} unit="days" delta={habits.reduce((b, h) => (stats[h].longest > (stats[b]?.longest ?? -1) ? h : b), '')} />
					<Stat label="Check-ins" value={habits.reduce((n, h) => n + stats[h].total, 0)} delta="in the last 13 months" />
				</div>
			</div>

			<!-- Per habit -->
			<div class="per">
				{#each habits as h (h)}
					{@const st = stats[h]}
					<Card>
						<div class="ph">
							<h3>{h}</h3>
							<span class="streak big" class:hot={st.current > 0}><Flame size={18} />{st.current}<small>day{st.current === 1 ? '' : 's'}</small></span>
						</div>
						<div class="nums">
							<span><b>{st.longest}</b> longest</span>
							<span><b>{st.rate}%</b> completion</span>
							<span><b>{st.total}</b> check-ins</span>
						</div>
						<YearGrid days={byHabit.get(h) ?? new Set()} today={T} label={h} />
					</Card>
				{/each}
			</div>
		{/if}
	</div>
</Page>

<style>
	.habits-page { display: grid; gap: 24px; }
	.btn { display: inline-flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 14px; border-radius: 10px; background: var(--surface); font-weight: 500; }
	.btn:hover, .btn[aria-pressed='true'] { border-color: var(--tint); }
	.primary { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 14px; background: var(--tint); border-color: var(--tint); color: var(--bg); }
	.primary:hover { background: var(--tint); filter: brightness(1.08); }

	/* Today hero */
	.checkin { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 28px; padding: 28px; align-items: center; }
	.ringbox { display: grid; justify-items: center; gap: 10px; --accent: var(--tint); --accent-soft: var(--tint-soft); }
	.ringin { display: grid; justify-items: center; }
	.ringin b { font-size: var(--fs-3xl); font-weight: 750; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
	.ringin b span { font-size: var(--fs-xl); color: var(--muted); font-weight: 600; }
	.ringin small { color: var(--muted); font-size: var(--fs-sm); margin-top: 4px; }
	.date { margin: 0; color: var(--muted); font-size: var(--fs-sm); }
	.perfect { margin: 0; display: flex; align-items: center; gap: 6px; color: var(--tint); font-weight: 600; font-size: var(--fs-sm); }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; }
	.hcard-slot { position: relative; }
	.hcard-slot.dragging { opacity: 0.4; }
	.hcard-slot.drop-before::before,
	.hcard-slot.drop-after::after {
		content: '';
		position: absolute;
		top: 8px;
		bottom: 8px;
		width: 2px;
		border-radius: 2px;
		background: var(--tint);
		pointer-events: none;
		z-index: 4;
	}
	.hcard-slot.drop-before::before { left: -9px; }
	.hcard-slot.drop-after::after { right: -9px; }
	.hcard {
		display: grid;
		gap: 12px;
		padding: 16px;
		min-height: 132px;
		box-sizing: border-box;
		border-radius: 16px;
		border: 1px solid var(--line);
		background: var(--surface-2);
		text-align: left;
		align-content: space-between;
		cursor: pointer;
		transition: border-color 0.15s, background 0.2s, transform 0.12s;
	}
	.hcard:hover { border-color: var(--tint); }
	.hcard.on { background: color-mix(in srgb, var(--tint) 16%, var(--surface)); border-color: color-mix(in srgb, var(--tint) 55%, transparent); }
	.top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
	.top-r { display: inline-flex; align-items: center; gap: 4px; }
	.h-more {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: 6px;
		background: transparent;
		color: var(--muted);
		opacity: 0;
		transition: opacity 0.15s, background 0.15s, color 0.15s;
	}
	.hcard:hover .h-more, .h-more[aria-expanded='true'], .h-more:focus-visible { opacity: 1; }
	.h-more:hover { background: var(--surface-3); color: var(--text); }
	.h-menu {
		position: absolute;
		top: 44px;
		right: 10px;
		z-index: 20;
		min-width: 126px;
		padding: 4px;
		border-radius: 10px;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		box-shadow: var(--shadow);
		display: grid;
		gap: 2px;
	}
	.h-menu button {
		display: flex;
		align-items: center;
		gap: 7px;
		width: 100%;
		min-height: 30px;
		padding: 4px 8px;
		border: 0;
		border-radius: 7px;
		background: transparent;
		font-size: var(--fs-xs);
		text-align: left;
	}
	.h-menu button:hover { background: var(--surface-2); }
	.h-menu button.danger-item { color: var(--bad); }
	.hn-edit {
		width: 100%;
		min-height: 30px;
		padding: 4px 8px;
		font-size: var(--fs-base);
		font-weight: 650;
		border-radius: 8px;
	}
	.hcard-add {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 6px;
		min-height: 132px;
		padding: 16px;
		border-radius: 16px;
		border: 1.5px dashed var(--line-strong);
		background: transparent;
		color: var(--muted);
		font-size: var(--fs-sm);
		font-weight: 550;
		transition: border-color 0.15s, color 0.15s, background 0.15s;
	}
	.hcard-add:hover { border-color: var(--tint); color: var(--text); background: var(--surface); }
	.hcard-form { cursor: default; align-content: center; gap: 10px; border-style: dashed; border-color: var(--tint); }
	.hcard-form input { width: 100%; min-height: 34px; padding: 4px 9px; font-size: var(--fs-sm); box-sizing: border-box; }
	.hcard-form-actions { display: flex; gap: 6px; }
	.btn-xs { min-height: 28px; padding: 0 10px; border-radius: 7px; font-size: var(--fs-xs); font-weight: 600; }
	.btn-xs.primary { background: var(--tint); border-color: var(--tint); color: var(--bg); }
	.danger-btn { color: var(--bad); }
	.danger-btn:hover { border-color: var(--bad); }
	.tick {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		border: 2px solid var(--line-strong);
		color: transparent;
		box-sizing: border-box;
		transition: background 0.18s, border-color 0.18s, color 0.18s;
	}
	.tick :global(svg) { transform: scale(0.4); transition: transform 0.22s cubic-bezier(0.3, 1.6, 0.6, 1); }
	.on .tick { background: var(--tint); border-color: var(--tint); color: var(--bg); }
	.on .tick :global(svg) { transform: none; }
	.streak { display: inline-flex; align-items: center; gap: 3px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--faint); }
	.streak.hot { color: var(--tint); }
	.hn { font-size: var(--fs-lg); font-weight: 650; line-height: 1.25; }
	.strip { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; align-items: end; }
	.strip i { height: 8px; border-radius: 3px; background: var(--surface-3); }
	.strip i.done { background: var(--tint); }
	.strip i.now { height: 14px; box-shadow: inset 0 0 0 1.5px var(--tint); }

	/* Month grid */
	.mstat { color: var(--muted); font-size: var(--fs-sm); margin-right: 8px; white-space: nowrap; }
	.mstat b { color: var(--text); }
	.mname { min-width: 130px; text-align: center; font-weight: 600; }
	.mscroll { overflow-x: auto; margin: 0 -4px; padding: 0 4px 4px; }
	.mgrid { display: grid; gap: 4px; min-width: calc(150px + var(--n) * 26px); }
	.mrow { display: grid; grid-template-columns: 150px repeat(var(--n), minmax(22px, 1fr)); gap: 3px; align-items: center; }
	.mh { font-weight: 600; font-size: var(--fs-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-right: 10px; }
	.dh { display: grid; justify-items: center; font-size: 0.72rem; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--muted); padding: 2px 0; border-radius: 6px; }
	.dh small { font-size: 0.62rem; font-weight: 500; color: var(--faint); }
	.dh.wk { color: var(--faint); }
	.dh.today { background: var(--tint); color: var(--bg); }
	.dh.today small { color: var(--bg); }
	.mc { display: grid; }
	.mc button {
		display: grid;
		place-items: center;
		padding: 0;
		min-height: 0;
		aspect-ratio: 1;
		max-height: 32px;
		border-radius: 7px;
		border: 0;
		background: var(--heat-0);
		color: var(--bg);
		transition: background 0.12s, transform 0.1s;
	}
	.mc button:hover:not(:disabled) { background: color-mix(in srgb, var(--tint) 35%, var(--heat-0)); }
	.mc button.on { background: var(--tint); }
	.mc button.today:not(.on) { box-shadow: inset 0 0 0 1.5px var(--tint); }
	.mc button:disabled { background: transparent; box-shadow: inset 0 0 0 1px var(--line); cursor: default; }

	/* Trend */
	.trendrow { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 24px; align-items: stretch; }
	.tinted { --accent: var(--tint); --accent-strong: var(--tint); }
	.kpis { display: grid; gap: 16px; align-content: start; }

	/* Per habit */
	.per { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); gap: 24px; }
	.ph { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.ph h3 { margin: 0; font-size: var(--fs-lg); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.streak.big { font-size: var(--fs-xl); gap: 5px; }
	.streak.big small { font-size: var(--fs-sm); font-weight: 500; color: var(--muted); }
	.nums { display: flex; gap: 18px; flex-wrap: wrap; margin: 6px 0 16px; color: var(--muted); font-size: var(--fs-sm); }
	.nums b { color: var(--text); font-variant-numeric: tabular-nums; }

	/* Edit */
	.edit { display: grid; gap: 16px; max-width: 640px; }
	.gtitle { display: grid; gap: 6px; font-size: var(--fs-xs); font-weight: 600; color: var(--muted); }
	.gtitle input { font-size: var(--fs-base); color: var(--text); font-weight: 600; }
	ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	ol li { display: flex; align-items: center; gap: 8px; }
	ol .n { width: 22px; text-align: right; color: var(--faint); font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
	ol input { flex: 1; min-width: 0; min-height: 38px; }
	.del:hover { color: var(--bad); }
	form { display: flex; gap: 8px; }
	form input { flex: 1; min-width: 0; min-height: 38px; }
	.editfoot { display: flex; gap: 10px; align-items: center; justify-content: flex-end; flex-wrap: wrap; }
	.err { margin: 0 auto 0 0; color: var(--bad); font-size: var(--fs-sm); }
	.danger { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; color: var(--bad); }
	.danger:hover { border-color: var(--bad); }

	@media (max-width: 1000px) {
		.trendrow { grid-template-columns: minmax(0, 1fr); }
		.kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	}
	@media (max-width: 700px) {
		.checkin { grid-template-columns: minmax(0, 1fr); padding: 20px 16px; gap: 20px; }
		.cards { grid-template-columns: minmax(0, 1fr); gap: 10px; }
		.hcard { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'tick name streak' 'strip strip strip'; min-height: 0; align-items: center; }
		.top { display: contents; }
		.tick { grid-area: tick; width: 40px; height: 40px; }
		.streak { grid-area: streak; }
		.hn { grid-area: name; }
		.strip { grid-area: strip; }
		.kpis { grid-template-columns: minmax(0, 1fr); }
		.mstat { display: none; }
		.mname { min-width: 0; font-size: var(--fs-sm); }
		.mh { font-size: var(--fs-xs); }
		.mrow { grid-template-columns: 96px repeat(var(--n), minmax(24px, 1fr)); }
		.mgrid { min-width: calc(96px + var(--n) * 27px); }
	}
</style>
