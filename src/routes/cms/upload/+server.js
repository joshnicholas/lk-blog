import { json } from '@sveltejs/kit';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import sharp from 'sharp';
import { CMS_COOKIE_NAME, isValidSession } from '$lib/server/auth.js';
import { commitFile } from '$lib/server/github.js';
import { addScribble } from '$lib/server/scribbles.js';

const MAX_DIMENSION = 600;
const WEBP_QUALITY = 72;
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST({ request, cookies }) {
	if (!isValidSession(cookies.get(CMS_COOKIE_NAME))) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const formData = await request.formData();
	const file = formData.get('file');

	if (!file || !(file instanceof File)) {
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

		// Run the scrib pipeline before touching the blog image at all: if it
		// fails (e.g. a missing/invalid ANTHROPIC_API_KEY), the whole upload
		// should fail rather than leaving a blog image committed with no
		// matching scribble.
		const addToScribbles = formData.get('scribble') === 'true';
		const original = formData.get('original');
		console.log(
			`[upload] scribble=${formData.get('scribble')} addToScribbles=${addToScribbles} original=${original instanceof File ? `File(${original.name}, ${original.size}b)` : String(original)}`
		);
		if (addToScribbles && original instanceof File) {
			try {
				const originalBuffer = Buffer.from(await original.arrayBuffer());
				const title = formData.get('title')?.toString() ?? '';
				const date = formData.get('date')?.toString() ?? new Date().toISOString().slice(0, 10);
				await addScribble({ buffer: originalBuffer, title, date });
			} catch (error) {
				console.error('Add scribble error:', error);
				return json({ error: `Failed to add scribble: ${error.message || error}` }, { status: 500 });
			}
		}

		const filename = `${Date.now()}.webp`;
		const isVercel = !!process.env.VERCEL;

		if (isVercel) {
			await commitFile(`static/uploads/${filename}`, buffer, `Add image: ${filename}`);
		} else {
			const dir = 'static/uploads';
			if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
			writeFileSync(`${dir}/${filename}`, buffer);
		}

		return json({ success: true, url: `/uploads/${filename}`, width: info.width, height: info.height, scribble: addToScribbles });
	} catch (error) {
		console.error('Upload error:', error);
		return json({ error: error.message || 'Upload failed' }, { status: 500 });
	}
}
