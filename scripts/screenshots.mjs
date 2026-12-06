// Screenshots of a built site at the four reference widths.
// Usage: PLAYWRIGHT_RUNTIME=<dir with node_modules/playwright> node scripts/screenshots.mjs <dist> <outdir> [dark]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const [dist, outDir, scheme = 'light'] = process.argv.slice(2);
const runtime = process.env.PLAYWRIGHT_RUNTIME;
const { chromium } = createRequire(join(runtime, 'package.json'))('playwright');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const server = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const url = `http://127.0.0.1:${server.address().port}/`;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
for (const w of [1920, 1000, 780, 400]) {
  const page = await browser.newPage({ viewport: { width: w, height: 1000 }, colorScheme: scheme });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(outDir, `${scheme}-${w}.png`), fullPage: true });
  console.log(`${scheme}-${w}.png`, errors.length ? `errors: ${errors.join(' | ')}` : 'no console errors');
  await page.close();
}
await browser.close();
server.close();
