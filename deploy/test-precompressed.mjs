import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import { prepare, names } from './prepare-play-transfer.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture(t, compressed = true) {
  const root = mkdtempSync(join(tmpdir(), 'browser-encodings-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'play'), destination = join(root, 'transfer');
  mkdirSync(source);
  const build = { sourceCommit: 'a'.repeat(40), sha256: {} };
  const manifest = { schema: 1, recipe: 'brotli-q11-v1', sourceCommit: build.sourceCommit, files: {} };
  for (const name of names) {
    const raw = Buffer.from('official browser bytes: ' + name);
    const encoded = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
    writeFileSync(join(source, name), raw);
    build.sha256[name] = digest(raw);
    manifest.files[name] = { sourceSha256: digest(raw), encodedSha256: digest(encoded) };
    if (compressed) writeFileSync(join(source, name + '.br'), encoded);
  }
  writeFileSync(join(source, 'build.json'), JSON.stringify(build));
  if (compressed) writeFileSync(join(source, 'browser-precompressed.json'), JSON.stringify(manifest));
  return { source, destination, manifest, save: () => writeFileSync(join(source, 'browser-precompressed.json'), JSON.stringify(manifest)) };
}

test('producer Brotli bytes survive unchanged and a restored cache is reverified', t => {
  const f = fixture(t);
  prepare(f.source, f.destination);
  for (const name of names) assert.deepEqual(readFileSync(join(f.destination, name + '.br')), readFileSync(join(f.source, name + '.br')));
  prepare(f.source, f.destination, f.destination);
  for (const name of names) assert.deepEqual(brotliDecompressSync(readFileSync(join(f.destination, name + '.br'))), readFileSync(join(f.source, name)));
  writeFileSync(join(f.destination, 'shell.css.br'), 'cache corruption');
  assert.throws(() => prepare(f.source, f.destination, f.destination), /hash mismatch/);
});

test('archives without producer encodings fail before creating transfer files', t => {
  const f = fixture(t, false);
  assert.throws(() => prepare(f.source, f.destination), /Missing precompressed/);
  assert.equal(existsSync(f.destination), false);
});

for (const name of names) {
  test('corrupt producer encoding is rejected before delivery: ' + name, t => {
    const f = fixture(t);
    writeFileSync(join(f.source, name + '.br'), 'truncated');
    assert.throws(() => prepare(f.source, f.destination), /hash mismatch/);
    assert.equal(existsSync(f.destination), false);
  });
}

test('producer source hashes must match the selected build', t => {
  const f = fixture(t);
  f.manifest.files['shell.js'].sourceSha256 = '0'.repeat(64);
  f.save();
  assert.throws(() => prepare(f.source, f.destination), /hash mismatch/);
  assert.equal(existsSync(f.destination), false);
});

test('partial encodings and foreign manifests fail closed', t => {
  const f = fixture(t, false);
  writeFileSync(join(f.source, 'shell.js.br'), 'orphan');
  assert.throws(() => prepare(f.source, f.destination), /Missing precompressed/);
  f.manifest.sourceCommit = 'b'.repeat(40); f.save();
  assert.throws(() => prepare(f.source, f.destination), /manifest\/source/);
  f.manifest.sourceCommit = 'a'.repeat(40); f.manifest.files['../escape'] = {}; f.save();
  assert.throws(() => prepare(f.source, f.destination), /manifest\/source/);
});
