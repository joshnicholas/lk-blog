<script>
	import Post from '$lib/components/Post.svelte';
	import { hostnameFor } from '$lib/hostname.js';
	import { createSearcher, RESULTS_PER_PAGE } from '$lib/search.js';
	import { dayLabel } from '$lib/group.js';
	import { slide } from 'svelte/transition';

	let { data } = $props();

	let query = $state('');
	let page = $state(0);
	let selectedCategory = $state('all');

	// Tracks which search result rows have their comment expanded, keyed the
	// same way the results list itself is keyed (url + created). A plain
	// object so property assignment stays reactive under Svelte 5's $state.
	let expandedComments = $state({});

	function toggleComments(key) {
		expandedComments[key] = !expandedComments[key];
	}

	// The full links archive is only fetched from /search-data once someone
	// actually searches, rather than being shipped with every page load.
	// Search covers links only, not blog posts.
	let searchRecords = $state(null);
	let searchRecordsLoading = $state(false);

	async function ensureSearchData() {
		if (searchRecords || searchRecordsLoading) return;
		searchRecordsLoading = true;
		try {
			const response = await fetch('/search-data');
			searchRecords = await response.json();
		} finally {
			searchRecordsLoading = false;
		}
	}

	const isSearching = $derived(query.trim().length > 0);
	const fuse = $derived(searchRecords ? createSearcher(searchRecords) : null);
	const allMatches = $derived(
		isSearching && fuse
			? fuse
					.search(query)
					.map((result) => result.item)
					.filter((record) => selectedCategory === 'all' || record.category === selectedCategory)
			: null
	);

	const totalPages = $derived(allMatches ? Math.ceil(allMatches.length / RESULTS_PER_PAGE) : 0);

	const pageMatches = $derived(
		allMatches ? allMatches.slice(page * RESULTS_PER_PAGE, (page + 1) * RESULTS_PER_PAGE) : null
	);

	// selectedCategory only filters link entries — blog posts have no
	// category, so they stay visible under every filter.
	const visibleGroups = $derived(
		selectedCategory === 'all'
			? data.groups
			: data.groups
					.map((group) => ({
						date: group.date,
						entries: group.entries.filter(
							(entry) => entry.kind === 'post' || entry.link.category === selectedCategory
						)
					}))
					.filter((group) => group.entries.length > 0)
	);

	function onQueryInput() {
		page = 0;
		if (query.trim()) {
			ensureSearchData();
		} else {
			selectedCategory = 'all';
		}
	}

	function onCategoryChange() {
		page = 0;
	}

	function clearQuery() {
		query = '';
		page = 0;
		selectedCategory = 'all';
	}

	function formatDate(created) {
		const [year, month, day] = created.slice(0, 10).split('-');
		return `${day}/${month}/${year}`;
	}

	// A day's entries are sorted newest-first regardless of kind, so a post
	// and links on the same day can be interleaved. Splitting into runs of
	// consecutive same-kind entries lets each run get its own date heading,
	// rather than one heading shared across a post and a links list.
	function splitIntoRuns(entries) {
		const runs = [];
		for (const entry of entries) {
			const last = runs[runs.length - 1];
			if (last && last.kind === entry.kind) {
				last.entries.push(entry);
			} else {
				runs.push({ kind: entry.kind, entries: [entry] });
			}
		}
		return runs;
	}

	// Flattened across day boundaries (rather than nested group → run) so the
	// separator between runs can be applied uniformly, including between a
	// post run and a links run on the same day, not just between days.
	const visibleRuns = $derived(
		visibleGroups.flatMap((group) =>
			splitIntoRuns(group.entries).map((run) => ({ date: group.date, kind: run.kind, entries: run.entries }))
		)
	);
</script>

