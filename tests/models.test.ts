import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexFromApi, lookup, suggest } from '../packages/cli/src/models.ts';
import { aliasTableProblems, ALIASES } from '../packages/spec/src/aliases.ts';

const api = JSON.parse(readFileSync(new URL('./fixtures/models-dev-mini.json', import.meta.url), 'utf8'));
const index = indexFromApi(api, 'fixture', '2026-12-06T00:00:00Z');

test('identities are canonical maker ids; listings redirect', () => {
  assert.deepEqual(Object.keys(index.identities).sort(), ['anthropic/claude-fable-5-2', 'anthropic/claude-opus-5-5', 'moonshotai/kimi-k3', 'openai/gpt-5.6-sol']);
  assert.equal(index.identities['anthropic/claude-fable-5-2']!.served_by, 2, 'aggregator slash ids are ignored');
  assert.equal(lookup(index, 'anthropic/claude-fable-5-2').kind, 'identity');
  assert.deepEqual(lookup(index, 'azure/claude-fable-5-2'), { kind: 'listing', canonical: 'anthropic/claude-fable-5-2', name: 'Claude Fable 5.2' });
  assert.equal(lookup(index, 'openai/gpt-6').kind, 'unknown');
});

test('did you mean', () => {
  assert.equal(suggest(index, 'Fable 5.2')[0]?.id, 'anthropic/claude-fable-5-2');
  assert.equal(suggest(index, 'anthropic/claude-fable-5.2')[0]?.id, 'anthropic/claude-fable-5-2');
  assert.equal(suggest(index, 'gpt 5.6')[0]?.id, 'openai/gpt-5.6-sol');
  assert.equal(suggest(index, 'azure/claude-fable-5-2')[0]?.id, 'anthropic/claude-fable-5-2');
  assert.deepEqual(suggest(index, 'zzzz qqqq'), []);
});

test('alias table problems', () => {
  assert.deepEqual(aliasTableProblems({ 'a/x': { to: 'a/y' } }), []);
  assert.equal(aliasTableProblems({ 'a/x': { to: 'a/y' }, 'a/y': { to: 'a/z' } }).length, 1);
  assert.equal(aliasTableProblems({ 'a/x': { to: 'a/x' } }).length, 1);
  assert.deepEqual(aliasTableProblems(ALIASES), [], 'shipped registry/aliases.json is clean');
});
