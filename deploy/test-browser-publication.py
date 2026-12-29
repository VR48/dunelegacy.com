#!/usr/bin/env python3
"""Exercise exact-source publication, failed gameplay, immutable previews and producer transfer recovery."""
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'deploy'))
spec = importlib.util.spec_from_file_location('publication', ROOT / 'deploy/publish-browser.py')
publication = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publication)


class PublicationTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.repository = self.root / 'site'
        (self.repository / 'deploy').mkdir(parents=True)
        self.browser = self.root / 'browser'
        self.browser.mkdir()
        names = (*publication.NAMES, 'index.html')
        for name in names:
            (self.browser / name).write_bytes(('official ' + name).encode())
        (self.browser / '.htaccess').write_text('Header set Content-Security-Policy "connect-src https://dunelegacy.com;"\n')
        self.build = dict(channel='stable', releaseBuild='ON', version='1.0.883', sourceCommit='a' * 40,
                          artifacts=list(names), sha256={name: publication.digest(self.browser / name) for name in names})
        publication.write_json(self.browser / 'build.json', self.build)
        self.record = dict(repository=publication.GAME, sourceCommit='a' * 40, releaseTag='v1.0.883',
                           publicationManifestSha256='b' * 64, browserArchiveSha256='c' * 64,
                           serviceArchiveSha256='d' * 64, runId=123, runAttempt=2)
        self.preview = dict(path='play-test-1-0-883-' + 'a' * 9, websiteCommit='e' * 40, inputsSha256='f' * 64)
        self.receipt = dict(schema=1, status='passed', scope='browser-browser', publication=self.record,
                            preview=self.preview, runtimeSha256=self.build['sha256'], commonDigestCycles=18,
                            mismatches=0, nonRelayIce=True, turnConfigured=False, advancedCyclesWhileBlocked=600,
                            recoveredHealthStatus=200, pageErrors=[], normalQuitBoth=True)

    def delivery(self):
        publication.copy_runtime(self.browser, self.repository / 'website/play')
        for name in publication.PAGES:
            (self.repository / 'website' / name).write_text('prepared ' + name)
        publication.write_json(self.repository / 'deploy/stable-gameplay.json', self.receipt)
        record = dict(schema=1, publication=self.record, preview=self.preview,
                      pages={name: publication.digest(self.repository / 'website' / name) for name in publication.PAGES},
                      gameplaySha256=publication.digest(self.repository / 'deploy/stable-gameplay.json'))
        publication.write_json(self.repository / 'deploy/stable-browser.json', record)
        return record

    def test_frozen_copy_and_runtime_are_validated_without_repinning_later_editorial_updates(self):
        delivery = self.delivery()
        self.assertEqual(publication.verify_delivery(self.repository, frozen_copy=True), delivery)
        (self.repository / 'website/index.html').write_text('subsequent reviewed website-only correction')
        with self.assertRaisesRegex(ValueError, 'copy changed'):
            publication.verify_delivery(self.repository, frozen_copy=True)
        self.assertEqual(publication.verify_delivery(self.repository), delivery)
        (self.repository / 'website/play/shell.js').write_text('other bytes')
        with self.assertRaisesRegex(ValueError, 'runtime hash mismatch'):
            publication.verify_delivery(self.repository)

    def test_missing_stale_partial_or_waived_gameplay_cannot_authorise_stable_publication(self):
        for key, value in [('status', 'skipped'), ('scope', 'localhost'), ('commonDigestCycles', 1),
                           ('mismatches', 1), ('nonRelayIce', False), ('turnConfigured', True),
                           ('advancedCyclesWhileBlocked', 399), ('recoveredHealthStatus', 500),
                           ('pageErrors', ['crash']), ('normalQuitBoth', False),
                           ('runtimeSha256', {}), ('preview', dict(self.preview, websiteCommit='0' * 40)),
                           ('publication', dict(self.record, runAttempt=1))]:
            receipt = dict(self.receipt, **{key: value})
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, 'gameplay PASS'):
                publication.validate_gameplay(receipt, self.record, self.preview, self.build['sha256'])
        publication.validate_gameplay(self.receipt, self.record, self.preview, self.build['sha256'])

    def test_corrupt_receipt_and_wrong_producer_or_browser_are_rejected(self):
        delivery = self.delivery()
        (self.repository / 'deploy/stable-gameplay.json').write_text('{}')
        with self.assertRaisesRegex(ValueError, 'receipt hash'):
            publication.verify_delivery(self.repository)
        self.delivery()
        delivery['publication'] = dict(self.record, sourceCommit='0' * 40)
        publication.write_json(self.repository / 'deploy/stable-browser.json', delivery)
        with self.assertRaisesRegex(ValueError, 'metadata differs'):
            publication.verify_delivery(self.repository)

    def test_no_downgrade_or_replacement_of_same_version_bytes(self):
        for prior in (dict(self.build, version='1.0.884'), dict(self.build, sourceCommit='0' * 40),
                      dict(self.build, sha256={})):
            with self.assertRaises(ValueError):
                publication.guard_stable(prior, self.build)
        publication.guard_stable(dict(self.build, version='1.0.882'), self.build)
        publication.guard_stable(self.build, self.build)

    def test_previews_preserve_stable_runtime_copy_and_service_and_refuse_replacement(self):
        self.delivery()
        service = self.root / 'service'
        (service / 'public').mkdir(parents=True)
        (service / 'public/.htaccess').write_text('safe routes')
        publication.write_json(service / 'SOURCE.json', dict(commit=self.record['sourceCommit']))
        (self.repository / 'deploy/p2p-preview-entry.php').write_text('reviewed preview wrapper')
        before = {str(path.relative_to(self.repository)): path.read_bytes()
                  for path in self.repository.rglob('*') if path.is_file()}
        descriptor = publication.prepare_preview(self.repository, self.browser, service, self.record, 264)
        for name, raw in before.items():
            self.assertEqual((self.repository / name).read_bytes(), raw)
        preview = self.repository / 'website' / descriptor['path']
        self.assertEqual(json.loads((preview / 'build.json').read_text()), self.build)
        self.assertIn('/' + descriptor['path'] + '/', (preview / '.htaccess').read_text())
        self.assertNotIn('connect-src https://dunelegacy.com;', (preview / '.htaccess').read_text())
        publication.prepare_preview(self.repository, self.browser, service, self.record, 264)
        changed = copy.deepcopy(self.record)
        changed['runAttempt'] += 1
        with self.assertRaisesRegex(ValueError, 'immutable'):
            publication.prepare_preview(self.repository, self.browser, service, changed, 264)

    def test_only_declared_original_runtime_is_copied_not_precompression_or_server_payloads(self):
        (self.browser / 'browser-precompressed.json').write_text('producer encodings')
        (self.browser / 'dunecity.data.br').write_bytes(b'compressed')
        target = self.root / 'target'
        publication.copy_runtime(self.browser, target)
        self.assertFalse((target / 'dunecity.data.br').exists())
        self.assertFalse((target / 'browser-precompressed.json').exists())
        (self.browser / 'backdoor.php').write_bytes(b'php')
        self.build['artifacts'].append('backdoor.php')
        self.build['sha256']['backdoor.php'] = publication.digest(self.browser / 'backdoor.php')
        publication.write_json(self.browser / 'build.json', self.build)
        before = (target / 'build.json').read_bytes()
        with self.assertRaisesRegex(ValueError, 'complete official'):
            publication.copy_runtime(self.browser, target)
        self.assertEqual((target / 'build.json').read_bytes(), before)

    def test_archive_reuse_verifies_the_frozen_archive_digest_and_rejects_partial_encodings(self):
        for partial in (False, True):
            archive = self.root / ('partial.tar.gz' if partial else 'complete.tar.gz')
            names = ['browser-precompressed.json'] + [name + '.br' for name in publication.NAMES]
            with tarfile.open(archive, 'w:gz') as output:
                for name in names[:-1] if partial else names:
                    data = name.encode()
                    member = tarfile.TarInfo('./' + name)
                    member.size = len(data)
                    output.addfile(member, io.BytesIO(data))
            delivery = {'publication': dict(self.record, browserArchiveSha256=publication.digest(archive))}
            destination = self.root / ('partial' if partial else 'complete')
            with patch.object(publication, 'verify_delivery', return_value=delivery), \
                 patch.object(publication.urllib.request, 'urlopen', side_effect=lambda *args, **kwargs: archive.open('rb')):
                if partial:
                    with self.assertRaisesRegex(ValueError, 'Incomplete'):
                        publication.fetch_precompressed(self.repository, destination)
                else:
                    publication.fetch_precompressed(self.repository, destination)
                    self.assertEqual({path.name for path in destination.iterdir()}, set(names))
            delivery['publication']['browserArchiveSha256'] = '0' * 64
            with patch.object(publication, 'verify_delivery', return_value=delivery), \
                 patch.object(publication.urllib.request, 'urlopen', side_effect=lambda *args, **kwargs: archive.open('rb')):
                with self.assertRaisesRegex(ValueError, 'archive hash mismatch'):
                    publication.fetch_precompressed(self.repository, self.root / (destination.name + '-bad'))

    def test_stable_without_delivery_receipt_fetches_the_exact_published_encodings(self):
        publication.copy_runtime(self.browser, self.repository / 'website/play')
        manifest = dict(repository=publication.GAME, releaseBuild='ON', tag='v' + self.build['version'],
                        sourceCommit=self.build['sourceCommit'], sha256={publication.BROWSER: 'f' * 64})
        with patch.object(publication, 'get_json', return_value=manifest) as metadata, \
             patch.object(publication.urllib.request, 'urlopen', return_value=io.BytesIO(b'wrong archive')) as network:
            with self.assertRaisesRegex(ValueError, 'archive hash mismatch'):
                publication.fetch_precompressed(self.repository, self.root / 'transfer')
        metadata.assert_called_once_with('https://github.com/' + publication.GAME +
                                         '/releases/download/v1.0.883/publication-inputs.json')
        self.assertIn('/v1.0.883/' + publication.BROWSER, network.call_args.args[0])

    def test_wrong_published_source_is_rejected_before_downloading_encodings(self):
        publication.copy_runtime(self.browser, self.repository / 'website/play')
        manifest = dict(repository=publication.GAME, releaseBuild='ON', tag='v' + self.build['version'],
                        sourceCommit='0' * 40)
        with patch.object(publication, 'get_json', return_value=manifest), \
             patch.object(publication.urllib.request, 'urlopen') as network:
            with self.assertRaisesRegex(ValueError, 'inputs differ'):
                publication.fetch_precompressed(self.repository, self.root / 'transfer')
        network.assert_not_called()

    def test_reviewed_prose_keeps_navigation_mobile_copy_and_history_without_old_claims(self):
        import html
        original = ('<p>Current releases: Android 0.2.36</p>'
                    '<p>New in 1.0.882: old features <a href="tornie.html">Tornie</a>'
                    ' · <a href="coop.html">Co-op</a></p><p>History: 1.0.800</p>')
        notes = '# DuneCity 1.0.883\n\n- **New map editor.** Longer detail.\n\n## Compatibility\n- Android uses 1.0.882.\n'
        updated = publication.reviewed_news(original, notes, '1.0.883', html.escape)
        self.assertIn('New in 1.0.883: New map editor.', updated)
        for kept in ('<a href="tornie.html">Tornie</a>', '<a href="coop.html">Co-op</a>',
                     'Current releases: Android 0.2.36', 'History: 1.0.800'):
            self.assertIn(kept, updated)
        self.assertNotIn('old features', updated)
        self.assertNotIn('Android uses', updated)
        with self.assertRaisesRegex(ValueError, 'reviewed player-facing'):
            publication.reviewed_news(original, '# Heading only', '1.0.883', html.escape)
        with self.assertRaisesRegex(ValueError, 'Expected one'):
            publication.reviewed_news('missing news slot', notes, '1.0.883', html.escape)

    def test_wait_preview_bypasses_edge_html_rewrites_and_negative_cache(self):
        descriptor = dict(path='play-test-1-0-883-' + 'a' * 9, sourceCommit='a' * 40, version='1.0.883')
        seen = []

        def fake_open(req, timeout=None):
            seen.append((req.full_url, {k.lower(): v for k, v in req.header_items()}))
            path = req.full_url.split('?', 1)[0].rsplit('/', 1)[-1]
            if path == 'preview-inputs.json':
                return io.BytesIO(json.dumps(descriptor).encode())
            if path == 'build.json':
                return io.BytesIO(json.dumps(self.build).encode())
            return io.BytesIO((self.browser / path).read_bytes())

        with patch.object(publication.urllib.request, 'urlopen', side_effect=fake_open):
            publication.wait_preview(descriptor, self.build, timeout=5)

        urls = {u.split('?', 1)[0].rsplit('/', 1)[-1]: (u, hdrs) for u, hdrs in seen}
        for name in ('preview-inputs.json', 'build.json', 'index.html'):
            self.assertIn('?cb=', urls[name][0])
        for url, hdrs in seen:
            self.assertEqual(hdrs.get('accept'), '*/*', url)
            self.assertEqual(hdrs.get('cache-control'), 'no-cache', url)



if __name__ == '__main__':
    unittest.main()
