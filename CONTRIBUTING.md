# Contributing

Thanks for helping. A few things keep this project easy to work on:

- **English only**: code, comments, docs and messages.
- **Small pull requests**, one package at a time (`packages/spec`, `packages/cli`, `packages/site`, …).
- **The format is the contract.** `packages/spec/src/schemas.ts` (Zod) is the source of truth for `ranking/0.1`; JSON Schemas are generated from it. A change to the format needs a note in `docs/`.
- **Tests and examples pass**: `pnpm typecheck && pnpm build && pnpm test`, and `validate` on every folder in `examples/` (CI runs all of it).
- **Example data stays labelled** as example data. Never present invented results for real models as real.
- **Credit test authors** (the pelican test is Simon Willison's).
- No new runtime dependencies in the CLI without a good reason: it ships as one bundled file.

## Setup

```sh
corepack enable
pnpm install
pnpm build      # bundles the CLI into packages/cli/dist
pnpm test
```

## New tests for the registry

A registry test is `canon/<category>/<name>@<version>` with its exact prompt and SHA-256. Changing a prompt means a new version. Open an issue first to discuss it.

## Security

Please do not open public issues for security problems: see [SECURITY.md](SECURITY.md).
