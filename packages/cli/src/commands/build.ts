// build: ranking folder -> static site (index.html, app.js, fonts, artifacts)
// + ranking.json. Refuses to build invalid data.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderPage, renderMarkdown, type PageModel, type TestModel, type BattleModel, type BattleRow } from '@my-ai-leaderboard/site';
import { SPEC_VERSION, type ContenderT } from '@my-ai-leaderboard/spec';
import { artifactUrl, artifactFiles, mediaOf, blindable } from '../media.ts';
import { renderOg } from '../og.ts';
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
    const meta = [setupLabel(first.contender), `attempt ${d.attempt} of ${res.test.attempts}`];
    if (d.latency_s !== undefined) meta.push(fmtTime(d.latency_s));
    if (d.usage?.cost_usd !== undefined) meta.push(fmtUsd(d.usage.cost_usd));
    highlight = { name: displayName(first.contender), meta: meta.join(' · '), media: mediaOf(d, `${res.test.title}, by ${displayName(first.contender)} (1st place)`)! };
  }
  // Gallery and comparator follow the order of ranking.yaml, not the ranking.
  const ordered = r.contenders.map((c) => res.rows.find((x) => x.contender.id === c.id)).filter((x) => x !== undefined);
  const gallery = ordered.map((row) => {
    const d = row.run.data;
    const name = displayName(row.contender);
    const media = mediaOf(d, `${res.test.title}, by ${name}`);
    const note = row.ok
      ? d.latency_s !== undefined ? fmtTime(d.latency_s) : d.usage?.output_tokens !== undefined ? `${d.usage.output_tokens.toLocaleString('en-US')} tokens` : ''
      : d.usage?.output_tokens !== undefined ? `${Math.round(d.usage.output_tokens / 1000)}k tokens` : d.latency_s !== undefined ? fmtTime(d.latency_s) : '';
    return row.ok && media
      ? { name, ok: true, media, note }
      : { name, ok: false, note, failTitle: STATUS_LABEL[d.status] ?? 'Failed', failNote: d.note ?? 'no valid result' };
  });
  const items = ordered.flatMap((row) => {
    const media = row.ok ? mediaOf(row.run.data, 'result') : undefined;
    return blindable(media) ? [{ key: targetOf(row.run.data), media, name: displayName(row.contender) }] : [];
  });
  const costs = ordered
    .filter((row) => row.run.data.usage?.cost_usd !== undefined || row.run.data.latency_s !== undefined)
    .map((row) => {
      const d = row.run.data;
      const parts: string[] = [];
      if (d.usage?.cost_usd !== undefined) parts.push(fmtUsd(d.usage.cost_usd));
      if (d.latency_s !== undefined) parts.push(fmtTime(d.latency_s));
      if (!row.ok) parts.push('no result');
      return { name: `${displayName(row.contender)} · ${setupLabel(row.contender).split(' · ')[0]}`, val: parts.join(' · ') };
    });
  return {
    id: res.test.id,
    title: res.test.title,
    shortLabel: res.test.title.split(',')[0]!,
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

/** Two contenders: who won each test, and how sure we can be. */
function battleModel(p: Project, results: TestResult[]): BattleModel {
  const r = p.ranking!;
  const [L, R] = [r.contenders[0]!, r.contenders[1]!];
  const side = (c: ContenderT) => ({ name: displayName(c), setup: setupLabel(c), mark: mark(displayName(c)), color: PALETTE[r.contenders.indexOf(c) % PALETTE.length]! });
  const wins = { left: 0, right: 0, ties: 0, undecided: 0 };
  const judgesAll = new Set<string>();
  let blindVotes = 0;
  let openVotes = 0;
  const rows: BattleRow[] = [];
  const compare: BattleModel['compare'] = [];
  for (const res of results) {
    const rowOf = (c: ContenderT) => res.rows.find((x) => x.contender.id === c.id);
    const cell = (c: ContenderT): BattleRow['left'] => {
      const row = rowOf(c);
      const d = row?.run.data;
      if (!row || !d) return { failTitle: 'Not run', failNote: 'no attempt recorded', note: '' };
      const media = row.ok ? mediaOf(d, `${res.test.title}, by ${displayName(c)}`) : undefined;
      const note = [d.latency_s !== undefined ? fmtTime(d.latency_s) : '', d.usage?.cost_usd !== undefined ? fmtUsd(d.usage.cost_usd) : ''].filter(Boolean).join(' · ');
      return media ? { media, note } : { failTitle: STATUS_LABEL[d.status] ?? 'Failed', failNote: d.note ?? 'no valid result', note };
    };
    const lr = rowOf(L);
    const rr = rowOf(R);
    let winner: BattleRow['winner'] = 'none';
    let detail: string;
    const lOk = !!lr?.ok;
    const rOk = !!rr?.ok;
    if (lOk !== rOk) {
      winner = lOk ? 'left' : 'right';
      detail = `${displayName(lOk ? R : L)} has no valid result`;
    } else if (!lOk) {
      detail = !lr && !rr ? 'Not run yet' : 'Neither has a valid result';
    } else {
      const ta = targetOf(lr!.run.data);
      const tb = targetOf(rr!.run.data);
      let l = 0;
      let rt = 0;
      let t = 0;
      for (const { data: j } of p.judgments) {
        if (j.test !== res.test.id || j.criterion !== res.criterion.id) continue;
        const pair = new Set([j.a, j.b]);
        if (!pair.has(ta) || !pair.has(tb)) continue;
        judgesAll.add(j.judge);
        if (j.blind) blindVotes++;
        else openVotes++;
        if (j.winner === 'tie') t++;
        else if ((j.winner === 'a' ? j.a : j.b) === ta) l++;
        else rt++;
      }
      const n = l + rt + t;
      if (!n) detail = 'Not judged yet';
      else {
        const lw = l + t / 2;
        const rw = rt + t / 2;
        winner = lw > rw ? 'left' : rw > lw ? 'right' : 'tie';
        const votes = `${n} vote${n === 1 ? '' : 's'}`;
        const ties = t ? `, ${t} tie${t === 1 ? '' : 's'}` : '';
        detail = winner === 'tie' ? `Tied: ${l}–${rt}${ties} in ${votes}` : `${displayName(winner === 'left' ? L : R)} won ${Math.max(l, rt)}–${Math.min(l, rt)}${ties} in ${votes}`;
      }
      const li = mediaOf(lr!.run.data, 'result');
      const ri = mediaOf(rr!.run.data, 'result');
      if (blindable(li) && blindable(ri)) compare.push({ test: res.test.id, title: res.test.title, items: [{ key: ta, media: li, name: displayName(L) }, { key: tb, media: ri, name: displayName(R) }] });
    }
    if (winner === 'left') wins.left++;
    else if (winner === 'right') wins.right++;
    else if (winner === 'tie') wins.ties++;
    else wins.undecided++;
    rows.push({ testId: res.test.id, title: res.test.title, prompt: res.test.prompt, left: cell(L), right: cell(R), winner, detail });
  }
    const total = results.length;
  const decided = wins.left + wins.right;
  const lead = wins.left === wins.right ? null : wins.left > wins.right ? L : R;
  const leadWins = Math.max(wins.left, wins.right);
  const extra = [wins.ties ? `${wins.ties} tied` : '', wins.undecided ? `${wins.undecided} without a winner` : ''].filter(Boolean).join(', ');
  const headline = lead
    ? `${displayName(lead)} won ${leadWins} of ${total} test${total === 1 ? '' : 's'}${extra ? ` (${extra})` : ''}`
    : `Even: ${wins.left}–${wins.right} over ${total} test${total === 1 ? '' : 's'}${extra ? ` (${extra})` : ''}`;
  let interval: string | undefined;
  let caution: string | undefined;
  if (decided && lead) {
    const [lo, hi] = wilson(leadWins, decided);
    interval = `${displayName(lead)} won ${Math.round((100 * leadWins) / decided)}% of the tests with a winner (95% interval ${Math.round(100 * lo)}–${Math.round(100 * hi)}%).`;
    const pv = signTest(leadWins, decided);
    if (pv >= 0.05) caution = `With ${decided} test${decided === 1 ? '' : 's'} decided, this lead could be chance (sign test p = ${pv < 0.01 ? pv.toFixed(3) : pv.toFixed(2)}). Add more tests to be sure.`;
  }
  const judges = [...judgesAll];
  const samples = judges.some((j) => j.startsWith('sample:'));
  const people = judges.filter((j) => j.startsWith('human:')).length;
  const judging = !judges.length
    ? 'No votes yet: a missing or failed result decides a test on its own.'
    : samples
      ? 'Votes are made-up example data.'
      : `${openVotes && !blindVotes ? 'Judged with names visible (not blind)' : openVotes ? `Judged partly blind (${blindVotes} blind, ${openVotes} with names visible)` : 'Judged blind'} by ${people === judges.length ? `${people} ${people === 1 ? 'person' : 'people'}` : `${judges.length} judges`}.`;
  return { left: side(L), right: side(R), wins, headline, interval, caution, judging, rows, compare };
}

/** Wilson score interval for k successes in n trials (95%). */
export function wilson(k: number, n: number): [number, number] {
  const z = 1.959964;
  const ph = k / n;
  const den = 1 + (z * z) / n;
  const c = (ph + (z * z) / (2 * n)) / den;
  const h = (z * Math.sqrt((ph * (1 - ph)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/** Two-sided exact sign test: p of a split at least this uneven by chance. */
export function signTest(k: number, n: number): number {
  const lo = Math.min(k, n - k);
  let p = 0;
  let c = 1;
  for (let i = 0; i <= n; i++) {
    if (i <= lo) p += c;
    c = (c * (n - i)) / (i + 1);
  }
  return Math.min(1, (2 * p) / 2 ** n);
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
    const open = p.judgments.filter((j) => j.data.test === t.id && !j.data.blind).length;
    const kind = open === 0 ? 'blind pairwise' : open === res.judgmentsUsed ? 'pairwise (names visible, not blind)' : `pairwise (${open} with names visible)`;
    const votes = res.judgmentsUsed ? `${res.judgmentsUsed} ${kind} judgment${res.judgmentsUsed === 1 ? '' : 's'} by ${who}.` : 'No votes yet.';
    out.push(`<strong>${escapeText(t.title)}:</strong> ${t.attempts} attempt${t.attempts === 1 ? '' : 's'} per contender, ${sel}. ${votes}${rep} A failed attempt loses to every valid one.`);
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
    runs: p.runs.map((x) => ({ ...x.data, artifacts: x.data.artifacts.map((a) => (a.type === 'link' ? { ...a, ...(a.preview ? { preview: { ...a.preview, url: artifactUrl(x.data, a.preview.path) } } : {}) } : { ...a, url: artifactUrl(x.data, a.path) })) })),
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
  /** Public URL of the site, for absolute og:image / og:url. */
  siteUrl?: string;
  /** Skip rendering og.png (it needs a Chrome or Chromium binary). */
  og?: boolean;
}

/** Loads the ranking and computes everything the page shows. Throws on invalid data. */
export function pageModel(dir: string, o: { siteUrl?: string } = {}) {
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
  const siteUrl = (o.siteUrl || r.site?.url || '').replace(/\/?$/, '/');
  const hasSite = siteUrl !== '/';
  const layout = r.page?.layout === 'battle' || (r.page?.layout !== 'leaderboard' && r.contenders.length === 2) ? 'battle' : 'leaderboard';
  if (layout === 'battle' && r.contenders.length !== 2) throw new CliError(EXIT.INVALID, `page.layout is battle but there are ${r.contenders.length} contenders`, 'a battle compares exactly two contenders; use layout: leaderboard');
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
    layout,
    tests: results.map((res) => testModel(p, res)),
    ...(layout === 'battle' ? { battle: battleModel(p, results) } : {}),
    ...(hasSite ? { siteUrl, ogImage: `${siteUrl}og.png` } : {}),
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
  return { p, results, date, model, layout, siteUrl, hasSite };
}

export async function build(dir: string, o: BuildOptions) {
  const { p, results, date, model, layout, siteUrl, hasSite } = pageModel(dir, o);
  const css = readFileSync(siteAsset('styles.css'), 'utf8');
  const out = resolve(dir, o.out ?? 'dist');
  const files = ['index.html', 'ranking.json', 'assets/app.js', 'assets/fonts/*', ...p.runs.flatMap((x) => x.data.artifacts.flatMap(artifactFiles).map((f) => artifactUrl(x.data, f)))];
  const warnings = p.issues.filter((i) => i.severity === 'warning');
  let og: { file?: string; skipped?: string } = {};
  if (!o.dryRun) {
    if (resolve(out) === resolve(dir)) throw new CliError(EXIT.USAGE, '--out cannot be the ranking folder itself');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(join(out, 'assets'), { recursive: true });
    writeFileSync(join(out, 'index.html'), renderPage(model, css));
    writeFileSync(join(out, 'ranking.json'), JSON.stringify(rankingJson(p, results, date), null, 2) + '\n');
    cpSync(siteAsset('app.js'), join(out, 'assets/app.js'));
    cpSync(siteAsset('fonts'), join(out, 'assets/fonts'), { recursive: true });
    for (const x of p.runs) {
      for (const f of x.data.artifacts.flatMap(artifactFiles)) {
        const src = join(dir, 'runs', x.data.test, x.data.contender, String(x.data.attempt), f);
        const dst = join(out, 'runs', x.data.test, x.data.contender, String(x.data.attempt), f);
        mkdirSync(join(dst, '..'), { recursive: true });
        cpSync(src, dst);
      }
    }
    writeFileSync(join(out, '.nojekyll'), '');
    og = o.og === false ? { skipped: 'disabled with --no-og' } : await renderOg(out, model, css);
    if (og.file) files.push('og.png');
    else if (og.skipped && o.og !== false) warnings.push({ severity: 'warning', file: '', path: '', rule: 'og.skipped', message: `og.png not made: ${og.skipped}`, suggestion: 'install Chrome or Chromium, or set CHROME_PATH; pages still work without a preview image' });
    if (!hasSite) warnings.push({ severity: 'warning', file: 'ranking.yaml', path: 'site.url', rule: 'og.no_site_url', message: 'links to this page will have no preview image: the site URL is unknown', suggestion: 'pass --site-url https://you.github.io/repo/ (the GitHub Pages workflow does it), or set site.url in ranking.yaml' });
  }
  return {
    out,
    files,
    layout,
    og_image: og.file ? (hasSite ? `${siteUrl}og.png` : 'og.png') : null,
    warnings,
    example_data: p.isSample,
    trust_level: model.trust.level,
    tests: results.map((res) => ({ test: res.test.id, judgments: res.judgmentsUsed, leaderboard: res.rows.map((row) => ({ rank: row.rank, contender: row.contender.id, score: round(row.est.score), lo: round(row.est.lo), hi: round(row.est.hi) })) })),
  };
}
