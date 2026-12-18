import { error, fail, redirect } from '@sveltejs/kit';
import { getPostBySlug, writePostFileLocally, deletePostFileLocally } from '$lib/posts.js';
import { getPostBySlugFromGitHub } from '$lib/server/postsRemote.js';
import { commitFile, deleteFile } from '$lib/server/github.js';
import { addScribblesFromFormData } from '$lib/server/scribbles.js';
import { pingSearchEngines } from '$lib/server/seoPing.js';
import {
	generatePostTimestamp,
	renderContent,
	withHeader,
	detectAutoTags,
	mergeTags,
	buildFileContent,
	splitHeader,
	extractScribTitle
} from '$lib/server/postEditor.js';

async function loadPost(slug) {
	if (!process.env.VERCEL) return getPostBySlug(slug);

	try {
		return await getPostBySlugFromGitHub(slug);
	} catch (err) {
		console.error('Failed to load post from GitHub:', err);
		const detail = err?.status ? `${err.status} ${err.message}` : err?.message || String(err);
		throw error(500, `Could not load post from GitHub (${detail}). Check GITHUB_TOKEN, GITHUB_OWNER and GITHUB_REPO in your Vercel project's environment variables.`);
	}
}

export async function load({ params }) {
	const post = await loadPost(params.slug);
	if (!post) throw error(404, 'Post not found');

	const { header, body } = splitHeader(post.content);
	return { slug: post.slug, header, content: body, tags: post.tags };
}

export const actions = {
	save: async ({ request, params }) => {
		const data = await request.formData();
		const header = data.get('header')?.toString() ?? '';
		const rawContent = data.get('content')?.toString() ?? '';
		const tags = data.get('tags')?.toString() ?? '';
		const date = data.get('date')?.toString() || undefined;

		if (!rawContent.trim()) {
			return fail(400, { error: 'Content is required', header, content: rawContent, tags });
		}

		const existing = await loadPost(params.slug);
		if (!existing) throw error(404, 'Post not found');

		// Run before saving the post at all: if any queued scribble fails
		// (e.g. a missing/invalid ANTHROPIC_API_KEY), the whole save should
		// fail rather than saving the post with a scribble silently missing.
		try {
			await addScribblesFromFormData(data, {
				title: extractScribTitle(rawContent, header),
				date: date || new Date().toISOString().slice(0, 10)
			});
		} catch (err) {
			console.error('Add scribble error:', err);
			return fail(500, {
				error: `Failed to add scribble: ${err.message || err}`,
				header,
				content: rawContent,
				tags
			});
		}

		const { created } = generatePostTimestamp();
		const body = withHeader(header, renderContent(rawContent));
		const tagsString = mergeTags(detectAutoTags(body), tags);
		const fileContent = buildFileContent({
			id: existing.id ?? params.slug,
			created: existing.created,
			updated: created,
			tags: tagsString,
			body
		});

		try {
			if (process.env.VERCEL) {
				await commitFile(`src/posts/${params.slug}.html`, fileContent, `Update post: ${params.slug}`);
			} else {
				writePostFileLocally(params.slug, fileContent);
			}
		} catch (err) {
			console.error('Save post error:', err);
			return fail(500, { error: err.message || 'Failed to save post', header, content: rawContent, tags });
		}

		await pingSearchEngines(['/', `/${params.slug}`]);

		throw redirect(303, '/cms');
	},

	delete: async ({ params }) => {
		try {
			if (process.env.VERCEL) {
				await deleteFile(`src/posts/${params.slug}.html`, `Delete post: ${params.slug}`);
			} else {
				deletePostFileLocally(params.slug);
			}
		} catch (err) {
			console.error('Delete post error:', err);
			return fail(500, { error: err.message || 'Failed to delete post' });
		}

		await pingSearchEngines(['/', `/${params.slug}`]);

		throw redirect(303, '/cms');
	}
};
