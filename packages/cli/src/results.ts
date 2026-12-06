// Turns a loaded project into per-test results: which attempt counts, the
// comparisons behind the estimate (blind judgments + derived failure losses),
// Bradley-Terry estimates and the leaderboard order.
import type { ContenderT, RunT } from '@my-ai-leaderboard/spec';
import type { Project, ResolvedTest, LoadedRun } from './project.ts';
import { estimate, type Comparison, type Estimate } from './stats.ts';

export interface Row {
  contender: ContenderT;
  run: LoadedRun;
  ok: boolean;
  est: Estimate;
  rank: number;
}

export interface TestResult {
  test: ResolvedTest;
  criterion: { id: string; label: string; maps_to?: string };
  rows: Row[];
  judgmentsUsed: number;
  judgmentsIgnored: number;
  derivedFailureComparisons: number;
  judges: string[];
  repeatsConsistent: { agree: number; total: number };
}

export function selectedRun(p: Project, test: ResolvedTest, contenderId: string): LoadedRun | null {
  const runs = p.runs.filter((r) => r.data.test === test.id && r.data.contender === contenderId).sort((a, b) => a.data.attempt - b.data.attempt);
  if (!runs.length) return null;
  if (test.selection === 'first') return runs[0]!;
  return runs.find((r) => r.data.selected) ?? runs[0]!;
}

export const targetOf = (run: RunT) => `${run.contender}#${run.attempt}`;

export function computeResults(p: Project, opts: { seed?: number } = {}): TestResult[] {
  const r = p.ranking!;
  const crit = r.criteria[0]!;
  const criterion = { id: crit.id, label: crit.label ?? labelFromCanon(crit.maps_to) ?? crit.id, maps_to: crit.maps_to };
  return p.tests.map((test) => {
    const entries = r.contenders
      .map((c) => ({ c, run: selectedRun(p, test, c.id) }))
      .filter((e): e is { c: ContenderT; run: LoadedRun } => e.run !== null);
    const index = new Map(entries.map((e, i) => [targetOf(e.run.data), i]));
    const comps: Comparison[] = [];
    let used = 0;
    let ignored = 0;
    const judges = new Set<string>();
    const firstVote = new Map<string, string>();
    const repeats = { agree: 0, total: 0 };
    for (const { data: j } of p.judgments) {
      if (j.test !== test.id || j.criterion !== crit.id) continue;
      const i = index.get(j.a);
      const k = index.get(j.b);
      if (i === undefined || k === undefined || entries[i]!.run.data.status !== 'ok' || entries[k]!.run.data.status !== 'ok') {
        ignored++;
        continue;
      }
      comps.push({ i, j: k, s: j.winner === 'a' ? 1 : j.winner === 'tie' ? 0.5 : 0 });
      used++;
      judges.add(j.judge);
      const key = `${j.judge}|${j.a}|${j.b}`;
      if (j.repeat) {
        const prev = firstVote.get(key);
        if (prev !== undefined) {
          repeats.total++;
          if (prev === j.winner) repeats.agree++;
        }
      } else firstVote.set(key, j.winner);
    }
    // A failure is a result: it loses to every valid attempt and ties other failures.
    let derived = 0;
    entries.forEach((x, i) => {
      if (x.run.data.status === 'ok') return;
      entries.forEach((y, k) => {
        if (k === i) return;
        if (y.run.data.status === 'ok') {
          comps.push({ i, j: k, s: 0 });
          derived++;
        } else if (k > i) {
          comps.push({ i, j: k, s: 0.5 });
          derived++;
        }
      });
    });
    const est = estimate(entries.length, comps, { seed: opts.seed ?? 1 });
    const rows: Row[] = entries.map((e, i) => ({ contender: e.c, run: e.run, ok: e.run.data.status === 'ok', est: est[i]!, rank: 0 }));
    rows.sort((a, b) => b.est.lo - a.est.lo || b.est.score - a.est.score || Number(b.ok) - Number(a.ok));
    rows.forEach((row, i) => (row.rank = i + 1));
    return { test, criterion, rows, judgmentsUsed: used, judgmentsIgnored: ignored, derivedFailureComparisons: derived, judges: [...judges], repeatsConsistent: repeats };
  });
}

function labelFromCanon(maps?: string): string | undefined {
  if (!maps) return undefined;
  const m: Record<string, string> = {
    'canon/overall.preference': 'overall preference',
    'canon/visual.aesthetics': 'aesthetics',
    'canon/visual.subject_fidelity': 'subject fidelity',
  };
  return m[maps];
}

export function trustLevel(p: Project): 'N0' | 'N1' | 'N2' | 'N3' {
  const order = ['N0', 'N1', 'N2', 'N3'] as const;
  let min = 3;
  for (const r of p.runs) min = Math.min(min, order.indexOf(r.data.evidence.level));
  return p.runs.length ? order[min]! : 'N0';
}

export function setupLabel(c: ContenderT): string {
  const parts: string[] = [];
  if (c.interface === 'api') parts.push('API');
  else if (c.interface === 'chat-app') parts.push('chat app');
  else {
    const m = /^agent:([^@]+)@(.+)$/.exec(c.interface);
    parts.push(m ? `agent · ${m[1]} ${m[2]}` : c.interface);
  }
  const effort = c.settings?.effort;
  if (effort !== undefined && effort !== null) parts.push(`${effort} effort`);
  if (c.provider && c.interface === 'api' && c.provider !== c.model.split('/')[0]) parts.push(`via ${c.provider}`);
  return parts.join(' · ');
}
