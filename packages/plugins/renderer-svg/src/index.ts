// renderer-svg: shows an SVG artifact on the page. Always through <img>, never
// inline: third-party SVG can carry scripts, and <img> never runs them.

export function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface RenderOptions {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
}

export function renderSvg(o: RenderOptions): string {
  const cls = o.className ? ` class="${escapeAttr(o.className)}"` : '';
  const loading = o.eager ? 'eager' : 'lazy';
  return `<img src="${escapeAttr(o.src)}" alt="${escapeAttr(o.alt)}"${cls} loading="${loading}" decoding="async">`;
}
