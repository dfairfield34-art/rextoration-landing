# 3D Testimonials

Four tilted columns of review cards that scroll up and down. It started as the "3D testimonials" Marquee React component from 21st.dev and was rebuilt in plain CSS and JavaScript, because this site is plain HTML (no React, Tailwind, TypeScript or shadcn) and its security rules (CSP) block outside scripts.

**Try it:** open `demo.html` in this folder in a browser.

## Files

| File | What it does |
|---|---|
| `3d-testimonials.css` | All the styles, including the scroll animation |
| `3d-testimonials.js` | Copies the cards into the scrolling 3D columns and adds the Pause button |
| `demo.html` | Test page (has `noindex`, not linked from the site) |

Needs `../avatar/avatar.css` for the round letter avatars.

## Add it to a page (3 steps)

1. In `<head>`:
   ```html
   <link rel="stylesheet" href="components/avatar/avatar.css">
   <link rel="stylesheet" href="components/3d-testimonials/3d-testimonials.css">
   ```
2. Where you want it, a list of cards (copy one from `index.html`, search `t3d-card`):
   ```html
   <div class="t3d" data-t3d data-columns="4" data-repeat="3">
     <ul class="t3d-list">
       <li><article class="t3d-card"> ...one review... </article></li>
     </ul>
   </div>
   ```
   - `data-columns`: how many scrolling columns (default 4).
   - `data-repeat`: how many copies per column so the loop never shows a gap (default 3).
3. Before `</body>`:
   ```html
   <script src="components/3d-testimonials/3d-testimonials.js" defer></script>
   ```

To add a review: copy one `<li>…</li>` block in `index.html`, change the name, first letter, date and quote. Only use real reviews.

## Good to know

- Speed: change `--t3d-duration` in the CSS (default `40s`; bigger = slower).
- Stops on hover or with the Pause button (keyboard users can Tab to it).
- If JavaScript is off, or the visitor has "reduce motion" on, the cards show as a plain readable grid instead.
- Screen readers read the original list once; the scrolling copies are hidden from them.
- Edges fade with a CSS mask, so it works on any background.
