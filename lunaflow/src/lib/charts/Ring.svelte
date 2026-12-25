<script>
	// Progress ring: accent fill on a same-hue soft track, content centred inside.
	/** @type {{pct:number, size?:number, stroke?:number, label:string, children?: import('svelte').Snippet}} */
	let { pct, size = 72, stroke = 7, label, children } = $props();
	let r = $derived((size - stroke) / 2);
	let c = $derived(2 * Math.PI * r);
</script>

<div class="ring" style:width="{size}px" style:height="{size}px" role="img" aria-label={label}>
	<svg width={size} height={size} viewBox="0 0 {size} {size}">
		<circle class="track" cx={size / 2} cy={size / 2} {r} stroke-width={stroke} />
		{#if pct > 0}
		<circle
			class="fill"
			cx={size / 2}
			cy={size / 2}
			{r}
			stroke-width={stroke}
			stroke-dasharray="{(c * Math.min(100, Math.max(0, pct))) / 100} {c}"
			transform="rotate(-90 {size / 2} {size / 2})"
		/>
		{/if}
	</svg>
	<div class="in">{@render children?.()}</div>
</div>

<style>
	.ring { position: relative; flex: none; }
	svg { display: block; }
	circle { fill: none; }
	.track { stroke: var(--tint-soft); }
	.fill { stroke: var(--tint); stroke-linecap: round; transition: stroke-dasharray 0.4s ease; }
	.in { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; line-height: 1.1; }
</style>
