// Gallery theme page renderer: plain functions that return HTML strings.
// Results are images (<img>, never inline SVG), videos (<video>) or links to
// posts that load nothing from third parties until clicked.
import { renderSvg, escapeAttr } from '@my-ai-leaderboard/renderer-svg';
import { renderVideo, renderLink } from '@my-ai-leaderboard/renderer-media';
import type { PageModel, TestModel, JudgeModel, CompareItem, MediaModel, BattleModel, BattleRow } from './model.ts';

export type * from './model.ts';
export { renderMarkdown } from './markdown.ts';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LOGO = `<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="7" cy="18" r="5" fill="none" stroke="var(--accent)" stroke-width="2"/><circle cx="19" cy="18" r="5" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M7 18L12 10L19 18M12 10H17" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>`;

export function faviconHref(accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><rect width="26" height="26" rx="6" fill="#16181D"/><circle cx="7" cy="18" r="4.5" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="19" cy="18" r="4.5" fill="none" stroke="${accent}" stroke-width="2"/><path d="M7 18L12 10L19 18M12 10H17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function renderMedia(m: MediaModel, o: { eager?: boolean; side?: number } = {}): string {
  const side = o.side !== undefined ? ` data-side="${o.side}"` : '';
  if (m.kind === 'image') return renderSvg({ src: m.src, alt: m.alt, eager: o.eager }).replace('<img ', `<img${side} `);
  if (m.kind === 'video') return renderVideo({ src: m.src, poster: m.poster, alt: m.alt }).replace('<video ', `<video${side} `);
  return renderLink({ url: m.url, platform: m.platform, preview: m.preview, alt: m.alt, title: m.title, playable: m.playable });
}

