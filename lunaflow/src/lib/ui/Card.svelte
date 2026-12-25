<script>
	/** Surface block. Optional header (icon + title + `action` snippet). `pad={false}` for edge-to-edge content. */
	/** @type {{ title?: string, icon?: any, action?: import('svelte').Snippet | null, pad?: boolean, hero?: boolean, class?: string, children?: import('svelte').Snippet }} */
	let { title = '', icon: Icon = null, action = null, pad = true, hero = false, class: cls = '', children } = $props();
</script>

<section class="card {cls}" class:pad class:hero aria-label={title || undefined}>
	{#if title || action}
		<header>
			{#if Icon}<span class="ic"><Icon size={16} /></span>{/if}
			{#if title}<h2>{title}</h2>{/if}
			{#if action}<div class="action">{@render action()}</div>{/if}
		</header>
	{/if}
	{@render children?.()}
</section>

<style>
	.card {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		min-width: 0;
		transition: border-color 0.2s;
	}
	.card:hover { border-color: var(--line-strong); }
	.pad { padding: 20px 22px; }
	.hero { background: var(--surface); }
	header { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; min-height: 28px; }
	.card:not(.pad) header { padding: 16px 20px 0; }
	.ic {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 8px;
		color: var(--tint, var(--accent));
		background: var(--tint-soft, var(--accent-soft));
		flex: none;
	}
	h2 { margin: 0; font-size: var(--fs-lg); font-weight: 650; letter-spacing: -0.01em; flex: 1; min-width: 0; }
	.action { display: flex; gap: 6px; align-items: center; }
	@media (max-width: 700px) { .pad { padding: 16px; } }
</style>
