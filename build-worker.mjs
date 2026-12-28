import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const files = (await readdir('dist', { recursive: true }))
  .filter(path => /\.(gz|html|css|js|png|webmanifest)$/.test(path) && path !== 'sw.js')
  .map(path => '/' + path.replaceAll('\\', '/')).sort();
const worker = await readFile('src/service-worker.js', 'utf8');
const hash = createHash('sha256').update(worker);
for (const path of files) hash.update(path).update(await readFile('dist' + path));
const version = hash.digest('hex').slice(0, 16);
await writeFile('dist/sw.js', `const version = '${version}';\nconst files = ${JSON.stringify(files)};\n` + worker);
