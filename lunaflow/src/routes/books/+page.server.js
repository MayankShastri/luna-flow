import { getSettings } from '$lib/server/widgets.js';
import { listBooks, loadBookChapter } from '$lib/server/books.js';

export function load({ url }) {
	const root = getSettings().books_path;
	const bookId = url.searchParams.get('book');
	const chapter = url.searchParams.get('chapter');
	if (!bookId) {
		return { ...listBooks(root), book: null };
	}
	return loadBookChapter(root, bookId, chapter);
}
