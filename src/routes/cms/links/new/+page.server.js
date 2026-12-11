import { fail, redirect } from '@sveltejs/kit';
import { readFileSync, writeFileSync } from 'node:fs';
import { getFileContent, commitFile } from '$lib/server/github.js';
import { CATEGORIES } from '$lib/categories.js';
import { toBrisbaneISO } from '$lib/server/entries.js';

// Ported from linklog's src/routes/cms/+page.server.ts default action — same
// data shape, same DATA_PATH, same local-fs-vs-GitHub-API split as that
// repo's action used, just pointed at lk-blog's existing github.js helpers
// so the token/owner/repo env vars already configured for this repo (which
// now holds the link data too) are reused rather than duplicated.
const DATA_PATH = 'src/lib/data/links.json';

function isCategory(value) {
	return CATEGORIES.includes(value);
}

export const actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const url = data.get('url')?.toString().trim() ?? '';
		const text = data.get('text')?.toString().trim() ?? '';
		const outlet = data.get('outlet')?.toString().trim() ?? '';
		const comments = data.get('comments')?.toString().trim() ?? '';
		const tagsRaw = data.get('tags')?.toString() ?? '';
		const category = data.get('category')?.toString() ?? '';
		const hatTip = data.get('hatTip')?.toString().trim() ?? '';
		const hatTipUrl = data.get('hatTipUrl')?.toString().trim() ?? '';

		const fields = { url, text, outlet, comments, tags: tagsRaw, category, hatTip, hatTipUrl };

		if (!url) {
			return fail(400, { error: 'URL is required', ...fields });
		}
		if (!isCategory(category)) {
			return fail(400, { error: 'Pick a category', ...fields });
		}

		const entry = {
			url,
			text: text || undefined,
			outlet: outlet || undefined,
			comments: comments || undefined,
			tags: tagsRaw
				.split(',')
				.map((tag) => tag.trim())
				.filter(Boolean),
			category,
			created: toBrisbaneISO(),
			hatTip: hatTip || undefined,
			hatTipUrl: hatTipUrl || undefined
		};

		try {
			if (process.env.VERCEL) {
				// The deployed function's own filesystem may not reflect a commit
				// made after it was built, so the current array is read back over
				// the GitHub API, not from local disk — same reasoning
				// postsRemote.js gives for doing this with posts on Vercel.
				const current = await getFileContent(DATA_PATH);
				const entries = current ? JSON.parse(current) : [];
				entries.push(entry);
				await commitFile(DATA_PATH, JSON.stringify(entries, null, 2), `Add link: ${url}`);
			} else {
				const entries = JSON.parse(readFileSync(DATA_PATH, 'utf-8'));
				entries.push(entry);
				writeFileSync(DATA_PATH, JSON.stringify(entries, null, 2));
			}
		} catch (error) {
			return fail(500, { error: error.message || 'Failed to save link', ...fields });
		}

		return { success: true };
	}
};
