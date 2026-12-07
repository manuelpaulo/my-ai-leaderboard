#!/usr/bin/env node
// my-ai-leaderboard CLI. Every command works without prompts (--yes / --no-input),
// prints JSON with --json, and exits with a documented code (see errors.ts).
import { parseArgs, type ParseArgsConfig } from 'node:util';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import type { Issue } from '@my-ai-leaderboard/spec';
import { loadProject, hasErrors } from './project.ts';
import { CliError, EXIT } from './errors.ts';
import { VERSION } from './version.ts';
import { importFolder, recordAttempt } from './commands/record.ts';
import { build } from './commands/build.ts';
import { judge } from './commands/judge.ts';
import { social } from './commands/social.ts';
import { create, removeExamples, writeLock, schemaPath } from './commands/manage.ts';
import { updateIndex, loadIndex, suggest, lookup, cachePath } from './models.ts';

const HELP = `my-ai-leaderboard ${VERSION} — publish your own AI model ranking as a static site

Usage: my-ai-leaderboard <command> [options]

Commands
  create <dir>            New ranking from a template: --template pelican (leaderboard) | battle (two models)
  import <folder>         One result per contender (model-a.svg|png|mp4, model-a.json with a url…) → attempts
                            a folder of test folders (results/pelican-bicycle/…) imports each into its test
  record                  Record one attempt: --test --contender and one of
                            --file result.svg|png|jpg|webp|gif|mp4|webm [--image poster.jpg]
                            --url https://x.com/…/status/… [--image preview.png]
                            --url https://you.github.io/snake/ --playable --image shot.png
                            --status failed|refused|timeout|invalid|truncated [--note …]
  judge                   Blind comparator on localhost; votes go to judgments.jsonl (people only)
                            [--test id] (default: all tests) [--open: names shown, saved as not blind]
  validate [dir]          Check everything; --json lists fixable errors
  build [dir]             Static site + ranking.json + og.png in dist/ (fails on invalid data)
                            [--site-url https://…] [--no-og]; 2 contenders = battle page
  social [dir]            Pictures (PNG) and side-by-side videos (MP4) to post, in social/
                            [--test id] [--out dir] [--no-video]; needs Chrome (and ffmpeg for videos)
  remove-examples         Delete the template's example contenders, runs and votes
  lock                    Pin the built-in plugins in ranking.lock
  schema <name>           Print a JSON Schema: ranking | run | judgment
  models update           Download the models.dev list used to check model ids (cached locally)
  models search <text>    Find a model id: models search "fable 5.2"

Global options
  --dir <path>            Ranking folder (default: current folder)
  --json                  Machine-readable output on stdout
  --dry-run               Show what would change, write nothing
  -y, --yes               Assume yes to confirmations
  --no-input              Never prompt (implied when stdin is not a terminal)
  -h, --help              This help
  -v, --version           Print the version

Exit codes
  0 ok · 1 invalid ranking data · 2 usage error · 3 file/environment error · 4 refused

Docs: https://github.com/manuelpaulo/my-ai-leaderboard#readme
`;

