# Unmask Portal (hero mascot)

Rex, the mascot, sits in the hero. Move the mouse over him (or tap on a phone) and he burns open
in a ring of fire to show the real crew photo underneath. A click or tap opens the whole picture;
another click puts Rex back.

Plain JavaScript port of the 21st.dev "Unmask Portal" React component. No React, no build step.

## Files
- `unmask-portal.js`: the effect. Finds every `[data-unmask-portal]` on the page and starts it.
- `unmask-portal.css`: positions the canvas layers.

## Use it
```html
<link rel="stylesheet" href="components/unmask-portal/unmask-portal.css">

<div style="height:600px" data-unmask-portal
     data-mask="images/mascot-hero.jpg"
     data-reveal="images/crew-branded.jpg"
     data-alt="Describe the pictures for screen readers"
     data-glow="#FF6B35" data-effect="hellfire">
  <img class="up-fallback" src="images/mascot-hero.jpg" alt="">
</div>

<script src="components/unmask-portal/unmask-portal.js" defer></script>
```

## Settings (data attributes)
| Attribute | What it does | Default |
|---|---|---|
| `data-mask` | Top picture (gets cracked) | required |
| `data-reveal` | Picture underneath. Same framing works best | required |
| `data-effect` | `shatter`, `vortex`, `hellfire` or `portal` | `shatter` |
| `data-glow` | Color of cracks, fire edge, sparks | `#40ff99` |
| `data-background` | Color around the picture | `#030404` |
| `data-mask-title` / `data-reveal-title` | Captions printed bottom left | none |
| `data-title-color` / `data-title-color-end` | Caption gradient | white |
| `data-reveal-size` | Size of the hole, % of width | `33` |
| `data-click` | `false` turns off click-to-open | `true` |

Both pictures must be on the same site (or served with CORS). Without WebGL2 the plain top
picture just stays on screen. People with "reduce motion" turned on get a calmer version.
