// record: write one attempt (run.json + artifact). import: record every file of a folder.
// Both are idempotent: an attempt with the same artifact hash (or the same
// failure) is never written twice.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parseDocument } from 'yaml';
import { STATUSES, Run, ID_RE, INTERFACE_RE, type RunT, type Status } from '@my-ai-leaderboard/spec';
import { checkSvg } from '@my-ai-leaderboard/validator-svg';
import { scanFolder, slugify, type Sidecar } from '@my-ai-leaderboard/importer-folder';
import { loadProject, runDir, sha256, type Project } from '../project.ts';
import { CliError, EXIT } from '../errors.ts';
import { GENERATOR } from '../version.ts';

export interface RecordInput {
  test: string;
  contender: string;
  file?: string;
  status?: string;
  note?: string;
  latency_s?: number;
  started_at?: string;
  transcript_url?: string;
  alt?: string;
  usage?: Sidecar['usage'];
  recordedBy?: string;
}

export interface RecordResult {
  action: 'created' | 'skipped';
  contender: string;
  test: string;
  attempt: number;
  status: Status;
  path: string;
  reason?: string;
}

function requireLoaded(p: Project): void {
  if (!p.ranking) {
    const first = p.issues.find((i) => i.severity === 'error');
    throw new CliError(EXIT.INVALID, `cannot read ranking.yaml: ${first?.message ?? 'invalid'}`, first?.suggestion);
  }
}

export function recordAttempt(p: Project, input: RecordInput, dryRun: boolean): RecordResult {
  requireLoaded(p);
  const test = p.tests.find((t) => t.id === input.test);
  if (!test) throw new CliError(EXIT.USAGE, `unknown test "${input.test}"`, `tests: ${p.tests.map((t) => t.id).join(', ')}`);
  if (!p.ranking!.contenders.some((c) => c.id === input.contender)) {
    throw new CliError(EXIT.USAGE, `unknown contender "${input.contender}"`, `add it to contenders in ranking.yaml, or use \`import --add-contenders --interface <api|chat-app|agent:name@version>\``);
  }
  if (input.status && !(STATUSES as readonly string[]).includes(input.status)) throw new CliError(EXIT.USAGE, `invalid status "${input.status}"`, `use one of: ${STATUSES.join(' | ')}`);

  let buf: Buffer | null = null;
  let status: Status;
  let note = input.note;
  if (input.file) {
    if (!existsSync(input.file)) throw new CliError(EXIT.IO, `file not found: ${input.file}`);
    if (extname(input.file).toLowerCase() !== '.svg') throw new CliError(EXIT.USAGE, `only .svg artifacts are supported in this version: ${input.file}`);
    buf = readFileSync(input.file);
    const check = checkSvg(buf);
    status = (input.status as Status | undefined) ?? check.status;
    if (status === 'ok' && check.status !== 'ok') {
      throw new CliError(EXIT.INVALID, `${input.file} is not a valid SVG (${check.reason})`, `record it with --status ${check.status}: a failure is a result`);
    }
    if (!note && check.status !== 'ok') note = check.reason;
  } else {
    status = (input.status as Status | undefined) ?? 'failed';
    if (status === 'ok') throw new CliError(EXIT.USAGE, 'status ok needs an artifact', 'pass --file <artifact.svg>');
  }

  const existing = p.runs.filter((r) => r.data.test === test.id && r.data.contender === input.contender);
  const hash = buf ? sha256(buf) : null;
  const dup = existing.find((r) => (hash ? r.data.artifacts.some((a) => a.sha256 === hash) : r.data.artifacts.length === 0 && r.data.status === status && (r.data.note ?? '') === (note ?? '')));
  if (dup) {
    return { action: 'skipped', contender: input.contender, test: test.id, attempt: dup.data.attempt, status: dup.data.status, path: dup.file, reason: 'same attempt already recorded' };
  }
  const attempt = existing.reduce((m, r) => Math.max(m, r.data.attempt), 0) + 1;
  if (attempt > test.attempts) {
    throw new CliError(EXIT.INVALID, `test "${test.id}" allows ${test.attempts} attempt(s) and "${input.contender}" already has ${attempt - 1}`, `raise tests[${test.index}].attempts in ranking.yaml if you really made more attempts (all attempts must be reported)`);
  }
  const dirRel = runDir(test.id, input.contender, attempt);
  const artifactName = buf ? `${slugify(basename(input.file!, extname(input.file!))) || 'artifact'}.svg` : null;
  const level = input.transcript_url ? 'N1' : 'N0';
  const run: RunT = {
    test: test.id,
    contender: input.contender,
    attempt,
    status,
    ...(input.started_at ? { started_at: input.started_at } : {}),
    prompt_sha256: test.prompt_sha256,
    artifacts: buf ? [{ path: artifactName!, sha256: hash!, type: 'svg', ...(input.alt ? { alt: input.alt } : {}) }] : [],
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
    if (buf) copyFileSync(input.file!, join(abs, artifactName!));
    writeFileSync(join(abs, 'run.json'), JSON.stringify({ $schema: 'https://raw.githubusercontent.com/manuelpaulo/my-ai-leaderboard/main/packages/spec/schemas/run.schema.json', ...run }, null, 2) + '\n');
  }
  // Keep the in-memory project current so a batch import numbers attempts correctly.
  p.runs.push({ file: join(dirRel, 'run.json'), data: run });
  return { action: 'created', contender: input.contender, test: test.id, attempt, status, path: join(dirRel, 'run.json') };
}

