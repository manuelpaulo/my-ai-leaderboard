// Loads a ranking folder and checks it: schema first, then cross-references.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { parseDocument } from 'yaml';
import {
  Ranking, Run, Judgment, zodIssues, modelIdProblems, REGISTRY_TESTS, REGISTRY_CRITERION_IDS, EMBEDDABLE,
  type Issue, type RankingT, type RunT, type JudgmentT, type TestT,
} from '@my-ai-leaderboard/spec';
import { checkSvg } from '@my-ai-leaderboard/validator-svg';
import { checkMedia } from '@my-ai-leaderboard/validator-media';
import { detectPlatform, embedUrl } from '@my-ai-leaderboard/renderer-media';
import { sampleHashes } from './samples.ts';
import { lockIssues } from './lock.ts';
import { loadIndex, lookup, suggest, aliasOf, ageDays, STALE_DAYS } from './models.ts';

/** Checks model ids against the cached models.dev list (see models.ts). */
export function modelIdentityIssues(contenders: Array<{ id: string; name?: string; model: string }>): Issue[] {
  const issues: Issue[] = [];
  const index = loadIndex();
  const fmt = (xs: Array<{ id: string; name: string }>) => xs.map((x) => `${x.id} (${x.name})`).join(', ');
  const checkable = contenders.filter((c) => !c.model.startsWith('human:') && !c.model.startsWith('example/'));
  if (checkable.length && !index) {
    issues.push({ severity: 'warning', file: 'ranking.yaml', path: 'contenders', rule: 'models.not_checked', message: 'model ids were not checked against models.dev (no local copy of the list)', suggestion: 'run `my-ai-leaderboard models update` once (needs the network)' });
  }
  if (index && checkable.length && ageDays(index) > STALE_DAYS) {
    issues.push({ severity: 'warning', file: 'ranking.yaml', path: 'contenders', rule: 'models.stale', message: `the models.dev list is ${Math.floor(ageDays(index))} days old`, suggestion: 'run `my-ai-leaderboard models update`' });
  }
  contenders.forEach((c, i) => {
    const path = `contenders[${i}].model`;
    if (c.model.startsWith('human:') || c.model.startsWith('example/')) return;
    const alias = aliasOf(c.model);
    if (alias) {
      issues.push({ severity: 'warning', file: 'ranking.yaml', path, rule: 'model.alias', message: `"${c.model}" is an alias of "${alias}"`, suggestion: `use model: ${alias}` });
      return;
    }
    if (c.model.startsWith('unknown/')) {
      const sug = index ? suggest(index, c.name ?? c.id) : [];
      issues.push({ severity: 'warning', file: 'ranking.yaml', path, rule: 'contender.model_unknown', message: `contender "${c.id}" has no real model id yet`, suggestion: sug.length ? `did you mean ${fmt(sug)}? Otherwise find it with \`my-ai-leaderboard models search "<name>"\`` : 'set model to the models.dev id (provider/model), e.g. anthropic/claude-fable-5-2' });
      return;
    }
    if (!index) return;
    const found = lookup(index, c.model);
    if (found.kind === 'listing') {
      const reseller = c.model.split('/')[0];
      const same = found.canonical.split('/')[0] === reseller;
      issues.push(same
        ? { severity: 'warning', file: 'ranking.yaml', path, rule: 'model.renamed', message: `models.dev lists "${c.model}" under the id "${found.canonical}" (${found.name})`, suggestion: `use model: ${found.canonical}` }
        : { severity: 'error', file: 'ranking.yaml', path, rule: 'model.reseller_id', message: `"${c.model}" is ${reseller}'s listing of ${found.name}, not the model's own id`, suggestion: `use model: ${found.canonical} and provider: ${reseller}` });
    } else if (found.kind === 'unknown') {
      const sug = suggest(index, c.model);
      issues.push({ severity: 'error', file: 'ranking.yaml', path, rule: 'model.unknown_id', message: `unknown model id "${c.model}" (not in models.dev as of ${index.fetched_at.slice(0, 10)})`, suggestion: sug.length ? `did you mean ${fmt(sug)}?` : 'search with `my-ai-leaderboard models search "<name>"`; if the model is too new for models.dev, run `models update`' });
    }
  });
  return issues;
}

