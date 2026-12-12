#!/usr/bin/env bash
# Refreshes the starter repository (github.com/manuelpaulo/my-ai-leaderboard-template,
# a GitHub "template repository") from the pelican template of this repo, so the
# two never drift. Run `node scripts/build.ts` first.
# Usage: scripts/update-template-repo.sh <path to a clone of the template repo>
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="${1:?path to a clone of my-ai-leaderboard-template}"
[ -d "$repo/.git" ] || { echo "$repo is not a git clone" >&2; exit 3; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
node "$here/packages/cli/dist/cli.js" create "$tmp/new" --template pelican --yes >/dev/null
# Replace everything but .git with the fresh copy.
find "$repo" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R "$tmp/new/." "$repo/"
# The starter files are the framework's (Apache-2.0); without a LICENSE GitHub shows "no license".
cp "$here/LICENSE" "$repo/LICENSE"
echo "updated $repo: review with git -C \"$repo\" status, then commit and push"
