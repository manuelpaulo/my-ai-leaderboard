// record: write one attempt (run.json + files). import: record every result of a folder.
// Both are idempotent: an attempt with the same artifact hash, the same post
// URL or the same failure is never written twice.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parseDocument } from 'yaml';
import { STATUSES, Run, ID_RE, INTERFACE_RE, EMBEDDABLE, type RunT, type Status, type ArtifactT } from '@my-ai-leaderboard/spec';
import { checkSvg } from '@my-ai-leaderboard/validator-svg';
import { checkMedia, IMAGE_EXT, VIDEO_EXT } from '@my-ai-leaderboard/validator-media';
import { detectPlatform, youtubeId, PLATFORM_LABEL } from '@my-ai-leaderboard/renderer-media';
import { scanFolder, slugify, type Sidecar } from '@my-ai-leaderboard/importer-folder';
import { loadProject, runDir, sha256, type Project } from '../project.ts';
import { CliError, EXIT } from '../errors.ts';
import { GENERATOR } from '../version.ts';

export interface RecordInput {
  test: string;
  contender: string;
  /** Artifact file: svg, png, jpg, webp, gif, mp4, webm. */
  file?: string;
  /** Link to a public post with the result, instead of (or with) a file. */
  url?: string;
  /** Image: poster of a video, or preview of a link. */
  image?: string;
  title?: string;
  /** The URL runs the result itself (a game or app to try). */
  playable?: boolean;
  status?: string;
  note?: string;
  latency_s?: number;
  started_at?: string;
  transcript_url?: string;
  alt?: string;
  usage?: Sidecar['usage'];
  recordedBy?: string;
  /** Allow fetching a YouTube thumbnail as the preview. */
  network?: boolean;
}

export interface RecordResult {
  action: 'created' | 'skipped';
  contender: string;
  test: string;
  attempt: number;
  status: Status;
  type: ArtifactT['type'] | 'none';
  path: string;
  reason?: string;
  warnings?: string[];
}

function requireLoaded(p: Project): void {
  if (!p.ranking) {
    const first = p.issues.find((i) => i.severity === 'error');
    throw new CliError(EXIT.INVALID, `cannot read ranking.yaml: ${first?.message ?? 'invalid'}`, first?.suggestion);
  }
}

function readImage(path: string, role: string): Buffer {
  if (!existsSync(path)) throw new CliError(EXIT.IO, `file not found: ${path}`);
  const buf = readFileSync(path);
  const c = checkMedia(buf);
  if (c.status !== 'ok' || c.type !== 'image') throw new CliError(EXIT.USAGE, `${role} must be a PNG, JPEG, WebP or GIF image: ${path}${c.reason ? ` (${c.reason})` : ''}`);
  return buf;
}

const EXT_OF: Record<string, string> = { png: '.png', jpeg: '.jpg', webp: '.webp', gif: '.gif', mp4: '.mp4', webm: '.webm' };

async function youtubeThumb(url: string): Promise<Buffer | null> {
  const id = youtubeId(url);
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return checkMedia(buf).type === 'image' ? buf : null;
  } catch {
    return null;
  }
}

