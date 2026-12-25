<script>
	/**
	 * Obsidian-style force graph on a 2D canvas (d3-force layout).
	 * Props: nodes/links from $lib/server/graph.js ({ id, label, type, … } / { source, target, kind }).
	 * The simulation's own timer drives redraws while it's hot; interactions request single frames.
	 */
	import { onMount, untrack } from 'svelte';
	import { forceSimulation, forceManyBody, forceLink, forceCenter, forceX, forceY, forceCollide } from 'd3-force';
	import { SlidersHorizontal, X, ExternalLink, Maximize } from '@lucide/svelte';

	/** @type {{ nodes: any[], links: any[], source: 'supermemory' | 'vault' }} */
	let { nodes: rawNodes, links: rawLinks, source } = $props();

	const TYPE_LABEL = { doc: 'Document', memory: 'Memory', tag: 'Tag', note: 'Note', ghost: 'Unresolved link' };
	const GROUPS = $derived(
		source === 'vault'
			? [['note', 'Notes'], ['tag', 'Tags'], ['ghost', 'Unresolved']]
			: [['doc', 'Documents'], ['memory', 'Memories'], ['derived', 'Derived'], ['superseded', 'Superseded'], ['tag', 'Tags']]
	);
	/** Colour group, like Obsidian's "Groups". */
	const group = (n) => (n.type === 'memory' ? (n.relation === 'derives' || n.inference ? 'derived' : n.latest === false ? 'superseded' : 'memory') : n.type);

	// ---- panel state (reactive)
	let q = $state('');
	let show = $state({ doc: true, memory: true, tag: true, superseded: true, forgotten: false, ghost: true, orphans: true });
	let display = $state({ size: 1, thickness: 1, fade: 1.3, arrows: false });
	let forces = $state({ center: 0.1, repel: 90, link: 0.5, distance: 34 });
	let panelOpen = $state(true);
	let selectedId = $state(/** @type {string | null} */ (null));
	let version = $state(0); // bumps when the visible graph is rebuilt
	let stats = $state({ nodes: 0, links: 0, matches: 0 });
	let counts = $state(/** @type {Record<string, number>} */ ({}));
	let top = $state(/** @type {any[]} */ ([]));

	// ---- graph + view state (plain, not proxied: touched every frame)
	/** @type {any[]} */ let simNodes = [];
	/** @type {any[]} */ let simLinks = [];
	/** @type {Map<string, any>} */ let byId = new Map();
	/** @type {Map<string, Set<string>>} */ let nbrs = new Map();
	/** @type {Set<any> | null} */ let matches = null;
	let t = { x: 0, y: 0, k: 1 };
	let size = { w: 0, h: 0, dpr: 1 };
	/** @type {any} */ let hover = null;
	/** @type {Record<string, string>} */ let colours = {};
	let reduced = false;
	let fitted = false;

	/** @type {HTMLDivElement} */ let wrap;
	/** @type {HTMLCanvasElement} */ let canvas;
	/** @type {HTMLInputElement | undefined} */ let searchEl = $state();
	/** @type {CanvasRenderingContext2D | null} */ let ctx = null;

	const sim = forceSimulation()
		.force('charge', forceManyBody().distanceMax(500))
		.force('link', forceLink().id((/** @type {any} */ d) => d.id))
		.force('center', forceCenter())
		.force('x', forceX())
		.force('y', forceY())
		.force('collide', forceCollide())
		.on('tick', draw)
		.stop();

	const radius = (n) => n.r * display.size;
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

	function keep(n) {
		const g = group(n);
		if (g === 'doc' || g === 'tag' || g === 'ghost') return show[g];
		if (n.type === 'memory') return show.memory && (g !== 'superseded' || show.superseded) && (!n.forgotten || show.forgotten);
		return true;
	}

	/** Rebuild the visible graph from the filters, keeping positions of nodes that stay. */
	function rebuild() {
		const prev = new Map(simNodes.map((n) => [n.id, n]));
		let ns = rawNodes.filter(keep).map((n) => prev.get(n.id) ?? { ...n, short: n.label.length > 28 ? n.label.slice(0, 26) + '…' : n.label });
		let ids = new Set(ns.map((n) => n.id));
		let ls = rawLinks.filter((l) => ids.has(l.source) && ids.has(l.target));
		const deg = new Map();
		for (const l of ls) for (const id of [l.source, l.target]) deg.set(id, (deg.get(id) ?? 0) + 1);
		if (!show.orphans) ns = ns.filter((n) => deg.get(n.id));
		for (const n of ns) {
			n.deg = deg.get(n.id) ?? 0;
			n.r = 3 + Math.sqrt(n.deg) * 1.6;
		}
		simNodes = ns;
		simLinks = ls.map((l) => ({ source: l.source, target: l.target, kind: l.kind }));
		byId = new Map(ns.map((n) => [n.id, n]));
		nbrs = new Map(ns.map((n) => [n.id, new Set()]));
		for (const l of simLinks) {
			nbrs.get(l.source)?.add(l.target);
			nbrs.get(l.target)?.add(l.source);
		}
		sim.nodes(simNodes);
		/** @type {any} */ (sim.force('link')).links(simLinks);
		/** @type {any} */ (sim.force('collide')).radius((n) => radius(n) + 2);
		stats.nodes = ns.length;
		stats.links = simLinks.length;
		counts = ns.reduce((c, n) => ((c[group(n)] = (c[group(n)] ?? 0) + 1), c), /** @type {Record<string, number>} */ ({}));
		top = [...ns].sort((a, b) => b.deg - a.deg).slice(0, 50).map((n) => ({ id: n.id, label: n.label, type: n.type, deg: n.deg }));
		if (selectedId && !byId.has(selectedId)) selectedId = null;
		updateMatches();
		version++;
	}

	function applyForces() {
		const f = forces;
		/** @type {any} */ (sim.force('charge')).strength(-f.repel);
		/** @type {any} */ (sim.force('link')).strength(f.link).distance(f.distance);
		/** @type {any} */ (sim.force('x')).strength(f.center);
		/** @type {any} */ (sim.force('y')).strength(f.center);
	}

	/** Heat the layout. Reduced motion: settle instantly and draw once. */
	function reheat(alpha = 0.5) {
		if (reduced) {
			sim.alpha(alpha);
			sim.tick(Math.ceil(Math.log(sim.alphaMin() / alpha) / Math.log(1 - sim.alphaDecay())));
			requestDraw();
		} else sim.alpha(Math.max(sim.alpha(), alpha)).restart();
	}

	function updateMatches() {
		const s = q.trim().toLowerCase();
		matches = s ? new Set(simNodes.filter((n) => n.label.toLowerCase().includes(s) || n.text?.toLowerCase().includes(s))) : null;
		stats.matches = matches?.size ?? 0;
	}

	function readColours() {
		const cs = getComputedStyle(wrap);
		for (const k of ['doc', 'memory', 'derived', 'superseded', 'tag', 'note', 'ghost', 'link', 'label', 'hl', 'ring'])
			colours[k] = cs.getPropertyValue(`--g-${k}`).trim() || '#888';
	}

	let raf = 0;
	function requestDraw() {
		if (!raf) raf = requestAnimationFrame(() => ((raf = 0), draw()));
	}

	function draw() {
		if (!ctx || !size.w) return;
		const { w, h, dpr } = size;
		const { k } = t;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);
		ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * t.x, dpr * t.y);

		const focus = hover ?? (selectedId ? byId.get(selectedId) : null);
		const near = focus ? nbrs.get(focus.id) : null;
		const lit = (n) => !!focus && (n === focus || !!near?.has(n.id));
		const dim = (n) => (focus ? !lit(n) : !!matches && !matches.has(n));

		// links: faint batch, then the focused node's links in the accent
		const lw = Math.max(0.9 * display.thickness, 0.35 / k);
		const faint = new Path2D();
		const bright = new Path2D();
		for (const l of simLinks) {
			const p = focus && (l.source === focus || l.target === focus) ? bright : faint;
			p.moveTo(l.source.x, l.source.y);
			p.lineTo(l.target.x, l.target.y);
			if (display.arrows) arrow(p, l, lw);
		}
		ctx.lineWidth = lw;
		ctx.strokeStyle = ctx.fillStyle = colours.link;
		ctx.globalAlpha = focus || matches ? 0.08 : 0.3;
		ctx.stroke(faint);
		if (display.arrows) ctx.fill(faint);
		if (focus) {
			ctx.globalAlpha = 0.85;
			ctx.strokeStyle = ctx.fillStyle = colours.hl;
			ctx.lineWidth = lw * 1.4;
			ctx.stroke(bright);
			if (display.arrows) ctx.fill(bright);
		}

		// nodes
		for (const n of simNodes) {
			const g = group(n);
			ctx.globalAlpha = dim(n) ? 0.14 : g === 'ghost' || n.failed || n.forgotten ? 0.5 : 1;
			ctx.fillStyle = lit(n) || (matches?.has(n) && !focus) ? colours.hl : colours[g];
			ctx.beginPath();
			ctx.arc(n.x, n.y, radius(n), 0, Math.PI * 2);
			ctx.fill();
		}
		const sel = selectedId ? byId.get(selectedId) : null;
		if (sel) {
			ctx.globalAlpha = 1;
			ctx.strokeStyle = colours.ring;
			ctx.lineWidth = 1.5 / k;
			ctx.beginPath();
			ctx.arc(sel.x, sel.y, radius(sel) + 3 / k, 0, Math.PI * 2);
			ctx.stroke();
		}

		// labels in screen space; fade in past the zoom threshold (hubs a little earlier)
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.font = '500 12px "Inter Variable", system-ui, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'top';
		ctx.fillStyle = colours.label;
		const fewMatches = matches && matches.size <= 40;
		const labelled = focus ? [...simNodes.filter((n) => n !== focus), focus] : simNodes; // focus label on top
		for (const n of labelled) {
			let a = clamp((k * (1 + Math.min(n.deg, 30) / 60) - display.fade) / 0.35, 0, 1);
			if (lit(n) || n === sel || (fewMatches && matches?.has(n) && !focus)) a = 1;
			else if (focus) continue; // Obsidian: only the hovered node's neighbourhood keeps its labels
			else if (dim(n)) a *= 0.15;
			if (a < 0.02) continue;
			const sx = n.x * k + t.x;
			const sy = n.y * k + t.y + radius(n) * k + 4;
			if (sx < -100 || sx > w + 100 || sy < -20 || sy > h + 20) continue;
			ctx.globalAlpha = a;
			ctx.fillText(n.short, sx, sy);
		}
		ctx.globalAlpha = 1;
	}

	/** Small arrowhead at the target's rim, added to `p`. */
	function arrow(p, l, lw) {
		const dx = l.target.x - l.source.x;
		const dy = l.target.y - l.source.y;
		const d = Math.hypot(dx, dy) || 1;
		const ux = dx / d;
		const uy = dy / d;
		const tipX = l.target.x - ux * (radius(l.target) + 1);
		const tipY = l.target.y - uy * (radius(l.target) + 1);
		const s = Math.max(3, lw * 4);
		p.moveTo(tipX, tipY);
		p.lineTo(tipX - ux * s - uy * s * 0.5, tipY - uy * s + ux * s * 0.5);
		p.lineTo(tipX - ux * s + uy * s * 0.5, tipY - uy * s - ux * s * 0.5);
		p.closePath();
	}

	// ---- view helpers
	const toWorld = (p) => ({ x: (p.x - t.x) / t.k, y: (p.y - t.y) / t.k });
	function hit(p) {
		const w = toWorld(p);
		let best = null;
		let bestD = Infinity;
		for (const n of simNodes) {
			const d = Math.hypot(n.x - w.x, n.y - w.y) - radius(n);
			if (d < bestD) (bestD = d), (best = n);
		}
		return bestD < 6 / t.k ? best : null; // ponytail: linear scan, fine to ~5k nodes; quadtree if bigger
	}
	function zoomAt(p, k2) {
		k2 = clamp(k2, 0.04, 8);
		t.x = p.x - ((p.x - t.x) * k2) / t.k;
		t.y = p.y - ((p.y - t.y) * k2) / t.k;
		t.k = k2;
		requestDraw();
	}
	function fit() {
		if (!simNodes.length || !size.w) return;
		const xs = simNodes.map((n) => n.x);
		const ys = simNodes.map((n) => n.y);
		const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
		const w = size.w - (panelOpen && size.w > 700 ? 290 : 0); // keep clear of the settings panel
		const h = size.h - 36; // legend strip
		const k = clamp(Math.min(w / (x1 - x0 + 80), h / (y1 - y0 + 80)), 0.05, 2.5);
		animateTo({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k });
	}
	function zoomTo(n, k = Math.max(t.k, 2)) {
		// centre in the part of the canvas the detail panel doesn't cover
		const cx = size.w > 700 ? (size.w - 340) / 2 : size.w / 2;
		const cy = size.w > 700 ? size.h / 2 : size.h * 0.3;
		animateTo({ k, x: cx - n.x * k, y: cy - n.y * k });
	}
	let anim = 0;
	function animateTo(to) {
		cancelAnimationFrame(anim);
		if (reduced) return (Object.assign(t, to), requestDraw());
		const from = { ...t };
		const t0 = performance.now();
		const step = (now) => {
			const u = Math.min(1, (now - t0) / 350);
			const e = 1 - (1 - u) ** 3;
			t.x = from.x + (to.x - from.x) * e;
			t.y = from.y + (to.y - from.y) * e;
			t.k = from.k + (to.k - from.k) * e;
			draw();
			if (u < 1) anim = requestAnimationFrame(step);
		};
		anim = requestAnimationFrame(step);
	}
	function focusNode(id) {
		const n = byId.get(id);
		if (!n) return;
		selectedId = id;
		zoomTo(n);
	}

	// ---- pointer: pan, drag nodes, pinch, click, hover
	/** @type {Map<number, {x: number, y: number}>} */ const pointers = new Map();
	/** @type {any} */ let drag = null;
	const pos = (e) => {
		const r = canvas.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	};
	function onpointerdown(e) {
		canvas.setPointerCapture(e.pointerId);
		const p = pos(e);
		pointers.set(e.pointerId, p);
		if (pointers.size === 2) {
			release();
			const [a, b] = [...pointers.values()];
			drag = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, t0: { ...t }, m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, moved: true };
			return;
		}
		const node = hit(p);
		drag = { node, start: p, t0: { ...t }, moved: false };
		if (node) (node.fx = node.x), (node.fy = node.y);
	}
	function onpointermove(e) {
		const p = pos(e);
		if (!pointers.has(e.pointerId)) {
			const n = hit(p);
			if (n !== hover) {
				hover = n;
				canvas.style.cursor = n ? 'pointer' : 'grab';
				requestDraw();
			}
			return;
		}
		pointers.set(e.pointerId, p);
		if (!drag) return;
		if (drag.pinch) {
			const [a, b] = [...pointers.values()];
			if (!b) return;
			const k = clamp((drag.t0.k * Math.hypot(a.x - b.x, a.y - b.y)) / drag.d0, 0.04, 8);
			const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
			const w = { x: (drag.m0.x - drag.t0.x) / drag.t0.k, y: (drag.m0.y - drag.t0.y) / drag.t0.k };
			Object.assign(t, { k, x: m.x - w.x * k, y: m.y - w.y * k });
			return requestDraw();
		}
		if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 4) return;
		if (!drag.moved && drag.node && !reduced) sim.alphaTarget(0.25).restart();
		drag.moved = true;
		if (drag.node) {
			const w = toWorld(p);
			drag.node.fx = w.x;
			drag.node.fy = w.y;
			hover = drag.node;
			if (reduced) (drag.node.x = w.x), (drag.node.y = w.y), requestDraw();
		} else {
			canvas.style.cursor = 'grabbing';
			t.x = drag.t0.x + p.x - drag.start.x;
			t.y = drag.t0.y + p.y - drag.start.y;
			requestDraw();
		}
	}
	function release() {
		if (drag?.node) (drag.node.fx = null), (drag.node.fy = null);
		sim.alphaTarget(0);
	}
	function onpointerup(e) {
		pointers.delete(e.pointerId);
		if (!drag) return;
		if (!drag.moved && !drag.pinch) selectedId = drag.node?.id ?? null;
		release();
		if (e.pointerType !== 'mouse') hover = null;
		canvas.style.cursor = hover ? 'pointer' : 'grab';
		drag = pointers.size ? { ...drag, pinch: false, node: null, start: [...pointers.values()][0], t0: { ...t }, moved: true } : null;
		requestDraw();
	}
	function ondblclick(e) {
		const n = hit(pos(e));
		if (n) (selectedId = n.id), zoomTo(n, Math.max(t.k * 1.8, 2.5));
	}
	function onwheel(e) {
		e.preventDefault();
		const f = e.ctrlKey ? 0.01 : e.deltaMode ? 0.05 : 0.0016; // ctrlKey = trackpad pinch
		zoomAt(pos(e), t.k * Math.exp(-e.deltaY * f));
	}

	function onkeydown(e) {
		const typing = /INPUT|TEXTAREA|SELECT/.test(/** @type {HTMLElement} */ (e.target)?.tagName ?? '');
		if (e.key === '/' && !typing) {
			e.preventDefault();
			panelOpen = true;
			requestAnimationFrame(() => searchEl?.focus());
		} else if (e.key === 'Escape') {
			if (typing && q) q = '';
			else selectedId = null;
		}
	}
	function onsearchkey(e) {
		if (e.key === 'Enter' && matches?.size) focusNode([...matches].sort((a, b) => b.deg - a.deg)[0].id);
	}

	// ---- lifecycle
	onMount(() => {
		reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (matchMedia('(max-width: 700px)').matches) panelOpen = false;
		ctx = canvas.getContext('2d');
		readColours();
		const ro = new ResizeObserver(() => {
			const r = wrap.getBoundingClientRect();
			size = { w: r.width, h: r.height, dpr: devicePixelRatio || 1 };
			canvas.width = Math.round(r.width * size.dpr);
			canvas.height = Math.round(r.height * size.dpr);
			if (!fitted && simNodes.length) {
				fitted = true;
				fit();
			} else requestDraw();
		});
		ro.observe(wrap);
		const mo = new MutationObserver(() => requestAnimationFrame(() => (readColours(), draw())));
		mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
		canvas.addEventListener('wheel', onwheel, { passive: false });
		return () => {
			ro.disconnect();
			mo.disconnect();
			sim.stop();
			cancelAnimationFrame(raf);
			cancelAnimationFrame(anim);
		};
	});

	let first = true;
	$effect(() => {
		({ ...show });
		rawNodes;
		untrack(() => {
			rebuild();
			if (first) {
				// settle most of the layout up front so the first frame is already a graph, then let it breathe
				first = false;
				applyForces();
				sim.alpha(1);
				sim.tick(simNodes.length > 800 ? 120 : 300);
				reheat(0.08);
			} else reheat(0.4);
		});
	});
	$effect(() => {
		({ ...forces });
		untrack(() => {
			if (first) return;
			applyForces();
			reheat(0.4);
		});
	});
	$effect(() => {
		display.size;
		untrack(() => /** @type {any} */ (sim.force('collide')).radius((n) => radius(n) + 2));
	});
	$effect(() => {
		({ ...display });
		q;
		selectedId;
		untrack(() => (updateMatches(), requestDraw()));
	});

	// ---- detail panel
	let sel = $derived.by(() => {
		version;
		return selectedId ? byId.get(selectedId) : null;
	});
	let linked = $derived.by(() => {
		version;
		if (!sel) return [];
		return [...(nbrs.get(sel.id) ?? [])].map((id) => byId.get(id)).filter(Boolean).sort((a, b) => b.deg - a.deg || a.label.localeCompare(b.label));
	});
	const fmtDate = (s) => {
		const d = new Date(s);
		return isNaN(+d) ? s : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
	};
	let summary = $derived(
		`Knowledge graph with ${stats.nodes} nodes and ${stats.links} links. Most connected: ${top.slice(0, 5).map((n) => n.label).join(', ') || 'none'}.`
	);
