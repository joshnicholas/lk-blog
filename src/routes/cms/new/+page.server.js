import { fail, redirect } from '@sveltejs/kit';
import { readFileSync, writeFileSync } from 'node:fs';
import { writePostFileLocally } from '$lib/posts.js';
import { commitFile, getFileContent } from '$lib/server/github.js';
import { addScribblesFromFormData } from '$lib/server/scribbles.js';
import { pingSearchEngines } from '$lib/server/seoPing.js';
import { CATEGORIES } from '$lib/categories.js';
import { toBrisbaneISO } from '$lib/server/entries.js';
import {
	generatePostTimestamp,
	renderContent,
	withHeader,
	detectAutoTags,
	mergeTags,
	buildFileContent,
	extractScribTitle
} from '$lib/server/postEditor.js';

const LINKS_DATA_PATH = 'src/lib/data/links.json';

function isCategory(value) {
	return CATEGORIES.includes(value);
}

async function addLinkEntry({ url, category, text, outlet, comments, tags }) {
	const entry = {
		url,
		text: text || undefined,
		outlet: outlet || undefined,
		comments: comments || undefined,
		category,
		tags: tags
			.split(',')
			.map((tag) => tag.trim())
			.filter(Boolean),
		created: toBrisbaneISO()
	};

	if (process.env.VERCEL) {
		const current = await getFileContent(LINKS_DATA_PATH);
		const entries = current ? JSON.parse(current) : [];
		entries.push(entry);
		await commitFile(LINKS_DATA_PATH, JSON.stringify(entries, null, 2), `Add link: ${url}`);
	} else {
		const entries = JSON.parse(readFileSync(LINKS_DATA_PATH, 'utf-8'));
		entries.push(entry);
		writeFileSync(LINKS_DATA_PATH, JSON.stringify(entries, null, 2));
	}
}

export const actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const header = data.get('header')?.toString() ?? '';
		const rawContent = data.get('content')?.toString() ?? '';
		const tags = data.get('tags')?.toString() ?? '';
		const date = data.get('date')?.toString() || undefined;
		const addLink = data.get('addLink') === 'on';
		const linkUrl = data.get('linkUrl')?.toString().trim() ?? '';
		const linkCategory = data.get('linkCategory')?.toString() ?? '';
		const linkText = data.get('linkText')?.toString().trim() ?? '';
		const linkOutlet = data.get('linkOutlet')?.toString().trim() ?? '';
		const linkComments = data.get('linkComments')?.toString().trim() ?? '';

		const formState = {
			header,
			content: rawContent,
			tags,
			date,
			addLink,
			linkUrl,
			linkCategory,
			linkText,
			linkOutlet,
			linkComments
		};

		if (!rawContent.trim()) {
			return fail(400, { error: 'Content is required', ...formState });
		}

		if (addLink) {
			if (!linkUrl) return fail(400, { error: 'Link URL is required', ...formState });
			if (!isCategory(linkCategory)) return fail(400, { error: 'Pick a link category', ...formState });
		}

		// Run before saving the post at all: if any queued scribble fails
		// (e.g. a missing/invalid ANTHROPIC_API_KEY), the whole post save
		// should fail rather than saving a post with a scribble silently
		// missing.
		try {
			await addScribblesFromFormData(data, {
				title: extractScribTitle(rawContent, header),
				date: date || new Date().toISOString().slice(0, 10)
			});
		} catch (error) {
			console.error('Add scribble error:', error);
			return fail(500, {
				error: `Failed to add scribble: ${error.message || error}`,
				...formState
			});
		}

		// Same reasoning as the scribble step above: added before the post
		// itself is saved, so a failure here aborts the whole save rather
		// than leaving a post with no corresponding linklog entry.
		if (addLink) {
			try {
				await addLinkEntry({
					url: linkUrl,
					category: linkCategory,
					text: linkText,
					outlet: linkOutlet,
					comments: linkComments,
					tags
				});
			} catch (error) {
				console.error('Add link entry error:', error);
				return fail(500, {
					error: `Failed to add link: ${error.message || error}`,
					...formState
				});
			}
		}

		const { id, created } = generatePostTimestamp(new Date(), date);
		const body = withHeader(header, renderContent(rawContent));
		const tagsString = mergeTags(detectAutoTags(body), tags);
		const fileContent = buildFileContent({ id, created, updated: created, tags: tagsString, body });

		try {
			if (process.env.VERCEL) {
				await commitFile(`src/posts/${id}.html`, fileContent, `Add post: ${id}`);
			} else {
				writePostFileLocally(id, fileContent);
			}
		} catch (error) {
			console.error('Save post error:', error);
			return fail(500, { error: error.message || 'Failed to save post', ...formState });
		}

		await pingSearchEngines(['/', `/${id}`]);

		throw redirect(303, '/cms');
	}
};
