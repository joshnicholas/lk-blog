// Ported from linklog's src/lib/url-clean.ts
export function cleanUrl(input) {
	const trimmed = input.trim();
	const questionIndex = trimmed.indexOf('?');
	const stripped = questionIndex === -1 ? trimmed : trimmed.slice(0, questionIndex);

	// Throws if the result isn't a valid, absolute URL.
	return new URL(stripped).toString();
}
