# my-ai-leaderboard

**Publish your own AI model ranking or old-vs-new battle (SVG pelicans, images, videos, games people can play, posts on X and YouTube), judged blind, as a static site in an open format.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/page-dark.png">
  <img alt="A ranking page: leaderboard with intervals, the winning pelican highlighted, a gallery of pelicans on bicycles" src="docs/img/page-light.png">
</picture>

Everyone posts "vibe tests" on X: a pelican riding a bicycle, a cozy 3D scene, a little game. They are fun, but each one uses its own prompt, its own scale and its own taste, so they can't be compared. my-ai-leaderboard turns your tests into **data** (attempts, artifacts with hashes, blind pairwise votes) and builds a fast page from it. Your ranking lives in your own GitHub repository.

## In plain words

**The problem.** Everyone tests AI models their own way — a drawing, a game,
a funny prompt — and posts the result. But each test uses a different prompt
and a different taste, so nobody can compare the results or tell which model
is actually better.

**Why it matters.** Without a fair comparison, you choose models by hype.
And your tests disappear into a social feed instead of becoming something
others can check, repeat and build on.

**What this repo does.** It turns your tests into a ranking you publish as
your own website, for free. Results are judged blind — two at a time, no
model names, you pick the better one — so the ranking reflects quality, not
brand. Everything lives in your own GitHub repository, in an open format
anyone can read.

**Who it is for.** Anyone who tests AI models and wants to show the results
properly: hobbyists, reviewers and teams comparing models before choosing
one. You do not need to install anything to start; there is a beginner path
that runs entirely in the browser.

## Get started

Pick the path that fits you. Both end with the same thing: your ranking online, for free, at `https://<your-username>.github.io/<repository>/`.

### Beginner: everything in the browser, nothing to install

