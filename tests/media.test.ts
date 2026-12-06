import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMedia, sniff } from '../packages/plugins/validator-media/src/index.ts';
import { detectPlatform, embedUrl, youtubeId, renderLink } from '../packages/plugins/renderer-media/src/index.ts';
import { wilson, signTest } from '../packages/cli/src/commands/build.ts';

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20), Buffer.from('IEND'), Buffer.alloc(4)]);

test('media validator sniffs bytes, not extensions', () => {
  assert.equal(sniff(png), 'png');
  assert.equal(checkMedia(png).status, 'ok');
  assert.equal(checkMedia(png).type, 'image');
  assert.equal(checkMedia(png.subarray(0, 20)).status, 'truncated');
  assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpeg');
  assert.equal(sniff(Buffer.from('RIFF\0\0\0\0WEBPVP8 ')), 'webp');
  assert.equal(sniff(Buffer.from('\0\0\0\x20ftypisom')), 'mp4');
  assert.equal(checkMedia(Buffer.from('\0\0\0\x20ftypisom')).type, 'video');
  assert.equal(sniff(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])), 'webm');
  assert.equal(checkMedia(Buffer.from('<svg/>')).status, 'invalid');
  assert.equal(checkMedia(Buffer.alloc(0)).status, 'invalid');
});

test('links: platforms and click-to-load embed URLs', () => {
  assert.equal(detectPlatform('https://twitter.com/a/status/1'), 'x');
  assert.equal(detectPlatform('https://m.youtube.com/watch?v=abc'), 'youtube');
  assert.equal(detectPlatform('https://www.linkedin.com/posts/x'), 'linkedin');
  assert.equal(detectPlatform('https://chatgpt.com/share/1'), 'chatgpt');
  assert.equal(detectPlatform('https://example.com/'), 'other');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(embedUrl('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(embedUrl('x', 'https://x.com/simonw/status/1234567890'), 'https://platform.twitter.com/embed/Tweet.html?dnt=true&id=1234567890');
  assert.equal(embedUrl('reddit', 'https://www.reddit.com/r/LocalLLaMA/comments/abc123/a_title/'), 'https://embed.reddit.com/r/LocalLLaMA/comments/abc123/a_title/?embed=true');
  assert.equal(embedUrl('linkedin', 'https://www.linkedin.com/posts/x'), null);
  const html = renderLink({ url: 'https://x.com/a/status/9', platform: 'x', preview: 'p.png', alt: 'a "pelican"' });
  assert.match(html, /data-embed="https:\/\/platform\.twitter\.com/);
  assert.doesNotMatch(html, /<iframe/, 'nothing loads before the click');
  assert.match(html, /alt="a &quot;pelican&quot;"/);
});

test('playable links open in a new tab and are never embedded', () => {
  const html = renderLink({ url: 'https://someone.github.io/snake/', platform: 'other', preview: 'p.png', alt: 'Snake', playable: true });
  assert.match(html, /class="play-open" href="https:\/\/someone\.github\.io\/snake\/" rel="noopener nofollow" target="_blank">▶ Play/);
  assert.match(html, /Opens someone\.github\.io in a new tab/);
  assert.doesNotMatch(html, /<iframe|data-embed/);
});

test('battle statistics', () => {
  const [lo, hi] = wilson(3, 4);
  assert.ok(lo > 0.25 && lo < 0.35 && hi > 0.9 && hi <= 1);
  assert.equal(signTest(2, 4), 1);
  assert.ok(Math.abs(signTest(3, 4) - 0.625) < 1e-9);
  assert.ok(signTest(10, 10) < 0.01);
});
