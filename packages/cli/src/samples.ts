// Locates bundled templates and fingerprints their example artifacts, so the
// page can show "Example data" whenever template data is still present.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

export function templateDir(name: string): string | null {
  const candidates = [
    new URL(`./templates/${name}/`, import.meta.url), // dist/cli.js -> dist/templates
    new URL(`../../../examples/${name}/`, import.meta.url), // packages/cli/src -> examples
  ];
  for (const c of candidates) {
    const p = fileURLToPath(c);
    if (existsSync(join(p, 'ranking.yaml'))) return p;
  }
  return null;
}

export function templateNames(): string[] {
  return ['pelican'].filter((n) => templateDir(n));
}

let cache: Set<string> | null = null;

export function sampleHashes(): Set<string> {
  if (cache) return cache;
  cache = new Set();
  const dir = templateDir('pelican');
  if (!dir) return cache;
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d)) {
      const f = join(d, n);
      if (statSync(f).isDirectory()) walk(f);
      else if (n !== 'run.json') cache!.add(createHash('sha256').update(readFileSync(f)).digest('hex'));
    }
  };
  walk(join(dir, 'runs'));
  return cache;
}
