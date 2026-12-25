<script>
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import { sectionFor } from '$lib/nav.js';
	import { BookOpen, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, List, Search, PanelLeftClose, PanelLeftOpen } from '@lucide/svelte';

	const s = /** @type {any} */ (sectionFor('/books'));
	let { data } = $props();

	let bookFilter = $state('');
	let tocFilter = $state('');
	let tocOpen = $state(false);
	let tocHidden = $state(false);

	$effect(() => {
		if (localStorage.getItem('lunarflow:book-toc') === 'hidden') tocHidden = true;
	});

	function toggleToc() {
		tocHidden = !tocHidden;
		localStorage.setItem('lunarflow:book-toc', tocHidden ? 'hidden' : 'shown');
	}

	// Group books by folder for the shelf view
	let grouped = $derived.by(() => {
		const q = bookFilter.trim().toLowerCase();
		const list = (data.books ?? []).filter((/** @type {any} */ b) =>
			!q || b.title.toLowerCase().includes(q) || b.group.toLowerCase().includes(q) || b.description.toLowerCase().includes(q)
		);
		/** @type {Map<string, any[]>} */
		const map = new Map();
		for (const b of list) {
			const arr = map.get(b.group) ?? [];
			arr.push(b);
			map.set(b.group, arr);
		}
		return [...map.entries()];
	});

	let filteredToc = $derived.by(() => {
		if (!data.book) return [];
		const q = tocFilter.trim().toLowerCase();
		if (!q) return data.book.toc;
		return data.book.toc.filter((/** @type {any} */ item) => item.type === 'chapter' && item.title.toLowerCase().includes(q));
	});

	const chapterUrl = (/** @type {string} */ bookId, /** @type {string} */ chPath) =>
		`/books?book=${encodeURIComponent(bookId)}&chapter=${encodeURIComponent(chPath)}`;
</script>

<svelte:head>
	<title>{data.book ? `${data.book.title} · Books` : 'Books'} · Mycelial Hub</title>
</svelte:head>

