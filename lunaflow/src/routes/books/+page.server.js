import { db } from '$lib/server/db.js';
import { getSettings } from '$lib/server/widgets.js';
import { listBooks, loadBookChapter } from '$lib/server/books.js';

function getBookSections() {
	const sections = db.prepare('SELECT id, name, position, source_group FROM book_sections ORDER BY position, id').all();
	const sources = db.prepare('SELECT id, section_id, path, title FROM book_sources ORDER BY id').all();
	return sections.map((sec) => ({
		...sec,
		sources: sources.filter((src) => src.section_id === sec.id)
	}));
}

export function load({ url }) {
	const root = getSettings().books_path;
	const sections = getBookSections();
	const bookId = url.searchParams.get('book');
	const chapter = url.searchParams.get('chapter');
	if (!bookId) {
		const catalog = listBooks(root, sections);
		const byId = new Map(catalog.books.map((b) => [b.id, b]));
		const recent = db
			.prepare('SELECT book_id, title, group_name, chapter, opened_at FROM book_recent ORDER BY opened_at DESC')
			.all()
			.filter((r) => byId.has(r.book_id))
			.map((r) => ({ ...r, book: byId.get(r.book_id) }));
		const placements = db.prepare('SELECT book_id, section_key, position FROM book_placements ORDER BY position').all();
		return { ...catalog, recent, placements, book: null };
	}
	const res = loadBookChapter(root, bookId, chapter, sections);
	if (res.book) {
		db.prepare(
			"INSERT OR REPLACE INTO book_recent (book_id, title, group_name, chapter, opened_at) VALUES (?, ?, ?, ?, datetime('now'))"
		).run(res.book.id, res.book.title, res.book.group, res.book.activeChapter?.path ?? '');
	}
	return res;
}
