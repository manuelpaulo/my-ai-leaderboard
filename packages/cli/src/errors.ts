/** Stable exit codes. Documented in the README and AGENTS.md; never renumber. */
export const EXIT = {
  OK: 0,
  /** Ranking data is invalid (validate found errors, or a write would make it invalid). */
  INVALID: 1,
  /** Wrong command, flag or argument. */
  USAGE: 2,
  /** File system or environment problem (missing file, port in use…). */
  IO: 3,
  /** Refused on purpose, e.g. human judgments without a person at the keyboard. */
  REFUSED: 4,
} as const;

export class CliError extends Error {
  code: number;
  suggestion?: string;
  constructor(code: number, message: string, suggestion?: string) {
    super(message);
    this.code = code;
    this.suggestion = suggestion;
  }
}