You only need a free [GitHub](https://github.com/signup) account.

1. **Copy the starter.** Open [**my-ai-leaderboard-template**](https://github.com/manuelpaulo/my-ai-leaderboard-template) and click **Use this template → Create a new repository**. Give it a name (`my-ai-tests`), keep it **Public**, and click **Create repository**. You now have your own copy, with example data to replace.
2. **Turn the website on (once).** In your new repository: **Settings → Pages**, then set **Source** to **GitHub Actions**. Every change you save from now on is published about a minute later. The **Actions** tab shows each update (green tick = online).
3. **Open your workspace.** Click the green **Code** button → **Codespaces** → **Create codespace on main**. A code editor opens in your browser with everything installed.
4. **Follow the steps in your copy's README**: clear the examples (`npm run clear-examples`), drag your results into `results/pelican-bicycle/` (one file per model, named after it: `fable.svg`), then:

```sh
npm run add      # your files become results
npm run judge    # vote blind: two results, no names, pick the better one
npm run save     # publish: your site updates a minute later
```

<details>
<summary>What are GitHub Pages, GitHub Actions and Codespaces?</summary>

- **GitHub Pages** is free website hosting from GitHub. It serves a repository's site at `<you>.github.io/<repository>`.
- **GitHub Actions** runs small jobs for you each time you save a change. The starter includes one (`.github/workflows/pages.yml`) that checks your data, builds the site and hands it to GitHub Pages, so you never build anything by hand.
- **Codespaces** is an editor and a terminal in your browser, running on GitHub's computers, already set up for your ranking. Free accounts get 60 hours a month.
- Why **Public**? GitHub Pages is free for public repositories. Your data is meant to be read anyway: that is what makes it comparable.

</details>

### Pro: on your own computer

You need Node.js 20 or newer and Git.

```sh
npx create-my-ai-leaderboard my-ranking --template pelican     # or --template battle
cd my-ranking
npm install
npm run clear-examples
npm run add          # imports results/<test>/<model>.<ext>
npm run judge        # blind comparison in your browser: ← A, ↓ tie, → B
npm run build        # site in dist/, open dist/index.html
```

Push it to a GitHub repository, set **Settings → Pages → Source: GitHub Actions** once, and every push publishes it. The full CLI is `npx my-ai-leaderboard --help`: `record` for one result at a time (files, posts on X or YouTube, playable games), `validate --json`, `social`, and more. Everything works non-interactively (`--yes`, `--json`), and each ranking ships an `AGENTS.md` for AI coding agents.

1. **Create** the ranking from a template.
2. **Import** your results: one file per model (`fable.svg`, `sol.png`, `luna.mp4`…), in `results/<test>/` or any folder with `--test`. Each becomes an attempt in `runs/<test>/<contender>/<n>/` with a `run.json` (status, SHA-256 of the artifact, time, cost). An optional `fable.json` next to it adds time, cost or a link to the conversation; a `.json` without a file records a failure.
3. **Judge blind:** two pictures with no names, random sides, about 10% of the pairs come back with the sides swapped. Keys ← A, ↓ tie, → B. Every vote goes to `judgments.jsonl`; names are revealed at the end.
4. **Validate and build:** `validate` checks everything against the `ranking/0.1` schema and explains how to fix each error; `build` fails on invalid data.
5. **Publish:** the included workflow builds and deploys to GitHub Pages, with an `og.png` preview picture for links shared on X, Bluesky or Slack.

### Free hosting

A ranking is a plain static site (the `dist/` folder), so it runs on any free static host. **GitHub Pages is the recommended one:** the starter is already set up for it, and an aggregator can confirm the ranking is yours when it lives at `<your-github>.github.io`.

| Host | How | Good to know |
| --- | --- | --- |
| **GitHub Pages** (recommended) | Settings → Pages → Source: GitHub Actions | Free for public repositories. Nothing else to set up |
| Cloudflare Pages | Connect the repository; build command `npm install && npx my-ai-leaderboard build`, output folder `dist` | Files over 25 MB are refused: long videos won't fit |
| Netlify | Same build settings, or drag and drop the `dist/` folder on app.netlify.com | 100 GB of traffic a month on the free plan |
| Vercel | Same build settings | The free plan is for non-commercial use |

**Videos:** files must be under 100 MB (GitHub refuses bigger files, and the CLI does too), and many videos make a repository heavy. For long recordings, post the video on YouTube or X and add the link as the result: the page shows a preview and loads the post only when a visitor clicks.

### What a result can be

| Result | How | On the page |
| --- | --- | --- |
| SVG, PNG, JPEG, WebP, GIF | `--file pelican.svg` | `<img>` (SVG never inline) |
| MP4, WebM (under 100 MB) | `--file clip.mp4 [--image poster.jpg]` | Video; in comparisons both videos start together |
| Post on X, YouTube, Reddit | `--url https://x.com/…/status/…` | Preview + "▶ Show the post": nothing loads from the platform before the click |
| Post on LinkedIn, GitHub, a shared chat | `--url … --image result.png` | The image, plus a link to the post |
| A game or app people can try, at its own URL | `--url https://you.github.io/snake/ --playable --image shot.png` | The image and a "▶ Play" button that opens it in a new tab; never embedded |

Links are never in the blind comparator (a post shows who made it). Keep the original file when you have it: a post can be edited or deleted.

**Playable results.** If a model wrote a game or an app, publish it where people can open it (GitHub Pages, itch.io, CodePen…) and record the URL with `--playable` and a screenshot. Your page shows the screenshot with a "▶ Play" button; the game always runs on its own site, in a new tab, never inside your ranking. In a folder import, add `"playable": true` to the sidecar JSON next to the screenshot.

### Battles: old vs new

Many tests compare just two models, often a new version against the previous one. With exactly two contenders the page becomes a **battle**: the score in tests won, each test side by side with its winner, an interval for the share of tests won and a warning when the lead could be chance. Start from `npx create-my-ai-leaderboard my-battle --template battle`. `social` makes a picture per test and, when both results are videos, an MP4 with the two side by side, ready to post. Votes can be blind (`judge`) or, when you already know which is which, with names visible (`judge --open`, saved as not blind and labelled on the page).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/compare-dark.png">
  <img alt="The blind comparator: pelican A and pelican B side by side, buttons A is better, Tie, B is better" src="docs/img/compare-light.png">
</picture>

## Join the scale and the community

Your ranking stands on its own: a static site, your repository, your data. When you want, it can also join others. Every build writes a `ranking.json` in the open `ranking/0.1` format, and any aggregator can read it.

[AI Ranking Aggregator](https://airankingaggregator.com) is the first one:

- **One scale per test.** Rankings that use the same registry test (same prompt, same version) are put on one shared scale, with intervals. Only blind votes count; groups of models never compared with each other are shown apart, never guessed.
- **Community votes on rankings, not on models.** Visitors sign in with GitHub and vote ▲/▼ on the rankings worth a visit, which feeds **Trending** and **Top**. Votes never change a model's place on a scale.
- **Play and Watch.** Playable results and videos from every ranking get their own sections, so tests with real effort behind them get seen.

Joining is opt-in: when your ranking has your own results, [submit it](https://airankingaggregator.com/submit/) (sign in with GitHub, paste your site's address). Nothing in your ranking depends on the aggregator: you can leave at any time, or be read by any other aggregator that speaks `ranking/0.1`.

## How the ranking is computed

```mermaid
flowchart LR
  A[Attempts<br>runs/*/run.json] --> C[Blind pairs<br>judgments.jsonl]
  A -- failure --> D[Loses to every<br>valid attempt]
  C --> E[Bradley-Terry<br>+ bootstrap intervals]
  D --> E
  E --> F[Leaderboard sorted by<br>the lower end of the interval]
```

- **Failures are results.** `failed`, `refused`, `timeout`, `invalid` and `truncated` attempts lose to every valid attempt instead of disappearing.
- **Declared, not hidden.** Every test states `attempts` and `selection` (`first`, `best_of_n`, `author_pick`), and the page shows it. `methodology.md` is required and always on the page.
- **No number without uncertainty.** Strength is a Bradley-Terry estimate (ties count half, weak prior), shown as the expected win rate against the others with a 95% bootstrap interval. The order uses the lower end of the interval.
- **Honest evidence levels.** N0 Declared · N1 Documented (link to the conversation) · N2 Reproducible (API run with raw responses) · N3 Verified (public CI with attestation; not available yet). Importing files gives N0, or N1 with a `transcript_url`.

## For agents

Every command works without prompts: `--yes` / `--no-input`, `--json` output, `--dry-run` for writes, stable exit codes. `validate --json` returns errors with the field path, the rule and a concrete fix. Each ranking ships an `AGENTS.md` (and a short `CLAUDE.md`) with the exact commands. An agent records `interface: agent:<name>@<version>` only for files it produced, never raises the evidence level, and never writes `human:` votes: `judge` refuses to run without a person at the keyboard.

| Command | Does |
| --- | --- |
| `create <dir> --template pelican\|battle` | New ranking folder (leaderboard or two-model battle) |
| `import <folder> [--test …] [--add-contenders --interface …]` | One result per contender → attempts (idempotent) |
| `record --test … --contender … [--file x.png \| --url https://… [--playable] \| --status failed] [--image …]` | One attempt (`--playable`: a game or app at its own URL) |
| `judge [--judge human:x/@you] [--test …] [--open]` | Local comparator, blind by default (people only) |
| `validate [dir] [--json]` | Check everything |
| `build [dir] [--out dist] [--site-url …] [--no-og]` | Static site + `ranking.json` + `og.png` (needs Chrome/Chromium; set `CHROME_PATH`) |
| `social [--test …] [--no-video]` | PNG cards and side-by-side MP4s to post, in `social/` (Chrome; ffmpeg for videos) |
| `remove-examples --yes` | Drop the template's example data |
| `lock` | Pin plugin versions in `ranking.lock` |
| `schema ranking\|run\|judgment` | Print a JSON Schema |
| `models update` / `models search <text>` | Cache the models.dev list; find a model id |

Exit codes: `0` ok · `1` invalid ranking data · `2` usage error · `3` file/environment error · `4` refused.

JSON Schemas: [`packages/spec/schemas/`](packages/spec/schemas/). Machine-readable docs index: [`llms.txt`](llms.txt).

## The format

```text
my-ranking/
├── ranking.yaml        title, author, contenders, tests, criteria, judging, theme
├── methodology.md      how you ran the tests (required)
├── ranking.lock        plugins pinned by version and hash
├── runs/<test>/<contender>/<n>/
│   ├── run.json        status, artifact SHA-256, usage, time, evidence level
│   └── pelican.svg
└── judgments.jsonl     one blind vote per line
```

A contender is a model id ([models.dev](https://github.com/anomalyco/models.dev)) + snapshot + interface (`api`, `chat-app`, `agent:<name>@<version>`) + provider + settings. The model id is the maker's own id from models.dev (its `canonical_model_id`), never a reseller's listing: `anthropic/claude-fable-5-2` with `provider: azure`, not `azure/claude-fable-5-2`. Effort belongs in `settings`, a date in `snapshot`. `validate` rejects pointers such as `latest`, `auto` or routers, since you can't tell which model answered. After `models update` it also rejects unknown ids and suggests the closest ones ("did you mean"). Redirects live in [`packages/spec/registry/aliases.json`](packages/spec/registry/aliases.json); they are reversible and never rewrite your data.

## Repository

| Package | |
| --- | --- |
| [`packages/spec`](packages/spec) | Zod schemas → JSON Schemas, the pelican test, the 16 registry criteria |
| [`packages/cli`](packages/cli) | `my-ai-leaderboard` on npm: one file, no runtime dependencies |
| [`packages/create`](packages/create) | `create-my-ai-leaderboard` |
| [`packages/site`](packages/site) | Page renderer (Gallery theme), comparator script, styles |
| [`packages/plugins/*`](packages/plugins) | `importer-folder`, `validator-svg`, `validator-media`, `renderer-svg`, `renderer-media`, `judge-blind` |
| [`examples/pelican`](examples/pelican), [`examples/battle`](examples/battle) | The templates and their example data |

```sh
corepack pnpm install
corepack pnpm build        # packages/cli/dist
corepack pnpm test
```

Design notes: [`docs/SPEC.md`](docs/SPEC.md) and [`docs/PAGE-SPEC.md`](docs/PAGE-SPEC.md) (Portuguese, the original design), [`docs/LESSONS-FROM-SCORES.md`](docs/LESSONS-FROM-SCORES.md).

## Credits and licenses

- The pelican-riding-a-bicycle test is [Simon Willison's](https://simonwillison.net/tags/pelican-riding-a-bicycle/).
- Code: Apache-2.0. Spec and schemas: CC0-1.0. Ranking data: CC-BY-4.0 by default (set in each `ranking.yaml`).
- Fonts: Inter and Space Grotesk, SIL Open Font License 1.1, self-hosted.
