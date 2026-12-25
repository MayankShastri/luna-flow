<script>
	// Today: now/next hero line (live countdown + progress), the day's timeline, and due items to tick off.
	import { Check, X, Timer, CalendarCheck } from '@lucide/svelte';
	import { nowNext, span, mins } from '$lib/widgets/agenda/time.js';
	import { api } from '$lib/api.js';

	/** @type {{ agenda: any }} */
	let { agenda } = $props();
	const call = (/** @type {string} */ op, /** @type {any} */ args) => api({ id: agenda.id, op, args });

	const hhmm = () => new Date().toTimeString().slice(0, 5);
	let now = $state(hhmm());
	$effect(() => {
		const id = setInterval(() => (now = hhmm()), 30000);
		return () => clearInterval(id);
	});

	let timed = $derived(/** @type {any[]} */ (agenda.items.filter((/** @type {any} */ i) => i.start)));
	let nn = $derived(nowNext(timed, now));
	let split = $derived.by(() => {
		const i = agenda.items.findIndex((/** @type {any} */ it) => it.start && it.start > now);
		return i < 0 ? agenda.items.length : i;
	});
	const past = (/** @type {any} */ it) => (it.end ? it.end <= now : !!it.start && it.start < now);
	const range = (/** @type {any} */ it) => (it.start ? `${it.start}${it.end ? `–${it.end}` : ''}` : 'All day');
	const dueLabel = (/** @type {string} */ d) => (d < agenda.today ? 'Overdue' : d === agenda.today ? 'Today' : 'Tomorrow');
	/** @param {any} it @param {boolean} attended */
	const mark = (it, attended) => call('mark', { class_id: it.class_id, day: it.day, attended: it.attended === +attended ? null : attended });
	let due = $derived(agenda.tracker.length + agenda.todos.length);
</script>

