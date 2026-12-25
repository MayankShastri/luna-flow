<script>
	import { Timer, Check, X } from '@lucide/svelte';
	import { nowNext, span } from './time.js';

	let { widget, call } = $props();
	let data = $derived(widget.data);

	const hhmm = () => new Date().toTimeString().slice(0, 5);
	let now = $state(hhmm());
	$effect(() => {
		const id = setInterval(() => (now = hhmm()), 60000);
		return () => clearInterval(id);
	});

	let timed = $derived(/** @type {any[]} */ (data.items.filter((/** @type {any} */ i) => i.start)));
	let nn = $derived(nowNext(timed, now));
	// Index of the first item that hasn't started yet: the "now" line sits just above it.
	let split = $derived.by(() => {
		const i = data.items.findIndex((/** @type {any} */ it) => it.start && it.start > now);
		return i < 0 ? data.items.length : i;
	});
	const past = (/** @type {any} */ it) => (it.end ? it.end <= now : !!it.start && it.start < now);
	const range = (/** @type {any} */ it) => (it.start ? `${it.start}${it.end ? `–${it.end}` : ''}` : 'All day');
	const since = (/** @type {string} */ iso) => new Date(iso).toTimeString().slice(0, 5);

	/** @param {any} it @param {boolean} attended */
	const mark = (it, attended) => call('mark', { class_id: it.class_id, day: it.day, attended: it.attended === +attended ? null : attended });
	const dueLabel = (/** @type {string} */ d) => (d < data.today ? 'Overdue' : d === data.today ? 'Today' : 'Tomorrow');
</script>

