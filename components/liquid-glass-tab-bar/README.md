# Liquid Glass Tab Bar

A three-tab bar with a sliding "liquid glass" lens and a springy animation. It started as a React component from 21st.dev and was rebuilt in plain CSS and JavaScript, because this site is plain HTML (no React, Tailwind or shadcn) and its security rules (CSP) block outside scripts.

**Try it:** open `demo.html` in this folder in a browser (double-click it, or visit `/components/liquid-glass-tab-bar/demo.html` once the branch is live).

## Files

| File | What it does |
|---|---|
| `liquid-glass-tab-bar.css` | All the styles |
| `liquid-glass-tab-bar.js` | Builds the bar and runs the animation |
| `demo.html` | Test page (has `noindex`, not linked from the site) |

## Add it to a page (3 steps)

1. In the page's `<head>`, add:
   ```html
   <link rel="stylesheet" href="/components/liquid-glass-tab-bar/liquid-glass-tab-bar.css">
   ```
2. Where you want the bar, add an empty box. Give it a height, because the design scales to fit the box:
   ```html
   <div style="height:420px" data-liquid-glass-tab-bar data-labels="Home,Services,Contact" data-default-index="0"></div>
   ```
   - `data-labels`: the three tab names, separated by commas.
   - `data-default-index`: which tab starts selected (0 = first, 1 = second, 2 = third).
3. Just before `</body>`, add:
   ```html
   <script src="/components/liquid-glass-tab-bar/liquid-glass-tab-bar.js"></script>
   ```

## More options

| Attribute | What it does | Example |
|---|---|---|
| `data-icons` | Pick the icons. Choices: `home`, `chart`, `people`, `drop`, `phone` | `data-icons="home,drop,phone"` |
| `data-links` | What each tab does. `#top` scrolls up, `#some-id` scrolls to that section, `tel:` places a call (the lens springs back after) | `data-links="#top,#services-heading,tel:+14085284780"` |
| `data-compact` | Shows only the bar, no big grey backdrop. Use it for a bottom bar | `data-compact` |
| `class="lgt-theme-rex"` | Rextoration colors: navy glass, orange edge light, orange call icon | |

## Where it's used on the site

`index.html` shows it as a **phone-only bottom bar** (screens 768px wide or less): Home, Services, Call 24/7. On phones it replaces the floating "Call Now" button. On desktop nothing changes. To change it, search `index.html` for `mobile-tabbar`.

## React to a click (optional)

```html
<script>
  document.querySelector("[data-liquid-glass-tab-bar]").addEventListener("tabchange", function (e) {
    console.log("Tab picked:", e.detail.index, e.detail.label);
  });
</script>
```

Or start one from code: `LiquidGlassTabBar.mount(element, { labels: ["A","B","C"], defaultIndex: 1, onChange: function (i) {} })`.

## Good to know

- Exactly three tabs. The icons (house, chart, people) are built in.
- Without `data-compact` it brings its own big backdrop (grey, or navy with the Rextoration theme).
- People who turn on "reduce motion" on their device get an instant switch with no spring.
- The font is Inter, which the site already loads from Google Fonts (the site's CSP allows that).
