import Fuse from 'fuse.js';

// One Fuse index per page load, built once from the full combined archive of
// posts and links — not rebuilt per keystroke. Both content types are
// normalised (see /search-data) into the same shape before reaching here, so
// one set of weighted keys covers both: a match in the entry's own words
// (title/snippet/tags) counts for more than an equally-close match in `url`,
// since a URL matching by accident (e.g. a shared domain) is a much weaker
// signal than the entry's own words matching.
export function createSearcher(records) {
	return new Fuse(records, {
		keys: [
			{ name: 'title', weight: 2 },
			{ name: 'snippet', weight: 1.5 },
			{ name: 'tags', weight: 1.5 },
			{ name: 'url', weight: 0.5 }
		],
		threshold: 0.4, // tighter than Fuse's own default of 0.6
		ignoreLocation: true // match anywhere in a field, not just near its start
	});
}

export const RESULTS_PER_PAGE = 20;
