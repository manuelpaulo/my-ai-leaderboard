// Turns schema issues into errors an agent (or a person) can fix without guessing.
import type { z } from 'zod';

export interface Issue {
  severity: 'error' | 'warning';
  file: string;
  /** Dotted path to the field, e.g. tests[0].selection ("" for the whole file). */
  path: string;
  /** Machine-readable rule id, e.g. schema.required, ref.unknown_contender. */
  rule: string;
  message: string;
  suggestion?: string;
}

export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  let out = '';
  for (const p of path) {
    if (typeof p === 'number') out += `[${p}]`;
    else out += out ? `.${String(p)}` : String(p);
  }
  return out;
}

function getAt(data: unknown, path: ReadonlyArray<PropertyKey>): unknown {
  let cur: unknown = data;
  for (const k of path) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<PropertyKey, unknown>)[k as string];
  }
  return cur;
}

/** `data` is the parsed input, used to tell a missing field from a wrong one. */
export function zodIssues(file: string, error: z.ZodError, data: unknown, pathPrefix = ''): Issue[] {
  return error.issues.map((iss) => {
    const missing = getAt(data, iss.path) === undefined;
    const path = pathPrefix + formatPath(iss.path);
    const field = path || '(root)';
    const base = { severity: 'error' as const, file, path };
    switch (iss.code) {
      case 'invalid_type': {
        if (missing) {
          return { ...base, rule: 'schema.required', message: `missing required field ${field}`, suggestion: `add "${lastKey(iss.path)}" (${iss.expected})` };
        }
        return { ...base, rule: 'schema.type', message: `${field} must be ${iss.expected}` };
      }
      case 'invalid_value': {
        const values = (iss as { values: unknown[] }).values.map((v) => JSON.stringify(v)).join(' | ');
        if (missing) return { ...base, rule: 'schema.required', message: `missing required field ${field}`, suggestion: `add "${lastKey(iss.path)}": one of ${values}` };
        return { ...base, rule: 'schema.enum', message: `${field} has an invalid value`, suggestion: `use one of: ${values}` };
      }
      case 'unrecognized_keys': {
        const keys = (iss as { keys: string[] }).keys;
        return { ...base, rule: 'schema.unknown_field', message: `unknown field(s) ${keys.map((k) => `"${k}"`).join(', ')} in ${field}`, suggestion: 'remove the field or check its spelling' };
      }
      case 'invalid_format':
      case 'too_small':
      case 'too_big':
        return { ...base, rule: `schema.${iss.code}`, message: `${field}: ${iss.message}` };
      default:
        return { ...base, rule: `schema.${iss.code}`, message: `${field}: ${iss.message}`, suggestion: regexHint(iss.message) };
    }
  });
}

function lastKey(path: ReadonlyArray<PropertyKey>): string {
  const k = path[path.length - 1];
  return k === undefined ? '' : String(k);
}

function regexHint(msg: string): string | undefined {
  return msg.includes('|') || msg.includes('<') ? `expected ${msg}` : undefined;
}
