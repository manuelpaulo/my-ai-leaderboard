// validator-svg: decides whether an SVG artifact counts as a valid attempt.
// Cheap structural checks only (no DOM): empty -> invalid, cut off before
// </svg> -> truncated, unbalanced tags or no <svg> root -> invalid.
// Scripts are reported as warnings: pages render SVG through <img>, where
// scripts never run.

export interface SvgCheck {
  status: 'ok' | 'invalid' | 'truncated';
  reason?: string;
  warnings: string[];
}

export function checkSvg(input: string | Uint8Array): SvgCheck {
  const text = typeof input === 'string' ? input : new TextDecoder('utf-8', { fatal: false }).decode(input);
  const warnings: string[] = [];
  const src = text.replace(/^﻿/, '');
  if (!src.trim()) return { status: 'invalid', reason: 'empty file', warnings };

  // Skip prolog: XML declaration, comments, doctype.
  const prolog = /^\s*(<\?xml[\s\S]*?\?>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*/i.exec(src);
  const body = src.slice(prolog ? prolog[0].length : 0);
  if (!/^<svg[\s>]/i.test(body)) return { status: 'invalid', reason: 'root element is not <svg>', warnings };
  if (!/<\/svg\s*>\s*(<!--[\s\S]*?-->\s*)*$/i.test(body)) {
    return { status: 'truncated', reason: 'file ends before </svg>', warnings };
  }

  const stack: string[] = [];
  const tagRe = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(body))) {
    const [, close, name, , selfClose] = m;
    if (!name) continue;
    if (close) {
      const open = stack.pop();
      if (open !== name) return { status: 'invalid', reason: `mismatched </${name}>${open ? ` (expected </${open}>)` : ''}`, warnings };
    } else if (!selfClose) {
      stack.push(name);
    }
  }
  if (stack.length) return { status: 'invalid', reason: `unclosed <${stack[stack.length - 1]}>`, warnings };

  if (/<script[\s>]/i.test(body)) warnings.push('contains <script> (ignored: rendered as an image)');
  if (/\son[a-z]+\s*=/i.test(body)) warnings.push('contains event handler attributes (ignored: rendered as an image)');
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//i.test(body)) warnings.push('references external resources (not loaded when rendered as an image)');
  return { status: 'ok', warnings };
}
