# Instructions for coding agents

This folder is an AI model ranking made with [my-ai-leaderboard](https://github.com/manuelpaulo/my-ai-leaderboard). The data here is the source of truth; `npx my-ai-leaderboard build` turns it into a static site in `dist/`.

Always pass `--json` and `--yes` (or `--no-input`): no command will prompt you then. Preview writes with `--dry-run`.

## Files

| Path | What it is | JSON Schema |
| --- | --- | --- |
| `ranking.yaml` | Title, author, contenders, tests, criteria, judging | `npx my-ai-leaderboard schema ranking` |
| `runs/<test>/<contender>/<n>/run.json` | One attempt: status, artifact hashes, usage, evidence level | `npx my-ai-leaderboard schema run` |
| `judgments.jsonl` | One blind vote per line | `npx my-ai-leaderboard schema judgment` |
| `methodology.md` | How the tests were run (required, shown on the page) | — |
| `ranking.lock` | Plugin versions and hashes | — |

## Common tasks

```sh
# 1. Remove the template's example data (Model 1 and Model 2 are made up)
npx my-ai-leaderboard remove-examples --yes --json

# 2. Import one result per contender: model-a.svg, model-b.png, model-c.mp4 (+ model-c.jpg as poster) …
#    Optional sidecar model-a.json: {"latency_s": 41, "usage": {"cost_usd": 0.21}, "transcript_url": "https://…", "alt": "…"}
#    A post instead of a file: model-d.json {"url": "https://x.com/…/status/…"} (+ model-d.png as preview)
#    A sidecar without a file or url records a failure: {"status": "timeout", "note": "no answer after 10 min"}
npx my-ai-leaderboard import ./fox-files --test fox-skateboard --add-contenders --interface <api|chat-app|agent:name@version> --recorded-by agent:<you>@<version> --json
# or the whole results/ folder: results/<test-id>/<contender>.<ext>, each subfolder into its test
npx my-ai-leaderboard import results --add-contenders --interface <api|chat-app|agent:name@version> --recorded-by agent:<you>@<version> --json

# Or record one attempt
npx my-ai-leaderboard record --test fox-skateboard --contender new --file new-fox.svg --latency-s 41 --json
npx my-ai-leaderboard record --test fox-skateboard --contender old --url https://youtu.be/<id> --json   # X, YouTube, Reddit
npx my-ai-leaderboard record --test lighthouse --contender new --url https://www.linkedin.com/posts/… --image result.png --json
npx my-ai-leaderboard record --test lighthouse --contender new --status failed --note "ran out of tokens" --json

# 3. Check, fix what it reports, build
npx my-ai-leaderboard validate --json
npx my-ai-leaderboard build --json

# 4. Pictures and side-by-side videos to post (in social/, not published)
npx my-ai-leaderboard social --json             # needs Chrome/Chromium (CHROME_PATH), and ffmpeg for videos
```

Then set each new contender's real `model` id and `name` in `ranking.yaml`. `import` writes `unknown/<id>` as a placeholder. Find the id with:

```sh
npx my-ai-leaderboard models update            # once: caches the models.dev list (needs the network)
npx my-ai-leaderboard models search "fable 5.2" --json
```

Model ids are the maker's models.dev id (`anthropic/claude-fable-5-2`), never a reseller's listing (`azure/claude-fable-5-2`: put `azure` in `provider`). Effort goes in `settings.effort`, a date in `snapshot`. `latest`, `auto` and routers are rejected. With the list cached, `validate` fails on unknown ids and suggests the closest ones.

Results: SVG, PNG, JPEG, WebP, GIF, MP4, WebM (under 100 MB each), or links to public posts. Links to LinkedIn, GitHub and shared chats need `--image`; a game or app people can try at its own URL is `--url … --playable --image shot.png` (opened in a new tab, never embedded); links are never in the blind comparator, so keep the original file when you have it. With exactly two contenders the page becomes a battle (`page.layout` in `ranking.yaml`).

`validate --json` returns `{ ok, issues: [{ severity, file, path, rule, message, suggestion }] }`. Fix every `error`; `warning`s are allowed.

Exit codes: `0` ok · `1` invalid ranking data · `2` usage error · `3` file/environment error · `4` refused.

## Rules

- **Record how the file was really made.** `--interface agent:<name>@<version>` only if you (the agent) produced the artifact. If a person generated it in a chat app and you only copied the file, the interface is `chat-app`. Put the tool that wrote the files in `--recorded-by`.
- **Never raise the evidence level.** Imports are `N0`, or `N1` with a `transcript_url`. Do not edit `evidence.level` upwards.
- **Never write `human:` judgments.** Blind judging is for people: ask the person to run `npx my-ai-leaderboard judge` in their terminal (it refuses `--no-input`). Do not add lines to `judgments.jsonl` yourself.
- **Report every attempt.** A failure (`failed`, `refused`, `timeout`, `invalid`, `truncated`) is a result and loses to every valid attempt; never delete it to improve a ranking.
- **Keep `methodology.md` honest** and describe what was actually done.
- Do not run paid model calls without the person's explicit OK.

## Publish

Push to GitHub. `.github/workflows/pages.yml` validates, builds and deploys to GitHub Pages on every push to `main`. One-time setup by the person: repository Settings → Pages → Source: **GitHub Actions**.
