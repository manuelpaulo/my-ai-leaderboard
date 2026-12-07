# my-ai-leaderboard

Open-source framework that lets anyone publish their own AI model ranking (the "vibe tests" people post on X: SVG pelicans, Three.js scenes, music, games) as a static site, in an open format that an aggregator can compare across rankings.

The full design is in `docs/SPEC.md` (Portuguese); the ranking page spec is `docs/PAGE-SPEC.md` and its mockup (Design canvas export) is in `docs/mockup/`. First session: start with `docs/KICKOFF.md` (Portuguese). Read it before any non-trivial change. This file holds the decisions that are fixed.

## Names and scope

- This repo: **my-ai-leaderboard** (framework, CLI, site template, official plugins). npm: `my-ai-leaderboard`, scaffolder `create-my-ai-leaderboard`.
- Aggregator: **airankingaggregator.com**, a separate project. Linking a ranking to it is opt-in; a site can disconnect or publish to any other aggregator that reads the same format. Never make the framework depend on it.
- Licenses: code Apache-2.0; spec and registries CC0; ranking data CC-BY-4.0 by default.
- English only (owner, 06/12/2026): README, docs, CLI, page UI and code comments. No translations, no locale setting. (The original design docs in `docs/` stay in Portuguese.)
- The owner may override SPEC/PAGE-SPEC freely (06/12/2026); record each deviation here.

## Fixed design decisions

- A ranking is data; the page is a view. Source of truth: `ranking.yaml`, `runs/<test>/<contender>/<n>/run.json` + artifacts, `judgments.jsonl`, `methodology.md` (required). Build outputs a static site and `ranking.json`.
- Spec version string: `ranking/0.1`. Zod in `packages/spec/src/schemas.ts` is the source of truth; JSON Schemas are generated from it and published. Invalid input fails the build.
- Contender = model ID (from models.dev) + snapshot + interface (`api` | `chat-app` | `agent:<name>@<version>`) + provider + settings. Human contenders allowed (`human:<id>`).
- Results (owner, 06/12/2026; deviation from SPEC): an artifact is `svg | image | video` (file + sha256; video may have a `poster`) or `link` (url + platform + optional `preview` image). X/YouTube/Reddit links render as click-to-load facades (X `dnt=true`, youtube-nocookie, embed.reddit.com); LinkedIn/GitHub/shared chats need a preview image. Links never enter the blind comparator and cannot carry N1+ alone. A link may be `playable: true` (the URL runs the result, e.g. a one-file game; owner 06/12/2026): needs a preview, renders as "▶ Play" opening a new tab, never embedded. Media checked by magic bytes; files over 100 MB rejected. Videos in one comparison play in sync.
- Beginners first (owner, 07/12/2026): a GitHub template repository `manuelpaulo/my-ai-leaderboard-template` (made from the pelican template by `scripts/update-template-repo.sh`) is the no-install path: Use this template → Pages source GitHub Actions → Codespaces (`.devcontainer/`) → `npm run clear-examples | add | judge | save`. Templates hold `results/<test>/` (import of a folder of test folders). README has Beginner and Pro paths and a free-hosting table.
- Battle page (owner, 06/12/2026): with exactly two contenders (`page.layout: auto`), the page is a battle: tests won, per-test side by side, Wilson interval on the share of decided tests, sign-test caution. `judge --open` records `blind: false` votes, labelled on the page. Templates: `pelican`, `battle`.
- og:image: `build` renders `og.png` (1200×630) with a local Chrome/Chromium (`CHROME_PATH` or PATH), skipped with a warning if none; absolute URL from `--site-url` or `site.url` (the Pages workflow passes `configure-pages` base_url).
- Social kit (06/12/2026): `social` command writes 1200×675 PNG cards per test (battle pair or ranked grid, plus battle.png) with local Chrome, and side-by-side MP4s (title strip + hstack, shorter video looped, ≤60 s) with system ffmpeg. Missing Chrome, or ffmpeg when videos are due, is exit 3; `--no-video` skips MP4s. Output in `social/` (gitignored in templates).
- Model identity (06/12/2026, lessons in docs/LESSONS-FROM-SCORES.md): the id is models.dev's `canonical_model_id` (maker's id), never a reseller listing. `models update` caches a compact index (`~/.cache/my-ai-leaderboard/models-dev.json`, with fetch date); with it, unknown ids fail validate with "did you mean"; without it, validate only warns. Pointers/routers rejected, harness names in ids rejected, effort words warned. `packages/spec/registry/aliases.json` holds reversible redirects (warn only, never rewrite). Never copy scor.es files into this repo; its models.dev copy may be read for offline tests via `MAL_MODELS_DEV_FILE`.
- Tests: registry tests `canon/<category>/<name>@<version>` with exact prompt + SHA-256; changing the prompt = new version. Parametric tests (`{animal}` riding a `{vehicle}`) supported.
- Every test declares `attempts` and `selection: first | best_of_n | author_pick`.
- Failed attempts (`failed | refused | timeout | invalid | truncated`) are results: they lose to any valid attempt.
- Criteria: local ones are free; only those with `maps_to: canon/...` (16 in v0, see SPEC) enter cross-ranking comparison.
- All judgments reduce to pairwise comparisons within the same test × criterion × judge. Judge types: `human:`, `llm:<model>@<prompt sha>`, `auto:<plugin>@<version>`, `key:<file>`. Template example votes use `sample:<id>` (always shown as example data). Failures enter the estimate as derived losses (not written to `judgments.jsonl`). Estimate: Bradley-Terry, ties half, weak prior, 95% bootstrap with a fixed seed; sorted by the lower bound.
- Blind comparator: randomized sides, ~10% pairs repeated swapped, registry anchors mixed in silently, keyboard ← A, ↓ tie, → B.
- Agent-first from day one (owner, 06/12/2026): every CLI command works non-interactively (`--yes`/`--no-input`, `--json`, `--dry-run`, documented exit codes); `validate --json` returns fixable errors; JSON Schemas published; generated rankings ship an `AGENTS.md` (+ short `CLAUDE.md`). Agents record `interface: agent:<name>@<version>`, never raise the trust level, and never write `human:` judgments. MCP later, as a thin layer over the CLI.
- Trust levels N0–N3; only N3 (public CI + GitHub artifact attestation) is "verified". An author's own signature or a self-signed runner receipt is not proof of generation.

