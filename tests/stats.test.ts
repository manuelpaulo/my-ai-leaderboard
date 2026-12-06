import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, fitStrengths, type Comparison } from '../packages/cli/src/stats.ts';

function series(i: number, j: number, wins: number, losses: number, ties = 0): Comparison[] {
  return [
    ...Array.from({ length: wins }, () => ({ i, j, s: 1 })),
    ...Array.from({ length: losses }, () => ({ i, j, s: 0 })),
    ...Array.from({ length: ties }, () => ({ i, j, s: 0.5 })),
  ];
}

test('stronger contender gets the higher score and intervals contain the point', () => {
  const comps = [...series(0, 1, 8, 2), ...series(1, 2, 7, 3), ...series(0, 2, 9, 1)];
  const est = estimate(3, comps, { seed: 7 });
  assert.ok(est[0]!.score > est[1]!.score && est[1]!.score > est[2]!.score);
  for (const e of est) assert.ok(e.lo <= e.score && e.score <= e.hi);
});

test('perfect record stays finite thanks to the prior', () => {
  const p = fitStrengths(2, series(0, 1, 5, 0));
  assert.ok(Number.isFinite(p[0]!) && p[0]! > p[1]!);
});

test('no data: everyone at 50 with full-width interval', () => {
  const est = estimate(3, []);
  for (const e of est) {
    assert.equal(Math.round(e.score), 50);
    assert.equal(e.lo, 0);
    assert.equal(e.hi, 100);
    assert.equal(e.winRate, null);
  }
});

test('ties count as half and the same seed gives the same intervals', () => {
  const comps = series(0, 1, 0, 0, 6);
  const a = estimate(2, comps, { seed: 3 });
  const b = estimate(2, comps, { seed: 3 });
  assert.equal(a[0]!.winRate, 50);
  assert.deepEqual(a, b);
});
