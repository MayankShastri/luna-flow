<script>
	/** Friendly empty state: icon, title, text, optional action (children). */
	/** @type {{ icon?: any, title: string, text?: string, children?: import('svelte').Snippet }} */
	let { icon: Icon = null, title, text = '', children } = $props();
</script>

<div class="empty">
	{#if Icon}<span class="ic"><Icon size={22} /></span>{/if}
	<p class="t">{title}</p>
	{#if text}<p class="x">{text}</p>{/if}
	{@render children?.()}
</div>

<style>
	.empty { display: grid; justify-items: center; gap: 6px; padding: 32px 16px; text-align: center; }
	.ic { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: var(--tint-soft, var(--accent-soft)); color: var(--tint, var(--accent)); margin-bottom: 6px; }
	.t { margin: 0; font-weight: 600; }
	.x { margin: 0 0 8px; color: var(--muted); font-size: var(--fs-sm); max-width: 38ch; }
</style>