## Plugins (v1: exactly four types)

`importer`, `validator`, `renderer`, `judge`. Each has a manifest (`name`, `version`, `type`, `media`, `measures`, `runtime`, `needs`) and is pinned by version + hash in `ranking.lock`. TS plugins run in-process; others speak JSON over stdin/stdout. Anything that executes artifacts runs in a container with no network and a time limit. Do not add a `runner` type before phase 3.

Core (not plugins): schema validation, site build, social kit (PNG grid, side-by-side MP4, Open Graph images), export to `ranking.json` and Every Eval Ever.

## Site

- Themes: `gallery` (default), `arcade`, `editorial`; tokens in `ranking.yaml` under `theme:`.
- Layout, top to bottom: header (title, author, date, trust badge, nav) → leaderboard with intervals + highlight of the winning artifact → gallery per test → blind comparator → cost / family evolution / methodology. Artifacts first.
- Mobile-first: the leaderboard collapses to rank + name + wins with the interval bar on its own line; the comparator swipes A/B.
- Light and dark mode, WCAG AA contrast, keyboard-usable comparator, alt text on every artifact. Target Lighthouse ≥ 90 for performance and accessibility.
- Untrusted HTML artifacts only ever render in sandboxed iframes on a separate origin.

## Stack

pnpm monorepo, TypeScript run directly by Node (type stripping). `packages/spec`, `packages/cli` (create, import, record, judge, validate, build, remove-examples, lock, schema, models, social), `packages/site` (own HTML renderer + small client script; **not Astro**: 184 MB / 21 s install vs a single ~0.8 MB bundled CLI with zero runtime deps), `packages/create`, `packages/plugins/*`. The CLI is bundled with esbuild into one file. Examples in `examples/pelican` and `examples/battle`. Python only for plugins that need it (music21, Blender).

## Current phase: 1 (minimum version for the scor.es invites, see docs/KICKOFF.md)

Schema 0.1, initial registries (16 criteria, the pelican test), CLI `validate` + `build`, folder importer, blind comparator, page blocks, themes, social kit, README. Exit criterion: 5 example rankings published.

## Working rules

- Keep sample data clearly labelled as example data; never present invented results for real models as real.
- Credit test authors (the pelican test is Simon Willison's).
- Prefer small PRs per package; run `validate` on all examples in CI.
