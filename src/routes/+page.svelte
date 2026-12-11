<script>
	import Post from '$lib/components/Post.svelte';
	import { hostnameFor } from '$lib/hostname.js';
	import { createSearcher, RESULTS_PER_PAGE } from '$lib/search.js';
	import { dayLabel } from '$lib/group.js';

	let { data } = $props();

	let query = $state('');
	let page = $state(0);
	let selectedCategory = $state('all');

	// The full combined archive (every post + every link) is only fetched
	// from /search-data once someone actually searches, rather than being
	// shipped with every page load.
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
					.filter(
						(record) =>
							selectedCategory === 'all' ||
							record.kind === 'post' ||
							record.category === selectedCategory
					)
			: null
	);

	const totalPages = $derived(allMatches ? Math.ceil(allMatches.length / RESULTS_PER_PAGE) : 0);

	const pageMatches = $derived(
		allMatches ? allMatches.slice(page * RESULTS_PER_PAGE, (page + 1) * RESULTS_PER_PAGE) : null
	);

	// Posts and links are ranked together by Fuse, but shown in separate,
	// clearly labelled groups rather than interleaved — a post and a link
	// render very differently (full article vs. one bullet line), and mixing
	// them run-on made it hard to tell at a glance which was which.
	const pagePosts = $derived(pageMatches ? pageMatches.filter((r) => r.kind === 'post') : []);
	const pageLinks = $derived(pageMatches ? pageMatches.filter((r) => r.kind === 'link') : []);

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
		if (query.trim()) ensureSearchData();
	}

	function onCategoryChange() {
		page = 0;
	}

	function clearQuery() {
		query = '';
		page = 0;
	}

	function formatDate(created) {
		const [year, month, day] = created.slice(0, 10).split('-');
		return `${day}/${month}/${year}`;
	}
</script>

<div class="controls">
	<div class="search-wrapper">
		<input
			class="search"
			type="search"
			bind:value={query}
			oninput={onQueryInput}
			placeholder="Search posts and links…"
		/>
		{#if query}
			<button type="button" class="search-clear" aria-label="Clear search" onclick={clearQuery}
				>&times;</button
			>
		{/if}
	</div>
	<div class="select-wrapper">
		<select bind:value={selectedCategory} onchange={onCategoryChange}>
			<option value="all">all</option>
			{#each data.usedCategories as category (category)}
				<option value={category}>{category}</option>
			{/each}
		</select>
	</div>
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
	{#if record.kind === 'post'}
		<Post post={{ content: record.content, created: record.created }} />
	{:else}
		<div class="entry-row">
			<span class="entry-text">{record.title}</span>
			<span class="dash">{' - '}</span><a
				class="entry-outlet"
				href={record.url}
				target="_blank"
				rel="noopener noreferrer">{record.outlet}</a
			><span class="entry-date">{' · '}{formatDate(record.created)}</span>
		</div>
	{/if}
{/snippet}

{#if isSearching}
	{#if pageMatches}
		{#if pageLinks.length}
			<h2 class="result-heading">Links</h2>
			<div class="entries">
				{#each pageLinks as record (record.url + record.created)}
					{@render searchResult(record)}
				{/each}
			</div>
		{/if}
		{#if pagePosts.length}
			<h2 class="result-heading">Posts</h2>
			<div class="entries">
				{#each pagePosts as record (record.slug)}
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
	{#each visibleGroups as group (group.date)}
		<h2>{dayLabel(group.date)}</h2>
		<div class="entries">
			{#each group.entries as item (item.kind === 'post' ? item.post.slug : item.link.url + item.created)}
				{#if item.kind === 'post'}
					<Post post={item.post} />
				{:else}
					{@render linkItem(item.link)}
				{/if}
			{/each}
		</div>
	{/each}
{/if}

<style>
	.controls {
		margin-bottom: 1.5rem;
		padding-top: 2em;
	}

	.search-wrapper {
		position: relative;
	}

	.search {
		display: block;
		width: 100%;
		box-sizing: border-box;
		padding: 0.6rem 1.6rem 0.6rem 0.4rem;
		margin-bottom: 0.75rem;
		border: none;
		border-bottom: 2px solid var(--fg);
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

	.result-heading {
		text-transform: uppercase;
		letter-spacing: 0.05em;
		font-size: 0.8rem;
		padding-bottom: 0.4rem;
		border-bottom: 1px solid var(--fg);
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

	.entry-outlet {
		color: var(--accent-color);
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
