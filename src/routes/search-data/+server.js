import { json } from '@sveltejs/kit';
import { loadEntries } from '$lib/server/entries.js';
import { hostnameFor } from '$lib/hostname.js';

export const prerender = true;

// A separate, statically prerendered endpoint so the full links archive is
// only fetched when someone actually searches, instead of shipping it with
// every homepage load. Only links are searchable, not blog posts — same
// reasoning as linklog's own /search-data endpoint, just normalised into a
// shape Fuse can search over.
export function GET() {
	const links = loadEntries().map((entry) => ({
		kind: 'link',
		url: entry.url,
		title: entry.text || hostnameFor(entry.url),
		outlet: entry.outlet || hostnameFor(entry.url),
		snippet: [entry.comments, entry.description, entry.notes].filter(Boolean).join(' '),
		// Kept separate from `snippet` above (which only feeds Fuse's search
		// index) so the search results page can show the comment on its own,
		// without the description/notes also folded in.
		comments: entry.comments || '',
		tags: (entry.tags || []).join(' '),
		category: entry.category,
		hatTip: entry.hatTip,
		hatTipUrl: entry.hatTipUrl,
		created: entry.created
	}));

	return json(links);
}
