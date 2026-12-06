// social: pictures and videos to post the results. Per test, a PNG (a pair
// side by side in a battle, a ranked grid otherwise) drawn by a local Chrome,
// and, when both results of a pair are videos, an MP4 with the two videos
// side by side made by a local ffmpeg. Nothing is uploaded anywhere.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderShareCard, renderVideoHeader, type MediaModel, type ShareItem, type PageModel } from '@my-ai-leaderboard/site';
import { pageModel } from './build.ts';
import { findChrome, shoot } from '../og.ts';
import { stillOf } from '../media.ts';
import { siteAsset } from '../assets.ts';
import { CliError, EXIT } from '../errors.ts';

export interface SocialOptions {
  out?: string;
  test?: string;
  video: boolean;
  dryRun: boolean;
}

export interface SocialFile {
  file: string;
  kind: 'png' | 'mp4';
  test: string | null;
  what: string;
}

const W = 1200;
const H = 675; // 16:9, the shape X and LinkedIn show without cropping
const HEADER_H = 110;
const TILE_H = 640;

function hasTool(name: string): boolean {
  try {
    execFileSync(name, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

interface VideoPair {
  test: string;
  title: string;
  left: { name: string; file: string };
  right: { name: string; file: string };
  score?: string;
}

interface Plan {
  pngs: Array<{ name: string; test: string | null; what: string; html: () => string }>;
  videos: Array<VideoPair & { name: string; what: string }>;
}

function plan(dir: string, m: PageModel, test: string | undefined, assetBase: string, css: string, still: (media?: MediaModel) => string): Plan {
  const base = pathToFileURL(resolve(dir)).href.replace(/\/?$/, '/');
  const fileOf = (src: string) => fileURLToPath(base + src.split('#')[0]!.split('/').map(decodeURIComponent).map(encodeURIComponent).join('/'));
  const out: Plan = { pngs: [], videos: [] };
  const footer = `${m.title} · ${m.author.label}`;
  const card = (title: string, subtitle: string, items: ShareItem[], score?: string) => () =>
    renderShareCard({ width: W, height: H, title, subtitle, sample: m.sample, accent: m.accent, css, assetBase, items, score, footer });
  if (m.layout === 'battle' && m.battle) {
    const b = m.battle;
    if (!test) {
      const first = b.rows.find((r) => still(r.left.media) && still(r.right.media)) ?? b.rows[0];
      if (first) {
        out.pngs.push({
          name: 'battle.png', test: null, what: 'overall score',
          html: card(`${b.left.name} vs ${b.right.name}`, b.headline, [
            { src: still(first.left.media), label: b.left.name, winner: b.wins.left > b.wins.right },
            { src: still(first.right.media), label: b.right.name, winner: b.wins.right > b.wins.left },
          ], `${b.wins.left}–${b.wins.right}`),
        });
      }
    }
    for (const r of b.rows) {
      if (test && r.testId !== test) continue;
      const item = (c: typeof r.left, name: string, won: boolean): ShareItem => ({ src: c.media ? still(c.media) : '', label: name, winner: won, fail: c.failTitle ? `${c.failTitle}${c.failNote ? `: ${c.failNote}` : ''}` : c.media?.kind === 'link' ? 'see the post' : undefined });
      out.pngs.push({ name: `${r.testId}.png`, test: r.testId, what: 'side by side', html: card(r.title, `${b.left.name} vs ${b.right.name} · ${r.detail}`, [item(r.left, b.left.name, r.winner === 'left'), item(r.right, b.right.name, r.winner === 'right')], r.winner === 'tie' ? 'tie' : 'vs') });
      if (r.left.media?.kind === 'video' && r.right.media?.kind === 'video') {
        out.videos.push({ name: `${r.testId}.mp4`, what: 'videos side by side', test: r.testId, title: r.title, left: { name: b.left.name, file: fileOf(r.left.media.src) }, right: { name: b.right.name, file: fileOf(r.right.media.src) }, score: r.detail });
      }
    }
    return out;
  }
  for (const t of m.tests) {
    if (test && t.id !== test) continue;
    const byName = new Map(t.gallery.map((g) => [g.name, g]));
    const items = t.rows.map((r): ShareItem => {
      const g = byName.get(r.name);
      return { src: r.ok && g?.media ? still(g.media) : '', label: `${r.rank}. ${r.name}`, sub: r.ok ? `wins ${r.win}` : (g?.failNote ?? r.statusLabel ?? 'failed'), winner: r.rank === 1 && r.ok, fail: r.ok ? (g?.media?.kind === 'link' ? 'see the post' : undefined) : (g?.failTitle ?? 'Failed') };
    });
    out.pngs.push({ name: `${t.id}.png`, test: t.id, what: 'ranked grid', html: card(t.title, `${m.counts.contenders} contenders · ${t.criterionLabel} · judged blind`, items) });
    const top = t.rows.filter((r) => r.ok).slice(0, 2).map((r) => ({ r, media: byName.get(r.name)?.media }));
    if (top.length === 2 && top.every((x) => x.media?.kind === 'video')) {
      const src = (x: (typeof top)[number]) => fileOf((x.media as { src: string }).src);
      out.videos.push({ name: `${t.id}-top2.mp4`, what: '1st and 2nd place videos side by side', test: t.id, title: t.title, left: { name: `1. ${top[0]!.r.name}`, file: src(top[0]!) }, right: { name: `2. ${top[1]!.r.name}`, file: src(top[1]!) } });
    }
  }
  return out;
}

function probe(file: string): { w: number; h: number; d: number } {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  try {
    const j = JSON.parse(r.stdout) as { streams?: Array<{ width: number; height: number }>; format?: { duration?: string } };
    const s = j.streams?.[0];
    return { w: s?.width ?? 16, h: s?.height ?? 9, d: Number(j.format?.duration) || 10 };
  } catch {
    return { w: 16, h: 9, d: 10 };
  }
}

const even = (n: number) => Math.round(n / 2) * 2;

function sideBySide(v: VideoPair, header: string, out: string): string | null {
  const a = probe(v.left.file);
  const b = probe(v.right.file);
  // Both loop until the longer one ends (at most a minute).
  const dur = Math.min(Math.max(a.d, b.d), 60).toFixed(2);
  const tileW = Math.min(960, Math.max(360, even(TILE_H * Math.max(a.w / a.h, b.w / b.h))));
  const tile = (i: number, o: string) => `[${i}:v]scale=${tileW}:${TILE_H}:force_original_aspect_ratio=decrease,pad=${tileW}:${TILE_H}:(ow-iw)/2:(oh-ih)/2:color=0xF4F5F7,setsar=1,fps=30,format=yuv420p[${o}]`;
  const filter = `${tile(0, 'a')};${tile(1, 'b')};[a][b]hstack=inputs=2[ab];[2:v]scale=${tileW * 2}:${HEADER_H},setsar=1,format=yuv420p[h];[h][ab]vstack=inputs=2[v]`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-stream_loop', '-1', '-t', dur, '-i', v.left.file, '-stream_loop', '-1', '-t', dur, '-i', v.right.file, '-loop', '1', '-t', dur, '-i', header, '-filter_complex', filter, '-map', '[v]', '-t', dur, '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out], { encoding: 'utf8', timeout: 300_000 });
  if (r.status !== 0) return (r.stderr || r.error?.message || `ffmpeg exit ${r.status}`).trim().split('\n').slice(-3).join(' ');
  return null;
}

export async function social(dir: string, o: SocialOptions): Promise<{ out: string; files: SocialFile[]; example_data: boolean }> {
  const { model: m } = pageModel(dir);
  if (o.test && !m.tests.some((t) => t.id === o.test)) throw new CliError(EXIT.USAGE, `unknown test "${o.test}"`, `tests: ${m.tests.map((t) => t.id).join(', ')}`);
  const out = resolve(dir, o.out ?? 'social');
  if (out === resolve(dir)) throw new CliError(EXIT.USAGE, '--out cannot be the ranking folder itself');
  const chrome = findChrome();
  if (!chrome && !o.dryRun) throw new CliError(EXIT.IO, process.env.CHROME_PATH ? `CHROME_PATH does not exist: ${process.env.CHROME_PATH}` : 'social pictures are drawn by Chrome or Chromium, and none was found', 'install Chrome or Chromium, or set CHROME_PATH to its binary');
  const css = readFileSync(siteAsset('styles.css'), 'utf8');
  const assetBase = pathToFileURL(dirname(siteAsset('fonts'))).href + '/';
  const base = pathToFileURL(resolve(dir)).href.replace(/\/?$/, '/');
  const work = mkdtempSync(join(tmpdir(), 'mal-social-'));
  const ffmpeg = hasTool('ffmpeg');
  let frames = 0;
  // A still for every result: the image, the video's poster (or a frame), the link's preview.
  const still = (media?: MediaModel): string => {
    if (!media) return '';
    const s = stillOf(media);
    if (s) return base + s;
    if (media.kind === 'video' && ffmpeg) {
      const png = join(work, `frame-${frames++}.png`);
      const src = fileURLToPath(base + media.src.split('#')[0]);
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '0.5', '-i', src, '-frames:v', '1', png]);
      if (r.status === 0) return pathToFileURL(png).href;
    }
    return '';
  };
  try {
    const p = plan(dir, m, o.test, assetBase, css, still);
    if (p.videos.length && o.video && !ffmpeg && !o.dryRun) {
      throw new CliError(EXIT.IO, `${p.videos.length} side-by-side video(s) need ffmpeg, and it was not found`, 'install ffmpeg (https://ffmpeg.org/download.html), or pass --no-video for pictures only');
    }
    const files: SocialFile[] = [
      ...p.pngs.map((x) => ({ file: join(out, x.name), kind: 'png' as const, test: x.test, what: x.what })),
      ...(o.video ? p.videos.map((x) => ({ file: join(out, x.name), kind: 'mp4' as const, test: x.test, what: x.what })) : []),
    ];
    if (o.dryRun) return { out, files, example_data: m.sample };
    mkdirSync(out, { recursive: true });
    p.pngs.forEach((x, i) => {
      const html = join(work, `card-${i}.html`);
      writeFileSync(html, x.html());
      const err = shoot(chrome!, html, join(out, x.name), W, H);
      if (err) throw new CliError(EXIT.IO, `could not draw ${x.name}: ${err}`);
    });
    if (o.video) {
      p.videos.forEach((v, i) => {
        const html = join(work, `header-${i}.html`);
        const png = join(work, `header-${i}.png`);
        const a = probe(v.left.file);
        const b = probe(v.right.file);
        const width = 2 * Math.min(960, Math.max(360, even(TILE_H * Math.max(a.w / a.h, b.w / b.h))));
        writeFileSync(html, renderVideoHeader({ width, height: HEADER_H, title: v.title, left: v.left.name, right: v.right.name, score: v.score, sample: m.sample, accent: m.accent, css, assetBase }));
        const err = shoot(chrome!, html, png, width, HEADER_H);
        if (err) throw new CliError(EXIT.IO, `could not draw the title of ${v.name}: ${err}`);
        const ferr = sideBySide(v, png, join(out, v.name));
        if (ferr) throw new CliError(EXIT.IO, `ffmpeg could not make ${v.name}: ${ferr}`);
      });
    }
    return { out, files, example_data: m.sample };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
