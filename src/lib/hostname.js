// Ported from linklog's src/lib/hostname.ts
export function hostnameFor(url) {
	return new URL(url).hostname.replace(/^www\./, '');
}
