# Rex Forge hero

The top section of the Rextoration home page. It is a plain-JavaScript take on the 21st.dev "Forge" hero (built for a tool shop), rebuilt around restoration work.

## What it does

- **Forged logo splash** (desktop only): REXTORATION is struck letter by letter with sparks, then flies up into the page logo. It shows once per browser tab, any click or key skips it, and it never shows for people who turn on "reduce motion".
- **Window light**: a warm beam with drifting dust over the dark page. It leans a little toward the mouse.
- **"What happened?" picker**: Water, Fire & smoke, Flood, Mold, Sewage. Picking one rolls the headline to a line for that job, lifts the real job photos for the steps it needs, numbers them in order and dims the rest.
- **The plan dock** under the photos lists those steps. Pointing at a step lights up its photo, and the other way round.

No libraries, nothing to install. Works with the site's strict security settings (no outside scripts).

## Files

- `rex-forge.js`: everything that moves. Starts on any element with `data-rex-forge`.
- `rex-forge.css`: layout, the board, the dock, the splash.

## Changing the content

All the words live in `index.html`, in the hero section:

- The **tabs** are the `<button class="rf-tab">` lines.
- The **photos** are the `<figure class="rf-tile" data-step="...">` blocks. Each `data-step` name must match a step below.
- The **jobs and steps** are in the `<script type="application/json" class="rf-data">` block:
  - `steps`: step name → the label shown on the photo and in the dock.
  - `jobs`: one per tab (`id` must match the tab's `data-job`). `title` is the three headline lines (the last one is orange). `plan` is the dock's title. `steps` lists the photos to lift, in order.

Only use real Rextoration photos and real services on the board.

## Settings on the section

- `data-splash="off"` turns the splash off.
- `data-logo="header .logo"` is where the splash wordmark lands.
- `data-splash-sub="..."` is the small line under the splash wordmark.
