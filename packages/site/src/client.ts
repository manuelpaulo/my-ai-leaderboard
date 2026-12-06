// Browser code for the page (test chips, blind comparator, click-to-load
// embeds) and for the local judging page. Bundled to app.js; no framework.
import { schedule } from '@my-ai-leaderboard/judge-blind';
import type { CompareItem, JudgePair, MediaModel } from './model.ts';

type Items = Record<string, CompareItem[]>;
interface SiteBoard {
  mode?: undefined;
  layout: 'leaderboard';
  tests: Record<string, { title: string; items: CompareItem[]; criterion: string }>;
  pairsPerSession: number;
  repeatShare: number;
}
interface SiteBattle {
  mode?: undefined;
  layout: 'battle';
  battle: Array<{ test: string; title: string; items: CompareItem[] }>;
  repeatShare: number;
}
interface LocalData {
  mode: 'local';
  judge: string;
  session: string;
  open: boolean;
  items: Items;
  testTitles: Record<string, string>;
  pairs: JudgePair[];
}
type Data = SiteBoard | SiteBattle | LocalData;

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Click-to-load embeds: nothing from X/YouTube/Reddit loads before this click.
const EMBED_OK = /^https:\/\/(www\.youtube-nocookie\.com\/embed\/|platform\.twitter\.com\/embed\/Tweet\.html\?|embed\.reddit\.com\/r\/)/;
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest?.('.embed-play') as HTMLButtonElement | null;
  if (!btn) return;
  const src = btn.dataset.embed ?? '';
  if (!EMBED_OK.test(src)) return;
  const card = btn.closest('.link-card')!;
  const frame = document.createElement('iframe');
  frame.src = src.includes('youtube-nocookie') ? `${src}?autoplay=1` : src;
  frame.title = `Post on ${btn.dataset.platform}`;
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-presentation');
  frame.loading = 'lazy';
  card.querySelector('img, .link-ph')?.remove();
  btn.replaceWith(frame);
  frame.focus();
});

// Videos: one button plays every video of the same comparison, from the start.
function syncVideos(from: Element): void {
  const scope = from.closest('[data-sync]') ?? from.closest('.vid')!;
  const vids = $$<HTMLVideoElement>('video', scope);
  const anyPaused = vids.some((v) => v.paused);
  for (const v of vids) {
    if (anyPaused) {
      v.currentTime = 0;
      void v.play().catch(() => {});
    } else v.pause();
  }
}
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const hit = t.closest?.('.vid-play, .vid video');
  if (hit) syncVideos(hit);
});
const markPlaying = (e: Event) => {
  const v = e.target as HTMLElement;
  if (v.tagName !== 'VIDEO') return;
  const box = v.closest('.vid');
  box?.classList.toggle('playing', !(v as HTMLVideoElement).paused);
  box?.querySelector('.vid-play')?.setAttribute('aria-label', (v as HTMLVideoElement).paused ? 'Play' : 'Pause');
};
document.addEventListener('play', markPlaying, true);
document.addEventListener('pause', markPlaying, true);

const dataEl = document.getElementById('mal-data');
const data: Data | null = dataEl ? (JSON.parse(dataEl.textContent || 'null') as Data) : null;
const root = $('[data-compare]');

let items: Items = {};
let titles: Record<string, string> = {};
let queue: JudgePair[] = [];
let idx = 0;
let votes: Array<{ pair: JudgePair; winner: 'a' | 'b' | 'tie' }> = [];
let busy = false;
let visible = false;
let unit = 'pairs';

const byKey = (test: string, k: string) => items[test]!.find((i) => i.key === k)!;
const shuffle = <T,>(xs: T[]) => {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
};

function boardSession(testId: string): void {
  const d = data as SiteBoard;
  const t = d.tests[testId];
  items = { [testId]: t ? t.items : [] };
  titles = {};
  const n = items[testId]!.length;
  const unique = (n * (n - 1)) / 2;
  const total = Math.min(d.pairsPerSession, Math.round(unique * (1 + d.repeatShare)));
  queue = schedule(items[testId]!.map((i) => i.key), { total, repeatShare: d.repeatShare, rand: Math.random }).map((p) => ({ ...p, test: testId }));
  unit = 'pairs';
  start();
}

