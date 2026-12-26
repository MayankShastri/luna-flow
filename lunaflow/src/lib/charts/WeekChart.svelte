<script>
	// Single-series chart over time: thin bars or a 2px line with a 10% area wash, one y-axis from 0.
	// Hover/arrow keys show the value; a visually hidden table carries every value for screen readers.
	import { ticks } from './format.js';

	/**
	 * @type {{
	 *   points: {label:string, tip:string, value:number}[],
	 *   kind?: 'bar'|'area',
	 *   format?: (v:number) => string,
	 *   max?: number,
	 *   integer?: boolean,
	 *   name: string,
	 *   height?: number
	 * }}
	 */
	let { points, kind = 'bar', format = (v) => String(v), max, integer = false, name, height = 170 } = $props();

	const M = { top: 18, right: 12, bottom: 24, left: 36 };
	let width = $state(0);
	let hover = $state(-1);

	let yTicks = $derived(ticks(max ?? Math.max(...points.map((p) => p.value)), integer));
	let yMax = $derived(yTicks[yTicks.length - 1]);
	let plotW = $derived(Math.max(0, width - M.left - M.right));
	let plotH = $derived(height - M.top - M.bottom);
	let band = $derived(points.length ? plotW / points.length : 0);
	let barW = $derived(Math.min(28, Math.max(3, band * 0.58)));
	const x = (/** @type {number} */ i) => M.left + band * (i + 0.5);
	const y = (/** @type {number} */ v) => M.top + plotH - (v / yMax) * plotH;

	// Every k-th x label so they never collide; always keep the latest.
	let every = $derived(Math.max(1, Math.ceil(46 / Math.max(band, 1))));

	/** Column with a 4px rounded data end and a square baseline. */
	function bar(/** @type {number} */ i, /** @type {number} */ v) {
		const h = Math.max(0, y(0) - y(v)), w = barW, x0 = x(i) - w / 2, top = y(v);
		const r = Math.min(4, w / 2, h);
		return `M${x0},${top + h}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + w - r}Q${x0 + w},${top} ${x0 + w},${top + r}V${top + h}Z`;
	}
	let line = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(''));
	let area = $derived(points.length ? `${line}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : '');

	/** @param {PointerEvent} e */
	function move(e) {
		const r = /** @type {SVGElement} */ (e.currentTarget).getBoundingClientRect();
		const i = Math.floor((e.clientX - r.left - M.left) / band);
		hover = i >= 0 && i < points.length ? i : -1;
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
		if (!d) return;
		e.preventDefault();
		hover = Math.min(points.length - 1, Math.max(0, (hover < 0 ? points.length : hover) + d));
	}
	let last = $derived(points.length - 1);
</script>

<div class="chart" bind:clientWidth={width}>
	{#if width}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
		<svg
			{width}
			{height}
			role="application"
			aria-roledescription="chart"
			tabindex="0"
			aria-label="{name}. Arrow keys read each week."
			onpointermove={move}
			onpointerleave={() => (hover = -1)}
			onkeydown={key}
			onblur={() => (hover = -1)}
		>
			{#each yTicks as t}
				<line class="grid" x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} />
				<text class="axis num" x={M.left - 8} y={y(t) + 3.5} text-anchor="end">{format(t)}</text>
			{/each}
			{#each points as p, i}
				{#if (last - i) % every === 0}
					<text class="axis" x={x(i)} y={height - 6} text-anchor="middle">{p.label}</text>
				{/if}
			{/each}

			{#if kind === 'bar'}
				{#each points as p, i}
					<path class="bar" class:on={hover === i} d={bar(i, p.value)} />
				{/each}
			{:else}
				<path class="area" d={area} />
				<path class="line" d={line} />
				{#if hover >= 0}
					<line class="cross" x1={x(hover)} x2={x(hover)} y1={M.top} y2={y(0)} />
				{/if}
				{#each points as p, i}
					{#if i === last || i === hover}
						<circle class="dot" cx={x(i)} cy={y(p.value)} r="4" />
					{/if}
				{/each}
			{/if}

			<!-- Direct label on the latest value only; the rest live in hover + table. -->
			{#if hover !== last && points.length}
				<text class="label num" x={x(last)} y={y(points[last].value) - 7} text-anchor="middle">{format(points[last].value)}</text>
			{/if}
		</svg>

		{#if hover >= 0}
			{@const p = points[hover]}
			<div class="tip" aria-live="polite" style:left="{Math.min(Math.max(x(hover) - 60, 0), width - 130)}px" style:top="{Math.max(0, y(p.value) - 52)}px">
				<b>{format(p.value)}</b>
				<span class="muted">{p.tip}</span>
			</div>
		{/if}
	{/if}

	<div class="sr">
		<table>
			<caption>{name}</caption>
			<tbody>
				{#each points as p}<tr><th scope="row">{p.tip}</th><td>{format(p.value)}</td></tr>{/each}
			</tbody>
		</table>
	</div>
</div>

<style>
	.chart { position: relative; min-width: 0; }
	svg { display: block; overflow: visible; border-radius: 4px; }
	.grid { stroke: var(--line); stroke-width: 1; shape-rendering: crispEdges; }
	.axis { fill: var(--muted); font-size: 11px; }
	.num { font-variant-numeric: tabular-nums; }
	.label { fill: var(--text); font-size: 11.5px; font-weight: 600; }
	.bar { fill: var(--tint); transition: fill 0.12s, d 0.3s ease; }
	.bar.on { fill: var(--tint-strong); }
	.area { fill: var(--tint); fill-opacity: 0.1; }
	.line { fill: none; stroke: var(--tint); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
	.cross { stroke: var(--line-strong); stroke-width: 1; }
	.dot { fill: var(--tint); stroke: var(--surface); stroke-width: 2; }
	.tip {
		position: absolute;
		pointer-events: none;
		display: grid;
		min-width: 110px;
		box-sizing: border-box;
		background: var(--surface-2);
		border: 1px solid var(--line-strong);
		border-radius: 8px;
		padding: 5px 9px;
		font-size: 0.78rem;
		line-height: 1.35;
		box-shadow: var(--shadow);
	}
	.tip b { font-size: 0.95rem; font-weight: 600; }
	.sr {
		position: absolute;
		top: 0;
		left: 0;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
