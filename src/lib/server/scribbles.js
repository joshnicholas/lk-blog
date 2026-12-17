import sharp from 'sharp';
import Anthropic from '@anthropic-ai/sdk';
import { env } from '$env/dynamic/private';
import { commitFile, getFileContent, triggerWorkflow } from '$lib/server/github.js';

// The art/scribbles site this feature publishes to, kept separate from this
// app's own repo (configured via GITHUB_OWNER/GITHUB_REPO).
const SITE_REPO = { owner: 'joshnicholas', repo: 'site' };

const SCRIBBLE_WIDTH = 340;
// Longest side sent to the vision API - large camera originals (10MB+) can
// exceed Anthropic's per-image limits, and resolution beyond this doesn't
// improve caption quality.
const CAPTION_MAX_DIMENSION = 1568;

const CSV_COLUMNS = [
	'Date',
	'Title',
	'img_path',
	'Caption',
	'Colours',
	'Style',
	'Subject',
	'Keywords',
	'Category',
	'img_alt',
	'Width',
	'Height',
	'webp_path'
];

function randomImageName(length = 59) {
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let out = '';
	for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
	return out;
}

// Mimics Python's repr() for strings, which is what the existing pipeline's
// pandas-based CSV writer produces - purely cosmetic/archival consistency,
// nothing downstream actually parses these fields.
function pyStr(value) {
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function pyListOfStrings(arr) {
	return '[' + (arr ?? []).map(pyStr).join(', ') + ']';
}

// Mirrors the old pipeline's str(([colours],)) quirk.
function formatColours(colours) {
	return `([${pyListOfStrings(colours)}],)`;
}

// Mirrors str((value,)) for single-string fields.
function formatSingle(value) {
	return `(${pyStr(value ?? '')},)`;
}

function csvEscape(value) {
	const str = value === null || value === undefined ? '' : String(value);
	if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
	return str;
}

async function captionImage(buffer) {
	const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

	const message = await client.messages.create({
		model: 'claude-sonnet-5',
		max_tokens: 1024,
		messages: [
			{
				role: 'user',
				content: [
					{
						type: 'image',
						source: { type: 'base64', media_type: 'image/jpeg', data: buffer.toString('base64') }
					},
					{
						type: 'text',
						text: "Analyse this image and output ONLY valid JSON (no markdown, no code blocks, just raw JSON) with keys: 'Caption' (a detailed description of the image), 'Colours' (a list of the colour palette), 'Style' (what style of artwork is this?), 'Subject' (a description of the subject of the image), 'Keywords' (a list of keywords that could be used to categorise this image for a search function)."
					}
				]
			}
		]
	});

	let text = message.content[0].text.trim();
	if (text.startsWith('```')) {
		const lines = text.split('\n');
		lines.shift();
		if (lines[lines.length - 1]?.trim() === '```') lines.pop();
		text = lines.join('\n').replace(/^json\n/, '');
	}
	return JSON.parse(text);
}

async function appendImagesCsvRow(row) {
	const path = 'input/images.csv';
	const existing = await getFileContent(path, SITE_REPO);
	const line = CSV_COLUMNS.map((col) => csvEscape(row[col])).join(',');
	const content =
		existing && existing.trim()
			? `${existing.replace(/\n+$/, '')}\n${line}\n`
			: `${CSV_COLUMNS.join(',')}\n${line}\n`;
	await commitFile(path, content, `Add scribble: ${row.img_path}`, SITE_REPO);
}

/**
 * Publishes an uploaded image as a scribble on the site repo: full-size
 * backup + resized webp + captioning via Claude + an input/images.csv row,
 * then kicks off the site's build/deploy workflow immediately.
 *
 * @param {{ buffer: Buffer, title: string, date: string }} params
 */
export async function addScribble({ buffer, title, date }) {
	console.log(`[scribbles] starting for title="${title}" date=${date}, ${buffer.length} bytes`);

	const image = sharp(buffer).rotate();
	const name = randomImageName();

	const backupBuffer = await image.clone().jpeg({ quality: 95 }).toBuffer();
	await commitFile(`input/image_backups/${name}.jpg`, backupBuffer, `Add backup image: ${name}.jpg`, SITE_REPO);
	console.log(`[scribbles] committed input/image_backups/${name}.jpg`);

	const captionSource = await image
		.clone()
		.resize({ width: CAPTION_MAX_DIMENSION, height: CAPTION_MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
		.jpeg({ quality: 90 })
		.toBuffer();
	const analysis = await captionImage(captionSource);
	console.log(`[scribbles] captioned via Anthropic:`, analysis.Caption?.slice(0, 80));

	const { data: webpBuffer, info } = await image
		.clone()
		.resize({ width: SCRIBBLE_WIDTH })
		.webp({ quality: 90 })
		.toBuffer({ resolveWithObject: true });

	await commitFile(`input/image_converted/${name}.webp`, webpBuffer, `Add converted image: ${name}.webp`, SITE_REPO);
	await commitFile(`static/images/${name}.webp`, webpBuffer, `Add converted image: ${name}.webp`, SITE_REPO);
	console.log(`[scribbles] committed webp copies for ${name}`);

	const row = {
		Date: date,
		Title: title ?? '',
		img_path: `${name}.jpg`,
		Caption: analysis.Caption ?? '',
		Colours: formatColours(analysis.Colours),
		Style: formatSingle(analysis.Style),
		Subject: formatSingle(analysis.Subject),
		Keywords: pyListOfStrings(analysis.Keywords),
		Category: 'Blog',
		img_alt: '',
		Width: SCRIBBLE_WIDTH,
		Height: info.height,
		webp_path: `${name}.webp`
	};

	await appendImagesCsvRow(row);
	console.log(`[scribbles] appended row to input/images.csv`);
	await triggerWorkflow('run.yml', 'main', SITE_REPO);
	console.log(`[scribbles] triggered run.yml workflow_dispatch - done: ${row.img_path}`);

	return row;
}

// Adds every scribble queued on the CmsEditor (see getPendingScribbles) for
// one post-save request - submitted as `scribbleCount` + `scribbleImage_0`,
// `scribbleImage_1`, ... File fields alongside the rest of the post form.
export async function addScribblesFromFormData(formData, { title, date }) {
	const count = parseInt(formData.get('scribbleCount')?.toString() || '0', 10);
	console.log(`[scribbles] addScribblesFromFormData: scribbleCount=${formData.get('scribbleCount')} parsed=${count} title="${title}" date=${date}`);
	for (let i = 0; i < count; i++) {
		const file = formData.get(`scribbleImage_${i}`);
		console.log(`[scribbles] scribbleImage_${i}: type=${typeof file} isString=${typeof file === 'string'}`);
		// Not `instanceof File`: on Vercel, request.formData()'s File
		// constructor isn't reference-identical to the global File this
		// module sees, so instanceof silently (and incorrectly) fails even
		// for a genuine file. A form field value is always either a string
		// or a file-like object per the Fetch spec, so ruling out string is
		// enough.
		if (!file || typeof file === 'string') continue;
		const buffer = Buffer.from(await file.arrayBuffer());
		await addScribble({ buffer, title, date });
	}
}
