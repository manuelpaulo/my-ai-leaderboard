// importer-folder: one file per contender becomes an attempt.
//
//   results/
//     model-a.svg          -> contender "model-a", artifact (svg, png, jpg,
//                             webp, gif, mp4, webm)
//     model-a.json         -> optional sidecar: latency_s, usage, started_at,
//                             transcript_url, alt, note, status, url, title, playable
//     model-b.mp4 + model-b.jpg   -> video with its poster image
//     model-c.json {"url": "https://x.com/…/status/…"} (+ model-c.png)
//                          -> link to a public post (+ its preview image)
//     model-f.json         -> sidecar without a file or url: a failed
//                             attempt (status defaults to "failed")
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
  /** Link to a public post with the result (X, YouTube, Reddit, …). */
  url?: string;
  title?: string;
  /** The url runs the result itself (a game or app to try). */
  playable?: boolean;
}

export interface FolderEntry {
  contender: string;
  /** Original file name stem, before slugging. */
  stem: string;
  /** All result files for this contender (artifact, poster or preview). */
  files: string[];
  sidecar?: Sidecar;
  sidecarFile?: string;
}

export const ARTIFACT_EXTENSIONS = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.mp4', '.webm', '.m4v']);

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
    const entry: FolderEntry = byId.get(id) ?? { contender: id, stem, files: [] };
    if (ARTIFACT_EXTENSIONS.has(ext)) {
      entry.files.push(full);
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
