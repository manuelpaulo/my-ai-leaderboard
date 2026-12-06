// Bradley-Terry estimation with bootstrap intervals.
//
// - Ties count as half a win for each side.
// - A weak prior (one virtual tie against a fixed "average" opponent of
//   strength 1) keeps estimates finite with few judgments or a perfect record,
//   and anchors the scale so no normalisation step is needed.
// - The reported score is the expected win rate (0-100) against the other
//   contenders of the same test, which reads more naturally than raw strengths.
// - Intervals: percentile bootstrap over judgments, fixed seed, so a build is
//   reproducible from the same files.

export interface Comparison {
  i: number;
  j: number;
  /** Score of i: 1 win, 0.5 tie, 0 loss. */
  s: number;
}

export interface Estimate {
  score: number;
  lo: number;
  hi: number;
  /** Observed share of comparisons won (ties count half), 0-100; null if none. */
  winRate: number | null;
  n: number;
}

const PRIOR = 1;

export function fitStrengths(n: number, comps: readonly Comparison[], iters = 300): number[] {
  const w = Array.from({ length: n }, () => new Float64Array(n));
  for (const c of comps) {
    w[c.i]![c.j]! += c.s;
    w[c.j]![c.i]! += 1 - c.s;
  }
  let p = new Float64Array(n).fill(1);
  for (let it = 0; it < iters; it++) {
    const next = new Float64Array(n);
    let delta = 0;
    for (let i = 0; i < n; i++) {
      let wins = PRIOR * 0.5;
      let denom = PRIOR / (p[i]! + 1);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const games = w[i]![j]! + w[j]![i]!;
        if (games === 0) continue;
        wins += w[i]![j]!;
        denom += games / (p[i]! + p[j]!);
      }
      next[i] = wins / denom;
      delta = Math.max(delta, Math.abs(Math.log(next[i]!) - Math.log(p[i]!)));
    }
    p = next;
    if (delta < 1e-9) break;
  }
  return Array.from(p);
}

/** Expected win rate (0-100) of each contender against the others. */
export function expectedScores(p: readonly number[]): number[] {
  const n = p.length;
  if (n === 1) return [50];
  return p.map((pi, i) => {
    let sum = 0;
    for (let j = 0; j < n; j++) if (j !== i) sum += pi / (pi + p[j]!);
    return (100 * sum) / (n - 1);
  });
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted: readonly number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function estimate(n: number, comps: readonly Comparison[], opts: { samples?: number; seed?: number } = {}): Estimate[] {
  const samples = opts.samples ?? 400;
  const rand = mulberry32(opts.seed ?? 1);
  const point = expectedScores(fitStrengths(n, comps));
  const boot: number[][] = Array.from({ length: n }, () => []);
  if (comps.length > 0) {
    for (let b = 0; b < samples; b++) {
      const resample: Comparison[] = new Array(comps.length);
      for (let k = 0; k < comps.length; k++) resample[k] = comps[Math.floor(rand() * comps.length)]!;
      const s = expectedScores(fitStrengths(n, resample, 100));
      for (let i = 0; i < n; i++) boot[i]!.push(s[i]!);
    }
  }
  const won = new Float64Array(n);
  const games = new Float64Array(n);
  for (const c of comps) {
    won[c.i]! += c.s;
    won[c.j]! += 1 - c.s;
    games[c.i]! += 1;
    games[c.j]! += 1;
  }
  return point.map((score, i) => {
    const sorted = boot[i]!.sort((x, y) => x - y);
    const lo = sorted.length ? Math.min(score, quantile(sorted, 0.025)) : 0;
    const hi = sorted.length ? Math.max(score, quantile(sorted, 0.975)) : 100;
    return { score, lo, hi, winRate: games[i] ? (100 * won[i]!) / games[i]! : null, n: games[i]! };
  });
}
