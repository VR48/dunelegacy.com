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
                         *(f'bench-results/suites/{version}.json' for version in pin.get('suites', [pin['suite_version']])),
                         'bench-results/schemas/suite.schema.json', 'bench-results/schemas/result.schema.json',
                         'bench-results/inventory-final.json', 'metaserver/dune-bench-suites.json',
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

    def tier(self, name='core'):
        return next(group for group in self.enrich()['public_suite']['groups'] if group['tier'] == name)

    def test_same_model_different_harnesses_remain_separate_and_self_reported(self):
        self.submit(self.payload())
        self.submit(self.payload('run-b', 'harness-b'))
        group = self.tier()
        rows = group['models']
        self.assertEqual({row['harness']['name'] for row in rows}, {'harness-a', 'harness-b'})
        self.assertTrue(all(row['self_reported'] and row['verification'] == 'self_reported' for row in rows))
        self.assertEqual([row['games'] for row in rows], [len(self.definitions)] * 2)
        self.assertEqual(group['yardstick']['games'], len(self.definitions))

    def test_incomplete_perfect_record_is_not_ranked(self):
        payload = self.payload()
        payload['pending_cells'] = [cell['cell_id'] for cell in payload['cells'][1:]]
        payload['cells'] = payload['cells'][:1]
        payload['status'] = 'partial'
        payload['summary'].update(resolved=1, wins=1, model_calls=1, cost_usd=0.01,
                                  win_rate=None, control_total=1, control_win_rate=None, ranked=False)
        self.submit(payload)
        row = self.tier()['models'][0]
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

    def test_a_repeated_run_does_not_replace_counted_cells(self):
        self.submit(self.payload())
        other = self.payload('run-b')
        other['created_at'] = '2026-12-05T00:00:00Z'
        other['game']['binary_sha256'] = 'e' * 64
        for cell in other['cells']:
            cell['outcome'] = cell['attempts'][0]['outcome'] = 'lost'
        other['summary'].update(wins=0, losses=len(other['cells']), win_rate=0)
        self.submit(other)
        rows = self.tier()['models']
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['wins'], len(self.definitions))
        self.assertEqual([run['run_id'] for run in rows[0]['runs']], ['run-a'])

    def gap_fill(self, payload, run, cells, kept):
        payload['filled_elsewhere'] = [dict(cell_id=cell['cell_id'], run_id=run, outcome=cell['outcome']) for cell in kept]
        payload['cells'] = cells
        payload['harness']['game_order'] = [cell['cell_id'] for cell in cells]
        payload['summary'].update(resolved=len(cells), total=len(cells), wins=len(cells), model_calls=len(cells),
                                  cost_usd=results.money(0.01 for _ in cells), win_rate=None,
                                  control_total=len(cells), control_win_rate=None, ranked=False)
        return payload

    def test_gap_fill_runs_complete_a_ledger(self):
        first = self.payload()
        half = len(first['cells']) // 2
        first['pending_cells'] = [cell['cell_id'] for cell in first['cells'][half:]]
        first['cells'] = first['cells'][:half]
        first['status'] = 'partial'
        first['summary'].update(resolved=half, wins=half, model_calls=half, cost_usd=results.money(0.01 for _ in range(half)),
                                win_rate=None, control_total=half, control_win_rate=None, ranked=False)
        self.submit(first)
        second = self.payload('run-b')
        second['created_at'] = '2026-12-05T00:00:00Z'
        self.gap_fill(second, 'run-a', second['cells'][half:], second['cells'][:half])
        self.validate(second)
        self.submit(second)
        row = self.tier()['models'][0]
        self.assertEqual(row['resolved_cells'], len(self.definitions))
        self.assertEqual(row['rank'], 1)
        self.assertEqual(sorted(run['cells'] for run in row['runs']), sorted([half, len(self.definitions) - half]))
        self.assertEqual(sum(item['cells'] for item in row['maps']), len(self.definitions))

    def test_an_older_suite_run_and_a_gap_fill_complete_a_newer_tier(self):
        older = sorted((version for version in self.pin.get('suites', {}) if version != self.pin['suite_version']),
                       key=results.version_key)
        if not older:
            self.skipTest('Only one suite version is pinned')
        version = older[-1]
        manifest = results.load(self.root / f'bench-results/suites/{version}.json')
        definitions = {cell['id']: results.cell_definition(cell) for cell in manifest['cells']}
        full = [cell for cell in self.manifest['cells'] if 'full' in cell['tiers']]
        carried = {cell['id'] for cell in full if definitions.get(cell['id']) == results.cell_definition(cell)}
        new = [cell for cell in full if cell['id'] not in carried]
        if not new:
            self.skipTest('The newest suite adds no full-tier cells')
        self.definitions = [cell for cell in manifest['cells'] if 'full' in cell['tiers']]
        self.assertEqual({cell['id'] for cell in self.definitions}, carried)
        first = self.payload()
        first.update(tier='full', suite=dict(id=manifest['suite_id'], version=version,
                                             manifest_sha256=self.pin['suites'][version]))
        self.submit(first)
        self.definitions = new
        second = self.payload('run-b')
        second.update(tier='full', created_at='2026-12-05T00:00:00Z')
        self.gap_fill(second, 'run-a', second['cells'], first['cells'])
        self.validate(second)
        self.submit(second)
        row = self.tier('full')['models'][0]
        self.assertEqual(row['resolved_cells'], len(full))
        self.assertEqual(row['rank'], 1)

    def test_every_ranked_tier_is_on_the_board_before_any_model_plays_it(self):
        groups = {group['tier']: group for group in self.enrich()['public_suite']['groups']}
        for tier, definition in self.manifest['tiers'].items():
            if definition['ranked']:
                self.assertEqual(groups[tier]['models'], [])
                self.assertEqual(groups[tier]['yardstick']['planned_cells'], definition['cell_count'])
            else:
                self.assertNotIn(tier, groups)

    def test_gap_fill_run_alone_is_not_ranked(self):
        payload = self.payload()
        self.gap_fill(payload, 'run-elsewhere', payload['cells'][1:], payload['cells'][:1])
        self.validate(payload)
        self.assertFalse(payload['summary']['ranked'])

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
        row = self.tier()['models'][0]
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
        rows = self.tier()['models']
        self.assertEqual(sorted(row['harness']['seat_route'] for row in rows), ['human', 'observer'])
        self.assertEqual([row['rank'] for row in rows if row['harness']['seat_route'] == 'human'], [None])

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


