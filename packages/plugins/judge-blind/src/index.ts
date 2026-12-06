// judge-blind: schedules blind pairwise sessions and turns votes into
// judgments. Sides are random, ~repeat_pairs of the pairs come back later with
// sides swapped (judge consistency), least-judged pairs come first.

export interface Target {
  /** "<contender>#<attempt>" */
  key: string;
}

export interface ScheduledPair {
  /** Canonical order: a < b (string compare), as recorded in judgments. */
  a: string;
  b: string;
  left: 'a' | 'b';
  repeat: boolean;
}

export interface ScheduleOptions {
  total: number;
  repeatShare: number;
  rand: () => number;
  /** How many times each pair "a|b" was judged before, to spread coverage. */
  seen?: ReadonlyMap<string, number>;
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function schedule(targets: readonly string[], o: ScheduleOptions): ScheduledPair[] {
  const all: Array<[string, string]> = [];
  for (let i = 0; i < targets.length; i++)
    for (let j = i + 1; j < targets.length; j++) {
      const [a, b] = [targets[i]!, targets[j]!].sort() as [string, string];
      all.push([a, b]);
    }
  if (all.length === 0 || o.total <= 0) return [];
  const repeats = all.length > 1 ? Math.round((o.total * o.repeatShare) / (1 + o.repeatShare)) : 0;
  const base = Math.max(1, o.total - repeats);
  const seen = o.seen ?? new Map();

  // Least-seen pairs first; random order within the same count. Cycle if base > all pairs.
  const picked: Array<[string, string]> = [];
  while (picked.length < base) {
    const round = shuffle([...all], o.rand).sort((x, y) => (seen.get(pairKey(...x)) ?? 0) - (seen.get(pairKey(...y)) ?? 0));
    picked.push(...round.slice(0, base - picked.length));
  }
  const out: ScheduledPair[] = picked.map(([a, b]) => ({ a, b, left: o.rand() < 0.5 ? 'a' : 'b', repeat: false }));

  // Repeats: same pair, sides swapped, inserted at least 3 positions later.
  const candidates = shuffle(out.map((_, i) => i), o.rand).slice(0, Math.min(repeats, out.length));
  for (const idx of candidates.sort((x, y) => y - x)) {
    const orig = out[idx]!;
    const copy: ScheduledPair = { a: orig.a, b: orig.b, left: orig.left === 'a' ? 'b' : 'a', repeat: true };
    const min = Math.min(out.length, idx + 4);
    const pos = min + Math.floor(o.rand() * (out.length - min + 1));
    out.splice(pos, 0, copy);
  }
  return out;
}

/** Judges recorded by the comparator are the person at the keyboard. */
export function checkHumanJudge(judge: string, interactive: boolean): string | null {
  if (!judge.startsWith('human:')) return 'the blind comparator records human judgments: use --judge human:<account>, e.g. human:x/@you';
  if (!interactive) return 'refusing to record human: judgments without a person at the keyboard (--no-input). Ask the person to run `my-ai-leaderboard judge` themselves.';
  return null;
}
