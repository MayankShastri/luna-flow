<script>
	import '@fontsource-variable/inter';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { api } from '$lib/api.js';
	import { ICONS, Settings, Plus, Search, Menu, X } from '$lib/icons.js';
	import { PanelLeftClose, PanelLeftOpen } from '@lucide/svelte';
	import { NAV, sectionFor } from '$lib/nav.js';
	import { moonPhase } from '$lib/moon.js';
	import CommandPalette from '$lib/CommandPalette.svelte';

	let { data, children } = $props();
	let drawer = $state(false);
	let expanded = $state(false);
	let palette = $state(false);
	let font = $state('inter');

	$effect(() => {
		const saved = localStorage.getItem('lunarflow:sidebar');
		if (saved === 'expanded') expanded = true;
		const savedFont = localStorage.getItem('lunarflow:font');
		if (savedFont) {
			font = savedFont;
			document.documentElement.dataset.font = savedFont;
		}
	});

	const FONTS = [
		{ value: 'geist', label: 'Geist', family: "'Geist', system-ui, sans-serif" },
		{ value: 'figtree', label: 'Figtree', family: "'Figtree', system-ui, sans-serif" },
		{ value: 'manrope', label: 'Manrope', family: "'Manrope', system-ui, sans-serif" },
		{ value: 'outfit', label: 'Outfit', family: "'Outfit', system-ui, sans-serif" },
		{ value: 'sora', label: 'Sora', family: "'Sora', system-ui, sans-serif" },
		{ value: 'jakarta', label: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans', system-ui, sans-serif" },
		{ value: 'dm', label: 'DM Sans', family: "'DM Sans', system-ui, sans-serif" },
		{ value: 'instrument', label: 'Instrument Sans', family: "'Instrument Sans', system-ui, sans-serif" },
		{ value: 'space', label: 'Space Grotesk', family: "'Space Grotesk', system-ui, sans-serif" },
		{ value: 'pixel', label: 'Minecraft (Pixel)', family: "'Minecraft', system-ui, sans-serif" },
		{ value: 'inter', label: 'Inter (Default)', family: "'Inter Variable', system-ui, sans-serif" }
	];

	function setFont(/** @type {string} */ f) {
		font = f;
		document.documentElement.dataset.font = f;
		localStorage.setItem('lunarflow:font', f);
	}

	function toggleSidebar() {
		expanded = !expanded;
		localStorage.setItem('lunarflow:sidebar', expanded ? 'expanded' : 'collapsed');
	}

	$effect(() => {
		document.documentElement.dataset.theme = data.settings.theme;
		document.documentElement.dataset.accent = data.settings.accent;
	});
	$effect(() => {
		page.url.pathname;
		drawer = false;
	});

	let path = $derived(page.url.pathname);
	let current = $derived(sectionFor(path));
	const moon = moonPhase();

	function setTheme(/** @type {string} */ theme) {
		document.documentElement.dataset.theme = theme;
		api({ op: 'settings', args: { theme } });
	}

	async function newBoard() {
		const { id } = await api({ op: 'addPage', args: { name: 'New board' } });
		goto(`/p/${id}?edit=1`);
	}

	function onkeydown(e) {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			palette = !palette;
		}
	}

	$effect(() => {
		const open = () => (palette = true);
		window.addEventListener('lunarflow:palette', open);
		return () => window.removeEventListener('lunarflow:palette', open);
	});
</script>

<svelte:head>
	<link rel="icon" href="/logo.png" />
</svelte:head>
<svelte:window {onkeydown} />

