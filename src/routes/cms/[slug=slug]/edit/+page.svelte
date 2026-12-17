<script>
	import { enhance } from '$app/forms';
	import CmsEditor from '$lib/components/CmsEditor.svelte';

	// Defaults the date picker (used only for scribbles queued from this
	// edit, not the post's own date) to "today" in Melbourne regardless of
	// the browser's own timezone.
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

	let { data, form } = $props();

	let header = $state(form?.header ?? data.header);
	let content = $state(form?.content ?? data.content);
	let tags = $state(form?.tags ?? data.tags);
	let date = $state(melbourneToday());
	let submitting = $state(false);
	let editor;
</script>

<svelte:head>
	<title>Edit post</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<div class="flex items-center justify-between">
		<h1 class="text-xl font-bold">Edit post</h1>
		<a href="/cms">Back</a>
	</div>

	{#if form?.error}
		<div class="p-2 bg-red-200 text-black">{form.error}</div>
	{/if}

	<form
		method="POST"
		action="?/save"
		class="flex flex-col gap-3"
		use:enhance={({ formData }) => {
			submitting = true;
			// Scribbles queued via the "Scrib" checkbox only get sent to the
			// site repo now, as part of this same request - not at image
			// upload time. These are just repo paths (the images were
			// already saved to static/uploads/raw/ at upload time), so this
			// stays tiny regardless of image size.
			const pending = editor.getPendingScribbles();
			pending.forEach((path, i) => formData.append(`scribblePath_${i}`, path));
			formData.set('scribbleCount', String(pending.length));
			return async ({ update }) => {
				await update();
				submitting = false;
			};
		}}
	>
		<CmsEditor bind:this={editor} bind:header bind:content bind:tags bind:date />
		<div class="flex gap-3">
			<button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Save'}</button>
		</div>
	</form>

	<form
		method="POST"
		action="?/delete"
		use:enhance={({ cancel }) => {
			if (!confirm('Delete this post? This cannot be undone.')) cancel();
		}}
	>
		<button type="submit" class="bg-red-700">Delete post</button>
	</form>
</div>
