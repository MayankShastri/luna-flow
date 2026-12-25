<script>
	import { api } from '$lib/api.js';

	let { data } = $props();
	let s = $derived(data.settings);
	const save = (key, value) => api({ op: 'settings', args: { [key]: value } });
	/** @type {any} null | 'testing' | { ok, url, documents?, error? } */
	let sm = $state(null);
	async function testSupermemory() {
		sm = 'testing';
		sm = await fetch('/api/graph/status').then((r) => r.json()).catch((e) => ({ ok: false, error: e.message }));
	}
	const ACCENTS = [['purple', '258'], ['blue', '212'], ['teal', '172'], ['rose', '348'], ['amber', '32']];
</script>

<svelte:head><title>Settings · Mycelial Hub</title></svelte:head>

<div class="wrap">
	<h2>Settings</h2>

	<section>
		<h3>You</h3>
		<label>Your name <span class="faint">(for the greeting)</span>
			<input value={s.name} onchange={(e) => save('name', e.currentTarget.value.trim())} />
		</label>
	</section>

	<section>
		<h3>Look</h3>
		<div class="row">
			<span>Theme</span>
			<div class="seg" role="group" aria-label="Theme">
				{#each ['dark', 'midnight', 'void', 'light', 'moonlight'] as t}
					<button class:sel={s.theme === t} aria-pressed={s.theme === t} onclick={() => save('theme', t)}>{t}</button>
				{/each}
			</div>
		</div>
		<div class="row">
			<span>Accent</span>
			<div class="swatches" role="group" aria-label="Accent colour">
				{#each ACCENTS as [name, h]}
					<button class="swatch" class:sel={s.accent === name} style:--h={h} aria-label={name} aria-pressed={s.accent === name} onclick={() => save('accent', name)}></button>
				{/each}
			</div>
		</div>
	</section>

	<section>
		<h3>Semester</h3>
		<label>Name <input value={s.semester_name} placeholder="e.g. Sem 3 · 2026" onchange={(e) => save('semester_name', e.currentTarget.value.trim())} /></label>
		<div class="two">
			<label>Starts <input type="date" value={s.semester_start} onchange={(e) => save('semester_start', e.currentTarget.value)} /></label>
			<label>Ends <input type="date" value={s.semester_end} onchange={(e) => save('semester_end', e.currentTarget.value)} /></label>
		</div>
	</section>

	<section>
		<h3>Obsidian</h3>
		<label>Vault folder <span class="faint">(absolute path, for the notes widget)</span>
			<input value={s.vault_path} placeholder="C:\Users\you\Documents\Vault" onchange={(e) => save('vault_path', e.currentTarget.value.trim())} />
		</label>
	</section>

	<section>
		<h3>Books (mdBook)</h3>
		<label>Books folder <span class="faint">(absolute path containing mdBook folders)</span>
			<input value={s.books_path} placeholder="C:\Users\you\Documents\systems-books" onchange={(e) => save('books_path', e.currentTarget.value.trim())} />
		</label>
	</section>

	<section>
		<h3>Supermemory</h3>
		<label>Server URL <span class="faint">(blank = http://localhost:6767; key is read from ~/.supermemory/api-key)</span>
			<input value={s.supermemory_url} placeholder="http://localhost:6767" onchange={(e) => save('supermemory_url', e.currentTarget.value.trim())} />
		</label>
		<div class="row">
			<button onclick={testSupermemory} disabled={sm === 'testing'}>{sm === 'testing' ? 'Testing…' : 'Test connection'}</button>
			{#if sm && sm !== 'testing'}
				<span class="status" class:ok={sm.ok} role="status">
					{sm.ok ? `Connected to ${sm.url} · ${sm.documents} documents` : `${sm.error}`}
				</span>
			{/if}
		</div>
	</section>
</div>

<style>
	.wrap { max-width: 640px; margin: 0 auto; padding: 12px 32px 64px; }
	h2 { font-size: 1.25rem; }
	section {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 16px;
		margin-bottom: 16px;
		display: grid;
		gap: 12px;
	}
	h3 { margin: 0; font-size: 0.95rem; }
	label { display: grid; gap: 6px; font-size: 0.9rem; }
	.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
	.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
	.seg button { border: 0; border-radius: 0; background: transparent; text-transform: capitalize; min-width: 64px; }
	.seg .sel { background: var(--accent-soft); color: var(--accent); }
	.swatches { display: flex; gap: 8px; }
	.swatch { width: 28px; height: 28px; min-height: 0; padding: 0; border-radius: 50%; background: hsl(var(--h) 62% 58%); border: 2px solid transparent; }
	.swatch.sel { border-color: var(--text); }
	.status { flex: 1; font-size: var(--fs-sm); color: var(--bad); }
	.status.ok { color: var(--good); }
	@media (max-width: 700px) { .wrap { padding: 8px 16px 48px; } }
</style>