<div class="app" class:expanded>
	<aside class:open={drawer} class:expanded aria-label="Sidebar">
		<div class="brand">
			<a href="/" class="brand-link" title="LunaFlow">
				<img src="/logo.png" alt="LunaFlow" class="brand-logo" />
				<span class="brand-name">LunaFlow</span>
			</a>
			<button
				class="ghost icon collapse-btn"
				onclick={toggleSidebar}
				title={expanded ? 'Minimize sidebar' : 'Expand sidebar'}
				aria-label={expanded ? 'Minimize sidebar' : 'Expand sidebar'}
			>
				{#if expanded}<PanelLeftClose size={18} />{:else}<PanelLeftOpen size={18} />{/if}
			</button>
			<button class="ghost icon close" aria-label="Close menu" onclick={() => (drawer = false)}><X size={18} /></button>
		</div>

		<button class="side-search" onclick={() => (palette = true)} title={expanded ? undefined : 'Search or add (Ctrl+K)'} aria-label="Search or add">
			<Search size={15} />
			<span class="side-search-txt">Search or add</span>
			<kbd class="side-kbd">Ctrl+K</kbd>
		</button>

		<nav>
			{#each NAV as g}
				{#if g.group}<p class="section">{g.group}</p>{/if}
				{#each g.items as item}
					{@const active = item.href === '/' ? path === '/' : path.startsWith(item.href)}
					<a href={item.href} class:active title={expanded ? undefined : item.label} aria-label={item.label} aria-current={active ? 'page' : undefined}>
						<span class="dot"><item.icon size={17} /></span>
						<span class="label">{item.label}</span>
					</a>
				{/each}
			{/each}

			{#if data.pages.length}
				<div class="divider" aria-hidden="true"></div>
				<p class="section">Boards</p>
				{#each data.pages as p (p.id)}
					{@const Icon = ICONS[p.icon] ?? ICONS.layout}
					<a href="/p/{p.id}" class:active={path === `/p/${p.id}`} title={expanded ? undefined : p.name} aria-label={p.name}>
						<span class="dot"><Icon size={17} /></span>
						<span class="label">{p.name}</span>
					</a>
				{/each}
			{/if}
			<button class="ghost new" onclick={newBoard} title={expanded ? undefined : 'New board'} aria-label="New board">
				<span class="dot"><Plus size={17} /></span>
				<span class="label">New board</span>
			</button>
		</nav>

		<div class="foot">
			<a class="settings" href="/settings" class:active={path === '/settings'} title={expanded ? undefined : 'Settings'} aria-label="Settings">
				<span class="dot"><Settings size={17} /></span>
				<span class="label">Settings</span>
			</a>
		</div>
	</aside>
	{#if drawer}<button class="scrim" aria-label="Close menu" onclick={() => (drawer = false)}></button>{/if}

	<div class="main">
		<header class="topbar">
			<div class="top-left">
				<button class="ghost icon menu-btn" aria-label="Open menu" onclick={() => (drawer = true)}><Menu size={19} /></button>
				<span class="crumb">
					<span class="faint">LunaFlow</span>
					<span class="faint">/</span>
					<span>{current?.label ?? (path === '/settings' ? 'Settings' : 'Board')}</span>
				</span>
			</div>
			<div class="top-right">
				<button class="ghost icon mobile-search" aria-label="Search or add" onclick={() => (palette = true)}><Search size={18} /></button>
				<select
					class="theme-select"
					value={font}
					aria-label="Font"
					title="Font"
					onchange={(e) => setFont(e.currentTarget.value)}
				>
					{#each FONTS as f (f.value)}
						<option value={f.value} style:font-family={f.family}>{f.label}</option>
					{/each}
				</select>
				<select
					class="theme-select"
					value={data.settings.theme}
					aria-label="Theme"
					title="Theme"
					onchange={(e) => setTheme(e.currentTarget.value)}
				>
					<option value="dark">Dark</option>
					<option value="midnight">Midnight</option>
					<option value="void">Void</option>
					<option value="light">Light</option>
					<option value="moonlight">Moonlight</option>
				</select>
				<a class="user-pill" href="/settings" title="{moon.name} · Settings">
					<img src="/logo.png" alt="" class="avatar-img" />
					<span class="uname">{data.settings.name || 'Workspace'}</span>
				</a>
			</div>
		</header>

		{@render children()}
	</div>
</div>

<CommandPalette bind:open={palette} pages={data.pages} />

<style>
	:global(html, body) {
		overscroll-behavior: none;
	}
	@font-face {
		font-family: 'Minecraft';
		src: url('/fonts/MinecraftRegular-Bmg3.otf') format('opentype');
		font-weight: 400;
		font-style: normal;
		font-display: swap;
	}
	@font-face {
		font-family: 'Minecraft';
		src: url('/fonts/MinecraftBold-nMK1.otf') format('opentype');
		font-weight: 700;
		font-style: normal;
		font-display: swap;
	}
	@font-face {
		font-family: 'Minecraft';
		src: url('/fonts/MinecraftItalic-R8Mo.otf') format('opentype');
		font-weight: 400;
		font-style: italic;
		font-display: swap;
	}
	@font-face {
		font-family: 'Minecraft';
		src: url('/fonts/MinecraftBoldItalic-1y1e.otf') format('opentype');
		font-weight: 700;
		font-style: italic;
		font-display: swap;
	}
	:global(:root) {
		--accent-h: 224;
		--accent-s: 62%;
		--hue: var(--accent-h);
		--bg: #09090b;
		--sidebar: #111114;
		--surface: #141418;
		--surface-2: #1b1b20;
		--surface-3: #232329;
		--line: rgba(255, 255, 255, 0.07);
		--line-strong: rgba(255, 255, 255, 0.14);
		--text: #f4f4f6;
		--muted: #8a8a95;
		--faint: #585862;
		--accent: hsl(var(--accent-h) var(--accent-s) 76%);
		--accent-strong: hsl(var(--accent-h) var(--accent-s) 84%);
		--accent-soft: hsl(var(--accent-h) var(--accent-s) 76% / 0.14);
		--on-accent: #111114;
		--good: #86d9c3;
		--warn: #f0c987;
		--bad: #eba0a8;
		--info: #93c8f0;
		--moon-lit: #f3ecc2;
		--moon-dark: #2a2c32;
		--heat-0: #1a1b20;
		--heat-1: hsl(var(--accent-h) 38% 26%);
		--heat-2: hsl(var(--accent-h) 46% 38%);
		--heat-3: hsl(var(--accent-h) 56% 52%);
		--heat-4: hsl(var(--accent-h) 66% 66%);
		--radius: 16px;
		--radius-sm: 10px;
		--shadow: 0 10px 30px rgba(0, 0, 0, 0.38);
		--fs-xs: 0.75rem;
		--fs-sm: 0.85rem;
		--fs-base: 0.94rem;
		--fs-lg: 1.04rem;
		--fs-xl: 1.32rem;
		--fs-2xl: 1.85rem;
		--fs-3xl: 2.4rem;
		--font: 'Inter Variable', system-ui, -apple-system, 'Segoe UI', sans-serif;
		--font-display: var(--font);
		color-scheme: dark;
	}
	:global(:root[data-theme='midnight']) {
		--accent-h: 216;
		--accent-s: 52%;
		--bg: #07090D;
		--sidebar: #0A0D13;
		--surface: #0E1219;
		--surface-2: #161F2B;
		--surface-3: #283242;
		--line: rgba(60, 71, 90, 0.26);
		--line-strong: rgba(90, 104, 130, 0.45);
		--text: #eef2f9;
		--muted: #828fa6;
		--faint: #505D75;
		--accent: #7ea0d6;
		--accent-strong: #9cb9e8;
		--accent-soft: rgba(29, 41, 56, 0.55);
		--on-accent: #07090D;
		--shadow: 0 14px 36px rgba(5, 3, 4, 0.75);
		--heat-0: #0E1219;
		--heat-1: #161F2B;
		--heat-2: #283242;
		--heat-3: #3C475A;
		--heat-4: #7ea0d6;
		--moon-dark: #161F2B;
		color-scheme: dark;
	}
	:global(:root[data-theme='midnight'] .card) {
		background: linear-gradient(180deg, rgba(22, 31, 43, 0.28) 0%, #0E1219 42%, rgba(12, 16, 21, 0.9) 100%);
		border-color: rgba(60, 71, 90, 0.34);
		box-shadow: inset 0 1px 0 rgba(156, 185, 232, 0.05), 0 12px 30px rgba(5, 3, 4, 0.7);
	}
	:global(:root[data-theme='midnight'] .card:hover) {
		border-color: rgba(90, 104, 130, 0.62);
		box-shadow: inset 0 1px 0 rgba(156, 185, 232, 0.14), 0 0 26px rgba(60, 71, 90, 0.22), 0 14px 34px rgba(5, 3, 4, 0.78);
	}
	:global(:root[data-theme='void']) {
		--accent-h: 174;
		--accent-s: 34%;
		--bg: #151518;
		--sidebar: #1A1A1E;
		--surface: #1F2023;
		--surface-2: #2B2B2B;
		--surface-3: #3D3F42;
		--line: rgba(178, 194, 193, 0.1);
		--line-strong: rgba(178, 194, 193, 0.22);
		--text: #F0F5F4;
		--muted: #848D8D;
		--faint: #55595B;
		--accent: #D7EBE9;
		--accent-strong: #B2C2C1;
		--accent-soft: rgba(215, 235, 233, 0.14);
		--on-accent: #151518;
		--good: #B2C2C1;
		--warn: #e6cfa3;
		--bad: #dfa3aa;
		--info: #D7EBE9;
		--moon-lit: #D7EBE9;
		--moon-dark: #2B2B2B;
		--heat-0: #1F2023;
		--heat-1: #2B2B2B;
		--heat-2: #55595B;
		--heat-3: #848D8D;
		--heat-4: #D7EBE9;
		--shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
		color-scheme: dark;
	}
	:global(:root[data-theme='light']) {
		--bg: #f6f7f9;
		--surface: #ffffff;
		--surface-2: #f1f2f5;
		--surface-3: #e7e9ee;
		--sidebar: #eef0f4;
		--line: rgba(0, 0, 0, 0.08);
		--line-strong: rgba(0, 0, 0, 0.15);
		--text: #18191c;
		--muted: #5c5f68;
		--faint: #989ba5;
		--accent: hsl(var(--accent-h) var(--accent-s) 56%);
		--accent-strong: hsl(var(--accent-h) var(--accent-s) 48%);
		--accent-soft: hsl(var(--accent-h) var(--accent-s) 56% / 0.12);
		--good: #10b981;
		--warn: #d97706;
		--bad: #dc2626;
		--info: #0284c7;
		--moon-lit: #fef08a;
		--moon-dark: #d1d5db;
		--heat-0: #ebedf0;
		--heat-1: hsl(var(--accent-h) 80% 88%);
		--heat-2: hsl(var(--accent-h) 75% 76%);
		--heat-3: hsl(var(--accent-h) 70% 62%);
		--heat-4: hsl(var(--accent-h) 70% 48%);
		--shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 6px 20px rgba(0, 0, 0, 0.04);
		color-scheme: light;
	}
	:global(:root[data-theme='moonlight']) {
		--accent-h: 236;
		--accent-s: 92%;
		--bg: #FDFDFD;
		--sidebar: #EAEDE8;
		--surface: #FDFDFD;
		--surface-2: #DEE0FE;
		--surface-3: #EAEDE8;
		--line: rgba(150, 152, 162, 0.24);
		--line-strong: rgba(150, 152, 162, 0.48);
		--text: #1F1D1E;
		--muted: #686A74;
		--faint: #9698A2;
		--accent: #1F1D1E;
		--accent-strong: #000000;
		--accent-soft: #DEE0FE;
		--on-accent: #FDFDFD;
		--good: #2d8a6e;
		--warn: #b87a24;
		--bad: #c24b5a;
		--info: #4b7cb3;
		--moon-lit: #fef08a;
		--moon-dark: #BCC7D9;
		--heat-0: #EAEDE8;
		--heat-1: #DEE0FE;
		--heat-2: #BCC7D9;
		--heat-3: #9698A2;
		--heat-4: #1F1D1E;
		--shadow: 0 1px 2px rgba(31, 29, 30, 0.04), 0 8px 24px rgba(150, 152, 162, 0.14);
		color-scheme: light;
	}
	:global(:root[data-theme='moonlight'] .card) {
		border-color: rgba(188, 199, 217, 0.55);
	}
	:global(:root[data-accent='blue']) { --accent-h: 212; }
	:global(:root[data-accent='teal']) { --accent-h: 172; --accent-s: 60%; }
	:global(:root[data-accent='rose']) { --accent-h: 348; --accent-s: 75%; }
	:global(:root[data-accent='amber']) { --accent-h: 32; --accent-s: 80%; }
	:global(:root[data-font='geist']) { --font: 'Geist', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='figtree']) { --font: 'Figtree', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='manrope']) { --font: 'Manrope', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='outfit']) { --font: 'Outfit', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='sora']) { --font: 'Sora', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='jakarta']) { --font: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='dm']) { --font: 'DM Sans', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='instrument']) { --font: 'Instrument Sans', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='space']) { --font: 'Space Grotesk', system-ui, -apple-system, sans-serif; --font-display: var(--font); }
	:global(:root[data-font='pixel']) {
		--font: 'Minecraft', system-ui, sans-serif;
		--font-display: var(--font);
		--fs-xs: 0.72rem;
		--fs-sm: 0.80rem;
		--fs-base: 0.88rem;
		--fs-lg: 0.98rem;
		--fs-xl: 1.24rem;
		--fs-2xl: 1.72rem;
		--fs-3xl: 2.2rem;
	}
	:global(:root[data-font='pixel'] body) {
		font-size: var(--fs-base);
	}

	:global(*), :global(:root) {
		--tint: hsl(var(--hue) 72% 64%);
		--tint-strong: hsl(var(--hue) 80% 74%);
		--tint-soft: hsl(var(--hue) 72% 64% / 0.14);
	}
	:global(:root[data-theme='light']), :global(:root[data-theme='light'] *) {
		--tint: hsl(var(--hue) 65% 45%);
		--tint-strong: hsl(var(--hue) 70% 38%);
		--tint-soft: hsl(var(--hue) 70% 50% / 0.1);
	}

	:global(body) {
		margin: 0;
		background: var(--bg);
		color: var(--text);
		font: 14.5px/1.5 var(--font);
		-webkit-font-smoothing: antialiased;
	}
	:global(h1, h2, h3) { font-weight: 600; letter-spacing: -0.015em; }
	:global(input, select, textarea, button) {
		font: inherit;
		color: inherit;
		background: var(--surface);
		border: 1px solid var(--line-strong);
		border-radius: 10px;
		padding: 6px 12px;
		min-height: 34px;
		box-sizing: border-box;
		transition: border-color 0.15s, background 0.15s;
	}
	:global(input:hover, select:hover, textarea:hover) { border-color: rgba(255, 255, 255, 0.24); }
	:global(button) { cursor: pointer; }
	:global(button:hover) { background: var(--surface-2); border-color: rgba(255, 255, 255, 0.24); }
	:global(button.ghost) { background: transparent; border-color: transparent; }
	:global(button.ghost:hover) { background: var(--surface-2); border-color: transparent; }
	:global(button.primary) { background: #ffffff; color: #09090b; border-color: #ffffff; border-radius: 999px; font-weight: 600; padding-inline: 16px; }
	:global(button.primary:hover) { opacity: 0.9; background: #ffffff; }
	:global(button.icon) { display: inline-grid; place-items: center; padding: 0; width: 34px; }
	:global(input[type='checkbox']) { min-height: 0; width: 17px; height: 17px; accent-color: var(--accent); }
	:global(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 1px; }
	:global(.muted) { color: var(--muted); }
	:global(.faint) { color: var(--faint); }
	:global(kbd) {
		font: 11px var(--font);
		border: 1px solid var(--line-strong);
		border-radius: 5px;
		padding: 1px 5px;
		color: var(--muted);
	}
	@media (prefers-reduced-motion: reduce) {
		:global(*) { transition: none !important; animation: none !important; }
	}

	/* Expandable Icon Rail Shell */
	.app {
		display: grid;
		grid-template-columns: 72px minmax(0, 1fr);
		min-height: 100vh;
		transition: grid-template-columns 0.18s ease;
	}
	.app.expanded {
		grid-template-columns: 236px minmax(0, 1fr);
	}
	aside {
		position: sticky;
		top: 0;
		height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: 14px 10px;
		box-sizing: border-box;
		background: var(--sidebar);
		border-right: 1px solid var(--line);
		overflow-y: auto;
		overflow-x: hidden;
	}
	aside.expanded {
		align-items: stretch;
		padding: 14px 12px;
	}
	.brand {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		padding-bottom: 4px;
	}
	aside.expanded .brand {
		justify-content: space-between;
		padding: 0 2px 4px;
	}
	.brand-link {
		display: none;
		align-items: center;
		gap: 9px;
		text-decoration: none;
		color: var(--text);
		padding: 4px 6px;
		border-radius: 8px;
	}
	aside.expanded .brand-link { display: inline-flex; }
	.brand-logo {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		object-fit: cover;
		flex: none;
		animation: logo-pulse 4s ease-in-out infinite;
	}
	.brand-name { font-weight: 650; font-size: 1.05rem; letter-spacing: -0.02em; }
	.collapse-btn {
		color: var(--muted);
		width: 38px;
		height: 38px;
		border-radius: 50%;
		flex: none;
	}
	.collapse-btn:hover { color: var(--text); background: var(--surface-2); }
	.side-search {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 50%;
		color: var(--muted);
		background: var(--surface-2);
		border: 1px solid var(--line);
		flex: none;
	}
	.side-search:hover { color: var(--text); border-color: var(--line-strong); background: var(--surface-3); }
	.side-search-txt, .side-kbd { display: none; }
	aside.expanded .side-search {
		width: 100%;
		height: 36px;
		min-height: 36px;
		border-radius: 10px;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 10px;
		font-size: var(--fs-sm);
		margin-bottom: 4px;
	}
	aside.expanded .side-search-txt { display: block; flex: 1; text-align: left; }
	aside.expanded .side-kbd { display: inline-block; }
	.close, .section, .label { display: none; }

	nav { display: grid; gap: 6px; justify-items: center; width: 100%; }
	aside.expanded nav { justify-items: stretch; gap: 2px; }
	.divider { width: 28px; height: 1px; background: var(--line); margin: 4px 0; }
	aside.expanded .divider { width: 100%; margin: 8px 0 4px; }
	aside.expanded .section {
		display: block;
		margin: 12px 10px 4px;
		font-size: 0.68rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--faint);
	}

	nav a, .new, .settings {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border-radius: 50%;
		color: var(--muted);
		background: var(--surface-2);
		border: 1px solid var(--line);
		text-decoration: none;
		transition: background 0.15s, color 0.15s, border-color 0.15s;
	}
	aside.expanded nav a,
	aside.expanded .new,
	aside.expanded .settings {
		width: 100%;
		box-sizing: border-box;
		height: auto;
		min-height: 36px;
		border-radius: 10px;
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 10px;
		padding: 6px 10px;
		background: transparent;
		border-color: transparent;
		font-size: 0.9rem;
		font-weight: 500;
	}
	aside.expanded .label { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.dot { display: grid; place-items: center; flex: none; }
	nav a:hover, .new:hover, .settings:hover {
		background: var(--surface-3);
		color: var(--text);
		border-color: var(--line-strong);
	}
	nav a.active,
	.settings.active {
		background: #ffffff;
		color: #09090b;
		border-color: #ffffff;
		font-weight: 600;
	}
	aside.expanded nav a.active,
	aside.expanded .settings.active {
		position: relative;
		background: var(--surface-2);
		color: var(--text);
		border-color: transparent;
		font-weight: 600;
	}
	aside.expanded nav a.active::after,
	aside.expanded .settings.active::after {
		content: '';
		position: absolute;
		right: -12px;
		top: 7px;
		bottom: 7px;
		width: 3px;
		border-radius: 3px 0 0 3px;
		background: var(--accent);
	}
	.new { background: transparent; border: 1px dashed var(--line-strong); color: var(--faint); }
	aside.expanded .new { border: 1px solid transparent; color: var(--faint); }
	.foot { margin-top: auto; padding-top: 8px; display: grid; gap: 6px; justify-items: center; }
	aside.expanded .foot { justify-items: stretch; }

	/* Main + Top Bar */
	.main { min-width: 0; display: flex; flex-direction: column; }
	.topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 14px 32px 0;
		width: 100%;
		box-sizing: border-box;
	}
	.top-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.menu-btn { display: none; }
	.crumb { display: inline-flex; align-items: center; gap: 8px; font-size: var(--fs-sm); font-weight: 550; }
	.top-right { display: flex; align-items: center; gap: 10px; }
	.mobile-search { display: none; }
	.theme-select {
		height: 34px;
		min-height: 0;
		padding: 0 11px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--line);
		color: var(--muted);
		font-family: 'Inter Variable', system-ui, -apple-system, sans-serif;
		font-size: 0.75rem;
		font-weight: 550;
		cursor: pointer;
	}
	.theme-select option {
		font-size: 0.78rem;
	}
	.theme-select:hover { border-color: var(--line-strong); color: var(--text); }
	.user-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 4px 12px 4px 6px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--line);
		text-decoration: none;
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 550;
	}
	.user-pill:hover { border-color: var(--line-strong); }
	.avatar-img {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		object-fit: cover;
		flex: none;
		animation: logo-pulse 4s ease-in-out infinite;
	}
	@keyframes logo-pulse {
		0%, 100% {
			filter: drop-shadow(0 0 4px rgba(196, 181, 253, 0.35)) drop-shadow(0 0 8px rgba(244, 114, 182, 0.15));
		}
		50% {
			filter: drop-shadow(0 0 8px rgba(196, 181, 253, 0.65)) drop-shadow(0 0 16px rgba(244, 114, 182, 0.3));
		}
	}

	.scrim { display: none; }

	@media (max-width: 900px) {
		.app, .app.expanded { grid-template-columns: minmax(0, 1fr); }
		aside {
			position: fixed;
			z-index: 30;
			left: 0;
			width: 260px;
			align-items: stretch;
			padding: 16px 12px;
			transform: translateX(-100%);
			transition: transform 0.2s ease;
		}
		aside.open { transform: none; box-shadow: 0 0 40px rgb(0 0 0 / 0.5); }
		.brand { flex-direction: row; justify-content: space-between; gap: 10px; padding: 4px 6px 10px; }
		.brand-link { display: inline-flex; }
		.side-search { width: 100%; height: 36px; border-radius: 10px; display: flex; align-items: center; gap: 8px; padding: 0 10px; }
		.side-search-txt { display: block; flex: 1; text-align: left; }
		.side-kbd { display: inline-block; }
		.close, .section, .label { display: block; }
		.collapse-btn { display: none; }
		.close { display: inline-grid; margin-left: auto; }
		.divider { display: none; }
		.section {
			margin: 12px 8px 4px;
			font-size: 0.7rem;
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.08em;
			color: var(--faint);
		}
		nav { justify-items: stretch; gap: 2px; }
		nav a, .new, .settings {
			width: 100%;
			height: auto;
			min-height: 38px;
			border-radius: 10px;
			display: flex;
			align-items: center;
			justify-content: flex-start;
			gap: 10px;
			padding: 6px 10px;
			background: transparent;
			border-color: transparent;
		}
		.foot { justify-items: stretch; }
		.scrim { display: block; position: fixed; inset: 0; z-index: 20; background: rgb(0 0 0 / 0.55); border: 0; border-radius: 0; }
		.topbar { padding: 12px 16px 0; }
		.menu-btn, .mobile-search { display: inline-grid; }
		.uname { display: none; }
		.user-pill { padding: 4px; }
	}
</style>
