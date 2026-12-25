import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';

const SKIP_DIRS = new Set(['node_modules', '.git', '.obsidian', 'book', 'target', '_shared']);

/** @param {string} base @param {string} target */
function inside(base, target) {
	const rel = path.relative(path.resolve(base), path.resolve(target));
	return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** Parse basic [book] fields from book.toml. @param {string} raw @param {string} fallbackTitle */
function parseBookToml(raw, fallbackTitle) {
	let section = '';
	let title = fallbackTitle;
	let description = '';
	let src = 'src';
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const sec = trimmed.match(/^\[([^\]]+)\]$/);
		if (sec) {
			section = sec[1].trim();
			continue;
		}
		if (section !== 'book') continue;
		const kv = trimmed.match(/^([a-zA-Z0-9_-]+)\s*=\s*"((?:[^"\\]|\\.)*)"/);
		if (!kv) continue;
		const [, key, val] = kv;
		const unescaped = val.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
		if (key === 'title' && unescaped) title = unescaped;
		else if (key === 'description') description = unescaped;
		else if (key === 'src' && unescaped) src = unescaped;
	}
	return { title, description, src };
}

/**
 * Parse SUMMARY.md into ordered TOC entries:
 * `{ type: 'part', title }` or `{ type: 'chapter', title, path, depth }`.
 * @param {string} raw
 */
function parseSummary(raw) {
	/** @type {Array<{ type: 'part', title: string } | { type: 'chapter', title: string, path: string, depth: number }>} */
	const items = [];
	const seen = new Set();
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed === '# Summary') continue;
		const h = trimmed.match(/^#{1,3}\s+(.+)$/);
		if (h) {
			items.push({ type: 'part', title: h[1].trim() });
			continue;
		}
		const link = line.match(/^(\s*)(?:[-*+]\s+)?\[([^\]]+)\]\(([^)]+)\)/);
		if (link) {
			const [, indent, title, href] = link;
			const cleanPath = href.split('#')[0].replace(/^\.\//, '').replace(/\\/g, '/').trim();
			if (!cleanPath || !cleanPath.endsWith('.md') || seen.has(cleanPath)) continue;
			seen.add(cleanPath);
			items.push({
				type: 'chapter',
				title: title.trim(),
				path: cleanPath,
				depth: Math.min(3, Math.floor(indent.length / 2))
			});
		}
	}
	return items;
}

/** Discover all mdBooks under `root`. @param {string} root */
export function listBooks(root) {
	const resolvedRoot = root?.trim();
	if (!resolvedRoot) return { error: 'unset', books: [] };
	try {
		if (!fs.statSync(resolvedRoot).isDirectory()) return { error: 'missing', root: resolvedRoot, books: [] };
	} catch {
		return { error: 'missing', root: resolvedRoot, books: [] };
	}

	/** @type {Array<{ id: string, title: string, description: string, group: string, dir: string, srcDir: string, chapters: number }>} */
	const books = [];
	const stack = [resolvedRoot];
	while (stack.length) {
		const dir = /** @type {string} */ (stack.pop());
		let entries;
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			continue;
		}
		const hasToml = entries.some((e) => e.isFile() && e.name === 'book.toml');
		if (hasToml) {
			const rel = path.relative(resolvedRoot, dir).split(path.sep).join('/');
			const toml = fs.readFileSync(path.join(dir, 'book.toml'), 'utf8');
			const meta = parseBookToml(toml, path.basename(dir));
			const srcDir = path.resolve(dir, meta.src);
			let chapters = 0;
			const summaryPath = path.join(srcDir, 'SUMMARY.md');
			if (fs.existsSync(summaryPath)) {
				chapters = parseSummary(fs.readFileSync(summaryPath, 'utf8')).filter((i) => i.type === 'chapter').length;
			}
			const parts = rel.split('/');
			const group = parts.length > 1 ? parts.slice(0, -1).join(' / ') : 'Books';
			books.push({
				id: rel,
				title: meta.title,
				description: meta.description,
				group,
				dir,
				srcDir,
				chapters
			});
			continue; // don't recurse into a book's own subdirs (e.g. build/code)
		}
		for (const e of entries) {
			if (e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) {
				stack.push(path.join(dir, e.name));
			}
		}
	}

	books.sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
	return { error: null, root: resolvedRoot, books };
}

