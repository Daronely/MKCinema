# Design tokens

MKCinema's look is built from one set of named values. New screens use these names only, so a theme, a text size or
the Lighter mode reaches every new screen without extra CSS.

They live in two parts of the design-system block in `app/index.html` (`src/app/css/mkc-ds-css-design-system-one.css`):
the first part (type scale, weights, corners, surfaces, layers, focus colour) and the token layer added in 3.3.0.

## Rule for new CSS

Start a new CSS file with `/* tokens-only: what this file styles */`. `node tools/token-check.mjs` then fails on any raw
colour, font size, duration or corner in it. Older files are the current look and are left alone; they retire screen
by screen as new screens replace them.

## Colour

| Token | What it is |
|---|---|
| `--ground`, `--ground-rgb` | The page itself, in each look's own black |
| `--surface-0` … `--surface-3` | Raised areas, from flush to most raised |
| `--text`, `--text-muted`, `--text-faint` | Words, from main to quietest |
| `--accent`, `--accent-soft` | The theme's own highlight (platinum in Noir) |
| `--brand`, `--brand-rgb`, `--brand-deep`, `--on-brand` | MKCinema gold, a deeper gold for pressed states and the colour of words on gold. The Anime look keeps its pink |
| `--brand-user` | The colour the viewer picked for the player, or gold |
| `--border`, `--border-soft`, `--border-strong` | Hairlines |
| `--success`, `--danger` | Good and bad states |
| `--scrim-strong`, `--scrim`, `--scrim-soft` | Fades that sit over pictures, in the page's own colour so they suit every look |

Write a see-through colour from a token's `-rgb` form: `rgba(var(--brand-rgb), .3)`.

## Type

`--fs-micro` (10) to `--fs-h1` (32) is the 12-step UI scale; always write `calc(var(--fs-…) * var(--ts,1))` so the
Text size setting reaches it. `--fs-display-s/m/l` (40, 56, 76) are for big headings. Line heights: `--lh-tight`,
`--lh-snug`, `--lh-body`. Weights: `--fw-regular` to `--fw-bold`. Fonts: `--f-body`, `--f-display`, `--f-serif`,
`--f-mono` (the Font setting changes them). Uppercase labels use `--tracking-label`.

## Space, corners, depth

Spacing is a 4 px scale: `--sp-1` (4) … `--sp-9` (96). `--edge` is the page's side margin and grows with the screen
(16 phone, 24 tablet, 48 computer and TV). Corners: `--r-xs`, `--r-s`, `--r-m`, `--r-l`, `--r-pill` (the Corners setting
scales them). Depth: `--shadow-1` … `--shadow-3`. Layers: `--z-raised` … `--z-toast`.

## Motion

Animate only `transform` and `opacity`. Durations: `--dur-focus`, `--dur-quick`, `--dur-base`, `--dur-page`,
`--dur-swap`; curves: `--ease`, `--ease-out`. TVs move focus instantly, and Lighter mode and Reduce motion set every
duration to 0, so CSS that uses these names needs no extra rules for them.

## Focus

One ring for everything: `--focus-ring` (colour), `--focus-width`, `--focus-gap`, `--focus-halo`, and `--focus-scale`
for posters. TVs get a thicker ring and a small lift.