<div class="hero" class:live={nn.current}>
	{#if nn.current}
		<span class="tag">Now</span>
		<div class="line">
			<strong>{nn.current.name}</strong>
			<span class="muted">{range(nn.current)}</span>
		</div>
		<div class="prog" role="progressbar" aria-label="{nn.current.name} progress" aria-valuenow={Math.round(nn.progress * 100)}>
			<span style:width="{nn.progress * 100}%"></span>
		</div>
		<p class="sub muted">
			Ends in {span(mins(nn.current.end) - mins(now))}{#if nn.next}{' · '}then <b>{nn.next.name}</b> in {span(nn.until)}{/if}
		</p>
	{:else if nn.next}
		<span class="tag">Next · in {span(nn.until)}</span>
		<div class="line">
			<strong>{nn.next.name}</strong>
			<span class="muted">{range(nn.next)}</span>
		</div>
	{:else}
		<span class="tag">Today</span>
		<div class="line"><strong class="calm">Nothing else scheduled</strong></div>
		<p class="sub muted">A clear stretch — good time for a focus session.</p>
	{/if}
	{#if agenda.running}
		<p class="timer"><Timer size={14} /> {agenda.running.mode === 'structured' ? 'Pomodoro' : 'Stopwatch'} running{agenda.running.label ? ` · ${agenda.running.label}` : ''}</p>
	{/if}
</div>

<div class="cols">
	<section>
		<h3>Schedule</h3>
		{#if agenda.items.length}
			<ol class="tl">
				{#each agenda.items as it, i}
					{#if i === split}<li class="now" aria-label="Now {now}"><span>{now}</span></li>{/if}
					<li class:past={past(it)} class:cur={it === nn.current}>
						<span class="t">{it.start ?? 'All day'}</span>
						<span class="dot" class:event={it.kind === 'event'}></span>
						<span class="name">{it.name}</span>
						{#if it.kind === 'class' && past(it)}
							<span class="mk">
								<button class="ghost" class:on={it.attended === 1} aria-pressed={it.attended === 1} aria-label="Attended {it.name}" title="Attended" onclick={() => mark(it, true)}><Check size={14} /></button>
								<button class="ghost bad" class:on={it.attended === 0} aria-pressed={it.attended === 0} aria-label="Missed {it.name}" title="Missed" onclick={() => mark(it, false)}><X size={14} /></button>
							</span>
						{:else if it.end}
							<span class="faint end">{it.end}</span>
						{/if}
					</li>
				{/each}
				{#if split === agenda.items.length}<li class="now" aria-label="Now {now}"><span>{now}</span></li>{/if}
			</ol>
		{:else}
			<p class="empty"><CalendarCheck size={16} /> No classes or events today.</p>
		{/if}
		{#if agenda.tomorrow.length}
			<p class="tomorrow faint">Tomorrow: {agenda.tomorrow.slice(0, 3).map((/** @type {any} */ t) => t.name).join(', ')}{agenda.tomorrow.length > 3 ? ` +${agenda.tomorrow.length - 3}` : ''}</p>
		{/if}
	</section>

	<section>
		<h3>Due {#if due}<span class="count">{due}</span>{/if}</h3>
		{#if due}
			<ul class="due">
				{#each agenda.tracker as t (`t${t.id}`)}
					<li>
						<label>
							<input type="checkbox" onchange={() => call('completeTracker', { id: t.id })} />
							<span class="txt">{t.name}<small class="faint">{t.source}</small></span>
							<em class:over={t.due < agenda.today} class:soon={t.due > agenda.today}>{dueLabel(t.due)}</em>
						</label>
					</li>
				{/each}
				{#each agenda.todos as t (`d${t.id}`)}
					<li>
						<label>
							<input type="checkbox" onchange={() => call('completeTodo', { id: t.id })} />
							<span class="txt">{t.text}<small class="faint">{t.source}</small></span>
						</label>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="empty"><Check size={16} /> All clear — nothing due today.</p>
		{/if}
	</section>
</div>

<style>
	.hero {
		display: grid;
		gap: 6px;
		padding: 16px 18px;
		border-radius: 12px;
		background: var(--surface-2);
		margin-bottom: 20px;
	}
	.hero.live { background: var(--tint-soft); box-shadow: inset 0 0 0 1px hsl(var(--hue) 72% 64% / 0.25); }
	.tag { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 700; color: var(--tint); }
	.line { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; }
	.line strong { font-size: var(--fs-xl); font-weight: 700; letter-spacing: -0.02em; }
	.line .calm { color: var(--muted); font-weight: 600; }
	.prog { height: 6px; border-radius: 999px; background: var(--surface-3); overflow: hidden; margin-top: 4px; }
	.prog span { display: block; height: 100%; border-radius: 999px; background: var(--tint); transition: width 0.25s; }
	.sub { margin: 0; font-size: var(--fs-sm); }
	.sub b { color: var(--text); font-weight: 600; }
	.timer { margin: 2px 0 0; display: flex; align-items: center; gap: 6px; font-size: var(--fs-sm); color: var(--good); }

	.cols { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 24px; }
	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 10px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--faint);
		font-weight: 700;
	}
	.count { font-size: 0.7rem; padding: 1px 7px; border-radius: 999px; background: var(--surface-3); color: var(--text); letter-spacing: 0; }

	.tl { list-style: none; margin: 0; padding: 0; }
	.tl li { display: flex; align-items: center; gap: 12px; min-height: 36px; position: relative; }
	.tl li:not(.now)::before {
		content: '';
		position: absolute;
		left: calc(3.4em + 16px);
		top: 0;
		bottom: 0;
		width: 2px;
		margin-left: -1px;
		background: var(--line);
	}
	.t { width: 3.4em; flex: none; font-size: var(--fs-xs); color: var(--muted); font-variant-numeric: tabular-nums; }
	.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--tint); flex: none; z-index: 1; box-shadow: 0 0 0 3px var(--surface); }
	.dot.event { background: var(--info); }
	.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.end { font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	.past .name, .past .t { opacity: 0.45; }
	.past .dot { background: var(--faint); }
	.cur .name { font-weight: 650; }
	.cur .dot { box-shadow: 0 0 0 3px var(--surface), 0 0 0 6px var(--tint-soft); }
	.now { min-height: 0 !important; margin: 2px 0; gap: 0 !important; }
	.now span { font-size: 0.68rem; font-weight: 700; color: var(--bad); width: 3.4em; font-variant-numeric: tabular-nums; }
	.now::after { content: ''; flex: 1; height: 2px; border-radius: 2px; background: var(--bad); margin-left: 12px; }
	.mk { display: inline-flex; gap: 2px; }
	.mk button { min-height: 30px; width: 30px; padding: 0; display: inline-grid; place-items: center; color: var(--faint); }
	.mk button.on { color: var(--good); background: color-mix(in srgb, var(--good) 15%, transparent); }
	.mk button.bad.on { color: var(--bad); background: color-mix(in srgb, var(--bad) 15%, transparent); }
	.tomorrow { margin: 12px 0 0; font-size: var(--fs-xs); }

	.due { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	.due label {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid var(--line);
		background: var(--surface-2);
		cursor: pointer;
		transition: border-color 0.15s;
		min-height: 44px;
		box-sizing: border-box;
	}
	.due label:hover { border-color: var(--line-strong); }
	.due input { flex: none; width: 18px; height: 18px; }
	.txt { flex: 1; min-width: 0; display: grid; overflow: hidden; }
	.txt, .txt small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.txt small { font-size: var(--fs-xs); }
	em { font-style: normal; font-size: var(--fs-xs); font-weight: 600; color: var(--muted); }
	em.over { color: var(--bad); }
	em.soon { color: var(--warn); }
	.empty { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: var(--fs-sm); padding: 8px 0; }
	.empty :global(svg) { color: var(--good); }

	@media (max-width: 1000px) {
		.cols { grid-template-columns: minmax(0, 1fr); }
	}
</style>
