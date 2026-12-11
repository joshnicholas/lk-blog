import { json } from '@sveltejs/kit';
import { getAllPosts, getPostTitle, getPostDescription } from '$lib/posts.js';
import { loadEntries } from '$lib/server/entries.js';
import { hostnameFor } from '$lib/hostname.js';

export const prerender = true;

// A separate, statically prerendered endpoint so the full combined archive
// (every post and every link) is only fetched when someone actually
// searches, instead of shipping it with every homepage load — same reasoning
// as linklog's own /search-data endpoint, just covering both content types
// normalised into one shape Fuse can search over.
export function GET() {
	const posts = getAllPosts().map((post) => ({
		kind: 'post',
		slug: post.slug,
		title: getPostTitle(post),
		snippet: getPostDescription(post, 300),
		// Full content, not just the snippet used for matching — a post that
		// matches a search is shown in full on the results page, the same way
		// it's shown in the regular feed.
		content: post.content,
		tags: post.tags || '',
		created: post.created
	}));

	const links = loadEntries().map((entry) => ({
		kind: 'link',
		url: entry.url,
		title: entry.text || hostnameFor(entry.url),
		outlet: entry.outlet || hostnameFor(entry.url),
		snippet: [entry.comments, entry.description, entry.notes].filter(Boolean).join(' '),
		tags: (entry.tags || []).join(' '),
		category: entry.category,
		hatTip: entry.hatTip,
		hatTipUrl: entry.hatTipUrl,
		created: entry.created
	}));

	return json([...posts, ...links]);
}