class SurvivalSeriesTests(unittest.TestCase):
    def test_survival_ranking_orders_earlier_win_then_draw_then_longest_loss(self):
        keys = [
            results.survival_rank_key('won', 1, 2100),
            results.survival_rank_key('won', 2, 1800),
            results.survival_rank_key('won', 2, 2400),
            results.survival_rank_key('won', 3, 2000),
            results.survival_rank_key('time_limit', 3, 5400),
            results.survival_rank_key('reply_failure', 1, 5000),
            results.survival_rank_key('lost', 3, 3200),
            results.survival_rank_key('lost', 1, 1200),
        ]
        self.assertEqual(keys, sorted(keys, reverse=True))

    def test_early_stop_on_win_and_reflection_accounting(self):
        tier_def = dict(scoring='survival_series', adaptive_rounds=True, stop_on_win=True, ranked=True)
        tier_cells = [
            dict(id='aaa-r1', series_id='aaa', round=1, total_rounds=3, time_limit_seconds=5400),
            dict(id='aaa-r2', series_id='aaa', round=2, total_rounds=3, time_limit_seconds=5400),
            dict(id='aaa-r3', series_id='aaa', round=3, total_rounds=3, time_limit_seconds=5400),
        ]
        cells = [
            dict(cell_id='aaa-r1', outcome='lost', simulated_seconds=1200,
                 control=dict(outcome='won', simulated_seconds=1900),
                 attempts=[dict(classification='resolved', model_calls=50, cost_usd=0.4)],
                 reflection=dict(status='completed', diagnosis='Ran out of money', memory_sha256='0' * 64,
                                 model_calls=1, reply_failures=0, cost_usd=0.05, evidence=[])),
            dict(cell_id='aaa-r2', outcome='won', simulated_seconds=2600,
                 control=dict(outcome='won', simulated_seconds=1900),
                 attempts=[dict(classification='resolved', model_calls=70, cost_usd=0.6)]),
        ]
        skipped = [dict(cell_id='aaa-r3', series_id='aaa', round=3, won_round=2, won_cell_id='aaa-r2')]
        s = results.summary(cells, [], 3, 'all-against-atreides',
                            tier_definition=tier_def, tier_cells=tier_cells, skipped_after_win=skipped)
        self.assertTrue(s['ranked'])
        self.assertEqual(s['model_calls'], 121)
        self.assertEqual(s['cost_usd'], 1.05)
        self.assertEqual(s['survival']['best_outcome'], 'won')
        self.assertEqual(s['survival']['won_round'], 2)
        self.assertEqual(s['survival']['best_simulated_seconds'], 2600)
        self.assertEqual([r['outcome'] for r in s['survival']['rounds']], ['lost', 'won', 'skipped_after_win'])


if __name__ == '__main__':
    unittest.main()
