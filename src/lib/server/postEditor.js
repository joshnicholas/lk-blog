import { marked } from 'marked';

const TIMEZONE = 'Australia/Melbourne';

function melbourneParts(date) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', {
			timeZone: TIMEZONE,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: false
		})
			.formatToParts(date)
			.map((p) => [p.type, p.value])
	);
	// ICU quirk: hour12:false can yield "24" instead of "00" for midnight
	if (parts.hour === '24') parts.hour = '00';
	return parts;
}

function melbourneOffset(date) {
	const tzName = new Intl.DateTimeFormat('en-US', {
		timeZone: TIMEZONE,
		timeZoneName: 'shortOffset'
	})
		.formatToParts(date)
		.find((p) => p.type === 'timeZoneName').value; // e.g. "GMT+10" or "GMT+11"

	const match = tzName.match(/GMT([+-]\d+)/);
	const hours = match ? parseInt(match[1], 10) : 10;
	const sign = hours >= 0 ? '+' : '-';
	return `${sign}${String(Math.abs(hours)).padStart(2, '0')}:00`;
}

// Matches createPostId() convention used site-wide: DDMMYYYYHHmmss, Melbourne local time.
// dateOverride (a 'YYYY-MM-DD' string, e.g. from the CMS's date picker) replaces just the
// calendar date, keeping the current time-of-day so the id's seconds still stay unique.
export function generatePostTimestamp(date = new Date(), dateOverride) {
	const p = melbourneParts(date);
	let offset = melbourneOffset(date);

	if (dateOverride) {
		const [year, month, day] = dateOverride.split('-');
		p.year = year;
		p.month = month;
		p.day = day;
		// Recomputed for the overridden date (UTC noon safely lands within the
		// same Melbourne calendar day) so the DST offset matches that date
		// rather than today's, e.g. backdating across a DST boundary.
		offset = melbourneOffset(new Date(`${dateOverride}T12:00:00Z`));
	}

	const id = `${p.day}${p.month}${p.year}${p.hour}${p.minute}${p.second}`;
	const ms = String(date.getMilliseconds()).padStart(3, '0');
	const created = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.${ms}${offset}`;
	return { id, created };
}

export function detectAutoTags(bodyHtml) {
	const tags = [];
	if (bodyHtml.includes('<img')) tags.push('image');
	if (bodyHtml.includes('<blockquote')) tags.push('quote');
	if (bodyHtml.includes('<a ')) tags.push('link');
	return tags;
}

export function mergeTags(autoTags, manualTagsString) {
	const manual = (manualTagsString || '')
		.split(',')
		.map((t) => t.trim())
		.filter(Boolean);
	return [...new Set([...autoTags, ...manual])].join(', ');
}

// Always runs through marked: embedded HTML tags (e.g. <img>, <a>) pass through
// untouched on their own, while markdown syntax (links, bold, etc.) still gets
// converted. Do not special-case content that merely starts with '<' — that
// previously skipped markdown parsing for the whole post whenever an image was
// inserted first, silently leaving any [markdown](links) unconverted.
export function renderContent(raw) {
	const trimmed = (raw || '').trim();
	if (!trimmed) return '';
	return marked.parse(trimmed, { breaks: true }).trim();
}

export function withHeader(header, body) {
	const trimmedHeader = (header || '').trim();
	return trimmedHeader ? `<p class="header">${trimmedHeader}</p>\n${body}` : body;
}

// Reproduces the exact frontmatter format used by every existing post file
export function buildFileContent({ id, created, updated, tags, body }) {
	return `---\nid: '${id}'\ncreated: '${created}'\nupdated: '${updated}'\ntags: '${tags}'\n---\n${body}\n`;
}

const SCRIB_TITLE_RE = /<span class="scrib-title">([\s\S]*?)<\/span>/;

// Pulls out the line marked with the CMS's 'st' ("scrib title") button, so a
// scribble added from this post can have its own Title distinct from the
// post's header. Falls back to the header when no line was marked.
export function extractScribTitle(rawContent, header) {
	const match = (rawContent || '').match(SCRIB_TITLE_RE);
	const title = match ? match[1].trim() : '';
	return title || (header || '').trim();
}

const HEADER_RE = /^<p class="header">(.*?)<\/p>\s*/;

// Splits a saved post's content back into {header, body} for editing
export function splitHeader(content) {
	const match = content.match(HEADER_RE);
	if (!match) return { header: '', body: content };
	return { header: match[1], body: content.slice(match[0].length) };
}
