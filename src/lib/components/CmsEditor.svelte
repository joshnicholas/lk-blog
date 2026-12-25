<script>
	import { tick } from 'svelte';
	import { CATEGORIES } from '$lib/categories.js';

	let {
		header = $bindable(''),
		content = $bindable(''),
		tags = $bindable(''),
		date = $bindable(''),
		// Only the "new post" page passes this — the "Link" checkbox is a
		// new-post-only feature, not something the edit page asked for.
		allowLink = false,
		addLink = $bindable(false),
		linkUrl = $bindable(''),
		linkCategory = $bindable(''),
		linkText = $bindable(''),
		linkOutlet = $bindable(''),
		linkComments = $bindable('')
	} = $props();

	let textareaEl;
	let fileInput;
	let fileLabel = $state('');
	let uploadStatus = $state('');
	let uploadStatusOk = $state(true);
	let uploading = $state(false);
	let addToScribbles = $state(false);
	// Repo paths (static/uploads/raw/...) of the raw-backup copy saved for
	// every image uploaded in this session, regardless of whether "Scrib"
	// was checked at the time. What actually gets sent to the site repo is
	// gated on whether "Scrib" is checked at save time (see
	// getPendingScribbles), not on its state at each individual upload -
	// and not until the post is actually saved, so scribbles never outlive
	// a post that didn't end up being saved. Just path strings, not the
	// image bytes themselves - the post-save request only needs to tell the
	// server where to fetch them from (see addScribblesFromFormData),
	// keeping that request tiny regardless of image size.
	let uploadedRawPaths = [];

	export function getPendingScribbles() {
		return addToScribbles ? uploadedRawPaths : [];
	}

	async function setSelection(start, end) {
		await tick();
		textareaEl.focus();
		textareaEl.setSelectionRange(start, end);
	}

	async function insertAtCursor(text, cursorOffset) {
		const start = textareaEl.selectionStart;
		const end = textareaEl.selectionEnd;
		content = content.slice(0, start) + text + content.slice(end);
		await setSelection(start + cursorOffset, start + cursorOffset);
	}

	async function insertTag(tag) {
		const start = textareaEl.selectionStart;
		const end = textareaEl.selectionEnd;
		const selected = content.slice(start, end);

		let insertion = '';
		let cursorOffset = 0;

		if (tag === 'b') {
			insertion = `**${selected}**`;
			cursorOffset = selected ? insertion.length : 2;
		} else if (tag === 'i') {
			insertion = `*${selected}*`;
			cursorOffset = selected ? insertion.length : 1;
		} else if (tag === 'a') {
			insertion = `[${selected}]()`;
			cursorOffset = selected ? selected.length + 3 : 1;
		} else if (tag === 's') {
			insertion = `~~${selected}~~`;
			cursorOffset = selected ? insertion.length : 2;
		} else if (tag === 'blockquote') {
			insertion = `> ${selected}`;
			cursorOffset = insertion.length;
		} else if (tag === 'li') {
			insertion = `- ${selected}`;
			cursorOffset = insertion.length;
		} else if (tag === 'center') {
			insertion = `<center>${selected}</center>`;
			cursorOffset = selected ? insertion.length : 8;
		} else if (tag === 'h') {
			insertion = `<p class="boldy">${selected}</p>`;
			cursorOffset = selected ? insertion.length : 16;
		} else if (tag === 'ha') {
			const href = await navigator.clipboard.readText().catch(() => '');
			insertion = `<p class="boldy"><a href="${href}">${selected}</a></p>`;
			cursorOffset = selected ? insertion.length : 16 + href.length + 9;
		} else if (tag === 'st') {
			// Marks a line as the title to use for the scribble this post's
			// image gets added as (see extractScribTitle), independent of the
			// post's own header.
			insertion = `<span class="scrib-title">${selected}</span>`;
			cursorOffset = selected ? insertion.length : '<span class="scrib-title">'.length;
		}

		const newStart = start;
		content = content.slice(0, start) + insertion + content.slice(end);
		await setSelection(newStart + cursorOffset, newStart + cursorOffset);
	}

	function compressImage(file, maxDimension = 1800, quality = 0.85) {
		return new Promise((resolve) => {
			const img = new Image();
			const url = URL.createObjectURL(file);
			img.onload = () => {
				URL.revokeObjectURL(url);
				let { width, height } = img;
				if (width > maxDimension || height > maxDimension) {
					const scale = Math.min(maxDimension / width, maxDimension / height);
					width = Math.round(width * scale);
					height = Math.round(height * scale);
				}
				const canvas = document.createElement('canvas');
				canvas.width = width;
				canvas.height = height;
				canvas.getContext('2d').drawImage(img, 0, 0, width, height);
				canvas.toBlob(resolve, 'image/jpeg', quality);
			};
			img.src = url;
		});
	}

	function onFileChange() {
		fileLabel = fileInput.files[0] ? fileInput.files[0].name : '';
	}

	// Vercel's serverless functions reject request bodies over 4.5MB (a
	// hard platform limit, not configurable). This request carries the raw
	// original on its own (not bundled with the rest of the post), so it's
	// only a risk for an unusually large source photo - leave some headroom
	// under the limit for the compressed thumbnail and multipart overhead.
	const RAW_SIZE_LIMIT = 4 * 1024 * 1024;

	// Fallback for a source photo too large to send untouched: compresses
	// down to something safely under the limit instead of skipping the
	// backup entirely - still far larger/higher-quality than the 600px
	// blog-embed thumbnail, just not byte-identical to the original.
	// Retries at a lower quality/size if needed, so it can't 413 regardless
	// of source size.
	async function compressForScrib(file) {
		const SAFE_MAX_BYTES = 3.5 * 1024 * 1024;
		let maxDimension = 2400;
		let quality = 0.9;
		let blob = await compressImage(file, maxDimension, quality);
		while (blob.size > SAFE_MAX_BYTES && (quality > 0.5 || maxDimension > 1200)) {
			if (quality > 0.5) quality -= 0.1;
			else maxDimension = Math.round(maxDimension * 0.8);
			blob = await compressImage(file, maxDimension, quality);
		}
		return new File([blob], file.name, { type: 'image/jpeg' });
	}

	async function uploadImage() {
		const file = fileInput.files[0];
		if (!file) {
			alert('Please choose an image first');
			return;
		}

		uploading = true;
		uploadStatusOk = true;
		uploadStatus = 'Compressing...';

		const compressed = await compressImage(file);
		const rawTooLarge = file.size > RAW_SIZE_LIMIT;
		const original = rawTooLarge ? await compressForScrib(file) : file;

		uploadStatus = 'Uploading...';

		const formData = new FormData();
		formData.append('file', compressed, file.name);
		formData.append('original', original, file.name);

		try {
			const response = await fetch('/cms/upload', { method: 'POST', body: formData });
			const result = await response.json();

			if (response.ok && result.success) {
				const dimAttr = result.width && result.height ? ` width="${result.width}" height="${result.height}"` : '';
				const img = `\n\n<img src="${result.url}" alt="${file.name}"${dimAttr} />\n\n`;
				await insertAtCursor(img, img.length);
				fileInput.value = '';
				fileLabel = '';
				if (result.rawPath) uploadedRawPaths.push(result.rawPath);
				uploadStatus = rawTooLarge
					? `Uploaded: ${result.url} (backup compressed - original was too large)`
					: `Uploaded: ${result.url}`;
				uploadStatusOk = true;
			} else {
				uploadStatus = 'Upload failed: ' + (result.error || 'Unknown error');
				uploadStatusOk = false;
			}
		} catch (err) {
			uploadStatus = 'Upload failed: ' + err.message;
			uploadStatusOk = false;
		}

		uploading = false;
		setTimeout(() => {
			uploadStatus = '';
		}, 5000);
	}
