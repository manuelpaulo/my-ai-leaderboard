// Source of truth for the ranking/0.1 format. JSON Schemas in ../schemas are
// generated from these definitions (scripts/gen-schemas.ts); never edit them by hand.
import { z } from 'zod';

export const SPEC_VERSION = 'ranking/0.1';

export const ID_RE = /^[a-z0-9][a-z0-9._-]*$/;
const id = z.string().regex(ID_RE, 'lowercase letters, digits, ".", "_" or "-", starting with a letter or digit');
const sha256 = z.string().regex(/^[0-9a-f]{64}$/, '64 lowercase hex characters (SHA-256)');
const isoDate = z.iso.datetime({ offset: true });

export const STATUSES = ['ok', 'failed', 'refused', 'timeout', 'invalid', 'truncated'] as const;
export const SELECTIONS = ['first', 'best_of_n', 'author_pick'] as const;
export const LEVELS = ['N0', 'N1', 'N2', 'N3'] as const;
export const CATEGORIES = [
  'svg', 'image', 'html-ui', '3d-webgl', 'browser-game', 'music', 'video', 'blender', 'writing', 'ground-truth',
] as const;
/** Categories this release can import, validate and render. */
export const BLOCKS = ['leaderboard', 'highlight', 'gallery', 'compare', 'cost', 'methodology'] as const;

export const INTERFACE_RE = /^(api|chat-app|agent:[a-z0-9][a-z0-9._-]*@[A-Za-z0-9._+-]+)$/;
export const MODEL_RE = /^([a-z0-9][a-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._:-]*|human:[a-z0-9][a-z0-9._-]*)$/;
export const JUDGE_RE = /^(human:\S+|llm:\S+@[0-9a-f]{7,64}|auto:\S+@\S+|key:\S+|sample:\S+)$/;
export const TARGET_RE = /^[a-z0-9][a-z0-9._-]*#[1-9][0-9]*$/;

export const Author = z
  .object({
    name: z.string().min(1).optional(),
    x: z.string().regex(/^@?[A-Za-z0-9_]{1,15}$/).optional(),
    github: z.string().regex(/^[A-Za-z0-9-]{1,39}$/).optional(),
    bluesky: z.string().min(3).optional(),
    url: z.url().optional(),
  })
  .strict()
  .refine((a) => a.x || a.github || a.bluesky, {
    message: 'author needs at least one account: x, github or bluesky',
  });

export const Contender = z
  .object({
    id,
    name: z.string().min(1).optional().describe('Display name; defaults to the id'),
    model: z.string().regex(MODEL_RE, '"<provider>/<model>" (models.dev id) or "human:<id>"'),
    snapshot: z.string().optional(),
    interface: z.string().regex(INTERFACE_RE, 'api | chat-app | agent:<name>@<version>'),
    provider: z.string().optional(),
    settings: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  })
  .strict();

export const Test = z
  .object({
    use: z.string().regex(/^canon\/[a-z0-9-]+\/[a-z0-9-]+@[0-9]+$/, 'canon/<category>/<name>@<version>').optional(),
    id: id.optional(),
    title: z.string().min(1).optional(),
    prompt: z.string().min(1).optional().describe('Path to a prompt file, for your own tests'),
    category: z.enum(CATEGORIES).optional(),
    attempts: z.number().int().min(1).max(100),
    selection: z.enum(SELECTIONS),
  })
  .strict()
  .refine((t) => t.use || (t.id && t.prompt && t.category), {
    message: 'a test needs "use" (registry test) or "id" + "prompt" + "category" (your own test)',
  });

export const Criterion = z
  .object({
    id,
    label: z.string().min(1).optional(),
    maps_to: z.string().regex(/^canon\/[a-z]+\.[a-z_]+$/).optional(),
  })
  .strict();