<div class="hero" class:live={nn.current}>
	{#if nn.current}
		<div class="line">
			<span class="tag">Now</span>
			<strong>{nn.current.name}</strong>
			<span class="muted">{range(nn.current)}</span>
		</div>
		<div class="prog" role="progressbar" aria-label="{nn.current.name} progress" aria-valuenow={Math.round(nn.progress * 100)}>
			<span style="width: {nn.progress * 100}%"></span>
		</div>
		{#if nn.next}<p class="then muted">Then {nn.next.name} in {span(nn.until)}</p>{/if}
	{:else if nn.next}
		<div class="line">
			<span class="tag">Next</span>
			<strong>{nn.next.name}</strong>
			<span class="muted">in {span(nn.until)} · {range(nn.next)}</span>
		</div>
	{:else}
		<div class="line muted">Nothing else scheduled today</div>
	{/if}
	{#if data.running}
		<p class="timer"><Timer size={13} /> {data.running.mode === 'structured' ? 'Pomodoro' : 'Stopwatch'} running{data.running.label ? ` · ${data.running.label}` : ''} · since {since(data.running.start)}</p>
	{/if}
</div>

{#if data.tracker.length || data.todos.length}
	<h4>Due</h4>
	<div class="chips">
		{#each data.tracker as t (`t${t.id}`)}
			<label class="chip" class:overdue={t.due < data.today} class:soon={t.due > data.today} title="{t.source}">
				<input type="checkbox" onchange={() => call('completeTracker', { id: t.id })} />
				<span>{t.name}</span><em>{dueLabel(t.due)}</em>
			</label>
		{/each}
		{#each data.todos as t (`d${t.id}`)}
			<label class="chip" title="{t.source}">
				<input type="checkbox" onchange={() => call('completeTodo', { id: t.id })} />
				<span>{t.text}</span>
			</label>
		{/each}
	</div>
{/if}

<h4>Today</h4>
{#if data.items.length}
	<ol class="tl">
		{#each data.items as it, i}
			{#if i === split}<li class="now" aria-label="Now {now}"><span>{now}</span></li>{/if}
			<li class:past={past(it)} class:cur={it === nn.current}>
				<span class="t">{it.start ?? 'All day'}</span>
				<span class="dot" class:event={it.kind === 'event'}></span>
				<span class="name">{it.name}</span>
				{#if it.kind === 'class' && past(it)}
					<span class="mk">
						<button class="ghost" class:on={it.attended === 1} aria-pressed={it.attended === 1} aria-label="Attended {it.name}" onclick={() => mark(it, true)}><Check size={13} /></button>
						<button class="ghost bad" class:on={it.attended === 0} aria-pressed={it.attended === 0} aria-label="Missed {it.name}" onclick={() => mark(it, false)}><X size={13} /></button>
					</span>
				{:else if it.end}
					<span class="faint end">{it.end}</span>
				{/if}
			</li>
		{/each}
		{#if split === data.items.length}<li class="now" aria-label="Now {now}"><span>{now}</span></li>{/if}
	</ol>
{:else}
	<p class="faint empty">No classes or events today.</p>
{/if}

{#if data.tomorrow.length}
	<h4>Tomorrow</h4>
	<ol class="tl small">
		{#each data.tomorrow.slice(0, 4) as it}
			<li>
				<span class="t">{it.start ?? 'All day'}</span>
				<span class="dot" class:event={it.kind === 'event'}></span>
				<span class="name">{it.name}</span>
			</li>
		{/each}
		{#if data.tomorrow.length > 4}<li class="faint more">+{data.tomorrow.length - 4} more</li>{/if}
	</ol>
{/if}

<style>
	.hero {
		background: var(--surface-2);
		border-radius: 10px;
		padding: 10px 12px;
	}
	.hero.live {
		background: var(--accent-soft);
	}
	.line {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 6px 8px;
	}
	.line strong {
		font-size: 1.05rem;
	}
	.tag {
		font-size: 0.68rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		font-weight: 600;
		color: var(--accent);
	}
	.prog {
		height: 3px;
		border-radius: 2px;
		background: var(--line);
		margin-top: 8px;
		overflow: hidden;
	}
	.prog span {
		display: block;
		height: 100%;
		background: var(--accent);
	}
	.then,
	.timer {
		margin: 6px 0 0;
		font-size: 0.8rem;
	}
	.timer {
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--good);
	}
	h4 {
		margin: 14px 0 6px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--faint);
		font-weight: 600;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		max-width: 100%;
		padding: 3px 9px 3px 6px;
		border: 1px solid var(--line);
		border-radius: 999px;
		font-size: 0.82rem;
		background: var(--surface-2);
	}
	.chip span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chip em {
		font-style: normal;
		font-size: 0.72rem;
		color: var(--bad);
	}
	.chip.soon em {
		color: var(--warn);
	}
	.chip.overdue {
		border-color: color-mix(in srgb, var(--bad) 45%, transparent);
	}
	.tl {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.tl li {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 30px;
		position: relative;
	}
	/* the vertical rail through the dots */
	.tl li:not(.now, .more)::before {
		content: '';
		position: absolute;
		left: calc(3.2em + 14px);
		top: 0;
		bottom: 0;
		width: 1px;
		background: var(--line);
	}
	.t {
		width: 3.2em;
		flex: none;
		font-size: 0.78rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--accent);
		flex: none;
		z-index: 1;
		box-shadow: 0 0 0 3px var(--surface);
	}
	.dot.event {
		background: var(--info);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.end {
		font-size: 0.75rem;
	}
	.past .name,
	.past .t {
		opacity: 0.45;
	}
	.past .dot {
		background: var(--faint);
	}
	.cur .name {
		font-weight: 600;
	}
	.cur .dot {
		box-shadow: 0 0 0 3px var(--surface), 0 0 0 5px var(--accent-soft);
	}
	.now {
		min-height: 0 !important;
		margin: 2px 0;
		gap: 0 !important;
	}
	.now span {
		font-size: 0.68rem;
		font-weight: 600;
		color: var(--bad);
		width: 3.2em;
		font-variant-numeric: tabular-nums;
	}
	.now::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--bad);
		margin-left: 10px;
	}
	.mk {
		display: inline-flex;
		gap: 2px;
	}
	.mk button {
		min-height: 24px;
		width: 26px;
		padding: 0;
		display: inline-grid;
		place-items: center;
		color: var(--faint);
	}
	.mk button.on {
		color: var(--good);
		background: color-mix(in srgb, var(--good) 15%, transparent);
	}
	.mk button.bad.on {
		color: var(--bad);
		background: color-mix(in srgb, var(--bad) 15%, transparent);
	}
	.small li {
		min-height: 26px;
		font-size: 0.88rem;
	}
	.more {
		padding-left: calc(3.2em + 29px);
		font-size: 0.78rem;
	}
	.empty {
		margin: 0;
		font-size: 0.85rem;
	}
</style>
