#!/usr/bin/env node
// npx create-my-ai-leaderboard [dir] [--template pelican] [--yes] [--json] ...
// Thin wrapper over `my-ai-leaderboard create`.
const args = process.argv.slice(2);
const hasDir = args.some((a, i) => !a.startsWith('-') && !/^--(template|title|author-x|author-github|dir)$/.test(args[i - 1] ?? ''));
process.argv = [process.argv[0], process.argv[1], 'create', ...(hasDir ? [] : ['my-ai-ranking']), ...args];
await import('my-ai-leaderboard/dist/cli.js');
