// Gallery theme page renderer: plain functions that return HTML strings.
// Artifacts are always <img> (scripts in SVG never run).
import { renderSvg, escapeAttr } from '@my-ai-leaderboard/renderer-svg';
import type { PageModel, TestModel, JudgeModel, CompareItem } from './model.ts';

export type * from './model.ts';
export { renderMarkdown } from './markdown.ts';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LOGO = `<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="7" cy="18" r="5" fill="none" stroke="var(--accent)" stroke-width="2"/><circle cx="19" cy="18" r="5" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M7 18L12 10L19 18M12 10H17" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>`;

export function faviconHref(accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><rect width="26" height="26" rx="6" fill="#16181D"/><circle cx="7" cy="18" r="4.5" fill="none" stroke="${accent}" stroke-width="2"/><circle cx="19" cy="18" r="4.5" fill="none" stroke="${accent}" stroke-width="2"/><path d="M7 18L12 10L19 18M12 10H17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function head(o: { title: string; description: string; accent: string; accentInk: string; css: string; assetBase: string }): string {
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
<meta name="color-scheme" content="light dark">
<meta name="generator" content="my-ai-leaderboard">
<link rel="icon" href="${faviconHref(o.accent)}">
<link rel="preload" href="${o.assetBase}fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${o.assetBase}fonts/space-grotesk-700.woff2" as="font" type="font/woff2" crossorigin>
<style>:root{--accent:${o.accent};--accent-ink:${o.accentInk}}${o.css.replace(/url\(fonts\//g, `url(${o.assetBase}fonts/`)}</style>
</head>`;
}

function comparatorSection(o: { items: CompareItem[]; title: string; progress: string; criterion: string; extraHint?: string }): string {
  const [l, r] = o.items;
  const pane = (side: 'A' | 'B', it: CompareItem | undefined, idx: number) => `<div class="pane">
<span class="side" aria-hidden="true">${side}</span>
<div class="pane-art">${it ? renderSvg({ src: it.src, alt: `Option ${side}`, className: '', eager: false }).replace('<img ', `<img data-side="${idx}" `) : ''}</div>
</div>`;
  return `<section id="compare" class="card compare" data-compare aria-labelledby="compare-h">
<div class="head">
<h2 id="compare-h">${esc(o.title)}</h2>
<span class="status-line" data-progress aria-live="polite">${esc(o.progress)}</span>
</div>
<p class="sr-only" data-pair-label aria-live="polite"></p>
<div class="panes" data-panes>
${pane('A', l, 0)}
${pane('B', r, 1)}
</div>
<div class="votes" data-votes>
<button type="button" class="vote" data-vote="left" aria-keyshortcuts="ArrowLeft">← A is better</button>
<button type="button" class="vote tie" data-vote="tie" aria-keyshortcuts="ArrowDown">↓ Tie</button>
<button type="button" class="vote" data-vote="right" aria-keyshortcuts="ArrowRight">B is better →</button>
</div>
<div class="hint">Keys ← ↓ → · ${esc(o.criterion)} · random sides · some pairs come back with sides swapped${o.extraHint ? ` · ${esc(o.extraHint)}` : ''}</div>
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

function testPanel(t: TestModel, i: number, m: PageModel): string {
  const hidden = i === 0 ? '' : ' hidden';
  const board = m.blocks.leaderboard
    ? `<div class="card board" data-test-panel="${esc(t.id)}"${hidden}>
<div class="head"><h1 id="leaderboard-h-${esc(t.id)}">${esc(t.title)}</h1><span class="byline">${esc(t.criterionLabel)} · blind pairs</span></div>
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
<div class="hl-art">${renderSvg({ src: t.highlight.src, alt: t.highlight.alt, eager: true })}</div>
<div><div class="hl-name">${esc(t.highlight.name)}</div><div class="hl-meta">${esc(t.highlight.meta)}</div></div>
${m.blocks.compare ? '<a class="btn-accent" href="#compare">Compare with another →</a>' : ''}
</aside>`
    : '';
  return board + hl;
}

function chips(m: PageModel, current: string): string {
  if (m.tests.length < 2) return '';
  return `<div class="chips" role="group" aria-label="Test">${m.tests
    .map((t) => `<button type="button" class="chip" data-chip="${esc(t.id)}" aria-pressed="${t.id === current}">${esc(t.shortLabel)}</button>`)
    .join('')}</div>`;
}

function galleryPanel(t: TestModel, i: number, linkCompare: boolean): string {
  const tiles = t.gallery
    .map((g) => {
      const inner = g.ok && g.src
        ? renderSvg({ src: g.src, alt: g.alt })
        : `<div class="failed">${esc(g.failTitle ?? 'Failed')}<span>${esc(g.failNote ?? '')}</span></div>`;
      const tag = linkCompare ? 'a' : 'div';
      const href = linkCompare ? ' href="#compare"' : '';
      return `<li><${tag} class="tile"${href}><div class="thumb">${inner}</div><div class="tile-foot"><span class="tile-name">${esc(g.name)}</span><span class="tile-note">${esc(g.note)}</span></div></${tag}></li>`;
    })
    .join('\n');
  return `<section id="${i === 0 ? 'gallery' : `gallery-${esc(t.id)}`}" class="card" data-test-panel="${esc(t.id)}"${i === 0 ? '' : ' hidden'} aria-labelledby="gallery-h-${esc(t.id)}">
<div class="head"><h2 id="gallery-h-${esc(t.id)}">Gallery · ${esc(t.title)}</h2><span class="byline">${esc(t.selectionNote)}</span></div>
<ul class="grid">
${tiles}
</ul>
</section>`;
}

export function renderPage(m: PageModel, css: string): string {
  const t0 = m.tests[0]!;
  const author = m.author.url ? `<a href="${escapeAttr(m.author.url)}">${esc(m.author.label)}</a>` : esc(m.author.label);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const nav = [
    m.blocks.leaderboard ? `<a href="#leaderboard">Leaderboard</a>` : '',
    m.blocks.gallery ? `<a href="#gallery">Gallery</a>` : '',
    m.blocks.compare ? `<a href="#compare" class="primary">Compare blind</a>` : '',
    `<a href="#methodology">Methodology</a>`,
  ].join('');
  const costCard = m.blocks.cost
    ? m.tests
        .filter((t) => t.costs.length)
        .map((t) => `<div class="card" data-test-panel="${esc(t.id)}"${t === t0 ? '' : ' hidden'}><h3>Cost and time</h3>${t.costs.map((k) => `<div class="kv"><span>${esc(k.name)}</span><span>${esc(k.val)}</span></div>`).join('')}</div>`)
        .join('')
    : '';
  const data = {
    tests: Object.fromEntries(m.tests.map((t) => [t.id, { title: t.title, items: t.compare.items, criterion: t.compare.criterion }])),
    pairsPerSession: m.pairsPerSession,
    repeatShare: m.repeatShare,
  };
  return `${head({ title: `${m.title} · ${t0.title}`, description: m.description, accent: m.accent, accentInk: m.accentInk, css, assetBase: m.assetBase })}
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
<section id="leaderboard" class="lead" aria-label="Leaderboard and highlight">
${m.tests.map((t, i) => testPanel(t, i, m)).join('\n')}
</section>
${m.blocks.gallery ? m.tests.map((t, i) => galleryPanel(t, i, m.blocks.compare)).join('\n') : ''}
${m.blocks.compare && t0.compare.items.length >= 2 ? comparatorSection({ items: t0.compare.items, title: 'Compare blind', progress: `You judged 0 of ${m.pairsPerSession} pairs · names revealed at the end`, criterion: t0.compare.criterion, extraHint: 'your votes stay in your browser' }) : ''}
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
<span>${m.credits.map((c) => (c.url ? `<a href="${escapeAttr(c.url)}">${esc(c.text)}</a>` : esc(c.text))).join(' · ')} · data ${esc(m.license)}</span>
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
  const data = { mode: 'local', judge: m.judge, test: m.test.id, criterion: m.test.criterion, session: m.session, items: m.items, pairs: m.pairs };
  return `${head({ title: `Judge · ${m.title}`, description: 'Blind comparison', accent: m.accent, accentInk: m.accentInk, css, assetBase: m.assetBase })}
<body>
<div class="wrap" style="max-width:1100px">
<header class="top">
<div class="brand"><div class="logo">${LOGO}</div><div><div class="site-title">${esc(m.test.title)}</div><div class="byline">Judging as ${esc(m.judge)} · ${esc(m.test.criterionLabel)} · votes are saved to judgments.jsonl</div></div></div>
</header>
<main id="main">
${comparatorSection({ items: [], title: 'Which one is better?', progress: `You judged 0 of ${m.pairs.length} pairs · names revealed at the end`, criterion: m.test.criterionLabel })}
</main>
</div>
<script type="application/json" id="mal-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="${m.assetBase}app.js" defer></script>
</body>
</html>
`;
}