/** Expand mdBook {{#include path[:start][:end]}} directives safely. */
function expandIncludes(md, fileDir, bookDir) {
	return md.replace(/\{\{#include\s+([^}\s]+)\s*\}\}/g, (_, spec) => {
		const [relPart, startStr, endStr] = spec.split(':');
		const target = path.resolve(fileDir, relPart);
		if (!inside(bookDir, target) || !fs.existsSync(target)) return `/* include not found: ${relPart} */`;
		try {
			const lines = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n').split('\n');
			const start = startStr ? Math.max(1, Number(startStr)) : 1;
			const end = endStr ? Math.min(lines.length, Number(endStr)) : lines.length;
			return lines.slice(start - 1, end).join('\n');
		} catch {
			return `/* unable to read: ${relPart} */`;
		}
	});
}

/** Load a book's TOC and render the requested chapter. */
export function loadBookChapter(root, bookId, requestedChapter) {
	const catalog = listBooks(root);
	if (catalog.error) return { ...catalog, book: null };
	const book = catalog.books.find((b) => b.id === bookId);
	if (!book) return { error: 'not_found', books: catalog.books, book: null };

	const summaryPath = path.join(book.srcDir, 'SUMMARY.md');
	let toc = fs.existsSync(summaryPath) ? parseSummary(fs.readFileSync(summaryPath, 'utf8')) : [];
	const chapters = /** @type {Array<{ type: 'chapter', title: string, path: string, depth: number }>} */ (
		toc.filter((i) => i.type === 'chapter')
	);

	// Fallback if SUMMARY.md is missing or empty
	if (!chapters.length && fs.existsSync(book.srcDir)) {
		const mds = fs
			.readdirSync(book.srcDir)
			.filter((f) => f.endsWith('.md') && f !== 'SUMMARY.md')
			.sort();
		toc = mds.map((f) => ({ type: 'chapter', title: f.replace(/\.md$/, ''), path: f, depth: 0 }));
		chapters.push(.../** @type {any} */ (toc));
	}

	const activePath = requestedChapter && chapters.some((c) => c.path === requestedChapter) ? requestedChapter : chapters[0]?.path ?? null;
	const idx = activePath ? chapters.findIndex((c) => c.path === activePath) : -1;
	const prev = idx > 0 ? chapters[idx - 1] : null;
	const next = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : null;
	const activeChapter = idx >= 0 ? chapters[idx] : null;

	let html = '';
	if (activePath) {
		const full = path.resolve(book.srcDir, activePath);
		if (inside(book.srcDir, full) && fs.existsSync(full)) {
			const raw = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
			const expanded = expandIncludes(raw, path.dirname(full), book.dir);
			const chapterDir = path.posix.dirname(activePath);
			const renderer = new Marked({ gfm: true, breaks: false });
			renderer.use({
				renderer: {
					link({ href, title, tokens }) {
						const text = this.parser.parseInline(tokens);
						if (!href) return text;
						if (/^https?:\/\//i.test(href) || href.startsWith('#')) {
							const ext = href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : '';
							return `<a href="${href}"${title ? ` title="${title}"` : ''}${ext}>${text}</a>`;
						}
						const [filePart, hashPart] = href.split('#');
						if (filePart.endsWith('.md')) {
							const resolved = path.posix.normalize(chapterDir === '.' ? filePart : `${chapterDir}/${filePart}`);
							const url = `/books?book=${encodeURIComponent(book.id)}&chapter=${encodeURIComponent(resolved)}${hashPart ? `#${hashPart}` : ''}`;
							return `<a href="${url}"${title ? ` title="${title}"` : ''}>${text}</a>`;
						}
						return `<a href="${href}"${title ? ` title="${title}"` : ''}>${text}</a>`;
					}
				}
			});
			html = /** @type {string} */ (renderer.parse(expanded));
		} else {
			html = `<p>Chapter file not found: <code>${activePath}</code></p>`;
		}
	}

	return {
		error: null,
		books: catalog.books,
		book: { ...book, toc, activeChapter, html, prev, next }
	};
}
