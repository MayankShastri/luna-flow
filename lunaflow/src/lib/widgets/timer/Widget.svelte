<script>
	import { Play, Square, X, Coffee, SkipForward, Brain, Watch } from '@lucide/svelte';

	/** size 'full' = the roomy hero on /focus: big dial beside the controls, no mini stats. */
	let { widget, call, size = 'compact' } = $props();
	let full = $derived(size === 'full');

	let d = $derived(widget.data);
	let run = $derived(d.running);
	let mode = $state(widget.data.running?.mode ?? 'structured');
	let label = $state('');
	let now = $state(Date.now());
	let breakEnd = $state(/** @type {number | null} */ (null));
	let offerBreak = $state(false);
	let err = $state('');
	/** @type {AudioContext | undefined} */
	let audio;
	let firedFor = 0;

	let elapsed = $derived(run ? Math.max(0, now - Date.parse(run.start)) : 0);
	let pomodoro = $derived((run?.mode ?? mode) === 'structured');
	let shown = $derived(
		breakEnd ? breakEnd - now : run ? (pomodoro ? d.work * 60000 - elapsed : elapsed) : pomodoro ? d.work * 60000 : 0
	);

	$effect(() => {
		const t = setInterval(tick, 1000);
		return () => clearInterval(t);
	});

	function tick() {
		now = Date.now();
		if (run?.mode === 'structured' && elapsed >= d.work * 60000 && firedFor !== run.id) {
			firedFor = run.id;
			alarm('Focus session done — time for a break.');
			offerBreak = true;
			act('stop');
		}
		if (breakEnd && now >= breakEnd) {
			breakEnd = null;
			alarm('Break over — ready to focus?');
		}
	}

	function alarm(msg) {
		try {
			audio ??= new AudioContext();
			const o = audio.createOscillator(), g = audio.createGain();
			o.frequency.value = 880;
			g.gain.setValueAtTime(0.2, audio.currentTime);
			g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.6);
			o.connect(g).connect(audio.destination);
			o.start();
			o.stop(audio.currentTime + 0.6);
		} catch {}
		if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(msg);
	}

	function act(op, args = {}) {
		err = '';
		call(op, args).catch((e) => (err = e.message));
	}

	function start() {
		audio ??= new AudioContext(); // created in a click so the later beep is allowed to play
		if (mode === 'structured' && typeof Notification !== 'undefined' && Notification.permission === 'default')
			Notification.requestPermission();
		breakEnd = null;
		offerBreak = false;
		act('start', { mode, label });
		label = '';
	}

	const fmt = (ms) => {
		const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600);
		const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
		return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
	};
	const human = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${Math.round(min % 60)}m` : `${Math.round(min)}m`);
	const dayKey = (t) => new Date(t).toLocaleDateString('en-CA'); // local YYYY-MM-DD
	const mins = (s) => (Date.parse(s.end) - Date.parse(s.start)) / 60000;

	// ponytail: a session counts wholly toward the day it started; split at midnight if that matters
	let days = $derived.by(() => {
		const out = Array.from({ length: 7 }, (_, i) => {
			const date = new Date(now - (6 - i) * 86400000);
			return { key: dayKey(date), name: date.toLocaleDateString(undefined, { weekday: 'short' }), min: 0 };
		});
		for (const s of d.week) {
			const day = out.find((x) => x.key === dayKey(s.start));
			if (day) day.min += mins(s);
		}
		if (run) out[6].min += elapsed / 60000;
		return out;
	});
	let max = $derived(Math.max(1, ...days.map((x) => x.min)));
	let week = $derived(days.reduce((s, x) => s + x.min, 0));

	// Ring fill 0..1: pomodoro/break show time used/left; stopwatch sweeps once a minute like a second hand.
	let ring = $derived(
		breakEnd
			? Math.max(0, (breakEnd - now) / (d.brk * 60000))
			: run
				? pomodoro
					? Math.min(1, elapsed / (d.work * 60000))
					: (elapsed % 60000) / 60000
				: 0
	);
	/** @param {string} t */
	const when = (t) => {
		const date = new Date(t);
		return dayKey(date) === dayKey(now)
			? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
			: now - date.getTime() < 6 * 86400000
				? date.toLocaleDateString(undefined, { weekday: 'short' })
				: date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	};
</script>

<div class="timer" class:full>
<div class="seg" role="group" aria-label="Timer mode">
	<button class:on={mode === 'structured'} aria-pressed={mode === 'structured'} disabled={!!run} onclick={() => (mode = 'structured')}>Pomodoro</button>
	<button class:on={mode === 'freerun'} aria-pressed={mode === 'freerun'} disabled={!!run} onclick={() => (mode = 'freerun')}>Stopwatch</button>
</div>

<div class="dial" class:brk={breakEnd} class:live={run || breakEnd}>
	<svg viewBox="0 0 200 200" aria-hidden="true">
		<circle class="track" cx="100" cy="100" r="88" />
		<circle
			class="prog"
			class:smooth={pomodoro || breakEnd}
			class:empty={ring <= 0}
			cx="100"
			cy="100"
			r="88"
			pathLength="100"
			stroke-dasharray="100"
			stroke-dashoffset={100 - ring * 100}
		/>
	</svg>
	<div class="face">
		<span class="state">
			{#if breakEnd}<Coffee size={14} /> Break{:else if run}{#if pomodoro}<Brain size={14} /> Focus{:else}<Watch size={14} /> Stopwatch{/if}{:else}Ready{/if}
		</span>
		<p class="clock" aria-live="off">{fmt(shown)}</p>
		{#if run?.label}<span class="lbl-now" title={run.label}>{run.label}</span>{/if}
	</div>
</div>

<div class="controls">
{#if full}
	<p class="hint">
		{#if run}{pomodoro ? 'Focus session' : 'Stopwatch'} running since {new Date(run.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}{:else if breakEnd}Enjoy the break — stretch, water, eyes off the screen.{:else}{mode === 'structured' ? `${d.work} minutes of focus, then a ${d.brk}-minute break.` : 'Counts up until you stop it.'}{/if}
	</p>
{/if}
{#if run}
	<button class="primary wide" onclick={() => act('stop')}><Square size={14} fill="currentColor" /> Stop</button>
{:else}
	<form onsubmit={(e) => (e.preventDefault(), start())}>
		<input bind:value={label} placeholder="What are you working on?" aria-label="Session label" list="labels-{widget.id}" />
		<datalist id="labels-{widget.id}">{#each d.labels ?? [] as l}<option value={l}></option>{/each}</datalist>
		{#if full && d.labels?.length}
			<div class="chips" aria-label="Recent labels">
				{#each d.labels as l}<button type="button" class="chip" class:on={label === l} onclick={() => (label = label === l ? '' : l)}>{l}</button>{/each}
			</div>
		{/if}
		<button class="primary wide"><Play size={15} fill="currentColor" /> Start {mode === 'structured' ? 'focus' : 'stopwatch'}</button>
	</form>
	{#if mode === 'structured'}
		<div class="durs">
			<label>Focus <input type="number" min="1" max="180" value={d.work} onchange={(e) => act('durations', { work: e.currentTarget.value, brk: d.brk })} /> min</label>
			<label>Break <input type="number" min="1" max="180" value={d.brk} onchange={(e) => act('durations', { work: d.work, brk: e.currentTarget.value })} /> min</label>
		</div>
	{/if}
	{#if breakEnd}
		<button class="ghost wide" onclick={() => (breakEnd = null)}><SkipForward size={15} /> Skip break</button>
	{:else if offerBreak}
		<button class="ghost wide soft" onclick={() => ((breakEnd = Date.now() + d.brk * 60000), (offerBreak = false))}><Coffee size={15} /> Start {d.brk}-min break</button>
	{/if}
{/if}
{#if err}<p class="err" role="alert">{err}</p>{/if}
</div>

{#if !full}

<div class="totals">
	<div><span class="faint">Today</span><b>{human(days[6].min)}</b></div>
	<div><span class="faint">7 days</span><b>{human(week)}</b></div>
</div>
<div class="bars" role="img" aria-label={'Focus minutes, last 7 days: ' + days.map((x) => `${x.name} ${Math.round(x.min)}`).join(', ')}>
	{#each days as x, i (x.key)}
		<div class="col" class:today={i === 6} title="{x.name}: {human(x.min)}">
			<div class="track"><div class="bar" style:height="{x.min ? Math.max(6, (x.min / max) * 100) : 0}%"></div></div>
			<span>{x.name.slice(0, 2)}</span>
		</div>
	{/each}
</div>

{#if d.recent.length}
	<h4 class="faint">Recent</h4>
	<ul>
		{#each d.recent as s (s.id)}
			<li>
				<span class="dot" class:pomo={s.mode === 'structured'} title={s.mode === 'structured' ? 'Pomodoro' : 'Stopwatch'}></span>
				<span class="lbl">{s.label || 'Untitled'}</span>
				<span class="faint when">{when(s.start)}</span>
				<span class="dur">{human(mins(s))}</span>
				<button class="ghost icon x" aria-label="Delete session {s.label || 'Untitled'}" onclick={() => act('remove', { id: s.id })}><X size={14} /></button>
			</li>
		{/each}
	</ul>
{/if}
{/if}
</div>

<style>
	.full {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		grid-template-areas: 'dial seg' 'dial controls';
		grid-template-rows: auto 1fr;
		gap: 20px 48px;
		align-items: center;
	}
	.full .seg { grid-area: seg; align-self: end; }
	.full .dial { grid-area: dial; width: min(100%, 340px); margin: 0 auto; }
	.full .controls { grid-area: controls; align-self: start; display: grid; gap: 12px; }
	.full circle { stroke-width: 7; }
	.full .clock { font-size: clamp(3rem, 7vw, 4.6rem); font-weight: 650; letter-spacing: -0.03em; }
	.full .state { font-size: var(--fs-xs); }
	.full .lbl-now { max-width: 200px; font-size: var(--fs-base); }
	.full .wide { min-height: 48px; font-size: var(--fs-lg); border-radius: 12px; }
	.full form { gap: 12px; }
	.full form > input { min-height: 44px; padding: 8px 14px; font-size: var(--fs-lg); border-radius: 10px; }
	.full .seg button { min-height: 38px; font-size: var(--fs-base); }
	.full .durs { justify-content: flex-start; margin-top: 0; }
	.full .ghost.wide { margin-top: 0; }
	.hint { margin: 0; color: var(--muted); font-size: var(--fs-sm); }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; }
	.chip {
		min-height: 30px;
		padding: 3px 12px;
		border-radius: 999px;
		font-size: var(--fs-sm);
		color: var(--muted);
		background: var(--surface-2);
	}
	.chip:hover { color: var(--text); border-color: var(--line-strong); }
	.chip.on { color: var(--text); background: var(--accent-soft); border-color: var(--accent); }
	@media (max-width: 700px) {
		.full { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'seg' 'dial' 'controls'; gap: 16px; }
		.full .dial { width: min(100%, 280px); }
	}

	.seg {
		display: flex;
		padding: 3px;
		gap: 3px;
		background: var(--surface-2);
		border-radius: 10px;
	}
	.seg button {
		flex: 1;
		min-height: 30px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 500;
	}
	.seg button.on {
		background: var(--surface-3);
		color: var(--text);
	}
	.seg button:disabled {
		cursor: default;
	}
	.seg button:disabled:not(.on) {
		opacity: 0.5;
	}

	.dial {
		position: relative;
		width: min(100%, 210px);
		aspect-ratio: 1;
		margin: 16px auto 14px;
	}
	svg {
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	circle {
		fill: none;
		stroke-width: 9;
	}
	.track {
		stroke: var(--surface-3);
	}
	.prog {
		stroke: var(--accent);
		stroke-linecap: round;
	}
	.prog.empty {
		stroke: transparent;
	}
	.prog.smooth {
		transition: stroke-dashoffset 1s linear;
	}
	.brk .prog {
		stroke: var(--good);
	}
	.face {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 2px;
		text-align: center;
		padding: 0 30px;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
	}
	.live .state {
		color: var(--accent);
	}
	.brk .state {
		color: var(--good);
	}
	.clock {
		margin: 0;
		font-size: 2.7rem;
		line-height: 1.1;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.02em;
	}
	.lbl-now {
		max-width: 130px;
		font-size: 0.8rem;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	form {
		display: grid;
		gap: 8px;
	}
	.wide {
		width: 100%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 40px;
	}
	.ghost.wide {
		margin-top: 8px;
	}
	.ghost.soft {
		background: var(--accent-soft);
		color: var(--accent);
	}
	.durs {
		display: flex;
		justify-content: center;
		flex-wrap: wrap;
		gap: 14px;
		margin-top: 10px;
		font-size: 0.82rem;
		color: var(--muted);
	}
	.durs input {
		width: 58px;
		min-height: 30px;
		padding: 3px 8px;
		margin: 0 3px;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.err {
		color: var(--bad);
		font-size: 0.85rem;
	}

	.totals {
		display: flex;
		gap: 22px;
		margin: 18px 0 8px;
		padding-top: 14px;
		border-top: 1px solid var(--line);
	}
	.totals div {
		display: grid;
	}
	.totals span,
	h4 {
		font-size: 0.7rem;
		font-weight: 500;
		text-transform: uppercase;
		letter-spacing: 0.07em;
	}
	.totals b {
		font: 600 1.35rem/1.2 var(--font-display);
		font-variant-numeric: tabular-nums;
	}
	.bars {
		display: flex;
		gap: 6px;
		height: 64px;
	}
	.col {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		font-size: 0.68rem;
		color: var(--faint);
	}
	.col.today {
		color: var(--text);
		font-weight: 600;
	}
	.col .track {
		flex: 1;
		width: 100%;
		display: flex;
		align-items: flex-end;
		background: var(--surface-2);
		border-radius: 5px;
		overflow: hidden;
	}
	.bar {
		width: 100%;
		background: var(--heat-2);
		border-radius: 5px;
		transition: height 0.3s;
	}
	.today .bar {
		background: var(--accent);
	}

	h4 {
		margin: 16px 0 4px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: 0.88rem;
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 1px 0 1px 6px;
		border-radius: 8px;
	}
	li:hover {
		background: var(--surface-2);
	}
	.dot {
		width: 7px;
		height: 7px;
		flex: none;
		border-radius: 50%;
		background: var(--info);
	}
	.dot.pomo {
		background: var(--accent);
	}
	.lbl {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		font-size: 0.78rem;
		white-space: nowrap;
	}
	.dur {
		font-variant-numeric: tabular-nums;
		min-width: 3.2em;
		text-align: right;
		white-space: nowrap;
	}
	.x {
		width: 28px;
		min-height: 28px;
		color: var(--muted);
		opacity: 0;
	}
	li:hover .x,
	.x:focus-visible {
		opacity: 1;
	}
	@media (hover: none) {
		.x {
			opacity: 0.6;
		}
	}
</style>
