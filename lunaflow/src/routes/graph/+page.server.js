import { getSettings } from '$lib/server/widgets.js';
import { smBase, supermemoryGraph, normaliseDocs, vaultGraph } from '$lib/server/graph.js';
import fixture from '$lib/graph/fixture.json';

/** ?source=vault → Obsidian link graph; otherwise Supermemory (?demo=1 → bundled fixture, clearly labelled). */
export async function load({ url }) {
	const settings = getSettings();
	const source = /** @type {'vault' | 'supermemory'} */ (url.searchParams.get('source') === 'vault' ? 'vault' : 'supermemory');
	const demo = source === 'supermemory' && url.searchParams.has('demo');
	const target = source === 'vault' ? settings.vault_path : smBase(settings.supermemory_url);
	try {
		const graph =
			source === 'vault' ? vaultGraph(settings.vault_path) : demo ? normaliseDocs(fixture.documents) : await supermemoryGraph(target);
		return { source, demo, target, graph: { nodes: graph.nodes, links: graph.links }, error: null };
	} catch (e) {
		return { source, demo, target, graph: null, error: e instanceof Error ? e.message : String(e) };
	}
}
