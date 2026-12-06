// create, remove-examples, lock, schema.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import { loadProject } from '../project.ts';
import { sampleHashes, templateDir, templateNames } from '../samples.ts';
import { makeLock } from '../lock.ts';
import { CliError, EXIT } from '../errors.ts';
import { VERSION } from '../version.ts';
import { slugify } from '@my-ai-leaderboard/importer-folder';

export interface CreateOptions {
  template: string;
  title?: string;
  authorX?: string;
  authorGithub?: string;
  dryRun: boolean;
}

export function create(dest: string, o: CreateOptions) {
  const tpl = templateDir(o.template);
  if (!tpl) throw new CliError(EXIT.USAGE, `unknown template "${o.template}"`, `templates: ${templateNames().join(', ')}`);
  const target = resolve(dest);
  if (existsSync(target) && readdirSync(target).filter((n) => n !== '.git').length) {
    throw new CliError(EXIT.IO, `${dest} already exists and is not empty`, 'pick a new folder name');
  }
  const files = listFiles(tpl);
  if (!o.dryRun) {
    mkdirSync(target, { recursive: true });
    cpSync(tpl, target, { recursive: true, filter: (src) => !/^(node_modules|dist)$/.test(relative(tpl, src).split(/[\\/]/)[0] ?? '') });
    // npm drops .gitignore from published packages, so templates ship "gitignore".
    if (existsSync(join(target, 'gitignore'))) renameSync(join(target, 'gitignore'), join(target, '.gitignore'));
    const pkgFile = join(target, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as { name: string; devDependencies: Record<string, string> };
    pkg.name = slugify(basename(target)) || 'my-ai-ranking';
    pkg.devDependencies['my-ai-leaderboard'] = `^${VERSION}`;
    writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
    if (o.title || o.authorX || o.authorGithub) {
      const file = join(target, 'ranking.yaml');
      const doc = parseDocument(readFileSync(file, 'utf8'));
      if (o.title) doc.set('title', o.title);
      if (o.authorX || o.authorGithub) {
        doc.set('author', doc.createNode({ ...(o.authorX ? { x: o.authorX.startsWith('@') ? o.authorX : `@${o.authorX}` } : {}), ...(o.authorGithub ? { github: o.authorGithub } : {}) }));
      }
      writeFileSync(file, doc.toString());
    }
    writeFileSync(join(target, 'ranking.lock'), JSON.stringify(makeLock(), null, 2) + '\n');
  }
  return { dir: target, template: o.template, files: files.map((f) => (f === 'gitignore' ? '.gitignore' : f)).concat('ranking.lock') };
}

function listFiles(root: string, rel = ''): string[] {
  const out: string[] = [];
  for (const n of readdirSync(join(root, rel), { withFileTypes: true })) {
    if (n.name === 'node_modules' || n.name === 'dist') continue;
    const r = rel ? `${rel}/${n.name}` : n.name;
    if (n.isDirectory()) out.push(...listFiles(root, r));
    else out.push(r);
  }
  return out;
}

export function removeExamples(dir: string, dryRun: boolean) {
  const p = loadProject(dir);
  if (!p.ranking) throw new CliError(EXIT.INVALID, 'cannot read ranking.yaml', 'run `my-ai-leaderboard validate`');
  const samples = sampleHashes();
  const removedRuns = p.runs.filter((r) => r.data.artifacts.some((a) => a.type !== 'link' && samples.has(a.sha256)) || (r.data.recorded_by ?? '').startsWith('template:'));
  const removedKeys = new Set(removedRuns.map((r) => `${r.data.test}/${r.data.contender}#${r.data.attempt}`));
  const jFile = join(dir, 'judgments.jsonl');
  const lines = existsSync(jFile) ? readFileSync(jFile, 'utf8').split('\n').filter((l) => l.trim()) : [];
  const keep: string[] = [];
  let removedJudgments = 0;
  for (const l of lines) {
    let j: { judge?: string; test?: string; a?: string; b?: string };
    try {
      j = JSON.parse(l);
    } catch {
      keep.push(l);
      continue;
    }
    if (j.judge?.startsWith('sample:') || removedKeys.has(`${j.test}/${j.a}`) || removedKeys.has(`${j.test}/${j.b}`)) removedJudgments++;
    else keep.push(l);
  }
  const remaining = p.runs.filter((r) => !removedRuns.includes(r));
  const removedContenders = p.ranking.contenders
    .filter((c) => c.model.startsWith('example/') && !remaining.some((r) => r.data.contender === c.id))
    .map((c) => c.id);
  if (!dryRun) {
    for (const r of removedRuns) rmSync(join(dir, r.file, '..'), { recursive: true, force: true });
    if (existsSync(jFile)) writeFileSync(jFile, keep.length ? keep.join('\n') + '\n' : '');
    if (removedContenders.length) {
      const file = join(dir, 'ranking.yaml');
      const doc = parseDocument(readFileSync(file, 'utf8'));
      const list = doc.get('contenders') as { items: Array<{ get: (k: string) => unknown }> };
      list.items = list.items.filter((it) => !removedContenders.includes(String(it.get('id'))));
      writeFileSync(file, doc.toString());
    }
  }
  return { removed_runs: removedRuns.map((r) => r.file), removed_judgments: removedJudgments, removed_contenders: removedContenders };
}

export function writeLock(dir: string, dryRun: boolean) {
  const lock = makeLock();
  if (!existsSync(join(dir, 'ranking.yaml'))) throw new CliError(EXIT.USAGE, `no ranking.yaml in ${dir}`);
  if (!dryRun) writeFileSync(join(dir, 'ranking.lock'), JSON.stringify(lock, null, 2) + '\n');
  return lock;
}

export function schemaPath(name: string): string {
  if (!['ranking', 'run', 'judgment'].includes(name)) throw new CliError(EXIT.USAGE, `unknown schema "${name}"`, 'use ranking | run | judgment');
  const candidates = [new URL(`./schemas/${name}.schema.json`, import.meta.url), new URL(`../../spec/schemas/${name}.schema.json`, import.meta.url)];
  for (const c of candidates) {
    const p = fileURLToPath(c);
    if (existsSync(p)) return p;
  }
  throw new CliError(EXIT.IO, `schema file not found: ${name}`);
}
