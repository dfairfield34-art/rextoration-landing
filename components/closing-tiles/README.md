# Closing Tiles (photo sphere + call button)

The last section before the footer: Rextoration job photos float on the inside of a slowly turning
sphere around a big orange "Call 24/7" button. Drag to spin it, tap a photo to see it large
(tap again or press Escape to close). Hovering the button speeds up the spin and lights it up.

Plain JavaScript port of the 21st.dev "closing-tiles-sphere" component (MIT, © Andrii Boichuk,
notice kept in the file). No React, no build step.

## Files
- `closing-tiles.js`: finds every `[data-closing-tiles]` section and starts it.
- `closing-tiles.css`: the section, tiles, button and photo viewer styles.

## Change the photos
Edit the `<template class="ct-tiles">` list in `index.html`. Each `<img>` is one photo; its `alt`
text is the caption shown when someone taps it. Only use real Rextoration photos.

## Settings (data attributes on the section)
| Attribute | What it does | Default |
|---|---|---|
| `data-speed` | Spin speed | `1.3` |
| `data-boost` | Spin speed multiplier while the button is hovered | `2.5` |
| `data-rows` | Rows of photos (more rows, smaller photos) | `10` |
| `data-fov` | Camera angle in degrees | `47` |
| `data-fill` | How much of each cell a photo fills (0.4 to 0.9) | `0.9` |

The button is a normal link (`tel:` number), so it works even if the script fails. The sphere
only animates while it is on screen, and stays still for people with "reduce motion" on.
