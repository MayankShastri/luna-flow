<script>
	import { X, PenLine } from '@lucide/svelte';

	let { widget, call } = $props();

	// Stored value stays "emoji + word" so existing entries keep matching.
	const MOODS = ['😄 Great', '🙂 Good', '😐 Normal', '😔 Sad', '😣 Bad'];
	/** @param {string | null | undefined} m */
	const emoji = (m) => m?.split(' ')[0] ?? '';
	let prompts = $derived(widget.config.items ?? []);
	/** @param {string} prompt */
	const entry = (prompt) => widget.data.today.find((/** @type {any} */ e) => e.prompt === prompt);
	/** @param {string} prompt @param {Record<string, string>} fields */
	const save = (prompt, fields) => call('save', { day: widget.data.day, prompt, ...fields });

	/** @param {string} day */
	function dayLabel(day) {
		const n = Math.round((Date.parse(widget.data.day) - Date.parse(day)) / 864e5);
		if (n === 1) return 'Yesterday';
		const d = new Date(day + 'T12:00');
		return n < 7
			? d.toLocaleDateString(undefined, { weekday: 'long' })
			: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
	}
</script>

{#if !prompts.length}
	<div class="empty">
		<PenLine size={20} />
		<p>Add a prompt or two in Edit mode to start journaling.</p>
	</div>
{/if}
{#each prompts as prompt, i (prompt)}
	{@const e = entry(prompt)}
	<div class="prompt">
		<label for="j{widget.id}-{i}">{prompt}</label>
		<div class="moods" role="radiogroup" aria-label="Mood for “{prompt}”">
			{#each MOODS as m}
				{@const [face, word] = m.split(' ')}
				<button
					class="mood"
					class:sel={e?.mood === m}
					role="radio"
					aria-checked={e?.mood === m}
					aria-label={word}
					title={word}
					onclick={() => save(prompt, { mood: e?.mood === m ? '' : m })}>{face}</button
				>
			{/each}
		</div>
		<textarea
			id="j{widget.id}-{i}"
			rows="3"
			placeholder="Write a few lines…"
			value={e?.text ?? ''}
			onchange={(ev) => save(prompt, { text: ev.currentTarget.value })}
		></textarea>
	</div>
{/each}

{#if widget.data.past.length}
	<h4 class="faint">Past entries</h4>
	<ol class="timeline">
		{#each widget.data.past as p (p.id)}
			<li>
				<span class="node" class:blank={!p.mood} title={p.mood ?? 'No mood'}>{emoji(p.mood)}</span>
				<div class="entry">
					<div class="meta">
						<b>{dayLabel(p.day)}</b>
						<span class="faint q">{p.prompt}</span>
						<button class="ghost icon x" aria-label="Delete entry from {p.day}" onclick={() => call('remove', { id: p.id })}><X size={14} /></button>
					</div>
					{#if p.text}<p title={p.text}>{p.text}</p>{/if}
				</div>
			</li>
		{/each}
	</ol>
{/if}

<style>
	.empty {
		display: grid;
		justify-items: center;
		gap: 6px;
		padding: 14px 8px;
		color: var(--muted);
		text-align: center;
	}
	.empty p {
		margin: 0;
	}
	.prompt {
		display: grid;
		gap: 10px;
	}
	.prompt + .prompt {
		margin-top: 20px;
	}
	label {
		font: italic 500 1rem/1.4 var(--font);
		color: var(--muted);
	}
	.moods {
		display: flex;
		gap: 6px;
	}
	.mood {
		flex: 1;
		max-width: 52px;
		aspect-ratio: 1;
		padding: 0;
		display: grid;
		place-items: center;
		font-size: 1.45rem;
		line-height: 1;
		border-radius: 12px;
		border: 2px solid transparent;
		background: var(--surface-2);
		opacity: 0.8;
		transition: transform 0.12s, opacity 0.12s, border-color 0.12s;
	}
	.mood:hover {
		opacity: 1;
		transform: translateY(-1px);
		border-color: transparent;
	}
	.mood.sel {
		opacity: 1;
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	textarea {
		width: 100%;
		min-height: 5.5em;
		field-sizing: content; /* autosize where supported; rows=3 elsewhere */
		resize: vertical;
		line-height: 1.55;
		padding: 10px 12px;
		border-radius: 10px;
	}

	h4 {
		margin: 22px 0 8px;
		font-size: 0.7rem;
		font-weight: 500;
		text-transform: uppercase;
		letter-spacing: 0.07em;
	}
	.timeline {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.timeline li {
		position: relative;
		display: flex;
		gap: 10px;
		padding-bottom: 10px;
	}
	.timeline li:not(:last-child)::before {
		content: '';
		position: absolute;
		left: 13px;
		top: 28px;
		bottom: 0;
		width: 2px;
		background: var(--line);
	}
	.node {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		flex: none;
		border-radius: 50%;
		background: var(--surface-2);
		font-size: 0.95rem;
	}
	.node.blank::after {
		content: '';
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--faint);
	}
	.entry {
		flex: 1;
		min-width: 0;
		padding-top: 3px;
	}
	.meta {
		display: flex;
		align-items: baseline;
		gap: 8px;
		font-size: 0.82rem;
	}
	.q {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.entry p {
		margin: 2px 0 0;
		font-size: 0.9rem;
		color: var(--muted);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.x {
		width: 24px;
		min-height: 24px;
		align-self: center;
		color: var(--muted);
		opacity: 0;
	}
	.timeline li:hover .x,
	.x:focus-visible {
		opacity: 1;
	}
	@media (hover: none) {
		.x {
			opacity: 0.6;
		}
	}
</style>
