// README images from the built pelican example: page top and the comparator,
// light and dark. Usage: PLAYWRIGHT_RUNTIME=<dir> node scripts/readme-images.mjs examples/pelican/dist docs/img
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const [dist, outDir] = process.argv.slice(2);
const { chromium } = createRequire(join(process.env.PLAYWRIGHT_RUNTIME, 'package.json'))('playwright');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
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
for (const scheme of ['light', 'dark']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: scheme });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(outDir, `page-${scheme}.png`) });
  await page.locator('#compare').scrollIntoViewIfNeeded();
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(200);
  await page.locator('#compare').screenshot({ path: join(outDir, `compare-${scheme}.png`) });
  await page.close();
}
await browser.close();
server.close();
console.log('wrote', outDir);
