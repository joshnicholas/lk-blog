<script>
	import { enhance } from '$app/forms';
	import CmsEditor from '$lib/components/CmsEditor.svelte';

	// Defaults the date picker to "today" in Melbourne regardless of the
	// browser's own timezone, matching the Melbourne-local convention
	// generatePostTimestamp() already uses for post ids/created timestamps.
	function melbourneToday() {
		const parts = new Intl.DateTimeFormat('en-CA', {
			timeZone: 'Australia/Melbourne',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		}).formatToParts(new Date());
		const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
		return `${lookup.year}-${lookup.month}-${lookup.day}`;
	}

	let { form } = $props();

	let header = $state(form?.header ?? '');
	let content = $state(form?.content ?? '');
	let tags = $state(form?.tags ?? '');
	let date = $state(form?.date ?? melbourneToday());
	let addLink = $state(form?.addLink ?? false);
	let linkUrl = $state(form?.linkUrl ?? '');
	let linkCategory = $state(form?.linkCategory ?? '');
	let linkText = $state(form?.linkText ?? '');
	let linkOutlet = $state(form?.linkOutlet ?? '');
	let linkComments = $state(form?.linkComments ?? '');
	let submitting = $state(false);
	let editor;
</script>

<svelte:head>
	<title>New post</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<div class="flex items-center justify-between">
		<h1 class="text-xl font-bold">New post</h1>
		<a href="/cms">Back</a>
	</div>

	{#if form?.error}
		<div class="p-2 bg-red-200 text-black">{form.error}</div>
	{/if}

	<form
		method="POST"
		class="flex flex-col gap-3"
		use:enhance={({ formData }) => {
			submitting = true;
			// Scribbles queued via the "Scrib" checkbox only get sent to the
			// site repo now, as part of this same request - not at image
			// upload time - so they never outlive a post that wasn't saved.
			// These are just repo paths (the images were already saved to
			// static/uploads/raw/ at upload time), so this stays tiny
			// regardless of image size - the server fetches the actual bytes
			// from GitHub by path (see addScribblesFromFormData).
			const pending = editor.getPendingScribbles();
			pending.forEach((path, i) => formData.append(`scribblePath_${i}`, path));
			formData.set('scribbleCount', String(pending.length));
			return async ({ update }) => {
				await update();
				submitting = false;
			};
		}}
	>
		<CmsEditor
			bind:this={editor}
			bind:header
			bind:content
			bind:tags
			bind:date
			allowLink={true}
			bind:addLink
			bind:linkUrl
			bind:linkCategory
			bind:linkText
			bind:linkOutlet
			bind:linkComments
		/>
		<button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Add Post'}</button>
	</form>
</div>
