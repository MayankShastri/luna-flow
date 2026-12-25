<script>
	import { Link2 } from '@lucide/svelte';

	let { widget } = $props();

	/** @param {string} raw @returns {{ src: string, height: number } | null} */
	function toEmbed(raw) {
		let u;
		try {
			u = new URL(raw);
		} catch {
			return null;
		}
		if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
		const host = u.hostname.replace(/^(www|m)\./, '');
		if (host === 'open.spotify.com') {
			// /intl-xx/playlist/ID or /playlist/ID → /embed/playlist/ID
			const [type, id] = u.pathname.split('/').filter((s) => s && !s.startsWith('intl-') && s !== 'embed');
			if (type && id) return { src: `https://open.spotify.com/embed/${type}/${id}`, height: type === 'track' ? 152 : 380 };
		}
		const yt = host === 'youtube.com' && u.pathname === '/watch' ? u.searchParams.get('v') : host === 'youtu.be' ? u.pathname.slice(1) : null;
		if (yt) return { src: `https://www.youtube.com/embed/${encodeURIComponent(yt)}`, height: 315 };
		return { src: u.href, height: 400 };
	}

	let url = $derived(widget.config.items?.[0] ?? '');
	let e = $derived(url ? toEmbed(url) : null);
</script>

{#if !e}
	<div class="empty">
		<span class="badge"><Link2 size={20} /></span>
		<p><b>{url ? 'That link can’t be embedded' : 'Nothing embedded yet'}</b></p>
		<p class="muted">{url ? 'Only http(s) links work.' : 'Paste a Spotify, YouTube or any page URL in Edit mode.'}</p>
	</div>
{:else}
	<div class="frame" style:height="{e.height}px">
		<iframe
			src={e.src}
			title={widget.title}
			loading="lazy"
			allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
			allowfullscreen
		></iframe>
	</div>
{/if}

<style>
	.empty {
		display: grid;
		justify-items: center;
		gap: 2px;
		padding: 22px 12px;
		text-align: center;
		border: 1px dashed var(--line-strong);
		border-radius: var(--radius);
	}
	.empty p {
		margin: 0;
		font-size: 0.9rem;
	}
	.badge {
		display: grid;
		place-items: center;
		width: 42px;
		height: 42px;
		margin-bottom: 6px;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent);
	}
	.frame {
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--surface-2); /* placeholder while the lazy iframe loads */
	}
	iframe {
		width: 100%;
		height: 100%;
		border: 0;
		display: block;
	}
</style>