export interface ResolvedTest {
  id: string;
  title: string;
  category: string;
  prompt: string;
  prompt_sha256: string;
  attempts: number;
  selection: TestT['selection'];
  use?: string;
  credit?: { name: string; url: string };
  index: number;
}

export interface LoadedRun {
  file: string;
  data: RunT;
}

export interface LoadedJudgment {
  line: number;
  data: JudgmentT;
}

export interface Project {
  dir: string;
  ranking: RankingT | null;
  tests: ResolvedTest[];
  runs: LoadedRun[];
  judgments: LoadedJudgment[];
  methodology: string;
  issues: Issue[];
  isSample: boolean;
}

export const sha256 = (buf: Uint8Array | string) => createHash('sha256').update(buf).digest('hex');

export function runDir(test: string, contender: string, attempt: number): string {
  return join('runs', test, contender, String(attempt));
}

export function resolveTests(dir: string, ranking: RankingT, issues: Issue[] = []): ResolvedTest[] {
  const out: ResolvedTest[] = [];
  ranking.tests.forEach((t, index) => {
    const path = `tests[${index}]`;
    if (t.use) {
      const reg = REGISTRY_TESTS[t.use];
      if (!reg) {
        issues.push({ severity: 'error', file: 'ranking.yaml', path: `${path}.use`, rule: 'ref.unknown_registry_test', message: `unknown registry test "${t.use}"`, suggestion: `known tests: ${Object.keys(REGISTRY_TESTS).join(', ')}; or write your own test with id + prompt + category` });
        return;
      }
      out.push({ id: t.id ?? reg.id, title: t.title ?? reg.title, category: reg.category, prompt: reg.prompt, prompt_sha256: reg.prompt_sha256, attempts: t.attempts, selection: t.selection, use: t.use, credit: reg.author, index });
      return;
    }
    const promptFile = join(dir, t.prompt!);
    if (!existsSync(promptFile)) {
      issues.push({ severity: 'error', file: 'ranking.yaml', path: `${path}.prompt`, rule: 'ref.missing_file', message: `prompt file "${t.prompt}" not found`, suggestion: `create ${t.prompt} with the exact prompt text` });
      return;
    }
    const prompt = readFileSync(promptFile, 'utf8').trim();
    out.push({ id: t.id!, title: t.title ?? t.id!, category: t.category!, prompt, prompt_sha256: sha256(prompt), attempts: t.attempts, selection: t.selection, index });
  });
  return out;
}

function listRunFiles(dir: string): string[] {
  const root = join(dir, 'runs');
  const out: string[] = [];
  if (!existsSync(root)) return out;
  const walk = (d: string, depth: number) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) {
        if (depth < 3) walk(full, depth + 1);
      } else if (depth === 3 && name === 'run.json') out.push(full);
    }
  };
  walk(root, 0);
  return out;
}

