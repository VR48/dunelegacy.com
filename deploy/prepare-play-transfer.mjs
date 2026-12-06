// Reuse producer encodings whose recorded source and encoded hashes match.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

export const names = ['dunecity.data', 'dunecity.wasm', 'dunecity.js', 'p2p-direct.js', 'shell.js', 'shell.css'];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function prepare(source, destination, precompressed = source) {
  const build = JSON.parse(readFileSync(join(source, 'build.json')));
  const manifestPath = join(precompressed, 'browser-precompressed.json');
  if (!existsSync(manifestPath)) throw new Error('Missing precompressed browser manifest');
  const producer = JSON.parse(readFileSync(manifestPath));
  if (producer.schema !== 1 || producer.recipe !== 'brotli-q11-v1' ||
      producer.sourceCommit !== build.sourceCommit ||
      Object.keys(producer.files).sort().join() !== [...names].sort().join())
    throw new Error('Unexpected precompressed browser manifest/source');
  // Validate the entire set before publishing any transfer manifest or encoding.
  const manifest = {};
  for (const name of names) {
    const entry = producer.files[name];
    if (entry.sourceSha256 !== build.sha256[name] ||
        entry.encodedSha256 !== digest(readFileSync(join(precompressed, name + '.br'))))
      throw new Error('Precompressed browser hash mismatch: ' + name);
    manifest[name] = entry;
  }
  mkdirSync(destination, { recursive: true });
  const transfer = join(destination, 'transfer.json');
  if (existsSync(transfer)) unlinkSync(transfer);
  for (const name of names) {
    if (resolve(precompressed) !== resolve(destination))
      copyFileSync(join(precompressed, name + '.br'), join(destination, name + '.br'));
  }
  writeFileSync(transfer, JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(join(destination, 'browser-precompressed.json'), JSON.stringify({
    schema: 1, recipe: 'brotli-q11-v1', sourceCommit: build.sourceCommit, files: manifest,
  }, null, 2) + '\n');
  console.log('Reused all six hash-matched producer Brotli encodings');
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [source, destination, precompressed] = process.argv.slice(2);
  if (!source || !destination) throw new Error('Usage: node prepare-play-transfer.mjs PLAY OUTPUT [PRECOMPRESSED]');
  prepare(source, destination, precompressed);
}
