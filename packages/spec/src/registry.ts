// Minimal in-repo registry for phase 1. Registry tests and criteria will move to
// their own repositories later; IDs stay the same.

export interface RegistryTest {
  use: string;
  id: string;
  title: string;
  category: 'svg';
  prompt: string;
  prompt_sha256: string;
  author: { name: string; url: string };
  conditions: { one_shot: boolean; single_file: boolean; max_followups: number };
  validators: string[];
}

export const REGISTRY_TESTS: Record<string, RegistryTest> = {
  'canon/svg/pelican-bicycle@1': {
    use: 'canon/svg/pelican-bicycle@1',
    id: 'pelican-bicycle',
    title: 'Pelican riding a bicycle, in SVG',
    category: 'svg',
    prompt: 'Generate an SVG of a pelican riding a bicycle',
    prompt_sha256: 'b60df10b578f3008ff256ad7120b43e295aa9f43ca3daa9031aacd8aa706db6d',
    author: { name: 'Simon Willison', url: 'https://simonwillison.net/tags/pelican-riding-a-bicycle/' },
    conditions: { one_shot: true, single_file: true, max_followups: 0 },
    validators: ['svg-parses'],
  },
};

export interface RegistryCriterion {
  id: string;
  family: 'validity' | 'instruction' | 'quality' | 'mode' | 'cost';
  scale: string;
  judges: string[];
  definition: string;
}

/** The 16 v0 criteria. Only criteria with maps_to pointing here are comparable across rankings. */
export const REGISTRY_CRITERIA: RegistryCriterion[] = [
  { id: 'canon/artifact.parses', family: 'validity', scale: 'binary', judges: ['auto'], definition: 'The artifact parses as the declared type.' },
  { id: 'canon/artifact.runs_clean', family: 'validity', scale: 'binary', judges: ['auto'], definition: 'The artifact runs without console errors.' },
  { id: 'canon/instruction.adherence', family: 'instruction', scale: 'pair or 1-5', judges: ['human', 'llm'], definition: 'Does what the prompt asked.' },
  { id: 'canon/instruction.completeness', family: 'instruction', scale: '% of a checklist', judges: ['human', 'auto'], definition: 'Share of the requested elements present.' },
  { id: 'canon/answer.error', family: 'instruction', scale: 'test metric, lower is better', judges: ['key'], definition: 'Error against the answer key.' },
  { id: 'canon/overall.preference', family: 'quality', scale: 'blind pairs', judges: ['human', 'llm'], definition: 'Which one you prefer overall, judged blind.' },
  { id: 'canon/visual.aesthetics', family: 'quality', scale: 'pair or 1-5', judges: ['human', 'llm'], definition: 'How good it looks.' },
  { id: 'canon/visual.subject_fidelity', family: 'quality', scale: 'pair or 1-5', judges: ['human', 'llm'], definition: 'How recognisable the requested subject is.' },
  { id: 'canon/spatial.coherence', family: 'quality', scale: 'pair or 1-5', judges: ['human', 'llm'], definition: 'Parts sit and connect plausibly in space.' },
  { id: 'canon/creativity.originality', family: 'quality', scale: 'pairs', judges: ['human'], definition: 'Surprising, non-generic choices.' },
  { id: 'canon/motion.quality', family: 'mode', scale: 'pairs', judges: ['human'], definition: 'Quality of animation and movement.' },
  { id: 'canon/game.playable', family: 'mode', scale: 'binary + pairs', judges: ['human', 'auto'], definition: 'The game can be played to its goal.' },
  { id: 'canon/audio.musical_grammar', family: 'mode', scale: 'error count + 1-5', judges: ['auto', 'human'], definition: 'Follows the rules of the requested musical style.' },
  { id: 'canon/cost.usd', family: 'cost', scale: 'USD, lower is better', judges: ['auto'], definition: 'Money spent on the attempt.' },
  { id: 'canon/latency.s', family: 'cost', scale: 'seconds, lower is better', judges: ['auto'], definition: 'Wall-clock time of the attempt.' },
  { id: 'canon/tokens.reasoning', family: 'cost', scale: 'tokens', judges: ['auto'], definition: 'Reasoning tokens used.' },
];

export const REGISTRY_CRITERION_IDS = new Set(REGISTRY_CRITERIA.map((c) => c.id));

// Model identity rules (see docs/LESSONS-FROM-SCORES.md).

/** Pointers, routers and selectors: you cannot know which model answered. */
export const POINTER_RE = /(\blatest\b(?![-_. ]?(19|20)\d{2}))|\b(router|auto|pareto|fallback)\b/i;
/** Agent harnesses belong in `interface`, not in the model id. */
export const HARNESS_RE = /\b(codex|claude[-_ ]code|cursor|aider|cline|copilot)\b|\(.*\)/i;
/** Effort words usually belong in `settings.effort`. Pro/Max/Ultra stay: makers use them in product names. */
export const EFFORT_RE = /[-_ ](minimal|low|medium|high|xhigh|thinking|reasoning)$/i;

export interface IdentityProblem {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  suggestion: string;
}

export function modelIdProblems(model: string): IdentityProblem[] {
  if (model.startsWith('human:')) return [];
  const name = model.split('/').slice(1).join('/');
  const out: IdentityProblem[] = [];
  if (POINTER_RE.test(name)) out.push({ severity: 'error', rule: 'model.pointer', message: `"${model}" is a pointer or router, not a model: you cannot know which model answered`, suggestion: 'use the dated model id the provider resolved to (put the date in "snapshot")' });
  if (HARNESS_RE.test(name)) out.push({ severity: 'error', rule: 'model.harness_in_id', message: `"${model}" names a tool or harness inside the model id`, suggestion: 'keep the base model id here and set interface: agent:<name>@<version>' });
  const effort = EFFORT_RE.exec(name);
  if (effort) out.push({ severity: 'warning', rule: 'model.effort_in_id', message: `"${model}" ends with "${effort[1]}", which looks like an effort setting`, suggestion: `if it is effort, use the base id and settings: { effort: ${effort[1]!.toLowerCase()} }; if the maker lists it as part of the name, ignore this` });
  return out;
}
