// Builds the publishable packages:
//   packages/cli/dist/cli.js          single-file CLI (no runtime dependencies)
//   packages/cli/dist/site/           app.js, styles.css, fonts/
//   packages/cli/dist/schemas/        JSON Schemas
//   packages/cli/dist/templates/      ranking templates (examples/*)
import { build } from 'esbuild';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { computePluginLock } from '../packages/cli/src/lock.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const cli = join(root, 'packages/cli');
const dist = join(cli, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'site/fonts'), { recursive: true });

execFileSync(process.execPath, [join(root, 'packages/spec/scripts/gen-schemas.ts')], { stdio: 'inherit' });

await build({
  entryPoints: [join(cli, 'src/cli.ts')],
  outfile: join(dist, 'cli.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  minifySyntax: true,
  minifyWhitespace: true,
  legalComments: 'none',
  banner: { js: '#!/usr/bin/env node\nimport { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
  define: { __PLUGIN_LOCK__: JSON.stringify(computePluginLock(join(root, 'packages/plugins'))) },
});
// esbuild keeps the source shebang too; drop the duplicate.
const js = readFileSync(join(dist, 'cli.js'), 'utf8').replace(/^(#!.*\n)([\s\S]*?)#!\/usr\/bin\/env node\n/, '$1$2');
writeFileSync(join(dist, 'cli.js'), js);
chmodSync(join(dist, 'cli.js'), 0o755);

await build({
  entryPoints: [join(root, 'packages/site/src/client.ts')],
  outfile: join(dist, 'site/app.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
});
await build({
  entryPoints: [join(root, 'packages/site/src/styles.css')],
  outfile: join(dist, 'site/styles.css'),
  minify: true,
  logLevel: 'error',
});

const fonts = join(root, 'packages/site/node_modules/@fontsource');
for (const [pkg, file, as] of [
  ['inter', 'inter-latin-400-normal.woff2', 'inter-400.woff2'],
  ['inter', 'inter-latin-500-normal.woff2', 'inter-500.woff2'],
  ['inter', 'inter-latin-600-normal.woff2', 'inter-600.woff2'],
  ['space-grotesk', 'space-grotesk-latin-500-normal.woff2', 'space-grotesk-500.woff2'],
  ['space-grotesk', 'space-grotesk-latin-700-normal.woff2', 'space-grotesk-700.woff2'],
] as const) cpSync(join(fonts, pkg, 'files', file), join(dist, 'site/fonts', as));
cpSync(join(fonts, 'inter/LICENSE'), join(dist, 'site/fonts/LICENSE-Inter.txt'));
cpSync(join(fonts, 'space-grotesk/LICENSE'), join(dist, 'site/fonts/LICENSE-SpaceGrotesk.txt'));

cpSync(join(root, 'packages/spec/schemas'), join(dist, 'schemas'), { recursive: true });

for (const name of ['pelican', 'battle']) {
  const dst = join(dist, 'templates', name);
  cpSync(join(root, 'examples', name), dst, { recursive: true, filter: (s) => !/[\\/](node_modules|dist)$/.test(s) });
  if (existsSync(join(dst, '.gitignore'))) renameSync(join(dst, '.gitignore'), join(dst, 'gitignore'));
}
for (const f of ['LICENSE']) if (existsSync(join(root, f))) {
  cpSync(join(root, f), join(cli, f));
  cpSync(join(root, f), join(root, 'packages/create', f));
}
console.log('built packages/cli/dist');
