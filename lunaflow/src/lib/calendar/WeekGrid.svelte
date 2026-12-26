<script>
	// Google-Calendar-style week time grid: hour rows, one column per day, blocks placed by time.
	import { flushSync, untrack } from 'svelte';
	import { Check, X, Flag, CalendarDays } from '@lucide/svelte';
	import { hue } from '$lib/widgets/timetable/hue.js';
	import { lanes, mins } from './layout.js';
	import { fmtDate } from '$lib/charts/format.js';

	/** @typedef {import('./layout.js').Item} CalItem */
	/**
	 * @type {{days:string[], items:CalItem[], today:string, now:Date, snapKey?:number|string, startOffset?:number, activeKey?:string|null, selectedKeys?:Set<string>, onselect?:(keys:Set<string>)=>void, onexpand?:(dir:number)=>void, onpick:(it:CalItem, pos?:{colLeft:number, colRight:number, y:number})=>void, oncreate?:(sel:{day:string, start:string, end:string, colLeft:number, colRight:number, y:number})=>void, onmove?:(info:{item:CalItem, day:string, start:string, end:string, dayDelta:number, minDelta:number})=>void, oncontext?:(info:any)=>void, onhover?:(info:any)=>void, draft?:{day:string, start:string, end:string, title?:string}|null}}
	 */
	let { days, items, today, now, snapKey = 0, startOffset = 14, activeKey = null, selectedKeys = new Set(), onselect = undefined, onexpand = undefined, onpick, oncreate = undefined, onmove = undefined, oncontext = undefined, onhover = undefined, draft = null } = $props();

	const HOUR = 54;
	let timed = $derived(items.filter((i) => i.start));
	let allDay = $derived(items.filter((i) => !i.start));
	// Full 24h day (00:00–24:00), scrollable, auto-centered on 08:00 on mount
	const from = 0;
	const to = 24;
	let hours = Array.from({ length: 24 }, (_, i) => i);
	const nowMin = $derived(now.getHours() * 60 + now.getMinutes());
	const nowHM = $derived(now.toTimeString().slice(0, 5));

	/** @type {HTMLDivElement | undefined} */
	let scroller = $state();
	/** @type {{ x: number, y: number, sl: number, st: number } | null} */
	let pan = $state(null);
	let targetSL = /** @type {number | null} */ (null);
	let rafId = 0;

	$effect(() => {
		if (scroller) scroller.scrollTop = 8 * HOUR;
	});

	function colWidth() {
		if (!scroller) return 150;
		const col = scroller.querySelector('.col');
		return col ? col.getBoundingClientRect().width : (scroller.clientWidth - 56) / 7;
	}

	// Snap horizontally to the initial/selected week ONLY when snapKey (<, >, Today) changes
	$effect(() => {
		snapKey;
		untrack(() => {
			if (!scroller || days.length <= 7) return;
			scroller.scrollLeft = Math.round(startOffset * colWidth());
			targetSL = null;
		});
	});

	function onScroll() {
		if (!scroller || !onexpand || days.length <= 7) return;
		const w = colWidth();
		if (w <= 0) return;
		const maxSL = scroller.scrollWidth - scroller.clientWidth;
		if (scroller.scrollLeft < 3 * w) {
			const prevSW = scroller.scrollWidth;
			flushSync(() => onexpand(-1));
			const added = scroller.scrollWidth - prevSW;
			scroller.scrollLeft += added;
			if (targetSL != null) targetSL += added;
		} else if (scroller.scrollLeft > maxSL - 3 * w) {
			onexpand(1);
		}
	}

	function stepScroll() {
		if (!scroller || targetSL == null) {
			rafId = 0;
			return;
		}
		const diff = targetSL - scroller.scrollLeft;
		if (Math.abs(diff) < 0.75) {
			scroller.scrollLeft = targetSL;
			targetSL = null;
			rafId = 0;
			return;
		}
		scroller.scrollLeft += diff * 0.11;
		rafId = requestAnimationFrame(stepScroll);
	}

	/** @param {WheelEvent} e */
	function onWheel(e) {
		if (!scroller || !e.shiftKey) return;
		e.preventDefault();
		const mult = e.deltaMode === 1 ? 10 : 0.28;
		const delta = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * mult;
		const maxSL = scroller.scrollWidth - scroller.clientWidth;
		targetSL = Math.max(0, Math.min(maxSL, (targetSL ?? scroller.scrollLeft) + delta));
		if (!rafId) rafId = requestAnimationFrame(stepScroll);
	}

	/** @param {string} day */
	function placed(day) {
		const dayItems = timed
			.filter((i) => i.day === day)
			.map((i) => ({
				...i,
				start: /** @type {string} */ (i.start),
				end: i.end ?? addMin(/** @type {string} */ (i.start), 60)
			}))
			.sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));

		// Group into overlapping clusters, then cascade by start-time waves
		/** @type {any[][]} */
		const clusters = [];
		let cur = [];
		let clusterEnd = '';
		for (const it of dayItems) {
			if (cur.length && it.start >= clusterEnd) {
				clusters.push(cur);
				cur = [];
			}
			cur.push(it);
			if (it.end > clusterEnd) clusterEnd = it.end;
		}
		if (cur.length) clusters.push(cur);

		/** @type {any[]} */
		const placedItems = [];
		for (const cluster of clusters) {
			/** @type {any[][]} */
			const waves = [];
			for (const it of cluster) {
				const last = waves[waves.length - 1];
				if (last && last[0].start === it.start) last.push(it);
				else waves.push([it]);
			}

			/** @type {{ endMin: number, startMin: number, left: number }[]} */
			let active = [];
			waves.forEach((wave, wi) => {
				const wStart = mins(wave[0].start);
				active = active.filter((a) => a.endMin > wStart);
				let baseLeft = 0;
				if (active.length) {
					const topActive = active[active.length - 1];
					const gap = wStart - topActive.startMin;
					const step = gap < 45 && active.length === 1 ? 32 : 7;
					baseLeft = Math.min(48, topActive.left + step);
				}
				const avail = 100 - baseLeft;
				const m = wave.length;
				const slotW = avail / m;
				wave.forEach((b, i) => {
					const leftPct = baseLeft + i * slotW;
					const widthPct = i === m - 1 ? 100 - leftPct : slotW;
					const top = ((mins(b.start) - from * 60) / 60) * HOUR;
					const h = Math.max(((mins(b.end) - mins(b.start)) / 60) * HOUR - 3, 22);
					let leftExpr = `calc(${leftPct}% + 3px)`;
					let widthExpr = `calc(${widthPct}% - 6px)`;
					let z = 1 + wi;
					if (activeKey && b.key === activeKey) {
						leftExpr = '3px';
						widthExpr = 'calc(100% - 6px)';
						z = 12;
					}
					placedItems.push({
						b: { ...b, lane: i, lanes: m },
						style: `top:${top + 1}px;height:${h}px;left:${leftExpr};width:${widthExpr};z-index:${z}`,
						short: h < 44
					});
					active.push({ startMin: wStart, endMin: mins(b.end), left: leftPct });
				});
			});
		}
		return placedItems;
	}
	/** @param {string} t @param {number} n */
	const addMin = (t, n) => {
		const m = Math.min(mins(t) + n, 24 * 60 - 1);
		return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
	};
	/** @param {CalItem} it */
	const past = (it) => it.day < today || (it.day === today && (it.end ?? it.start ?? '99') <= nowHM);

	// Drag-to-create time selection
	const fmtMin = (/** @type {number} */ m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
	const snap = (/** @type {number} */ m, step = 15) => Math.max(from * 60, Math.min(to * 60, Math.round(m / step) * step));
	/** @type {{ day: string, anchorMin: number, curMin: number, startY: number, moved: boolean, top: number, left: number, right: number } | null} */
	let drag = $state(null);
	/** @type {{ item: CalItem, origDayIdx: number, startX: number, startY: number, origStartMin: number, dur: number, curDay: string, curStartMin: number, dayDelta: number, minDelta: number, moved: boolean } | null} */
	let moveItem = $state(null);
	/** @type {{ startX: number, startY: number, curX: number, curY: number, baseKeys: Set<string> } | null} */
	let marquee = $state(null);
	let suppressNextClick = false;

	/** @param {PointerEvent} e @param {CalItem} b @param {string} d */
	function startMove(e, b, d) {
		if (e.button !== 0 || e.shiftKey) return;
		if (!onmove || !b.start) return;
		const sMin = mins(b.start);
		const eMin = b.end ? mins(b.end) : Math.min(24 * 60, sMin + 60);
		const dur = Math.max(15, eMin - sMin);
		const origDayIdx = days.indexOf(d);
		moveItem = { item: b, origDayIdx, startX: e.clientX, startY: e.clientY, origStartMin: sMin, dur, curDay: d, curStartMin: sMin, dayDelta: 0, minDelta: 0, moved: false };
	}

	/** @param {PointerEvent} e */
	function handleMove(e) {
		if (marquee && scroller) {
			const rect = scroller.getBoundingClientRect();
			const curX = e.clientX - rect.left + scroller.scrollLeft;
			const curY = e.clientY - rect.top + scroller.scrollTop;
			marquee = { ...marquee, curX, curY };
			const x1 = Math.min(marquee.startX, curX);
			const x2 = Math.max(marquee.startX, curX);
			const y1 = Math.min(marquee.startY, curY);
			const y2 = Math.max(marquee.startY, curY);
			const next = new Set(marquee.baseKeys);
			for (const el of scroller.querySelectorAll('.blk[data-key]')) {
				const bRect = el.getBoundingClientRect();
				const bx1 = bRect.left - rect.left + scroller.scrollLeft;
				const bx2 = bx1 + bRect.width;
				const by1 = bRect.top - rect.top + scroller.scrollTop;
				const by2 = by1 + bRect.height;
				if (bx1 < x2 && bx2 > x1 && by1 < y2 && by2 > y1) {
					const k = /** @type {HTMLElement} */ (el).dataset.key;
					if (k) next.add(k);
				}
			}
			onselect?.(next);
			return;
		}
		if (moveItem && scroller) {
			const moved = moveItem.moved || Math.hypot(e.clientX - moveItem.startX, e.clientY - moveItem.startY) >= 6;
			const rect = scroller.getBoundingClientRect();
			const w = colWidth();
			const relX = e.clientX - rect.left - 56 + scroller.scrollLeft;
			const colIdx = Math.max(0, Math.min(days.length - 1, Math.floor(relX / w)));
			const dyMin = ((e.clientY - moveItem.startY) / HOUR) * 60;
			const nextStart = Math.max(0, Math.min(24 * 60 - moveItem.dur, snap(moveItem.origStartMin + dyMin)));
			moveItem = {
				...moveItem,
				curDay: days[colIdx],
				curStartMin: nextStart,
				dayDelta: colIdx - moveItem.origDayIdx,
				minDelta: nextStart - moveItem.origStartMin,
				moved
			};
			return;
		}
		moveDrag(e);
	}

	/** @param {PointerEvent} e */
	function handleUp(e) {
		if (marquee) {
			marquee = null;
			return;
		}
		if (moveItem) {
			const m = moveItem;
			moveItem = null;
			if (m.moved && onmove) {
				suppressNextClick = true;
				setTimeout(() => (suppressNextClick = false), 50);
				onmove({
					item: m.item,
					day: m.curDay,
					start: fmtMin(m.curStartMin),
					end: fmtMin(Math.min(24 * 60 - 1, m.curStartMin + m.dur)),
					dayDelta: m.dayDelta,
					minDelta: m.minDelta
				});
			}
			return;
		}
		endDrag(e);
	}

	/** @param {PointerEvent} e @param {string} d */
	function startDrag(e, d) {
		if (e.button !== 0) return;
		if (/** @type {HTMLElement} */ (e.target).closest('.blk')) return;
		if (e.shiftKey && scroller && onselect) {
			const rect = scroller.getBoundingClientRect();
			const sx = e.clientX - rect.left + scroller.scrollLeft;
			const sy = e.clientY - rect.top + scroller.scrollTop;
			marquee = { startX: sx, startY: sy, curX: sx, curY: sy, baseKeys: new Set(selectedKeys) };
			scroller.setPointerCapture(e.pointerId);
			return;
		}
		if (selectedKeys.size) onselect?.(new Set());
		if (!oncreate) return;
		const col = /** @type {HTMLElement} */ (e.currentTarget);
		const rect = col.getBoundingClientRect();
		const m0 = snap(from * 60 + ((e.clientY - rect.top) / HOUR) * 60);
		drag = { day: d, anchorMin: m0, curMin: m0, startY: e.clientY, moved: false, top: rect.top, left: rect.left, right: rect.right };
		col.setPointerCapture(e.pointerId);
	}

	/** @param {PointerEvent} e */
	function moveDrag(e) {
		if (pan && scroller) {
			scroller.scrollLeft = pan.sl - (e.clientX - pan.x);
			scroller.scrollTop = pan.st - (e.clientY - pan.y);
			return;
		}
		if (!drag) return;
		const m = snap(from * 60 + ((e.clientY - drag.top) / HOUR) * 60);
		const moved = drag.moved || Math.abs(e.clientY - drag.startY) >= 6;
		drag = { ...drag, curMin: m, moved };
	}

	/** @param {PointerEvent} e */
	function endDrag(e) {
		if (pan) {
			pan = null;
			return;
		}
		if (!drag || !oncreate) return;
		if (!drag.moved) {
			drag = null;
			return;
		}
		let a = Math.min(drag.anchorMin, drag.curMin);
		let b = Math.max(drag.anchorMin, drag.curMin);
		if (b - a < 15) b = Math.min(to * 60, a + 15);
		const sel = { day: drag.day, start: fmtMin(a), end: fmtMin(b), colLeft: drag.left, colRight: drag.right, y: e.clientY };
		drag = null;
		oncreate(sel);
	}

	/** @param {MouseEvent} e @param {string} d */
	function dblCreate(e, d) {
		if (!oncreate) return;
		if (/** @type {HTMLElement} */ (e.target).closest('.blk')) return;
		const col = /** @type {HTMLElement} */ (e.currentTarget);
		const rect = col.getBoundingClientRect();
		const m0 = snap(from * 60 + ((e.clientY - rect.top) / HOUR) * 60);
		const a = Math.min(m0, to * 60 - 60);
		const b = Math.min(to * 60, a + 60);
		oncreate({ day: d, start: fmtMin(a), end: fmtMin(b), colLeft: rect.left, colRight: rect.right, y: e.clientY });
	}

	const floorSnap = (/** @type {number} */ m, step = 15) => Math.max(from * 60, Math.min(to * 60 - 15, Math.floor(m / step) * step));

	/** @param {MouseEvent} e @param {string} d */
	function colContext(e, d) {
		if (!oncontext) return;
		if (/** @type {HTMLElement} */ (e.target).closest('.blk')) return;
		e.preventDefault();
		const col = /** @type {HTMLElement} */ (e.currentTarget);
		const rect = col.getBoundingClientRect();
		const m0 = floorSnap(from * 60 + ((e.clientY - rect.top) / HOUR) * 60);
		const a = Math.min(m0, to * 60 - 60);
		const b = Math.min(to * 60, a + 60);
		oncontext({ kind: 'slot', day: d, start: fmtMin(a), end: fmtMin(b), colLeft: rect.left, colRight: rect.right, x: e.clientX, y: e.clientY });
	}

	/** @param {MouseEvent} e @param {string} d */
	function colHover(e, d) {
		if (!onhover) return;
		const col = /** @type {HTMLElement} */ (e.currentTarget);
		const rect = col.getBoundingClientRect();
		const m0 = floorSnap(from * 60 + ((e.clientY - rect.top) / HOUR) * 60);
		const a = Math.min(m0, to * 60 - 60);
		const b = Math.min(to * 60, a + 60);
		const slot = { day: d, start: fmtMin(a), end: fmtMin(b), colLeft: rect.left, colRight: rect.right, y: e.clientY };
		if (/** @type {HTMLElement} */ (e.target).closest('.blk')) {
			onhover({ slot, keepItem: true });
			return;
		}
		onhover({ slot });
	}
</script>

<svelte:window onpointermove={handleMove} onpointerup={handleUp} onpointercancel={() => { drag = null; moveItem = null; pan = null; marquee = null; }} />

<div
	class="scroll-wrap"
	class:grabbing={!!pan || !!moveItem?.moved}
	class:selecting={!!marquee}
	bind:this={scroller}
	onwheel={onWheel}
	onscroll={onScroll}
>
<div class="grid" style:--hour="{HOUR}px" style:--n={days.length}>
	{#if marquee}
		<div
			class="marquee"
			style="left:{Math.min(marquee.startX, marquee.curX)}px;top:{Math.min(marquee.startY, marquee.curY)}px;width:{Math.abs(marquee.curX - marquee.startX)}px;height:{Math.abs(marquee.curY - marquee.startY)}px"
		></div>
	{/if}
	<div class="head">
		<span class="corner"></span>
		{#each days as d}
			<div class="dh" class:today={d === today} class:past={d < today}>
				<span class="dow">{fmtDate(d, { weekday: 'short' })}</span>
				<span class="num">{+d.slice(8)}</span>
			</div>
		{/each}
	</div>

	{#if allDay.length}
		<div class="allday">
			<span class="gut">all day</span>
			{#each days as d}
				<div class="adcol" class:today={d === today}>
					{#each allDay.filter((i) => i.day === d) as it (it.key)}
						<button class="chip {it.kind}" style:--h={/** @type {any} */ (it).color ?? hue(it.name)} onclick={() => onpick(it)} title={it.name}>
							{#if it.kind === 'due'}<Flag size={11} />{:else}<CalendarDays size={11} />{/if}
							<span>{it.name}</span>
						</button>
					{/each}
				</div>
			{/each}
		</div>
	{/if}

	<div class="body" style:height="{hours.length * HOUR}px">
		{#if days.includes(today)}
			{@const nowTop = ((nowMin - from * 60) / 60) * HOUR}
			<span class="now-line" style:top="{nowTop}px"></span>
		{/if}
		<div class="gutter">
			{#each hours as h, i}
				{#if i}<span style:top="{i * HOUR}px">{String(h).padStart(2, '0')}:00</span>{/if}
			{/each}
			{#if days.includes(today)}
				<span class="now-pill" style:top="{((nowMin - from * 60) / 60) * HOUR}px">{nowHM}</span>
			{/if}
		</div>
		{#each days as d}
			<div
				class="col"
				class:today={d === today}
				class:weekend={['Sat', 'Sun'].includes(fmtDate(d, { weekday: 'short' }))}
				class:creatable={!!oncreate}
				onpointerdown={(e) => startDrag(e, d)}
				ondblclick={(e) => dblCreate(e, d)}
				oncontextmenu={(e) => colContext(e, d)}
				onmousemove={(e) => colHover(e, d)}
				onmouseleave={() => onhover?.(null)}
			>
				{#if moveItem && moveItem.moved && moveItem.curDay === d}
					{@const top = ((moveItem.curStartMin - from * 60) / 60) * HOUR}
					{@const h = Math.max((moveItem.dur / 60) * HOUR, 24)}
					<div class="ghost-blk" style="top:{top}px;height:{h}px">
						<span>{moveItem.item.name}</span>
						<small>{fmtMin(moveItem.curStartMin)}–{fmtMin(moveItem.curStartMin + moveItem.dur)}</small>
					</div>
				{:else if drag && drag.moved && drag.day === d}
					{@const sMin = Math.min(drag.anchorMin, drag.curMin)}
					{@const eMin = Math.max(drag.anchorMin, drag.curMin, sMin + 15)}
					{@const top = ((sMin - from * 60) / 60) * HOUR}
					{@const h = Math.max(((eMin - sMin) / 60) * HOUR, 24)}
					<div class="ghost-blk" style="top:{top}px;height:{h}px">
						<span>New event</span>
						<small>{fmtMin(sMin)}–{fmtMin(eMin)}</small>
					</div>
				{:else if draft && draft.day === d}
					{@const sMin = mins(draft.start)}
					{@const eMin = Math.max(sMin + 15, mins(draft.end))}
					{@const top = ((sMin - from * 60) / 60) * HOUR}
					{@const h = Math.max(((eMin - sMin) / 60) * HOUR, 24)}
					<div class="ghost-blk" style="top:{top}px;height:{h}px">
						<span>{draft.title?.trim() || 'New event'}</span>
						<small>{draft.start}–{draft.end}</small>
					</div>
				{/if}
				{#each placed(d) as { b, style, short } (b.key)}
					<button
						class="blk {b.kind}"
						class:past={past(b)}
						class:short
						class:selected={selectedKeys.has(b.key)}
						class:active={activeKey === b.key}
						class:dragging={moveItem?.moved && (moveItem.item.key === b.key || (selectedKeys.has(moveItem.item.key) && selectedKeys.has(b.key)))}
						data-key={b.key}
						style="--h:{/** @type {any} */ (b).color ?? hue(b.name)};{style}"
						onpointerdown={(e) => startMove(e, b, d)}
						onclick={(e) => {
							if (suppressNextClick) return;
							if (e.shiftKey && onselect) {
								e.stopPropagation();
								const next = new Set(selectedKeys);
								if (next.has(b.key)) next.delete(b.key);
								else next.add(b.key);
								onselect(next);
								return;
							}
							const col = /** @type {HTMLElement} */ (e.currentTarget).closest('.col');
							const rect = col?.getBoundingClientRect();
							onpick(b, rect ? { colLeft: rect.left, colRight: rect.right, y: rect.top + parseFloat(/** @type {HTMLElement} */ (e.currentTarget).style.top || '0') } : undefined);
						}}
						oncontextmenu={(e) => {
							if (!oncontext) return;
							e.preventDefault();
							e.stopPropagation();
							const col = /** @type {HTMLElement} */ (e.currentTarget).closest('.col');
							const rect = col?.getBoundingClientRect();
							oncontext({ kind: 'item', item: b, colLeft: rect?.left ?? e.clientX, colRight: rect?.right ?? e.clientX, x: e.clientX, y: e.clientY });
						}}
						onmouseenter={() => onhover?.({ item: b, keepSlot: true })}
						aria-label="{b.name}, {fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })} {b.start}–{b.end}"
					>
						<span class="bn">
							{#if b.kind === 'event'}<CalendarDays size={12} />{/if}
							{b.name}
							{#if b.attended === 1}<Check size={12} strokeWidth={3} class="ok" />{:else if b.attended === 0}<X size={12} strokeWidth={3} class="no" />{/if}
						</span>
						{#if !short}<span class="bt">{b.start}–{b.end}</span>{/if}
					</button>
				{/each}
				{#if d === today && nowMin >= from * 60 && nowMin <= to * 60}
					<span class="now" style:top="{((nowMin - from * 60) / 60) * HOUR}px"></span>
				{/if}
			</div>
		{/each}
	</div>
</div>
</div>

<style>
	.scroll-wrap {
		container-type: inline-size;
		max-height: var(--cal-max-h, 640px);
		overflow: auto;
		scrollbar-width: none;
		-ms-overflow-style: none;
	}
	.scroll-wrap::-webkit-scrollbar { display: none; }
	.scroll-wrap.grabbing { cursor: grabbing; user-select: none; }
	.scroll-wrap.selecting { user-select: none; }
	.grid {
		position: relative;
		--day-w: max(130px, calc((100cqw - 56px) / 7));
		--cols: 56px repeat(var(--n), var(--day-w));
		display: grid;
		width: max-content;
	}
	.marquee {
		position: absolute;
		z-index: 20;
		pointer-events: none;
		border: 1px solid rgba(255, 255, 255, 0.35);
		background: rgba(255, 255, 255, 0.08);
		border-radius: 4px;
	}
	.head {
		position: sticky;
		top: 0;
		z-index: 6;
		background: var(--surface);
		padding-top: 4px;
	}
	.corner, .gutter, .allday .gut {
		position: sticky;
		left: 0;
		z-index: 5;
		background: var(--surface);
	}
	.head .corner { z-index: 7; }
	.head, .allday, .body { display: grid; grid-template-columns: var(--cols); }
	.head { padding-bottom: 10px; border-bottom: 1px solid var(--line); }
	.dh { display: grid; justify-items: center; gap: 2px; }
	.dow { font-size: var(--fs-xs); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
	.num {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		border-radius: 50%;
		font-size: var(--fs-xl);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.dh.past .num, .dh.past .dow { color: var(--faint); }
	.dh.today .dow { color: var(--tint); }
	.dh.today .num { background: var(--tint); color: var(--bg); }

	.allday { border-bottom: 1px solid var(--line); padding: 6px 0; }
	.gut { font-size: 0.68rem; color: var(--faint); text-align: right; padding-right: 10px; align-self: center; }
	.adcol { display: grid; gap: 3px; padding: 0 3px; align-content: start; min-width: 0; }
	.chip {
		display: flex;
		align-items: center;
		gap: 5px;
		min-height: 24px;
		padding: 2px 7px;
		border-radius: 6px;
		border: 0;
		font-size: var(--fs-xs);
		font-weight: 600;
		background: hsl(var(--h) 58% 76% / 0.22);
		color: var(--text);
		text-align: left;
		min-width: 0;
	}
	.chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.chip.due { background: color-mix(in srgb, var(--warn) 18%, transparent); }
	.chip.due :global(svg) { color: var(--warn); flex: none; }

	.body { position: relative; }
	.gutter { border-right: 1px solid var(--line); }
	.gutter span {
		position: absolute;
		right: 10px;
		transform: translateY(-50%);
		font-size: 0.7rem;
		color: var(--faint);
		font-variant-numeric: tabular-nums;
	}
	.col {
		--lines: repeating-linear-gradient(to bottom, var(--line) 0 1px, transparent 1px var(--hour));
		position: relative;
		border-left: 1px solid var(--line);
		background: var(--lines);
	}
	.col.weekend { background: var(--lines), color-mix(in srgb, var(--surface-2) 45%, transparent); }
	.col.creatable { cursor: crosshair; user-select: none; }
	.ghost-blk {
		position: absolute;
		left: 3px;
		right: 3px;
		z-index: 4;
		pointer-events: none;
		padding: 4px 7px;
		border-radius: 6px;
		border: 1.5px dashed var(--tint);
		background: var(--tint-soft);
		color: var(--text);
		display: flex;
		flex-direction: column;
		font-size: var(--fs-xs);
		box-sizing: border-box;
	}
	.ghost-blk span { font-weight: 650; }
	.ghost-blk small { color: var(--muted); font-variant-numeric: tabular-nums; }

	.blk {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 1px;
		box-sizing: border-box;
		padding: 5px 7px;
		min-height: 0;
		border: 1px solid var(--bg);
		border-left: 3px solid hsl(var(--h) 58% 76%);
		border-radius: 6px;
		background: color-mix(in srgb, hsl(var(--h) 58% 76%) 22%, var(--surface));
		color: var(--text);
		text-align: left;
		overflow: hidden;
		transition: background 0.15s, left 0.15s, width 0.15s;
	}
	.blk:hover { background: color-mix(in srgb, hsl(var(--h) 58% 76%) 32%, var(--surface)); }
	.blk.selected, .blk.active {
		background: hsl(var(--h) 52% 66%);
		color: #0d1018;
		border-color: hsl(var(--h) 62% 78%);
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
	}
	.blk.selected .bt, .blk.active .bt { color: rgba(13, 16, 24, 0.78); }
	.blk.event {
		background: repeating-linear-gradient(135deg, color-mix(in srgb, hsl(var(--h) 58% 76%) 22%, var(--surface)) 0 8px, color-mix(in srgb, hsl(var(--h) 58% 76%) 12%, var(--surface)) 8px 16px);
	}
	.blk.past { opacity: 0.72; }
	.blk.dragging { opacity: 0.3; pointer-events: none; }
	.blk.short { flex-direction: row; align-items: center; gap: 6px; padding-block: 2px; }
	.bn { display: flex; align-items: center; gap: 4px; max-width: 100%; font-size: var(--fs-sm); font-weight: 650; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.bn :global(svg) { flex: none; }
	.bt { max-width: 100%; font-size: 0.72rem; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.short .bn { flex: 0 1 auto; }
	.short .bt { flex: 1 1 0; min-width: 0; }
	.bn :global(.ok) { color: var(--good); }
	.bn :global(.no) { color: var(--bad); }

	.now-line {
		position: absolute;
		left: 56px;
		right: 0;
		height: 1px;
		background: rgba(239, 68, 68, 0.35);
		z-index: 2;
		pointer-events: none;
	}
	.now-pill {
		position: absolute;
		right: 4px;
		transform: translateY(-50%);
		padding: 1px 5px;
		border-radius: 5px;
		background: var(--bad);
		color: #ffffff;
		font-size: 0.68rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		z-index: 3;
		pointer-events: none;
	}
	.now {
		position: absolute;
		left: 0;
		right: 0;
		height: 2px;
		background: var(--bad);
		z-index: 3;
		pointer-events: none;
	}
	.now::before {
		content: '';
		position: absolute;
		left: 0;
		top: -3px;
		width: 2px;
		height: 8px;
		border-radius: 1px;
		background: var(--bad);
	}
</style>
