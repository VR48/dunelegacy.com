// Verify producer encodings before reusing them; older archives compress locally.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

export const names = ['dunecity.data', 'dunecity.wasm', 'dunecity.js', 'p2p-direct.js', 'shell.js', 'shell.css'];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function prepare(source, destination, precompressed = source) {
  const build = JSON.parse(readFileSync(join(source, 'build.json')));
  const manifestPath = join(precompressed, 'browser-precompressed.json');
  const supplied = existsSync(manifestPath);
  if (!supplied && names.some(name => existsSync(join(precompressed, name + '.br'))))
    throw new Error('Incomplete precompressed browser package');
  const producer = supplied ? JSON.parse(readFileSync(manifestPath)) : null;
  if (producer && (producer.schema !== 1 || producer.recipe !== 'brotli-q11-v1' ||
      producer.sourceCommit !== build.sourceCommit ||
      Object.keys(producer.files).sort().join() !== [...names].sort().join()))
    throw new Error('Unexpected precompressed browser manifest/source');
  // Validate the entire set before publishing any transfer manifest or encoding.
  const manifest = {};
  for (const name of names) {
    const bytes = readFileSync(join(source, name));
    const sourceSha256 = digest(bytes);
    if (sourceSha256 !== build.sha256[name])
      throw new Error('Browser source hash mismatch: ' + name);
    if (producer) {
      const entry = producer.files[name];
      const encoded = readFileSync(join(precompressed, name + '.br'));
      if (entry.sourceSha256 !== sourceSha256 || entry.encodedSha256 !== digest(encoded))
        throw new Error('Precompressed browser hash mismatch: ' + name);
      const decoded = brotliDecompressSync(encoded, { maxOutputLength: Math.max(1, bytes.length) });
      if (!decoded.equals(bytes)) throw new Error('Precompressed browser content mismatch: ' + name);
      manifest[name] = entry;
    } else {
      manifest[name] = { sourceSha256 };
    }
  }
  mkdirSync(destination, { recursive: true });
  const transfer = join(destination, 'transfer.json');
  if (existsSync(transfer)) unlinkSync(transfer);
  for (const name of names) {
    if (producer) {
      if (resolve(precompressed) !== resolve(destination))
        copyFileSync(join(precompressed, name + '.br'), join(destination, name + '.br'));
    } else {
      const bytes = readFileSync(join(source, name));
      const encoded = brotliCompressSync(bytes, { params: {
        [constants.BROTLI_PARAM_QUALITY]: 11,
        [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
      } });
      writeFileSync(join(destination, name + '.br'), encoded);
      manifest[name].encodedSha256 = digest(encoded);
    }
  }
  writeFileSync(transfer, JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(join(destination, 'browser-precompressed.json'), JSON.stringify({
    schema: 1, recipe: 'brotli-q11-v1', sourceCommit: build.sourceCommit, files: manifest,
  }, null, 2) + '\n');
  console.log(producer ? 'Reused all six verified producer Brotli-11 encodings' : 'Compressed legacy browser package locally');
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [source, destination, precompressed] = process.argv.slice(2);
  if (!source || !destination) throw new Error('Usage: node prepare-play-transfer.mjs PLAY OUTPUT [PRECOMPRESSED]');
  prepare(source, destination, precompressed);
}
