<script>
	import 'katex/dist/katex.min.css';
	import Page from '$lib/ui/Page.svelte';
	import Card from '$lib/ui/Card.svelte';
	import Empty from '$lib/ui/Empty.svelte';
	import { api } from '$lib/api.js';
	import { sectionFor } from '$lib/nav.js';
	import { BookOpen, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Clock, FileText, List, Search, ZoomIn, ZoomOut, PanelLeftClose, PanelLeftOpen, Plus, FolderPlus, Trash2, X, Pencil, GripVertical } from '@lucide/svelte';

	const s = /** @type {any} */ (sectionFor('/books'));
	let { data } = $props();

	let bookFilter = $state('');
	let tocFilter = $state('');
	let tocOpen = $state(false);
	let tocHidden = $state(false);
	let proseEl = $state(/** @type {HTMLElement | undefined} */ (undefined));
	let barHidden = $state(false);
	let readerZoom = $state(100);

	$effect(() => {
		const z = Number(localStorage.getItem('lunarflow:book-zoom'));
		if (z >= 70 && z <= 160) readerZoom = z;
	});

	function setZoom(/** @type {number} */ next) {
		readerZoom = Math.max(70, Math.min(160, next));
		localStorage.setItem('lunarflow:book-zoom', String(readerZoom));
	}

	$effect(() => {
		if (!data.book) {
			barHidden = false;
			return;
		}
		let lastY = window.scrollY;
		barHidden = false;
		const onScroll = () => {
			const y = window.scrollY;
			if (y <= 80) barHidden = false;
			else if (y > lastY + 8) barHidden = true;
			else if (y < lastY - 8) barHidden = false;
			lastY = y;
		};
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	$effect(() => {
		const html = data.book?.html;
		const el = proseEl;
		if (!html || !el) return;
		const nodes = /** @type {HTMLElement[]} */ ([...el.querySelectorAll('.mermaid')]);
		if (!nodes.length) return;
		let cancelled = false;
		import('mermaid').then(async ({ default: mermaid }) => {
			if (cancelled) return;
			const t = document.documentElement.dataset.theme;
			const isLight = t === 'light' || t === 'moonlight';
			mermaid.initialize({
				startOnLoad: false,
				theme: isLight ? 'default' : 'dark',
				securityLevel: 'loose'
			});
			for (const n of nodes) {
				if (!n.dataset.src) n.dataset.src = n.textContent ?? '';
				else {
					n.removeAttribute('data-processed');
					n.textContent = n.dataset.src;
				}
			}
			await mermaid.run({ nodes });
		});
		return () => {
			cancelled = true;
		};
	});
	let newSecOpen = $state(false);
	let newSecName = $state('');
	let addSrcFor = $state(/** @type {number | null} */ (null));
	let srcPath = $state('');
	let srcTitle = $state('');
	let srcError = $state('');
	let renameSecId = $state(/** @type {number | null} */ (null));
	let renameGroup = $state(/** @type {string | null} */ (null));
	let renameVal = $state('');
	let recentExpanded = $state(false);
	let recentList = $derived(/** @type {any[]} */ (data.recent ?? []));
	let visibleRecent = $derived(recentExpanded ? recentList : recentList.slice(0, 5));
	let collapsedSections = $state(/** @type {Set<string>} */ (new Set()));
	let sectionOrder = $state(/** @type {string[]} */ ([]));
	let dragKey = $state(/** @type {string | null} */ (null));
	let dropKey = $state(/** @type {string | null} */ (null));
	let dragBookId = $state(/** @type {string | null} */ (null));
	let dropSectionKey = $state(/** @type {string | null} */ (null));
	let dropIndex = $state(/** @type {number | null} */ (null));

	$effect(() => {
		try {
			const raw = localStorage.getItem('lunarflow:book-collapsed');
			if (raw) collapsedSections = new Set(JSON.parse(raw));
			const ord = localStorage.getItem('lunarflow:book-order');
			if (ord) sectionOrder = JSON.parse(ord);
		} catch {
			// ignore
		}
	});

	let customSections = $derived(/** @type {any[]} */ (data.sections ?? []));
	let customNames = $derived(new Set(customSections.map((/** @type {any} */ sec) => sec.name)));
	let placementMap = $derived(new Map((/** @type {any[]} */ (data.placements ?? [])).map((p) => [p.book_id, p])));
	let customSectionByName = $derived(new Map(customSections.map((sec) => [sec.name, `sec:${sec.id}`])));

	let orderedSections = $derived.by(() => {
		const q = bookFilter.trim().toLowerCase();
		const all = [
			...customSections.map((sec) => ({ key: `sec:${sec.id}`, kind: /** @type {const} */ ('custom'), sec, group: '', books: /** @type {any[]} */ ([]) })),
			...grouped.map(([group]) => ({ key: `grp:${group}`, kind: /** @type {const} */ ('group'), sec: null, group, books: /** @type {any[]} */ ([]) }))
		];
		const byKey = new Map(all.map((s) => [s.key, s]));
		for (const b of data.books ?? []) {
			if (q && !b.title.toLowerCase().includes(q) && !b.group.toLowerCase().includes(q) && !b.description.toLowerCase().includes(q)) continue;
			const placed = placementMap.get(b.id);
			const defKey = customSectionByName.get(b.group) ?? `grp:${b.group}`;
			const targetKey = placed?.section_key && byKey.has(placed.section_key) ? placed.section_key : defKey;
			byKey.get(targetKey)?.books.push(b);
		}
		for (const s of all) {
			s.books.sort((a, b) => {
				const pa = placementMap.get(a.id)?.position ?? 9999;
				const pb = placementMap.get(b.id)?.position ?? 9999;
				return pa - pb || a.title.localeCompare(b.title);
			});
		}
		if (!sectionOrder.length) return all;
		const idx = new Map(sectionOrder.map((k, i) => [k, i]));
		return [...all].sort((a, b) => (idx.get(a.key) ?? 9999) - (idx.get(b.key) ?? 9999));
	});

	async function moveBookToIndex(/** @type {string} */ bookId, /** @type {string} */ targetSectionKey, /** @type {number | null} */ insertAt = null) {
		if (!bookId || !targetSectionKey) return;
		const sec = orderedSections.find((s) => s.key === targetSectionKey);
		if (!sec) return;
		const origIdx = sec.books.findIndex((b) => b.id === bookId);
		const ids = sec.books.map((b) => b.id).filter((id) => id !== bookId);
		if (insertAt != null) {
			const adj = origIdx >= 0 && origIdx < insertAt ? insertAt - 1 : insertAt;
			ids.splice(Math.max(0, Math.min(ids.length, adj)), 0, bookId);
		} else {
			ids.push(bookId);
		}
		await api({ op: 'moveBook', args: { book_id: bookId, section_key: targetSectionKey, ordered_ids: ids } });
	}

	function moveSection(/** @type {string} */ fromKey, /** @type {string} */ toKey) {
		if (!fromKey || !toKey || fromKey === toKey) return;
		const keys = orderedSections.map((s) => s.key);
		const fromIdx = keys.indexOf(fromKey);
		const toIdx = keys.indexOf(toKey);
		if (fromIdx < 0 || toIdx < 0) return;
		keys.splice(toIdx, 0, keys.splice(fromIdx, 1)[0]);
		sectionOrder = keys;
		localStorage.setItem('lunarflow:book-order', JSON.stringify(keys));
		const customIds = keys.filter((k) => k.startsWith('sec:')).map((k) => Number(k.slice(4)));
		if (customIds.length) api({ op: 'reorderBookSections', args: { ids: customIds } });
	}

	function toggleSection(/** @type {string} */ key) {
		const next = new Set(collapsedSections);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		collapsedSections = next;
		localStorage.setItem('lunarflow:book-collapsed', JSON.stringify([...next]));
	}

	async function saveRename(/** @type {SubmitEvent} */ e) {
		e.preventDefault();
		const clean = renameVal.trim();
		if (!clean) return;
		if (renameSecId != null) {
			await api({ op: 'renameBookSection', args: { id: renameSecId, name: clean } });
			renameSecId = null;
		} else if (renameGroup) {
			await api({ op: 'promoteBookGroup', args: { group: renameGroup, name: clean } });
			renameGroup = null;
		}
		renameVal = '';
	}

	async function promoteAndAdd(/** @type {string} */ group) {
		const res = await api({ op: 'promoteBookGroup', args: { group } });
		if (res?.id) {
			addSrcFor = res.id;
			srcError = '';
		}
	}

	async function createSection(/** @type {SubmitEvent} */ e) {
		e.preventDefault();
		if (!newSecName.trim()) return;
		await api({ op: 'addBookSection', args: { name: newSecName.trim() } });
		newSecName = '';
		newSecOpen = false;
	}

	async function addSource(/** @type {SubmitEvent} */ e, /** @type {number} */ sectionId) {
		e.preventDefault();
		srcError = '';
		if (!srcPath.trim()) return;
		try {
			await api({ op: 'addBookSource', args: { section_id: sectionId, path: srcPath.trim(), title: srcTitle.trim() } });
			srcPath = '';
			srcTitle = '';
			addSrcFor = null;
		} catch (/** @type {any} */ err) {
			srcError = err?.message || 'Could not add folder';
		}
	}


	function booksFor(/** @type {string} */ groupName) {
		const q = bookFilter.trim().toLowerCase();
		return (data.books ?? []).filter((/** @type {any} */ b) =>
			b.group === groupName &&
			(!q || b.title.toLowerCase().includes(q) || b.group.toLowerCase().includes(q) || b.description.toLowerCase().includes(q))
		);
	}

	$effect(() => {
		if (localStorage.getItem('lunarflow:book-toc') === 'hidden') tocHidden = true;
	});

	function toggleToc() {
		tocHidden = !tocHidden;
		localStorage.setItem('lunarflow:book-toc', tocHidden ? 'hidden' : 'shown');
	}

	// Group auto-discovered books from books_path (excluding custom sections which render separately)
	let grouped = $derived.by(() => {
		const q = bookFilter.trim().toLowerCase();
		const list = (data.books ?? []).filter((/** @type {any} */ b) =>
			!customNames.has(b.group) &&
			(!q || b.title.toLowerCase().includes(q) || b.group.toLowerCase().includes(q) || b.description.toLowerCase().includes(q))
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
	<title>{data.book ? `${data.book.title} · Books` : 'Books'} · LunaFlow</title>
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
				<div class="reader-bar" class:hidden={barHidden}>
					{#if tocHidden}
						<button class="ghost icon toc-toggle" onclick={toggleToc} title="Show contents" aria-label="Show contents">
							<PanelLeftOpen size={17} />
						</button>
					{/if}
					<a class="back" href="/books"><ArrowLeft size={15} /> All books</a>
					<span class="sep">/</span>
					<strong class="btitle">{data.book.title}</strong>
					<div class="zoom-ctrl" role="group" aria-label="Text zoom">
						<button type="button" class="zoom-btn" title="Zoom out" aria-label="Zoom out" disabled={readerZoom <= 70} onclick={() => setZoom(readerZoom - 10)}>
							<ZoomOut size={14} />
						</button>
						<button type="button" class="zoom-pct" title="Reset zoom (100%)" onclick={() => setZoom(100)}>
							<Search size={12} />
							<span>{readerZoom}%</span>
						</button>
						<button type="button" class="zoom-btn" title="Zoom in" aria-label="Zoom in" disabled={readerZoom >= 160} onclick={() => setZoom(readerZoom + 10)}>
							<ZoomIn size={14} />
						</button>
					</div>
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
				<article class="prose" bind:this={proseEl} style:--zoom={readerZoom / 100}>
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
	<Page title="Books" subtitle="Read your local mdBook and Markdown notes directly inside LunaFlow." icon={s.icon} hue={s.hue}>
		<div class="shelf-tools">
			<div class="search-box">
				<Search size={15} />
				<input bind:value={bookFilter} placeholder="Filter {(data.books ?? []).length} books…" aria-label="Filter books" />
			</div>
			{#if newSecOpen}
				<form class="inline-form" onsubmit={createSection}>
					<input bind:value={newSecName} placeholder="Section name (e.g. Semester 3)…" aria-label="Section name" required />
					<button class="btn-sm primary">Create</button>
					<button type="button" class="btn-sm" onclick={() => ((newSecOpen = false), (newSecName = ''))}>Cancel</button>
				</form>
			{:else}
				<button type="button" class="btn-sm" onclick={() => (newSecOpen = true)}>
					<Plus size={14} /> New section
				</button>
			{/if}
		</div>

		{#if data.error && !customSections.length}
			<Card>
				<Empty icon={BookOpen} title={data.error === 'unset' ? 'No books added yet' : 'Books folder not found'} text={data.error === 'missing' ? `Could not find ${data.root}` : 'Create a section above to add any notes folder, or set a root folder in Settings.'}>
					<div class="empty-actions">
						<button type="button" class="btn-link" onclick={() => (newSecOpen = true)}><Plus size={14} /> Create section</button>
						<a class="btn-link" href="/settings">Open Settings <ArrowRight size={14} /></a>
					</div>
				</Empty>
			</Card>
		{:else if !data.books?.length && !customSections.length}
			<Card>
				<Empty icon={BookOpen} title="No mdBooks found" text="No directories containing book.toml were found in {data.root}. You can also create a section above to add any folder." />
			</Card>
		{/if}

		{#if recentList.length}
			{@const isCollapsed = collapsedSections.has('__recent__')}
			<section class="group">
				<div class="sec-head">
					<button type="button" class="sec-toggle" aria-expanded={!isCollapsed} onclick={() => toggleSection('__recent__')}>
						{#if isCollapsed}<ChevronRight size={14} />{:else}<ChevronDown size={14} />{/if}
						<Clock size={13} />
						<span class="gtitle">Recent notes</span>
					</button>
					{#if !isCollapsed && recentList.length > 5}
						<button type="button" class="sec-btn" onclick={() => (recentExpanded = !recentExpanded)}>
							{#if recentExpanded}<ChevronUp size={13} /> Show top 5{:else}<ChevronDown size={13} /> Show all ({recentList.length}){/if}
						</button>
					{/if}
				</div>
				{#if !isCollapsed}
					<div class="cards">
						{#each visibleRecent as r (r.book_id)}
							{@const href = r.chapter ? chapterUrl(r.book_id, r.chapter) : `/books?book=${encodeURIComponent(r.book_id)}`}
							<a class="book-card" {href}>
								<div class="bc-head">
									<span class="bc-ic">{#if r.book?.noteFile}<FileText size={16} />{:else}<BookOpen size={16} />{/if}</span>
									<h3>{r.title}</h3>
									<ChevronRight size={16} class="bc-arr" />
								</div>
								<p class="bc-meta">{r.group_name}{r.chapter ? ` · ${r.chapter.replace(/\.md$/i, '')}` : ''}</p>
							</a>
						{/each}
					</div>
				{/if}
			</section>
		{/if}

		{#each orderedSections as entry (entry.key)}
			{@const isCollapsed = collapsedSections.has(entry.key)}
			<section
				class="group"
				class:dragging={dragKey === entry.key}
				class:drop-target={dropKey === entry.key && dragKey !== entry.key}
				draggable={renameSecId == null && renameGroup == null}
				ondragstart={(e) => {
					dragKey = entry.key;
					if (e.dataTransfer) {
						e.dataTransfer.effectAllowed = 'move';
						e.dataTransfer.setData('text/plain', entry.key);
					}
				}}
				ondragover={(e) => {
					if (!dragKey && !dragBookId) return;
					e.preventDefault();
					dropKey = entry.key;
				}}
				ondrop={(e) => {
					e.preventDefault();
					if (dragBookId) {
						moveBookToIndex(dragBookId, entry.key, dropSectionKey === entry.key ? dropIndex : null);
						dragBookId = null;
						dropSectionKey = null;
						dropIndex = null;
					} else if (dragKey) {
						moveSection(dragKey, entry.key);
					}
					dragKey = null;
					dropKey = null;
				}}
				ondragend={() => {
					dragKey = null;
					dropKey = null;
					dragBookId = null;
					dropSectionKey = null;
					dropIndex = null;
				}}
			>
				{#if entry.kind === 'custom' && entry.sec}
					{@const sec = entry.sec}
					{@const secBooks = entry.books}
					<div class="sec-head">
						{#if renameSecId === sec.id}
							<form class="inline-form" onsubmit={saveRename}>
								<input bind:value={renameVal} aria-label="Section name" required />
								<button class="btn-sm primary">Save</button>
								<button type="button" class="btn-sm" onclick={() => (renameSecId = null)}>Cancel</button>
							</form>
						{:else}
							<div class="sec-left">
								<span class="drag-handle" title="Drag to reorder"><GripVertical size={14} /></span>
								<button type="button" class="sec-toggle" aria-expanded={!isCollapsed} onclick={() => toggleSection(entry.key)}>
									{#if isCollapsed}<ChevronRight size={14} />{:else}<ChevronDown size={14} />{/if}
									<span class="gtitle">{sec.name}</span>
								</button>
							</div>
						{/if}
						<div class="sec-actions">
							<button
								type="button"
								class="sec-btn"
								onclick={() => {
									addSrcFor = addSrcFor === sec.id ? null : sec.id;
									srcError = '';
								}}
							>
								<FolderPlus size={13} /> Add note / folder
							</button>
							<button
								type="button"
								class="sec-btn"
								aria-label="Rename section {sec.name}"
								title="Rename section"
								onclick={() => {
									renameSecId = sec.id;
									renameGroup = null;
									renameVal = sec.name;
								}}
							>
								<Pencil size={13} />
							</button>
							<button
								type="button"
								class="sec-btn danger"
								aria-label="Delete section {sec.name}"
								title="Delete section"
								onclick={() => api({ op: 'removeBookSection', args: { id: sec.id } })}
							>
								<Trash2 size={13} />
							</button>
						</div>
					</div>

					{#if !isCollapsed}
						{#if addSrcFor === sec.id}
							<form class="add-src" onsubmit={(e) => addSource(e, sec.id)}>
								<input class="src-path" bind:value={srcPath} placeholder="Paste folder or .md file path (e.g. C:\Users\you\Notes\lecture.md)…" aria-label="Folder or file path" required />
								<input class="src-title" bind:value={srcTitle} placeholder="Optional title…" aria-label="Optional title" />
								<button class="btn-sm primary">Add</button>
								<button type="button" class="btn-sm" onclick={() => ((addSrcFor = null), (srcError = ''))}>Cancel</button>
								{#if srcError}<p class="src-err">{srcError}</p>{/if}
							</form>
						{/if}

						{#if sec.sources.length}
							<div class="src-pills">
								{#each sec.sources as src (src.id)}
									<span class="src-pill" class:missing={src.missing} title={src.path}>
										<span>{src.title || src.path.split(/[\\/]/).filter(Boolean).pop()}</span>
										{#if src.missing}<small>missing</small>{/if}
										<button type="button" aria-label="Remove folder {src.path}" onclick={() => api({ op: 'removeBookSource', args: { id: src.id } })}>
											<X size={11} />
										</button>
									</span>
								{/each}
							</div>
						{/if}

						{#if secBooks.length}
							<div class="cards">
								{#each secBooks as b, i (b.id)}
									<a
										class="book-card"
										class:book-dragging={dragBookId === b.id}
										class:book-drop-before={dragBookId != null && dropSectionKey === entry.key && dropIndex === i}
										class:book-drop-after={dragBookId != null && dropSectionKey === entry.key && dropIndex === secBooks.length && i === secBooks.length - 1}
										href="/books?book={encodeURIComponent(b.id)}"
										draggable="true"
										ondragstart={(e) => {
											e.stopPropagation();
											dragBookId = b.id;
											dragKey = null;
											if (e.dataTransfer) {
												e.dataTransfer.effectAllowed = 'move';
												e.dataTransfer.setData('text/plain', b.id);
											}
										}}
										ondragover={(e) => {
											if (!dragBookId) return;
											e.preventDefault();
											e.stopPropagation();
											const rect = e.currentTarget.getBoundingClientRect();
											dropSectionKey = entry.key;
											dropIndex = e.clientX < rect.left + rect.width / 2 ? i : i + 1;
											dropKey = entry.key;
										}}
										ondrop={(e) => {
											if (!dragBookId) return;
											e.preventDefault();
											e.stopPropagation();
											moveBookToIndex(dragBookId, entry.key, dropIndex);
											dragBookId = null;
											dropSectionKey = null;
											dropIndex = null;
											dropKey = null;
										}}
										ondragend={(e) => {
											e.stopPropagation();
											dragBookId = null;
											dropSectionKey = null;
											dropIndex = null;
											dropKey = null;
										}}
									>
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
						{:else if !sec.sources.length}
							<p class="sec-empty">No folders linked yet — click <b>Add note / folder</b> to point to your notes.</p>
						{:else}
							<p class="sec-empty">No mdBooks or markdown files found in the linked folder(s).</p>
						{/if}
					{/if}
				{:else}
					{@const group = entry.group}
					{@const books = entry.books}
					<div class="sec-head">
						{#if renameGroup === group}
							<form class="inline-form" onsubmit={saveRename}>
								<input bind:value={renameVal} aria-label="Section name" required />
								<button class="btn-sm primary">Save</button>
								<button type="button" class="btn-sm" onclick={() => (renameGroup = null)}>Cancel</button>
							</form>
						{:else}
							<div class="sec-left">
								<span class="drag-handle" title="Drag to reorder"><GripVertical size={14} /></span>
								<button type="button" class="sec-toggle" aria-expanded={!isCollapsed} onclick={() => toggleSection(entry.key)}>
									{#if isCollapsed}<ChevronRight size={14} />{:else}<ChevronDown size={14} />{/if}
									<span class="gtitle">{group}</span>
								</button>
							</div>
						{/if}
						<div class="sec-actions">
							<button type="button" class="sec-btn" onclick={() => promoteAndAdd(group)}>
								<FolderPlus size={13} /> Add note / folder
							</button>
							<button
								type="button"
								class="sec-btn"
								aria-label="Rename section {group}"
								title="Rename section"
								onclick={() => {
									renameGroup = group;
									renameSecId = null;
									renameVal = group;
								}}
							>
								<Pencil size={13} />
							</button>
						</div>
					</div>
					{#if !isCollapsed}
						<div class="cards">
							{#each books as b, i (b.id)}
								<a
									class="book-card"
									class:book-dragging={dragBookId === b.id}
									class:book-drop-before={dragBookId != null && dropSectionKey === entry.key && dropIndex === i}
									class:book-drop-after={dragBookId != null && dropSectionKey === entry.key && dropIndex === books.length && i === books.length - 1}
									href="/books?book={encodeURIComponent(b.id)}"
									draggable="true"
									ondragstart={(e) => {
										e.stopPropagation();
										dragBookId = b.id;
										dragKey = null;
										if (e.dataTransfer) {
											e.dataTransfer.effectAllowed = 'move';
											e.dataTransfer.setData('text/plain', b.id);
										}
									}}
									ondragover={(e) => {
										if (!dragBookId) return;
										e.preventDefault();
										e.stopPropagation();
										const rect = e.currentTarget.getBoundingClientRect();
										dropSectionKey = entry.key;
										dropIndex = e.clientX < rect.left + rect.width / 2 ? i : i + 1;
										dropKey = entry.key;
									}}
									ondrop={(e) => {
										if (!dragBookId) return;
										e.preventDefault();
										e.stopPropagation();
										moveBookToIndex(dragBookId, entry.key, dropIndex);
										dragBookId = null;
										dropSectionKey = null;
										dropIndex = null;
										dropKey = null;
									}}
									ondragend={(e) => {
										e.stopPropagation();
										dragBookId = null;
										dropSectionKey = null;
										dropIndex = null;
										dropKey = null;
									}}
								>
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
					{/if}
				{/if}
			</section>
		{/each}
	</Page>
{/if}

<style>
	/* Shelf */
	.shelf-tools { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
	.inline-form { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
	.inline-form input { min-height: 34px; padding: 4px 10px; font-size: var(--fs-sm); min-width: 220px; }
	.btn-sm {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-height: 34px;
		padding: 0 12px;
		border-radius: 9px;
		font-size: var(--fs-xs);
		font-weight: 600;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--text);
	}
	.btn-sm:hover { border-color: var(--line-strong); }
	.btn-sm.primary { background: var(--accent); border-color: transparent; color: var(--on-accent); }
	.empty-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; }
	.sec-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
	.sec-head .gtitle { margin: 0; }
	.sec-left { display: flex; align-items: center; gap: 4px; }
	.drag-handle {
		display: inline-grid;
		place-items: center;
		width: 20px;
		height: 22px;
		border-radius: 5px;
		color: var(--faint);
		opacity: 0.45;
		cursor: grab;
	}
	.sec-head:hover .drag-handle { opacity: 1; color: var(--muted); }
	.drag-handle:active { cursor: grabbing; }
	.group.dragging { opacity: 0.45; }
	.group.drop-target { box-shadow: 0 -2px 0 0 var(--accent); padding-top: 6px; border-radius: 4px; }
	.book-card.book-dragging { opacity: 0.4; }
	.book-card { position: relative; }
	.book-card.book-drop-before::before,
	.book-card.book-drop-after::after {
		content: '';
		position: absolute;
		top: 6px;
		bottom: 6px;
		width: 2px;
		border-radius: 2px;
		background: var(--accent);
		pointer-events: none;
	}
	.book-card.book-drop-before::before { left: -9px; }
	.book-card.book-drop-after::after { right: -9px; }
	.sec-toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 26px;
		padding: 0 4px 0 0;
		border: 0;
		background: transparent;
		color: var(--muted);
		cursor: pointer;
	}
	.sec-toggle:hover { color: var(--text); }
	.sec-actions { display: flex; align-items: center; gap: 6px; }
	.sec-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-height: 26px;
		padding: 0 9px;
		border-radius: 7px;
		font-size: var(--fs-xs);
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--muted);
	}
	.sec-btn:hover { color: var(--text); border-color: var(--line-strong); }
	.sec-btn.danger:hover { color: var(--bad); border-color: var(--bad); }
	.add-src {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		padding: 10px 12px;
		margin-bottom: 12px;
		border-radius: 11px;
		background: var(--surface);
		border: 1px solid var(--line);
	}
	.src-path { flex: 2 1 260px; min-height: 34px; padding: 4px 10px; font-size: var(--fs-xs); }
	.src-title { flex: 1 1 140px; min-height: 34px; padding: 4px 10px; font-size: var(--fs-xs); }
	.src-err { flex-basis: 100%; margin: 2px 0 0; font-size: var(--fs-xs); color: var(--bad); }
	.src-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
	.src-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 8px 3px 10px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--line);
		font-size: var(--fs-xs);
		color: var(--muted);
	}
	.src-pill.missing { border-color: var(--bad); color: var(--bad); }
	.src-pill small { opacity: 0.8; }
	.src-pill button { display: grid; place-items: center; width: 16px; height: 16px; min-height: 0; padding: 0; border: 0; background: transparent; color: inherit; opacity: 0.7; }
	.src-pill button:hover { opacity: 1; }
	.sec-empty { margin: 0; font-size: var(--fs-xs); color: var(--faint); }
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
		position: sticky;
		top: 0;
		z-index: 20;
		display: flex;
		align-items: center;
		gap: 8px;
		margin: -16px -40px 14px;
		padding: 14px 40px 10px;
		background: var(--surface);
		border-radius: var(--radius) var(--radius) 0 0;
		border-bottom: 1px solid var(--line);
		transition: transform 0.2s ease, opacity 0.2s ease;
	}
	.reader-bar.hidden {
		transform: translateY(-100%);
		opacity: 0;
		pointer-events: none;
	}
	.back { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); text-decoration: none; font-size: var(--fs-sm); font-weight: 550; }
	.back:hover { color: var(--tint); }
	.sep { color: var(--faint); }
	.btitle { font-size: var(--fs-base); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.zoom-ctrl {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 2px;
		border-radius: 999px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		flex: none;
	}
	.zoom-btn, .zoom-pct {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		height: 24px;
		min-height: 0;
		padding: 0 7px;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.zoom-btn:hover:not(:disabled), .zoom-pct:hover { color: var(--text); background: var(--surface-3); }
	.zoom-btn:disabled { opacity: 0.35; cursor: default; }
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
		top: 64px;
		bottom: 12px;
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
	.prose { max-width: 76ch; margin: 0 auto; line-height: 1.7; font-size: calc(0.98rem * var(--zoom, 1)); color: var(--text); }
	.prose :global(img) { max-width: 100%; height: auto; border-radius: 10px; margin: 12px 0; border: 1px solid var(--line); }
	.prose :global(.math-block) { overflow-x: auto; padding: 6px 0; }
	.prose :global(.katex-display) { margin: 0.6em 0; }
	.prose :global(.mermaid) {
		display: flex;
		justify-content: center;
		overflow-x: auto;
		padding: 14px;
		margin: 14px 0;
		border-radius: 10px;
		background: var(--surface-2);
		border: 1px solid var(--line);
	}
	.prose :global(.mermaid svg) { max-width: 100%; height: auto; }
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
	.prose :global(.hljs) { color: #e2e8f0; }
	.prose :global(.hljs-comment),
	.prose :global(.hljs-quote) { color: #6e7b91; font-style: italic; }
	.prose :global(.hljs-keyword),
	.prose :global(.hljs-selector-tag),
	.prose :global(.hljs-subst) { color: #c4a7e7; }
	.prose :global(.hljs-number),
	.prose :global(.hljs-literal),
	.prose :global(.hljs-variable),
	.prose :global(.hljs-template-variable) { color: #f6c177; }
	.prose :global(.hljs-string),
	.prose :global(.hljs-doctag),
	.prose :global(.hljs-regexp) { color: #9ccfd8; }
	.prose :global(.hljs-title),
	.prose :global(.hljs-section),
	.prose :global(.hljs-selector-id),
	.prose :global(.hljs-title.function_) { color: #93c8f0; }
	.prose :global(.hljs-type),
	.prose :global(.hljs-title.class_),
	.prose :global(.hljs-built_in) { color: #86d9c3; }
	.prose :global(.hljs-attr),
	.prose :global(.hljs-attribute),
	.prose :global(.hljs-property),
	.prose :global(.hljs-meta) { color: #eba0a8; }
	:global(:root[data-theme='light']) .prose :global(.hljs),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs) { color: #1f2328; }
	:global(:root[data-theme='light']) .prose :global(.hljs-comment),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-comment) { color: #6e7781; }
	:global(:root[data-theme='light']) .prose :global(.hljs-keyword),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-keyword) { color: #7c3aed; }
	:global(:root[data-theme='light']) .prose :global(.hljs-number),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-number) { color: #b45309; }
	:global(:root[data-theme='light']) .prose :global(.hljs-string),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-string) { color: #0f766e; }
	:global(:root[data-theme='light']) .prose :global(.hljs-title),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-title) { color: #1d4ed8; }
	:global(:root[data-theme='light']) .prose :global(.hljs-type),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-type),
	:global(:root[data-theme='light']) .prose :global(.hljs-built_in),
	:global(:root[data-theme='moonlight']) .prose :global(.hljs-built_in) { color: #047857; }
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
		.reader-bar { margin: -16px -18px 14px; padding: 14px 18px 10px; }
	}
</style>
