// build: ranking folder -> static site (index.html, app.js, fonts, artifacts)
// + ranking.json. Refuses to build invalid data.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderPage, renderMarkdown, type PageModel, type TestModel } from '@my-ai-leaderboard/site';
import { SPEC_VERSION, type ContenderT } from '@my-ai-leaderboard/spec';
import { loadProject, hasErrors, type Project } from '../project.ts';
import { computeResults, setupLabel, trustLevel, targetOf, type TestResult } from '../results.ts';
import { CliError, EXIT } from '../errors.ts';
import { GENERATOR } from '../version.ts';
import { siteAsset } from '../assets.ts';
import { loadIndex } from '../models.ts';

const PALETTE = ['#16181D', '#2F6FEB', '#7B5CD6', '#12A150', '#B8860B', '#9A2A12', '#0E7490', '#BE185D', '#4D7C0F', '#6D28D9'];

export const TRUST: Record<string, { label: string; explain: string }> = {
  N0: { label: 'N0 · Declared', explain: 'Artifacts as provided by the author, without a link to the original conversation.' },
  N1: { label: 'N1 · Documented', explain: 'Original artifacts, exact prompt, link to the conversation and declared selection.' },
  N2: { label: 'N2 · Reproducible', explain: 'Run through an API with parameters, raw responses and hashes saved.' },
  N3: { label: 'N3 · Verified', explain: 'Run in public CI with a signed provenance attestation.' },
};

const STATUS_LABEL: Record<string, string> = {
  failed: 'Failed', refused: 'Refused', timeout: 'Timed out', invalid: 'Invalid output', truncated: 'Truncated output',
};

const SELECTION_NOTE: Record<string, string> = {
  first: 'First attempt of each contender · selection: first',
  best_of_n: 'Best of the attempts, chosen by the author · selection: best_of_n',
  author_pick: "Author's pick among the attempts · selection: author_pick",
};

export function displayName(c: ContenderT): string {
  return c.name ?? c.id;
}