{#if data.book}
	<div class="reader-shell" style:--hue={s.hue}>
		<div class="reader-grid" class:toc-hidden={tocHidden}>
			<aside class="toc" class:open={tocOpen} aria-label="Book contents">
				<div class="toc-top">
					<div class="toc-search">
						<Search size={14} />
						<input bind:value={tocFilter} placeholder="Filter chapters…" aria-label="Filter chapters" />
					</div>
					<button class="ghost icon toc-toggle" onclick={toggleToc} title="Hide contents" aria-label="Hide contents">
						<PanelLeftClose size={17} />
					</button>
				</div>
				<nav class="toc-list">
					{#each filteredToc as item}
						{#if item.type === 'part'}
							<p class="toc-part">{item.title}</p>
						{:else}
							{@const active = data.book.activeChapter?.path === item.path}
							<a
								href={chapterUrl(data.book.id, item.path)}
								class="toc-link"
								class:active
								style:--d={item.depth}
								onclick={() => (tocOpen = false)}
							>
								<span>{item.title}</span>
							</a>
						{/if}
					{/each}
				</nav>
			</aside>

			<main class="prose-wrap">
				<div class="reader-bar">
					{#if tocHidden}
						<button class="ghost icon toc-toggle" onclick={toggleToc} title="Show contents" aria-label="Show contents">
							<PanelLeftOpen size={17} />
						</button>
					{/if}
					<a class="back" href="/books"><ArrowLeft size={15} /> All books</a>
					<span class="sep">/</span>
					<strong class="btitle">{data.book.title}</strong>
					<button class="ghost toc-btn" onclick={() => (tocOpen = !tocOpen)} aria-expanded={tocOpen}>
						<List size={15} /> Contents
					</button>
				</div>
				{#if data.book.prev}
					<a class="edge-nav prev" href={chapterUrl(data.book.id, data.book.prev.path)} title="Previous: {data.book.prev.title}" aria-label="Previous chapter: {data.book.prev.title}">
						<span class="edge-ic"><ChevronLeft size={24} /></span>
					</a>
				{/if}
				{#if data.book.next}
					<a class="edge-nav next" href={chapterUrl(data.book.id, data.book.next.path)} title="Next: {data.book.next.title}" aria-label="Next chapter: {data.book.next.title}">
						<span class="edge-ic"><ChevronRight size={24} /></span>
					</a>
				{/if}
				<article class="prose">
					{@html data.book.html}
				</article>

				<nav class="pager" aria-label="Chapter navigation">
					{#if data.book.prev}
						<a class="pnav prev" href={chapterUrl(data.book.id, data.book.prev.path)}>
							<ArrowLeft size={15} />
							<div><small>Previous</small><span>{data.book.prev.title}</span></div>
						</a>
					{:else}
						<span></span>
					{/if}
					{#if data.book.next}
						<a class="pnav next" href={chapterUrl(data.book.id, data.book.next.path)}>
							<div><small>Next</small><span>{data.book.next.title}</span></div>
							<ArrowRight size={15} />
						</a>
					{/if}
				</nav>
			</main>
		</div>
	</div>
{:else}
	<Page title="Books" subtitle="Read your local mdBook notes directly inside Lunarflow." icon={s.icon} hue={s.hue}>
		{#if data.error}
			<Card>
				<Empty icon={BookOpen} title={data.error === 'unset' ? 'No books folder configured' : 'Books folder not found'} text={data.error === 'missing' ? `Could not find ${data.root}` : 'Set your books folder path in Settings.'}>
					<a class="btn-link" href="/settings">Open Settings <ArrowRight size={14} /></a>
				</Empty>
			</Card>
		{:else if !data.books?.length}
			<Card>
				<Empty icon={BookOpen} title="No mdBooks found" text="No directories containing book.toml were found in {data.root}." />
			</Card>
		{:else}
			<div class="shelf-tools">
				<div class="search-box">
					<Search size={15} />
					<input bind:value={bookFilter} placeholder="Filter {data.books.length} books…" aria-label="Filter books" />
				</div>
			</div>

			{#each grouped as [group, books] (group)}
				<section class="group">
					<h2 class="gtitle">{group}</h2>
					<div class="cards">
						{#each books as b (b.id)}
							<a class="book-card" href="/books?book={encodeURIComponent(b.id)}">
								<div class="bc-head">
									<span class="bc-ic"><BookOpen size={16} /></span>
									<h3>{b.title}</h3>
									<ChevronRight size={16} class="bc-arr" />
								</div>
								{#if b.description}
									<p class="bc-desc">{b.description}</p>
								{/if}
								<p class="bc-meta">{b.chapters} {b.chapters === 1 ? 'chapter' : 'chapters'}</p>
							</a>
						{/each}
					</div>
				</section>
			{/each}
		{/if}
	</Page>
{/if}

<style>
	/* Shelf */
	.shelf-tools { margin-bottom: 4px; }
	.search-box {
		display: flex;
		align-items: center;
		gap: 8px;
		max-width: 340px;
		padding: 0 12px;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 10px;
		color: var(--muted);
	}
	.search-box input { border: 0; background: transparent; padding: 9px 0; width: 100%; outline: none; color: var(--text); }
	.group { display: grid; gap: 12px; }
	.gtitle { margin: 0; font-size: var(--fs-sm); text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); font-weight: 700; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
	.book-card {
		display: grid;
		gap: 10px;
		align-content: start;
		padding: 18px 20px;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		text-decoration: none;
		color: inherit;
		transition: border-color 0.15s, transform 0.15s;
	}
	.book-card:hover { border-color: var(--tint); transform: translateY(-1px); }
	.bc-head { display: flex; align-items: center; gap: 10px; }
	.bc-ic {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 8px;
		background: var(--tint-soft);
		color: var(--tint);
		flex: none;
	}
	.bc-head h3 { margin: 0; font-size: var(--fs-base); font-weight: 650; flex: 1; min-width: 0; }
	.book-card :global(.bc-arr) { color: var(--faint); flex: none; }
	.bc-desc {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--muted);
		display: -webkit-box;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		line-height: 1.45;
	}
	.bc-meta { margin: auto 0 0; font-size: var(--fs-xs); color: var(--faint); font-weight: 600; }
	.btn-link { display: inline-flex; align-items: center; gap: 6px; color: var(--tint); text-decoration: none; font-weight: 600; }

	/* Reader */
	.reader-shell {
		--tint: hsl(var(--hue) 72% 64%);
		--tint-soft: hsl(var(--hue) 72% 64% / 0.14);
		width: 100%;
		box-sizing: border-box;
		padding: 18px 32px 64px;
		display: grid;
		gap: 16px;
	}
	.reader-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 -40px 14px;
		padding: 0 40px 10px;
		border-bottom: 1px solid var(--line);
	}
	.back { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); text-decoration: none; font-size: var(--fs-sm); font-weight: 550; }
	.back:hover { color: var(--tint); }
	.sep { color: var(--faint); }
	.btitle { font-size: var(--fs-base); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.toc-top { display: flex; align-items: center; gap: 8px; }
	.toc-toggle { color: var(--muted); flex: none; }
	.toc-toggle:hover { color: var(--text); }
	.toc-btn { display: none; align-items: center; gap: 6px; font-size: var(--fs-sm); }

	.reader-grid { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 20px; align-items: start; }
	.reader-grid.toc-hidden { grid-template-columns: minmax(0, 1fr); }
	.reader-grid.toc-hidden .toc { display: none; }
	.toc {
		position: sticky;
		top: 16px;
		max-height: calc(100vh - 32px);
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: 10px;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 12px;
	}
	.toc-search {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 10px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		border-radius: 8px;
		color: var(--muted);
	}
	.toc-search input { border: 0; background: transparent; padding: 7px 0; width: 100%; font-size: var(--fs-sm); color: var(--text); outline: none; }
	.toc-list { overflow-y: auto; display: grid; gap: 2px; padding-right: 4px; }
	.toc-part { margin: 12px 6px 4px; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--faint); font-weight: 700; }
	.toc-part:first-child { margin-top: 4px; }
	.toc-link {
		display: block;
		padding: 6px 10px 6px calc(10px + var(--d, 0) * 12px);
		border-radius: 8px;
		text-decoration: none;
		color: var(--muted);
		font-size: var(--fs-sm);
		line-height: 1.35;
	}
	.toc-link:hover { background: var(--surface-2); color: var(--text); }
	.toc-link.active { background: var(--tint-soft); color: var(--tint); font-weight: 600; }

	.prose-wrap {
		position: relative;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 16px 40px 28px;
		min-width: 0;
	}
	.edge-nav {
		position: absolute;
		top: 44px;
		bottom: 10px;
		width: 48px;
		display: flex;
		justify-content: center;
		align-items: flex-start;
		color: var(--muted);
		text-decoration: none;
		border-radius: 12px;
		opacity: 0;
		transition: opacity 0.18s, background 0.18s, color 0.18s;
	}
	.edge-ic {
		position: sticky;
		top: 50vh;
		display: grid;
		place-items: center;
	}
	.edge-nav.prev { left: 10px; }
	.edge-nav.next { right: 10px; }
	.edge-nav:hover {
		opacity: 1;
		color: var(--text);
		background: rgba(255, 255, 255, 0.055);
	}
	.prose { max-width: 76ch; margin: 0 auto; line-height: 1.7; font-size: 0.98rem; color: var(--text); }
	.prose :global(h1) { font-size: 1.85rem; line-height: 1.2; margin: 0 0 1rem; letter-spacing: -0.02em; }
	.prose :global(h2) { font-size: 1.35rem; margin: 2rem 0 0.75rem; padding-bottom: 0.35rem; border-bottom: 1px solid var(--line); }
	.prose :global(h3) { font-size: 1.12rem; margin: 1.5rem 0 0.5rem; }
	.prose :global(p) { margin: 0.85rem 0; }
	.prose :global(a) { color: var(--tint); }
	.prose :global(code) {
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.88em;
		background: var(--surface-2);
		padding: 2px 5px;
		border-radius: 5px;
	}
	.prose :global(pre) {
		background: var(--surface-2);
		border: 1px solid var(--line);
		border-radius: 10px;
		padding: 14px 16px;
		overflow-x: auto;
		line-height: 1.5;
	}
	.prose :global(pre code) { background: transparent; padding: 0; font-size: 0.85rem; }
	.prose :global(blockquote) {
		margin: 1rem 0;
		padding: 6px 16px;
		border-left: 3px solid var(--tint);
		background: var(--surface-2);
		border-radius: 0 8px 8px 0;
		color: var(--muted);
	}
	.prose :global(table) { width: 100%; border-collapse: collapse; margin: 1.2rem 0; font-size: 0.9rem; display: block; overflow-x: auto; }
	.prose :global(th), .prose :global(td) { border: 1px solid var(--line); padding: 8px 12px; text-align: left; }
	.prose :global(th) { background: var(--surface-2); font-weight: 650; }
	.prose :global(ul), .prose :global(ol) { padding-left: 1.4rem; margin: 0.75rem 0; }
	.prose :global(li) { margin: 0.3rem 0; }
	.prose :global(hr) { border: 0; border-top: 1px solid var(--line); margin: 2rem 0; }

	.pager {
		max-width: 76ch;
		margin: 36px auto 0;
		padding-top: 20px;
		border-top: 1px solid var(--line);
		display: flex;
		justify-content: space-between;
		gap: 12px;
	}
	.pnav {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 10px 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface-2);
		text-decoration: none;
		color: inherit;
		max-width: 48%;
	}
	.pnav:hover { border-color: var(--tint); }
	.pnav div { display: grid; min-width: 0; }
	.pnav.next div { text-align: right; }
	.pnav small { font-size: var(--fs-xs); color: var(--muted); }
	.pnav span { font-size: var(--fs-sm); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

	@media (max-width: 900px) {
		.reader-shell { padding: 14px 16px 48px; }
		.toc-toggle, .edge-nav { display: none; }
		.toc-btn { display: inline-flex; }
		.reader-grid { grid-template-columns: minmax(0, 1fr); }
		.toc { display: none; position: static; max-height: 60vh; }
		.toc.open { display: grid; }
		.prose-wrap { padding: 16px 18px 24px; }
		.reader-bar { margin: 0 -18px 14px; padding: 0 18px 10px; }
	}
</style>
