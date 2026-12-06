// Generates the published JSON Schemas from the Zod definitions.
import { writeFileSync, mkdirSync } from 'node:fs';
import { z } from 'zod';
import { Ranking, Run, Judgment } from '../src/schemas.ts';

const BASE = 'https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/';
const out = new URL('../schemas/', import.meta.url);
mkdirSync(out, { recursive: true });

const defs: Array<[string, z.ZodType, string]> = [
  ['ranking', Ranking, 'ranking.yaml (ranking/0.1)'],
  ['run', Run, 'runs/<test>/<contender>/<n>/run.json (ranking/0.1)'],
  ['judgment', Judgment, 'one line of judgments.jsonl (ranking/0.1)'],
];

for (const [name, schema, title] of defs) {
  const json = z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input' }) as Record<string, unknown>;
  const doc = { $id: `${BASE}${name}.schema.json`, title, ...json };
  writeFileSync(new URL(`${name}.schema.json`, out), JSON.stringify(doc, null, 2) + '\n');
  console.log(`wrote packages/spec/schemas/${name}.schema.json`);
}
