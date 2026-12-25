<script>
	// Last N weeks as a Mon-start calendar; each day wears its mood emoji on a diverging wash
	// (warm section tint = good, grey = normal, cool blue = low). Emoji + tooltip mean colour is never the only cue.
	import { score, face, word } from './mood.js';
	import { fmtDate } from '$lib/charts/format.js';

	/** @type {{ moods: Record<string, string>, today: string, weeks?: number }} */
	let { moods, today, weeks = 5 } = $props();

	const add = (/** @type {string} */ ymd, /** @type {number} */ n) => new Date(Date.parse(ymd) + n * 864e5).toISOString().slice(0, 10);
	let cells = $derived.by(() => {
		const dow = (new Date(today + 'T12:00:00').getDay() + 6) % 7;
		const start = add(today, -dow - (weeks - 1) * 7);
		return Array.from({ length: weeks * 7 }, (_, i) => {
			const date = add(start, i);
			return { date, mood: moods[date] ?? null, future: date > today };
		});
	});
</script>

<div class="cal">
	{#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d}<span class="wd" aria-hidden="true">{d}</span>{/each}
	{#each cells as c (c.date)}
		{@const label = `${fmtDate(c.date, { weekday: 'long', day: 'numeric', month: 'short' })}: ${c.mood ? word(c.mood) : c.future ? 'ahead' : 'no entry'}`}
		<span class="day s{score(c.mood)}" class:future={c.future} class:today={c.date === today} title={label} role="img" aria-label={label}>
			<span class="num">{Number(c.date.slice(8))}</span>
			{#if c.mood}<span class="face">{face(c.mood)}</span>{/if}
		</span>
	{/each}
</div>

<style>
	.cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
	.wd { text-align: center; font-size: var(--fs-xs); color: var(--faint); font-weight: 600; padding-bottom: 2px; }
	.day {
		position: relative;
		aspect-ratio: 1;
		border-radius: 10px;
		display: grid;
		place-items: center;
		background: var(--surface-2);
		min-width: 0;
	}
	.num { position: absolute; top: 4px; left: 6px; font-size: 10px; color: var(--faint); font-variant-numeric: tabular-nums; }
	.face { font-size: clamp(1rem, 2.2vw, 1.35rem); line-height: 1; }
	.s5 { background: color-mix(in srgb, var(--tint) 42%, var(--surface-2)); }
	.s4 { background: color-mix(in srgb, var(--tint) 20%, var(--surface-2)); }
	.s3 { background: var(--surface-3); }
	.s2 { background: color-mix(in srgb, hsl(215 70% 60%) 20%, var(--surface-2)); }
	.s1 { background: color-mix(in srgb, hsl(215 70% 60%) 42%, var(--surface-2)); }
	.s5 .num, .s4 .num, .s2 .num, .s1 .num { color: var(--muted); }
	.future { background: transparent; box-shadow: inset 0 0 0 1px var(--line); }
	.today { box-shadow: inset 0 0 0 2px var(--tint); }
</style>
