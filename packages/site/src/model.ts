// What the page renderer needs. The CLI builds this from the ranking data; the
// renderer never reads files, so the page stays a pure view of the data.

/** One result as shown on the page. svg and raster images are both "image". */
export type MediaModel =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'video'; src: string; poster?: string; alt: string }
  | { kind: 'link'; url: string; platform: string; preview?: string; alt: string; title?: string; playable?: boolean };

export interface CompareItem {
  /** "<contender>#<attempt>" */
  key: string;
  media: MediaModel;
  name: string;
}

export interface RowModel {
  rank: number;
  mark: string;
  color: string;
  name: string;
  setup: string;
  ok: boolean;
  statusLabel?: string;
  lo: number;
  hi: number;
  score: number;
  win: string;
}

export interface GalleryModel {
  name: string;
  ok: boolean;
  media?: MediaModel;
  note: string;
  failTitle?: string;
  failNote?: string;
}

export interface TestModel {
  id: string;
  title: string;
  shortLabel: string;
  criterionLabel: string;
  selection: string;
  selectionNote: string;
  rows: RowModel[];
  highlight?: { name: string; meta: string; media: MediaModel };
  gallery: GalleryModel[];
  compare: { items: CompareItem[]; criterion: string };
  costs: Array<{ name: string; val: string }>;
}

export interface BattleSide {
  name: string;
  setup: string;
  mark: string;
  color: string;
}

export interface BattleRow {
  testId: string;
  title: string;
  prompt: string;
  left: { media?: MediaModel; failTitle?: string; failNote?: string; note: string };
  right: { media?: MediaModel; failTitle?: string; failNote?: string; note: string };
  winner: 'left' | 'right' | 'tie' | 'none';
  detail: string;
}

export interface BattleModel {
  left: BattleSide;
  right: BattleSide;
  wins: { left: number; right: number; ties: number; undecided: number };
  headline: string;
  interval?: string;
  caution?: string;
  judging: string;
  rows: BattleRow[];
  /** One blind pair per test, for visitors. */
  compare: Array<{ test: string; title: string; items: CompareItem[] }>;
}

export interface PageModel {
  title: string;
  description: string;
  author: { label: string; url?: string };
  updated: string;
  counts: { tests: number; contenders: number };
  trust: { level: string; label: string; explain: string };
  sample: boolean;
  accent: string;
  accentInk: string;
  layout: 'leaderboard' | 'battle';
  tests: TestModel[];
  battle?: BattleModel;
  blocks: { leaderboard: boolean; highlight: boolean; gallery: boolean; compare: boolean; cost: boolean };
  pairsPerSession: number;
  repeatShare: number;
  methodology: { summary: string[]; html: string; disclosures: string };
  credits: Array<{ text: string; url?: string }>;
  license: string;
  dataUrl: string;
  generator: string;
  assetBase: string;
  /** Absolute URL of og.png when the site URL is known, else relative. */
  ogImage?: string;
  siteUrl?: string;
}

export interface JudgePair {
  test: string;
  a: string;
  b: string;
  left: 'a' | 'b';
  repeat: boolean;
}

export interface JudgeModel {
  title: string;
  judge: string;
  heading: string;
  criterionLabel: string;
  /** Names visible while judging (votes recorded with blind: false). */
  open: boolean;
  /** Items per test, keyed by "<contender>#<attempt>". */
  items: Record<string, CompareItem[]>;
  testTitles: Record<string, string>;
  pairs: JudgePair[];
  session: string;
  accent: string;
  accentInk: string;
  assetBase: string;
}