export const Ranking = z
  .object({
    $schema: z.string().optional(),
    spec: z.literal(SPEC_VERSION),
    title: z.string().min(1),
    description: z.string().optional(),
    author: Author,
    license: z.object({ data: z.string().min(1), artifacts: z.string().min(1) }).strict(),
    disclosures: z
      .object({
        early_access: z.array(z.string()),
        sponsored: z.boolean(),
        affiliation: z.string().nullable(),
        notes: z.string().optional(),
      })
      .strict(),
    contenders: z.array(Contender),
    tests: z.array(Test).min(1),
    criteria: z.array(Criterion).min(1),
    judging: z
      .object({
        mode: z.literal('blind-pairwise'),
        repeat_pairs: z.number().min(0).max(0.5).default(0.1),
        pairs_per_session: z.number().int().min(1).max(500).default(30),
      })
      .strict(),
    theme: z
      .object({
        preset: z.literal('gallery').default('gallery'),
        accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#FF5A36'),
      })
      .strict()
      .optional(),
    site: z
      .object({ url: z.url().optional().describe('Public URL of the published site, for link previews (og:image)') })
      .strict()
      .optional(),
    page: z
      .object({
        layout: z.enum(['auto', 'leaderboard', 'battle']).default('auto').describe('auto: battle when there are exactly two contenders'),
        blocks: z.array(z.enum(BLOCKS)).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const FILE_TYPES = ['svg', 'image', 'video'] as const;
export const PLATFORMS = ['x', 'youtube', 'reddit', 'linkedin', 'github', 'claude', 'chatgpt', 'gemini', 'other'] as const;
/** Platforms whose posts can be embedded (loaded only after a click). */
export const EMBEDDABLE = ['x', 'youtube', 'reddit'] as const;

const relPath = z.string().min(1).regex(/^(?!\/)(?!.*(^|\/)\.\.(\/|$))/, 'a relative path inside the attempt folder');

export const FileArtifact = z
  .object({
    type: z.enum(FILE_TYPES).describe('svg | image (png, jpg, webp, gif) | video (mp4, webm)'),
    path: relPath.describe('Relative to the attempt folder'),
    sha256,
    alt: z.string().min(1).optional(),
    poster: relPath.optional().describe('Video only: still image shown before playing'),
  })
  .strict();

export const LinkArtifact = z
  .object({
    type: z.literal('link'),
    url: z.url({ protocol: /^https$/ }).describe('Public post with the result: X, YouTube, Reddit, LinkedIn, GitHub, a shared chat…'),
    platform: z.enum(PLATFORMS),
    preview: z
      .object({ path: relPath, sha256 })
      .strict()
      .optional()
      .describe('Image of the result; required when the platform cannot be embedded'),
    title: z.string().min(1).optional(),
    alt: z.string().min(1).optional(),
    playable: z
      .boolean()
      .optional()
      .describe('The URL is the result itself, running (a game or an app people can try), not a post about it. Needs a preview image; never embedded, always opened in a new tab'),
  })
  .strict();

export const Artifact = z.discriminatedUnion('type', [FileArtifact, LinkArtifact]);

export const Run = z
  .object({
    $schema: z.string().optional(),
    test: id,
    contender: id,
    attempt: z.number().int().min(1),
    status: z.enum(STATUSES),
    selected: z.boolean().optional().describe('Marks the attempt chosen under best_of_n / author_pick'),
    started_at: isoDate.optional(),
    prompt_sha256: sha256.optional(),
    artifacts: z.array(Artifact),
    usage: z
      .object({
        input_tokens: z.number().int().min(0).optional(),
        output_tokens: z.number().int().min(0).optional(),
        reasoning_tokens: z.number().int().min(0).optional(),
        cost_usd: z.number().min(0).optional(),
      })
      .strict()
      .optional(),
    latency_s: z.number().min(0).optional(),
    note: z.string().optional().describe('Short human note, e.g. why it failed'),
    evidence: z
      .object({
        level: z.enum(LEVELS),
        raw: z.string().optional(),
        transcript_url: z.url().optional(),
      })
      .strict(),
    recorded_by: z.string().optional().describe('Tool or agent that wrote this file, e.g. agent:claude-code@2.1'),
  })
  .strict();

export const Judgment = z
  .object({
    type: z.literal('pair'),
    test: id,
    criterion: id,
    judge: z.string().regex(JUDGE_RE, 'human:<account> | llm:<model>@<prompt sha> | auto:<plugin>@<version> | key:<file>'),
    a: z.string().regex(TARGET_RE, '<contender>#<attempt>'),
    b: z.string().regex(TARGET_RE, '<contender>#<attempt>'),
    winner: z.enum(['a', 'b', 'tie']),
    blind: z.boolean(),
    left: z.enum(['a', 'b']),
    repeat: z.boolean().optional(),
    session: z.string().optional(),
    at: isoDate,
  })
  .strict();

export type RankingT = z.infer<typeof Ranking>;
export type ContenderT = z.infer<typeof Contender>;
export type TestT = z.infer<typeof Test>;
export type RunT = z.infer<typeof Run>;
export type JudgmentT = z.infer<typeof Judgment>;
export type ArtifactT = z.infer<typeof Artifact>;
export type FileArtifactT = z.infer<typeof FileArtifact>;
export type LinkArtifactT = z.infer<typeof LinkArtifact>;
export type Status = (typeof STATUSES)[number];