<div class="controls">
	<div class="search-wrapper">
		<input
			class="search"
			type="search"
			bind:value={query}
			oninput={onQueryInput}
			placeholder="Search links…"
		/>
		{#if query}
			<button type="button" class="search-clear" aria-label="Clear search" onclick={clearQuery}
				>&times;</button
			>
		{/if}
	</div>
	{#if isSearching}
		<div class="select-wrapper">
			<select bind:value={selectedCategory} onchange={onCategoryChange}>
				<option value="all">all</option>
				{#each data.usedCategories as category (category)}
					<option value={category}>{category}</option>
				{/each}
			</select>
		</div>
	{/if}
</div>

{#snippet linkItem(entry, showDate = false)}
	<div class="entry-row">
		<span class="entry-text">{entry.text || hostnameFor(entry.url)}</span>
		<span class="dash">{' - '}</span><a
			class="entry-outlet"
			href={entry.url}
			target="_blank"
			rel="noopener noreferrer">{entry.outlet || hostnameFor(entry.url)}</a
		>{#if entry.hatTip}{' '}(h/t {#if entry.hatTipUrl}<a
					class="hat-tip"
					href={entry.hatTipUrl}
					target="_blank"
					rel="noopener noreferrer">{entry.hatTip}</a
				>{:else}{entry.hatTip}{/if}){/if}{#if showDate}<span class="entry-date"
				>{' · '}{formatDate(entry.created)}</span
			>{/if}
	</div>
{/snippet}

{#snippet searchResult(record)}
	{@const key = record.url + record.created}
	<div class="entry-row">
		{#if record.comments}
			<button
				type="button"
				class="entry-text entry-text-toggle"
				aria-expanded={!!expandedComments[key]}
				onclick={() => toggleComments(key)}>{record.title}</button
			>
		{:else}
			<span class="entry-text">{record.title}</span>
		{/if}
		<span class="dash">{' - '}</span><a
			class="entry-outlet"
			href={record.url}
			target="_blank"
			rel="noopener noreferrer">{record.outlet}</a
		><span class="entry-date">{' · '}{formatDate(record.created)}</span>
		{#if record.comments && expandedComments[key]}
			<p class="entry-comments" transition:slide={{ duration: 200 }}>&ldquo;{record.comments}&rdquo;</p>
		{/if}
	</div>
{/snippet}

{#if isSearching}
	{#if pageMatches}
		{#if pageMatches.length}
			<div class="entries">
				{#each pageMatches as record (record.url + record.created)}
					{@render searchResult(record)}
				{/each}
			</div>
		{/if}
		<div class="pager">
			<button class="slider-button" disabled={page === 0} onclick={() => (page -= 1)}>
				Prev
			</button>
			<span>Page {page + 1} of {totalPages}</span>
			<button class="slider-button" disabled={page >= totalPages - 1} onclick={() => (page += 1)}>
				Next
			</button>
		</div>
	{:else}
		<p class="search-status">Searching…</p>
	{/if}
{:else if visibleGroups.length === 0}
	<p>No posts yet. Check back soon!</p>
{:else}
	{#each visibleRuns as run, runIndex (run.kind + runIndex)}
		<div class="run-block">
			<h2>{dayLabel(run.date)}</h2>
			<div class="entries">
				{#each run.entries as item (item.kind === 'post' ? item.post.slug : item.link.url + item.created)}
					{#if item.kind === 'post'}
						<Post post={item.post} showDate={false} />
					{:else}
						{@render linkItem(item.link)}
					{/if}
				{/each}
			</div>
		</div>
	{/each}
{/if}

<style>
	.controls {
		margin-bottom: 1.5rem;
	}

	.search-wrapper {
		position: relative;
	}

	.search {
		display: block;
		width: 100%;
		box-sizing: border-box;
		/* Roughly matches #sortRow in the joshnicholas.com codebase
		   (radio.svelte): padding-top: 0.5rem, font-size: var(--bar-font-size).
		   A little padding-bottom added on top of that, since this row (unlike
		   that one) has its own border-bottom sitting right under the text. */
		padding: 0rem 1.6rem 0.45rem 0.4rem;
		font-size: var(--bar-font-size);
		margin-bottom: 0.75rem;
		border: none;
		border-bottom: 2px solid color-mix(in srgb, var(--fg) 70%, transparent);
		border-radius: 0;
		color: var(--fg);
		background: transparent;
		opacity: 1;
		-webkit-appearance: textfield;
		appearance: textfield;
	}

	.search::placeholder {
		color: var(--fg);
		opacity: 0.7;
	}

	.search::-webkit-search-decoration,
	.search::-webkit-search-cancel-button,
	.search::-webkit-search-results-button,
	.search::-webkit-search-results-decoration {
		-webkit-appearance: none;
	}

	.search-clear {
		position: absolute;
		top: 50%;
		right: 0.3rem;
		transform: translateY(-50%);
		background: none;
		border: none;
		padding: 0.2rem;
		margin: 0;
		color: var(--fg);
		font-size: 1.1rem;
		line-height: 1;
		cursor: pointer;
	}

	.select-wrapper {
		position: relative;
		display: block;
		width: fit-content;
		margin: 0 auto;
	}

	.controls select {
		display: block;
		box-sizing: border-box;
		width: auto;
		margin: 0;
		padding: 0.4rem 1.8rem 0.4rem 0.6rem;
		border-width: 2px;
	}

	@media (min-width: 600px) {
		.controls {
			display: flex;
			align-items: center;
			gap: 0.75rem;
		}

		.search-wrapper {
			flex: 1;
		}

		.search {
			margin-bottom: 0;
		}

		.select-wrapper {
			margin: 0;
			flex: 0 0 auto;
		}
	}

	h2 {
		margin: 2rem auto 0.75rem;
		text-align: center;
		font-size: 1rem;
		opacity: 0.6;
	}

	.search-status {
		margin-top: 2rem;
		text-align: center;
		opacity: 0.6;
	}

	.entries {
		margin: 0 auto;
		text-align: left;
	}

	/* Echoes the nav bar's horizontal rule (border-top: 2px solid
	   currentColor) in colour, at half its thickness, and at the same
	   opacity as the h2 day headings — separates every run (a run being
	   one post, or one consecutive stretch of links) from the next, so a
	   post and a links run on the same day get a divider too, not just
	   different days. The rule is a pseudo-element in normal flow, not an
	   actual border or opacity on .run-block itself, so it doesn't sit on
	   top of (or dim) the content above it. */
	.run-block:not(:last-child) {
		margin-bottom: 1rem;
	}

	.run-block:not(:last-child)::after {
		content: '';
		display: block;
		width: 50%;
		margin: 1.5rem auto 0;
		border-bottom: 1px solid var(--accent-color);
		opacity: 0.6;
	}

	.entries .entry-row {
		position: relative;
		margin-bottom: 0.5rem;
		padding-left: 1.5rem;
		box-sizing: border-box;
		font-size: 0.9rem;
	}

	.entries .entry-row::before {
		content: '•';
		position: absolute;
		left: 0;
		top: -0.1em;
		font-size: 1.6em;
		line-height: 1;
	}

	.entry-text {
		color: var(--fg);
	}

	.entry-text-toggle {
		background: none;
		border: none;
		margin: 0;
		padding: 0;
		font: inherit;
		color: var(--fg);
		cursor: pointer;
		text-align: left;
	}

	.entry-comments {
		margin: 0.4rem 0 0;
		padding-right: 0.5rem;
		font-size: 0.85rem;
		opacity: 0.8;
		overflow: hidden;
	}

	.entry-outlet {
		color: white;
	}

	.dash {
		text-decoration: none;
	}

	.entry-date {
		opacity: 0.6;
		text-decoration: none;
	}

	.pager {
		display: flex;
		justify-content: center;
		gap: 1rem;
		align-items: center;
		margin-top: 1rem;
	}
</style>
