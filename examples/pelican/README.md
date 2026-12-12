# My AI tests

My own ranking of AI models, judged blind. Made with [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard).

> This starts with **example data** (Model A–F, hand-drawn pelicans, made-up votes). The page shows an "Example data" badge until you replace it with your own results.

## Your first ranking, in the browser (no install)

Everything happens on github.com. You need a free GitHub account, and nothing else.

**1. Turn the website on (once).** In this repository, open **Settings → Pages**. Under "Build and deployment", set **Source** to **GitHub Actions**. That's it: from now on, every change you save publishes your site at `https://<your-username>.github.io/<this-repository>/` about a minute later. You can follow each update in the **Actions** tab (green tick = online).

**2. Open your workspace.** Click the green **Code** button → **Codespaces** tab → **Create codespace on main**. An editor opens in your browser with everything already installed (it takes a minute the first time). Free accounts get 60 hours a month; close the tab when you're done.

**3. Make it yours.** In the editor:

- In the terminal at the bottom, type `npm run clear-examples` and press Enter to remove the example data.
- Open `ranking.yaml` (left panel): change the `title`, and under `author` put your X, GitHub or Bluesky account.

**4. Add your results.** Ask each AI model the same prompt ("Generate an SVG of a pelican riding a bicycle"), save what each one made, and drag the files into the `results/pelican-bicycle` folder in the left panel. Name each file after the model: `fable.svg`, `sol.png`, `luna.svg`… Then type:

```sh
npm run add
```

Each file becomes a result, and each new name a model in `ranking.yaml`. Open it and set each model's real `model` id (for example `anthropic/claude-fable-5-2`) so other rankings can match it.

**5. Judge blind.** Type:

```sh
npm run judge
```

Press Enter to confirm your name, and a new tab opens with two results side by side and no names. Pick the better one with the buttons or the keys ← (A), ↓ (tie), → (B). Each vote is saved as you go; the names are shown at the end.

**6. Publish.** Type:

```sh
npm run save
```

Your changes are saved to GitHub and your site updates about a minute later. Repeat steps 4 to 6 whenever you test a new model.

> Prefer not to use the terminal? You can also upload files on github.com (**Add file → Upload files**) and edit `ranking.yaml` there (the pencil icon). Adding results (`npm run add`) and judging (`npm run judge`) still need step 2 or your own computer.

## On your own computer

With [Node.js](https://nodejs.org) 20 or newer and Git:

```sh
npm install
npm run clear-examples
npm run add          # imports results/<test>/<model>.<ext>
npm run judge        # blind comparison in your browser: ← A, ↓ tie, → B
npm run build        # the site in dist/ (open dist/index.html)
npm run save         # commit and push: GitHub Pages publishes it
```

More: `npx my-ai-leaderboard --help`, and `AGENTS.md` for AI coding agents.

## What the words mean

- **GitHub Pages**: free website hosting from GitHub. It publishes the files of a repository at `<you>.github.io/<repository>`.
- **GitHub Actions**: small jobs GitHub runs for you on every change. Here one job checks your data, builds the site and hands it to GitHub Pages (`.github/workflows/pages.yml`).
- **Codespaces**: a ready-to-use editor and terminal in your browser, running on GitHub's computers.

## Results you can add

Pictures (SVG, PNG, JPEG, WebP, GIF) and videos (MP4, WebM, under 100 MB). Big videos make the repository heavy: post them on YouTube or X and add the link instead (`npx my-ai-leaderboard record --help`). Games people can play at their own address work too, with a screenshot (`--playable`).

The pelican test is [Simon Willison's](https://simonwillison.net/tags/pelican-riding-a-bicycle/). Data license: CC-BY-4.0 (see `ranking.yaml`). The starter files (scripts, workflow, page) come from [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard) under Apache-2.0.