function battleSession(): void {
  const d = data as SiteBattle;
  const usable = d.battle.filter((b) => b.items.length === 2);
  items = Object.fromEntries(usable.map((b) => [b.test, b.items]));
  titles = Object.fromEntries(usable.map((b) => [b.test, b.title]));
  queue = shuffle(usable.map((b) => {
    const [a, c] = [b.items[0]!.key, b.items[1]!.key].sort() as [string, string];
    return { test: b.test, a, b: c, left: Math.random() < 0.5 ? 'a' : 'b', repeat: false } as JudgePair;
  }));
  unit = 'tests';
  start();
}

function start(): void {
  idx = 0;
  votes = [];
  if (!root) return;
  $('[data-reveal]', root)!.hidden = true;
  $('[data-panes]', root)!.hidden = false;
  $('[data-votes]', root)!.hidden = false;
  show();
}

const progress = () => `You judged ${idx} of ${queue.length} ${unit} · names revealed at the end`;

function mediaEl(m: MediaModel, side: number): HTMLElement {
  const label = `Option ${side === 0 ? 'A' : 'B'}`;
  if (m.kind === 'video') {
    const box = document.createElement('div');
    box.className = 'vid';
    const v = document.createElement('video');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    if (m.poster) v.poster = m.poster;
    v.src = m.src;
    v.setAttribute('aria-label', label);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vid-play';
    b.setAttribute('aria-label', 'Play');
    b.textContent = '▶';
    box.append(v, b);
    return box;
  }
  const img = document.createElement('img');
  img.decoding = 'async';
  img.src = m.kind === 'image' ? m.src : (m.preview ?? '');
  img.alt = label;
  return img;
}

function show(): void {
  if (!root) return;
  const pair = queue[idx];
  $('[data-progress]', root)!.textContent = progress();
  if (!pair) return finish();
  const left = byKey(pair.test, pair.left === 'a' ? pair.a : pair.b);
  const right = byKey(pair.test, pair.left === 'a' ? pair.b : pair.a);
  const open = data?.mode === 'local' && data.open;
  const arts = $$('.pane-art', root);
  const videos: HTMLVideoElement[] = [];
  [left, right].forEach((it, i) => {
    const el = mediaEl(it.media, i);
    arts[i]!.replaceChildren(el);
    const v = el.querySelector('video');
    if (v) videos.push(v);
    const label = $(`[data-side-label="${i}"]`, root)!;
    label.textContent = open ? `${i === 0 ? 'A' : 'B'} · ${it.name}` : i === 0 ? 'A' : 'B';
    label.classList.toggle('side-named', !!open);
  });
  // Start both videos together so they can be compared frame by frame.
  if (videos.length) Promise.all(videos.map((v) => new Promise((r) => (v.readyState >= 3 ? r(null) : v.addEventListener('canplay', () => r(null), { once: true }))))).then(() => videos.forEach((v) => ((v.currentTime = 0), void v.play().catch(() => {}))));
  const testLine = $('[data-pair-test]', root);
  if (testLine) testLine.textContent = titles[pair.test] ? `Test: ${titles[pair.test]}` : '';
  $('[data-pair-label]', root)!.textContent = `Pair ${idx + 1} of ${queue.length}.`;
}

async function vote(choice: 'left' | 'right' | 'tie'): Promise<void> {
  const pair = queue[idx];
  if (!pair || busy) return;
  const winner = choice === 'tie' ? 'tie' : (choice === 'left') === (pair.left === 'a') ? 'a' : 'b';
  if (data?.mode === 'local') {
    busy = true;
    setButtons(false);
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session: data.session, index: idx, test: pair.test, a: pair.a, b: pair.b, left: pair.left, repeat: pair.repeat, winner }),
      });
      if (!res.ok) throw new Error(await res.text());
    } catch (e) {
      $('[data-progress]', root!)!.textContent = `Could not save this vote: ${(e as Error).message}. Is the judge command still running?`;
      busy = false;
      setButtons(true);
      return;
    }
    busy = false;
    setButtons(true);
  }
  votes.push({ pair, winner });
  idx++;
  show();
}

function setButtons(on: boolean): void {
  $$<HTMLButtonElement>('[data-vote]', root!).forEach((b) => (b.disabled = !on));
}

