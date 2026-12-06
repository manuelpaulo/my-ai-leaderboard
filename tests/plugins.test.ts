import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSvg } from '../packages/plugins/validator-svg/src/index.ts';
import { schedule, checkHumanJudge } from '../packages/plugins/judge-blind/src/index.ts';
import { slugify } from '../packages/plugins/importer-folder/src/index.ts';
import { renderSvg } from '../packages/plugins/renderer-svg/src/index.ts';
import { mulberry32 } from '../packages/cli/src/stats.ts';

test('svg validator', () => {
  const ok = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g><circle r="1"/></g></svg>\n';
  assert.equal(checkSvg(ok).status, 'ok');
  assert.equal(checkSvg('').status, 'invalid');
  assert.equal(checkSvg('<html></html>').status, 'invalid');
  assert.equal(checkSvg('<svg><g><circle r="1"/>').status, 'truncated');
  assert.equal(checkSvg('<svg><g></svg>').status, 'invalid');
  const s = checkSvg('<svg><script>alert(1)</script></svg>');
  assert.equal(s.status, 'ok');
  assert.equal(s.warnings.length, 1);
});

test('schedule: canonical pairs, ~10% repeats with swapped sides', () => {
  const pairs = schedule(['a#1', 'b#1', 'c#1', 'd#1', 'e#1'], { total: 30, repeatShare: 0.1, rand: mulberry32(1) });
  assert.equal(pairs.length, 30);
  const repeats = pairs.filter((p) => p.repeat);
  assert.equal(repeats.length, 3);
  for (const p of pairs) assert.ok(p.a < p.b);
  for (const r of repeats) {
    const idx = pairs.indexOf(r);
    const orig = pairs.slice(0, idx).filter((p) => !p.repeat && p.a === r.a && p.b === r.b);
    assert.ok(orig.some((o) => o.left !== r.left));
  }
});

test('schedule: fewer than two targets gives nothing', () => {
  assert.deepEqual(schedule(['a#1'], { total: 30, repeatShare: 0.1, rand: mulberry32(1) }), []);
});

test('human judge rules', () => {
  assert.ok(checkHumanJudge('llm:x@abcdef0', true));
  assert.ok(checkHumanJudge('human:x/@me', false));
  assert.equal(checkHumanJudge('human:x/@me', true), null);
});

test('slugify and renderer', () => {
  assert.equal(slugify('Claude Fable 5.2'), 'claude-fable-5.2');
  assert.equal(renderSvg({ src: 'a"b.svg', alt: '<x>' }), '<img src="a&quot;b.svg" alt="&lt;x&gt;" loading="lazy" decoding="async">');
});

test('model identity rules', async () => {
  const { modelIdProblems } = await import('../packages/spec/src/registry.ts');
  const rules = (m: string) => modelIdProblems(m).map((p) => p.rule);
  assert.deepEqual(rules('anthropic/claude-fable-5-2'), []);
  assert.deepEqual(rules('openrouter/auto'), ['model.pointer']);
  assert.deepEqual(rules('anthropic/claude-haiku-latest'), ['model.pointer']);
  assert.deepEqual(rules('example/model-latest-2026-10-01'), []);
  assert.deepEqual(rules('openai/gpt-6-astra (Codex)'.replace(' ', '-')), ['model.harness_in_id']);
  assert.deepEqual(rules('openai/gpt-6-astra-high'), ['model.effort_in_id']);
  assert.deepEqual(rules('qwen/qwen3-max'), []);
  assert.deepEqual(rules('human:bach'), []);
});
