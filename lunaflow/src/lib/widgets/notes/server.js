import { readdirSync, statSync } from 'node:fs';
import { join, relative, basename, sep } from 'node:path';
import { getSettings } from '$lib/server/widgets.js';

const SKIP = new Set(['node_modules', 'graft']);
const CAP = 5000;

/** Recently edited notes in the Obsidian vault at settings.vault_path. Never throws on fs errors. */
export function load() {
	const root = getSettings().vault_path.trim();
	if (!root) return { error: 'unset' };
	try {
		if (!statSync(root).isDirectory()) return { error: 'missing', root };
	} catch {
		return { error: 'missing', root };
	}
	/** @type {{ name: string, folder: string, file: string, mtime: number }[]} */
	const notes = [];
	const stack = [root];
	while (stack.length && notes.length < CAP) {
		const dir = /** @type {string} */ (stack.pop());
		let entries;
		try {
			entries = readdirSync(dir, { withFileTypes: true });
		} catch {
			continue; // permission denied etc.
		}
		for (const e of entries) {
			const full = join(dir, e.name);
			if (e.isDirectory()) {
				if (!e.name.startsWith('.') && !SKIP.has(e.name)) stack.push(full);
			} else if (e.name.endsWith('.md') && notes.length < CAP) {
				try {
					const rel = relative(root, full).split(sep).join('/');
					const folder = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
					notes.push({ name: e.name.slice(0, -3), folder, file: rel.slice(0, -3), mtime: statSync(full).mtimeMs });
				} catch {}
			}
		}
	}
	notes.sort((a, b) => b.mtime - a.mtime);
	return { vault: basename(root), count: notes.length, capped: notes.length >= CAP, notes: notes.slice(0, 12) };
}
