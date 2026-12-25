// Graph data for /graph: Supermemory (self-hosted) documents + memories, or an Obsidian vault's link graph.
// Pure node module (no $lib imports) so graph.test.js can run it directly.
// Node: { id, label, type: 'doc'|'memory'|'tag'|'note'|'ghost', text?, created?, url?, source?, relation?, latest?, path? }
// Link: { source, target, kind }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TEXT_MAX = 1500;
const clip = (s) => (typeof s === 'string' ? (s.length > TEXT_MAX ? s.slice(0, TEXT_MAX) + '…' : s) : undefined);
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

// ---------- Supermemory ----------

/** Base URL: settings value, else env, else the self-host default. */
export const smBase = (setting) => (str(setting) ?? process.env.SUPERMEMORY_URL ?? 'http://localhost:6767').replace(/\/+$/, '');

/** API key from env or ~/.supermemory/api-key. Never leaves the server. */
function smKey() {
	if (process.env.SUPERMEMORY_API_KEY) return process.env.SUPERMEMORY_API_KEY.trim();
	try {
		return fs.readFileSync(path.join(os.homedir(), '.supermemory', 'api-key'), 'utf8').trim();
	} catch {
		return '';
	}
}

/** One page of POST /v3/documents/documents. Throws a user-readable Error (never containing the key). */
async function smPage(base, page, limit = 100) {
	let res;
	try {
		res = await fetch(`${base}/v3/documents/documents`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${smKey()}` },
			body: JSON.stringify({ page, limit, sort: 'createdAt', order: 'desc' }),
			signal: AbortSignal.timeout(10_000)
		});
	} catch (e) {
		throw new Error(/** @type {any} */ (e)?.name === 'TimeoutError' ? `Timed out reaching ${base}` : `Can't reach ${base}`);
	}
	if (res.status === 401 || res.status === 403) throw new Error(`Supermemory rejected the API key (${res.status})`);
	if (!res.ok) throw new Error(`Supermemory answered ${res.status} ${res.statusText}`);
	return res.json();
}

/** Raw documents (with memoryEntries), newest first, up to `max`. */
async function smDocuments(base, max = 1000) {
	const docs = [];
	for (let page = 1; docs.length < max; page++) {
		const body = await smPage(base, page);
		const batch = body?.documents ?? body?.memories ?? [];
		docs.push(...batch);
		const totalPages = body?.pagination?.totalPages;
		if (batch.length < 100 || (totalPages && page >= totalPages)) break;
	}
	return docs.slice(0, max);
}

/** Quick connectivity probe for Settings: first page only. */
export async function smStatus(base) {
	try {
		const body = await smPage(base, 1, 1);
		return { ok: true, url: base, documents: body?.pagination?.totalItems ?? (body?.documents ?? []).length };
	} catch (e) {
		return { ok: false, url: base, error: e instanceof Error ? e.message : String(e) };
	}
}

const cache = new Map(); // key -> { at, graph }
const CACHE_MS = 60_000;

/** Supermemory graph for `base`, cached 60s (failures aren't cached, so Retry really retries). */
export async function supermemoryGraph(base) {
	const hit = cache.get(base);
	if (hit && Date.now() - hit.at < CACHE_MS) return hit.graph;
	const { relationFields, ...graph } = normaliseDocs(await smDocuments(base));
	console.log(`[graph] supermemory: ${graph.nodes.length} nodes, ${graph.links.length} links; memory→memory fields: ${relationFields.join(', ') || 'none found'}`);
	cache.set(base, { at: Date.now(), graph });
	return graph;
}

/** Ids a memory-entry field points at, for keys that look like memory references. */
function memoryRefs(key, value, fallbackKind) {
	const k = key.toLowerCase();
	if (k === 'id' || k === 'documentid' || k === 'spaceid') return [];
	if (typeof value === 'string') return k.endsWith('memoryid') ? [[value, fallbackKind]] : [];
	if (!value || typeof value !== 'object' || !/(memory|memories|relation|related|derived|parent)/.test(k)) return [];
	if (Array.isArray(value))
		return value.flatMap((v) =>
			typeof v === 'string'
				? [[v, fallbackKind]]
				: v && typeof v === 'object'
					? [[v.memoryId ?? v.targetMemoryId ?? v.targetId ?? v.id, v.relation ?? v.relationType ?? v.type ?? fallbackKind]]
					: []
		);
	// Record<memoryId, relation>
	return Object.entries(value).map(([id, rel]) => [id, typeof rel === 'string' ? rel : fallbackKind]);
}

/** Supermemory documents → graph. Defensive: every field may be missing or renamed. */
export function normaliseDocs(docs) {
	const nodes = new Map();
	const links = [];
	const relationFields = new Set();
	const add = (n) => nodes.has(n.id) || nodes.set(n.id, n);
	const tag = (t, from) => {
		if (!str(t)) return;
		add({ id: `tag:${t}`, label: `#${t}`, type: 'tag' });
		links.push({ source: from, target: `tag:${t}`, kind: 'tag' });
	};
	const pending = []; // memory→memory refs, resolved once all memories are known

	for (const d of Array.isArray(docs) ? docs : []) {
		const id = str(d?.id) ?? str(d?.customId);
		if (!id) continue;
		const docId = `doc:${id}`;
		add({
			id: docId,
			type: 'doc',
			label: str(d.title) ?? str(d.summary)?.slice(0, 60) ?? str(d.url) ?? 'Untitled document',
			text: clip(str(d.summary) ?? str(d.content)),
			created: str(d.createdAt),
			url: str(d.url),
			source: str(d.source) ?? str(d.type),
			failed: d.status === 'failed' || undefined
		});
		const docTags = new Set([...(Array.isArray(d.containerTags) ? d.containerTags : []), d.containerTag].filter(str));
		const entries = d.memoryEntries ?? d.memories ?? [];
		for (const m of Array.isArray(entries) ? entries : []) {
			const mid = str(m?.id);
			if (!mid) continue;
			const text = str(m.memory) ?? str(m.content) ?? str(m.summary) ?? str(m.title) ?? '';
			const relation = ['updates', 'extends', 'derives'].includes(m.relation) ? m.relation : null;
			add({
				id: `mem:${mid}`,
				type: 'memory',
				label: str(m.title) ?? ((text.length > 60 ? text.slice(0, 57) + '…' : text) || 'Memory'),
				text: clip(text),
				created: str(m.createdAt),
				relation,
				latest: m.isLatest !== false,
				inference: m.isInference === true || undefined, // real API: inferred memories (drawn with "derived")
				forgotten: m.isForgotten === true || undefined,
				version: typeof m.version === 'number' ? m.version : undefined
			});
			links.push({ source: docId, target: `mem:${mid}`, kind: 'memory' });
			if (str(m.spaceContainerTag)) docTags.add(m.spaceContainerTag);
			for (const [key, value] of Object.entries(m)) {
				const refs = memoryRefs(key, value, /root/i.test(key) ? 'version' : (relation ?? 'related'));
				if (refs.length) relationFields.add(key);
				for (const [target, kind] of refs) if (str(target) && target !== mid) pending.push({ source: `mem:${mid}`, target: `mem:${target}`, kind });
			}
		}
		for (const t of docTags) tag(t, docId);
	}
	// explicit relation types win over generic 'related' / version-root edges when both point at the same memory
	const weak = (l) => (l.kind === 'related' || l.kind === 'version' ? 1 : 0);
	for (const l of pending.sort((a, b) => weak(a) - weak(b))) if (nodes.has(l.target)) links.push(l);
	return { nodes: [...nodes.values()], links: dedupe(links), relationFields: [...relationFields] };
}

function dedupe(links) {
	const seen = new Set();
	return links.filter((l) => {
		const k = `${l.source}\n${l.target}`;
		return !seen.has(k) && seen.add(k);
	});
}

// ---------- Obsidian vault ----------

const SKIP_DIRS = new Set(['node_modules', 'graft', '.svelte-kit', 'mycelial-hub', 'lunarflow', '.pi']);
const MAX_FILES = 5000;

/** Relative paths (forward slashes) of *.md files under root. */
function walk(root) {
	const out = [];
	const stack = [''];
	while (stack.length && out.length < MAX_FILES) {
		const rel = stack.pop();
		let entries;
		try {
			entries = fs.readdirSync(path.join(root, rel ?? ''), { withFileTypes: true });
		} catch {
			continue;
		}
		for (const e of entries) {
			if (e.name.startsWith('.')) continue;
			const r = rel ? `${rel}/${e.name}` : e.name;
			if (e.isDirectory()) SKIP_DIRS.has(e.name) || stack.push(r);
			else if (e.isFile() && e.name.toLowerCase().endsWith('.md') && out.length < MAX_FILES) out.push(r);
		}
	}
	return out;
}

/** Links + tags in one note's markdown. Targets are raw (unresolved) strings. */
export function parseNote(md) {
	const body = md
		.replace(/^---\n[\s\S]*?\n---\n/, '') // frontmatter
		.replace(/```[\s\S]*?```/g, '') // fenced code
		.replace(/`[^`\n]*`/g, ''); // inline code
	const links = [];
	for (const m of body.matchAll(/\[\[([^\]|#\n]*)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g)) {
		const t = m[1].trim();
		if (t) links.push({ target: t, wiki: true });
	}
	for (const m of body.matchAll(/\[[^\]\n]*\]\(<?([^)>\s#]+\.md)(?:#[^)>\s]*)?>?\)/gi)) {
		if (!/^[a-z]+:\/\//i.test(m[1])) links.push({ target: safeDecode(m[1]), wiki: false });
	}
	const tags = [...new Set([...body.matchAll(/(?:^|\s)#([A-Za-z_][\w/-]*)/g)].map((m) => m[1]))];
	return { links, tags };
}

const safeDecode = (s) => {
	try {
		return decodeURI(s);
	} catch {
		return s;
	}
};

/** Build the vault graph from { relPath: markdown }. Separate from IO so it's testable. */
export function buildVaultGraph(files, vaultName = 'vault') {
	const paths = Object.keys(files);
	const byName = new Map(); // lowercase basename / path without .md -> rel path (Obsidian resolves by shortest match)
	for (const p of paths) {
		const noExt = p.slice(0, -3).toLowerCase();
		byName.set(noExt, p);
		const base = noExt.split('/').pop();
		if (!byName.has(base)) byName.set(base, p);
	}
	const nodes = new Map();
	const links = [];
	for (const p of paths)
		nodes.set(`note:${p}`, { id: `note:${p}`, type: 'note', label: p.slice(p.lastIndexOf('/') + 1, -3), path: p, url: obsidianUrl(vaultName, p), text: clip(files[p].replace(/^---\n[\s\S]*?\n---\n/, '').trim()) });

	for (const p of paths) {
		const { links: raw, tags } = parseNote(files[p]);
		const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
		for (const { target, wiki } of raw) {
			let key = target.replace(/\\/g, '/').replace(/\.md$/i, '');
			if (!wiki) key = path.posix.normalize(dir ? `${dir}/${key}` : key);
			if (!wiki || !/\.[a-z0-9]{2,4}$/i.test(key)) {
				// wikilinks to attachments (image.png) are skipped; everything else resolves or becomes a ghost
				const hit = byName.get(key.toLowerCase()) ?? byName.get(key.toLowerCase().split('/').pop());
				const to = hit ? `note:${hit}` : `ghost:${key.toLowerCase()}`;
				if (!hit && !nodes.has(to)) nodes.set(to, { id: to, type: 'ghost', label: key.split('/').pop() });
				if (to !== `note:${p}`) links.push({ source: `note:${p}`, target: to, kind: hit ? 'link' : 'unresolved' });
			}
		}
		for (const t of tags) {
			const id = `tag:${t}`;
			if (!nodes.has(id)) nodes.set(id, { id, type: 'tag', label: `#${t}` });
			links.push({ source: `note:${p}`, target: id, kind: 'tag' });
		}
	}
	return { nodes: [...nodes.values()], links: dedupe(links) };
}

const obsidianUrl = (vault, rel) => `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(rel.replace(/\.md$/i, ''))}`;

/** Vault graph for the folder at `root`, cached 60s. */
export function vaultGraph(root) {
	if (!str(root)) throw new Error('No vault folder set');
	if (!fs.existsSync(root)) throw new Error(`Vault folder not found: ${root}`);
	const hit = cache.get(`vault:${root}`);
	if (hit && Date.now() - hit.at < CACHE_MS) return hit.graph;
	const files = {};
	for (const rel of walk(root)) {
		try {
			files[rel] = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
		} catch {}
	}
	const graph = buildVaultGraph(files, path.basename(root));
	cache.set(`vault:${root}`, { at: Date.now(), graph });
	return graph;
}
