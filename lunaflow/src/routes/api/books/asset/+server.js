import fs from 'node:fs';
import path from 'node:path';
import { error } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';
import { getSettings } from '$lib/server/widgets.js';
import { resolveBookAsset } from '$lib/server/books.js';

const MIME = {
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.gif': 'image/gif',
	'.webp': 'image/webp',
	'.svg': 'image/svg+xml',
	'.bmp': 'image/bmp',
	'.ico': 'image/x-icon',
	'.pdf': 'application/pdf'
};

export function GET({ url }) {
	const bookId = url.searchParams.get('book');
	const relPath = url.searchParams.get('path');
	if (!bookId || !relPath) error(400, 'book and path required');

	const sections = db.prepare('SELECT id, name, position, source_group FROM book_sections ORDER BY position, id').all();
	const sources = db.prepare('SELECT id, section_id, path, title FROM book_sources ORDER BY id').all();
	const fullSections = sections.map((sec) => ({ ...sec, sources: sources.filter((s) => s.section_id === sec.id) }));

	const file = resolveBookAsset(getSettings().books_path, bookId, relPath, fullSections);
	if (!file) error(404, 'asset not found');

	const ext = path.extname(file).toLowerCase();
	const type = MIME[ext] ?? 'application/octet-stream';
	return new Response(fs.readFileSync(file), {
		headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' }
	});
}
