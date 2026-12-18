const SITE_URL = 'https://joshnicholas.blog';
const INDEXNOW_KEY = 'e8e21f7310596927e6a1d79e018bac7e';

// Notifies search engines that content changed, so they crawl it sooner
// instead of waiting for their next scheduled sweep of the sitemap.
//
// - IndexNow is a push protocol Bing and Yandex both consume (one POST fans
//   out to both). Google does not support it or any ping API - it retired
//   its sitemap ping endpoint in 2023 - so Google still finds new posts via
//   the sitemap/RSS feed on its own schedule.
// - Fire-and-forget: a failed or slow ping should never block or fail a
//   post save, so callers just call this without awaiting error handling.
export async function pingSearchEngines(paths) {
	if (!process.env.VERCEL) return; // only ping for real, deployed content

	const urlList = paths.map((path) => `${SITE_URL}${path}`);

	const indexNow = fetch('https://api.indexnow.org/indexnow', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
		body: JSON.stringify({
			host: new URL(SITE_URL).host,
			key: INDEXNOW_KEY,
			keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
			urlList
		})
	});

	const bingSitemap = fetch(
		`https://www.bing.com/ping?sitemap=${encodeURIComponent(`${SITE_URL}/sitemap.xml`)}`
	);

	const results = await Promise.allSettled([indexNow, bingSitemap]);
	for (const result of results) {
		if (result.status === 'rejected') console.error('SEO ping failed:', result.reason);
	}
}
