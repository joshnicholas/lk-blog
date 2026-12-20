<script>
	// Shared sticky control bar — same file as joshnicholas.com's
	// src/lib/components/TopBar.svelte, just with this site's own colour
	// variables and top-inset as defaults. Used blank (just the rule), with
	// radio pills, with radio pills + a search box, or (this homepage) with a
	// native <select> dropdown + a search box — too many categories to read
	// comfortably as pills. Whatever combination is passed in, the bar always
	// renders at the same height and the rule always lands at the same
	// distance from the top of the page, because the row below reserves a
	// fixed min-height and every control inside it shares one explicit
	// line-height/padding-top instead of relying on each element's own
	// (inconsistent) default line box.
	let {
		options = null,
		// Alternative to `options`/radio pills for when there are too many
		// choices to read comfortably as pills (e.g. a long category list) —
		// renders a native <select> instead, bound to the same `value`.
		dropdownOptions = null,
		value = $bindable(''),
		search = false,
		searchValue = $bindable(''),
		searchPlaceholder = 'Search…',
		// Text shown before the pills/search, e.g. "Sort/filter:".
		label = null,
		accent = 'var(--accent-color)',
		// A literal colour, not `var(--bg)` — this bar is `position: sticky`
		// and paints before app.css's bundled stylesheet is guaranteed to have
		// loaded, so a custom-property reference here used to briefly resolve
		// to nothing and show the page's default background through. Callers
		// should pass the actual colour (see $lib/theme.js).
		background = '#4e6d4f',
		// How much of the ancestor layout's top margin/padding to cancel so
		// the bar sits flush against the true top of the page instead of
		// leaving a gap above it. This site's layout wrapper is `pt-2`
		// (0.5rem); pass a different value if a layout's top inset differs.
		cancelTop = '0.5rem',
		// Opacity of the pills/search row (not the rule itself, which always
		// stays crisp). This site's search box has historically sat at less
		// than full opacity — pass a lower value here to keep that look.
		opacity = 1,
		// Set false to drop the bottom rule while keeping the bar's height
		// (and so the content below it) exactly where it'd otherwise be.
		rule = true
	} = $props();
</script>

<div
	class="bar"
	class:no-rule={!rule}
	style="--bar-accent:{accent}; --bar-bg:{background}; --bar-cancel-top:{cancelTop}; --bar-opacity:{opacity};"
