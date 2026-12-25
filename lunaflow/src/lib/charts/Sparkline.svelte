<script>
	// Tiny trend line: history in the de-emphasis ink, the current point in the accent.
	/** @type {{values:number[], label:string, height?:number}} */
	let { values, label, height = 28 } = $props();
	let width = $state(0);
	let max = $derived(Math.max(...values, 1e-9));
	const px = (/** @type {number} */ i) => 4 + (i / Math.max(values.length - 1, 1)) * (width - 8);
	const py = (/** @type {number} */ v) => height - 4 - (v / max) * (height - 8);
	let d = $derived(values.map((v, i) => `${i ? 'L' : 'M'}${px(i)},${py(v)}`).join(''));
</script>

<div class="spark" bind:clientWidth={width} style:height="{height}px">
	{#if width && values.length}
		<svg {width} {height} role="img" aria-label={label}>
			<path {d} />
			<circle cx={px(values.length - 1)} cy={py(values[values.length - 1])} r="3.5" />
		</svg>
	{/if}
</div>

<style>
	.spark { min-width: 0; }
	svg { display: block; overflow: visible; }
	path { fill: none; stroke: var(--faint); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
	circle { fill: var(--tint); stroke: var(--surface); stroke-width: 2; }
</style>