const COMMON = {
  dir: { type: 'string' },
  json: { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  yes: { type: 'boolean', short: 'y' },
  'no-input': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const satisfies ParseArgsConfig['options'];

const OPTIONS = {
  ...COMMON,
  template: { type: 'string' },
  title: { type: 'string' },
  'author-x': { type: 'string' },
  'author-github': { type: 'string' },
  test: { type: 'string' },
  contender: { type: 'string' },
  file: { type: 'string' },
  status: { type: 'string' },
  note: { type: 'string' },
  'latency-s': { type: 'string' },
  'cost-usd': { type: 'string' },
  'output-tokens': { type: 'string' },
  'started-at': { type: 'string' },
  'transcript-url': { type: 'string' },
  alt: { type: 'string' },
  'add-contenders': { type: 'boolean' },
  interface: { type: 'string' },
  provider: { type: 'string' },
  'recorded-by': { type: 'string' },
  judge: { type: 'string' },
  pairs: { type: 'string' },
  port: { type: 'string' },
  host: { type: 'string' },
  out: { type: 'string' },
  'from-file': { type: 'string' },
  url: { type: 'string' },
  image: { type: 'string' },
  'post-title': { type: 'string' },
  offline: { type: 'boolean' },
  playable: { type: 'boolean' },
  'site-url': { type: 'string' },
  'no-og': { type: 'boolean' },
  'no-video': { type: 'boolean' },
  open: { type: 'boolean' },
  limit: { type: 'string' },
} as const satisfies ParseArgsConfig['options'];

type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>['values'];

let jsonMode = process.argv.includes('--json');

function out(human: string, json: unknown): void {
  if (jsonMode) process.stdout.write(JSON.stringify(json, null, 2) + '\n');
  else if (human) process.stdout.write(human.endsWith('\n') ? human : human + '\n');
}

function num(v: string | undefined, flag: string): number | undefined {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new CliError(EXIT.USAGE, `--${flag} must be a non-negative number`);
  return n;
}

/** Subfolders of an import folder named after the ranking's tests that hold at least one file (results/<test>/). */
function testFolders(dir: string, folder: string): string[] {
  if (!existsSync(folder) || !statSync(folder).isDirectory()) return [];
  const p = loadProject(dir);
  const ids = new Set(p.tests.map((t) => t.id));
  return readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isDirectory() && ids.has(e.name))
    .map((e) => e.name)
    .filter((t) => readdirSync(join(folder, t)).some((f) => !/^(readme\.md|\.gitkeep|\..*)$/i.test(f)))
    .sort();
}

function formatIssues(issues: Issue[]): string {
  return issues
    .map((i) => {
      const where = i.path ? `${i.file} › ${i.path}` : i.file;
      const tag = i.severity === 'error' ? 'error  ' : 'warning';
      return `${tag} ${where}\n        ${i.message}${i.suggestion ? `\n        fix: ${i.suggestion}` : ''}`;
    })
    .join('\n');
}

async function main(argv: string[]): Promise<number> {
  const { values: v, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  jsonMode = !!v.json;
  if (v.version) {
    out(VERSION, { version: VERSION });
    return EXIT.OK;
  }
  const [cmd, ...rest] = positionals;
  if (!cmd || v.help || cmd === 'help') {
    process.stdout.write(HELP);
    return cmd || v.help ? EXIT.OK : EXIT.USAGE;
  }
  const interactive = !!process.stdin.isTTY && !v['no-input'];
  const dryRun = !!v['dry-run'];
  const dir = resolve(v.dir ?? (['validate', 'build', 'judge', 'lock', 'remove-examples', 'social'].includes(cmd) && rest[0] ? rest[0] : '.'));

  switch (cmd) {
    case 'create': {
      const dest = rest[0];
      if (!dest) throw new CliError(EXIT.USAGE, 'where should the ranking go?', 'my-ai-leaderboard create my-ranking --template pelican');
      const r = create(dest, { template: v.template ?? 'pelican', title: v.title, authorX: v['author-x'], authorGithub: v['author-github'], dryRun });
      out(
        `${dryRun ? 'Would create' : 'Created'} ${r.dir} from the "${r.template}" template (${r.files.length} files, example data).\n\nNext:\n  cd ${dest}\n  npm install\n  npx my-ai-leaderboard build        # site in dist/ (open dist/index.html)\n  npx my-ai-leaderboard judge        # judge blind in your browser\n\nThen put your own results in: see AGENTS.md or README.md in the new folder.`,
        { ok: true, dry_run: dryRun, ...r },
      );
      return EXIT.OK;
    }
    case 'import': {
      const folder = rest[0];
      if (!folder) throw new CliError(EXIT.USAGE, 'which folder?', 'my-ai-leaderboard import ./my-pelicans --test pelican-bicycle');
      const base = { addContenders: !!v['add-contenders'], interface: v.interface, provider: v.provider, recordedBy: v['recorded-by'], network: !v.offline, dryRun };
      // A folder of test folders (results/pelican-bicycle/, results/snake/…): each one goes to its test.
      const byTest = v.test ? [] : testFolders(dir, resolve(folder));
      if (byTest.length) {
        const parts: string[] = [];
        const all: Array<Awaited<ReturnType<typeof importFolder>>> = [];
        for (const t of byTest) {
          const r = await importFolder(dir, join(resolve(folder), t), { ...base, test: t });
          all.push(r);
          const n = r.results.filter((x) => x.action === 'created').length;
          parts.push(`  ${t}: ${n} new${r.addedContenders.length ? ` · new contenders ${r.addedContenders.join(', ')} (set their real "model" ids in ranking.yaml)` : ''}`);
        }
        const total = all.reduce((n, r) => n + r.results.filter((x) => x.action === 'created').length, 0);
        out(`${dryRun ? 'Dry run: ' : ''}${total} attempt(s) ${dryRun ? 'would be ' : ''}recorded.\n${parts.join('\n')}`, { ok: true, dry_run: dryRun, created: total, tests: Object.fromEntries(byTest.map((t, i) => [t, all[i]])) });
        return EXIT.OK;
      }
      const r = await importFolder(dir, resolve(folder), { ...base, test: v.test });
      const created = r.results.filter((x) => x.action === 'created');
      const lines = r.results.map((x) => `  ${x.action === 'created' ? (dryRun ? 'would add' : 'added    ') : 'unchanged'}  ${x.contender} #${x.attempt}  ${x.status}${x.reason ? `  (${x.reason})` : ''}`);
      if (r.addedContenders.length) lines.unshift(`  new contenders in ranking.yaml: ${r.addedContenders.join(', ')} (set their real "model" ids)`);
      if (r.skippedFiles.length) lines.push(`  ignored files: ${r.skippedFiles.join(', ')}`);
      out(`${dryRun ? 'Dry run: ' : ''}${created.length} attempt(s) ${dryRun ? 'would be ' : ''}recorded.\n${lines.join('\n')}`, { ok: true, dry_run: dryRun, created: created.length, ...r });
      return EXIT.OK;
    }
    case 'record': {
      if (!v.test || !v.contender) throw new CliError(EXIT.USAGE, 'record needs --test and --contender', 'my-ai-leaderboard record --test pelican-bicycle --contender model-a --file model-a.svg');
      const p = loadProject(dir);
      const usage = v['cost-usd'] || v['output-tokens'] ? { ...(v['cost-usd'] ? { cost_usd: num(v['cost-usd'], 'cost-usd') } : {}), ...(v['output-tokens'] ? { output_tokens: Math.round(num(v['output-tokens'], 'output-tokens')!) } : {}) } : undefined;
      const r = await recordAttempt(p, { test: v.test, contender: v.contender, file: v.file ? resolve(v.file) : undefined, url: v.url, image: v.image ? resolve(v.image) : undefined, title: v['post-title'], playable: v.playable, network: !v.offline, status: v.status, note: v.note, latency_s: num(v['latency-s'], 'latency-s'), started_at: v['started-at'], transcript_url: v['transcript-url'], alt: v.alt, usage, recordedBy: v['recorded-by'] }, dryRun);
      out(`${r.action === 'created' ? (dryRun ? 'Would record' : 'Recorded') : 'Already recorded'} ${r.contender} #${r.attempt} (${r.status}) → ${r.path}`, { ok: true, dry_run: dryRun, ...r });
      return EXIT.OK;
    }
    case 'validate': {
      const p = loadProject(dir);
      const errors = p.issues.filter((i) => i.severity === 'error');
      const warnings = p.issues.filter((i) => i.severity === 'warning');
      const ok = errors.length === 0;
      out(
        `${p.issues.length ? formatIssues(p.issues) + '\n\n' : ''}${ok ? '✓' : '✗'} ${dir}: ${errors.length} error(s), ${warnings.length} warning(s)${ok ? ` · ${p.runs.length} attempts, ${p.judgments.length} judgments` : ''}`,
        { ok, errors: errors.length, warnings: warnings.length, issues: p.issues, models_list: (() => { const i = loadIndex(); return i ? { source: i.source, fetched_at: i.fetched_at } : null; })(), summary: { tests: p.tests.map((t) => t.id), contenders: p.ranking?.contenders.map((c) => c.id) ?? [], runs: p.runs.length, judgments: p.judgments.length, example_data: p.isSample } },
      );
      return ok ? EXIT.OK : EXIT.INVALID;
    }
    case 'build': {
      try {
        const r = await build(dir, { out: v.out, dryRun, siteUrl: v['site-url'], og: !v['no-og'] });
        const lb = r.tests.map((t) => `  ${t.test} (${t.judgments} judgments)\n${t.leaderboard.map((x) => `    ${x.rank}. ${x.contender}  ${x.score} [${x.lo}–${x.hi}]`).join('\n')}`).join('\n');
        out(
          `${r.warnings.length ? formatIssues(r.warnings) + '\n\n' : ''}${dryRun ? 'Would build' : 'Built'} ${r.out}/index.html${r.example_data ? ' (example data)' : ''}${r.layout === 'battle' ? ' · battle page' : ''}${r.og_image ? ` · preview ${r.og_image}` : ''}\n${lb}`,
          { ok: true, dry_run: dryRun, ...r },
        );
        return EXIT.OK;
      } catch (e) {
        const issues = (e as { issues?: Issue[] }).issues;
        if (issues && !jsonMode) process.stderr.write(formatIssues(issues.filter((i) => i.severity === 'error')) + '\n\n');
        if (issues && jsonMode) {
          out('', { ok: false, error: { code: EXIT.INVALID, message: (e as Error).message }, issues });
          return EXIT.INVALID;
        }
        throw e;
      }
    }
    case 'social': {
      const r = await social(dir, { out: v.out, test: v.test, video: !v['no-video'], dryRun });
      out(
        `${dryRun ? 'Would write' : 'Wrote'} ${r.files.length} file(s) in ${r.out}${r.example_data ? ' (example data: the pictures say so)' : ''}\n${r.files.map((f) => `  ${f.file.slice(r.out.length + 1)}  ${f.what}`).join('\n')}`,
        { ok: true, dry_run: dryRun, ...r },
      );
      return EXIT.OK;
    }
    case 'judge': {
      const rl = interactive ? createInterface({ input: process.stdin, output: process.stderr }) : null;
      try {
        const r = await judge(dir, {
          judge: v.judge,
          test: v.test,
          open: !!v.open,
          pairs: v.pairs ? Math.round(num(v.pairs, 'pairs')!) : undefined,
          port: v.port ? Math.round(num(v.port, 'port')!) : 4173,
          host: v.host ?? '127.0.0.1',
          interactive,
          log: (m) => process.stderr.write(m + '\n'),
          ask: rl ? (q) => rl.question(q) : undefined,
        });
        out(`Saved ${r.saved} judgment(s) to ${r.file}. Run \`my-ai-leaderboard build\` to update the page.`, { ok: true, ...r });
      } finally {
        rl?.close();
      }
      return EXIT.OK;
    }
    case 'remove-examples': {
      if (!dryRun && !v.yes) {
        if (!interactive) throw new CliError(EXIT.USAGE, 'remove-examples deletes files: pass --yes (or --dry-run to preview)');
        const rl = createInterface({ input: process.stdin, output: process.stderr });
        const ans = await rl.question('Delete the example contenders, attempts and votes? [y/N] ');
        rl.close();
        if (!/^y(es)?$/i.test(ans.trim())) {
          out('Nothing removed.', { ok: true, cancelled: true });
          return EXIT.OK;
        }
      }
      const r = removeExamples(dir, dryRun);
      out(`${dryRun ? 'Would remove' : 'Removed'} ${r.removed_runs.length} attempt(s), ${r.removed_judgments} judgment(s), ${r.removed_contenders.length} contender(s).`, { ok: true, dry_run: dryRun, ...r });
      return EXIT.OK;
    }
    case 'lock': {
      const lock = writeLock(dir, dryRun);
      out(`${dryRun ? 'Would write' : 'Wrote'} ranking.lock (${Object.keys(lock.plugins).length} plugins).`, { ok: true, dry_run: dryRun, lock });
      return EXIT.OK;
    }
    case 'models': {
      const sub = rest[0];
      if (sub === 'update') {
        const r = await updateIndex({ url: v.url, fromFile: v['from-file'] ? resolve(v['from-file']) : undefined, dryRun });
        out(`${dryRun ? 'Would save' : 'Saved'} ${r.models} model ids and ${r.listings} provider listings (${r.source}, ${r.fetched_at.slice(0, 10)}) to ${r.file}`, { ok: true, dry_run: dryRun, ...r });
        return EXIT.OK;
      }
      if (sub === 'search') {
        const q = rest.slice(1).join(' ');
        if (!q) throw new CliError(EXIT.USAGE, 'what are you looking for?', 'my-ai-leaderboard models search "fable 5.2"');
        const index = loadIndex();
        if (!index) throw new CliError(EXIT.IO, 'no local copy of the models.dev list', 'run `my-ai-leaderboard models update` first');
        const found = lookup(index, q);
        const exact = found.kind === 'identity';
        const res = suggest(index, q, v.limit ? Math.max(1, Math.round(num(v.limit, 'limit')!)) : 8);
        out(
          `${exact ? `${q} is a model id.\n` : found.kind === 'listing' ? (found.canonical.split('/')[0] === q.split('/')[0] ? `models.dev's id for ${q} is ${found.canonical}: use model: ${found.canonical}.\n` : `${q} is ${q.split('/')[0]}'s listing of ${found.canonical}: use model: ${found.canonical}, provider: ${q.split('/')[0]}.\n`) : ''}${res.length ? res.map((x) => `  ${x.id}  ${x.name}`).join('\n') : 'no close match'}\n(models.dev list from ${index.fetched_at.slice(0, 10)})`,
          { ok: true, query: q, known: exact, ...(found.kind === 'listing' ? { canonical: found.canonical } : {}), results: res, list: { source: index.source, fetched_at: index.fetched_at } },
        );
        return EXIT.OK;
      }
      if (sub === 'where' || sub === undefined) {
        const index = loadIndex();
        out(index ? `${cachePath()} (${index.source}, ${index.fetched_at.slice(0, 10)})` : `no list yet; \`models update\` will write ${cachePath()}`, { ok: true, file: cachePath(), list: index ? { source: index.source, fetched_at: index.fetched_at } : null });
        return EXIT.OK;
      }
      throw new CliError(EXIT.USAGE, `unknown subcommand "models ${sub}"`, 'models update | models search <text>');
    }
    case 'schema': {
      const name = rest[0] ?? 'ranking';
      process.stdout.write(readFileSync(schemaPath(name), 'utf8'));
      return EXIT.OK;
    }
    default:
      throw new CliError(EXIT.USAGE, `unknown command "${cmd}"`, 'run `my-ai-leaderboard --help`');
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    const err = e instanceof CliError ? e : new CliError(e instanceof TypeError && /parseArgs|option/i.test(String((e as Error).message)) ? EXIT.USAGE : (e as { code?: string }).code?.startsWith?.('ERR_PARSE_ARGS') ? EXIT.USAGE : EXIT.IO, (e as Error).message);
    if (jsonMode) process.stdout.write(JSON.stringify({ ok: false, error: { code: err.code, message: err.message, suggestion: err.suggestion } }, null, 2) + '\n');
    else process.stderr.write(`error: ${err.message}${err.suggestion ? `\n  fix: ${err.suggestion}` : ''}\n`);
    process.exitCode = err.code;
  },
);