function finish(): void {
  if (!root) return;
  $$('video', root).forEach((v) => (v as HTMLVideoElement).pause());
  $('[data-panes]', root)!.hidden = true;
  $('[data-votes]', root)!.hidden = true;
  const score = new Map<string, { w: number; n: number; name: string }>();
  let rep = 0;
  let repAgree = 0;
  const first = new Map<string, string>();
  for (const v of votes) {
    for (const k of [v.pair.a, v.pair.b]) {
      const name = byKey(v.pair.test, k).name;
      if (!score.has(name)) score.set(name, { w: 0, n: 0, name });
    }
    const sa = score.get(byKey(v.pair.test, v.pair.a).name)!;
    const sb = score.get(byKey(v.pair.test, v.pair.b).name)!;
    sa.n++;
    sb.n++;
    if (v.winner === 'a') sa.w++;
    else if (v.winner === 'b') sb.w++;
    else {
      sa.w += 0.5;
      sb.w += 0.5;
    }
    const key = `${v.pair.test}|${v.pair.a}|${v.pair.b}`;
    if (v.pair.repeat) {
      rep++;
      if (first.get(key) === v.winner) repAgree++;
    } else first.set(key, v.winner);
  }
  const ranked = [...score.values()].sort((x, y) => y.w / y.n - x.w / x.n);
  const list = ranked.map((s) => `<li><strong>${escHtml(s.name)}</strong> · won ${Math.round((100 * s.w) / s.n)}% of ${s.n} ${unit}</li>`).join('');
  const consistency = rep ? `<p>Repeated pairs (sides swapped): you gave the same answer ${repAgree} of ${rep} times.</p>` : '';
  const local = data?.mode === 'local';
  const reveal = $('[data-reveal]', root)!;
  reveal.innerHTML = `<h3>Names revealed · your picks</h3><ol>${list}</ol>${consistency}${
    local
      ? `<p>Saved ${votes.length} judgments to <code>judgments.jsonl</code>. You can close this tab; run <code>my-ai-leaderboard build</code> to update the page.</p>`
      : `<p>Your votes stay in this browser and do not change this page.</p><div class="reveal-actions"><button type="button" class="vote" data-again>Judge again</button></div>`
  }`;
  reveal.hidden = false;
  reveal.focus();
  $('[data-progress]', root)!.textContent = progress();
  $('[data-again]', reveal)?.addEventListener('click', () => (data && data.mode !== 'local' && data.layout === 'battle' ? battleSession() : boardSession(currentTest)));
  if (local) void fetch('/api/done', { method: 'POST', body: JSON.stringify({ session: (data as LocalData).session }) }).catch(() => {});
}

// Test chips (leaderboard layout)
let currentTest = '';
if (data && data.mode !== 'local' && data.layout === 'leaderboard') {
  currentTest = Object.keys(data.tests)[0] ?? '';
  $$<HTMLButtonElement>('[data-chip]').forEach((chip) =>
    chip.addEventListener('click', () => {
      currentTest = chip.dataset.chip!;
      $$<HTMLButtonElement>('[data-chip]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      $$('[data-test-panel]').forEach((p) => (p.hidden = p.dataset.testPanel !== currentTest));
      $$('[data-test-panel] video').forEach((v) => (v as HTMLVideoElement).pause());
      boardSession(currentTest);
    }),
  );
}

if (root && data) {
  $$<HTMLButtonElement>('[data-vote]', root).forEach((b) => b.addEventListener('click', () => void vote(b.dataset.vote as 'left' | 'right' | 'tie')));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => (visible = es[0]!.intersectionRatio > 0.25), { threshold: [0, 0.25, 0.5] }).observe(root);
  }
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t && /^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(t.tagName)) return;
    if (data.mode !== 'local' && !visible && !root.contains(t)) return;
    const map: Record<string, 'left' | 'right' | 'tie'> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'tie' };
    const choice = map[e.key];
    if (!choice || !queue[idx]) return;
    e.preventDefault();
    void vote(choice);
  });
  if (data.mode === 'local') {
    items = data.items;
    titles = Object.keys(data.testTitles).length > 1 ? data.testTitles : {};
    queue = data.pairs;
    unit = 'pairs';
    start();
  } else if (data.layout === 'battle') battleSession();
  else boardSession(currentTest);
}
