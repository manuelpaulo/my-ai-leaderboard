// Regenerates the made-up data of examples/pelican: run.json files and
// judgments.jsonl. Everything here is example data (judge "sample:template",
// recorded_by "template:pelican"); none of it is a result of a real model.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { schedule } from '../packages/plugins/judge-blind/src/index.ts';
import { mulberry32 } from '../packages/cli/src/stats.ts';

const dir = fileURLToPath(new URL('../examples/pelican/', import.meta.url));
const TEST = 'pelican-bicycle';
const PROMPT_SHA = 'b60df10b578f3008ff256ad7120b43e295aa9f43ca3daa9031aacd8aa706db6d';
const SCHEMA = 'https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/run.schema.json';

const runs = [
  { id: 'model-a', strength: 2.2, latency_s: 41, usage: { input_tokens: 31, output_tokens: 2840, reasoning_tokens: 9120, cost_usd: 0.21 }, alt: 'A white pelican with a big orange beak and pouch pedals a red bicycle, feet on the pedals.' },
  { id: 'model-b', strength: 1.3, latency_s: 29, alt: 'A grey-white pelican sits on a blue bicycle; legs reach the frame but not the pedals.' },
  { id: 'model-c', strength: 0.6, latency_s: 18, usage: { input_tokens: 31, output_tokens: 1210, cost_usd: 0.06 }, alt: 'A beige pelican on a tilted green bicycle with a smaller back wheel.' },
  { id: 'model-d', strength: 0, latency_s: 184, alt: 'A white pelican floating above a purple bicycle, not touching it.' },
  { id: 'model-e', strength: -1, latency_s: 12, usage: { input_tokens: 31, output_tokens: 640, cost_usd: 0 }, alt: 'Grey blobs for a pelican above a simple two-wheel outline.' },
];

for (const r of runs) {
  const svg = readFileSync(join(dir, 'runs', TEST, r.id, '1', 'pelican.svg'));
  const run = {
    $schema: SCHEMA,
    test: TEST,
    contender: r.id,
    attempt: 1,
    status: 'ok',
    started_at: '2026-12-05T18:00:00Z',
    prompt_sha256: PROMPT_SHA,
    artifacts: [{ path: 'pelican.svg', sha256: createHash('sha256').update(svg).digest('hex'), type: 'svg', alt: r.alt }],
    ...(r.usage ? { usage: r.usage } : {}),
    latency_s: r.latency_s,
    evidence: { level: 'N0' },
    recorded_by: 'template:pelican',
  };
  writeFileSync(join(dir, 'runs', TEST, r.id, '1', 'run.json'), JSON.stringify(run, null, 2) + '\n');
}
writeFileSync(
  join(dir, 'runs', TEST, 'model-f', '1', 'run.json'),
  JSON.stringify({ $schema: SCHEMA, test: TEST, contender: 'model-f', attempt: 1, status: 'failed', started_at: '2026-12-05T18:00:00Z', prompt_sha256: PROMPT_SHA, artifacts: [], usage: { input_tokens: 31, output_tokens: 128000, reasoning_tokens: 128000, cost_usd: 1.28 }, latency_s: 412, note: 'ran out of tokens without an SVG', evidence: { level: 'N0' }, recorded_by: 'template:pelican' }, null, 2) + '\n',
);

// Two sessions of 30 votes from a made-up judge, drawn from the strengths above.
const rand = mulberry32(2026);
const strength = new Map(runs.map((r) => [`${r.id}#1`, r.strength]));
const lines: string[] = [];
let t = Date.parse('2026-12-05T19:00:00Z');
for (const session of ['example-1', 'example-2']) {
  const pairs = schedule([...strength.keys()], { total: 30, repeatShare: 0.1, rand });
  for (const p of pairs) {
    const pa = 1 / (1 + Math.exp(strength.get(p.b)! - strength.get(p.a)!));
    const u = rand();
    const winner = Math.abs(u - pa) < 0.04 ? 'tie' : u < pa ? 'a' : 'b';
    t += 9000 + Math.floor(rand() * 9000);
    lines.push(JSON.stringify({ type: 'pair', test: TEST, criterion: 'preference', judge: 'sample:template', a: p.a, b: p.b, winner, blind: true, left: p.left, ...(p.repeat ? { repeat: true } : {}), session, at: new Date(t).toISOString().replace('.000', '') }));
  }
}
writeFileSync(join(dir, 'judgments.jsonl'), lines.join('\n') + '\n');
console.log(`wrote ${runs.length + 1} run.json and ${lines.length} judgments${existsSync(dir) ? '' : ''}`);
