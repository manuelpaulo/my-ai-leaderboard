// What the page renderer needs. The CLI builds this from the ranking data; the
// renderer never reads files, so the page stays a pure view of the data.

export interface CompareItem {
  /** "<contender>#<attempt>" */
  key: string;
  src: string;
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
  src?: string;
  alt: string;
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
  highlight?: { name: string; meta: string; src: string; alt: string };
  gallery: GalleryModel[];
  compare: { items: CompareItem[]; criterion: string };
  costs: Array<{ name: string; val: string }>;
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
  tests: TestModel[];
  blocks: { leaderboard: boolean; highlight: boolean; gallery: boolean; compare: boolean; cost: boolean };
  pairsPerSession: number;
  repeatShare: number;
  methodology: { summary: string[]; html: string; disclosures: string };
  credits: Array<{ text: string; url?: string }>;
  license: string;
  dataUrl: string;
  generator: string;
  assetBase: string;
}

export interface JudgeModel {
  title: string;
  judge: string;
  test: { id: string; title: string; criterion: string; criterionLabel: string };
  items: CompareItem[];
  pairs: Array<{ a: string; b: string; left: 'a' | 'b'; repeat: boolean }>;
  session: string;
  accent: string;
  accentInk: string;
  assetBase: string;
}
