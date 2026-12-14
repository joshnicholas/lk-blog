<script>
	let { post, showDate = true } = $props();

	function formatDate(dateString) {
		const date = new Date(dateString);
		const day = date.getDate(); // No leading zero
		const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
			'July', 'August', 'September', 'October', 'November', 'December'];
		const month = monthNames[date.getMonth()];
		return `${day} ${month}`;
	}
</script>

<article>
	<div>{@html post.content}</div>
	{#if showDate}
		<div class="date-wrapper">
			<small class="post-date">{formatDate(post.created)}</small>
		</div>
	{/if}
</article>


  <style>
        article {
                margin-bottom: 2rem;
                position: relative;
				text-align: justify;
        }

article :global(p) {
                text-align: justify;
        }

        article :global(p.boldy),
        article :global(p.header),
        article :global(.boldy),
        article :global(.header) {
                text-align: center;
        }

        article :global(p),
        article :global(img),
        article :global(ul),
        article :global(ol),
        article :global(blockquote),
        article :global(center) {
                margin-bottom: 1rem;
        }

        article :global(p:last-child),
        article :global(img:last-child),
        article :global(ul:last-child),
        article :global(ol:last-child),
        article :global(blockquote:last-child),
        article :global(center:last-child) {
                margin-bottom: 0;
        }

        .date-wrapper {
                text-align: center;
                margin-top: 1rem;
        }

  </style>