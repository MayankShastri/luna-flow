<script>
	// GitHub-style activity grid: columns = weeks (Mon-start), rows = Mon..Sun, fill = --heat-0..4.
	import { fmtDate, fmtMins } from './format.js';

	/** `head={false}` hides the streak line (for pages that show streaks as big numbers); `maxCell` caps the cell pitch in px. */
	/** @type {{cells: {date:string, level:number, habits:number, tasks:number, focus:number, concepts:number, future:boolean}[], active:number, current:number, longest:number, label?:string, head?:boolean, maxCell?:number}} */
	let { cells, active, current, longest, label = 'Activity', head = true, maxCell = 22 } = $props();

	const LEFT = 30, TOP = 18;
	let width = $state(0);
	let scroller = /** @type {HTMLDivElement|undefined} */ ($state());
	let sel = $state(-1);

	// Offset of the first cell within its week (Mon = 0).
	let off = $derived(cells.length ? (new Date(cells[0].date + 'T12:00:00').getDay() + 6) % 7 : 0);
	let cols = $derived(Math.ceil((cells.length + off) / 7));
	// Cells grow to fill wide cards (short ranges like a semester) but never shrink below GitHub's 11px + 3px gap.
	let step = $derived(Math.max(14, Math.min(maxCell, Math.floor((width - LEFT) / Math.max(cols, 1)))));
	let gap = $derived(step >= 20 ? 4 : 3);
	let size = $derived(step - gap);
	let svgW = $derived(LEFT + cols * step);
	let svgH = $derived(TOP + 7 * step);

	const pos = (/** @type {number} */ i) => ({ x: LEFT + Math.floor((i + off) / 7) * step, y: TOP + ((i + off) % 7) * step });

	// Month label on each column whose Monday starts a new month; a stub month at the left edge
	// (fewer than 3 columns before the next label) is dropped so labels never collide.
	let months = $derived.by(() => {
		const out = [];
		let prev = '';
		for (let c = 0; c < cols; c++) {
			const cell = cells[Math.max(0, c * 7 - off)];
			if (!cell) break;
			const m = cell.date.slice(0, 7);
			if (m !== prev) out.push({ c, x: LEFT + c * step, text: fmtDate(cell.date, { month: 'short' }) });
			prev = m;
		}
		return out.filter((m, i) => !out[i + 1] || out[i + 1].c - m.c >= 3);
	});

	// Start scrolled to the most recent week when the card is narrower than the grid.
	$effect(() => {
		svgW;
		const el = scroller;
		if (el) requestAnimationFrame(() => (el.scrollLeft = el.scrollWidth));
	});

	let tip = $derived(sel >= 0 ? cells[sel] : null);
	let tipPos = $derived(sel >= 0 ? pos(sel) : { x: 0, y: 0 });

	/** @param {PointerEvent} e */
	function over(e) {
		const i = Number(/** @type {Element} */ (e.target).getAttribute?.('data-i'));
		sel = Number.isInteger(i) && e.target instanceof SVGRectElement ? i : -1;
	}

	/** Arrow keys walk the grid: ←/→ a week, ↑/↓ a day. @param {KeyboardEvent} e */
	function key(e) {
		const d = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
		if (!d) return;
		e.preventDefault();
		const last = cells.findLastIndex((c) => !c.future);
		sel = Math.min(last, Math.max(0, (sel < 0 ? last : sel) + d));
	}
</script>

{#if head}
<div class="head">
	<span><b>{active}</b> active {active === 1 ? 'day' : 'days'}</span>
	<span><b>{current}</b> day current streak</span>
	<span><b>{longest}</b> day longest</span>
</div>
{/if}

<div class="scroll" bind:this={scroller} bind:clientWidth={width}>
	<div class="inner" style:width="{svgW}px">
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
		<svg
			width={svgW}
			height={svgH}
			role="application"
			aria-roledescription="chart"
			tabindex="0"
			aria-label="{label}: {active} active days, current streak {current}, longest {longest}. Use arrow keys to read days."
			onpointerover={over}
			onpointerleave={() => (sel = -1)}
			onkeydown={key}
			onblur={() => (sel = -1)}
		>
			{#each months as m}
				<text class="axis" x={m.x} y={11}>{m.text}</text>
			{/each}
			{#each [['Mon', 0], ['Wed', 2], ['Fri', 4]] as [t, r]}
				<text class="axis" x={0} y={TOP + Number(r) * step + size / 2 + 3.5}>{t}</text>
			{/each}
			{#each cells as c, i (c.date)}
				{@const p = pos(i)}
				<rect
					data-i={i}
					x={p.x}
					y={p.y}
					width={size}
					height={size}
					rx={size > 14 ? 3.5 : 2.5}
					class:future={c.future}
					class:sel={sel === i}
					style:fill={c.future ? 'transparent' : `var(--heat-${c.level})`}
				/>
			{/each}
		</svg>
		{#if tip}
			<div
				class="tip"
				aria-live="polite"
				style:left="{Math.min(Math.max(tipPos.x - 70, 0), svgW - 190)}px"
				style:top="{tipPos.y > svgH / 2 ? tipPos.y - 64 : tipPos.y + size + 6}px"
			>
				<div class="date">{fmtDate(tip.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
				{#if tip.future}
					<div class="muted">Still ahead</div>
				{:else if !(tip.habits || tip.tasks || tip.focus || tip.concepts)}
					<div class="muted">No activity</div>
				{:else}
					<div>
						<b>{tip.habits}</b> <span class="muted">{tip.habits === 1 ? 'habit' : 'habits'}</span> ·
						<b>{tip.tasks}</b> <span class="muted">{tip.tasks === 1 ? 'task' : 'tasks'}</span> ·
						<b>{fmtMins(tip.focus)}</b> <span class="muted">focus</span> ·
						<b>{tip.concepts}</b> <span class="muted">{tip.concepts === 1 ? 'concept' : 'concepts'}</span>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>

<div class="legend" aria-hidden="true">
	<span>Less</span>
	{#each [0, 1, 2, 3, 4] as l}<i style:background="var(--heat-{l})"></i>{/each}
	<span>More</span>
</div>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		font-size: 0.85rem;
		color: var(--muted);
		margin-bottom: 8px;
	}
	.head b { color: var(--text); font-weight: 600; }
	.scroll { overflow-x: auto; overflow-y: hidden; padding-bottom: 2px; }
	.inner { position: relative; }
	svg { display: block; outline-offset: 2px; border-radius: 4px; }
	.axis { fill: var(--muted); font-size: 11px; }
	rect { stroke: var(--surface); stroke-width: 0; }
	rect { transition: stroke-width 0.1s; }
	rect.future { stroke: var(--line-strong); stroke-width: 1; stroke-dasharray: 2 2; }
	rect.sel { stroke: var(--text); stroke-width: 1.5; }
	.tip {
		position: absolute;
		z-index: 2;
		width: max-content;
		max-width: 190px;
		box-sizing: border-box;
		pointer-events: none;
		background: var(--surface-2);
		border: 1px solid var(--line-strong);
		border-radius: 8px;
		padding: 6px 9px;
		font-size: 0.78rem;
		line-height: 1.4;
		box-shadow: var(--shadow);
	}
	.tip .date { color: var(--muted); margin-bottom: 1px; }
	.tip b { font-weight: 600; }
	.legend {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		margin-top: 6px;
		font-size: 0.75rem;
		color: var(--muted);
	}
	.legend span { margin: 0 4px; }
	.legend i { width: 11px; height: 11px; border-radius: 2.5px; }
</style>
