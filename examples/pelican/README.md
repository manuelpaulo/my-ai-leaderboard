# My AI tests

My own ranking of AI models, judged blind. Made with [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard).

> The template ships with **example data** (Model A–F, hand-drawn pelicans, made-up votes). The page shows an "Example data" badge until you replace it.

## Use it

```sh
npm install
npx my-ai-leaderboard remove-examples --yes                    # drop the example data
npx my-ai-leaderboard import ./my-pelicans --add-contenders --interface chat-app
npx my-ai-leaderboard judge                                    # judge blind in your browser: ← A, ↓ tie, → B
npx my-ai-leaderboard build                                    # site in dist/
```

`./my-pelicans` holds one file per model: `fable.svg`, `sol.svg`… Then edit `ranking.yaml` (real model ids, names, your account) and `methodology.md`.

## Publish on GitHub Pages

1. Create a GitHub repository and push this folder.
2. In the repository: Settings → Pages → Source: **GitHub Actions**.
3. Every push to `main` validates, builds and publishes the site.

The pelican test is [Simon Willison's](https://simonwillison.net/tags/pelican-riding-a-bicycle/). Data license: CC-BY-4.0 (see `ranking.yaml`).
