<script>
	import { moonPhase } from '$lib/moon.js';

	let { date = new Date(), size = 22 } = $props();
	let m = $derived(moonPhase(date));
	// Terminator: an ellipse whose x-radius shrinks to 0 at quarters. Waxing = lit on the right.
	let rx = $derived(Math.abs(Math.cos(2 * Math.PI * m.cycle)) * 10);
	let waxing = $derived(m.cycle < 0.5);
	let gibbous = $derived(m.lit > 0.5);
</script>

<svg width={size} height={size} viewBox="-11 -11 22 22" role="img" aria-label={m.name}>
	<title>{m.name} · {Math.round(m.lit * 100)}% lit</title>
	<circle r="10" fill="var(--moon-dark)" />
	<path
		d="M0,-10 A10,10 0 0 {waxing ? 1 : 0} 0,10 A{rx},10 0 0 {waxing === gibbous ? 1 : 0} 0,-10"
		fill="var(--moon-lit)"
	/>
	<circle r="10" fill="none" stroke="var(--line)" stroke-width="0.8" />
</svg>
