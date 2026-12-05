import copy
import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest

from jsonschema import Draft202012Validator, ValidationError

SITE = Path(__file__).parents[2]
SPEC = importlib.util.spec_from_file_location('bench_results', SITE / 'scripts/dune_bench_results.py')
results = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(results)


class SubmissionTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        pin = results.load(SITE / 'website/dune-bench/source.json')
        for relative in ['website/dune-bench/source.json', 'website/dune-bench/AGENTS.md',
                         f'bench-results/suites/{pin["suite_version"]}.json',
                         'bench-results/schemas/suite.schema.json', 'bench-results/schemas/result.schema.json',
                         'bench-results/inventory-final.json',
                         f'website/bench-results/controls/dune-bench/{pin["suite_version"]}/index.json']:
            destination = self.root / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(SITE / relative, destination)
        pin['historical_results'] = {}
        (self.root / 'website/dune-bench/source.json').write_text(json.dumps(pin))
        self.pin, self.manifest, self.manifest_hash = results.load_suite(self.root)
        self.validator = Draft202012Validator(results.load(self.root / 'bench-results/schemas/result.schema.json'))
        self.definitions = [cell for cell in self.manifest['cells'] if 'core' in cell['tiers']]

    def payload(self, run='run-a', harness='harness-a'):
        evidence = [dict(path='evidence/score.json', sha256='0' * 64, url='https://example.test/evidence/score.json')]
        cells = []
        for definition in self.definitions:
            attempt = dict(index=1, classification='resolved', outcome='won',
                           started_at='2026-12-04T00:00:00Z', wall_seconds=1,
                           model_calls=1, reply_failures=0, cost_usd=0.01, reason=None,
                           evidence=copy.deepcopy(evidence))
            control = dict(outcome='lost', simulated_seconds=600, digest='123', cache_key='1' * 64,
                           evidence=copy.deepcopy(evidence))
            cells.append(dict(cell_id=definition['id'], outcome='won', simulated_seconds=600,
                              wall_seconds=1, model_calls=1, reply_failures=0, cost_usd=0.01,
                              control=control, attempts=[attempt], evidence=copy.deepcopy(evidence),
                              reported_model_ids=['example/model'], harness_revision=definition['cadence']))
        count = len(cells)
        configuration = dict(billing='pay_per_use')
        configuration_hash = results.digest(json.dumps(configuration, sort_keys=True, separators=(',', ':')).encode())
        return dict(schema_version=1, run_id=run, created_at='2026-12-04T00:00:00Z',
                    suite=dict(id=self.manifest['suite_id'], version=self.manifest['suite_version'],
                               manifest_sha256=self.manifest_hash), tier='core', status='completed',
                    run_before_release=False, self_reported=False,
                    game=dict(version='test', source_sha='a' * 40, binary_sha256='b' * 64,
                              data_sha256='c' * 64, platform='test', build_description='Test fixture'),
                    integrity=dict(verified=True, seat_route='observer', fixture='test-fixture', ordinary_native_digest='123',
                                   seat_none_digest='123', expected_digest='123', match=True,
                                   evidence=copy.deepcopy(evidence), limitations='Self-reported test fixture'),
                    harness=dict(name=harness, version='1', seat_route='observer', repository='https://example.test/harness',
                                 engine='command', model_id='example/model', thinking_effort='low',
                                 description='Test build plans', learns_across_games=False, human_in_the_loop=False,
                                 configuration_sha256=configuration_hash, configuration=configuration,
                                 game_order=[cell['cell_id'] for cell in cells]),
                    cells=cells, pending_cells=[], pending_attempts=[], notes=[],
                    summary=dict(resolved=count, total=count, wins=count, losses=0, time_limits=0,
                                 reply_failures=0, infrastructure_attempts=0, model_calls=count,
                                 cost_usd=results.money(0.01 for _ in cells), win_rate=1, control_wins=0,
                                 control_total=count, control_win_rate=0, ranked=True))

    def validate(self, payload):
        results.validate_result(payload, self.manifest, self.manifest_hash, self.validator)

    def submit(self, payload):
        path = self.root / 'website/bench-results/submissions' / (payload['run_id'] + '.json')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload))

    def enrich(self):
        return results.enrich(dict(models=[]), self.root, lambda model, effort: f'{model} ({effort})')

    def test_same_model_different_harnesses_remain_separate_and_self_reported(self):
        self.submit(self.payload())
        self.submit(self.payload('run-b', 'harness-b'))
        groups = self.enrich()['public_suite']['groups']
        self.assertEqual(len(groups), 1)
        rows = groups[0]['models']
        self.assertEqual({row['harness']['name'] for row in rows}, {'harness-a', 'harness-b'})
        self.assertTrue(all(row['self_reported'] and row['verification'] == 'self_reported' for row in rows))
        self.assertEqual([row['games'] for row in rows], [len(self.definitions)] * 2)
        self.assertEqual(groups[0]['yardstick']['games'], len(self.definitions))

    def test_incomplete_perfect_record_is_not_ranked(self):
        payload = self.payload()
        payload['pending_cells'] = [cell['cell_id'] for cell in payload['cells'][1:]]
        payload['cells'] = payload['cells'][:1]
        payload['status'] = 'partial'
        payload['summary'].update(resolved=1, wins=1, model_calls=1, cost_usd=0.01,
                                  win_rate=None, control_total=1, control_win_rate=None, ranked=False)
        self.submit(payload)
        row = self.enrich()['public_suite']['groups'][0]['models'][0]
        self.assertIsNone(row['rank'])
        self.assertIsNone(row['win_rate'])
        self.assertEqual(row['cells_remaining'], len(self.definitions) - 1)

    def test_replayed_win_cannot_replace_reply_failure(self):
        payload = self.payload()
        cell = payload['cells'][0]
        first = copy.deepcopy(cell['attempts'][0])
        first.update(outcome='reply_failure', model_calls=2, reply_failures=1)
        cell['attempts'][0]['index'] = 2
        cell['attempts'].insert(0, first)
        with self.assertRaisesRegex(ValueError, 'replayed'):
            self.validate(payload)

    def test_duplicate_cell_cannot_inflate_a_ladder(self):
        payload = self.payload()
        payload['cells'].append(copy.deepcopy(payload['cells'][0]))
        with self.assertRaises((ValueError, ValidationError)):
            self.validate(payload)

    def test_inflated_summary_is_rejected(self):
        payload = self.payload()
        payload['summary']['wins'] += 1
        with self.assertRaises((ValueError, ValidationError)):
            self.validate(payload)

    def test_result_from_another_manifest_is_rejected(self):
        payload = self.payload()
        payload['suite']['manifest_sha256'] = 'f' * 64
        with self.assertRaisesRegex(ValueError, 'manifest hash'):
            self.validate(payload)

    def test_unsafe_harness_url_is_not_published(self):
        for location in ('harness', 'integrity', 'control'):
            with self.subTest(location=location):
                payload = self.payload()
                if location == 'harness':
                    payload['harness']['repository'] = 'javascript:alert(1)'
                elif location == 'integrity':
                    payload['integrity']['evidence'][0]['url'] = 'https://user:secret@example.test/proof'
                else:
                    payload['cells'][0]['control']['evidence'][0]['url'] = 'javascript:alert(1)'
                with self.assertRaises(ValueError):
                    self.validate(payload)

    def test_different_game_binaries_are_not_pooled(self):
        self.submit(self.payload())
        other = self.payload('run-b')
        other['game']['binary_sha256'] = 'e' * 64
        self.submit(other)
        groups = self.enrich()['public_suite']['groups']
        self.assertEqual(len(groups), 2)
        self.assertTrue(all(len(group['models']) == 1 for group in groups))

    def test_conflicting_native_controls_for_the_same_build_are_rejected(self):
        self.submit(self.payload())
        other = self.payload('run-b')
        other['cells'][0]['control']['digest'] = '456'
        self.submit(other)
        with self.assertRaisesRegex(ValueError, 'controls disagree'):
            self.enrich()

    def test_removed_approved_historical_export_is_not_silently_lost(self):
        path = self.root / 'website/dune-bench/source.json'
        pin = results.load(path)
        pin['historical_results'] = {'website/bench-results/history/missing/result.json': '0' * 64}
        path.write_text(json.dumps(pin))
        with self.assertRaisesRegex(ValueError, 'exports are missing'):
            self.enrich()

    def test_pre_release_run_by_us_is_still_self_reported(self):
        payload = self.payload()
        payload['run_before_release'] = True
        row = results.result_row(payload, self.manifest, lambda model, effort: model,
                                 'https://example.test/result.json', first_party=True)
        self.assertTrue(row['self_reported'])
        self.assertEqual(row['verification'], 'self_reported')

    def test_existing_core_scores_get_updated_reporting_status(self):
        payload = self.payload()
        payload['run_before_release'] = True
        payload['harness']['seat_route'] = 'human'
        payload['integrity']['seat_route'] = 'human'
        row = results.result_row(payload, self.manifest, lambda model, effort: model,
                                 'https://example.test/result.json', first_party=True)
        row.update(self_reported=False, verification='run_by_us')
        expected_score = (row['wins'], row['games'], copy.deepcopy(row['calls']))
        relative = 'website/bench-results/history/run-a/result.json'
        path = self.root / relative
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps(payload))
        pin_path = self.root / 'website/dune-bench/source.json'
        pin = results.load(pin_path)
        pin['historical_results'] = {relative: results.digest(path.read_bytes())}
        pin_path.write_text(json.dumps(pin))
        data = results.enrich(dict(models=[row]), self.root, lambda model, effort: model)
        model = data['models'][0]
        self.assertTrue(model['self_reported'])
        self.assertEqual(model['verification'], 'self_reported')
        self.assertEqual((model['wins'], model['games'], model['calls']), expected_score)

    def test_approved_post_release_core_run_is_not_folded_into_legacy_models(self):
        payload = self.payload()
        relative = 'website/bench-results/history/run-a/result.json'
        path = self.root / relative
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps(payload))
        pin_path = self.root / 'website/dune-bench/source.json'
        pin = results.load(pin_path)
        pin['historical_results'] = {relative: results.digest(path.read_bytes())}
        pin_path.write_text(json.dumps(pin))
        data = self.enrich()
        self.assertEqual(data['models'], [])
        row = data['public_suite']['groups'][0]['models'][0]
        self.assertFalse(row['self_reported'])
        self.assertEqual(row['verification'], 'run_by_us')
        self.assertEqual(row['games'], len(self.definitions))

    def test_credential_environment_variable_names_are_not_secret_values(self):
        payload = self.payload()
        configuration = payload['harness']['configuration']
        configuration['api_key_env'] = 'MINIMAX_API_KEY'
        payload['harness']['configuration_sha256'] = results.digest(
            json.dumps(configuration, sort_keys=True, separators=(',', ':')).encode())
        self.submit(payload)
        row = self.enrich()['public_suite']['groups'][0]['models'][0]
        self.assertTrue(row['self_reported'])
        self.assertEqual(row['games'], len(self.definitions))

    def test_human_and_observer_routes_are_never_pooled(self):
        self.submit(self.payload())
        human = self.payload('run-human')
        human['run_before_release'] = True
        human['harness']['seat_route'] = 'human'
        human['harness']['version'] = '5311'
        human['integrity']['seat_route'] = 'human'
        self.submit(human)
        groups = self.enrich()['public_suite']['groups']
        self.assertEqual({group['seat_route'] for group in groups}, {'human', 'observer'})
        self.assertTrue(all(len(group['models']) == 1 for group in groups))

    def test_integrity_from_another_seat_route_is_rejected(self):
        payload = self.payload()
        payload['integrity']['seat_route'] = 'human'
        with self.assertRaises((ValueError, ValidationError)):
            self.validate(payload)

    def test_edited_billing_requires_a_new_configuration_digest(self):
        payload = self.payload()
        payload['harness']['configuration']['billing'] = 'subscription'
        with self.assertRaisesRegex(ValueError, 'configuration digest'):
            self.validate(payload)

    def test_new_run_requires_native_integrity_match(self):
        payload = self.payload()
        payload['integrity']['verified'] = False
        with self.assertRaisesRegex(ValueError, 'ordinary-native'):
            self.validate(payload)

    def test_new_run_requires_actual_build_identity(self):
        payload = self.payload()
        payload['game']['source_sha'] = None
        with self.assertRaises((ValueError, ValidationError)):
            self.validate(payload)


    def test_reference_win_count_cannot_be_hand_edited(self):
        path = self.root / 'website/dune-bench/source.json'
        pin = json.loads(path.read_text())
        pin['quantbot']['tiers']['core']['wins'] += 1
        path.write_text(json.dumps(pin))
        with self.assertRaisesRegex(ValueError, 'reference totals'):
            results.load_suite(self.root)


    def test_hand_edited_planning_calls_are_rejected(self):
        path = self.root / 'website/dune-bench/source.json'
        pin = json.loads(path.read_text())
        pin['tiers']['standard']['estimated_calls'][1] += 1
        path.write_text(json.dumps(pin))
        with self.assertRaisesRegex(ValueError, 'planning estimates'):
            results.load_suite(self.root)


