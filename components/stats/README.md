# Stats

A five-card "by the numbers" grid. It started as the "stats-06" React component from 21st.dev and was rebuilt in plain CSS (no JavaScript), because this site is plain HTML with no React, Tailwind or shadcn.

**Try it:** open `demo.html` in this folder.

## Files

| File | What it does |
|---|---|
| `stats.css` | All the styles |
| `demo.html` | Test page (`noindex`, not linked from the site) |

## Use it

1. In `<head>`: `<link rel="stylesheet" href="components/stats/stats.css">`
2. Copy the `rx-stats` section from `index.html` (search `stats-heading`).

Each card is a `div class="rx-stat is-COLOR"`. Colors: `is-blue`, `is-green`, `is-orange`, `is-gold`, `is-red`. Add `is-tall` to one card to make it span two rows on desktop (it holds the truck photo).

## Changes from the 21st.dev version

- The demo numbers ("70% faster", "120K+ users") are gone. Every number here is already stated on the site: family owned since 2012, IICRC certified, 24/7 on call anywhere in California, 4.4 Yelp rating from 7 reviews, works with all home insurance carriers. **Only add numbers Rex can back up.**
- The Freepik illustration was replaced with Rex's own truck photo (Freepik art needs a credit line).
- Icons are hand-copied Lucide SVGs (free, ISC license), so no npm package is needed.
