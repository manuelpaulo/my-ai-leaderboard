import data from '../registry/aliases.json' with { type: 'json' };

export interface Alias {
  to: string;
  reason?: string;
  since?: string;
}

/** alias id -> canonical id. See registry/aliases.json. */
export const ALIASES: Record<string, Alias> = (data as { aliases: Record<string, Alias> }).aliases;

/** Problems in an alias table: chains, self-redirects. */
export function aliasTableProblems(table: Record<string, Alias>): string[] {
  const out: string[] = [];
  for (const [from, a] of Object.entries(table)) {
    if (from === a.to) out.push(`${from} redirects to itself`);
    else if (table[a.to]) out.push(`${from} -> ${a.to} is a chain (${a.to} is itself an alias)`);
  }
  return out;
}