function head(o: { title: string; description: string; accent: string; accentInk: string; css: string; assetBase: string; ogImage?: string; siteUrl?: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:type" content="website">
${o.siteUrl ? `<meta property="og:url" content="${esc(o.siteUrl)}">\n<link rel="canonical" href="${esc(o.siteUrl)}">\n` : ''}${o.ogImage ? `<meta property="og:image" content="${esc(o.ogImage)}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${esc(o.ogImage)}">\n` : ''}<meta name="color-scheme" content="light dark">
<meta name="generator" content="my-ai-leaderboard">
<link rel="icon" href="${faviconHref(o.accent)}">
<link rel="preload" href="${o.assetBase}fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${o.assetBase}fonts/space-grotesk-700.woff2" as="font" type="font/woff2" crossorigin>
<style>:root{--accent:${o.accent};--accent-ink:${o.accentInk}}${o.css.replace(/url\(fonts\//g, `url(${o.assetBase}fonts/`)}</style>
</head>`;
}

function comparatorSection(o: { first?: [CompareItem, CompareItem]; title: string; progress: string; criterion: string; extraHint?: string; open?: boolean }): string {
  const pane = (side: 'A' | 'B', it: CompareItem | undefined, idx: number) => `<div class="pane">
<span class="side" data-side-label="${idx}">${side}</span>
<div class="pane-art">${it ? renderMedia(it.media, { side: idx }) : ''}</div>
</div>`;
  return `<section id="compare" class="card compare" data-compare aria-labelledby="compare-h">
<div class="head">
<h2 id="compare-h">${esc(o.title)}</h2>
<span class="status-line" data-progress aria-live="polite">${esc(o.progress)}</span>
</div>
<p class="byline" data-pair-test></p>
<p class="sr-only" data-pair-label aria-live="polite"></p>
<div class="panes" data-panes data-sync>
${pane('A', o.first?.[0], 0)}
${pane('B', o.first?.[1], 1)}
</div>
<div class="votes" data-votes>
<button type="button" class="vote" data-vote="left" aria-keyshortcuts="ArrowLeft">← A is better</button>
<button type="button" class="vote tie" data-vote="tie" aria-keyshortcuts="ArrowDown">↓ Tie</button>
<button type="button" class="vote" data-vote="right" aria-keyshortcuts="ArrowRight">B is better →</button>
</div>
<div class="hint">Keys ← ↓ → · ${esc(o.criterion)} · ${o.open ? 'names shown: recorded as not blind' : 'random sides · some pairs come back with sides swapped'}${o.extraHint ? ` · ${esc(o.extraHint)}` : ''}</div>
<div class="reveal" data-reveal hidden tabindex="-1"></div>
</section>`;
}

function rowHtml(r: TestModel['rows'][number]): string {
  const aria = r.ok
    ? `${r.name}: estimated ${Math.round(r.score)}, 95% interval ${Math.round(r.lo)} to ${Math.round(r.hi)}`
    : `${r.name}: ${r.statusLabel ?? 'failed'}, counts as a loss; interval ${Math.round(r.lo)} to ${Math.round(r.hi)}`;
  return `<li class="rk rk-row${r.rank === 1 ? ' first' : ''}">
<span class="rk-pos">${r.rank}</span>
<div class="who"><div class="mark" style="background:${esc(r.color)}" aria-hidden="true">${esc(r.mark)}</div><div style="min-width:0"><div class="name">${esc(r.name)}</div><div class="setup">${esc(r.setup)}${r.ok ? '' : ` · <span class="failtag">${esc(r.statusLabel ?? 'failed')}</span>`}</div></div></div>
<div class="bar" role="img" aria-label="${esc(aria)}"><div class="track"></div><div class="ci" style="left:${r.lo.toFixed(1)}%;width:${(r.hi - r.lo).toFixed(1)}%"></div><div class="pt" style="left:${r.score.toFixed(1)}%"></div></div>
<span class="win">${esc(r.win)}</span>
</li>`;
}

function chips(m: PageModel, current: string): string {
  if (m.tests.length < 2) return '';
  return `<div class="chips" role="group" aria-label="Test">${m.tests
    .map((t) => `<button type="button" class="chip" data-chip="${esc(t.id)}" aria-pressed="${t.id === current}">${esc(t.shortLabel)}</button>`)
    .join('')}</div>`;
}

function testPanel(t: TestModel, i: number, m: PageModel): string {
  const hidden = i === 0 ? '' : ' hidden';
  const board = m.blocks.leaderboard
    ? `<div class="card board" data-test-panel="${esc(t.id)}"${hidden}>
<div class="head"><h1>${esc(t.title)}</h1><span class="byline">${esc(t.criterionLabel)} · blind pairs</span></div>
${chips(m, t.id)}
<ol class="rows" aria-label="Leaderboard">
<li class="rk rk-h" aria-hidden="true"><span>#</span><span>Contender</span><span class="rk-barlabel">Estimated strength and 95% interval</span><span style="text-align:right">Wins</span></li>
${t.rows.map(rowHtml).join('\n')}
</ol>
<div class="note">Sorted by the lower end of the interval. A failure counts as a loss.</div>
</div>`
    : '';
  const hl = m.blocks.highlight && t.highlight
    ? `<aside class="card highlight" aria-label="Highlight: first place" data-test-panel="${esc(t.id)}"${hidden}>
<div class="hl-label">Highlight · 1st place</div>
<div class="hl-art">${renderMedia(t.highlight.media, { eager: true })}</div>
<div><div class="hl-name">${esc(t.highlight.name)}</div><div class="hl-meta">${esc(t.highlight.meta)}</div></div>
${m.blocks.compare && t.compare.items.length >= 2 ? '<a class="btn-accent" href="#compare">Compare with another →</a>' : ''}
</aside>`
    : '';
  return board + hl;
}

function failBox(title?: string, note?: string): string {
  return `<div class="failed">${esc(title ?? 'Failed')}<span>${esc(note ?? '')}</span></div>`;
}

function galleryPanel(t: TestModel, i: number, linkCompare: boolean): string {
  const tiles = t.gallery
    .map((g) => {
      const isLink = g.media?.kind === 'link';
      const inner = g.ok && g.media ? renderMedia(g.media) : failBox(g.failTitle, g.failNote);
      // Tiles with videos or embeds stay plain boxes: nested controls inside a link are not allowed.
      const tag = linkCompare && !isLink && g.media?.kind !== 'video' ? 'a' : 'div';
      const href = tag === 'a' ? ' href="#compare"' : '';
      return `<li><${tag} class="tile"${href}><div class="thumb${isLink ? ' thumb-link' : ''}">${inner}</div><div class="tile-foot"><span class="tile-name">${esc(g.name)}</span><span class="tile-note">${esc(g.note)}</span></div></${tag}></li>`;
    })
    .join('\n');
  return `<section id="${i === 0 ? 'gallery' : `gallery-${esc(t.id)}`}" class="card" data-test-panel="${esc(t.id)}"${i === 0 ? '' : ' hidden'} aria-labelledby="gallery-h-${esc(t.id)}">
<div class="head"><h2 id="gallery-h-${esc(t.id)}">Gallery · ${esc(t.title)}</h2><span class="byline">${esc(t.selectionNote)}</span></div>
<ul class="grid">
${tiles}
</ul>
</section>`;
}

function battleSide(s: BattleModel['left'], align: 'left' | 'right'): string {
  return `<div class="bt-side bt-${align}"><div class="mark mark-lg" style="background:${esc(s.color)}" aria-hidden="true">${esc(s.mark)}</div><div><div class="bt-name">${esc(s.name)}</div><div class="setup">${esc(s.setup)}</div></div></div>`;
}

function battleCell(c: BattleRow['left'], won: boolean, name: string): string {
  return `<div class="bt-cell${won ? ' bt-won' : ''}">
<div class="bt-cell-head"><span class="tile-name">${esc(name)}</span>${won ? '<span class="bt-badge">Winner</span>' : ''}<span class="tile-note">${esc(c.note)}</span></div>
<div class="pane-art${c.media?.kind === 'link' ? ' thumb-link' : ''}">${c.media ? renderMedia(c.media) : failBox(c.failTitle, c.failNote)}</div>
</div>`;
}

function battleSections(m: PageModel, b: BattleModel): string {
  const hero = `<section id="leaderboard" class="card bt-hero" aria-labelledby="bt-h">
<h1 id="bt-h" class="sr-only">${esc(b.left.name)} versus ${esc(b.right.name)}</h1>
<div class="bt-top">
${battleSide(b.left, 'left')}
<div class="bt-score" aria-label="${b.wins.left} to ${b.wins.right}, ${b.wins.ties} tied"><span>${b.wins.left}</span><span class="bt-dash">–</span><span>${b.wins.right}</span></div>
${battleSide(b.right, 'right')}
</div>
<p class="bt-headline">${esc(b.headline)}</p>
${b.interval ? `<p class="note bt-center">${esc(b.interval)}</p>` : ''}
${b.caution ? `<p class="bt-caution">${esc(b.caution)}</p>` : ''}
<p class="note bt-center">${esc(b.judging)}</p>
</section>`;
  const rows = b.rows
    .map((r) => `<article class="card bt-row" aria-labelledby="bt-${esc(r.testId)}">
<div class="head"><h2 id="bt-${esc(r.testId)}">${esc(r.title)}</h2><span class="byline">${esc(r.detail)}</span></div>
<p class="bt-prompt"><span class="muted">Prompt:</span> ${esc(r.prompt)}</p>
<div class="bt-pair" data-sync>
${battleCell(r.left, r.winner === 'left', b.left.name)}
${battleCell(r.right, r.winner === 'right', b.right.name)}
</div>
</article>`)
    .join('\n');
  const first = b.compare[0];
  const compare = m.blocks.compare && first && first.items.length === 2
    ? comparatorSection({ first: [first.items[0]!, first.items[1]!], title: 'Judge it yourself, blind', progress: `You judged 0 of ${b.compare.length} tests · names revealed at the end`, criterion: 'which result is better', extraHint: 'your votes stay in your browser' })
    : '';
  return `${hero}\n<div id="gallery" class="bt-rows">\n${rows}\n</div>\n${compare}`;
}

export function renderPage(m: PageModel, css: string): string {
  const t0 = m.tests[0]!;
  const author = m.author.url ? `<a href="${escapeAttr(m.author.url)}">${esc(m.author.label)}</a>` : esc(m.author.label);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const battle = m.layout === 'battle' && m.battle;
  const nav = [
    `<a href="#leaderboard">${battle ? 'Score' : 'Leaderboard'}</a>`,
    m.blocks.gallery || battle ? `<a href="#gallery">${battle ? 'Tests' : 'Gallery'}</a>` : '',
    m.blocks.compare ? `<a href="#compare" class="primary">Compare blind</a>` : '',
    `<a href="#methodology">Methodology</a>`,
  ].join('');
  const kv = (k: { name: string; val: string }) => `<div class="kv"><span>${esc(k.name)}</span><span>${esc(k.val)}</span></div>`;
  const withCosts = m.tests.filter((t) => t.costs.length);
  const costCard = !m.blocks.cost || !withCosts.length
    ? ''
    : battle
      ? `<div class="card"><h3>Cost and time</h3>${withCosts.map((t) => `${withCosts.length > 1 ? `<div class="kv-group">${esc(t.title)}</div>` : ''}${t.costs.map(kv).join('')}`).join('')}</div>`
      : withCosts.map((t) => `<div class="card" data-test-panel="${esc(t.id)}"${t !== t0 ? ' hidden' : ''}><h3>Cost and time</h3>${t.costs.map(kv).join('')}</div>`).join('');
  const data = battle
    ? { layout: 'battle', battle: m.battle!.compare, repeatShare: m.repeatShare }
    : { layout: 'leaderboard', tests: Object.fromEntries(m.tests.map((t) => [t.id, { title: t.title, items: t.compare.items, criterion: t.compare.criterion }])), pairsPerSession: m.pairsPerSession, repeatShare: m.repeatShare };
  const body = battle
    ? battleSections(m, m.battle!)
    : `<section id="leaderboard" class="lead" aria-label="Leaderboard and highlight">
${m.tests.map((t, i) => testPanel(t, i, m)).join('\n')}
</section>
${m.blocks.gallery ? m.tests.map((t, i) => galleryPanel(t, i, m.blocks.compare)).join('\n') : ''}
${m.blocks.compare && t0.compare.items.length >= 2 ? comparatorSection({ first: [t0.compare.items[0]!, t0.compare.items[1]!], title: 'Compare blind', progress: `You judged 0 of ${m.pairsPerSession} pairs · names revealed at the end`, criterion: t0.compare.criterion, extraHint: 'your votes stay in your browser' }) : ''}`;
  const pageTitle = battle ? `${m.battle!.left.name} vs ${m.battle!.right.name} · ${m.title}` : `${m.title} · ${t0.title}`;
  return `${head({ title: pageTitle, description: m.description, accent: m.accent, accentInk: m.accentInk, css, assetBase: m.assetBase, ogImage: m.ogImage, siteUrl: m.siteUrl })}
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="wrap">
<header class="top">
<div class="brand">
<div class="logo">${LOGO}</div>
<div><div class="site-title">${esc(m.title)}</div><div class="byline">${author} · updated ${esc(m.updated)} · ${plural(m.counts.tests, 'test')}, ${plural(m.counts.contenders, 'contender')}</div></div>
<span class="badge badge-trust" title="${esc(m.trust.explain)}">${esc(m.trust.label)}</span>
${m.sample ? '<span class="badge badge-sample">Example data</span>' : ''}
</div>
<nav class="nav" aria-label="Sections">${nav}</nav>
</header>
<main id="main" class="wrap" style="padding:0;gap:24px">
${m.sample ? '<p class="sample-note"><strong>Example data.</strong> These contenders, pictures and votes come from the template and are made up. They are not results of real models.</p>' : ''}
${body}
<section class="trio" aria-label="Cost and methodology">
${costCard}
<div id="methodology" class="card method">
<h3>Methodology</h3>
<div class="prose">${m.methodology.summary.map((s) => `<p>${s}</p>`).join('')}</div>
${m.methodology.html ? `<div class="prose">${m.methodology.html}</div>` : ''}
<div class="prose"><p><strong>Disclosures:</strong> ${esc(m.methodology.disclosures)}</p></div>
<a href="${escapeAttr(m.dataUrl)}" style="font-weight:600;font-size:14px">Download the data (ranking.json) →</a>
</div>
</section>
</main>
<footer class="foot">
<span>${m.credits.map((c) => (c.url ? `<a href="${escapeAttr(c.url)}">${esc(c.text)}</a>` : esc(c.text))).join(' · ')}${m.credits.length ? ' · ' : ''}data ${esc(m.license)}</span>
<span>Made with <a href="https://github.com/manuelpaulo/my-ai-leaderboard">my-ai-leaderboard</a> · Gallery theme</span>
</footer>
</div>
<script type="application/json" id="mal-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="${m.assetBase}app.js" defer></script>
</body>
</html>
`;
}

/** The local judging page served by `my-ai-leaderboard judge`. */
export function renderJudgePage(m: JudgeModel, css: string): string {
  const data = { mode: 'local', judge: m.judge, session: m.session, open: m.open, items: m.items, testTitles: m.testTitles, pairs: m.pairs };
  return `${head({ title: `Judge · ${m.title}`, description: 'Blind comparison', accent: m.accent, accentInk: m.accentInk, css, assetBase: m.assetBase })}
<body>
<div class="wrap" style="max-width:1100px">
<header class="top">
<div class="brand"><div class="logo">${LOGO}</div><div><div class="site-title">${esc(m.heading)}</div><div class="byline">Judging as ${esc(m.judge)} · ${esc(m.criterionLabel)} · ${m.open ? 'names shown (not blind)' : 'blind'} · votes are saved to judgments.jsonl</div></div></div>
</header>
<main id="main">
${comparatorSection({ title: 'Which one is better?', progress: `You judged 0 of ${m.pairs.length} pairs · names revealed at the end`, criterion: m.criterionLabel, open: m.open })}
</main>
</div>
<script type="application/json" id="mal-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="${m.assetBase}app.js" defer></script>
</body>
</html>
`;
}

export interface ShareItem {
  /** Still picture; empty for a failed attempt. */
  src: string;
  label: string;
  sub?: string;
  winner?: boolean;
  fail?: string;
}

const cardCss = (accent: string, css: string, assetBase: string, w: number, h: number) => `:root{--accent:${accent}}${css.replace(/url\(fonts\//g, `url(${assetBase}fonts/`)}
html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:#F4F5F7;color:#16181D;font-family:Inter,system-ui,sans-serif;color-scheme:light}
.og{box-sizing:border-box;width:${w}px;height:${h}px;padding:40px 48px;display:flex;flex-direction:column;gap:20px}
.og-top{display:flex;align-items:center;gap:18px}.og-top .logo{width:56px;height:56px;border-radius:14px;flex:none}
.og-title{font-family:"Space Grotesk",sans-serif;font-weight:700;font-size:42px;letter-spacing:-.02em;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.og-sub{font-size:21px;color:#5B616E;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.og-row{flex:1;display:grid;gap:16px;min-height:0}
.og-fig{margin:0;display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0}
.og-art{flex:1;min-height:0;background:#fff;border-radius:16px;display:flex;align-items:center;justify-content:center;overflow:hidden;border:3px solid transparent}
.og-win .og-art{border-color:var(--accent)}
.og-art img{width:92%;height:92%;object-fit:contain}
.og-none{color:#9A2A12;font-weight:600;font-size:20px;text-align:center;padding:8px}
figcaption{font-weight:600;font-size:20px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
figcaption small{display:block;font-weight:400;font-size:15px;color:#5B616E}
.og-score{align-self:center;font-family:"Space Grotesk",sans-serif;font-weight:700;font-size:72px;padding:0 10px}
.og-badge{margin-left:auto;flex:none;font-size:19px;font-weight:600;padding:8px 14px;border-radius:999px;background:#FFF1D6;color:#7A4B00}
.og-foot{font-size:16px;color:#5B616E;display:flex;justify-content:space-between}`;

/** A picture for sharing: one row (≤4 results, or a pair with the score) or a grid. */
export function renderShareCard(o: { width: number; height: number; title: string; subtitle: string; sample: boolean; accent: string; css: string; assetBase: string; items: ShareItem[]; score?: string; footer?: string }): string {
  const fig = (i: ShareItem) => `<figure class="og-fig${i.winner ? ' og-win' : ''}"><div class="og-art">${i.src ? `<img src="${esc(i.src)}" alt="">` : `<span class="og-none">${esc(i.fail ?? 'no result')}</span>`}</div><figcaption>${esc(i.label)}${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</figcaption></figure>`;
  const items = o.items.slice(0, 10);
  const n = items.length;
  let row: string;
  let cols: string;
  if (o.score && n === 2) {
    cols = 'grid-template-columns:1fr auto 1fr';
    row = `${fig(items[0]!)}<div class="og-score">${esc(o.score)}</div>${fig(items[1]!)}`;
  } else {
    const c = n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : n <= 8 ? 4 : 5;
    cols = `grid-template-columns:repeat(${c},minmax(0,1fr));grid-template-rows:repeat(${Math.ceil(n / c) || 1},minmax(0,1fr))`;
    row = items.map(fig).join('');
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${cardCss(o.accent, o.css, o.assetBase, o.width, o.height)}</style></head><body><div class="og">
<div class="og-top"><div class="logo">${LOGO}</div><div style="min-width:0"><div class="og-title">${esc(o.title)}</div><div class="og-sub">${esc(o.subtitle)}</div></div>${o.sample ? '<span class="og-badge">Example data</span>' : ''}</div>
<div class="og-row" style="${cols}">${row}</div>
${o.footer ? `<div class="og-foot"><span>${esc(o.footer)}</span><span>my-ai-leaderboard</span></div>` : ''}
</div></body></html>`;
}

/** 1200×630 card rendered to og.png by a headless browser at build time. */
export function renderOgCard(o: { title: string; subtitle: string; sample: boolean; accent: string; css: string; assetBase: string; images: Array<{ src: string; label: string; winner?: boolean }>; score?: string }): string {
  return renderShareCard({ width: 1200, height: 630, title: o.title, subtitle: o.subtitle, sample: o.sample, accent: o.accent, css: o.css, assetBase: o.assetBase, items: o.images, score: o.score });
}

/** Title strip placed above two videos side by side (social MP4). */
export function renderVideoHeader(o: { width: number; height: number; title: string; left: string; right: string; score?: string; sample: boolean; accent: string; css: string; assetBase: string }): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${cardCss(o.accent, o.css, o.assetBase, o.width, o.height)}
.vh{box-sizing:border-box;width:${o.width}px;height:${o.height}px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:0 28px;gap:16px;background:#16181D;color:#fff}
.vh-name{font-family:"Space Grotesk",sans-serif;font-weight:700;font-size:${Math.round(o.height * 0.3)}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vh-r{text-align:right}
.vh-mid{text-align:center;font-size:${Math.round(o.height * 0.17)}px;color:#C9CDD6;max-width:${Math.round(o.width * 0.4)}px}
.vh-mid b{display:block;color:var(--accent);font-size:${Math.round(o.height * 0.13)}px;letter-spacing:.06em;text-transform:uppercase}
</style></head><body><div class="vh"><div class="vh-name">${esc(o.left)}</div><div class="vh-mid">${o.sample ? '<b>Example data</b>' : ''}${esc(o.title)}${o.score ? ` · ${esc(o.score)}` : ''}</div><div class="vh-name vh-r">${esc(o.right)}</div></div></body></html>`;
}
