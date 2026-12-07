// End-to-end: the built CLI (packages/cli/dist/cli.js) used the way a tester or
// an agent would. Run `pnpm build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../packages/cli/dist/cli.js', import.meta.url));
const tmp = mkdtempSync(join(process.env.TEST_TMPDIR ?? tmpdir(), 'mal-'));
const FIXTURE = fileURLToPath(new URL('./fixtures/models-dev-mini.json', import.meta.url));
const dir = join(tmp, 'ranking');

function run(args: string[], cwd = tmp, env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', input: '', env: { ...process.env, MAL_CACHE_DIR: join(tmp, 'cache'), MAL_MODELS_DEV_FILE: '', ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
}

const svg = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="${color}"/></svg>\n`;

test('create → validate → build with the example data', () => {
  const c = run(['create', dir, '--template', 'pelican', '--yes', '--json', '--author-github', 'someone']);
  assert.equal(c.code, 0, c.err);
  for (const f of ['ranking.yaml', 'methodology.md', 'AGENTS.md', 'CLAUDE.md', '.gitignore', '.github/workflows/pages.yml', 'ranking.lock', 'judgments.jsonl']) assert.ok(existsSync(join(dir, f)), f);
  const v = run(['validate', '--json'], dir);
  assert.equal(v.code, 0, v.out);
  assert.equal(v.json().summary.example_data, true);
  const b = run(['build', '--json'], dir);
  assert.equal(b.code, 0, b.out);
  const html = readFileSync(join(dir, 'dist/index.html'), 'utf8');
  assert.match(html, /Example data/);
  assert.match(html, /Simon Willison/);
  assert.doesNotMatch(html, /<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 400 300"/, 'artifacts must not be inlined');
  const data = JSON.parse(readFileSync(join(dir, 'dist/ranking.json'), 'utf8'));
  assert.equal(data.spec, 'ranking/0.1');
  assert.equal(data.results[0].leaderboard.at(-1).contender, 'model-f');
});

test('create refuses a non-empty folder', () => {
  const c = run(['create', dir, '--yes']);
  assert.equal(c.code, 3);
});

test('remove-examples needs --yes without a terminal, then empties the template', () => {
  assert.equal(run(['remove-examples'], dir).code, 2);
  const dry = run(['remove-examples', '--dry-run', '--json'], dir);
  assert.equal(dry.json().removed_runs.length, 6);
  const r = run(['remove-examples', '--yes', '--json'], dir);
  assert.equal(r.code, 0);
  assert.equal(r.json().removed_contenders.length, 6);
  const v = run(['validate', '--json'], dir);
  assert.equal(v.code, 1, 'no contenders left is invalid');
  const issue = v.json().issues.find((i: { path: string }) => i.path === 'contenders');
  assert.ok(issue, JSON.stringify(v.json().issues));
});

test('import a folder: new contenders, invalid SVG and failures are results, idempotent', () => {
  const src = join(tmp, 'mine');
  mkdirSync(src);
  writeFileSync(join(src, 'Fable 5.2.svg'), svg('red'));
  writeFileSync(join(src, 'fable 5.2.json'), JSON.stringify({ latency_s: 30, usage: { cost_usd: 0.1 } }));
  writeFileSync(join(src, 'sol.svg'), svg('blue'));
  writeFileSync(join(src, 'broken.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><g><circle r="1"/>');
  writeFileSync(join(src, 'thinker.json'), JSON.stringify({ status: 'timeout', note: 'no answer after 10 min' }));
  writeFileSync(join(src, 'notes.txt'), 'ignored');

  const noIface = run(['import', src, '--add-contenders', '--json'], dir);
  assert.equal(noIface.code, 2);
  assert.match(noIface.json().error.suggestion, /chat-app/);

  const dry = run(['import', src, '--add-contenders', '--interface', 'agent:claude-code@2.1', '--dry-run', '--json'], dir);
  assert.equal(dry.code, 0, dry.out);
  assert.ok(!existsSync(join(dir, 'runs/pelican-bicycle/sol')), 'dry run writes nothing');

  const r = run(['import', src, '--add-contenders', '--interface', 'agent:claude-code@2.1', '--recorded-by', 'agent:claude-code@2.1', '--json'], dir);
  assert.equal(r.code, 0, r.out);
  const byId = Object.fromEntries(r.json().results.map((x: { contender: string; status: string }) => [x.contender, x.status]));
  assert.deepEqual(byId, { broken: 'truncated', 'fable-5.2': 'ok', sol: 'ok', thinker: 'timeout' });
  assert.deepEqual(r.json().skippedFiles, ['notes.txt']);

  const again = run(['import', src, '--json'], dir);
  assert.equal(again.json().created, 0, 'second import changes nothing');

  const v = run(['validate', '--json'], dir);
  assert.equal(v.code, 0, v.out);
  assert.ok(v.json().issues.some((i: { rule: string }) => i.rule === 'contender.model_unknown'));
  assert.equal(v.json().summary.example_data, false);
  const b = run(['build', '--json'], dir);
  assert.equal(b.code, 0, b.out);
  const lb = b.json().tests[0].leaderboard.map((x: { contender: string }) => x.contender);
  assert.deepEqual(lb.slice(-2).sort(), ['broken', 'thinker'], 'failures rank last');
  assert.doesNotMatch(readFileSync(join(dir, 'dist/index.html'), 'utf8'), /Example data/);
});

test('import results/: one folder per test, its README ignored, idempotent', () => {
  const d = join(tmp, 'starter');
  assert.equal(run(['create', d, '--template', 'pelican', '--yes', '--json']).code, 0);
  assert.ok(existsSync(join(d, '.devcontainer/devcontainer.json')), 'the template opens in Codespaces');
  assert.ok(existsSync(join(d, 'results/pelican-bicycle/README.md')));
  run(['remove-examples', '--yes'], d);
  writeFileSync(join(d, 'results/pelican-bicycle/luna.svg'), svg('green'));
  writeFileSync(join(d, 'results/pelican-bicycle/nova.svg'), svg('purple'));
  mkdirSync(join(d, 'results/not-a-test'));
  writeFileSync(join(d, 'results/not-a-test/x.svg'), svg('black'));
  const r = run(['import', 'results', '--add-contenders', '--interface', 'chat-app', '--json'], d);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.json().created, 2);
  assert.deepEqual(Object.keys(r.json().tests), ['pelican-bicycle'], 'only folders named after tests');
  assert.ok(existsSync(join(d, 'runs/pelican-bicycle/luna/1/run.json')));
  assert.equal(run(['import', 'results', '--json'], d).json().created, 0, 'second run changes nothing');
  assert.equal(run(['validate', '--json'], d).code, 0);
});

test('record: single attempt, attempt limit, unknown status', () => {
  const f = join(tmp, 'sol2.svg');
  writeFileSync(f, svg('green'));
  const over = run(['record', '--test', 'pelican-bicycle', '--contender', 'sol', '--file', f, '--json'], dir);
  assert.equal(over.code, 1);
  assert.match(over.json().error.suggestion, /attempts/);
  assert.equal(run(['record', '--test', 'pelican-bicycle', '--contender', 'sol', '--status', 'meh'], dir).code, 2);
});

test('judge refuses human judgments without a person at the keyboard', () => {
  const j = run(['judge', '--judge', 'human:x/@me', '--no-input', '--json'], dir);
  assert.equal(j.code, 4);
  assert.match(j.json().error.message, /refusing/);
});

test('validate --json gives fixable errors', () => {
  const file = join(dir, 'ranking.yaml');
  const orig = readFileSync(file, 'utf8');
  writeFileSync(file, orig.replace(/\n\s+selection: first.*\n/, '\n').replace('mode: blind-pairwise', 'mode: vibes'));
  const v = run(['validate', '--json'], dir);
  assert.equal(v.code, 1);
  const issues = v.json().issues as Array<{ path: string; rule: string; suggestion?: string }>;
  const sel = issues.find((i) => i.path === 'tests[0].selection');
  assert.equal(sel?.rule, 'schema.required');
  const mode = issues.find((i) => i.path === 'judging.mode');
  assert.match(mode?.suggestion ?? '', /blind-pairwise/);
  assert.equal(run(['build'], dir).code, 1, 'build fails on invalid data');
  writeFileSync(file, orig);
});

test('usage errors and schema', () => {
  assert.equal(run(['frobnicate']).code, 2);
  assert.equal(run(['validate', '--nope']).code, 2);
  const s = run(['schema', 'run']);
  assert.equal(s.code, 0);
  assert.equal(JSON.parse(s.out).title.startsWith('runs/'), true);
});

test('model ids are checked against models.dev when the list is available', () => {
  const file = join(dir, 'ranking.yaml');
  const orig = readFileSync(file, 'utf8');
  const before = run(['validate', '--json'], dir).json();
  assert.ok(before.issues.some((i: { rule: string }) => i.rule === 'models.not_checked'));
  const up = run(['models', 'update', '--from-file', FIXTURE, '--json'], dir);
  assert.equal(up.code, 0, up.out);
  assert.equal(up.json().models, 4);
  const placeholder = run(['validate', '--json'], dir).json();
  const fable = placeholder.issues.find((i: { rule: string; path: string }) => i.rule === 'contender.model_unknown' && i.path === 'contenders[1].model');
  assert.match(fable.suggestion, /anthropic\/claude-fable-5-2/);
  writeFileSync(file, orig.replace('model: unknown/fable-5.2', 'model: azure/claude-fable-5-2').replace('model: unknown/sol', 'model: openai/gpt-5.6-soll'));
  const v = run(['validate', '--json'], dir);
  assert.equal(v.code, 1);
  const rules = v.json().issues.map((i: { rule: string }) => i.rule);
  assert.ok(rules.includes('model.reseller_id') && rules.includes('model.unknown_id'), rules.join());
  const unknown = v.json().issues.find((i: { rule: string }) => i.rule === 'model.unknown_id');
  assert.match(unknown.suggestion, /did you mean openai\/gpt-5.6-sol/);
  const s = run(['models', 'search', 'fable 5.2', '--json'], dir);
  assert.equal(s.json().results[0].id, 'anthropic/claude-fable-5-2');
  writeFileSync(file, orig);
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20), Buffer.from('IEND'), Buffer.alloc(4)]);
const MP4 = Buffer.concat([Buffer.from('\0\0\0\x20ftypisom'), Buffer.alloc(64)]);

test('images, videos and links to posts; two contenders make a battle page', () => {
  const d = join(tmp, 'battle');
  assert.equal(run(['create', d, '--template', 'battle', '--yes', '--json', '--author-x', 'someone']).code, 0);
  let v = run(['validate', '--json'], d);
  assert.equal(v.code, 0, v.out);
  let b = run(['build', '--json', '--no-og'], d);
  assert.equal(b.code, 0, b.out);
  assert.equal(b.json().layout, 'battle');
  let html = readFileSync(join(d, 'dist/index.html'), 'utf8');
  assert.match(html, /Model 2 won 3 of 4 tests/);
  assert.match(html, /could be chance/);
  assert.match(html, /<video[^>]+poster=/);
  assert.ok(existsSync(join(d, 'dist/runs/bouncing-ball/new/1/poster.jpg')));

  assert.equal(run(['remove-examples', '--yes', '--json'], d).code, 0);
  writeFileSync(join(d, 'shot.png'), PNG);
  writeFileSync(join(d, 'clip.mp4'), MP4);
  const rec = (args: string[]) => run(['record', '--test', 'fox-skateboard', '--offline', '--json', ...args], d);
  // Contenders were removed with the examples: add two back.
  const yaml = readFileSync(join(d, 'ranking.yaml'), 'utf8').replace(/contenders: \[\]/, 'contenders:\n  - { id: old, model: example/one, interface: chat-app }\n  - { id: new, model: example/two, interface: chat-app }');
  writeFileSync(join(d, 'ranking.yaml'), yaml);
  let r = rec(['--contender', 'old', '--file', 'shot.png']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(r.json().type, 'image');
  r = rec(['--contender', 'new', '--url', 'https://www.linkedin.com/posts/someone_1']);
  assert.equal(r.code, 2, 'LinkedIn cannot be embedded: an image is required');
  r = rec(['--contender', 'new', '--url', 'https://x.com/someone/status/123']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(r.json().type, 'link');
  assert.equal(rec(['--contender', 'new', '--url', 'https://x.com/someone/status/123']).json().action, 'skipped');
  // A playable result: a running game at a URL, opened in a new tab, never embedded.
  assert.equal(run(['record', '--test', 'lighthouse', '--contender', 'old', '--url', 'https://someone.github.io/game/', '--playable', '--offline', '--json'], d).code, 2, 'a playable result needs an image');
  r = run(['record', '--test', 'lighthouse', '--contender', 'old', '--url', 'https://someone.github.io/game/', '--playable', '--image', 'shot.png', '--offline', '--json'], d);
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(JSON.parse(readFileSync(join(d, 'runs/lighthouse/old/1/run.json'), 'utf8')).artifacts[0].playable, true);
  r = run(['record', '--test', 'bouncing-ball', '--contender', 'old', '--file', 'clip.mp4', '--image', 'shot.png', '--json'], d);
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(r.json().type, 'video');
  const runJson = JSON.parse(readFileSync(join(d, 'runs/bouncing-ball/old/1/run.json'), 'utf8'));
  assert.equal(runJson.artifacts[0].poster, 'poster.png');

  // A link whose platform does not match its URL is a fixable error.
  const lf = join(d, 'runs/fox-skateboard/new/1/run.json');
  const lr = JSON.parse(readFileSync(lf, 'utf8'));
  lr.artifacts[0].platform = 'youtube';
  writeFileSync(lf, JSON.stringify(lr));
  v = run(['validate', '--json'], d);
  assert.equal(v.code, 1);
  assert.ok(v.json().issues.some((i: { rule: string; suggestion?: string }) => i.rule === 'artifact.platform_mismatch' && /platform: x/.test(i.suggestion ?? '')));
  lr.artifacts[0].platform = 'x';
  writeFileSync(lf, JSON.stringify(lr));

  b = run(['build', '--json', '--no-og', '--site-url', 'https://someone.github.io/battle'], d);
  assert.equal(b.code, 0, b.out);
  html = readFileSync(join(d, 'dist/index.html'), 'utf8');
  assert.match(html, /property="og:image" content="https:\/\/someone\.github\.io\/battle\/og\.png"/);
  assert.match(html, /class="embed-play" data-embed="https:\/\/platform\.twitter\.com\/embed\/Tweet\.html\?dnt=true&amp;id=123"/);
  assert.doesNotMatch(html, /<iframe/);
  // The link is shown, but never offered in the blind comparator.
  const data = JSON.parse(/<script type="application\/json" id="mal-data">(.*?)<\/script>/s.exec(html)![1]!);
  assert.equal(data.battle.length, 0);
});

test('social: pictures and side-by-side videos, clear errors without the tools', () => {
  const d = join(tmp, 'social');
  assert.equal(run(['create', d, '--template', 'battle', '--yes', '--json', '--author-x', 'someone']).code, 0);
  const dry = run(['social', '--dry-run', '--json'], d);
  assert.equal(dry.code, 0, dry.out + dry.err);
  const files = dry.json().files.map((f: { file: string }) => f.file.split(/[\\/]/).pop());
  assert.deepEqual(files, ['battle.png', 'pelican-bicycle.png', 'fox-skateboard.png', 'bouncing-ball.png', 'lighthouse.png', 'bouncing-ball.mp4']);
  assert.deepEqual(run(['social', '--dry-run', '--json', '--no-video'], d).json().files.length, 5);
  const noChrome = run(['social', '--json'], d, { CHROME_PATH: join(tmp, 'no-such-chrome') });
  assert.equal(noChrome.code, 3);
  const chrome = process.env.CHROME_PATH;
  if (!chrome || !existsSync(chrome)) return; // the rest needs a real browser
  const noFfmpeg = run(['social', '--json'], d, { PATH: '' });
  assert.equal(noFfmpeg.code, 3);
  assert.match(noFfmpeg.out + noFfmpeg.err, /ffmpeg/);
  const ok = run(['social', '--json'], d);
  assert.equal(ok.code, 0, ok.out + ok.err);
  for (const f of files) assert.ok(existsSync(join(d, 'social', f)), f);
});
