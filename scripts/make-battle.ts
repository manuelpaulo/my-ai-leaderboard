// Regenerates the made-up data of examples/battle: run.json files and
// judgments.jsonl. Everything here is example data (judge "sample:template",
// recorded_by "template:battle"); none of it is a result of a real model.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dir = fileURLToPath(new URL('../examples/battle/', import.meta.url));
const SCHEMA = 'https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/run.schema.json';
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const promptSha = (f: string) => sha(readFileSync(join(dir, f), 'utf8').trim());
const PELICAN = 'b60df10b578f3008ff256ad7120b43e295aa9f43ca3daa9031aacd8aa706db6d';

type Art = { file: string; type: 'svg' | 'video'; poster?: string; alt: string };
const runs: Array<{ test: string; contender: string; prompt: string; art?: Art; latency_s: number; status?: string; note?: string }> = [
  { test: 'pelican-bicycle', contender: 'old', prompt: PELICAN, latency_s: 22, art: { file: 'pelican.svg', type: 'svg', alt: 'A beige pelican on a tilted green bicycle with a smaller back wheel.' } },
  { test: 'pelican-bicycle', contender: 'new', prompt: PELICAN, latency_s: 38, art: { file: 'pelican.svg', type: 'svg', alt: 'A white pelican with a big orange beak and pouch pedals a teal bicycle, feet on the pedals.' } },
  { test: 'fox-skateboard', contender: 'old', prompt: promptSha('prompts/fox-skateboard.md'), latency_s: 15, art: { file: 'fox.svg', type: 'svg', alt: 'An orange oval fox floats above a brown board with two wheels.' } },
  { test: 'fox-skateboard', contender: 'new', prompt: promptSha('prompts/fox-skateboard.md'), latency_s: 31, art: { file: 'fox.svg', type: 'svg', alt: 'An orange fox with a white belly and bushy tail stands on a blue skateboard, paws on the deck.' } },
  { test: 'bouncing-ball', contender: 'old', prompt: promptSha('prompts/bouncing-ball.md'), latency_s: 64, art: { file: 'ball.mp4', type: 'video', poster: 'poster.jpg', alt: 'An orange square slides left and right at one height, never touching the floor.' } },
  { test: 'bouncing-ball', contender: 'new', prompt: promptSha('prompts/bouncing-ball.md'), latency_s: 92, art: { file: 'ball.mp4', type: 'video', poster: 'poster.jpg', alt: 'An orange ball bounces across the floor, each bounce lower than the last.' } },
  { test: 'lighthouse', contender: 'old', prompt: promptSha('prompts/lighthouse.md'), latency_s: 19, art: { file: 'lighthouse.svg', type: 'svg', alt: 'A red and white lighthouse under a moon and stars, its yellow beam crossing the night sky over the sea.' } },
  { test: 'lighthouse', contender: 'new', prompt: promptSha('prompts/lighthouse.md'), latency_s: 600, status: 'timeout', note: 'no answer after 10 minutes' },
];

for (const r of runs) {
  const folder = join(dir, 'runs', r.test, r.contender, '1');
  const artifacts = r.art
    ? [{ type: r.art.type, path: r.art.file, sha256: sha(readFileSync(join(folder, r.art.file))), alt: r.art.alt, ...(r.art.poster ? { poster: r.art.poster } : {}) }]
    : [];
  const run = { $schema: SCHEMA, test: r.test, contender: r.contender, attempt: 1, status: r.status ?? 'ok', started_at: '2026-12-05T18:00:00Z', prompt_sha256: r.prompt, artifacts, latency_s: r.latency_s, ...(r.note ? { note: r.note } : {}), evidence: { level: 'N0' }, recorded_by: 'template:battle' };
  writeFileSync(join(folder, 'run.json'), JSON.stringify(run, null, 2) + '\n');
}

// Made-up votes: Model 2 wins the pelican, the fox and the ball (one tie).
const votes: Array<[string, 'new' | 'old' | 'tie']> = [
  ['pelican-bicycle', 'new'], ['pelican-bicycle', 'new'], ['pelican-bicycle', 'new'],
  ['fox-skateboard', 'new'], ['fox-skateboard', 'old'], ['fox-skateboard', 'new'],
  ['bouncing-ball', 'new'], ['bouncing-ball', 'tie'], ['bouncing-ball', 'new'],
];
let t = Date.parse('2026-12-05T19:00:00Z');
const lines = votes.map(([test, w], i) => {
  t += 12000;
  // Canonical order: a < b ("new#1" < "old#1").
  const winner = w === 'tie' ? 'tie' : w === 'new' ? 'a' : 'b';
  return JSON.stringify({ type: 'pair', test, criterion: 'preference', judge: 'sample:template', a: 'new#1', b: 'old#1', winner, blind: true, left: i % 2 ? 'a' : 'b', session: 'example-1', at: new Date(t).toISOString().replace('.000', '') });
});
writeFileSync(join(dir, 'judgments.jsonl'), lines.join('\n') + '\n');
console.log(`wrote ${runs.length} runs and ${lines.length} votes`);