class MoneyTests(unittest.TestCase):
    def cell(self, cost):
        return dict(outcome='won', control=dict(outcome='lost'),
                    attempts=[dict(classification='resolved', model_calls=1, cost_usd=cost)])

    def test_totals_use_decimal_receipt_amounts(self):
        cells = [self.cell(cost) for cost in (0.1, 0.2, 0.3)]
        self.assertEqual(results.summary(cells, [], 3, 'core')['cost_usd'], 0.6)

    def test_censored_provider_spend_does_not_resolve_a_cell(self):
        pending = dict(attempts=[dict(index=1, classification='infrastructure_failure',
                                      outcome=None, model_calls=1, cost_usd=0.2,
                                      reason='HTTP 402 balance exhaustion')])
        self.assertIsNone(results.validate_attempts(pending['attempts']))
        summary = results.summary([self.cell(0.1)], [pending], 2, 'core')
        self.assertEqual(summary['cost_usd'], 0.3)
        self.assertEqual((summary['resolved'], summary['wins'], summary['losses'],
                          summary['reply_failures'], summary['infrastructure_attempts']), (1, 1, 0, 0, 1))
        self.assertFalse(summary['ranked'])

    def test_missing_charge_is_not_treated_as_zero(self):
        self.assertIsNone(results.summary([self.cell(0.1), self.cell(None)], [], 2, 'core')['cost_usd'])


if __name__ == '__main__':
    unittest.main()
