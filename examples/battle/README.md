# Old vs new

A battle between two AI models, test by test. Made with [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard).

> The template ships with **example data** (Model 1 vs Model 2, hand-drawn pictures, generated videos, made-up votes). The page shows an "Example data" badge until you replace it.

## Use it

```sh
npm install
npx my-ai-leaderboard remove-examples --yes        # drop the example data
# edit ranking.yaml: your two models (keep exactly two for a battle) and your tests
npx my-ai-leaderboard record --test fox-skateboard --contender old --file old-fox.png
npx my-ai-leaderboard record --test fox-skateboard --contender new --url https://x.com/you/status/123 --image new-fox.png
npx my-ai-leaderboard judge                        # blind, in your browser: ← A, ↓ tie, → B
npx my-ai-leaderboard build                        # site in dist/
```

Results can be SVG, PNG, JPEG, WebP, GIF, MP4 or WebM files, or links to your posts on X, YouTube or Reddit (the page loads them only when a visitor clicks). Links to LinkedIn, GitHub or shared chats need an image of the result (`--image`).

## Publish on GitHub Pages

1. Create a GitHub repository and push this folder.
2. In the repository: Settings → Pages → Source: **GitHub Actions**.
3. Every push to `main` validates, builds and publishes the site, with a preview picture for shared links.

The pelican test is [Simon Willison's](https://simonwillison.net/tags/pelican-riding-a-bicycle/). Data license: CC-BY-4.0 (see `ranking.yaml`).