export interface ImportOptions {
  test?: string;
  addContenders: boolean;
  interface?: string;
  provider?: string;
  recordedBy?: string;
  dryRun: boolean;
}

export interface ImportResult {
  results: RecordResult[];
  addedContenders: string[];
  skippedFiles: string[];
}

export function importFolder(dir: string, folder: string, o: ImportOptions): ImportResult {
  const p = loadProject(dir);
  requireLoaded(p);
  if (!existsSync(folder)) throw new CliError(EXIT.IO, `folder not found: ${folder}`);
  const testId = o.test ?? (p.tests.length === 1 ? p.tests[0]!.id : undefined);
  if (!testId) throw new CliError(EXIT.USAGE, 'this ranking has several tests: say which one', `--test ${p.tests.map((t) => t.id).join(' | --test ')}`);
  const { entries, skipped } = scanFolder(folder);
  if (!entries.length) throw new CliError(EXIT.USAGE, `no .svg or .json files in ${folder}`, 'name files after contenders: model-a.svg, model-b.svg …');

  const known = new Set(p.ranking!.contenders.map((c) => c.id));
  const missing = entries.map((e) => e.contender).filter((id) => !known.has(id));
  const added: string[] = [];
  if (missing.length) {
    if (!o.addContenders) {
      throw new CliError(EXIT.INVALID, `unknown contender(s): ${missing.join(', ')}`, 'add them to contenders in ranking.yaml, or rerun with --add-contenders --interface <api|chat-app|agent:name@version>');
    }
    if (!o.interface || !INTERFACE_RE.test(o.interface)) {
      throw new CliError(EXIT.USAGE, '--add-contenders needs --interface: how the files were produced', 'api | chat-app | agent:<name>@<version> (use the real one: if a person generated the file in a chat app, it is chat-app)');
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
  for (const e of entries) {
    const sc = e.sidecar ?? {};
    results.push(
      recordAttempt(p, {
        test: testId,
        contender: e.contender,
        file: e.file,
        status: sc.status,
        note: sc.note,
        latency_s: sc.latency_s,
        started_at: sc.started_at,
        transcript_url: sc.transcript_url,
        alt: sc.alt,
        usage: sc.usage,
        recordedBy: o.recordedBy,
      }, o.dryRun),
    );
  }
  return { results, addedContenders: added, skippedFiles: skipped };
}
