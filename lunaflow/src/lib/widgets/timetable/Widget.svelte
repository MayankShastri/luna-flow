<script>
	import { ChevronLeft, ChevronRight, Check, X, Settings2, Plus } from '@lucide/svelte';
	import { addDays, weekday, monday } from './occurrences.js';
	import { hue } from './hue.js';

	let { widget, call } = $props();
	let data = $derived(widget.data);

	const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]; // Mon-first order for pickers
	const TABS = ['Upcoming', 'Week', 'Month', 'Attendance', 'Manage'];
	let tab = $state('Upcoming');

	const dayNum = (/** @type {string} */ d) => +d.slice(8);
	const monthName = (/** @type {string} */ ym) =>
		new Date(ym + '-01').toLocaleString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });

	/** "Today" / "Tomorrow" / "Tue" (within a week) / "Tue 6 Oct" */
	function when(/** @type {string} */ d) {
		if (d === data.today) return 'Today';
		if (d === addDays(data.today, 1)) return 'Tomorrow';
		if (d <= addDays(data.today, 6)) return DAYS[weekday(d)];
		return `${DAYS[weekday(d)]} ${dayNum(d)} ${new Date(d).toLocaleString(undefined, { month: 'short', timeZone: 'UTC' })}`;
	}

	// Upcoming, grouped by day
	let groups = $derived.by(() => {
		/** @type {{day: string, items: any[]}[]} */
		const out = [];
		for (const u of data.upcoming) {
			if (out.at(-1)?.day !== u.day) out.push({ day: u.day, items: [] });
			out.at(-1)?.items.push(u);
		}
		return out;
	});

	// Week time grid
	const HOUR = 34; // px per hour
	const mins = (/** @type {string} */ t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
	let span = $derived.by(() => {
		const timed = data.week.flatMap((/** @type {any} */ d) => d.items.filter((/** @type {any} */ i) => i.time));
		if (!timed.length) return { from: 8, to: 18 };
		const from = Math.min(...timed.map((/** @type {any} */ i) => Math.floor(mins(i.time) / 60)));
		const to = Math.max(...timed.map((/** @type {any} */ i) => Math.ceil((i.end ? mins(i.end) : mins(i.time) + 45) / 60)));
		return { from: Math.min(from, 9), to: Math.max(to, from + 6) };
	});
	let hours = $derived(Array.from({ length: span.to - span.from }, (_, i) => span.from + i));
	let hasAllDay = $derived(data.week.some((/** @type {any} */ d) => d.items.some((/** @type {any} */ i) => !i.time)));
	/** Timed items of a day with position; clashing items share the column side by side. @param {any[]} items */
	function placed(items) {
		const out = items
			.filter((i) => i.time)
			.map((it) => {
				const s = mins(it.time) - span.from * 60;
				return { it, s, e: it.end ? mins(it.end) - span.from * 60 : s + 45, lane: 0 };
			});
		out.forEach((a, i) => (a.lane = out.slice(0, i).filter((b) => b.s < a.e && a.s < b.e).length));
		return out.map((a) => {
			const lanes = Math.max(...out.filter((b) => b.s < a.e && a.s < b.e).map((b) => b.lane)) + 1;
			return {
			it: a.it,
			style: `top:${(a.s / 60) * HOUR}px;height:${Math.max(((a.e - a.s) / 60) * HOUR - 2, 18)}px;left:calc(${(a.lane / lanes) * 100}% + 1px);width:calc(${100 / lanes}% - 2px)`
			};
		});
	}
	const nowMin = $derived(data.today ? new Date().getHours() * 60 + new Date().getMinutes() - span.from * 60 : -1);

	// Month view
	let month = $state('');
	let shownMonth = $derived(month || data.today.slice(0, 7));
	let cells = $derived.by(() => {
		const start = monday(shownMonth + '-01');
		return Array.from({ length: 42 }, (_, i) => addDays(start, i));
	});
	function shift(/** @type {number} */ n) {
		const d = new Date(shownMonth + '-01');
		d.setUTCMonth(d.getUTCMonth() + n);
		month = d.toISOString().slice(0, 7);
	}

	// Attendance
	const pct = (/** @type {{attended:number, held:number}} */ s) => (s.held ? Math.round((100 * s.attended) / s.held) : null);
	function mark(/** @type {any} */ o, /** @type {boolean} */ attended) {
		call('mark', { class_id: o.class_id, day: o.day, attended: o.attended === +attended ? null : attended });
	}

	// Manage
	let cls = $state({ name: '', weekday: 1, start: '09:00', end: '10:00', from_date: '', to_date: '' });
	let ev = $state({ title: '', day: '', time: '' });
	function addClass() {
		call('addClass', { ...cls });
		cls.name = '';
	}
	function addEvent() {
		call('addEvent', { ...ev, day: ev.day || data.today });
		ev.title = '';
	}
</script>

<div class="wrap">
	<div class="seg" role="tablist" aria-label="Timetable view">
		{#each TABS as t}
			<button role="tab" aria-selected={tab === t} class:sel={tab === t} class:iconic={t === 'Manage'} aria-label={t} title={t} onclick={() => (tab = t)}>
				{#if t === 'Manage'}<Settings2 size={15} />{:else}{t}{/if}
			</button>
		{/each}
	</div>

	{#if tab === 'Upcoming'}
		{#if groups.length}
			<div class="upcoming">
				{#each groups as g (g.day)}
					<p class="dayhead" class:is-today={g.day === data.today}>{when(g.day)}</p>
					<ul class="list">
						{#each g.items as u}
							<li style="--h:{hue(u.name)}">
								<span class="time">{u.time ?? 'All day'}</span>
								<span class="dot" class:event={u.event}></span>
								<span class="name">{u.name}</span>
								{#if u.event}<span class="tag">Event</span>{/if}
							</li>
						{/each}
					</ul>
				{/each}
			</div>
		{:else}
			<p class="empty">Nothing coming up. Add classes or events in Manage.</p>
		{/if}
	{:else if tab === 'Week'}
		<div class="tg" style="--rows:{hours.length}; --hour:{HOUR}px">
			<div class="tg-head">
				<span></span>
				{#each data.week as d}
					<span class="dh" class:is-today={d.day === data.today}>{DAYS[weekday(d.day)].slice(0, 2)}<b>{dayNum(d.day)}</b></span>
				{/each}
			</div>
			{#if hasAllDay}
				<div class="tg-allday">
					<span class="gutter">all-day</span>
					{#each data.week as d}
						<span class="adcol">
							{#each d.items.filter((/** @type {any} */ i) => !i.time) as it}
								<span class="blk static" style="--h:{hue(it.name)}" title={it.name}>{it.name}</span>
							{/each}
						</span>
					{/each}
				</div>
			{/if}
			<div class="tg-body">
				<div class="gutter">
					{#each hours as h}<span style="top:{(h - span.from) * HOUR}px">{String(h).padStart(2, '0')}</span>{/each}
				</div>
				{#each data.week as d}
					<div class="col" class:is-today={d.day === data.today}>
						{#each placed(d.items) as { it, style }}
							<div class="blk" class:event={it.event} style="--h:{hue(it.name)};{style}" title="{it.name} · {it.time}{it.end ? `–${it.end}` : ''}">
								<b>{it.name}</b>
								<span>{it.time}</span>
							</div>
						{/each}
						{#if d.day === data.today && nowMin >= 0 && nowMin <= hours.length * 60}
							<span class="now" style="top:{(nowMin / 60) * HOUR}px"></span>
						{/if}
					</div>
				{/each}
			</div>
		</div>
	{:else if tab === 'Month'}
		<div class="mhead">
			<button class="ghost icon sm" aria-label="Previous month" onclick={() => shift(-1)}><ChevronLeft size={16} /></button>
			<strong>{monthName(shownMonth)}</strong>
			<button class="ghost icon sm" aria-label="Next month" onclick={() => shift(1)}><ChevronRight size={16} /></button>
		</div>
		<div class="month">
			{#each [1, 2, 3, 4, 5, 6, 0] as wd}<div class="dow">{DAYS[wd].slice(0, 2)}</div>{/each}
			{#each cells as d}
				{@const evs = data.events.filter((/** @type {any} */ e) => e.day === d)}
				<div
					class="cell"
					class:out={!d.startsWith(shownMonth)}
					class:is-today={d === data.today}
					title={evs.map((/** @type {any} */ e) => e.title).join(', ') || undefined}
				>
					<span class="num">{dayNum(d)}</span>
					{#each evs as e}<span class="chip" style="--h:{hue(e.title)}">{e.title}</span>{/each}
				</div>
			{/each}
		</div>
	{:else if tab === 'Attendance'}
		{#if data.stats.length}
			<ul class="list stats">
				{#each data.stats as s}
					{@const p = pct(s)}
					<li style="--h:{hue(s.name)}">
						<span class="dot"></span>
						<span class="name">{s.name}</span>
						<span class="meter"><span style="width:{p ?? 0}%" class:low={p != null && p < 75}></span></span>
						<span class="faint frac">{s.attended}/{s.held}</span>
						<span class="pct" class:good={p != null && p >= 75} class:bad={p != null && p < 75}>{p == null ? '–' : `${p}%`}</span>
					</li>
				{/each}
			</ul>
			<p class="dayhead">Last 7 days</p>
			<ul class="list">
				{#each data.recent as o (o.class_id + o.day)}
					<li style="--h:{hue(o.name)}">
						<span class="dot"></span>
						<span class="name">{o.name}</span>
						<span class="muted when">{when(o.day) === 'Today' ? 'Today' : DAYS[weekday(o.day)] + ' ' + dayNum(o.day)} {o.start}</span>
						<button class="mk yes" class:on={o.attended === 1} aria-pressed={o.attended === 1} aria-label="Attended {o.name} {o.day}" onclick={() => mark(o, true)}><Check size={14} strokeWidth={3} /></button>
						<button class="mk no" class:on={o.attended === 0} aria-pressed={o.attended === 0} aria-label="Missed {o.name} {o.day}" onclick={() => mark(o, false)}><X size={14} strokeWidth={3} /></button>
					</li>
				{:else}
					<li class="empty">No classes in the last week.</li>
				{/each}
			</ul>
		{:else}
			<p class="empty">Add classes in Manage to track attendance.</p>
		{/if}
	{:else}
		<form class="form" onsubmit={(e) => (e.preventDefault(), addClass())}>
			<p class="dayhead">Add weekly class</p>
			<input class="grow" bind:value={cls.name} placeholder="Name (e.g. DSA)" aria-label="Class name" required />
			<select bind:value={cls.weekday} aria-label="Weekday">
				{#each WEEKDAYS as wd}<option value={wd}>{DAYS[wd]}</option>{/each}
			</select>
			<label>Start <input type="time" bind:value={cls.start} required /></label>
			<label>End <input type="time" bind:value={cls.end} required /></label>
			<label>From <input type="date" bind:value={cls.from_date} /></label>
			<label>To <input type="date" bind:value={cls.to_date} /></label>
			<button class="primary"><Plus size={15} /> Add class</button>
		</form>
		<ul class="list">
			{#each data.classes as c (c.id)}
				<li style="--h:{hue(c.name)}">
					<span class="dot"></span>
					<span class="name">{c.name}</span>
					<span class="muted when">{DAYS[c.weekday]} {c.start}–{c.end}{c.from_date || c.to_date ? ` · ${c.from_date ?? '…'} → ${c.to_date ?? '…'}` : ''}</span>
					<button class="ghost icon x" aria-label="Delete class {c.name} {DAYS[c.weekday]} {c.start}" onclick={() => call('removeClass', { id: c.id })}><X size={14} /></button>
				</li>
			{/each}
		</ul>

		<form class="form" onsubmit={(e) => (e.preventDefault(), addEvent())}>
			<p class="dayhead">Add event</p>
			<input class="grow" bind:value={ev.title} placeholder="Title (e.g. DSA quiz)" aria-label="Event title" required />
			<label>Day <input type="date" bind:value={ev.day} /></label>
			<label>Time <input type="time" bind:value={ev.time} /></label>
			<button class="primary"><Plus size={15} /> Add event</button>
		</form>
		<ul class="list">
			{#each data.events as e (e.id)}
				<li style="--h:{hue(e.title)}">
					<span class="dot event"></span>
					<span class="name">{e.title}</span>
					<span class="muted when">{e.day}{e.time ? ` ${e.time}` : ''}</span>
					<button class="ghost icon x" aria-label="Delete event {e.title}" onclick={() => call('removeEvent', { id: e.id })}><X size={14} /></button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.wrap {
		container-type: inline-size;
	}
	.seg {
		display: flex;
		padding: 3px;
		gap: 2px;
		margin-bottom: 12px;
		background: var(--surface-2);
		border-radius: 10px;
	}
	.seg button {
		flex: 1 1 auto;
		display: inline-grid;
		place-items: center;
		min-height: 28px;
		padding: 2px 6px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--muted);
		font-size: 0.8rem;
		font-weight: 500;
		white-space: nowrap;
	}
	.seg button.iconic {
		flex: 0 0 32px;
	}
	.seg button:hover {
		color: var(--text);
	}
	.seg button.sel {
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 0 0 1px var(--line);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.list li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 4px;
		border-radius: 8px;
		/* per-name colour: --h set inline; fixed s/l that read on both themes */
		--cls: hsl(var(--h, 30) 62% 58%);
	}
	.list li:hover {
		background: var(--surface-2);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 500;
	}
	.dot {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 3px;
		background: var(--cls);
	}
	.dot.event {
		border-radius: 50%;
	}
	.time,
	.when,
	.frac {
		font-size: 0.8rem;
		font-variant-numeric: tabular-nums;
	}
	.time {
		width: 3.2em;
		color: var(--muted);
	}
	.tag {
		font-size: 0.7rem;
		padding: 1px 6px;
		border-radius: 5px;
		background: var(--surface-3);
		color: var(--muted);
	}
	.dayhead {
		margin: 12px 4px 4px;
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--faint);
	}
	.upcoming .dayhead:first-child {
		margin-top: 0;
	}
	.dayhead.is-today {
		color: var(--accent);
	}
	.empty {
		margin: 0;
		padding: 14px 4px;
		color: var(--faint);
		font-size: 0.875rem;
	}

	/* week time grid */
	.tg {
		--gut: 30px;
		font-size: 0.72rem;
	}
	.tg-head,
	.tg-allday,
	.tg-body {
		display: grid;
		grid-template-columns: var(--gut) repeat(7, minmax(0, 1fr));
		gap: 2px;
	}
	.dh {
		display: grid;
		justify-items: center;
		padding: 3px 0;
		border-radius: 8px;
		color: var(--faint);
		line-height: 1.2;
	}
	.dh b {
		font-size: 0.85rem;
		color: var(--muted);
	}
	.dh.is-today {
		background: var(--accent-soft);
	}
	.dh.is-today,
	.dh.is-today b {
		color: var(--accent);
	}
	.tg-allday {
		margin: 2px 0;
	}
	.adcol {
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	.tg-body {
		position: relative;
		margin-top: 4px;
	}
	.gutter {
		position: relative;
		color: var(--faint);
		font-size: 0.66rem;
		font-variant-numeric: tabular-nums;
	}
	.tg-body .gutter span {
		position: absolute;
		right: 4px;
		transform: translateY(-50%);
	}
	.tg-allday .gutter {
		align-self: center;
	}
	.col {
		position: relative;
		height: calc(var(--rows) * var(--hour));
		border-radius: 6px;
		background: repeating-linear-gradient(to bottom, var(--line) 0 1px, transparent 1px var(--hour));
		min-width: 0;
	}
	.col.is-today {
		background-color: color-mix(in srgb, var(--accent) 6%, transparent);
	}
	.blk {
		--cls: hsl(var(--h, 30) 62% 58%);
		position: absolute;
		display: grid;
		align-content: start;
		overflow: hidden;
		padding: 2px 3px;
		box-sizing: border-box;
		border-radius: 5px;
		border-left: 3px solid var(--cls);
		background: hsl(var(--h, 30) 62% 58% / 0.2);
		color: var(--text);
		line-height: 1.2;
	}
	.blk.static {
		position: static;
		white-space: nowrap;
		text-overflow: ellipsis;
		display: block;
	}
	.blk.event {
		border-left-style: dashed;
	}
	.blk b {
		font-weight: 600;
		font-size: 0.68rem;
		overflow: hidden;
		white-space: nowrap;
	}
	.blk span {
		color: var(--muted);
		font-size: 0.64rem;
	}
	.now {
		position: absolute;
		left: -2px;
		right: 0;
		height: 2px;
		background: var(--bad);
		border-radius: 2px;
		pointer-events: none;
	}
	.now::before {
		content: '';
		position: absolute;
		left: -3px;
		top: -3px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--bad);
	}

	/* month */
	.mhead {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 8px;
	}
	.sm {
		width: 30px;
		min-height: 30px;
		color: var(--muted);
	}
	.month {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 3px;
	}
	.dow {
		font-size: 0.7rem;
		text-align: center;
		color: var(--faint);
		padding-bottom: 2px;
	}
	.cell {
		min-height: 48px;
		background: var(--surface-2);
		border-radius: 7px;
		padding: 3px;
		font-size: 0.72rem;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.cell.out {
		opacity: 0.35;
	}
	.num {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.cell.is-today .num {
		align-self: flex-start;
		display: grid;
		place-items: center;
		min-width: 1.6em;
		height: 1.6em;
		color: var(--on-accent);
		background: var(--accent);
		border-radius: 50%;
		font-weight: 600;
	}
	.chip {
		background: hsl(var(--h, 30) 62% 58% / 0.22);
		border-left: 2px solid hsl(var(--h, 30) 62% 58%);
		border-radius: 3px;
		padding: 0 3px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* attendance */
	.meter {
		flex: 0 1 70px;
		height: 5px;
		border-radius: 99px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.meter span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--good);
	}
	.meter span.low {
		background: var(--bad);
	}
	.pct {
		min-width: 3.2em;
		text-align: right;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.good {
		color: var(--good);
	}
	.pct.bad {
		color: var(--bad);
	}
	.mk {
		display: grid;
		place-items: center;
		width: 30px;
		min-height: 30px;
		padding: 0;
		border-radius: 8px;
		background: transparent;
		border: 1px solid var(--line);
		color: var(--faint);
	}
	.mk.yes.on {
		color: var(--good);
		border-color: var(--good);
		background: color-mix(in srgb, var(--good) 14%, transparent);
	}
	.mk.no.on {
		color: var(--bad);
		border-color: var(--bad);
		background: color-mix(in srgb, var(--bad) 14%, transparent);
	}

	/* manage */
	.form {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
		margin-bottom: 6px;
	}
	.form .dayhead {
		flex-basis: 100%;
		margin-bottom: 0;
	}
	.form .grow {
		flex: 1 1 140px;
	}
	.form label {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.form button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.x {
		width: 28px;
		min-height: 28px;
		color: var(--faint);
	}
	@container (max-width: 380px) {
		.meter {
			display: none;
		}
	}
</style>
