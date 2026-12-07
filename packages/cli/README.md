# my-ai-leaderboard

Publish your own AI model ranking as a website: the "vibe tests" people post (an SVG pelican riding a bicycle, a Three.js scene, a one-file game), judged **blind**, in an open format anyone can compare.

- **Your site, your data.** A static site you host for free (GitHub Pages is set up for you), plus a `ranking.json` in the open `ranking/0.1` format.
- **Judged blind.** Two results side by side, no names, random sides: ← A, ↓ tie, → B. Scores are Bradley-Terry estimates with 95% intervals.
- **Pictures, videos, games and posts.** SVG, PNG, MP4, playable links, posts on X / YouTube / Reddit (loaded only on click).
- **Share it.** Preview cards for links, picture cards per test and side-by-side MP4s (`social`).
- **Agent-friendly.** Every command works non-interactively (`--json`, `--yes`, `--dry-run`), with documented exit codes; each ranking ships an `AGENTS.md`.

## No install: start in your browser

Open the [starter template](https://github.com/manuelpaulo/my-ai-leaderboard-template), click **Use this template**, turn on GitHub Pages, and open a Codespace. Its README walks you through it.

## On your computer

```sh
npx create-my-ai-leaderboard my-ranking --template pelican   # or --template battle (two models)
cd my-ranking && npm install
npm run clear-examples   # remove the example data
npm run add              # results/<test>/<model>.<ext> become results
npm run judge            # blind comparison in your browser
npm run build            # the site in dist/
```

Commands: `create`, `import`, `record`, `judge`, `validate`, `build`, `remove-examples`, `lock`, `schema`, `models`, `social`. Exit codes: `0` ok · `1` invalid ranking data · `2` usage error · `3` file or environment error · `4` refused.

When it is ready, you can [list it on AI Ranking Aggregator](https://airankingaggregator.com/submit/) (optional) to put your models on shared scales with everyone else's.

Docs: https://github.com/manuelpaulo/my-ai-leaderboard#readme · License: Apache-2.0 · The pelican test is [Simon Willison's](https://simonwillison.net/tags/pelican-riding-a-bicycle/).
