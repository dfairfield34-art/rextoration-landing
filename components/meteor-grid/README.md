# Meteor Grid Background

A 3D background for the hero: a field of dark blocks lit from below, waves of light that lift the blocks, meteors that break on an invisible shield, and a light pulse wherever you click or tap. The camera leans toward the mouse.

Based on the 21st.dev "Meteor Grid Background" component. The original needs React and three.js. This site is plain HTML with strict security settings (no outside scripts), so this is a rewrite in plain JavaScript using the browser's own WebGL2. No libraries, nothing to install.

## Files

- `meteor-grid.js`: the scene. It starts itself on any element with `data-meteor-grid`.
- `meteor-grid.css`: sizing, the fade-in and the fallback glow.

## How to use it

```html
<link rel="stylesheet" href="components/meteor-grid/meteor-grid.css">

<section style="position: relative">
  <div data-meteor-grid data-glow="#E9452B"></div>
  <div style="position: relative">Your content</div>
</section>

<script src="components/meteor-grid/meteor-grid.js" defer></script>
```

The background fills its nearest positioned parent. Give the content on top `position: relative` so it sits above it. Clicks on links and buttons go to them, not to the pulse.

## Settings (all optional)

| Attribute | What it does | Default |
|---|---|---|
| `data-background` | Sky and fog color | `#060405` |
| `data-block-color` | Block color | `#2d2a2e` |
| `data-glow` | Light under the field | `#bb3414` |
| `data-scan` | Light waves and click pulse | `#fbac2d` |
| `data-meteor` | Meteors | `#ee2301` |
| `data-shard` | Meteor pieces | `#ff6a3d` |
| `data-field-height` | How tall the blocks roll | `1.1` |
| `data-waves` | Waves at once (1 or 2) | `2` |
| `data-wave-duration` | Seconds per wave | `8` |
| `data-meteors` | `false` turns meteors off | `true` |
| `data-meteor-interval` | Seconds between meteors | `3.6` |
| `data-click-pulse` | `false` turns the click pulse off | `true` |
| `data-parallax` | How far the camera follows the mouse (0 = still) | `0.8` |
| `data-bloom` | Glow strength (0 = off) | `0.5` |
| `data-vignette` | Dark corners, 0 to 1 | `0.45` |
| `data-rise-in` | `false` skips the opening rise | `true` |

## Good to know

- It only draws while it's on screen, so it doesn't slow the rest of the page.
- Phones get a smaller field (fewer blocks) to save battery.
- Visitors who turn on "reduce motion" get one still frame.
- Browsers without WebGL2 get a soft orange glow instead.
