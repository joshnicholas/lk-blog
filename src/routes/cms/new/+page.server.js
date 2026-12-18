import { fail, redirect } from '@sveltejs/kit';
import { writePostFileLocally } from '$lib/posts.js';
import { commitFile } from '$lib/server/github.js';
import { addScribblesFromFormData } from '$lib/server/scribbles.js';
import { pingSearchEngines } from '$lib/server/seoPing.js';
import {
	generatePostTimestamp,
	renderContent,
	withHeader,
	detectAutoTags,
	mergeTags,
	buildFileContent,
	extractScribTitle
} from '$lib/server/postEditor.js';

export const actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const header = data.get('header')?.toString() ?? '';
		const rawContent = data.get('content')?.toString() ?? '';
		const tags = data.get('tags')?.toString() ?? '';
		const date = data.get('date')?.toString() || undefined;

		if (!rawContent.trim()) {
			return fail(400, { error: 'Content is required', header, content: rawContent, tags, date });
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
				header,
				content: rawContent,
				tags,
				date
			});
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
			return fail(500, { error: error.message || 'Failed to save post', header, content: rawContent, tags, date });
		}

		await pingSearchEngines(['/', `/${id}`]);

		throw redirect(303, '/cms');
	}
};
