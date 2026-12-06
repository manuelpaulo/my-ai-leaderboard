// renderer-media: images, videos and links to public posts.
//
// Links never load anything from a third party until the visitor clicks:
// the page shows the preview image and a "▶ Show the post" button, and only
// then creates the iframe (same embed URLs as scor.es: X with dnt=true,
// youtube-nocookie.com, embed.reddit.com).
import type { LinkArtifactT } from '@my-ai-leaderboard/spec';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderImage(o: { src: string; alt: string; className?: string; eager?: boolean }): string {
  return `<img src="${esc(o.src)}" alt="${esc(o.alt)}"${o.className ? ` class="${esc(o.className)}"` : ''} loading="${o.eager ? 'eager' : 'lazy'}" decoding="async">`;
}

/**
 * A video with a single play button. Videos in the same comparison (a battle
 * row, the comparator) start together from the first frame: the client script
 * plays every video of the closest [data-sync] container.
 */
export function renderVideo(o: { src: string; alt: string; poster?: string; className?: string }): string {
  // Without a poster, #t=0.1 makes the browser show the first frame.
  const src = o.poster ? o.src : `${o.src}#t=0.1`;
  return `<div class="vid${o.className ? ` ${esc(o.className)}` : ''}"><video src="${esc(src)}"${o.poster ? ` poster="${esc(o.poster)}"` : ''} aria-label="${esc(o.alt)}" muted loop playsinline preload="metadata"></video><button type="button" class="vid-play" aria-label="Play">▶</button></div>`;
}

export const PLATFORM_LABEL: Record<string, string> = {
  x: 'X', youtube: 'YouTube', reddit: 'Reddit', linkedin: 'LinkedIn', github: 'GitHub', claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', other: 'the web',
};

export function detectPlatform(url: string): LinkArtifactT['platform'] {
  let host: string;
  try {
    host = new URL(url).hostname.replace(/^(www|m|mobile|old)\./, '');
  } catch {
    return 'other';
  }
  if (host === 'x.com' || host === 'twitter.com') return 'x';
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com') return 'youtube';
  if (host === 'reddit.com' || host === 'redd.it') return 'reddit';
  if (host === 'linkedin.com') return 'linkedin';
  if (host === 'github.com') return 'github';
  if (host === 'claude.ai') return 'claude';
  if (host === 'chatgpt.com' || host === 'chat.openai.com') return 'chatgpt';
  if (host === 'gemini.google.com' || host === 'g.co') return 'gemini';
  return 'other';
}

export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    const v = u.searchParams.get('v');
    if (v) return v;
    const m = /^\/(shorts|live|embed)\/([A-Za-z0-9_-]{6,})/.exec(u.pathname);
    return m ? m[2]! : null;
  } catch {
    return null;
  }
}

/** The iframe URL for a post, or null when the platform cannot be embedded. */
export function embedUrl(platform: string, url: string): string | null {
  try {
    const u = new URL(url);
    if (platform === 'youtube') {
      const id = youtubeId(url);
      return id && /^[A-Za-z0-9_-]+$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (platform === 'x') {
      const m = /\/status(?:es)?\/(\d+)/.exec(u.pathname);
      return m ? `https://platform.twitter.com/embed/Tweet.html?dnt=true&id=${m[1]}` : null;
    }
    if (platform === 'reddit') {
      const m = /^\/r\/([^/]+)\/comments\/([a-z0-9]+)(?:\/([^/]+))?/i.exec(u.pathname);
      return m ? `https://embed.reddit.com/r/${m[1]}/comments/${m[2]}/${m[3] ?? '_'}/?embed=true` : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Click-to-load card. The client script turns [data-embed] into an iframe on click. */
/** Host name shown on a "Play" button, so visitors know where they are going. */
function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'the web';
  }
}

export function renderLink(o: { url: string; platform: string; preview?: string; alt: string; title?: string; className?: string; playable?: boolean }): string {
  if (o.playable) {
    // A running game or app: never embedded here (it is someone else's code); a preview and a button that opens it.
    const img = o.preview ? `<img src="${esc(o.preview)}" alt="${esc(o.alt)}" loading="lazy" decoding="async">` : `<span class="link-ph">${esc(o.title ?? 'Playable result')}</span>`;
    return `<div class="link-card play-card${o.className ? ` ${esc(o.className)}` : ''}">${img}<a class="play-open" href="${esc(o.url)}" rel="noopener nofollow" target="_blank">▶ Play<span class="sr-only"> ${esc(o.title ?? o.alt)}</span></a><span class="play-host">Opens ${esc(hostOf(o.url))} in a new tab</span></div>`;
  }
  const label = PLATFORM_LABEL[o.platform] ?? 'the web';
  const embed = embedUrl(o.platform, o.url);
  const what = o.platform === 'youtube' ? 'video' : 'post';
  const img = o.preview ? `<img src="${esc(o.preview)}" alt="${esc(o.alt)}" loading="lazy" decoding="async">` : `<span class="link-ph">${esc(o.title ?? `Result on ${label}`)}</span>`;
  const play = embed ? `<button type="button" class="embed-play" data-embed="${esc(embed)}" data-platform="${esc(o.platform)}">▶ Show the ${what}</button>` : '';
  return `<div class="link-card${o.className ? ` ${esc(o.className)}` : ''}">${img}${play}<a class="link-open" href="${esc(o.url)}" rel="noopener nofollow" target="_blank">Open on ${esc(label)} ↗</a></div>`;
}
