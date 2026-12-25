<script>
	import { onMount } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { ICONS, Plus, Search, Settings } from '$lib/icons.js';
	import { SECTIONS } from '$lib/nav.js';

	/** @type {{ open?: boolean, pages?: { id: number, name: string, icon: string }[] }} */
	let { open = $bindable(false), pages = [] } = $props();

	/** @typedef {{ section: string, icon: any, title: string, subtitle?: string, run: () => void | Promise<void> }} Row */

	/** @type {HTMLDialogElement} */
	let dialog;
	/** @type {HTMLUListElement} */
	let list;
	let q = $state('');
	let active = $state(0);
	let busy = $state(false);
	/** @type {{ kind: string, title: string, subtitle: string, page_id: number }[]} */
	let found = $state([]);
	let toast = $state('');
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let toastTimer;

	const KIND_PAGE = { todo: '/tasks', tracker: '/projects', class: '/calendar', event: '/calendar', journal: '/journal', reflection: '/journal' };
	const KIND_ICON = { todo: ICONS.check, tracker: ICONS.table, class: ICONS.calendar, event: ICONS.calendar, journal: ICONS.pen, reflection: ICONS.sparkles };

	/** Case-insensitive subsequence match: "hme" matches "Home". */
	const fuzzy = (/** @type {string} */ text, /** @type {string} */ query) => {
		let i = 0;
		const t = text.toLowerCase();
		for (const c of query.toLowerCase().replace(/\s+/g, '')) if ((i = t.indexOf(c, i) + 1) === 0) return false;
		return true;
	};

	let rows = $derived.by(() => {
		const query = q.trim();
		/** @type {Row[]} */
		const out = [];
		if (query)
			out.push({ section: 'Add', icon: Plus, title: `Add “${query}”`, subtitle: busy ? 'Adding…' : 'to-do, tracker or timetable — picked for you', run: () => add(query) });
		const places = [
			...SECTIONS.map((s) => ({ name: s.label, icon: s.icon, href: s.href })),
			...pages.map((p) => ({ name: p.name, icon: ICONS[p.icon] ?? ICONS.layout, href: `/p/${p.id}` })),
			{ name: 'Settings', icon: Settings, href: '/settings' }
		];
		for (const p of places)
			if (!query || fuzzy(p.name, query)) out.push({ section: 'Go to', icon: p.icon, title: p.name, run: () => go(p.href) });
		if (query)
			for (const f of found)
				out.push({ section: 'Found', icon: KIND_ICON[/** @type {keyof KIND_ICON} */ (f.kind)] ?? Search, title: f.title, subtitle: f.subtitle, run: () => go(KIND_PAGE[/** @type {keyof KIND_PAGE} */ (f.kind)] ?? '/') });
		return out;
	});

	// Keep the native dialog in sync with the bindable prop (Ctrl+K in the layout toggles it).
	$effect(() => {
		if (open && !dialog.open) {
			dialog.showModal(); // focuses the [autofocus] input
		} else if (!open && dialog.open) dialog.close();
	});

	// Debounced search; a later query aborts the earlier request.
	$effect(() => {
		const query = q.trim();
		if (!query) return;
		const ctrl = new AbortController();
		const t = setTimeout(async () => {
			try {
				const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
				if (res.ok) found = await res.json();
			} catch {}
		}, 120);
		return () => (clearTimeout(t), ctrl.abort());
	});

	$effect(() => {
		list?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
	});

	// ?palette or ?palette=<text> opens the palette on load (handy for screenshots / deep links).
	onMount(() => {
		const p = new URLSearchParams(location.search).get('palette');
		if (p === null) return;
		open = true;
		q = p;
	});

	/** @param {string} href */
	function go(href) {
		open = false;
		goto(href);
	}

	/** @param {string} msg */
	function show(msg) {
		toast = msg;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 4000);
	}

	/** @param {string} text */
	async function add(text) {
		if (busy) return;
		busy = true;
		try {
			const res = await fetch('/api/quickadd', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text })
			});
			const out = await res.json().catch(() => null);
			if (!res.ok) throw new Error(out?.message ?? res.statusText);
			const a = out.args ?? {};
			const details = [a.bucket, a.due ?? a.day, a.time, a.priority && `${a.priority} priority`].filter(Boolean).join(', ');
			show(`Added to ${out.target.title}${details ? ` (${details})` : ''}${out.note ? ` — ${out.note}` : ''}`);
			open = false;
			await invalidateAll();
		} catch (err) {
			show(`Couldn't add: ${/** @type {Error} */ (err).message}`);
		} finally {
			busy = false;
		}
	}

	/** @param {KeyboardEvent} e */
	function onkeydown(e) {
		const n = rows.length;
		if (!n) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
		} else if (e.key === 'Enter' && !e.isComposing) {
			e.preventDefault();
			rows[Math.min(active, n - 1)]?.run();
		}
	}