</script>

<svelte:window {onkeydown} />

<div class="graph" bind:this={wrap}>
	<!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
	<canvas
		bind:this={canvas}
		role="img"
		aria-label={summary}
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		onpointercancel={onpointerup}
		onpointerleave={() => pointers.size || ((hover = null), requestDraw())}
		{ondblclick}
	></canvas>

	<ul class="legend" aria-label="Legend">
		{#each GROUPS.filter(([g]) => counts[g]) as [g, label]}
			<li><span class="dot" style:background="var(--g-{g})" class:ghost={g === 'ghost'}></span>{label} <span class="n">{counts[g]}</span></li>
		{/each}
	</ul>

	<!-- Settings (Obsidian's graph controls). Bottom sheet on phones. -->
	<div class="panel" class:open={panelOpen}>
		<div class="phead">
			<span class="stats">{stats.nodes} nodes · {stats.links} links</span>
			<button class="ghost icon" aria-label="Fit graph to view" title="Fit to view" onclick={fit}><Maximize size={16} /></button>
			<button class="ghost icon" aria-label={panelOpen ? 'Hide graph settings' : 'Show graph settings'} aria-expanded={panelOpen} onclick={() => (panelOpen = !panelOpen)}>
				{#if panelOpen}<X size={16} />{:else}<SlidersHorizontal size={16} />{/if}
			</button>
		</div>
		{#if panelOpen}
			<div class="pbody">
				<details open>
					<summary>Filters</summary>
					<input class="search" type="search" placeholder="Search nodes…  /" aria-label="Search nodes" bind:this={searchEl} bind:value={q} onkeydown={onsearchkey} />
					{#if q.trim()}<p class="hint">{stats.matches} match{stats.matches === 1 ? '' : 'es'}{stats.matches ? ' · Enter to focus' : ''}</p>{/if}
					{#if source === 'vault'}
						<label class="sw"><span>Tags</span><input type="checkbox" role="switch" bind:checked={show.tag} /></label>
						<label class="sw"><span>Unresolved links</span><input type="checkbox" role="switch" bind:checked={show.ghost} /></label>
					{:else}
						<label class="sw"><span>Documents</span><input type="checkbox" role="switch" bind:checked={show.doc} /></label>
						<label class="sw"><span>Memories</span><input type="checkbox" role="switch" bind:checked={show.memory} /></label>
						<label class="sw"><span>Tags</span><input type="checkbox" role="switch" bind:checked={show.tag} /></label>
						<label class="sw"><span>Show superseded</span><input type="checkbox" role="switch" bind:checked={show.superseded} disabled={!show.memory} /></label>
						<label class="sw"><span>Show forgotten</span><input type="checkbox" role="switch" bind:checked={show.forgotten} disabled={!show.memory} /></label>
					{/if}
					<label class="sw"><span>Orphans</span><input type="checkbox" role="switch" bind:checked={show.orphans} /></label>
				</details>
				<details open>
					<summary>Display</summary>
					<label class="sl"><span>Arrows</span><input type="checkbox" role="switch" bind:checked={display.arrows} /></label>
					<label class="sl"><span>Text fade threshold</span><input type="range" min="0.2" max="4" step="0.05" bind:value={display.fade} /></label>
					<label class="sl"><span>Node size</span><input type="range" min="0.4" max="3" step="0.05" bind:value={display.size} /></label>
					<label class="sl"><span>Link thickness</span><input type="range" min="0.2" max="4" step="0.05" bind:value={display.thickness} /></label>
				</details>
				<details>
					<summary>Forces</summary>
					<label class="sl"><span>Center force</span><input type="range" min="0" max="0.3" step="0.005" bind:value={forces.center} /></label>
					<label class="sl"><span>Repel force</span><input type="range" min="0" max="400" step="5" bind:value={forces.repel} /></label>
					<label class="sl"><span>Link force</span><input type="range" min="0" max="1.5" step="0.02" bind:value={forces.link} /></label>
					<label class="sl"><span>Link distance</span><input type="range" min="5" max="200" step="1" bind:value={forces.distance} /></label>
				</details>
			</div>
		{/if}
	</div>

	{#if sel}
		<aside class="detail" aria-label="Node details">
			<div class="dhead">
				<span class="dot" style:background="var(--g-{group(sel)})"></span>
				<span class="kind">{TYPE_LABEL[sel.type] ?? sel.type}</span>
				{#if sel.relation}<span class="badge">{sel.relation}</span>{/if}
				{#if sel.type === 'memory'}<span class="badge" class:old={sel.latest === false}>{sel.latest === false ? 'superseded' : 'latest'}</span>{/if}
				{#if sel.inference}<span class="badge">inferred</span>{/if}
				{#if sel.forgotten}<span class="badge old">forgotten</span>{/if}
				{#if sel.failed}<span class="badge old">failed</span>{/if}
				<button class="ghost icon close" aria-label="Close details (Esc)" onclick={() => (selectedId = null)}><X size={16} /></button>
			</div>
			<h2>{sel.label}</h2>
			<dl>
				{#if sel.created}<dt>Created</dt><dd>{fmtDate(sel.created)}</dd>{/if}
				{#if sel.source}<dt>Source</dt><dd>{sel.source}</dd>{/if}
				{#if sel.version}<dt>Version</dt><dd>{sel.version}</dd>{/if}
				{#if sel.path}<dt>File</dt><dd class="path">{sel.path}</dd>{/if}
				<dt>Links</dt><dd>{sel.deg}</dd>
			</dl>
			{#if sel.url}
				<a class="open" href={sel.url} target={sel.type === 'note' ? undefined : '_blank'} rel="noreferrer">
					<ExternalLink size={14} /> {sel.type === 'note' ? 'Open in Obsidian' : 'Open source'}
				</a>
			{/if}
			{#if sel.text && sel.text !== sel.label}<p class="text">{sel.text}</p>{/if}
			{#if linked.length}
				<h3>Linked · {linked.length}</h3>
				<ul class="linked">
					{#each linked.slice(0, 150) as n (n.id)}
						<li>
							<button class="ghost" onclick={() => focusNode(n.id)}>
								<span class="dot" style:background="var(--g-{group(n)})"></span><span class="lbl">{n.label}</span><span class="n">{n.deg}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</aside>
	{/if}

	<!-- Text alternative to the canvas; becomes visible when keyboard focus enters it. -->
	<nav class="alt" aria-label="Most connected nodes">
		<h2>Most connected nodes</h2>
		<ol>
			{#each top as n (n.id)}
				<li><button onclick={() => focusNode(n.id)}>{n.label} — {TYPE_LABEL[n.type]}, {n.deg} links</button></li>
			{/each}
		</ol>
	</nav>
</div>

<style>
	.graph {
		/* Colour groups (validated categorical slots: blue / aqua / amber) + neutral greys like Obsidian's default nodes. */
		--g-doc: #3987e5;
		--g-derived: #199e70;
		--g-tag: #c98500;
		--g-memory: #b3b3b3;
		--g-note: #b3b3b3;
		--g-superseded: #5e5e5e;
		--g-ghost: #6b6b6b;
		--g-link: #d0d0d0;
		--g-label: var(--text);
		--g-hl: var(--accent);
		--g-ring: var(--text);
		position: relative;
		height: 100%;
		min-height: 360px;
		border-radius: var(--radius);
		border: 1px solid var(--line);
		background: var(--bg);
		overflow: hidden;
	}
	:global(:root[data-theme='light']) .graph {
		--g-doc: #2a78d6;
		--g-derived: #1baf7a;
		--g-tag: #eda100;
		--g-memory: #8a8a8a;
		--g-note: #8a8a8a;
		--g-superseded: #c4c4c4;
		--g-ghost: #bdbdbd;
		--g-link: #555555;
	}
	canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }

	.dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; flex: none; }
	.dot.ghost { opacity: 0.55; }
	.n { color: var(--faint); font-variant-numeric: tabular-nums; }

	.legend {
		position: absolute; left: 12px; bottom: 10px; margin: 0; padding: 6px 10px;
		list-style: none; display: flex; flex-wrap: wrap; gap: 4px 14px;
		font-size: var(--fs-xs); color: var(--muted);
		background: color-mix(in srgb, var(--bg) 80%, transparent); border-radius: var(--radius-sm);
		pointer-events: none; max-width: calc(100% - 24px); box-sizing: border-box;
	}
	.legend li { display: flex; align-items: center; gap: 6px; }

	.panel {
		position: absolute; top: 10px; right: 10px; width: 264px; max-height: calc(100% - 20px);
		display: flex; flex-direction: column;
		background: var(--surface); border: 1px solid var(--line); border-radius: 10px;
		box-shadow: var(--shadow); font-size: var(--fs-sm); box-sizing: border-box;
	}
	.panel:not(.open) { width: auto; }
	.phead { display: flex; align-items: center; gap: 2px; padding: 4px 4px 4px 12px; }
	.stats { flex: 1; color: var(--muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.panel:not(.open) .stats { margin-right: 4px; }
	.phead button { width: 30px; min-height: 30px; }
	.pbody { overflow-y: auto; padding: 0 12px 10px; border-top: 1px solid var(--line); }
	details { border-bottom: 1px solid var(--line); padding: 8px 0; }
	details:last-child { border-bottom: 0; }
	summary { cursor: pointer; font-weight: 600; color: var(--text); padding: 2px 0 6px; list-style-position: inside; }
	.search { width: 100%; margin-bottom: 6px; }
	.hint { margin: -2px 0 6px; font-size: var(--fs-xs); color: var(--muted); }
	.sw, .sl { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 30px; color: var(--muted); }
	.sl { flex-wrap: wrap; }
	.sl input[type='range'] { width: 100%; min-height: 0; padding: 0; border: 0; background: transparent; accent-color: var(--accent); }
	.sl:has(input[type='range']) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; min-height: 0; margin-bottom: 6px; }
	.sl input[type='range'] { justify-self: stretch; }
	/* Obsidian-like switch */
	input[role='switch'] {
		appearance: none; width: 30px; height: 17px; min-height: 0; padding: 0; margin: 0;
		border-radius: 999px; background: var(--surface-3); border: 0; position: relative; cursor: pointer; flex: none;
		transition: background 0.15s;
	}
	input[role='switch']::after {
		content: ''; position: absolute; top: 2px; left: 2px; width: 13px; height: 13px; border-radius: 50%;
		background: var(--text); transition: transform 0.15s;
	}
	input[role='switch']:checked { background: var(--accent); }
	input[role='switch']:checked::after { transform: translateX(13px); background: var(--on-accent); }
	input[role='switch']:disabled { opacity: 0.4; }

	.detail {
		position: absolute; top: 10px; right: 10px; bottom: 10px; width: 320px; z-index: 2;
		overflow-y: auto; box-sizing: border-box; padding: 14px 16px;
		background: var(--surface); border: 1px solid var(--line); border-radius: 10px; box-shadow: var(--shadow);
	}
	.dhead { display: flex; align-items: center; gap: 8px; font-size: var(--fs-xs); color: var(--muted); }
	.kind { text-transform: uppercase; letter-spacing: 0.06em; font-weight: 600; }
	.badge { padding: 1px 7px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-weight: 600; }
	.badge.old { background: var(--surface-3); color: var(--muted); }
	.close { margin-left: auto; width: 28px; min-height: 28px; }
	.detail h2 { font-size: var(--fs-lg); margin: 8px 0 10px; line-height: 1.3; overflow-wrap: anywhere; }
	dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 0 0 10px; font-size: var(--fs-sm); }
	dt { color: var(--faint); }
	dd { margin: 0; color: var(--muted); }
	.path { overflow-wrap: anywhere; }
	.open { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-sm); color: var(--accent); text-decoration: none; margin-bottom: 10px; }
	.open:hover { text-decoration: underline; }
	.text {
		margin: 0 0 12px; font-size: var(--fs-sm); color: var(--text); white-space: pre-wrap; overflow-wrap: anywhere;
		max-height: 260px; overflow-y: auto; padding: 10px 12px; background: var(--surface-2); border-radius: var(--radius-sm);
	}
	.detail h3 { font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--faint); margin: 4px 0 4px; }
	.linked { list-style: none; margin: 0; padding: 0; }
	.linked button {
		display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
		padding: 4px 6px; min-height: 30px; font-size: var(--fs-sm); color: var(--muted);
	}
	.linked button:hover { color: var(--text); }
	.lbl { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

	.alt:not(:focus-within) {
		position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
	}
	.alt:focus-within {
		position: absolute; left: 10px; top: 10px; bottom: 10px; width: 300px; overflow-y: auto; z-index: 3;
		background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px; box-sizing: border-box;
	}
	.alt h2 { font-size: var(--fs-sm); margin: 4px 0; }
	.alt ol { margin: 0; padding-left: 20px; font-size: var(--fs-sm); }
	.alt button { background: none; border: 0; min-height: 28px; padding: 2px 4px; text-align: left; }

	@media (max-width: 700px) {
		.graph { border-radius: var(--radius-sm); }
		.panel.open {
			position: fixed; top: auto; left: 0; right: 0; bottom: 0; width: auto; max-height: 62vh; z-index: 20;
			border-radius: 16px 16px 0 0; box-shadow: 0 -8px 30px rgb(0 0 0 / 0.35);
		}
		.panel.open .phead { padding: 8px 8px 8px 16px; }
		.panel.open > * { width: 100%; box-sizing: border-box; }
		.pbody { padding: 0 16px 16px; }
		.sw, .sl { min-height: 40px; }
		.detail {
			position: fixed; top: auto; left: 0; right: 0; bottom: 0; width: auto; max-height: 60vh; z-index: 21;
			border-radius: 16px 16px 0 0; box-shadow: 0 -8px 30px rgb(0 0 0 / 0.35);
		}
		.legend { bottom: 6px; left: 6px; gap: 2px 10px; }
		.panel:not(.open) .stats { display: none; }
	}
</style>
