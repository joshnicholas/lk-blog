<script>
    import { onMount } from 'svelte'

    export let upDown = 'down'
    // A literal colour, not `var(--bg)` — the 'down' case is a `position:
    // fixed` bar that paints before app.css's bundled stylesheet is
    // guaranteed to have loaded, so a custom-property reference here used to
    // briefly resolve to nothing and show the page's default background
    // through. Callers should pass the actual colour (see $lib/theme.js).
    export let background = '#4e6d4f'

    // No margin-top on the 'down' (sticky bottom bar) case: the bar sits in
    // a fixed, solid-background wrapper now, and that margin used to leave
    // a gap above the border line where the page background showed through
    // instead of the bar. The border line should be the top edge of the bar.
    //
    // Both reactive (`$:`), not plain `let` — this component lives in the
    // root layout and is only ever created once per full page load, then
    // reused across every client-side navigation. A plain `let` would freeze
    // these at whatever `background`/`upDown` was passed in on that first
    // mount, so the bar would keep showing the first page's colour until a
    // hard refresh re-created it.
    $: csso = upDown.toLowerCase() == 'down' ? 'border-top: 2px solid;padding-top:0.5rem;' : 'border-bottom: 2px solid;margin-bottom:1.25rem;padding-bottom:0.5rem;'
    // iOS Safari's address/toolbar chrome collapses after the page first
    // paints, which grows the visual viewport — during that resize a strip
    // below this bar's actual box can briefly show the page's own background
    // instead of the bar before `fixed` positioning catches up, reading as a
    // flash of the page "underneath" the nav. The `::after` below (see
    // <style>) paints this bar's colour into a block that starts exactly at
    // its bottom edge and extends well past it, so that strip is already
    // covered the instant the real viewport grows into it. (A box-shadow
    // offset was tried first, but an offset shadow is a *duplicate* of the
    // box shifted down, not a continuous fill — it left an uncovered gap
    // right at the edge where the flash actually happens.)
    $: wrapStyle = upDown.toLowerCase() == 'down' ? `background:${background};` : ''

    // Belt-and-braces alongside the `::after` bleed above: the bleed only
    // helps if the browser repaints this bar into its new bounds the
    // instant the toolbar-collapse resize happens. If that repaint itself
    // lags a frame (the actual mechanism some reports of this flash come
    // down to), force one by nudging a layer-promoting style property on
    // every `visualViewport` resize — reading `offsetHeight` in between
    // forces the browser to apply it synchronously rather than batching it
    // past the frame we're trying to catch.
    let navEl
    onMount(() => {
        if (!window.visualViewport) return
        const repaint = () => {
            if (!navEl) return
            navEl.style.transform = 'translateZ(0)'
            void navEl.offsetHeight
            navEl.style.transform = ''
        }
        window.visualViewport.addEventListener('resize', repaint)
        return () => window.visualViewport.removeEventListener('resize', repaint)
    })
</script>

<div class='nav-wrap' class:sticky={upDown.toLowerCase() == 'down'} style={wrapStyle} bind:this={navEl}>
<div id='navblock' class='navblock' style={csso}>
    <ul id='navynav' class='navlinks'>
        <li>
            <a rel="me" href='https://joshnicholas.com/'>scribbles</a>
        </li >
        <!-- Superseded: links now live on the same page as the blog (see
             src/routes/+page.svelte), so this no longer points anywhere new.
        <li>
            <a href='https://links.joshnicholas.com/'>links</a>
        </li >
        -->
        <li>
            <a href='/'>blog</a>
        </li >
        <!-- <li>
            <a href='/tinkering'>tinkering</a>
        </li > -->
        <li>
            <a href='https://joshnicholas.com/journalism'>journalism</a>
        </li >
        <li>
            <a rel="me" href='https://joshnicholas.com/about'>about</a>
        </li >
        <!-- <li>
            <a href='https://links.joshnicholas.com/rss'>links rss</a>
        </li >
        <li>
            <a href='/feed.xml'>blog rss</a>
        </li > -->
        <!-- <li>
            <a href='https://www.theguardian.com/profile/josh-nicholas' target='_blank' rel="me">guardian⤴</a>
        </li> -->
        <!-- <li>
            <a href='https://www.instagram.com/joshcnicholas' target='_blank' rel="me">insta⤴</a>
        </li> -->
    </ul>
</div>
</div>

<style>
    .nav-wrap {
        text-align: center;
    }

    .nav-wrap.sticky {
        /* Pinned to the bottom of the viewport. `position: sticky` only has
           room to stick within its containing block (the wrapper in
           +layout.svelte), which is no taller than the nav itself — so it
           never actually moves and just sits at the end of the document
           flow. `fixed` pins it to the viewport regardless of document
           height; +layout.svelte reserves matching space at the bottom of
           the content so the bar never overlaps it. */
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 30;
        padding-bottom: 0.5rem;
    }

    /* See the `wrapStyle` comment above — bleeds this bar's own background
       colour below the viewport's bottom edge, to pre-cover the strip iOS
       Safari's toolbar-collapse resize briefly reveals. `background:
       inherit` forces inheritance of a property (`background`) that isn't
       inherited by default, picking up `.nav-wrap`'s inline colour.
       `position: fixed` (anchored to the viewport, via `bottom` instead of
       `top: 100%`) rather than `absolute` — the site repo's equivalent nav
       uses `position: sticky` rather than `fixed`, and there an
       absolutely-positioned descendant still counted toward its scrolling
       ancestor's scrollable overflow even though it didn't affect
       normal-flow sizing, adding 200px of extra scroll room on short pages
       and letting the sticky nav scroll away from the bottom once the page
       scrolled into that invisible overflow. `fixed` is excluded from that
       calculation entirely, so it can't do that — kept the same here too,
       since this bar is `position: fixed` already, for consistency and to
       not rely on that distinction holding. */
    .nav-wrap.sticky::after {
        content: '';
        position: fixed;
        left: 0;
        right: 0;
        bottom: -200px;
        height: 200px;
        background: inherit;
        pointer-events: none;
    }

    .navblock {
        display: inline-block;
    }

    .navlinks {
        display: flex;
        justify-content: center;
        flex-wrap: wrap;
        gap: 1.1rem;
        list-style: none;
        padding: 0;
        margin: 0;
        /* Matches the site repo's nav exactly, so the bar reads identically
           when moving between joshnicholas.com and this site. */
        font-size: var(--bar-font-size);
    }

    /* app.css sets `a { font-weight: 700 }` globally, which wins over the
       inherited weight from .navlinks since it targets the <a> directly —
       so the weight has to be set on the links themselves. */
    .navlinks a {
        font-weight: 600;
        color: var(--accent-color) !important;
        text-decoration: none !important;
    }
</style>