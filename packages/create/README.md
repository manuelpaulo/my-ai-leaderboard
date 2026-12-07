# create-my-ai-leaderboard

Create your own AI model ranking, judged blind, as a static site:

```sh
npx create-my-ai-leaderboard my-ranking --template pelican   # several models
npx create-my-ai-leaderboard my-ranking --template battle    # two models, test by test
```

The new folder has example data (labelled as such) so you can see the page at once, a GitHub Pages workflow, a Codespaces setup and plain scripts: `npm run clear-examples`, `add`, `judge`, `build`, `save`. Options: `--title`, `--author-x`, `--author-github`, `--json`, `--dry-run`.

Prefer not to install anything? Use the [starter template](https://github.com/manuelpaulo/my-ai-leaderboard-template) on GitHub. Docs: [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard).
