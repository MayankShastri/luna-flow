<script>
	import { Check, ChevronLeft, ChevronRight, Flame } from '@lucide/svelte';

	let { widget, call } = $props();

	/** @param {Date} d local date as YYYY-MM-DD */
	const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
	const todayStr = iso(new Date());

	let offset = $state(0);
	let habits = $derived(widget.config.items ?? []);
	let checked = $derived(new Set((widget.data?.checks ?? []).map((/** @type {any} */ c) => `${c.habit}|${c.day}`)));
	/** @type {Record<string, number>} */
	let streaks = $derived(widget.data?.streaks ?? {});
	let days = $derived.by(() => {
		const d = new Date();
		d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7); // Monday
		return Array.from({ length: 7 }, (_, i) => {
			const x = new Date(d);
			x.setDate(d.getDate() + i);
			return { day: iso(x), label: x.toLocaleDateString(undefined, { weekday: 'narrow' }), date: x.getDate(), x };
		});
	});
	const fmt = (/** @type {Date} */ x) => x.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	let range = $derived(`${fmt(days[0].x)} – ${fmt(days[6].x)}`);
	const count = (/** @type {string} */ h) => days.filter((d) => checked.has(`${h}|${d.day}`)).length;
	let overall = $derived(habits.length ? Math.round((habits.reduce((s, h) => s + count(h), 0) / (habits.length * 7)) * 100) : 0);
	let doneToday = $derived(habits.filter((h) => checked.has(`${h}|${todayStr}`)).length);

	const toggle = (/** @type {string} */ habit, /** @type {string} */ day) => call('toggle', { habit, day });
</script>

