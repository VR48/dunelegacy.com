import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location('bench_archives', Path(__file__).parents[1] / 'dune_bench_results.py')
results = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(results)


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.artifact = self.root / 'artifact'
        self.repo = self.root / 'site'
        self.inventory_path = self.root / 'inventory.json'
        self.index = 'bench-results/controls/dune-bench/1.0.0/index.json'
        self.evidence = 'bench-results/history/20261204/evidence/score.json'
        self.envelope = 'bench-results/history/20261204/run-a/result.json'
        self.documents = {self.index: {'controls': []}, self.evidence: {'outcome': 'won'}}
        evidence_hash = results.digest(self.encode(self.documents[self.evidence]))
        self.documents[self.envelope] = dict(suite=dict(id='dune-bench'),
            integrity=dict(evidence=[dict(path='../evidence/score.json', sha256=evidence_hash)]),
            cells=[], pending_attempts=[])
        self.prepare()

    def encode(self, value):
        return (json.dumps(value, indent=2) + '\n').encode()

    def prepare(self):
        entries = []
        for relative, document in sorted(self.documents.items()):
            content = self.encode(document)
            path = self.artifact / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
            entries.append(dict(path=relative, url=results.RESULTS_ORIGIN + '/' + relative,
                                sha256=results.digest(content), bytes=len(content)))
        self.inventory = dict(schema_version=1, suite_id='dune-bench', suite_version='1.0.0',
            compact_index_sha256=results.digest(self.encode(self.documents[self.index])),
            counts=dict(files=3, history_files=2, history_envelopes=1, control_records=0),
            regeneration=dict(typed_evidence_references_verified=1), files=entries)
        self.save_inventory()

    def save_inventory(self):
        content = self.encode(self.inventory)
        self.inventory_path.write_bytes(content)
        self.inventory_hash = results.digest(content)

    def import_artifact(self):
        return results.import_results(self.repo, self.artifact, self.inventory_path, self.inventory_hash)

    def test_import_preserves_payload_bytes_and_keeps_inventory_outside_public_root(self):
        self.import_artifact()
        for relative in self.documents:
            self.assertEqual((self.repo / 'website' / relative).read_bytes(), (self.artifact / relative).read_bytes())
        self.assertEqual((self.repo / results.RESULTS_INVENTORY).read_bytes(), self.inventory_path.read_bytes())
        self.assertFalse((self.repo / 'website/inventory.json').exists())

    def test_native_inventory_may_omit_redundant_public_urls(self):
        for entry in self.inventory['files']:
            if entry['path'] == self.index:
                del entry['url']
        self.save_inventory()
        self.import_artifact()
        self.assertEqual((self.repo / 'website' / self.index).read_bytes(),
                         self.encode(self.documents[self.index]))

    def test_inconsistent_declared_public_url_is_rejected_before_copy(self):
        self.inventory['files'][0]['url'] = results.RESULTS_ORIGIN + '/wrong.json'
        self.save_inventory()
        with self.assertRaisesRegex(ValueError, 'inconsistent public URL'):
            self.import_artifact()
        self.assertFalse(self.repo.exists())

    def test_payload_url_evidence_cannot_lie_about_a_transported_record(self):
        self.documents[self.index]['reference'] = dict(
            url=results.RESULTS_ORIGIN + '/' + self.evidence, sha256='0' * 64)
        self.prepare()
        self.inventory['regeneration']['typed_evidence_references_verified'] = 2
        self.save_inventory()
        with self.assertRaisesRegex(ValueError, 'Public URL evidence'):
            self.import_artifact()
        self.assertFalse(self.repo.exists())

    def test_changed_file_is_rejected_before_any_destination_write(self):
        (self.artifact / self.evidence).write_bytes(b'changed')
        with self.assertRaisesRegex(ValueError, 'bytes differ'):
            self.import_artifact()
        self.assertFalse(self.repo.exists())

    def test_evidence_must_match_its_referenced_record_not_just_the_inventory(self):
        self.documents[self.envelope]['integrity']['evidence'][0]['sha256'] = '0' * 64
        self.prepare()
        with self.assertRaisesRegex(ValueError, 'Historical evidence'):
            self.import_artifact()
        self.assertFalse(self.repo.exists())

    def test_path_traversal_is_rejected(self):
        self.inventory['files'][0]['path'] = '../outside.json'
        self.save_inventory()
        with self.assertRaisesRegex(ValueError, 'Unsafe'):
            self.import_artifact()
        self.assertFalse((self.root / 'outside.json').exists())

    def test_held_versus_envelope_cannot_enter_the_public_payload(self):
        self.documents[self.envelope]['suite']['id'] = 'dune-bench-versus'
        self.prepare()
        with self.assertRaisesRegex(ValueError, 'Held versus'):
            self.import_artifact()
        self.assertFalse(self.repo.exists())

    def test_undeclared_payload_file_is_rejected(self):
        (self.artifact / 'bench-results/history/unlisted.json').write_text('{}')
        with self.assertRaisesRegex(ValueError, 'undeclared'):
            self.import_artifact()
        self.assertFalse(self.repo.exists())


if __name__ == '__main__':
    unittest.main()
