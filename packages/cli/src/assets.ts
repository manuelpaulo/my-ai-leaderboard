// Site assets (styles.css, app.js, fonts/) live in dist/site after `pnpm build`.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CliError, EXIT } from './errors.ts';

export function siteAsset(name: string): string {
  const candidates = [new URL('./site/', import.meta.url), new URL('../dist/site/', import.meta.url)];
  for (const c of candidates) {
    const p = join(fileURLToPath(c), name);
    if (existsSync(p)) return p;
  }
  throw new CliError(EXIT.IO, `site asset not found: ${name}`, 'in the repository, run `pnpm build` first');
}