export async function recordAttempt(p: Project, input: RecordInput, dryRun: boolean): Promise<RecordResult> {
  requireLoaded(p);
  const test = p.tests.find((t) => t.id === input.test);
  if (!test) throw new CliError(EXIT.USAGE, `unknown test "${input.test}"`, `tests: ${p.tests.map((t) => t.id).join(', ')}`);
  if (!p.ranking!.contenders.some((c) => c.id === input.contender)) {
    throw new CliError(EXIT.USAGE, `unknown contender "${input.contender}"`, 'add it to contenders in ranking.yaml, or use `import --add-contenders --interface <api|chat-app|agent:name@version>`');
  }
  if (input.status && !(STATUSES as readonly string[]).includes(input.status)) throw new CliError(EXIT.USAGE, `invalid status "${input.status}"`, `use one of: ${STATUSES.join(' | ')}`);
  if (input.file && input.url) throw new CliError(EXIT.USAGE, 'give either a file or a url, not both', 'a post with the result: --url (+ --image for its preview); a file you have: --file');

  const warnings: string[] = [];
  const toCopy: Array<{ from?: string; buf?: Buffer; as: string }> = [];
  let artifact: ArtifactT | null = null;
  let status: Status;
  let note = input.note;
  const slug = (f: string) => slugify(basename(f, extname(f))) || 'artifact';

  if (input.url) {
    let u: URL;
    try {
      u = new URL(input.url);
    } catch {
      throw new CliError(EXIT.USAGE, `not a URL: ${input.url}`);
    }
    if (u.protocol !== 'https:') throw new CliError(EXIT.USAGE, 'the post URL must start with https://');
    const platform = detectPlatform(input.url);
    let preview: { path: string; sha256: string } | undefined;
    if (input.image) {
      const buf = readImage(input.image, '--image (preview)');
      const ext = EXT_OF[checkMedia(buf).kind!]!;
      preview = { path: `preview${ext}`, sha256: sha256(buf) };
      toCopy.push({ buf, as: preview.path });
    } else if (platform === 'youtube' && input.network !== false) {
      const buf = await youtubeThumb(input.url);
      if (buf) {
        preview = { path: 'preview.jpg', sha256: sha256(buf) };
        toCopy.push({ buf, as: preview.path });
      } else warnings.push('could not fetch the YouTube thumbnail; the page will show a plain card until clicked');
    }
    if (!preview && input.playable) throw new CliError(EXIT.USAGE, 'a playable result needs an image of it', 'add --image <screenshot.png>');
    if (!preview && !(EMBEDDABLE as readonly string[]).includes(platform)) {
      throw new CliError(EXIT.USAGE, `${PLATFORM_LABEL[platform]} posts cannot be embedded, so an image of the result is required`, 'add --image <screenshot.png> (in a folder: put model-x.png next to model-x.json)');
    }
    artifact = { type: 'link', url: input.url, platform, ...(preview ? { preview } : {}), ...(input.title ? { title: input.title } : {}), ...(input.alt ? { alt: input.alt } : {}), ...(input.playable ? { playable: true } : {}) };
    status = (input.status as Status | undefined) ?? 'ok';
  } else if (input.file) {
    if (!existsSync(input.file)) throw new CliError(EXIT.IO, `file not found: ${input.file}`);
    const buf = readFileSync(input.file);
    const ext = extname(input.file).toLowerCase();
    let check: { status: Status; reason?: string; warnings: string[] };
    let type: 'svg' | 'image' | 'video';
    let outExt: string;
    if (ext === '.svg') {
      check = checkSvg(buf);
      type = 'svg';
      outExt = '.svg';
    } else if (IMAGE_EXT.has(ext) || VIDEO_EXT.has(ext)) {
      const c = checkMedia(buf);
      check = c;
      type = c.type ?? (VIDEO_EXT.has(ext) ? 'video' : 'image');
      outExt = c.kind ? EXT_OF[c.kind]! : ext;
    } else {
      throw new CliError(EXIT.USAGE, `unsupported file type: ${input.file}`, 'svg, png, jpg, webp, gif, mp4 or webm; for a post on X/YouTube/Reddit use --url');
    }
    warnings.push(...check.warnings);
    status = (input.status as Status | undefined) ?? check.status;
    if (status === 'ok' && check.status !== 'ok') throw new CliError(EXIT.INVALID, `${input.file} is not valid (${check.reason})`, `record it with --status ${check.status}: a failure is a result`);
    if (!note && check.status !== 'ok') note = check.reason;
    const name = `${slug(input.file)}${outExt}`;
    let poster: string | undefined;
    if (input.image) {
      if (type !== 'video') throw new CliError(EXIT.USAGE, '--image is the poster of a video or the preview of a --url');
      const pbuf = readImage(input.image, '--image (poster)');
      poster = `poster${EXT_OF[checkMedia(pbuf).kind!]}`;
      toCopy.push({ buf: pbuf, as: poster });
    }
    artifact = { type, path: name, sha256: sha256(buf), ...(input.alt ? { alt: input.alt } : {}), ...(poster ? { poster } : {}) };
    toCopy.push({ buf, as: name });
  } else {
    status = (input.status as Status | undefined) ?? 'failed';
    if (status === 'ok') throw new CliError(EXIT.USAGE, 'status ok needs a result', 'pass --file <artifact> or --url <post>');
  }

  const existing = p.runs.filter((r) => r.data.test === test.id && r.data.contender === input.contender);
  const keyOf = (a: ArtifactT) => (a.type === 'link' ? `url:${a.url}` : `sha:${a.sha256}`);
  const same = (a: ArtifactT) => !!artifact && keyOf(a) === keyOf(artifact);
  const dup = existing.find((r) => (artifact ? r.data.artifacts.some(same) : r.data.artifacts.length === 0 && r.data.status === status && (r.data.note ?? '') === (note ?? '')));
  if (dup) {
    return { action: 'skipped', contender: input.contender, test: test.id, attempt: dup.data.attempt, status: dup.data.status, type: artifact?.type ?? 'none', path: dup.file, reason: 'same attempt already recorded' };
  }
  const attempt = existing.reduce((m, r) => Math.max(m, r.data.attempt), 0) + 1;
  if (attempt > test.attempts) {
    throw new CliError(EXIT.INVALID, `test "${test.id}" allows ${test.attempts} attempt(s) and "${input.contender}" already has ${attempt - 1}`, `raise tests[${test.index}].attempts in ranking.yaml if you really made more attempts (all attempts must be reported)`);
  }
  const dirRel = runDir(test.id, input.contender, attempt);
  const level = input.transcript_url ? 'N1' : 'N0';
  const run: RunT = {
    test: test.id,
    contender: input.contender,
    attempt,
    status,
    ...(input.started_at ? { started_at: input.started_at } : {}),
    prompt_sha256: test.prompt_sha256,
    artifacts: artifact ? [artifact] : [],
    ...(input.usage ? { usage: input.usage } : {}),
    ...(input.latency_s !== undefined ? { latency_s: input.latency_s } : {}),
    ...(note ? { note } : {}),
    evidence: { level, ...(input.transcript_url ? { transcript_url: input.transcript_url } : {}) },
    recorded_by: input.recordedBy ?? GENERATOR,
  };
  const parsed = Run.safeParse(run);
  if (!parsed.success) throw new CliError(EXIT.USAGE, `invalid attempt data: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  if (!dryRun) {
    const abs = join(p.dir, dirRel);
    mkdirSync(abs, { recursive: true });
    for (const f of toCopy) {
      if (f.buf) writeFileSync(join(abs, f.as), f.buf);
      else copyFileSync(f.from!, join(abs, f.as));
    }
    writeFileSync(join(abs, 'run.json'), JSON.stringify({ $schema: 'https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/run.schema.json', ...run }, null, 2) + '\n');
  }
  p.runs.push({ file: join(dirRel, 'run.json'), data: run });
  return { action: 'created', contender: input.contender, test: test.id, attempt, status, type: artifact?.type ?? 'none', path: join(dirRel, 'run.json'), ...(warnings.length ? { warnings } : {}) };
}

export interface ImportOptions {
  test?: string;
  addContenders: boolean;
  interface?: string;
  provider?: string;
  recordedBy?: string;
  network?: boolean;
  dryRun: boolean;
}

export interface ImportResult {
  results: RecordResult[];
  addedContenders: string[];
  skippedFiles: string[];
}

/** Splits a contender's files into the artifact and its poster/preview image. */
function pickFiles(contender: string, files: string[], hasUrl: boolean): { file?: string; image?: string } {
  const ext = (f: string) => extname(f).toLowerCase();
  const videos = files.filter((f) => VIDEO_EXT.has(ext(f)));
  const images = files.filter((f) => IMAGE_EXT.has(ext(f)));
  const svgs = files.filter((f) => ext(f) === '.svg');
  const list = files.map((f) => basename(f)).join(', ');
  if (hasUrl) {
    if (videos.length || svgs.length || images.length > 1) throw new CliError(EXIT.USAGE, `"${contender}" has a url and several files (${list})`, 'with a url, keep only one image: the preview of the post');
    return { image: images[0] };
  }
  if (videos.length) {
    if (videos.length > 1 || svgs.length || images.length > 1) throw new CliError(EXIT.USAGE, `"${contender}" has several files (${list})`, 'keep one video, plus at most one image as its poster');
    return { file: videos[0], image: images[0] };
  }
  if (files.length > 1) throw new CliError(EXIT.USAGE, `"${contender}" has several files (${list})`, 'keep one result per contender, or record the others as more attempts with `record`');
  return { file: files[0] };
}

export async function importFolder(dir: string, folder: string, o: ImportOptions): Promise<ImportResult> {
  const p = loadProject(dir);
  requireLoaded(p);
  if (!existsSync(folder)) throw new CliError(EXIT.IO, `folder not found: ${folder}`);
  const testId = o.test ?? (p.tests.length === 1 ? p.tests[0]!.id : undefined);
  if (!testId) throw new CliError(EXIT.USAGE, 'this ranking has several tests: say which one', `--test ${p.tests.map((t) => t.id).join(' | --test ')}`);
  const { entries, skipped } = scanFolder(folder);
  if (!entries.length) throw new CliError(EXIT.USAGE, `no results in ${folder}`, 'name files after contenders: model-a.svg, model-b.png, model-c.mp4, model-d.json …');
  const plans = entries.map((e) => ({ e, ...pickFiles(e.contender, e.files, !!e.sidecar?.url) }));

  const known = new Set(p.ranking!.contenders.map((c) => c.id));
  const missing = entries.map((e) => e.contender).filter((id) => !known.has(id));
  const added: string[] = [];
  if (missing.length) {
    if (!o.addContenders) {
      throw new CliError(EXIT.INVALID, `unknown contender(s): ${missing.join(', ')}`, 'add them to contenders in ranking.yaml, or rerun with --add-contenders --interface <api|chat-app|agent:name@version>');
    }
    if (!o.interface || !INTERFACE_RE.test(o.interface)) {
      throw new CliError(EXIT.USAGE, '--add-contenders needs --interface: how the results were produced', 'api | chat-app | agent:<name>@<version> (use the real one: if a person generated the file in a chat app, it is chat-app)');
    }
    const file = join(dir, 'ranking.yaml');
    const doc = parseDocument(readFileSync(file, 'utf8'));
    for (const id of missing) {
      if (!ID_RE.test(id)) throw new CliError(EXIT.USAGE, `cannot turn file name into a contender id: ${id}`);
      const entry = entries.find((e) => e.contender === id)!;
      doc.addIn(['contenders'], doc.createNode({ id, name: entry.stem, model: `unknown/${id}`, interface: o.interface, ...(o.provider ? { provider: o.provider } : {}) }));
      added.push(id);
    }
    if (!o.dryRun) writeFileSync(file, doc.toString());
    for (const id of added) p.ranking!.contenders.push({ id, model: `unknown/${id}`, interface: o.interface });
  }

  const results: RecordResult[] = [];
  for (const { e, file, image } of plans) {
    const sc = e.sidecar ?? {};
    results.push(
      await recordAttempt(p, {
        test: testId,
        contender: e.contender,
        file,
        url: sc.url,
        image,
        title: sc.title,
        playable: sc.playable,
        status: sc.status,
        note: sc.note,
        latency_s: sc.latency_s,
        started_at: sc.started_at,
        transcript_url: sc.transcript_url,
        alt: sc.alt,
        usage: sc.usage,
        recordedBy: o.recordedBy,
        network: o.network,
      }, o.dryRun),
    );
  }
  return { results, addedContenders: added, skippedFiles: skipped };
}