function mark(name: string): string {
  const words = name.trim().split(/\s+/);
  const last = words[words.length - 1] ?? '';
  if (words.length > 1 && last.length <= 2) return last.toUpperCase();
  return (name.trim()[0] ?? '?').toUpperCase();
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

/** Text colour on the accent: whichever of ink / white contrasts more. */
export function inkOn(accent: string): string {
  const L = luminance(accent);
  const withInk = (L + 0.05) / (luminance('#16181D') + 0.05);
  const withWhite = 1.05 / (L + 0.05);
  return withInk >= withWhite ? '#16181D' : '#FFFFFF';
}

const fmtUsd = (n: number) => `${n < 0.01 && n > 0 ? n.toFixed(3) : n.toFixed(2)} USD`;
export function fmtTime(s: number): string {
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}

function artifactUrl(run: { test: string; contender: string; attempt: number }, path: string): string {
  return `runs/${encodeURIComponent(run.test)}/${encodeURIComponent(run.contender)}/${run.attempt}/${encodeURIComponent(path)}`;
}

function testModel(p: Project, res: TestResult): TestModel {
  const r = p.ranking!;
  const colorOf = (c: ContenderT) => PALETTE[r.contenders.indexOf(c) % PALETTE.length]!;
  const rows = res.rows.map((row) => {
    const name = displayName(row.contender);
    return {
      rank: row.rank,
      mark: mark(name),
      color: colorOf(row.contender),
      name,
      setup: setupLabel(row.contender),
      ok: row.ok,
      statusLabel: row.ok ? undefined : STATUS_LABEL[row.run.data.status]?.toLowerCase(),
      lo: row.est.lo,
      hi: row.est.hi,
      score: row.est.score,
      win: row.est.winRate === null ? '—' : `${Math.round(row.est.winRate)}%`,
    };
  });
  const first = res.rows[0];
  let highlight: TestModel['highlight'];
  if (first && first.ok && first.run.data.artifacts[0]) {
    const d = first.run.data;
    const a = d.artifacts[0]!;
    const meta = [setupLabel(first.contender), `attempt ${d.attempt} of ${res.test.attempts}`];
    if (d.latency_s !== undefined) meta.push(fmtTime(d.latency_s));
    if (d.usage?.cost_usd !== undefined) meta.push(fmtUsd(d.usage.cost_usd));
    highlight = { name: displayName(first.contender), meta: meta.join(' · '), src: artifactUrl(d, a.path), alt: a.alt ?? `${res.test.title}, by ${displayName(first.contender)} (1st place)` };
  }
  // Gallery and comparator follow the order of ranking.yaml, not the ranking.
  const ordered = r.contenders.map((c) => res.rows.find((x) => x.contender.id === c.id)).filter((x) => x !== undefined);
  const gallery = ordered.map((row) => {
    const d = row.run.data;
    const a = d.artifacts[0];
    const name = displayName(row.contender);
    const note = row.ok
      ? d.latency_s !== undefined ? fmtTime(d.latency_s) : d.usage?.output_tokens !== undefined ? `${d.usage.output_tokens.toLocaleString('en-US')} tokens` : ''
      : d.usage?.output_tokens !== undefined ? `${Math.round(d.usage.output_tokens / 1000)}k tokens` : d.latency_s !== undefined ? fmtTime(d.latency_s) : '';
    return row.ok && a
      ? { name, ok: true, src: artifactUrl(d, a.path), alt: a.alt ?? `${res.test.title}, by ${name}`, note }
      : { name, ok: false, alt: '', note, failTitle: STATUS_LABEL[d.status] ?? 'Failed', failNote: d.note ?? 'no valid artifact' };
  });
  const items = ordered.filter((row) => row.ok && row.run.data.artifacts[0]).map((row) => ({ key: targetOf(row.run.data), src: artifactUrl(row.run.data, row.run.data.artifacts[0]!.path), name: displayName(row.contender) }));
  const costs = ordered
    .filter((row) => row.run.data.usage?.cost_usd !== undefined || row.run.data.latency_s !== undefined)
    .map((row) => {
      const d = row.run.data;
      const parts: string[] = [];
      if (d.usage?.cost_usd !== undefined) parts.push(fmtUsd(d.usage.cost_usd));
      if (d.latency_s !== undefined) parts.push(fmtTime(d.latency_s));
      if (!row.ok) parts.push(`no ${res.test.category.toUpperCase()}`);
      return { name: `${displayName(row.contender)} · ${setupLabel(row.contender).split(' · ')[0]}`, val: parts.join(' · ') };
    });
  return {
    id: res.test.id,
    title: res.test.title,
    shortLabel: `${res.test.title.split(',')[0]} · ${res.test.category.toUpperCase()}`,
    criterionLabel: res.criterion.label,
    selection: res.test.selection,
    selectionNote: SELECTION_NOTE[res.test.selection]!,
    rows,
    highlight,
    gallery,
    compare: { items, criterion: res.criterion.label },
    costs,
  };
}

function methodologySummary(p: Project, results: TestResult[]): string[] {
  const out: string[] = [];
  for (const res of results) {
    const t = res.test;
    const sel = t.selection === 'first' ? 'the first one counts' : t.selection === 'best_of_n' ? 'the author picked the best one' : 'the author picked one';
    const judges = res.judges.length;
    const humans = res.judges.filter((j) => j.startsWith('human:')).length;
    const samples = res.judges.filter((j) => j.startsWith('sample:')).length;
    const who = samples ? 'made-up example votes' : `${judges} judge${judges === 1 ? '' : 's'}${humans === judges ? '' : ` (${humans} human)`}`;
    const rep = res.repeatsConsistent.total ? ` Repeated pairs with sides swapped got the same answer ${res.repeatsConsistent.agree} of ${res.repeatsConsistent.total} times.` : '';
    out.push(
      `<strong>${escapeText(t.title)}:</strong> ${t.attempts} attempt${t.attempts === 1 ? '' : 's'} per contender, ${sel}. ${res.judgmentsUsed} blind pairwise judgment${res.judgmentsUsed === 1 ? '' : 's'} by ${who}.${rep} A failed attempt loses to every valid one.`,
    );
  }
  const lvl = trustLevel(p);
  out.push(`Strength is a Bradley-Terry estimate (ties count half), shown as the expected win rate against the others, with a 95% bootstrap interval. Evidence level: ${TRUST[lvl]!.label} — ${TRUST[lvl]!.explain.toLowerCase()}`);
  return out;
}

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function disclosuresText(p: Project): string {
  const d = p.ranking!.disclosures;
  const parts: string[] = [];
  parts.push(d.early_access.length ? `early access from ${d.early_access.join(', ')}` : 'no early access');
  parts.push(d.sponsored ? 'sponsored' : 'not sponsored');
  if (d.affiliation) parts.push(`affiliation: ${d.affiliation}`);
  let s = parts.join(', ');
  s = s[0]!.toUpperCase() + s.slice(1) + '.';
  if (d.notes) s += ` ${d.notes}`;
  return s;
}

function authorInfo(p: Project): { label: string; url?: string } {
  const a = p.ranking!.author;
  if (a.x) {
    const h = a.x.replace(/^@/, '');
    return { label: a.name ?? `@${h}`, url: `https://x.com/${h}` };
  }
  if (a.github) return { label: a.name ?? a.github, url: `https://github.com/${a.github}` };
  if (a.bluesky) return { label: a.name ?? `@${a.bluesky}`, url: `https://bsky.app/profile/${a.bluesky}` };
  return { label: a.name ?? 'anonymous', url: a.url };
}

export function buildDate(): Date {
  const epoch = process.env.SOURCE_DATE_EPOCH;
  return epoch ? new Date(Number(epoch) * 1000) : new Date();
}

export function rankingJson(p: Project, results: TestResult[], date: Date) {
  const r = p.ranking!;
  return {
    spec: SPEC_VERSION,
    generator: GENERATOR,
    generated_at: date.toISOString(),
    example_data: p.isSample,
    title: r.title,
    author: r.author,
    license: r.license,
    disclosures: r.disclosures,
    trust_level: trustLevel(p),
    models_list: (() => { const i = loadIndex(); return i ? { source: i.source, fetched_at: i.fetched_at } : null; })(),
    contenders: r.contenders,
    criteria: r.criteria,
    judging: r.judging,
    tests: p.tests.map((t) => ({ id: t.id, use: t.use, title: t.title, category: t.category, prompt: t.prompt, prompt_sha256: t.prompt_sha256, attempts: t.attempts, selection: t.selection })),
    runs: p.runs.map((x) => ({ ...x.data, artifacts: x.data.artifacts.map((a) => ({ ...a, url: artifactUrl(x.data, a.path) })) })),
    judgments: p.judgments.map((j) => j.data),
    results: results.map((res) => ({
      test: res.test.id,
      criterion: res.criterion.id,
      method: 'bradley-terry, ties as half, weak prior, 95% percentile bootstrap (400 samples, seed 1); failures lose to every valid attempt',
      method_version: GENERATOR,
      unit: 'expected win rate (%) against the other contenders of this test, within this ranking only',
      judgments_used: res.judgmentsUsed,
      derived_failure_comparisons: res.derivedFailureComparisons,
      leaderboard: res.rows.map((row) => ({
        rank: row.rank,
        contender: row.contender.id,
        attempt: row.run.data.attempt,
        status: row.run.data.status,
        score: round(row.est.score),
        lo: round(row.est.lo),
        hi: round(row.est.hi),
        win_rate: row.est.winRate === null ? null : round(row.est.winRate),
        comparisons: row.est.n,
      })),
    })),
  };
}

const round = (n: number) => Math.round(n * 10) / 10;

export interface BuildOptions {
  out?: string;
  dryRun: boolean;
}

export function build(dir: string, o: BuildOptions) {
  const p = loadProject(dir);
  if (hasErrors(p.issues)) {
    const n = p.issues.filter((i) => i.severity === 'error').length;
    throw Object.assign(new CliError(EXIT.INVALID, `the ranking has ${n} error(s); nothing was built`, 'run `my-ai-leaderboard validate` to see them'), { issues: p.issues });
  }
  const r = p.ranking!;
  const results = computeResults(p);
  const date = buildDate();
  const blocksCfg = r.page?.blocks;
  const has = (b: string) => !blocksCfg || blocksCfg.includes(b as never);
  const accent = (r.theme?.accent ?? '#FF5A36').toUpperCase();
  const credits: PageModel['credits'] = [];
  for (const t of p.tests) if (t.credit) credits.push({ text: `${t.title.split(',')[0]} test: ${t.credit.name}`, url: t.credit.url });
  const model: PageModel = {
    title: r.title,
    description: r.description ?? `${r.title}: a personal AI model ranking judged blind, made with my-ai-leaderboard.`,
    author: authorInfo(p),
    updated: date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }),
    counts: { tests: p.tests.length, contenders: r.contenders.length },
    trust: { level: trustLevel(p), ...TRUST[trustLevel(p)]! },
    sample: p.isSample,
    accent,
    accentInk: inkOn(accent),
    tests: results.map((res) => testModel(p, res)),
    blocks: { leaderboard: has('leaderboard'), highlight: has('highlight'), gallery: has('gallery'), compare: has('compare'), cost: has('cost') },
    pairsPerSession: r.judging.pairs_per_session,
    repeatShare: r.judging.repeat_pairs,
    methodology: { summary: methodologySummary(p, results), html: renderMarkdown(p.methodology), disclosures: disclosuresText(p) },
    credits,
    license: r.license.data,
    dataUrl: 'ranking.json',
    generator: GENERATOR,
    assetBase: 'assets/',
  };
  const html = renderPage(model, readFileSync(siteAsset('styles.css'), 'utf8'));
  const out = resolve(dir, o.out ?? 'dist');
  const files = ['index.html', 'ranking.json', 'assets/app.js', 'assets/fonts/*', ...p.runs.flatMap((x) => x.data.artifacts.map((a) => artifactUrl(x.data, a.path)))];
  if (!o.dryRun) {
    if (resolve(out) === resolve(dir)) throw new CliError(EXIT.USAGE, '--out cannot be the ranking folder itself');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(join(out, 'assets'), { recursive: true });
    writeFileSync(join(out, 'index.html'), html);
    writeFileSync(join(out, 'ranking.json'), JSON.stringify(rankingJson(p, results, date), null, 2) + '\n');
    cpSync(siteAsset('app.js'), join(out, 'assets/app.js'));
    cpSync(siteAsset('fonts'), join(out, 'assets/fonts'), { recursive: true });
    for (const x of p.runs) {
      for (const a of x.data.artifacts) {
        const src = join(dir, 'runs', x.data.test, x.data.contender, String(x.data.attempt), a.path);
        const dst = join(out, 'runs', x.data.test, x.data.contender, String(x.data.attempt), a.path);
        mkdirSync(join(dst, '..'), { recursive: true });
        cpSync(src, dst);
      }
    }
    writeFileSync(join(out, '.nojekyll'), '');
  }
  return {
    out,
    files,
    warnings: p.issues.filter((i) => i.severity === 'warning'),
    example_data: p.isSample,
    trust_level: model.trust.level,
    tests: results.map((res) => ({ test: res.test.id, judgments: res.judgmentsUsed, leaderboard: res.rows.map((row) => ({ rank: row.rank, contender: row.contender.id, score: round(row.est.score), lo: round(row.est.lo), hi: round(row.est.hi) })) })),
  };
}
