<script>
	/** Segmented control. options: [value, label][] (label may include a count). */
	/** @type {{ options: [any, string][], value?: any, label?: string }} */
	let { options, value = $bindable(), label = 'View' } = $props();
</script>

<div class="seg" role="tablist" aria-label={label}>
	{#each options as [v, text]}
		<button role="tab" aria-selected={value === v} class:sel={value === v} onclick={() => (value = v)}>{text}</button>
	{/each}
</div>

<style>
	.seg { display: inline-flex; padding: 3px; gap: 2px; background: var(--surface-2); border-radius: 10px; max-width: 100%; overflow-x: auto; }
	button { border: 0; background: transparent; color: var(--muted); border-radius: 8px; min-height: 30px; padding: 2px 12px; font-size: var(--fs-sm); font-weight: 500; white-space: nowrap; }
	button:hover { color: var(--text); background: transparent; }
	.sel { background: var(--surface); color: var(--text); box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / 0.2); }
</style>
