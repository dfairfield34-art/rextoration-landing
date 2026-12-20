# Avatar

Round avatar with a letter fallback, plus a small "reviews" pill with overlapping avatars. Plain CSS port of the shadcn / Radix Avatar from 21st.dev (no React or npm packages).

**Try it:** open `demo.html` in this folder.

```html
<link rel="stylesheet" href="components/avatar/avatar.css">

<span class="rx-avatar"><span class="rx-avatar-fallback">A</span></span>          <!-- orange letter -->
<span class="rx-avatar is-blue"><span class="rx-avatar-fallback">A</span></span>  <!-- also is-green, is-navy -->
<span class="rx-avatar"><img src="images/photo.jpg" alt="Name"></span>           <!-- photo -->
```

Pill (used in the Reviews section): see `index.html`, search `rx-avatar-pill`.

We use letters, not faces: there are no customer photos, and stock faces next to real reviews would look fake. The demo's "Trusted by 60K+" line was replaced by the real "7 reviews on Yelp".
