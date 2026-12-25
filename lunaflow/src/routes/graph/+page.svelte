<script>
	import { invalidateAll } from '$app/navigation';
	import { Waypoints, Unplug, FolderX, RotateCw } from '@lucide/svelte';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import GraphView from '$lib/graph/GraphView.svelte';

	let { data } = $props();
	let retrying = $state(false);
	async function retry() {
		retrying = true;
		await invalidateAll();
		retrying = false;
	}
	let subtitle = $derived(
		data.source === 'vault'
			? `Obsidian vault · ${data.target || 'no folder set'}`
			: data.demo
				? 'Supermemory · demo data'
				: `Supermemory · ${data.target}`
	);
</script>

{#snippet actions()}
	<nav class="seg" aria-label="Graph source">
		<a href={data.demo ? '/graph?demo=1' : '/graph'} aria-current={data.source === 'supermemory' ? 'page' : undefined}>Supermemory</a>
		<a href="/graph?source=vault" aria-current={data.source === 'vault' ? 'page' : undefined}>Obsidian vault</a>
	</nav>
{/snippet}

<Page title="Graph" {subtitle} icon={Waypoints} hue={258} wide {actions}>
	{#if data.graph && data.graph.nodes.length}
		<div class="stage">
			{#key `${data.source}:${data.demo}`}
				<GraphView nodes={data.graph.nodes} links={data.graph.links} source={data.source} />
			{/key}
			{#if data.demo}<span class="demo">Demo data — not your Supermemory</span>{/if}
		</div>
	{:else}
		<Card>
			{#if data.source === 'vault'}
				<Empty icon={FolderX} title={data.error ? "Can't read the vault" : 'No notes found'} text={data.error ?? `No Markdown files under ${data.target}.`}>
					<a class="btn" href="/settings">Set vault folder in Settings</a>
				</Empty>
			{:else if data.error}
				<Empty icon={Unplug} title="Supermemory isn't reachable" text={data.error.startsWith("Can't reach") ? `Nothing answered at ${data.target}.` : data.error}>
					<p class="how">Start it with <code>supermemory-server</code> (in <code>~/.supermemory</code>) or set its URL in <a href="/settings">Settings</a>.</p>
					<div class="row">
						<button class="primary" onclick={retry} disabled={retrying}><RotateCw size={15} /> {retrying ? 'Retrying…' : 'Retry'}</button>
						<a class="btn" href="/graph?source=vault">Show Obsidian vault instead</a>
						<a class="btn" href="/graph?demo=1">Preview with demo data</a>
					</div>
				</Empty>
			{:else}
				<Empty icon={Waypoints} title="Nothing in Supermemory yet" text="Add documents to Supermemory and they'll show up here as a graph.">
					<a class="btn" href="/graph?source=vault">Show Obsidian vault instead</a>
				</Empty>
			{/if}
		</Card>
	{/if}
</Page>

<style>
	.stage { position: relative; height: calc(100vh - 196px); min-height: 420px; }
	.demo {
		position: absolute; top: 12px; left: 12px; padding: 3px 10px; border-radius: 999px;
		font-size: var(--fs-xs); font-weight: 600; color: var(--warn);
		background: color-mix(in srgb, var(--warn) 14%, var(--surface)); border: 1px solid color-mix(in srgb, var(--warn) 35%, transparent);
		pointer-events: none;
	}
	.seg { display: inline-flex; padding: 3px; gap: 2px; background: var(--surface-2); border-radius: 10px; }
	.seg a { border-radius: 8px; padding: 5px 12px; font-size: var(--fs-sm); font-weight: 500; color: var(--muted); text-decoration: none; white-space: nowrap; }
	.seg a:hover { color: var(--text); }
	.seg a[aria-current] { background: var(--surface); color: var(--text); box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / 0.2); }
	.how { margin: 0 0 12px; font-size: var(--fs-sm); color: var(--muted); max-width: 46ch; }
	.how a { color: var(--accent); }
	code { font-size: 0.9em; padding: 1px 5px; border-radius: 5px; background: var(--surface-2); }
	.row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
	.row button { display: inline-flex; align-items: center; gap: 6px; }
	.btn {
		display: inline-flex; align-items: center; min-height: 34px; padding: 6px 12px; box-sizing: border-box;
		border: 1px solid var(--line); border-radius: 8px; background: var(--surface-2);
		color: var(--text); text-decoration: none; font-size: var(--fs-sm);
	}
	.btn:hover { border-color: var(--accent); }
	@media (max-width: 700px) {
		.stage { height: calc(100dvh - 250px); min-height: 380px; }
	}
</style>
