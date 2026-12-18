// Ported from linklog's src/lib/group.ts. Groups link entries (and, on the
// combined homepage, blog posts too) by calendar day in Brisbane time, since
// every existing entry's `created` timestamp was recorded with a Brisbane
// offset — grouping in any other timezone would shift entries across
// midnight relative to how they were originally shown on the linklog site.
export function groupByDate(entries) {
	const byDate = new Map();
	for (const entry of entries) {
		const date = entry.created.slice(0, 10);
		const bucket = byDate.get(date) ?? [];
		bucket.push(entry);
		byDate.set(date, bucket);
	}
	return [...byDate.entries()]
		.sort(([a], [b]) => (a < b ? 1 : -1))
		.map(([date, bucketEntries]) => ({
			date,
			entries: bucketEntries.sort((a, b) => (a.created < b.created ? 1 : -1))
		}));
}

export const RECENT_DAYS = 7;

const brisbaneDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane' }).format(d);

export function recentEntries(entries, days = RECENT_DAYS) {
	const today = brisbaneDate(new Date());
	const start = new Date(today);
	start.setUTCDate(start.getUTCDate() - (days - 1));
	const cutoff = start.toISOString().slice(0, 10);

	return entries.filter((entry) => brisbaneDate(new Date(entry.created)) >= cutoff);
}

// the most recent `days` dates that actually have entries, rather than a
// fixed calendar-day window (which can come up short when some days had no links)
export function recentDayGroups(entries, days = RECENT_DAYS) {
	return groupByDate(entries).slice(0, days);
}

// Returns the subset of `entries` that falls within the most recent `days`
// day-groups once grouped together with `others` - mirrors the homepage's
// combined posts+links cutoff (see +page.server.js), so e.g. a post pushed
// off the homepage by newer posts/links also drops out of the sitemap.
export function withinRecentDays(entries, others = [], days = RECENT_DAYS) {
	const visibleDates = new Set(
		groupByDate([...entries, ...others])
			.slice(0, days)
			.map((group) => group.date)
	);
	return entries.filter((entry) => visibleDates.has(entry.created.slice(0, 10)));
}

export function dayLabel(date) {
	const today = brisbaneDate(new Date());

	if (date === today) return 'Today';

	const daysAgo = Math.round(
		(Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / (24 * 60 * 60 * 1000)
	);

	if (daysAgo > RECENT_DAYS) {
		const day = new Date(date).toLocaleDateString('en-US', { day: 'numeric', timeZone: 'UTC' });
		const month = new Date(date).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
		return `${day} ${month}`;
	}

	return new Date(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}
