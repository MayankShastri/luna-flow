<script>
	// Add/remove weekly classes and one-off events. Ops go to the class/event's own timetable widget.
	import { Plus, Trash2 } from '@lucide/svelte';
	import { api } from '$lib/api.js';
	import Tabs from '$lib/ui/Tabs.svelte';
	import { hue } from '$lib/widgets/timetable/hue.js';
	import { fmtDate } from '$lib/charts/format.js';

	/** @type {{tables:{id:number,title:string}[], classes:any[], events:any[], today:string}} */
	let { tables, classes, events, today } = $props();

	const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const WEEK = [1, 2, 3, 4, 5, 6, 0];
	let tab = $state('classes');
	let target = $state(0);
	let into = $derived(target || tables[0]?.id);
	let err = $state('');

	let cls = $state({ name: '', weekday: 1, start: '09:00', end: '10:00', from_date: '', to_date: '' });
	let ev = $state({ title: '', day: '', time: '' });
	let names = $derived([...new Set(classes.map((c) => c.name))].sort());
	let upcomingEvents = $derived(events.filter((e) => e.day >= today).sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? ''))));
	let pastEvents = $derived(events.filter((e) => e.day < today).sort((a, b) => b.day.localeCompare(a.day)));

	/** @param {any} body */
	async function run(body) {
		err = '';
		try {
			await api(body);
			return true;
		} catch (e) {
			err = /** @type {Error} */ (e).message;
		}
	}
	async function addClass(/** @type {SubmitEvent} */ e) {
		e.preventDefault();
		if (await run({ id: into, op: 'addClass', args: { ...cls } })) cls.name = '';
	}
	async function addEvent(/** @type {SubmitEvent} */ e) {
		e.preventDefault();
		if (await run({ id: into, op: 'addEvent', args: { ...ev, day: ev.day || today } })) ev.title = '';
	}
</script>

<div class="manage">
	<div class="bar">
		<Tabs options={[['classes', `Classes · ${classes.length}`], ['events', `Events · ${events.length}`]]} bind:value={tab} label="Manage" />
		{#if tables.length > 1}
			<label class="into">Add to
				<select bind:value={target}>
					{#each tables as t}<option value={t.id}>{t.title}</option>{/each}
				</select>
			</label>
		{/if}
	</div>

	{#if tab === 'classes'}
		<form onsubmit={addClass}>
			<label class="wide">Subject
				<input bind:value={cls.name} list="cal-subjects" placeholder="e.g. DSA" required />
			</label>
			<datalist id="cal-subjects">{#each names as n}<option value={n}></option>{/each}</datalist>
			<label>Day
				<select bind:value={cls.weekday}>{#each WEEK as w}<option value={w}>{DAYS[w]}</option>{/each}</select>
			</label>
			<label>Start <input type="time" bind:value={cls.start} required /></label>
			<label>End <input type="time" bind:value={cls.end} required /></label>
			<label><span>From <span class="opt">optional</span></span><input type="date" bind:value={cls.from_date} /></label>
			<label><span>Until <span class="opt">optional</span></span><input type="date" bind:value={cls.to_date} /></label>
			<button class="primary"><Plus size={16} /> Add class</button>
		</form>
		<div class="days">
			{#each WEEK as w}
				{@const list = classes.filter((c) => c.weekday === w).sort((a, b) => a.start.localeCompare(b.start))}
				{#if list.length}
					<div class="day">
						<p class="dname">{DAYS[w]}</p>
						<ul>
							{#each list as c (c.id)}
								<li style:--h={hue(c.name)}>
									<i></i>
									<span class="name">{c.name}</span>
									<span class="meta">{c.start}–{c.end}{c.from_date || c.to_date ? ` · ${c.from_date ?? '…'} → ${c.to_date ?? '…'}` : ''}</span>
									<button class="ghost icon" aria-label="Remove {c.name} on {DAYS[w]} at {c.start}" onclick={() => run({ id: c.widget_id, op: 'removeClass', args: { id: c.id } })}><Trash2 size={15} /></button>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/each}
		</div>
	{:else}
		<form onsubmit={addEvent}>
			<label class="wide">Title <input bind:value={ev.title} placeholder="e.g. DSA quiz" required /></label>
			<label>Date <input type="date" bind:value={ev.day} /></label>
			<label><span>Time <span class="opt">optional</span></span><input type="time" bind:value={ev.time} /></label>
			<button class="primary"><Plus size={16} /> Add event</button>
		</form>
		{#each [['Upcoming', upcomingEvents], ['Past', pastEvents]] as [label, list]}
			{#if list.length}
				<p class="dname">{label}</p>
				<ul>
					{#each /** @type {any[]} */ (list) as e (e.id)}
						<li style:--h={hue(e.title)}>
							<i></i>
							<span class="name">{e.title}</span>
							<span class="meta">{fmtDate(e.day, { weekday: 'short', day: 'numeric', month: 'short' })}{e.time ? ` · ${e.time}` : ''}</span>
							<button class="ghost icon" aria-label="Remove event {e.title}" onclick={() => run({ id: e.widget_id, op: 'removeEvent', args: { id: e.id } })}><Trash2 size={15} /></button>
						</li>
					{/each}
				</ul>
			{/if}
		{/each}
	{/if}
	{#if err}<p class="err" role="alert">{err}</p>{/if}
</div>

<style>
	.manage { display: grid; gap: 18px; }
	.bar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; justify-content: space-between; }
	.into { display: flex; gap: 8px; align-items: center; font-size: var(--fs-sm); color: var(--muted); }
	form {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
		gap: 12px;
		align-items: end;
		padding: 16px;
		border-radius: 12px;
		background: var(--surface-2);
	}
	label { display: grid; gap: 5px; font-size: var(--fs-xs); font-weight: 600; color: var(--muted); min-width: 0; }
	.opt { font-weight: 400; color: var(--faint); margin-left: 4px; display: inline; }
	.wide { grid-column: 1 / -1; }
	form input, form select { width: 100%; min-height: 38px; background: var(--surface); }
	form .primary { background: var(--tint); border-color: var(--tint); color: var(--bg); }
	form button { min-height: 38px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
	.days { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
	.dname { margin: 0 0 6px; font-size: var(--fs-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
	li { display: flex; align-items: center; gap: 10px; padding: 2px 2px 2px 10px; border-radius: 8px; min-height: 40px; }
	li:hover { background: var(--surface-2); }
	li i { width: 10px; height: 10px; border-radius: 3px; background: hsl(var(--h) 62% 58%); flex: none; }
	.name { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.meta { margin-left: auto; color: var(--muted); font-size: var(--fs-sm); font-variant-numeric: tabular-nums; white-space: nowrap; }
	li button { color: var(--faint); flex: none; }
	li button:hover { color: var(--bad); }
	.err { margin: 0; color: var(--bad); font-size: var(--fs-sm); }
</style>
