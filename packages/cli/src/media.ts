// How a recorded attempt is shown: its first artifact as a page media item,
// and the list of files that must be published with the site.
import type { RunT, ArtifactT } from '@my-ai-leaderboard/spec';
import type { MediaModel } from '@my-ai-leaderboard/site';

type RunRef = Pick<RunT, 'test' | 'contender' | 'attempt'>;

export function artifactUrl(run: RunRef, path: string): string {
  return `runs/${encodeURIComponent(run.test)}/${encodeURIComponent(run.contender)}/${run.attempt}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** Every file of an artifact, relative to the attempt folder. */
export function artifactFiles(a: ArtifactT): string[] {
  if (a.type === 'link') return a.preview ? [a.preview.path] : [];
  return a.poster ? [a.path, a.poster] : [a.path];
}

export function mediaOf(run: RunT, alt: string, base = ''): MediaModel | undefined {
  const a = run.artifacts[0];
  if (!a) return undefined;
  const url = (p: string) => base + artifactUrl(run, p);
  const text = a.alt ?? alt;
  if (a.type === 'link') return { kind: 'link', url: a.url, platform: a.platform, ...(a.preview ? { preview: url(a.preview.path) } : {}), alt: text, ...(a.title ? { title: a.title } : {}), ...(a.playable ? { playable: true } : {}) };
  if (a.type === 'video') return { kind: 'video', src: url(a.path), ...(a.poster ? { poster: url(a.poster) } : {}), alt: text };
  return { kind: 'image', src: url(a.path), alt: text };
}

/** Results that can go in the blind comparator: links show who posted them. */
export const blindable = (m: MediaModel | undefined): m is MediaModel => !!m && m.kind !== 'link';

/** A still picture of a result, for og.png and the social kit. */
export function stillOf(m: MediaModel | undefined): string | undefined {
  if (!m) return undefined;
  if (m.kind === 'image') return m.src;
  if (m.kind === 'video') return m.poster;
  return m.preview;
}