{#if habits.length}
	<div class="habits">
		<!-- Phone: today's habits as big tappable chips -->
		<div class="today">
			<p class="label">Today <span class="faint">· {doneToday}/{habits.length}</span></p>
			{#each habits as h (h)}
				<label class="chip">
					<input type="checkbox" checked={checked.has(`${h}|${todayStr}`)} onchange={() => toggle(h, todayStr)} />
					<span class="box"><Check size={15} strokeWidth={3} /></span>
					<span class="name">{h}</span>
					{#if streaks[h]}<span class="streak" title="{streaks[h]}-day streak"><Flame size={13} />{streaks[h]}</span>{/if}
				</label>
			{/each}
		</div>

		<!-- Wide: week grid -->
		<div class="week">
			<div class="nav">
				<button class="ghost icon sm" onclick={() => offset--} aria-label="Previous week"><ChevronLeft size={16} /></button>
				<span class="range">{range}</span>
				<button class="ghost icon sm" onclick={() => offset++} aria-label="Next week"><ChevronRight size={16} /></button>
				{#if offset}<button class="ghost sm now" onclick={() => (offset = 0)}>This week</button>{/if}
			</div>
			<div class="grid" role="table" aria-label="Habits this week">
				<div class="row head" role="row">
					<span role="columnheader" class="hname"><span class="sr">Habit</span></span>
					{#each days as d (d.day)}
						<span role="columnheader" class="dh" class:is-today={d.day === todayStr} aria-label={d.day}>
							<span>{d.label}</span><b>{d.date}</b>
						</span>
					{/each}
				</div>
				{#each habits as h (h)}
					<div class="row" role="row">
						<span role="rowheader" class="hname" title={h}>
							<span class="name">{h}</span>
							{#if streaks[h]}<span class="streak" title="{streaks[h]}-day streak"><Flame size={12} />{streaks[h]}</span>{/if}
						</span>
						{#each days as d (d.day)}
							<span role="cell" class="cell" class:is-today={d.day === todayStr}>
								<label class="tick">
									<input type="checkbox" checked={checked.has(`${h}|${d.day}`)} onchange={() => toggle(h, d.day)} aria-label="{h} on {d.day}" />
									<span class="box"><Check size={13} strokeWidth={3} /></span>
								</label>
							</span>
						{/each}
					</div>
				{/each}
			</div>
		</div>

		<div class="overall">
			<span class="muted">{offset ? 'That week' : 'This week'}</span>
			<div class="bar" role="progressbar" aria-label="Week completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow={overall}>
				<span style="width: {overall}%"></span>
			</div>
			<b>{overall}%</b>
		</div>
	</div>
{:else}
	<p class="empty muted">No habits yet — add some in edit mode.</p>
{/if}

<style>
	.habits {
		display: grid;
		gap: 12px;
	}
	.label {
		margin: 0 0 2px;
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
	}

	/* shared checkbox: hidden native input + custom rounded square */
	input[type='checkbox'] {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		margin: 0;
		pointer-events: none;
	}
	.box {
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: 7px;
		border: 1.5px solid var(--line-strong);
		background: var(--surface-2);
		color: transparent;
		box-sizing: border-box;
		transition: background 0.15s, border-color 0.15s, color 0.15s;
		flex: none;
	}
	.box :global(svg) {
		transform: scale(0.4);
		transition: transform 0.18s cubic-bezier(0.3, 1.6, 0.6, 1);
	}
	label:hover .box {
		border-color: var(--accent);
	}
	input:checked + .box {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
		animation: pop 0.25s ease-out;
	}
	input:checked + .box :global(svg) {
		transform: scale(1);
	}
	input:focus-visible + .box {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	@keyframes pop {
		50% { transform: scale(1.18); }
	}

	.streak {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--warn);
		font-variant-numeric: tabular-nums;
		flex: none;
	}

	/* phone chips */
	.today {
		display: none;
		gap: 8px;
	}
	.chip {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 52px;
		padding: 0 14px;
		border-radius: 12px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: background 0.15s, border-color 0.15s;
	}
	.chip .box {
		width: 26px;
		height: 26px;
		border-radius: 8px;
	}
	.chip .name {
		flex: 1;
		min-width: 0;
		font-weight: 500;
	}
	.chip:has(input:checked) {
		background: var(--accent-soft);
		border-color: color-mix(in srgb, var(--accent) 35%, transparent);
	}
	.chip:has(input:checked) .name {
		color: var(--muted);
	}

	/* week grid */
	.nav {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-bottom: 6px;
	}
	.range {
		font-size: 0.85rem;
		font-weight: 500;
		min-width: 0;
		white-space: nowrap;
	}
	.sm {
		min-height: 28px;
		width: 28px;
		color: var(--muted);
	}
	.now {
		width: auto;
		padding: 0 8px;
		margin-left: auto;
		font-size: 0.8rem;
		color: var(--accent);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(70px, 1fr) repeat(7, minmax(26px, 38px));
		align-items: center;
		column-gap: 2px;
	}
	.row + .row {
		border-top: 1px solid var(--line);
	}
	.head {
		border: 0;
	}
	.hname {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		padding-right: 6px;
		font-size: 0.875rem;
	}
	.hname .name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dh {
		display: grid;
		justify-items: center;
		font-size: 0.7rem;
		line-height: 1.2;
		color: var(--faint);
		padding: 4px 0;
		border-radius: 8px 8px 0 0;
	}
	.dh b {
		font-weight: 600;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.is-today {
		background: var(--accent-soft);
	}
	.dh.is-today,
	.dh.is-today b {
		color: var(--accent);
	}
	.cell {
		display: grid;
		place-items: center;
		height: 38px;
	}
	.tick {
		position: relative;
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		cursor: pointer;
	}

	.overall {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 0.8rem;
	}
	.overall b {
		font-variant-numeric: tabular-nums;
		min-width: 3ch;
		text-align: right;
	}
	.bar {
		flex: 1;
		height: 6px;
		border-radius: 99px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		transition: width 0.3s ease;
	}
	.empty {
		margin: 0;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}

	/* small card: habit name on its own line above the 7 boxes */
	.habits {
		container-type: inline-size;
	}
	@container (max-width: 440px) {
		.row {
			grid-template-columns: repeat(7, minmax(0, 1fr));
		}
		.head .hname {
			display: none;
		}
		.row:not(.head) .hname {
			grid-column: 1 / -1;
			padding: 8px 2px 0;
		}
		.cell {
			height: 34px;
		}
	}
	@media (max-width: 640px) {
		.today {
			display: grid;
		}
		.week {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		input:checked + .box,
		.box :global(svg) {
			animation: none;
			transition: none;
		}
	}
</style>
