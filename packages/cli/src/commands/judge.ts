// judge: serves the blind comparator on localhost and appends every vote to
// judgments.jsonl. Only a person at the keyboard can record human: judgments.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, normalize, extname, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { renderJudgePage } from '@my-ai-leaderboard/site';
import { schedule, checkHumanJudge, pairKey } from '@my-ai-leaderboard/judge-blind';
import { Judgment, type JudgmentT } from '@my-ai-leaderboard/spec';
import { loadProject, hasErrors } from '../project.ts';
import { computeResults, targetOf } from '../results.ts';
import { mulberry32 } from '../stats.ts';
import { CliError, EXIT } from '../errors.ts';
import { siteAsset } from '../assets.ts';
import { displayName, inkOn } from './build.ts';

export interface JudgeOptions {
  judge?: string;
  test?: string;
  pairs?: number;
  port: number;
  host: string;
  interactive: boolean;
  log: (msg: string) => void;
  ask?: (question: string) => Promise<string>;
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

export function defaultJudge(author: { x?: string; github?: string; bluesky?: string }): string | undefined {
  if (author.x) return `human:x/@${author.x.replace(/^@/, '')}`;
  if (author.github) return `human:github/${author.github}`;
  if (author.bluesky) return `human:bluesky/${author.bluesky}`;
  return undefined;
}

export async function judge(dir: string, o: JudgeOptions): Promise<{ saved: number; file: string }> {
  const p = loadProject(dir);
  if (hasErrors(p.issues)) throw new CliError(EXIT.INVALID, 'the ranking has errors; fix them before judging', 'run `my-ai-leaderboard validate`');
  const r = p.ranking!;
  let judgeId = o.judge ?? defaultJudge(r.author);
  if (!o.interactive) {
    const why = checkHumanJudge(judgeId ?? 'human:?', false);
    throw new CliError(EXIT.REFUSED, why!);
  }
  if (!o.judge && o.ask) {
    const ans = (await o.ask(`Judging as ${judgeId}. Press Enter to confirm, or type your account (e.g. human:x/@you): `)).trim();
    if (ans) judgeId = ans;
  }
  if (!judgeId) throw new CliError(EXIT.USAGE, 'who is judging?', 'pass --judge human:x/@you');
  const bad = checkHumanJudge(judgeId, o.interactive);
  if (bad) throw new CliError(EXIT.USAGE, bad);

  const results = computeResults(p);
  const found = o.test ? results.find((x) => x.test.id === o.test) : results[0];
  if (!found) throw new CliError(EXIT.USAGE, `unknown test "${o.test}"`, `tests: ${results.map((x) => x.test.id).join(', ')}`);
  const res = found;
  const okRows = r.contenders.map((c) => res.rows.find((x) => x.contender.id === c.id)).filter((x) => x && x.ok && x.run.data.artifacts[0]);
  if (okRows.length < 2) throw new CliError(EXIT.INVALID, `test "${res.test.id}" needs at least two valid attempts to compare`, 'record more attempts first');
  const items = okRows.map((row) => ({
    key: targetOf(row!.run.data),
    src: `runs/${encodeURIComponent(row!.run.data.test)}/${encodeURIComponent(row!.run.data.contender)}/${row!.run.data.attempt}/${encodeURIComponent(row!.run.data.artifacts[0]!.path)}`,
    name: displayName(row!.contender),
  }));
  const seen = new Map<string, number>();
  for (const { data: j } of p.judgments) if (j.judge === judgeId && j.test === res.test.id && j.criterion === res.criterion.id) seen.set(pairKey(j.a, j.b), (seen.get(pairKey(j.a, j.b)) ?? 0) + 1);
  const session = randomBytes(6).toString('hex');
  const pairs = schedule(items.map((i) => i.key), { total: o.pairs ?? r.judging.pairs_per_session, repeatShare: r.judging.repeat_pairs, rand: mulberry32(randomBytes(4).readUInt32LE(0)), seen });
  const accent = (r.theme?.accent ?? '#FF5A36').toUpperCase();
  const html = renderJudgePage(
    { title: r.title, judge: judgeId, test: { id: res.test.id, title: res.test.title, criterion: res.criterion.id, criterionLabel: res.criterion.label }, items, pairs, session, accent, accentInk: inkOn(accent), assetBase: '/assets/' },
    readFileSync(siteAsset('styles.css'), 'utf8'),
  );
  const file = join(dir, 'judgments.jsonl');
  const recorded = new Set<number>();

  return await new Promise((resolveP, rejectP) => {
    let finished = false;
    const server = createServer((req, res2) => {
      handle(req, res2).catch((e) => send(res2, 500, (e as Error).message));
    });
    const close = () => {
      if (finished) return;
      finished = true;
      server.close();
      resolveP({ saved: recorded.size, file });
    };
    async function handle(req: IncomingMessage, res2: ServerResponse) {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/') return send(res2, 200, html, TYPES['.html']);
      if (req.method === 'GET' && url.pathname.startsWith('/assets/')) return sendFile(res2, siteAsset(decodeURIComponent(url.pathname.slice('/assets/'.length))));
      if (req.method === 'GET' && url.pathname.startsWith('/runs/')) {
        const rel = normalize(decodeURIComponent(url.pathname.slice(1)));
        if (rel.startsWith('..') || rel.includes(`..${sep}`)) return send(res2, 403, 'forbidden');
        return sendFile(res2, join(dir, rel));
      }
      if (req.method === 'POST' && url.pathname === '/api/vote') {
        const body = JSON.parse(await readBody(req)) as { session: string; index: number; a: string; b: string; left: 'a' | 'b'; repeat: boolean; winner: 'a' | 'b' | 'tie' };
        const pair = pairs[body.index];
        if (body.session !== session || !pair || pair.a !== body.a || pair.b !== body.b || pair.left !== body.left) return send(res2, 400, 'vote does not match this session');
        if (recorded.has(body.index)) return send(res2, 200, 'already saved');
        const j: JudgmentT = { type: 'pair', test: res.test.id, criterion: res.criterion.id, judge: judgeId!, a: pair.a, b: pair.b, winner: body.winner, blind: true, left: pair.left, ...(pair.repeat ? { repeat: true } : {}), session, at: new Date().toISOString() };
        const ok = Judgment.safeParse(j);
        if (!ok.success) return send(res2, 400, ok.error.message);
        const needsNewline = existsSync(file) && statSync(file).size > 0 && !readFileSync(file, 'utf8').endsWith('\n');
        appendFileSync(file, (needsNewline ? '\n' : '') + JSON.stringify(j) + '\n');
        recorded.add(body.index);
        o.log(`  saved ${recorded.size}/${pairs.length}`);
        return send(res2, 200, 'ok');
      }
      if (req.method === 'POST' && url.pathname === '/api/done') {
        send(res2, 200, 'bye');
        setTimeout(close, 100);
        return;
      }
      send(res2, 404, 'not found');
    }
    let port = o.port;
    server.on('error', (e: NodeJS.ErrnoException) => {
      if (e.code === 'EADDRINUSE' && port < o.port + 20) {
        port++;
        server.listen(port, o.host);
      } else rejectP(new CliError(EXIT.IO, `cannot start the local server: ${e.message}`));
    });
    server.listen(port, o.host, () => {
      o.log(`Blind comparator for "${res.test.title}" (${pairs.length} pairs), judging as ${judgeId}.`);
      o.log(`Open http://${o.host === '0.0.0.0' ? 'localhost' : o.host}:${port}/ in your browser. Keys: ← A, ↓ tie, → B.`);
      o.log('Votes are appended to judgments.jsonl as you go. Ctrl+C stops early (votes so far are kept).');
    });
    process.once('SIGINT', close);
  });
}

function send(res: ServerResponse, code: number, body: string, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

function sendFile(res: ServerResponse, file: string) {
  if (!existsSync(file) || !statSync(file).isFile()) return send(res, 404, 'not found');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(extname(file) === '.svg' ? { 'content-security-policy': "script-src 'none'" } : {}) });
  res.end(readFileSync(file));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    let s = '';
    req.on('data', (c) => {
      s += c;
      if (s.length > 1e5) req.destroy();
    });
    req.on('end', () => ok(s || '{}'));
    req.on('error', fail);
  });
}
