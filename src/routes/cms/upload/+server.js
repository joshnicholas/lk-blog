import { json } from '@sveltejs/kit';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import sharp from 'sharp';
import { CMS_COOKIE_NAME, isValidSession } from '$lib/server/auth.js';
import { commitFile } from '$lib/server/github.js';

const MAX_DIMENSION = 600;
const WEBP_QUALITY = 72;
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST({ request, cookies }) {
	if (!isValidSession(cookies.get(CMS_COOKIE_NAME))) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const formData = await request.formData();
	const file = formData.get('file');
	const original = formData.get('original');

	// Not `instanceof File`: on Vercel, request.formData()'s File
	// constructor isn't always reference-identical to the global File this
	// module sees, so instanceof can silently (and incorrectly) fail even
	// for a genuine file. A form field value is always either a string or a
	// file-like object per the Fetch spec, so ruling out string is enough.
	if (!file || typeof file === 'string') {
		return json({ error: 'No file provided' }, { status: 400 });
	}

	try {
		const arrayBuffer = await file.arrayBuffer();
		const image = sharp(Buffer.from(arrayBuffer)).rotate();

		const resized = image.resize(MAX_DIMENSION, MAX_DIMENSION, {
			fit: 'inside',
			withoutEnlargement: true
		});

		const { data: buffer, info } = await resized.webp({ quality: WEBP_QUALITY }).toBuffer({ resolveWithObject: true });

		if (buffer.length > MAX_BYTES) {
			return json({ error: 'Image too large after compression (max 5MB)' }, { status: 400 });
		}

		const stamp = Date.now();
		const filename = `${stamp}.webp`;
		const isVercel = !!process.env.VERCEL;

		if (isVercel) {
			await commitFile(`static/uploads/${filename}`, buffer, `Add image: ${filename}`);
		} else {
			const dir = 'static/uploads';
			if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
			writeFileSync(`${dir}/${filename}`, buffer);
		}

		// Saved untouched (no resizing/recompression) so a genuine full-size
		// copy always exists, not just the compressed thumbnail above.
		// Always via the GitHub API, even in local dev - mirrors the scrib
		// pipeline's own always-real-commit behaviour - so it can be fetched
		// back server-side by path alone later (see getFileBuffer), without
		// ever needing to send these bytes through a second, larger request.
		let rawPath;
		if (original && typeof original !== 'string') {
			const rawBuffer = Buffer.from(await original.arrayBuffer());
			const rawName = `${stamp}_${original.name}`;
			rawPath = `static/uploads/raw/${rawName}`;
			await commitFile(rawPath, rawBuffer, `Add raw image: ${rawName}`);
		}

		return json({ success: true, url: `/uploads/${filename}`, width: info.width, height: info.height, rawPath });
	} catch (error) {
		console.error('Upload error:', error);
		return json({ error: error.message || 'Upload failed' }, { status: 500 });
	}
}
