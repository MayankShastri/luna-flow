<script>
	/**
	 * Standard app page: coloured header + roomy content column.
	 * Children render inside; `actions` renders top-right of the header.
	 * Sets --hue for everything inside, so --tint / --tint-soft follow the section colour.
	 */
	/** @type {{ title: string, subtitle?: string, icon?: any, hue?: number, wide?: boolean, actions?: import('svelte').Snippet | null, children?: import('svelte').Snippet }} */
	let { title, subtitle = '', icon: Icon = null, hue = 258, wide = false, actions = null, children } = $props();
</script>

<svelte:head><title>{title} · Mycelial Hub</title></svelte:head>

<div class="page" class:wide style:--hue={hue}>
	<header>
		{#if Icon}<span class="badge"><Icon size={22} /></span>{/if}
		<div class="titles">
			<h1>{title}</h1>
			{#if subtitle}<p>{subtitle}</p>{/if}
		</div>
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</header>
	{@render children?.()}
</div>

<style>
	.page {
		--tint: hsl(var(--hue) 72% 64%);
		--tint-soft: hsl(var(--hue) 72% 64% / 0.14);
		width: 100%;
		box-sizing: border-box;
		padding: 20px 32px 72px;
		display: grid;
		gap: 22px;
		align-content: start;
	}
	.wide { width: 100%; }
	header {
		display: flex;
		align-items: center;
		gap: 16px;
		flex-wrap: wrap;
		margin-bottom: 4px;
	}
	.badge {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 14px;
		color: var(--tint);
		background: linear-gradient(135deg, hsl(var(--hue) 72% 64% / 0.24), hsl(var(--hue) 72% 64% / 0.08));
		box-shadow: inset 0 0 0 1px hsl(var(--hue) 72% 64% / 0.25);
		flex: none;
	}
	.titles { flex: 1; min-width: 200px; }
	h1 { margin: 0; font-size: var(--fs-2xl); font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
	p { margin: 4px 0 0; color: var(--muted); font-size: var(--fs-base); }
	.actions { display: flex; gap: 8px; flex-wrap: wrap; }
	@media (max-width: 700px) {
		.page { padding: 20px 16px 64px; gap: 18px; }
		.badge { width: 40px; height: 40px; border-radius: 12px; }
	}
	:global(:root[data-theme='light']) .page {
		--tint: hsl(var(--hue) 65% 45%);
		--tint-soft: hsl(var(--hue) 70% 50% / 0.1);
	}
</style>
