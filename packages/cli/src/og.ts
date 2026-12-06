// og.png: the 1200×630 picture shown when the page is shared on X, Bluesky,
// Slack… Rendered from HTML by a headless Chrome or Chromium already on the
// machine (GitHub's Ubuntu runners have one). Without one, the build goes on.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderOgCard, type PageModel } from '@my-ai-leaderboard/site';
import { stillOf } from './media.ts';

const CANDIDATES = [
  'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'chrome-headless-shell',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

export function findChrome(): string | null {
  const env = process.env.CHROME_PATH;
  if (env) return existsSync(env) ? env : null;
  for (const c of CANDIDATES) {
    if (c.includes('/') || c.includes('\\')) {
      if (existsSync(c)) return c;
      continue;
    }
    try {
      const found = execFileSync(process.platform === 'win32' ? 'where' : 'which', [c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(/\r?\n/)[0];
      if (found) return found;
    } catch {
      /* not on PATH */
    }
  }
  return null;
}

/** HTML of the card for this page: the winners of the first test, or the battle. */
export function ogHtml(m: PageModel, css: string): string {
  const t = m.tests[0]!;
  let images: Array<{ src: string; label: string; winner?: boolean }>;
  let score: string | undefined;
  let subtitle: string;
  if (m.layout === 'battle' && m.battle) {
    const b = m.battle;
    const row = b.rows.find((r) => stillOf(r.left.media) && stillOf(r.right.media)) ?? b.rows[0]!;
    images = [
      { src: stillOf(row.left.media) ?? '', label: b.left.name, winner: row.winner === 'left' },
      { src: stillOf(row.right.media) ?? '', label: b.right.name, winner: row.winner === 'right' },
    ];
    score = `${b.wins.left}–${b.wins.right}`;
    subtitle = `${b.left.name} vs ${b.right.name} · ${b.headline}`;
  } else {
    images = t.rows
      .filter((r) => r.ok)
      .slice(0, 4)
      .map((r, i) => ({ src: stillOf(t.gallery.find((g) => g.name === r.name)?.media) ?? '', label: `${r.rank}. ${r.name}`, winner: i === 0 }));
    subtitle = `${t.title} · ${m.counts.contenders} contenders · judged blind`;
  }
  return renderOgCard({ title: m.title, subtitle, sample: m.sample, accent: m.accent, css, assetBase: 'assets/', images, score });
}

/** Screenshots an HTML file at the given size. Returns an error message, or null. */
export function shoot(chrome: string, htmlFile: string, png: string, w: number, h: number): string | null {
  rmSync(png, { force: true });
  const r = spawnSync(
    chrome,
    ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--allow-file-access-from-files', '--virtual-time-budget=3000', `--window-size=${w},${h}`, `--screenshot=${png}`, pathToFileURL(htmlFile).href],
    { stdio: 'ignore', timeout: 60_000 },
  );
  if (r.error || !existsSync(png) || statSync(png).size === 0) return `the browser did not produce an image (${r.error?.message ?? `exit ${r.status}`})`;
  return null;
}

export async function renderOg(out: string, m: PageModel, css: string): Promise<{ file?: string; skipped?: string }> {
  const chrome = findChrome();
  if (!chrome) return { skipped: process.env.CHROME_PATH ? `CHROME_PATH does not exist: ${process.env.CHROME_PATH}` : 'no Chrome or Chromium found' };
  const html = join(out, '.og.html');
  const png = join(out, 'og.png');
  writeFileSync(html, ogHtml(m, css));
  try {
    const err = shoot(chrome, html, png, 1200, 630);
    return err ? { skipped: err } : { file: png };
  } finally {
    rmSync(html, { force: true });
  }
}
