# my-ai-leaderboard

**Publish your own AI model ranking (SVG pelicans, and soon Three.js scenes, music and games), judged blind, as a static site in an open format.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/page-dark.png">
  <img alt="A ranking page: leaderboard with intervals, the winning pelican highlighted, a gallery of pelicans on bicycles" src="docs/img/page-light.png">
</picture>

Everyone posts "vibe tests" on X: a pelican riding a bicycle, a cozy 3D scene, a little game. They are fun, but each one uses its own prompt, its own scale and its own taste, so they can't be compared. my-ai-leaderboard turns your tests into **data** (attempts, artifacts with hashes, blind pairwise votes) and builds a fast page from it. Your ranking lives in your own GitHub repository.

## Quick start

You need Node.js 20 or newer.

```sh
npx create-my-ai-leaderboard my-ranking --template pelican
cd my-ranking
npm install
npx my-ai-leaderboard build          # site in dist/, open dist/index.html
```

The template ships with **example data** (Model A–F, hand-drawn pelicans, made-up votes) and the page says so. Then make it yours:

```sh
npx my-ai-leaderboard remove-examples --yes
npx my-ai-leaderboard import ./my-pelicans --add-contenders --interface chat-app
npx my-ai-leaderboard judge          # blind comparison in your browser
npx my-ai-leaderboard build
```

1. **Create** the ranking from a template.
2. **Import** your results: one file per model (`fable.svg`, `sol.svg`…). Each becomes an attempt in `runs/<test>/<contender>/<n>/` with a `run.json` (status, SHA-256 of the artifact, time, cost). An optional `fable.json` next to it adds time, cost or a link to the conversation; a `.json` without an SVG records a failure.
3. **Judge blind:** two pictures with no names, random sides, about 10% of the pairs come back with the sides swapped. Keys ← A, ↓ tie, → B. Every vote goes to `judgments.jsonl`; names are revealed at the end.
4. **Validate and build:** `validate` checks everything against the `ranking/0.1` schema and explains how to fix each error; `build` fails on invalid data.
5. **Publish:** push to GitHub. The included workflow builds and deploys to GitHub Pages (one-time setup: Settings → Pages → Source: **GitHub Actions**).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/compare-dark.png">
  <img alt="The blind comparator: pelican A and pelican B side by side, buttons A is better, Tie, B is better" src="docs/img/compare-light.png">
</picture>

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
| `create <dir> --template pelican` | New ranking folder |
| `import <folder> [--add-contenders --interface …]` | One file per contender → attempts (idempotent) |
| `record --test … --contender … [--file x.svg \| --status failed]` | One attempt |
| `judge [--judge human:x/@you]` | Local blind comparator (people only) |
| `validate [dir] [--json]` | Check everything |
| `build [dir] [--out dist]` | Static site + `ranking.json` |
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
| [`packages/plugins/*`](packages/plugins) | `importer-folder`, `validator-svg`, `renderer-svg`, `judge-blind` |
| [`examples/pelican`](examples/pelican) | The template and the example ranking |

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
