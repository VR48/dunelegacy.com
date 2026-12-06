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

test('old archives without encodings compress locally and can reuse that cache', t => {
  const f = fixture(t, false);
  prepare(f.source, f.destination);
  for (const name of names) assert.deepEqual(brotliDecompressSync(readFileSync(join(f.destination, name + '.br'))), readFileSync(join(f.source, name)));
  prepare(f.source, f.destination, f.destination);
});

for (const name of names) {
  test('changed official source is rejected before delivery: ' + name, t => {
    const f = fixture(t);
    writeFileSync(join(f.source, name), 'another game release');
    assert.throws(() => prepare(f.source, f.destination), /source hash mismatch/);
    assert.equal(existsSync(f.destination), false);
  });
  test('corrupt producer encoding is rejected before delivery: ' + name, t => {
    const f = fixture(t);
    writeFileSync(join(f.source, name + '.br'), 'truncated');
    assert.throws(() => prepare(f.source, f.destination), /hash mismatch/);
    assert.equal(existsSync(f.destination), false);
  });
}

test('a hash-consistent encoding of other content cannot masquerade as the source', t => {
  const f = fixture(t);
  const raw = readFileSync(join(f.source, 'shell.js'));
  raw[0] ^= 1;
  const encoded = brotliCompressSync(raw);
  writeFileSync(join(f.source, 'shell.js.br'), encoded);
  f.manifest.files['shell.js'].encodedSha256 = digest(encoded);
  f.save();
  assert.throws(() => prepare(f.source, f.destination), /content mismatch/);
  assert.equal(existsSync(f.destination), false);
});

test('partial encodings and foreign manifests never fall back to compression', t => {
  const f = fixture(t, false);
  writeFileSync(join(f.source, 'shell.js.br'), 'orphan');
  assert.throws(() => prepare(f.source, f.destination), /Incomplete/);
  f.manifest.sourceCommit = 'b'.repeat(40); f.save();
  assert.throws(() => prepare(f.source, f.destination), /manifest\/source/);
  f.manifest.sourceCommit = 'a'.repeat(40); f.manifest.files['../escape'] = {}; f.save();
  assert.throws(() => prepare(f.source, f.destination), /manifest\/source/);
});
