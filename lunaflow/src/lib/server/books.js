import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import katex from 'katex';
import hljs from 'highlight.js';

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

/** Collect relative .md paths recursively under `root` (skipping dot/build dirs). @param {string} root */
function collectMarkdownFiles(root) {
	/** @type {string[]} */
	const out = [];
	const stack = [root];
	while (stack.length) {
		const dir = /** @type {string} */ (stack.pop());
		let entries;
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const e of entries) {
			if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
			const full = path.join(dir, e.name);
			if (e.isDirectory()) stack.push(full);
			else if (e.isFile() && e.name.toLowerCase().endsWith('.md') && e.name !== 'SUMMARY.md') {
				out.push(path.relative(root, full).split(path.sep).join('/'));
			}
		}
	}
	return out.sort();
}

/** Scan `scanRoot` for mdBooks; if `idPrefix` is set, also fall back to loose `.md` files in `scanRoot`. @param {string} scanRoot @param {{ idPrefix?: string, groupOverride?: string, titleOverride?: string, sourceId?: number | null }} [opts] */
function scanBookDir(scanRoot, { idPrefix = '', groupOverride = '', titleOverride = '', sourceId = null } = {}) {
	/** @type {Array<{ id: string, title: string, description: string, group: string, dir: string, srcDir: string, chapters: number, sourceId: number | null, noteFile?: string | null }>} */
	const found = [];
	const stack = [scanRoot];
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
			const rel = path.relative(scanRoot, dir).split(path.sep).join('/');
			const toml = fs.readFileSync(path.join(dir, 'book.toml'), 'utf8');
			const meta = parseBookToml(toml, path.basename(dir));
			const srcDir = path.resolve(dir, meta.src);
			let chapters = 0;
			const summaryPath = path.join(srcDir, 'SUMMARY.md');
			if (fs.existsSync(summaryPath)) {
				chapters = parseSummary(fs.readFileSync(summaryPath, 'utf8')).filter((i) => i.type === 'chapter').length;
			}
			const parts = rel ? rel.split('/') : [];
			const group = groupOverride || (parts.length > 1 ? parts.slice(0, -1).join(' / ') : 'Books');
			const id = idPrefix ? (rel ? `${idPrefix}/${rel}` : idPrefix) : rel;
			found.push({
				id,
				title: (!rel && titleOverride) ? titleOverride : meta.title,
				description: meta.description,
				group,
				dir,
				srcDir,
				chapters,
				sourceId,
				noteFile: null
			});
			continue; // don't recurse into a book's own subdirs (e.g. build/code)
		}
		for (const e of entries) {
			if (e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) {
				stack.push(path.join(dir, e.name));
			}
		}
	}
	// If this is a user-added source folder with no book.toml, treat .md files in it as a single book
	if (!found.length && idPrefix) {
		const mds = collectMarkdownFiles(scanRoot);
		if (mds.length) {
			found.push({
				id: idPrefix,
				title: titleOverride || path.basename(scanRoot),
				description: '',
				group: groupOverride || 'Books',
				dir: scanRoot,
				srcDir: scanRoot,
				chapters: mds.length,
				sourceId,
				noteFile: null
			});
		}
	}
	return found;
}

