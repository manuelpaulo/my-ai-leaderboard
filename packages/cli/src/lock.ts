// ranking.lock pins the plugins a ranking was built with (name, version, hash).
// Phase 1 ships only built-in plugins, bundled in the CLI.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type { Issue } from '@my-ai-leaderboard/spec';
import { GENERATOR } from './version.ts';

export interface LockedPlugin {
  version: string;
  type: string;
  sha256: string;
}

export interface LockFile {
  lockfileVersion: 1;
  generator: string;
  plugins: Record<string, LockedPlugin>;
}

declare const __PLUGIN_LOCK__: Record<string, LockedPlugin> | undefined;

export const PLUGIN_NAMES = ['importer-folder', 'validator-svg', 'validator-media', 'renderer-svg', 'renderer-media', 'judge-blind'];

/** In the bundle the hashes are computed at build time; in the repo, from source. */
export function builtinPlugins(): Record<string, LockedPlugin> {
  if (typeof __PLUGIN_LOCK__ !== 'undefined') return __PLUGIN_LOCK__;
  const root = fileURLToPath(new URL('../../plugins/', import.meta.url));
  return computePluginLock(root);
}

export function computePluginLock(pluginsRoot: string): Record<string, LockedPlugin> {
  const out: Record<string, LockedPlugin> = {};
  for (const name of PLUGIN_NAMES) {
    const manifestText = readFileSync(join(pluginsRoot, name, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestText) as { version: string; type: string };
    const h = createHash('sha256').update(manifestText).update(readFileSync(join(pluginsRoot, name, 'src/index.ts')));
    out[name] = { version: manifest.version, type: manifest.type, sha256: h.digest('hex') };
  }
  return out;
}

export function makeLock(): LockFile {
  return { lockfileVersion: 1, generator: GENERATOR, plugins: builtinPlugins() };
}

export function lockIssues(dir: string): Issue[] {
  const file = join(dir, 'ranking.lock');
  const fix = 'run `my-ai-leaderboard lock --yes` to pin the plugins of this CLI version';
  if (!existsSync(file)) return [{ severity: 'warning', file: 'ranking.lock', path: '', rule: 'lock.missing', message: 'ranking.lock is missing', suggestion: fix }];
  let lock: LockFile;
  try {
    lock = JSON.parse(readFileSync(file, 'utf8')) as LockFile;
  } catch (e) {
    return [{ severity: 'error', file: 'ranking.lock', path: '', rule: 'json.syntax', message: (e as Error).message, suggestion: fix }];
  }
  const issues: Issue[] = [];
  for (const [name, p] of Object.entries(builtinPlugins())) {
    const l = lock.plugins?.[name];
    if (!l || l.version !== p.version || l.sha256 !== p.sha256) {
      issues.push({ severity: 'warning', file: 'ranking.lock', path: `plugins.${name}`, rule: 'lock.mismatch', message: `plugin ${name} differs from the one pinned in ranking.lock (${l ? l.version : 'not pinned'} → ${p.version})`, suggestion: fix });
    }
  }
  return issues;
}