</script>

<dialog
	bind:this={dialog}
	aria-label="Search or add"
	onclose={() => {
		open = false;
		q = '';
		found = [];
		active = 0;
	}}
	onclick={(e) => e.target === dialog && (open = false)}
>
	<div class="panel">
		<div class="field">
			<Search size={18} />
			<!-- svelte-ignore a11y_autofocus -->
			<input
				autofocus
				bind:value={q}
				oninput={() => (active = 0)}
				{onkeydown}
				placeholder="Search or add…"
				role="combobox"
				aria-expanded="true"
				aria-controls="palette-list"
				aria-activedescendant="palette-{active}"
				autocomplete="off"
				spellcheck="false"
			/>
			<kbd>esc</kbd>
		</div>

		{#if !q.trim()}
			<p class="hint">Type to add a task, event or project — e.g. ‘ML report due friday high priority’</p>
		{/if}

		<ul id="palette-list" role="listbox" bind:this={list}>
			{#each rows as row, i}
				{#if i === 0 || rows[i - 1].section !== row.section}
					<li class="section" role="presentation">{row.section}</li>
				{/if}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="palette-{i}"
					data-i={i}
					role="option"
					aria-selected={i === active}
					class:active={i === active}
					onmousemove={() => (active = i)}
					onclick={row.run}
				>
					<span class="ic"><row.icon size={16} /></span>
					<span class="title">{row.title}</span>
					{#if row.subtitle}<span class="sub">{row.subtitle}</span>{/if}
				</li>
			{/each}
		</ul>

		<footer>
			<span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
			<span><kbd>↵</kbd> select</span>
			<span><kbd>esc</kbd> close</span>
		</footer>
	</div>
</dialog>

{#if toast}<p class="toast" role="status">{toast}</p>{/if}

<style>
	dialog {
		width: min(640px, calc(100vw - 24px));
		max-height: min(560px, 76vh);
		margin: 12vh auto auto;
		padding: 0;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 24px 64px rgb(0 0 0 / 0.35), var(--shadow);
		overflow: hidden;
	}
	dialog[open] {
		display: flex;
		animation: pop 0.14s ease-out;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.4);
		backdrop-filter: blur(4px);
	}
	@keyframes pop {
		from { opacity: 0; transform: translateY(-6px) scale(0.98); }
	}
	.panel {
		display: flex;
		flex-direction: column;
		width: 100%;
		min-height: 0;
	}
	.field {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 16px;
		border-bottom: 1px solid var(--line);
		color: var(--muted);
	}
	.field input {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		padding: 4px 0;
		font-size: 1.05rem;
		color: var(--text);
	}
	.field input:focus-visible {
		outline: none;
	}
	.hint {
		margin: 10px 16px 0;
		font-size: 0.85rem;
		color: var(--faint);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 6px;
		overflow-y: auto;
		flex: 1;
		min-height: 0;
	}
	.section {
		padding: 10px 10px 4px;
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--faint);
	}
	[role='option'] {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: 8px;
		cursor: pointer;
		min-height: 38px;
		box-sizing: border-box;
	}
	[role='option'].active {
		background: var(--accent-soft);
	}
	.ic {
		display: inline-grid;
		place-items: center;
		width: 26px;
		height: 26px;
		flex: none;
		border-radius: 6px;
		background: var(--surface-2);
		color: var(--muted);
	}
	.active .ic {
		color: var(--accent);
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sub {
		flex: none;
		max-width: 45%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.8rem;
		color: var(--faint);
	}
	footer {
		display: flex;
		gap: 16px;
		padding: 8px 16px;
		border-top: 1px solid var(--line);
		background: var(--surface-2);
		font-size: 0.78rem;
		color: var(--faint);
	}
	footer kbd + kbd {
		margin-left: 2px;
	}
	.toast {
		position: fixed;
		z-index: 50;
		left: 50%;
		bottom: 24px;
		transform: translateX(-50%);
		max-width: calc(100vw - 32px);
		margin: 0;
		padding: 10px 16px;
		border: 1px solid var(--line-strong);
		border-radius: 10px;
		background: var(--surface);
		box-shadow: var(--shadow);
		animation: pop 0.14s ease-out;
	}
	@media (max-width: 600px) {
		dialog {
			margin-top: 8px;
			max-height: calc(100dvh - 16px);
		}
		.sub {
			display: none;
		}
		footer {
			display: none;
		}
	}
</style>
