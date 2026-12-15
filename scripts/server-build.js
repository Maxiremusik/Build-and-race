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
// Only ship the runtime and the two supplementary language lists on the server.
const profanity = dirname(require.resolve('@2toad/profanity/package.json'));
await cp(profanity, 'build/vendor/profanity', {
  recursive: true,
  filter: path => !/\.(map|ts|md)$/.test(path),
});
for (const file of ['de.json', 'en.json', 'LICENSE']) {
  await cp(require.resolve('naughty-words/' + file), join('build/vendor/naughty-words', file));
}
await writeFile('build/vendor/naughty-words/NOTICE.txt', [
  'List of Dirty, Naughty, Obscene, and Otherwise Bad Words',
  'Shutterstock and LDNOOBW contributors, CC BY 4.0 (see LICENSE).',
  'https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words',
  'Unmodified DE/EN lists from naughty-words 1.2.0. Runtime exceptions in server/names.js.',
  '',
].join('\n'));
const names = 'build/server/names.js';
const labels = await readFile(names, 'utf8');
await writeFile(names, labels
  .replace("from '@2toad/profanity'", "from '../vendor/profanity/dist/index.js'")
  .replaceAll("from 'naughty-words/", "from '../vendor/naughty-words/"));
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
