// importer-folder: one file per contender becomes an attempt.
//
//   pelicans/
//     model-a.svg          -> contender "model-a", artifact
//     model-a.json         -> optional sidecar: latency_s, usage, started_at,
//                             transcript_url, alt, note, status
//     model-f.json         -> sidecar without an SVG: a failed attempt
//                             (status defaults to "failed")
//
// File names are turned into contender ids (lowercase, "-" for other chars).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

export interface Sidecar {
  status?: string;
  note?: string;
  latency_s?: number;
  started_at?: string;
  transcript_url?: string;
  alt?: string;
  usage?: { input_tokens?: number; output_tokens?: number; reasoning_tokens?: number; cost_usd?: number };
}

export interface FolderEntry {
  contender: string;
  /** Original file name stem, before slugging. */
  stem: string;
  file?: string;
  sidecar?: Sidecar;
  sidecarFile?: string;
}

export const ARTIFACT_EXTENSIONS = new Set(['.svg']);

export function slugify(stem: string): string {
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/-+$/, '');
}

export function scanFolder(dir: string): { entries: FolderEntry[]; skipped: string[] } {
  const byId = new Map<string, FolderEntry>();
  const skipped: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (name.startsWith('.') || !statSync(full).isFile()) continue;
    const ext = extname(name).toLowerCase();
    const stem = basename(name, extname(name));
    const id = slugify(stem);
    if (!id) {
      skipped.push(name);
      continue;
    }
    const entry = byId.get(id) ?? { contender: id, stem };
    if (ARTIFACT_EXTENSIONS.has(ext)) {
      if (entry.file) skipped.push(name);
      else entry.file = full;
    } else if (ext === '.json') {
      entry.sidecar = JSON.parse(readFileSync(full, 'utf8')) as Sidecar;
      entry.sidecarFile = full;
    } else {
      skipped.push(name);
      continue;
    }
    byId.set(id, entry);
  }
  return { entries: [...byId.values()], skipped };
}
