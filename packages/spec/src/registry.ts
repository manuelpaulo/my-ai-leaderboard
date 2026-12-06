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