export function loadProject(dir: string): Project {
  const issues: Issue[] = [];
  const p: Project = { dir, ranking: null, tests: [], runs: [], judgments: [], methodology: '', issues, isSample: false };
  const rankingFile = join(dir, 'ranking.yaml');
  if (!existsSync(rankingFile)) {
    issues.push({ severity: 'error', file: 'ranking.yaml', path: '', rule: 'file.missing', message: `no ranking.yaml in ${dir}`, suggestion: 'run `npx create-my-ai-leaderboard <folder> --template pelican --yes` or pass the ranking folder' });
    return p;
  }
  const doc = parseDocument(readFileSync(rankingFile, 'utf8'));
  if (doc.errors.length) {
    for (const e of doc.errors) issues.push({ severity: 'error', file: 'ranking.yaml', path: '', rule: 'yaml.syntax', message: e.message.split('\n')[0]! });
    return p;
  }
  const parsed = Ranking.safeParse(doc.toJS());
  if (!parsed.success) {
    issues.push(...zodIssues('ranking.yaml', parsed.error, doc.toJS()));
    return p;
  }
  const r = parsed.data;
  p.ranking = r;

  if (r.author.x === '@example' || r.author.x === 'example' || r.author.github === 'example') issues.push({ severity: 'warning', file: 'ranking.yaml', path: 'author', rule: 'author.example', message: 'author is still the template placeholder', suggestion: 'set author.x, author.github or author.bluesky to your own account' });
  if (r.contenders.length === 0) issues.push({ severity: 'error', file: 'ranking.yaml', path: 'contenders', rule: 'contenders.empty', message: 'no contenders yet', suggestion: 'import your files: my-ai-leaderboard import <folder> --add-contenders --interface <api|chat-app|agent:name@version>' });

  // Unique ids and references inside ranking.yaml.
  for (const [list, name] of [[r.contenders, 'contenders'], [r.criteria, 'criteria']] as const) {
    const seen = new Set<string>();
    list.forEach((x, i) => {
      if (seen.has(x.id)) issues.push({ severity: 'error', file: 'ranking.yaml', path: `${name}[${i}].id`, rule: 'id.duplicate', message: `duplicate id "${x.id}"`, suggestion: 'give each entry a unique id' });
      seen.add(x.id);
    });
  }
  r.criteria.forEach((c, i) => {
    if (c.maps_to && !REGISTRY_CRITERION_IDS.has(c.maps_to)) issues.push({ severity: 'error', file: 'ranking.yaml', path: `criteria[${i}].maps_to`, rule: 'ref.unknown_criterion', message: `unknown registry criterion "${c.maps_to}"`, suggestion: 'remove maps_to to keep it local, or use e.g. canon/overall.preference' });
  });
  r.contenders.forEach((c, i) => {
    for (const pr of modelIdProblems(c.model)) issues.push({ severity: pr.severity, file: 'ranking.yaml', path: `contenders[${i}].model`, rule: pr.rule, message: pr.message, suggestion: pr.suggestion });
  });
  issues.push(...modelIdentityIssues(r.contenders));
  if (r.page?.blocks && !r.page.blocks.includes('methodology')) {
    issues.push({ severity: 'error', file: 'ranking.yaml', path: 'page.blocks', rule: 'page.methodology_required', message: 'the methodology block cannot be removed', suggestion: 'add "methodology" to page.blocks' });
  }

  p.tests = resolveTests(dir, r, issues);
  const testIds = new Set<string>();
  for (const t of p.tests) {
    if (testIds.has(t.id)) issues.push({ severity: 'error', file: 'ranking.yaml', path: `tests[${t.index}]`, rule: 'id.duplicate', message: `two tests resolve to id "${t.id}"`, suggestion: 'set a distinct "id" on one of them' });
    testIds.add(t.id);
  }
  const testById = new Map(p.tests.map((t) => [t.id, t]));
  const contenderIds = new Set(r.contenders.map((c) => c.id));
  const criterionIds = new Set(r.criteria.map((c) => c.id));

  // methodology.md
  const mFile = join(dir, 'methodology.md');
  p.methodology = existsSync(mFile) ? readFileSync(mFile, 'utf8').trim() : '';
  if (!p.methodology) issues.push({ severity: 'error', file: 'methodology.md', path: '', rule: 'methodology.required', message: 'methodology.md is missing or empty', suggestion: 'describe how you ran the tests: where, which settings, how many attempts, how you judged' });

  // Runs
  const samples = sampleHashes();
  for (const file of listRunFiles(dir)) {
    const rel = relative(dir, file);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      issues.push({ severity: 'error', file: rel, path: '', rule: 'json.syntax', message: (e as Error).message });
      continue;
    }
    const res = Run.safeParse(raw);
    if (!res.success) {
      issues.push(...zodIssues(rel, res.error, raw));
      continue;
    }
    const run = res.data;
    const [, tDir, cDir, nDir] = rel.split(/[\\/]/);
    if (run.test !== tDir || run.contender !== cDir || String(run.attempt) !== nDir) {
      issues.push({ severity: 'error', file: rel, path: '', rule: 'run.path_mismatch', message: `run.json says ${run.test}/${run.contender}/${run.attempt} but lives in runs/${tDir}/${cDir}/${nDir}`, suggestion: 'move the folder or fix test/contender/attempt' });
      continue;
    }
    const test = testById.get(run.test);
    if (!test) issues.push({ severity: 'error', file: rel, path: 'test', rule: 'ref.unknown_test', message: `unknown test "${run.test}"`, suggestion: `tests: ${[...testById.keys()].join(', ')}` });
    if (!contenderIds.has(run.contender)) issues.push({ severity: 'error', file: rel, path: 'contender', rule: 'ref.unknown_contender', message: `unknown contender "${run.contender}"`, suggestion: `add it to contenders in ranking.yaml (id: ${run.contender}, model, interface)` });
    if (test && run.attempt > test.attempts) issues.push({ severity: 'error', file: rel, path: 'attempt', rule: 'run.too_many_attempts', message: `attempt ${run.attempt} but test "${test.id}" declares attempts: ${test.attempts}`, suggestion: `raise tests[${test.index}].attempts or remove the extra attempt` });
    if (test && run.prompt_sha256 && run.prompt_sha256 !== test.prompt_sha256) issues.push({ severity: 'error', file: rel, path: 'prompt_sha256', rule: 'run.prompt_mismatch', message: 'prompt_sha256 does not match the test prompt', suggestion: 'a different prompt is a different test: create your own test, or fix the hash' });
    if (run.status === 'ok' && run.artifacts.length === 0) issues.push({ severity: 'error', file: rel, path: 'artifacts', rule: 'run.ok_without_artifact', message: 'status is ok but there are no artifacts', suggestion: 'add the artifact, or set status to failed / refused / timeout / invalid / truncated' });
    const checkFile = (relPath: string, expectSha: string | undefined, where: string, what: string): Buffer | null => {
      const af = join(file, '..', relPath);
      if (!existsSync(af)) {
        issues.push({ severity: 'error', file: rel, path: where, rule: 'artifact.missing', message: `${what} "${relPath}" not found`, suggestion: 'restore the file or remove it from run.json' });
        return null;
      }
      const buf = readFileSync(af);
      if (expectSha !== undefined && sha256(buf) !== expectSha) issues.push({ severity: 'error', file: rel, path: where.replace(/\.path$/, '.sha256'), rule: 'artifact.hash_mismatch', message: `"${relPath}" does not match its sha256`, suggestion: `if the change is intended, set sha256 to ${sha256(buf)}` });
      return buf;
    };
    run.artifacts.forEach((a, i) => {
      const at = `artifacts[${i}]`;
      if (a.type === 'link') {
        const embeddable = (EMBEDDABLE as readonly string[]).includes(a.platform);
        if (a.preview) {
          const buf = checkFile(a.preview.path, a.preview.sha256, `${at}.preview.path`, 'preview image');
          if (buf && checkMedia(buf).type !== 'image') issues.push({ severity: 'error', file: rel, path: `${at}.preview.path`, rule: 'artifact.preview_not_image', message: `preview "${a.preview.path}" is not a PNG, JPEG, WebP or GIF image` });
        } else if (a.playable) {
          issues.push({ severity: 'error', file: rel, path: `${at}.preview`, rule: 'artifact.preview_required', message: 'a playable result needs an image of it, shown until the visitor opens it', suggestion: 'save a screenshot next to run.json and set preview: { path, sha256 } (or re-record with --image)' });
        } else if (!embeddable) {
          issues.push({ severity: 'error', file: rel, path: `${at}.preview`, rule: 'artifact.preview_required', message: `${a.platform} posts cannot be embedded, so an image of the result is required`, suggestion: 'save a screenshot next to run.json and set preview: { path, sha256 } (or re-record with --image)' });
        }
        if (embeddable && !embedUrl(a.platform, a.url)) issues.push({ severity: 'warning', file: rel, path: `${at}.url`, rule: 'artifact.not_embeddable', message: `cannot build an embed for ${a.url}`, suggestion: 'use the link to the post itself (…/status/…, youtube.com/watch?v=…, reddit.com/r/…/comments/…)' });
        const detected = detectPlatform(a.url);
        if (detected !== a.platform && detected !== 'other') issues.push({ severity: 'error', file: rel, path: `${at}.platform`, rule: 'artifact.platform_mismatch', message: `platform is "${a.platform}" but the URL is on ${detected}`, suggestion: `set platform: ${detected}` });
        return;
      }
      const buf = checkFile(a.path, a.sha256, `${at}.path`, 'artifact');
      if (!buf) return;
      if (samples.has(a.sha256)) p.isSample = true;
      if (a.type === 'svg') {
        const c = checkSvg(buf);
        if (run.status === 'ok' && c.status !== 'ok') issues.push({ severity: 'error', file: rel, path: 'status', rule: 'artifact.invalid_svg', message: `"${a.path}" is not a valid SVG (${c.reason}) but status is ok`, suggestion: `set status to "${c.status}": a failure is a result and loses to any valid attempt` });
        if (run.status === 'ok') for (const w of c.warnings) issues.push({ severity: 'warning', file: rel, path: at, rule: 'artifact.svg_warning', message: w });
      } else {
        const c = checkMedia(buf);
        if (run.status === 'ok' && c.status !== 'ok') issues.push({ severity: 'error', file: rel, path: 'status', rule: 'artifact.invalid_media', message: `"${a.path}" is not valid (${c.reason}) but status is ok`, suggestion: `set status to "${c.status}": a failure is a result` });
        else if (c.type && c.type !== a.type) issues.push({ severity: 'error', file: rel, path: `${at}.type`, rule: 'artifact.type_mismatch', message: `"${a.path}" is ${c.type === 'image' ? 'an image' : 'a video'} but type is "${a.type}"`, suggestion: `set type: ${c.type}` });
        for (const w of c.warnings) issues.push({ severity: 'warning', file: rel, path: at, rule: 'artifact.media_warning', message: w });
        if (a.poster) {
          if (a.type !== 'video') issues.push({ severity: 'error', file: rel, path: `${at}.poster`, rule: 'artifact.poster_not_video', message: 'only videos have a poster' });
          const pb = checkFile(a.poster, undefined, `${at}.poster`, 'poster');
          if (pb && checkMedia(pb).type !== 'image') issues.push({ severity: 'error', file: rel, path: `${at}.poster`, rule: 'artifact.poster_not_image', message: `poster "${a.poster}" is not an image` });
        }
      }
    });
    if (run.evidence.level !== 'N0' && run.status === 'ok' && run.artifacts.length && run.artifacts.every((a) => a.type === 'link')) {
      issues.push({ severity: 'error', file: rel, path: 'evidence.level', rule: 'evidence.link_only', message: `${run.evidence.level} needs the original result file; a link to a post can change or disappear`, suggestion: 'add the original file, or set evidence.level to N0' });
    }
    const ev = run.evidence;
    if (ev.level === 'N3') issues.push({ severity: 'error', file: rel, path: 'evidence.level', rule: 'evidence.n3_unavailable', message: 'N3 needs a verified CI attestation, which this version cannot check yet', suggestion: 'use N2 or lower' });
    if (ev.level === 'N2' && (!ev.raw || !existsSync(join(file, '..', ev.raw)))) issues.push({ severity: 'error', file: rel, path: 'evidence.raw', rule: 'evidence.n2_needs_raw', message: 'N2 needs the raw API response saved next to run.json', suggestion: 'save it and set evidence.raw, or lower evidence.level to N1/N0' });
    if (ev.level === 'N1' && (!ev.transcript_url || !run.prompt_sha256)) issues.push({ severity: 'error', file: rel, path: 'evidence', rule: 'evidence.n1_needs_transcript', message: 'N1 needs transcript_url (link to the conversation) and prompt_sha256', suggestion: 'add them, or set evidence.level to N0' });
    if ((run.recorded_by ?? '').startsWith('template:')) p.isSample = true;
    p.runs.push({ file: rel, data: run });
  }

  // Selection
  for (const t of p.tests) {
    if (t.selection === 'first') continue;
    for (const c of r.contenders) {
      const runs = p.runs.filter((x) => x.data.test === t.id && x.data.contender === c.id);
      const sel = runs.filter((x) => x.data.selected);
      if (runs.length && sel.length !== 1) issues.push({ severity: 'error', file: runs[0]!.file, path: 'selected', rule: 'selection.needs_one', message: `test "${t.id}" uses selection: ${t.selection}; contender "${c.id}" needs exactly one attempt with "selected": true (found ${sel.length})`, suggestion: 'mark the chosen attempt with "selected": true' });
    }
  }
  for (const t of p.tests) {
    for (const c of r.contenders) {
      if (!p.runs.some((x) => x.data.test === t.id && x.data.contender === c.id)) issues.push({ severity: 'warning', file: 'ranking.yaml', path: 'contenders', rule: 'contender.no_runs', message: `contender "${c.id}" has no attempt for test "${t.id}" and is left out of it`, suggestion: `record one: my-ai-leaderboard record --test ${t.id} --contender ${c.id} --file <artifact>` });
    }
  }

  // Judgments
  const jFile = join(dir, 'judgments.jsonl');
  const runKeys = new Set(p.runs.map((x) => `${x.data.test}/${x.data.contender}#${x.data.attempt}`));
  if (existsSync(jFile)) {
    readFileSync(jFile, 'utf8').split('\n').forEach((lineText, i) => {
      const line = i + 1;
      if (!lineText.trim()) return;
      const where = `judgments.jsonl:${line}`;
      let raw: unknown;
      try {
        raw = JSON.parse(lineText);
      } catch (e) {
        issues.push({ severity: 'error', file: where, path: '', rule: 'json.syntax', message: (e as Error).message });
        return;
      }
      const res = Judgment.safeParse(raw);
      if (!res.success) {
        issues.push(...zodIssues(where, res.error, raw));
        return;
      }
      const j = res.data;
      if (!testById.has(j.test)) issues.push({ severity: 'error', file: where, path: 'test', rule: 'ref.unknown_test', message: `unknown test "${j.test}"` });
      if (!criterionIds.has(j.criterion)) issues.push({ severity: 'error', file: where, path: 'criterion', rule: 'ref.unknown_criterion', message: `unknown criterion "${j.criterion}"`, suggestion: `criteria: ${[...criterionIds].join(', ')}` });
      for (const side of ['a', 'b'] as const) {
        if (!runKeys.has(`${j.test}/${j[side]}`)) issues.push({ severity: 'error', file: where, path: side, rule: 'ref.unknown_attempt', message: `no attempt "${j[side]}" for test "${j.test}"` });
      }
      if (j.a.split('#')[0] === j.b.split('#')[0]) issues.push({ severity: 'error', file: where, path: 'b', rule: 'judgment.same_contender', message: 'a and b are the same contender' });
      if (j.judge.startsWith('sample:')) p.isSample = true;
      p.judgments.push({ line, data: j });
    });
  }
  if (p.isSample) issues.push({ severity: 'warning', file: 'ranking.yaml', path: '', rule: 'data.sample', message: 'example data from the template is still present; the page shows an "Example data" badge', suggestion: 'run `my-ai-leaderboard remove-examples --yes` once you have your own results' });

  issues.push(...lockIssues(dir));
  return p;
}

export const hasErrors = (issues: Issue[]) => issues.some((i) => i.severity === 'error');