>
	<div class="row">
		{#if label}
			<span class="label">{label}</span>
		{/if}

		{#if options}
			<div class="pills" role="radiogroup">
				{#each options as option}
					<label class="pill">
						<input class="sr-only" type="radio" bind:group={value} value={option} />
						<span class="bullet"></span>
						<span>{option}</span>
					</label>
				{/each}
			</div>
		{/if}

		{#if search}
			<div class="search-wrap">
				<input
					class="search-input"
					type="text"
					bind:value={searchValue}
					placeholder={searchPlaceholder}
				/>
				{#if searchValue}
					<button
						type="button"
						class="clear"
						aria-label="Clear search"
						onclick={() => (searchValue = '')}
					>
						&times;
					</button>
				{/if}
			</div>
		{/if}

		{#if dropdownOptions}
			<div class="dropdown-wrap">
				<select class="dropdown" bind:value>
					{#each dropdownOptions as option}
						<option value={option}>{option}</option>
					{/each}
				</select>
			</div>
		{/if}
	</div>
</div>

<style>
	.bar {
		position: sticky;
		top: 0;
		z-index: 30;
		margin-top: calc(-1 * var(--bar-cancel-top));
		background: var(--bar-bg);
		border-bottom: 2px solid var(--bar-accent);
		padding-bottom: 0.5rem;
		font-size: var(--bar-font-size, 0.9rem);
	}

	.bar.no-rule {
		border-bottom: none;
	}

	.label {
		flex: 0 0 auto;
		white-space: nowrap;
		padding-top: 0.5rem;
		line-height: 1.5;
		font-weight: 400;
		color: var(--bar-accent);
		opacity: 0.8;
	}

	.row {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		/* Smaller on mobile to leave more room for the search box; set back
		   up at the md breakpoint below. */
		gap: 0.75rem;
		opacity: var(--bar-opacity, 1);
		/* 0.5rem padding-top + a 1.5 line-height at this bar's font-size —
		   the same box every pill/input below resolves to — so a bar with
		   no controls at all (the blank variant) still reserves this much
		   height and the rule ends up in the same place. */
		min-height: calc(0.5rem + var(--bar-font-size, 0.9rem) * 1.5);
	}

	.pills {
		display: flex;
		align-items: center;
		flex-wrap: nowrap;
		gap: 2.5rem;
		/* Never shrinks (flex-shrink: 0) and never wraps — the search box (if
		   any) is the one thing that gives up width, so the pills themselves
		   always stay on one line instead of the two options stacking. */
		flex: 0 0 auto;
		justify-content: flex-start;
	}

	.pill {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		padding-top: 0.5rem;
		line-height: 1.5;
		font-weight: 600;
		color: var(--bar-accent);
		cursor: pointer;
		user-select: none;
	}

	.bullet {
		position: relative;
		flex: none;
		width: 1em;
		height: 1em;
		border: 1px solid var(--bar-accent);
		border-radius: 50%;
		box-sizing: border-box;
	}

	.bullet::after {
		content: '';
		position: absolute;
		inset: 20%;
		border-radius: 50%;
		background: var(--bar-accent);
		transform: scale(0);
		transition: transform 0.15s ease-out;
	}

	.pill input:checked ~ .bullet::after {
		transform: scale(1);
	}

	.dropdown-wrap {
		position: relative;
		/* Never shrinks, same reasoning as .pills above. */
		flex: 0 0 auto;
	}

	.dropdown {
		box-sizing: border-box;
		/* Native select arrows render too thin to notice against the bar's
		   small type — drawn over with a bolder CSS chevron below instead. */
		appearance: none;
		-webkit-appearance: none;
		-moz-appearance: none;
		padding: 0.5rem 1.5rem 0 0;
		font-size: inherit;
		font-weight: 600;
		line-height: 1.5;
		background: transparent;
		color: var(--bar-accent);
		border: none;
		border-bottom: 1px solid var(--bar-accent);
		border-radius: 0;
		cursor: pointer;
	}

	.dropdown option {
		color: initial;
		background: initial;
	}

	/* Bolder stand-in for the native select arrow (hidden via appearance:
	   none above) — a thick-bordered chevron so it reads clearly at this
	   bar's small font size. */
	.dropdown-wrap::after {
		content: '';
		position: absolute;
		right: 0.2rem;
		top: 50%;
		width: 0.4em;
		height: 0.4em;
		border-right: 2px solid var(--bar-accent);
		border-bottom: 2px solid var(--bar-accent);
		transform: translateY(-50%) rotate(45deg);
		pointer-events: none;
	}

	.search-wrap {
		position: relative;
		/* Absorbs all remaining row width (shrinking as low as needed on a
		   narrow phone) so the label/pills/dropdown + search always fit on
		   one line — the bar is never more than one line tall. */
		flex: 1 1 auto;
		min-width: 0;
	}

	.search-input {
		box-sizing: border-box;
		width: 100%;
		padding: 0.5rem 1.75rem 0 0;
		font-size: inherit;
		line-height: 1.5;
		border: none;
		background: transparent;
		color: inherit;
		outline: none;
	}

	.search-input::placeholder {
		color: inherit;
		opacity: 0.7;
	}

	.clear {
		position: absolute;
		top: 50%;
		right: 0.25rem;
		transform: translateY(-50%);
		border: none;
		background: none;
		padding: 0.2rem;
		color: inherit;
		opacity: 0.7;
		cursor: pointer;
	}

	.clear:hover {
		opacity: 1;
	}

	.sr-only {
		position: absolute;
		clip: rect(1px, 1px, 1px, 1px);
		padding: 0;
		border: 0;
		height: 1px;
		width: 1px;
		overflow: hidden;
	}

	@media (min-width: 768px) {
		.row {
			gap: 1.5rem;
		}
	}
</style>
