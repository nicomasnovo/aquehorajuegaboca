import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const root = 'out';
async function walk(dir) {
  const entries = await readdir(join(root, dir), {withFileTypes:true});
  const files = await Promise.all(entries.map(e => e.isDirectory() ? walk(join(dir,e.name).replaceAll('\\\\','/')) : join(dir,e.name)));
  return files.flat();
}
const files = (await walk('')).filter(p => /^(?:_next\/static\/|images\/)/.test(p) || /^(?:index|calendario|competiciones)\.html$/.test(p) || /^(?:calendario|competiciones)\/index\.html$/.test(p) || p === 'manifest.webmanifest' || p === 'data-config.json').sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(await readFile(join(root,file)));
const template = await readFile('public/sw-template.js','utf8');
await writeFile(join(root,'sw.js'),template.replace('__BUILD_VERSION__',hash.digest('hex').slice(0,16)).replace('__PRECACHE_FILES__',JSON.stringify(files)));
console.log('Offline shell:',files.length,'files');
