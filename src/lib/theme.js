// Single source of truth for the page background colour, shared by TopBar
// and Nav so both can take it as a literal prop (see their comments) instead
// of each independently reading `var(--bg)` from app.css. Keep this in sync
// with the --bg value in app.css.
export const bg = '#4e6d4f';