/** Discover all mdBooks under `root` and custom `sections`. @param {string} root @param {Array<{ id: number, name: string, source_group?: string, sources: Array<{ id: number, path: string, title?: string }> }>} [sections] */
export function listBooks(root, sections = []) {
	const resolvedRoot = root?.trim() ?? '';
	/** @type {Array<{ id: string, title: string, description: string, group: string, dir: string, srcDir: string, chapters: number, sourceId: number | null, noteFile?: string | null }>} */
	const books = [];
	let rootError = /** @type {null | 'unset' | 'missing'} */ (null);

	const promotedGroups = new Set(sections.map((s) => s.source_group).filter(Boolean));
	if (!resolvedRoot) {
		rootError = 'unset';
	} else {
		try {
			if (fs.statSync(resolvedRoot).isDirectory()) {
				books.push(...scanBookDir(resolvedRoot).filter((b) => !promotedGroups.has(b.group)));
			} else {
				rootError = 'missing';
			}
		} catch {
			rootError = 'missing';
		}
	}

	const enrichedSections = sections.map((sec) => {
		const sources = sec.sources.map((src) => {
			let missing = false;
			let count = 0;
			try {
				const st = fs.statSync(src.path);
				if (st.isDirectory()) {
					const items = scanBookDir(src.path, {
						idPrefix: `src:${src.id}`,
						groupOverride: sec.name,
						titleOverride: src.title || '',
						sourceId: src.id
					});
					count = items.length;
					books.push(...items);
				} else if (st.isFile() && src.path.toLowerCase().endsWith('.md')) {
					const dir = path.dirname(src.path);
					const fileName = path.basename(src.path);
					count = 1;
					books.push({
						id: `src:${src.id}`,
						title: src.title || path.basename(src.path, path.extname(src.path)),
						description: '',
						group: sec.name,
						dir,
						srcDir: dir,
						chapters: 1,
						sourceId: src.id,
						noteFile: fileName
					});
				} else {
					missing = true;
				}
			} catch {
				missing = true;
			}
			return { ...src, missing, count };
		});
		return { ...sec, sources };
	});

	books.sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
	const error = books.length || enrichedSections.length ? null : rootError;
	return { error, root: resolvedRoot, books, sections: enrichedSections };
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

/** Load a book's TOC and render the requested chapter. @param {string} root @param {string} bookId @param {string | null} requestedChapter @param {any[]} [sections] */
export function loadBookChapter(root, bookId, requestedChapter, sections = []) {
	const catalog = listBooks(root, sections);
	if (catalog.error) return { ...catalog, book: null };
	const book = catalog.books.find((b) => b.id === bookId);
	if (!book) return { ...catalog, error: 'not_found', book: null };

	const summaryPath = path.join(book.srcDir, 'SUMMARY.md');
	let toc = book.noteFile
		? [{ type: /** @type {const} */ ('chapter'), title: book.title, path: book.noteFile, depth: 0 }]
		: fs.existsSync(summaryPath)
			? parseSummary(fs.readFileSync(summaryPath, 'utf8'))
			: [];
	const chapters = /** @type {Array<{ type: 'chapter', title: string, path: string, depth: number }>} */ (
		toc.filter((i) => i.type === 'chapter')
	);

	// Fallback if SUMMARY.md is missing or empty
	if (!chapters.length && fs.existsSync(book.srcDir)) {
		const mds = collectMarkdownFiles(book.srcDir);
		toc = mds.map((f) => ({ type: /** @type {const} */ ('chapter'), title: f.replace(/\.md$/i, ''), path: f, depth: 0 }));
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
			const assetUrl = (/** @type {string} */ href) => {
				if (!href || /^https?:\/\/|^data:|^#/i.test(href)) return href;
				const clean = href.split('#')[0].split('?')[0].replace(/\\/g, '/');
				const resolved = path.posix.normalize(chapterDir === '.' ? clean : `${chapterDir}/${clean}`);
				return `/api/books/asset?book=${encodeURIComponent(book.id)}&path=${encodeURIComponent(resolved)}`;
			};
			const renderTex = (/** @type {string} */ tex, /** @type {boolean} */ displayMode) => {
				try {
					return katex.renderToString(tex, { displayMode, throwOnError: false, strict: false });
				} catch {
					return tex;
				}
			};
			const renderer = new Marked({ gfm: true, breaks: false });
			renderer.use({
				extensions: [
					{
						name: 'mathBlock',
						level: 'block',
						start(src) {
							const i = src.search(/\$\$|\\\[/);
							return i >= 0 ? i : undefined;
						},
						tokenizer(src) {
							const m = src.match(/^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])(?:\s*(?:\n|$))/);
							if (m) return { type: 'mathBlock', raw: m[0], text: (m[1] ?? m[2]).trim() };
						},
						renderer(token) {
							return `<div class="math-block">${renderTex(token.text, true)}</div>\n`;
						}
					},
					{
						name: 'mathInline',
						level: 'inline',
						start(src) {
							const i = src.search(/\$|\\\(/);
							return i >= 0 ? i : undefined;
						},
						tokenizer(src) {
							const paren = src.match(/^\\\(([\s\S]+?)\\\)/);
							if (paren) return { type: 'mathInline', raw: paren[0], text: paren[1].trim() };
							const m = src.match(/^\$([^$\n]+?)\$/);
							if (!m) return undefined;
							const inner = m[1];
							const hasEdgeSpace = /^\s|\s$/.test(inner);
							if (hasEdgeSpace && !/[\\^_{}=<>+\-*/|()]/.test(inner)) return undefined;
							if (!hasEdgeSpace && /^\d+(?:[.,]\d+)?$/.test(inner)) return undefined;
							return { type: 'mathInline', raw: m[0], text: inner.trim() };
						},
						renderer(token) {
							return renderTex(token.text, false);
						}
					}
				],
				renderer: {
					code({ text, lang }) {
						const baseLang = (lang || '').split(/[,\s]/)[0].trim().toLowerCase();
						if (baseLang === 'mermaid') {
							const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
							return `<div class="mermaid">${esc}</div>\n`;
						}
						let htmlCode;
						try {
							if (baseLang && hljs.getLanguage(baseLang)) {
								htmlCode = hljs.highlight(text, { language: baseLang }).value;
							} else if (text.trim().length > 12) {
								htmlCode = hljs.highlightAuto(text).value;
							} else {
								htmlCode = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
							}
						} catch {
							htmlCode = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
						}
						return `<pre><code class="hljs${baseLang ? ` language-${baseLang}` : ''}">${htmlCode}</code></pre>\n`;
					},
					image({ href, title, text }) {
						const src = assetUrl(href);
						const t = title ? ` title="${title}"` : '';
						const a = (text ?? '').replace(/"/g, '&quot;');
						return `<img src="${src}" alt="${a}"${t} loading="lazy" />`;
					},
					html({ text }) {
						return text.replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (_, pre, src, post) => `${pre}${assetUrl(src)}${post}`);
					},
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
						return `<a href="${assetUrl(href)}"${title ? ` title="${title}"` : ''}>${text}</a>`;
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

/** Resolve an image/asset inside a book directory safely. @param {string} root @param {string} bookId @param {string} relPath @param {any[]} [sections] */
export function resolveBookAsset(root, bookId, relPath, sections = []) {
	const catalog = listBooks(root, sections);
	const book = catalog.books.find((b) => b.id === bookId);
	if (!book || !relPath) return null;
	const clean = relPath.replace(/^\/+/, '');
	for (const base of [book.srcDir, book.dir]) {
		const target = path.resolve(base, clean);
		if ((target === path.resolve(base) || inside(base, target)) && fs.existsSync(target) && fs.statSync(target).isFile()) {
			return target;
		}
	}
	return null;
}
