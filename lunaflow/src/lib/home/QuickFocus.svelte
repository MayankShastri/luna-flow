<script>
	// Quick focus: start/stop a session on the first timer widget, live clock, and the last 7 days of focus.
	import { Play, Square, Watch } from '@lucide/svelte';
	import { api } from '$lib/api.js';
	import WeekChart from '$lib/charts/WeekChart.svelte';
	import { fmtDate, fmtMins } from '$lib/charts/format.js';

	/** @type {{ timer: {id:number, work:number, running: any}, week: {date:string, mins:number}[] }} */
	let { timer, week } = $props();

	let label = $state('');
	let err = $state('');
	let now = $state(Date.now());
	$effect(() => {
		if (!timer.running) return;
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});

	let run = $derived(timer.running);
	let pomodoro = $derived(run?.mode === 'structured');
	let elapsed = $derived(run ? Math.max(0, now - Date.parse(run.start)) : 0);
	let shown = $derived(pomodoro ? timer.work * 60000 - elapsed : elapsed);
	let pct = $derived(pomodoro ? Math.min(100, (elapsed / (timer.work * 60000)) * 100) : 0);

	// A pomodoro that runs out while Home is open gets closed (the server caps it at the work period anyway).
	let stopping = false;
	$effect(() => {
		if (pomodoro && shown <= 0 && !stopping) {
			stopping = true;
			act('stop').finally(() => (stopping = false));
		}
	});

	/** @param {string} op @param {any} [args] */
	function act(op, args = {}) {
		err = '';
		return api({ id: timer.id, op, args }).catch((e) => (err = e.message));
	}
	/** @param {'structured'|'freerun'} mode */
	function start(mode) {
		act('start', { mode, label });
		label = '';
	}

	const clock = (/** @type {number} */ ms) => {
		const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600);
		const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
		return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
	};
	let total = $derived(week.reduce((s, d) => s + d.mins, 0));
	let points = $derived(
		week.map((d) => ({ label: fmtDate(d.date, { weekday: 'narrow' }), tip: fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'short' }), value: d.mins }))
	);
</script>

{#if run}
	<div class="run">
		<div class="clock" style:--p="{pct}%" class:pomo={pomodoro}>
			<span class="time" aria-live="off">{clock(shown)}</span>
			<span class="mode">{pomodoro ? 'Pomodoro · remaining' : 'Stopwatch'}</span>
		</div>
		<div class="info">
			<p class="lbl">{run.label || 'Focus session'}</p>
			<button class="stop" onclick={() => act('stop')}><Square size={14} /> Stop</button>
		</div>
	</div>
{:else}
	<div class="idle">
		<input bind:value={label} placeholder="What are you focusing on?" aria-label="Session label" onkeydown={(e) => e.key === 'Enter' && start('structured')} />
		<div class="btns">
			<button class="primary" onclick={() => start('structured')}><Play size={14} /> {timer.work} min pomodoro</button>
			<button onclick={() => start('freerun')} title="Open-ended stopwatch"><Watch size={14} /> Stopwatch</button>
		</div>
	</div>
{/if}
{#if err}<p class="err">{err}</p>{/if}

<div class="week">
	<p class="wk"><span>Last 7 days</span> <b>{fmtMins(total)}</b></p>
	<WeekChart {points} name="Focus minutes, last 7 days" format={fmtMins} height={130} />
</div>

<style>
	.idle { display: grid; gap: 10px; }
	.idle input { width: 100%; min-height: 40px; }
	.btns { display: flex; gap: 8px; flex-wrap: wrap; }
	.btns button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 6px 14px; flex: 1; justify-content: center; white-space: nowrap; }
	.btns .primary { background: var(--tint); border-color: var(--tint); color: var(--on-accent); }

	.run { display: flex; align-items: center; gap: 16px; padding: 14px; border-radius: 12px; background: var(--tint-soft); }
	.clock {
		display: grid;
		gap: 2px;
		padding: 0 4px;
		flex: none;
	}
	.time { font-size: var(--fs-2xl); font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--text); }
	.mode { font-size: var(--fs-xs); color: var(--muted); }
	.clock.pomo .time { background: linear-gradient(90deg, var(--tint) var(--p), var(--text) var(--p)); -webkit-background-clip: text; background-clip: text; color: transparent; }
	.info { flex: 1; min-width: 0; display: grid; gap: 8px; justify-items: end; }
	.lbl { margin: 0; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.stop { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; }
	.stop:hover { border-color: var(--bad); color: var(--bad); }
	.err { margin: 8px 0 0; color: var(--bad); font-size: var(--fs-sm); }

	.week { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
	.wk { margin: 0 0 6px; display: flex; justify-content: space-between; font-size: var(--fs-sm); color: var(--muted); }
	.wk b { color: var(--text); font-variant-numeric: tabular-nums; }
</style>
