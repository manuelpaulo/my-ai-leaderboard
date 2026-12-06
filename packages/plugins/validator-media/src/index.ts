// validator-media: recognises images and videos by their first bytes (not by
// extension) and flags files too big to publish on GitHub Pages.

export type MediaKind = 'png' | 'jpeg' | 'webp' | 'gif' | 'mp4' | 'webm';

export interface MediaCheck {
  status: 'ok' | 'invalid' | 'truncated';
  kind?: MediaKind;
  type?: 'image' | 'video';
  reason?: string;
  warnings: string[];
}

export const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
export const VIDEO_EXT = new Set(['.mp4', '.webm', '.m4v']);
/** GitHub refuses files over 100 MB; Pages sites should stay under 1 GB. */
export const MAX_BYTES = 100 * 1024 * 1024;
export const WARN_IMAGE_BYTES = 5 * 1024 * 1024;
export const WARN_VIDEO_BYTES = 40 * 1024 * 1024;

const ascii = (b: Uint8Array, from: number, len: number) => String.fromCharCode(...b.subarray(from, from + len));

export function sniff(b: Uint8Array): MediaKind | null {
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) return 'gif';
  if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') return 'mp4';
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  return null;
}

export function checkMedia(b: Uint8Array): MediaCheck {
  const warnings: string[] = [];
  if (b.length === 0) return { status: 'invalid', reason: 'empty file', warnings };
  const kind = sniff(b);
  if (!kind) return { status: 'invalid', reason: 'not a PNG, JPEG, WebP, GIF, MP4 or WebM file', warnings };
  const type = kind === 'mp4' || kind === 'webm' ? 'video' : 'image';
  if (b.length > MAX_BYTES) return { status: 'invalid', kind, type, reason: `${Math.round(b.length / 1048576)} MB: GitHub refuses files over 100 MB`, warnings };
  // Cut-off images: PNG must end with IEND, JPEG with EOI.
  if (kind === 'png' && ascii(b, b.length - 8, 4) !== 'IEND') return { status: 'truncated', kind, type, reason: 'PNG ends before IEND', warnings };
  if (kind === 'jpeg' && !(b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9)) warnings.push('JPEG does not end with an end-of-image marker (may be cut off)');
  if (type === 'image' && b.length > WARN_IMAGE_BYTES) warnings.push(`${(b.length / 1048576).toFixed(1)} MB image: consider compressing it (WebP or JPEG)`);
  if (type === 'video' && b.length > WARN_VIDEO_BYTES) warnings.push(`${Math.round(b.length / 1048576)} MB video: consider compressing it, the whole site must stay under 1 GB`);
  return { status: 'ok', kind, type, warnings };
}
