import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const wsDir = dirname(require.resolve('ws/package.json'));

await rm('build', { recursive: true, force: true });
await mkdir('build', { recursive: true });
for (const dir of ['server', 'shared']) {
  await cp(dir, join('build', dir), {
    recursive: true,
    filter: (path) => !path.endsWith('/downloads'),
  });
}
// The delivered server runs with Node alone. Keep the library's original
// loader, package metadata and license for its optional native accelerators.
await cp(wsDir, 'build/vendor/ws', { recursive: true });
const entry = 'build/server/index.js';
const source = await readFile(entry, 'utf8');
if (!source.includes("from 'ws'"))
  throw Error('WebSocket-Abhängigkeit im Server prüfen.');
await writeFile(
  entry,
  source.replace("from 'ws'", "from '../vendor/ws/wrapper.mjs'"),
);
await writeFile(
  'build/package.json',
  JSON.stringify({ type: 'module' }, null, 2) + '\n',
);