</script>

<div class="flex flex-wrap items-center gap-3">
	<label class="flex items-center gap-1">
		<input type="checkbox" bind:checked={addToScribbles} />
		Scrib
	</label>
	{#if allowLink}
		<label class="flex items-center gap-1">
			<input type="checkbox" name="addLink" bind:checked={addLink} />
			Link
		</label>
	{/if}
	<input bind:this={fileInput} type="file" accept="image/*" class="hidden" onchange={onFileChange} />
	<button type="button" onclick={() => fileInput.click()}>Choose image</button>
	<button type="button" onclick={uploadImage} disabled={uploading}>
		{uploading ? 'Uploading...' : 'Upload & Insert'}
	</button>
	<span class="break-all">{fileLabel}</span>
</div>

{#if allowLink && addLink}
	<div class="flex flex-wrap items-center gap-3">
		<input name="linkUrl" type="url" placeholder="Link URL" required bind:value={linkUrl} />
		<select name="linkCategory" required bind:value={linkCategory}>
			<option value="" disabled>Choose a category…</option>
			{#each CATEGORIES as categoryOption (categoryOption)}
				<option value={categoryOption}>{categoryOption}</option>
			{/each}
		</select>
		<input name="linkOutlet" type="text" placeholder="Outlet (optional)" bind:value={linkOutlet} />
	</div>
	<input name="linkText" type="text" placeholder="Link text (optional)" bind:value={linkText} />
	<textarea name="linkComments" placeholder="Link comments (optional)" bind:value={linkComments}></textarea>
{/if}

{#if uploadStatus}
	<div class="p-2" class:bg-red-200={!uploadStatusOk} class:bg-green-200={uploadStatusOk}>
		{uploadStatus}
	</div>
{/if}

<div class="flex flex-wrap items-center gap-3">
	<button type="button" onclick={() => insertTag('b')}>b</button>
	<button type="button" onclick={() => insertTag('i')}>i</button>
	<button type="button" onclick={() => insertTag('a')}>a</button>
	<button type="button" onclick={() => insertTag('s')}>sr</button>
	<button type="button" onclick={() => insertTag('blockquote')}>q</button>
	<button type="button" onclick={() => insertTag('li')}>li</button>
	<button type="button" onclick={() => insertTag('center')}>c</button>
	<button type="button" onclick={() => insertTag('h')}>h</button>
	<button type="button" onclick={() => insertTag('ha')}>ha</button>
	<button type="button" onclick={() => insertTag('st')}>st</button>
	<label class="flex items-center gap-2">
		Date:
		<input type="date" name="date" bind:value={date} />
	</label>
</div>

<input type="text" name="header" bind:value={header} placeholder="Header..." />

<textarea
	bind:this={textareaEl}
	name="content"
	required
	style="height: 340px; resize: none; overflow-y: auto;"
	placeholder="Main text (markdown)..."
	bind:value={content}
></textarea>

<input type="text" name="tags" bind:value={tags} placeholder="Tags..." />

<style>
	.hidden {
		display: none;
	}
</style>
