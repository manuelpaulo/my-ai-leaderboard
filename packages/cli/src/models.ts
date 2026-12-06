// Model identity against models.dev (https://models.dev/api.json).
//
// - `models update` downloads the list and caches a compact index with the date
//   it was fetched. Nothing is bundled: the list changes every day.
// - validate uses the cache: an unknown id is an error with "did you mean";
//   without a cache, ids are not checked and validate says so.
// - Identity is models.dev's canonical_model_id: the maker's id
//   (anthropic/…, openai/…). A reseller's listing (azure/claude-…) is not an
//   identity: the reseller goes in `provider`.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { ALIASES } from '@my-ai-leaderboard/spec';
import { CliError, EXIT } from './errors.ts';

export const MODELS_DEV_URL = 'https://models.dev/api.json';
export const STALE_DAYS = 30;

export interface Identity {
  name: string;
  release_date?: string;
  /** How many providers serve it (used to rank suggestions). */
  served_by: number;
}

/**
 * Compact index of models.dev. `identities` are maker ids: every
 * canonical_model_id, plus entries that declare none. `redirects` maps a
 * provider's listing (reseller or older name) to its canonical id.
 */
export interface ModelIndex {
  version: 2;
  source: string;
  fetched_at: string;
  identities: Record<string, Identity>;
  redirects: Record<string, string>;
}

type ApiModel = { id?: string; name?: string; release_date?: string; canonical_model_id?: string };
type ApiJson = Record<string, { id?: string; name?: string; models?: Record<string, ApiModel> }>;

export function indexFromApi(api: ApiJson, source: string, fetchedAt: string): ModelIndex {
  const identities: Record<string, Identity> = {};
  const redirects: Record<string, string> = {};
  let n = 0;
  for (const [pid, p] of Object.entries(api)) {
    if (!p || typeof p !== 'object' || !p.models) continue;
    for (const [mid, m] of Object.entries(p.models)) {
      if (mid.includes('/')) continue; // aggregator listings such as openrouter's "anthropic/…"
      n++;
      const own = `${pid}/${mid}`;
      const canon = m?.canonical_model_id && m.canonical_model_id.includes('/') ? m.canonical_model_id : own;
      if (canon !== own) redirects[own] = canon;
      const cur = identities[canon];
      if (cur) {
        cur.served_by++;
        if (own === canon) cur.name = m?.name ?? cur.name; // the maker's own label wins
      } else identities[canon] = { name: m?.name ?? canon, ...(m?.release_date ? { release_date: m.release_date } : {}), served_by: 1 };
    }
  }
  if (n === 0) throw new CliError(EXIT.IO, `${source} does not look like the models.dev api.json`);
  return { version: 2, source, fetched_at: fetchedAt, identities, redirects };
}

export function cachePath(): string {
  const base = process.env.MAL_CACHE_DIR ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'my-ai-leaderboard');
  return join(base, 'models-dev.json');
}

let memo: ModelIndex | null | undefined;

/** The cached index, or null. MAL_MODELS_DEV_FILE points at a raw api.json instead (offline use, tests). */
export function loadIndex(): ModelIndex | null {
  if (memo !== undefined) return memo;
  const raw = process.env.MAL_MODELS_DEV_FILE;
  if (raw) {
    memo = indexFromApi(JSON.parse(readFileSync(raw, 'utf8')) as ApiJson, raw, statSync(raw).mtime.toISOString());
    return memo;
  }
  const file = cachePath();
  const cached = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as ModelIndex) : null;
  memo = cached && cached.version === 2 ? cached : null;
  return memo;
}

export async function updateIndex(o: { url?: string; fromFile?: string; dryRun: boolean }) {
  let api: ApiJson;
  let source: string;
  if (o.fromFile) {
    api = JSON.parse(readFileSync(o.fromFile, 'utf8')) as ApiJson;
    source = o.fromFile;
  } else {
    source = o.url ?? MODELS_DEV_URL;
    let res: Response;
    try {
      res = await fetch(source, { headers: { 'user-agent': 'my-ai-leaderboard' } });
    } catch (e) {
      throw new CliError(EXIT.IO, `cannot reach ${source}: ${(e as Error).message}`, 'check the network, or pass --from-file <api.json>');
    }
    if (!res.ok) throw new CliError(EXIT.IO, `${source} answered ${res.status}`);
    api = (await res.json()) as ApiJson;
  }
  const index = indexFromApi(api, source, new Date().toISOString());
  const file = cachePath();
  if (!o.dryRun) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(index));
    memo = index;
  }
  return { file, source, fetched_at: index.fetched_at, models: Object.keys(index.identities).length, listings: Object.keys(index.redirects).length };
}

export function ageDays(index: ModelIndex): number {
  return (Date.now() - Date.parse(index.fetched_at)) / 86_400_000;
}

export type Lookup = { kind: 'identity'; name: string } | { kind: 'listing'; canonical: string; name: string } | { kind: 'unknown' };

export function lookup(index: ModelIndex, id: string): Lookup {
  if (index.identities[id]) return { kind: 'identity', name: index.identities[id]!.name };
  const to = index.redirects[id];
  if (to) return { kind: 'listing', canonical: to, name: index.identities[to]?.name ?? to };
  return { kind: 'unknown' };
}

export function hasModel(index: ModelIndex, id: string): boolean {
  return !!index.identities[id];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]!);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

export interface Suggestion {
  id: string;
  name: string;
  distance: number;
}

/**
 * Closest ids to `query`, which may be a full id ("anthropic/claude-fable-5.2"),
 * a bare model id or a free name ("Fable 5.2"). Exact name or id matches first,
 * then containment, then edit distance on normalised strings.
 */
export function suggest(index: ModelIndex, query: string, limit = 3): Suggestion[] {
  const via = index.redirects[query];
  if (via) return [{ id: via, name: index.identities[via]?.name ?? via, distance: 0 }];
  const q = norm(query);
  const qModel = norm(query.includes('/') ? query.slice(query.indexOf('/') + 1) : query);
  if (!qModel) return [];
  const max = Math.max(2, Math.floor(qModel.length * 0.34));
  const out: Array<Suggestion & { served: number }> = [];
  for (const [id, m] of Object.entries(index.identities)) {
    const mid = id.slice(id.indexOf('/') + 1);
    const cands = [norm(mid), norm(m.name)];
    let d = Math.min(...cands.map((c) => lev(qModel, c, max)));
    if (d > max && cands.some((c) => c.length >= 4 && (c.includes(qModel) || qModel.includes(c)))) d = max;
    if (qModel.length >= 3 && cands.some((c) => c.startsWith(qModel))) d = Math.min(d, 0.5);
    if (norm(id) === q) d = 0;
    if (d > max) continue;
    out.push({ id, name: m.name, distance: d, served: m.served_by });
  }
  out.sort((a, b) => a.distance - b.distance || b.served - a.served || a.id.localeCompare(b.id));
  return out.slice(0, limit).map(({ id, name, distance }) => ({ id, name, distance }));
}

export function aliasOf(model: string): string | undefined {
  return ALIASES[model]?.to;
}
