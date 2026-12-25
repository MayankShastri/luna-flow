<script>
	let { widget } = $props();
	let d = $derived(widget.data);
	let filter = $state('');
	let shown = $derived(
		(d?.notes ?? []).filter((/** @type {any} */ n) => `${n.folder}/${n.name}`.toLowerCase().includes(filter.trim().toLowerCase()))
	);

	const UNITS = /** @type {const} */ ([['y', 31536000], ['mo', 2592000], ['w', 604800], ['d', 86400], ['h', 3600], ['m', 60]]);
	/** @param {number} ms */
	function ago(ms) {
		const s = (Date.now() - ms) / 1000;
		for (const [u, n] of UNITS) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
		return 'just now';
	}
	/** @param {any} n */
	const href = (n) => `obsidian://open?vault=${encodeURIComponent(d.vault)}&file=${encodeURIComponent(n.file)}`;
</script>

{#if d?.error}
	<p class="muted">
		{d.error === 'unset' ? 'No Obsidian vault set.' : `Vault folder not found: ${d.root}.`}
		<a href="/settings">Set the vault path in Settings</a>
	</p>
{:else if d}
	<div class="head">
		<input bind:value={filter} placeholder="Filter notes…" aria-label="Filter notes" />
		<span class="faint">{d.count}{d.capped ? '+' : ''} notes in vault</span>
	</div>
	<ul>
		{#each shown as n (n.file)}
			<li>
				<a href={href(n)} title="Open {n.file} in Obsidian">
					<span class="name">{n.name}</span>
					{#if n.folder}<span class="folder faint">{n.folder}</span>{/if}
				</a>
				<span class="time faint" title={new Date(n.mtime).toLocaleString()}>{ago(n.mtime)}</span>
			</li>
		{:else}
			<li class="muted">{filter ? 'No matching notes' : 'No notes yet'}</li>
		{/each}
	</ul>
{/if}

<style>
	.head {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 8px;
	}
	.head input {
		flex: 1;
		min-width: 0;
	}
	.head span {
		font-size: 0.8rem;
		white-space: nowrap;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: baseline;
		gap: 8px;
		padding: 5px 0;
		border-top: 1px solid var(--line);
	}
	li:first-child {
		border-top: 0;
	}
	a {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: 8px;
		color: var(--text);
		text-decoration: none;
	}
	a:hover .name {
		color: var(--accent);
	}
	.name,
	.folder {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.folder,
	.time {
		font-size: 0.8rem;
	}
	.time {
		white-space: nowrap;
	}
	p a {
		color: var(--accent);
	}
</style>
