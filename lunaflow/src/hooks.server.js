import { getSettings } from '$lib/server/widgets.js';

// Render the saved theme/accent into <html> so pages don't flash dark before hydration.
export async function handle({ event, resolve }) {
	const { theme, accent } = getSettings();
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', `data-theme="${theme === 'light' ? 'light' : 'dark'}" data-accent="${String(accent).replace(/\W/g, '')}"`)
	});
}
