import { getAllPosts } from '$lib/posts.js';
import { loadEntries } from '$lib/server/entries.js';
import { groupByDate, RECENT_DAYS } from '$lib/group.js';
import { CATEGORIES } from '$lib/categories.js';

export const prerender = true;

// Combines blog posts and linklog entries onto one feed, grouped by the day
// they were created — see archive/+page.server.js.pre-merge for the
// posts-only version this replaced.
export function load() {
	const posts = getAllPosts().map((post) => ({
		kind: 'post',
		created: post.created,
		post
	}));

	const entries = loadEntries();
	const links = entries.map((entry) => ({
		kind: 'link',
		created: entry.created,
		link: entry
	}));

	const groups = groupByDate([...posts, ...links]).slice(0, RECENT_DAYS);

	return {
		groups,
		usedCategories: CATEGORIES.filter((category) =>
			entries.some((entry) => entry.category === category)
		)
	};
}
