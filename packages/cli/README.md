# my-ai-leaderboard

Publish your own AI model ranking (vibe tests such as an SVG pelican riding a bicycle) as a static site, judged blind, in the open `ranking/0.1` format.

```sh
npx create-my-ai-leaderboard my-ranking --template pelican
cd my-ranking && npm install
npx my-ai-leaderboard build
```

Commands: `create`, `import`, `record`, `judge`, `validate`, `build`, `remove-examples`, `lock`, `schema`. Every command takes `--json`, `--yes` / `--no-input` and (when it writes) `--dry-run`. Exit codes: `0` ok · `1` invalid ranking data · `2` usage error · `3` file/environment error · `4` refused.

Docs: https://github.com/manuelpaulo/my-ai-leaderboard#readme · License: Apache-2.0 · The pelican test is Simon Willison's.
