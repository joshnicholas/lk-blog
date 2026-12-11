import { readFileSync } from 'node:fs';

// Ported from linklog's src/lib/server/entries.ts. Links now live in this
// repo (lk-blog), in the same place and same JSON shape linklog used, so the
// CMS "add link" action can keep appending to it exactly as linklog did.
const DATA_PATH = 'src/lib/data/links.json';

export function loadEntries() {
	return JSON.parse(readFileSync(DATA_PATH, 'utf-8'));
}

// Ported from linklog's cms/+page.server.ts. Every existing link entry's
// `created` field was stamped in Brisbane time, so new entries keep using
// the same timezone rather than switching to Melbourne (which the blog's own
// post timestamps use) — mixing the two only matters for day-grouping, and
// keeping links on their original timezone keeps that grouping consistent
// with the archive that's already there.
export function toBrisbaneISO(date = new Date()) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-AU', {
			timeZone: 'Australia/Brisbane',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			fractionalSecondDigits: 3,
			hourCycle: 'h23',
			timeZoneName: 'longOffset'
		})
			.formatToParts(date)
			.map((p) => [p.type, p.value])
	);

	const offset = parts.timeZoneName.replace('GMT', '') || '+00:00';

	return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}.${parts.fractionalSecond}${offset}`;
}
