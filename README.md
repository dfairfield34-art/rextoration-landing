# Rextoration landing site

Static site for Rextoration (24/7 fire, water, smoke and flood restoration), served by GitHub Pages from the `main` branch.

| Page | File | Phone shown |
|---|---|---|
| Main (Bay Area + Central Valley) | `index.html` | Bay Area 408-528-4780, Central Valley 209-542-6261 |
| Mother Lode / Sonora | `sonora/index.html` | 209-542-6261 |
| Form thank-you | `thanks.html` | 408-528-4780 |
| Not found | `404.html` | 408-528-4780 |

## Change a phone number (one line)

All phone numbers live in **`site.config.json`**.

1. Open `site.config.json` and change the number, for example `"bayArea": "408-528-4780"`.
2. In this folder, run:
   ```bash
   node scripts/sync-phones.mjs
   ```
   It rewrites every spelling of the old number on every page (`408.528.4780`, `tel:+14085284780`, the Google structured data, and so on).
3. Commit and push. GitHub Pages republishes in a minute or two.

A GitHub check (`Phone number check`) runs on every pull request and fails if a page shows a number that is not in `site.config.json`, or if the config was changed without running the script.

Needs Node.js 18 or newer (`node -v` to check).

## Preview locally

```bash
python3 -m http.server 8000
```
Then open http://localhost:8000.

## Change the web address (when the new domain is picked)

The old domain, `rextoration.info`, expired and is not being renewed. Until a new one is picked, the site lives at `https://dfairfield34-art.github.io/rextoration-landing/`, and every page says so to Google and social media.

1. Buy the domain and point its DNS at GitHub Pages ([GitHub's steps](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)).
2. In `site.config.json`, change `siteUrl` to the new address. Start with `https://` and end with `/`.
3. Run `node scripts/sync-phones.mjs`, then commit and push.
4. In the repo's Settings, open Pages and enter the domain under "Custom domain".

`robots.txt` only counts at the top of a domain, so Google ignores it until step 4 is done. That is fine; nothing depends on it.

## Quote form

Both forms use `components/quote-form/quote-form.js` and send through FormSubmit. FormSubmit replies "OK" even when it did not deliver, so the script checks the real result and shows the phone number if the message failed. The first time a form is used from a new web address, FormSubmit may email the owner an "Activate Form" link. **Nothing is delivered until that link is clicked**, so send one test after every address change.

## Wording rules

- Response time: "24/7 response, on call anywhere in California". No minutes promised.
- California requires contractors to show their license number in advertising. It is in both page footers: CA Lic. #1139453.
- Reviews are real Yelp reviews only.
