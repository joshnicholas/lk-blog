<script>
	import { enhance, applyAction } from '$app/forms';
	import { CATEGORIES } from '$lib/categories.js';
	import { cleanUrl } from '$lib/url-clean.js';
	import { toSentenceCase } from '$lib/sentence-case.js';

	let { form } = $props();
	let submitting = $state(false);

	let url = $state(form?.url ?? '');
	let text = $state(form?.text ?? '');
	let outlet = $state(form?.outlet ?? '');
	let comments = $state(form?.comments ?? '');
	let tags = $state(form?.tags ?? '');
	let category = $state(form?.category ?? '');
	let hatTip = $state(form?.hatTip ?? '');
	let hatTipUrl = $state(form?.hatTipUrl ?? '');

	let urlToClean = $state('');
	let urlCleanStatus = $state('');

	let textToSentenceCase = $state('');
	let sentenceCaseStatus = $state('');

	async function copyToClipboard(value) {
		try {
			await navigator.clipboard.writeText(value);
			return true;
		} catch {
			return false;
		}
	}

	async function handleCleanUrl() {
		try {
			const cleaned = cleanUrl(urlToClean);
			const copied = await copyToClipboard(cleaned);
			urlToClean = cleaned;
			urlCleanStatus = copied ? 'Copied cleaned URL to clipboard!' : cleaned;
		} catch {
			urlCleanStatus = 'Not a valid URL';
		}
	}

	async function handleSentenceCase() {
		if (!textToSentenceCase.trim()) return;
		const result = toSentenceCase(textToSentenceCase);
		const copied = await copyToClipboard(result);
		textToSentenceCase = result;
		sentenceCaseStatus = copied ? 'Copied sentence case to clipboard!' : result;
	}
</script>

<svelte:head>
	<title>Add a link</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<div class="flex items-center justify-between">
		<h1 class="text-xl font-bold">Add link</h1>
		<a href="/cms">Back</a>
	</div>

	{#if form?.error}
		<p class="banner error">{form.error}</p>
	{:else if form?.success}
		<p class="banner success">Link added!</p>
	{/if}

	<form
		method="POST"
		class="flex flex-col gap-3"
		use:enhance={() => {
			submitting = true;
			return async ({ result }) => {
				submitting = false;
				await applyAction(result);

				if (result.type === 'success') {
					url = '';
					text = '';
					outlet = '';
					comments = '';
					tags = '';
					category = '';
					hatTip = '';
					hatTipUrl = '';
				}
			};
		}}
	>
		<input name="url" type="url" placeholder="URL" required bind:value={url} />
		<input name="text" type="text" placeholder="Text (optional)" bind:value={text} />
		<input name="outlet" type="text" placeholder="Outlet (optional)" bind:value={outlet} />
		<textarea name="comments" placeholder="Comments" bind:value={comments}></textarea>
		<input name="tags" type="text" placeholder="Tags (comma-separated)" bind:value={tags} />
		<select name="category" required bind:value={category}>
			<option value="" disabled>Choose a category…</option>
			{#each CATEGORIES as categoryOption (categoryOption)}
				<option value={categoryOption}>{categoryOption}</option>
			{/each}
		</select>
		<input name="hatTip" type="text" placeholder="Hat tip (optional)" bind:value={hatTip} />
		<input name="hatTipUrl" type="url" placeholder="Hat tip URL (optional)" bind:value={hatTipUrl} />

		<button type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Add link'}</button>
	</form>

	<div class="tool">
		<h2>URL cleaner</h2>
		<input
			type="text"
			placeholder="Paste a URL to strip tracking params"
			bind:value={urlToClean}
			oninput={() => (urlCleanStatus = '')}
		/>
		<button type="button" onclick={handleCleanUrl}>Clean &amp; copy</button>
		{#if urlCleanStatus}
			<p class="tool-status">{urlCleanStatus}</p>
		{/if}
	</div>

	<div class="tool">
		<h2>Sentence case</h2>
		<input
			type="text"
			placeholder="Paste title-cased text to convert"
			bind:value={textToSentenceCase}
			oninput={() => (sentenceCaseStatus = '')}
		/>
		<button type="button" onclick={handleSentenceCase}>Sentence case &amp; copy</button>
		{#if sentenceCaseStatus}
			<p class="tool-status">{sentenceCaseStatus}</p>
		{/if}
	</div>
</div>

<style>
	.banner {
		text-align: center;
	}

	.banner.error {
		color: #ff8080;
	}

	.banner.success {
		color: var(--fg);
		font-weight: 700;
	}

	form > input,
	form > textarea,
	form > select {
		display: block;
		width: 100%;
		box-sizing: border-box;
	}

	textarea {
		resize: vertical;
		min-height: 4rem;
	}

	.tool {
		margin-top: 1rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--fg);
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.tool h2 {
		margin: 0;
		font-size: 1.1rem;
	}

	.tool input {
		display: block;
		width: 100%;
		box-sizing: border-box;
	}

	.tool-status {
		margin: 0;
		font-size: 0.9rem;
		word-break: break-all;
	}
</style>
