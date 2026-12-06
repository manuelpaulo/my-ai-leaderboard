// Browser code for the page (test chips + blind comparator) and for the local
// judging page. Bundled to app.js; no framework.
import { schedule, type ScheduledPair } from '@my-ai-leaderboard/judge-blind';
import type { CompareItem } from './model.ts';

interface SiteData {
  mode?: undefined;
  tests: Record<string, { title: string; items: CompareItem[]; criterion: string }>;
  pairsPerSession: number;
  repeatShare: number;
}
interface LocalData {
  mode: 'local';
  judge: string;
  test: string;
  criterion: string;
  session: string;
  items: CompareItem[];
  pairs: ScheduledPair[];
}
type Data = SiteData | LocalData;

interface Vote {
  pair: ScheduledPair;
  winner: 'a' | 'b' | 'tie';
}

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const dataEl = document.getElementById('mal-data');
const data: Data | null = dataEl ? (JSON.parse(dataEl.textContent || 'null') as Data) : null;
const root = $('[data-compare]');

let items: CompareItem[] = [];
let queue: ScheduledPair[] = [];
let idx = 0;
let votes: Vote[] = [];
let busy = false;
let visible = false;

const byKey = (k: string) => items.find((i) => i.key === k)!;

function siteSession(testId: string): void {
  const d = data as SiteData;
  const t = d.tests[testId];
  items = t ? t.items : [];
  const unique = (items.length * (items.length - 1)) / 2;
  const total = Math.min(d.pairsPerSession, Math.round(unique * (1 + d.repeatShare)));
  queue = schedule(items.map((i) => i.key), { total, repeatShare: d.repeatShare, rand: Math.random });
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

function progress(): string {
  return `You judged ${idx} of ${queue.length} pairs · names revealed at the end`;
}

function show(): void {
  if (!root) return;
  const pair = queue[idx];
  $('[data-progress]', root)!.textContent = progress();
  if (!pair) return finish();
  const left = byKey(pair.left === 'a' ? pair.a : pair.b);
  const right = byKey(pair.left === 'a' ? pair.b : pair.a);
  const imgs = $$<HTMLImageElement>('.pane-art', root);
  [left, right].forEach((it, i) => {
    let img = imgs[i]!.querySelector('img');
    if (!img) {
      img = document.createElement('img');
      img.decoding = 'async';
      imgs[i]!.appendChild(img);
    }
    img.src = it.src;
    img.alt = `Option ${i === 0 ? 'A' : 'B'}`;
  });
  $('[data-pair-label]', root)!.textContent = `Pair ${idx + 1} of ${queue.length}.`;
}

async function vote(choice: 'left' | 'right' | 'tie'): Promise<void> {
  const pair = queue[idx];
  if (!pair || busy) return;
  const winner: Vote['winner'] = choice === 'tie' ? 'tie' : (choice === 'left') === (pair.left === 'a') ? 'a' : 'b';
  if (data?.mode === 'local') {
    busy = true;
    setButtons(false);
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session: data.session, index: idx, a: pair.a, b: pair.b, left: pair.left, repeat: pair.repeat, winner }),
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
  $('[data-panes]', root)!.hidden = true;
  $('[data-votes]', root)!.hidden = true;
  const score = new Map<string, { w: number; n: number }>();
  let rep = 0;
  let repAgree = 0;
  const first = new Map<string, string>();
  for (const v of votes) {
    for (const k of [v.pair.a, v.pair.b]) if (!score.has(k)) score.set(k, { w: 0, n: 0 });
    const sa = score.get(v.pair.a)!;
    const sb = score.get(v.pair.b)!;
    sa.n++;
    sb.n++;
    if (v.winner === 'a') sa.w++;
    else if (v.winner === 'b') sb.w++;
    else {
      sa.w += 0.5;
      sb.w += 0.5;
    }
    const key = `${v.pair.a}|${v.pair.b}`;
    if (v.pair.repeat) {
      rep++;
      if (first.get(key) === v.winner) repAgree++;
    } else first.set(key, v.winner);
  }
  const ranked = [...score.entries()].sort((x, y) => y[1].w / y[1].n - x[1].w / x[1].n);
  const list = ranked.map(([k, s]) => `<li><strong>${escHtml(byKey(k).name)}</strong> · won ${Math.round((100 * s.w) / s.n)}% of ${s.n} pairs</li>`).join('');
  const consistency = rep ? `<p>Repeated pairs (sides swapped): you gave the same answer ${repAgree} of ${rep} times.</p>` : '';
  const local = data?.mode === 'local';
  const reveal = $('[data-reveal]', root)!;
  reveal.innerHTML = `<h3>Names revealed · your picks</h3><ol>${list}</ol>${consistency}${
    local
      ? `<p>Saved ${votes.length} judgments to <code>judgments.jsonl</code>. You can close this tab; run <code>my-ai-leaderboard build</code> to update the page.</p>`
      : `<p>Your votes stay in this browser and do not change this ranking.</p><div class="reveal-actions"><button type="button" class="vote" data-again>Judge again</button></div>`
  }`;
  reveal.hidden = false;
  reveal.focus();
  $('[data-progress]', root)!.textContent = progress();
  $('[data-again]', reveal)?.addEventListener('click', () => siteSession(currentTest));
  if (local) void fetch('/api/done', { method: 'POST', body: JSON.stringify({ session: (data as LocalData).session }) }).catch(() => {});
}

// Test chips (site only)
let currentTest = '';
if (data && data.mode !== 'local') {
  currentTest = Object.keys(data.tests)[0] ?? '';
  $$<HTMLButtonElement>('[data-chip]').forEach((chip) =>
    chip.addEventListener('click', () => {
      currentTest = chip.dataset.chip!;
      $$<HTMLButtonElement>('[data-chip]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      $$('[data-test-panel]').forEach((p) => (p.hidden = p.dataset.testPanel !== currentTest));
      siteSession(currentTest);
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
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (data.mode !== 'local' && !visible && !root.contains(t)) return;
    const map: Record<string, 'left' | 'right' | 'tie'> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'tie' };
    const choice = map[e.key];
    if (!choice || !queue[idx]) return;
    e.preventDefault();
    void vote(choice);
  });
  if (data.mode === 'local') {
    items = data.items;
    queue = data.pairs;
    start();
  } else siteSession(currentTest);
}
