# Old vs new

A battle between two AI models, test by test. Made with [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard).

> This starts with **example data** (Model 1 vs Model 2, hand-drawn pictures, generated videos, made-up votes). The page shows an "Example data" badge until you replace it with your own results.

## Your first battle, in the browser (no install)

Everything happens on github.com. You need a free GitHub account, and nothing else.

**1. Turn the website on (once).** In this repository, open **Settings → Pages**. Under "Build and deployment", set **Source** to **GitHub Actions**. From now on, every change you save publishes your site at `https://<your-username>.github.io/<this-repository>/` about a minute later. You can follow each update in the **Actions** tab (green tick = online).

**2. Open your workspace.** Click the green **Code** button → **Codespaces** tab → **Create codespace on main**. An editor opens in your browser with everything already installed (a minute the first time). Free accounts get 60 hours a month; close the tab when you're done.

**3. Make it yours.** In the terminal at the bottom, type `npm run clear-examples` and press Enter. Then open `ranking.yaml` (left panel): change the `title`, put your account under `author`, and list your tests under `tests` (each one with an `id`, a `title` and its prompt in `prompts/`; the pelican test is ready to use).

**4. Add your results.** For each test, make a folder in `results/` named after the test's `id` (`results/pelican-bicycle` is there already) and drag in one file per model, named after the model: `old.svg` and `new.svg`. Then type:

```sh
npm run add
```

Keep exactly **two** models for a battle. Open `ranking.yaml` and set their real `model` ids (for example `anthropic/claude-fable-5-2`).

**5. Judge.** Type `npm run judge` and press Enter to confirm your name: a new tab shows the two results side by side with no names. Pick the better one with the buttons or the keys ← (A), ↓ (tie), → (B). Already know which is which? `npx my-ai-leaderboard judge --open` shows the names; those votes are labelled "not blind" on the page.

**6. Publish.** Type `npm run save`. Your site updates about a minute later.

**Share it:** `npx my-ai-leaderboard social` makes a picture per test and, for videos, a side-by-side MP4, ready to post (in `social/`).

## On your own computer

With [Node.js](https://nodejs.org) 20 or newer and Git:

```sh
npm install
npm run clear-examples
npm run add          # imports results/<test>/<model>.<ext>
npm run judge        # blind, in your browser: ← A, ↓ tie, → B
npm run build        # the site in dist/
npm run save         # commit and push: GitHub Pages publishes it
```

Posts on X, YouTube or Reddit work as results too: `npx my-ai-leaderboard record --test fox-skateboard --contender new --url https://x.com/you/status/123 --image new-fox.png` (the page loads them only when a visitor clicks).

## What the words mean

- **GitHub Pages**: free website hosting from GitHub, at `<you>.github.io/<repository>`.
- **GitHub Actions**: jobs GitHub runs on every change. Here one checks your data, builds the site and hands it to GitHub Pages (`.github/workflows/pages.yml`).
- **Codespaces**: a ready-to-use editor and terminal in your browser.

Videos must be under 100 MB; big ones are better posted on YouTube or X and added as links.

The pelican test is [Simon Willison's](https://simonwillison.net/tags/pelican-riding-a-bicycle/). Data license: CC-BY-4.0 (see `ranking.yaml`). The starter files (scripts, workflow, page) come from [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard) under Apache-2.0.
