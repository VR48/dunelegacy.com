import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location('bench', Path(__file__).parents[1] / 'build-dune-bench.py')
bench = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(bench)


class BenchTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.started = 0

    def game(self, name, model='claude-sonnet-5-5', outcome='won', seconds=600,
             house=0, seed=42, difficulty='hard', swapped=False, effort='low', **extra):
        folder = self.root / name
        folder.mkdir(parents=True)
        self.started += 1
        with (self.root / 'events.jsonl').open('a') as events:
            events.write(json.dumps(dict(time=self.started, command=['--results', str(folder)])) + '\n')
        run = dict(model=model, engine='claude', preset='builder', map=bench.MAP,
                   partner_difficulty=difficulty, enemy_difficulty=difficulty,
                   seed=seed, house=house, swap_starts=swapped, learning='off', effort=effort)
        score = dict(game_id=name, run=run, house=house, done=True,
                     execution_status='completed', outcome=outcome, seconds=seconds,
                     scorecard=dict(agent_calls=12))
        score.update(extra)
        (folder / 'score.json').write_text(json.dumps(score))
        return folder, score

    def snapshot(self):
        return json.loads(bench.build(self.root))

    def row(self, data, model, effort='low'):
        return next(row for row in data['models'] if (row['model'], row['effort']) == (model, effort))

    def test_interrupted_game_never_becomes_a_loss_or_a_call_sample(self):
        self.game('claude-ladders/ladder-hard-42', outcome='won')
        folder, _ = self.game('claude-ladders/ladder-brutal-42', difficulty='brutal',
                              done=False, execution_status='failed', outcome='ended')
        (folder / 'failure.json').write_text(json.dumps(dict(message='rate limit')))
        data = self.snapshot()
        row = self.row(data, 'claude-sonnet-5-5')
        self.assertEqual((row['games'], row['wins'], row['losses']), (1, 1, 0))
        self.assertEqual(row['calls'], dict(median=12, n=1))
        self.assertEqual(data['excluded']['interrupted'], 1)

    def test_win_rate_then_median_winning_time_not_loss_duration(self):
        for model, group, seconds in [('claude-sonnet-5-5', 'claude-ladders', 500),
                                      ('openai-codex/gpt-6.1-sol', 'ladder-balanced', 400)]:
            for difficulty in ('hard', 'brutal'):
                for house, seed in ((0, 42), (1, 43)):
                    for swapped in (False, True):
                        final = difficulty == 'brutal' and house == 1 and swapped
                        outcome = ('time_limit' if model.startswith('openai') else 'lost') if final else 'won'
                        self.game(f'{group}/ladder-{model.split("/")[-1]}-{difficulty}-{house}-{swapped}',
                                  model=model, seconds=5 if final else seconds, outcome=outcome,
                                  difficulty=difficulty, house=house, seed=seed, swapped=swapped)
        data = self.snapshot()
        self.assertEqual(data['models'][0]['name'], 'GPT-6.1 Sol (low)')
        sonnet = self.row(data, 'claude-sonnet-5-5')
        self.assertEqual(sonnet['win_seconds'], dict(median=500, n=7))
        self.assertEqual(sonnet['win_rate'], 7/8)
        self.assertEqual(data['models'][0]['brutal']['time_limits'], 1)

    def test_house_mismatch_smoke_and_other_settings_do_not_inflate_ladder(self):
        self.game('controls/ladder-hard-42', model='unused')[1]
        folder = self.root / 'controls/ladder-hard-42'
        score = json.loads((folder / 'score.json').read_text())
        score['run']['preset'] = 'none'
        (folder / 'score.json').write_text(json.dumps(score))
        _, other = self.game('controls/ladder-hard-43', model='unused', seed=43)
        other['run']['preset'] = 'none'
        (self.root / 'controls/ladder-hard-43/score.json').write_text(json.dumps(other))
        self.game('claude-ladders/smoke-hard-42')
        folder, score = self.game('expanded-ladders/ladder-hard-42')
        score['run']['map'] = 'another-map'
        (folder / 'score.json').write_text(json.dumps(score))
        data = self.snapshot()
        self.assertEqual(data['yardstick']['games'], 1)
        self.assertEqual(data['yardstick']['calls'], dict(median=0, n=1))
        self.assertFalse(any(row['model'] == 'claude-sonnet-5-5' for row in data['models']))

    def test_api_charges_are_joined_by_game_not_subscription_list_prices(self):
        folder, score = self.game('minimax/ladder-hard-42', model='MiniMax-M4')
        account = dict(spent_nusd=123000000, models={'MiniMax-M4': 12})
        (self.root / 'minimax/spend.json').write_text(json.dumps(dict(games={score['game_id']: account})))
        self.game('claude-ladders/ladder-sonnet-hard')
        data = self.snapshot()
        self.assertEqual(self.row(data, 'MiniMax-M4')['cost_usd'], dict(median=.123, n=1))
        self.assertEqual(self.row(data, 'claude-sonnet-5-5')['billing'], 'subscription')
        self.assertEqual(self.row(data, 'claude-sonnet-5-5')['cost_usd']['n'], 0)

    def test_first_completed_result_cannot_be_replaced_by_a_winning_replay(self):
        self.game('claude-ladders/ladder-z-first', outcome='lost')
        self.game('claude-ladders/ladder-a-replay', seconds=1)
        data = self.snapshot()
        row = self.row(data, 'claude-sonnet-5-5')
        self.assertEqual((row['games'], row['wins'], row['losses']), (1, 0, 1))
        self.assertEqual(row['win_seconds']['n'], 0)
        self.assertEqual(len(data['replays']), 1)

    def test_provider_identity_mismatch_is_not_silently_relabeled(self):
        folder, score = self.game('claude-ladders/ladder-one')
        score['run']['reported_model'] = 'claude-haiku-5-5'
        (folder / 'score.json').write_text(json.dumps(score))
        with self.assertRaisesRegex(ValueError, 'identity mismatch'):
            self.snapshot()

    def test_public_export_has_no_source_paths_or_provider_envelopes(self):
        folder, score = self.game('claude-ladders/ladder-one')
        score['run']['private_path'] = '/Users/private/key'
        score['secret'] = 'not-for-export'
        (folder / 'score.json').write_text(json.dumps(score))
        text = bench.build(self.root)
        self.assertNotIn('/Users/', text)
        self.assertNotIn('not-for-export', text)
        self.assertEqual(self.row(json.loads(text), 'claude-sonnet-5-5')['games'], 1)

    def test_two_invalid_replies_count_as_reply_failure_not_a_battle_loss(self):
        self.game('claude-ladders/ladder-win')
        folder, _ = self.game('claude-ladders/ladder-format', difficulty='brutal',
                              execution_status='failed', outcome='ended', seconds=513.04)
        failure = dict(type='DecisionFormatError', attempts=[
            dict(error='game_id or turn_id does not match this paused state'),
            dict(error='standing plan permits at most ten next items per producer')])
        (folder / 'failure.json').write_text(json.dumps(failure))
        data = self.snapshot()
        row = self.row(data, 'claude-sonnet-5-5')
        self.assertEqual((row['games'], row['wins'], row['losses']), (1, 1, 0))
        self.assertEqual((row['reply_failures'], row['reliability_attempts']), (1, 2))
        self.assertIsNone(row['rank'])
        self.assertEqual(row['resolved_cells'], 2)
        self.assertEqual(row['calls']['n'], 1)
        self.assertEqual(data['excluded']['interrupted'], 0)
        self.assertEqual(data['unscored_attempts'][0]['reason'], 'reply_failure')

    def test_budget_stop_during_correction_is_not_a_model_reply_failure(self):
        folder, _ = self.game('minimax/ladder-budget', model='MiniMax-M3',
                              execution_status='failed', outcome='ended')
        failure = dict(type='BudgetStopped', attempts=[
            dict(error='wrong game_id'), dict(error='MiniMax shared USD limit exceeded')])
        (folder / 'failure.json').write_text(json.dumps(failure))
        data = self.snapshot()
        row = self.row(data, 'MiniMax-M3')
        self.assertEqual((row['games'], row['losses'], row['reply_failures']), (0, 0, 0))
        self.assertEqual(data['excluded']['interrupted'], 1)

    def test_completed_retry_cannot_replace_a_reply_failure_or_its_statistics(self):
        folder, _ = self.game('minimax/ladder-format', model='MiniMax-M3',
                              execution_status='failed', outcome='ended')
        (folder / 'failure.json').write_text(json.dumps(dict(type='DecisionFormatError',
            attempts=[dict(error='wrong turn_id'), dict(error='over-long plan')])))
        self.game('uncapped/mini/uncapped-MiniMax-M3-primary', model='MiniMax-M3')
        data = self.snapshot()
        row = self.row(data, 'MiniMax-M3')
        self.assertEqual((row['games'], row['wins'], row['coverage']), (0, 0, 0))
        self.assertEqual((row['reply_failures'], row['reliability_attempts']), (1, 1))
        self.assertEqual((row['calls']['n'], row['win_seconds']['n'], row['cost_usd']['n']), (0, 0, 0))
        self.assertEqual(len(data['replays']), 1)
        self.assertEqual((row['resolved_cells'], row['cells_remaining'], row['ladder_wins']), (1, 7, 0))
        self.assertIsNone(row['rank'])

    def test_new_aws_primary_game_fills_the_ladder_not_the_repeat_checks(self):
        self.game('aws/uncapped-MiniMax-M3-primary', model='MiniMax-M3')
        data = json.loads(bench.build(self.root, self.root / 'aws'))
        self.assertEqual(self.row(data, 'MiniMax-M3')['games'], 1)
        self.assertEqual(data['replications'], [])

    def anti_rush_pair(self):
        skirmish = bench.MAP.replace('base=medium', 'base=fortress')
        path = self.root / 'anti-rush/manifest.json'
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps([dict(id='fortress-army0', skirmish=skirmish)]))
        for name, preset, outcome in [
                ('expanded-ladders/claude-sonnet-5-5/anti-rush/fortress-hard42', 'builder', 'lost'),
                ('anti-rush/controls/fortress-hard42', 'none', 'won')]:
            folder, score = self.game(name, outcome=outcome)
            score['run'].update(map=skirmish, minutes=45, preset=preset, mod='vanilla',
                                fog=False, build_sha='same-native-build')
            (folder / 'score.json').write_text(json.dumps(score))
        return skirmish

    def test_harder_starts_counts_the_same_matched_games_in_both_arms(self):
        self.anti_rush_pair()
        summary = self.snapshot()['harder_starts']
        model = summary['models'][0]
        self.assertEqual((model['wins'], model['games']), (0, 1))
        self.assertEqual((summary['yardstick']['wins'], summary['yardstick']['games']), (1, 1))
        self.assertEqual(model['matched_yardstick']['wins'], 1)
        self.assertIsNone(model['rank'])
        self.assertEqual(model['cells']['fortress-army0']['cells_remaining'], 7)

    def test_missing_control_rejects_unmatched_counts(self):
        skirmish = self.anti_rush_pair()
        folder, score = self.game('expanded-ladders/claude-sonnet-5-5/anti-rush/fortress-hard43',
                                  house=1, seed=43)
        score['run'].update(map=skirmish, minutes=45, mod='vanilla', fog=False,
                            build_sha='same-native-build')
        (folder / 'score.json').write_text(json.dumps(score))
        with self.assertRaisesRegex(ValueError, 'missing matched control'):
            self.snapshot()

    def test_active_uncapped_game_is_unfinished_before_its_command_receipt_exists(self):
        folder = self.root / 'uncapped/mini/uncapped-MiniMax-M3-primary7301-brutal-42-harkonnen-swapped'
        folder.mkdir(parents=True)
        event = dict(kind='UNCAPPED_STARTED', host='mini', job=dict(
            model='MiniMax-M3', family='ladder', setup=dict(id='primary7301', skirmish=bench.MAP),
            difficulty='brutal', seed=42, house='harkonnen', swap=True))
        (self.root / 'uncapped/events.jsonl').write_text(json.dumps(event) + '\n')
        data = self.snapshot()
        row = self.row(data, 'MiniMax-M3')
        self.assertEqual((row['games'], row['reliability_attempts']), (0, 0))
        self.assertEqual(row['excluded']['unfinished'], 1)
        self.assertEqual(data['excluded']['unfinished'], 1)

    def test_partial_perfect_record_cannot_rank_above_a_complete_ladder(self):
        for difficulty in ('hard', 'brutal'):
            for house, seed in ((0, 42), (1, 43)):
                for swapped in (False, True):
                    self.game(f'claude-ladders/ladder-full-{difficulty}-{house}-{swapped}',
                              difficulty=difficulty, house=house, seed=seed, swapped=swapped)
        self.game('minimax/ladder-partial', model='MiniMax-M3', seconds=1)
        data = self.snapshot()
        self.assertEqual(data['models'][0]['name'], 'Claude Sonnet 5.5 (low)')
        self.assertEqual(data['models'][0]['rank'], 1)
        partial = self.row(data, 'MiniMax-M3')
        self.assertIsNone(partial['rank'])
        self.assertEqual(partial['cells_remaining'], 7)

    def test_reply_failure_fills_a_cell_but_costs_one_of_eight(self):
        for difficulty in ('hard', 'brutal'):
            for house, seed in ((0, 42), (1, 43)):
                for swapped in (False, True):
                    failed = difficulty == 'brutal' and house == 1 and swapped
                    folder, _ = self.game(f'claude-ladders/ladder-{difficulty}-{house}-{swapped}',
                        difficulty=difficulty, house=house, seed=seed, swapped=swapped,
                        outcome='ended' if failed else 'won',
                        execution_status='failed' if failed else 'completed')
                    if failed:
                        (folder / 'failure.json').write_text(json.dumps(dict(type='DecisionFormatError',
                            attempts=[dict(error='wrong id'), dict(error='over-long plan')])))
        row = self.row(self.snapshot(), 'claude-sonnet-5-5')
        self.assertEqual((row['rank'], row['games'], row['reply_failures']), (1, 7, 1))
        self.assertEqual((row['resolved_cells'], row['cells_remaining'], row['ladder_wins']), (8, 0, 7))
        self.assertEqual(row['win_rate'], 7/8)

    def test_new_models_are_discovered_without_a_registry(self):
        models = [
            ('claude-opus-5-5', 'Claude Opus 5.5 (low)'),
            ('claude-fable-5-2', 'Claude Fable 5.2 (low)'),
            ('openai-codex/gpt-6.1-terra', 'GPT-6.1 Terra (low)'),
            ('openai-codex/gpt-6-astra', 'GPT-6 Astra (low)'),
            ('openai-codex/gpt-6-luna', 'GPT-6 Luna (low)'),
        ]
        for index, (model, _) in enumerate(models):
            self.game(f'new-campaign/ladder-{index}', model=model)
        data = self.snapshot()
        self.assertEqual({row['name'] for row in data['models']}, {name for _, name in models})

    def test_effort_variants_never_share_completed_cells(self):
        self.game('claude-ladders/ladder-low', effort='low', outcome='won')
        self.game('claude-ladders/ladder-high', effort='high', outcome='lost')
        data = self.snapshot()
        self.assertEqual((self.row(data, 'claude-sonnet-5-5', 'low')['wins'],
                          self.row(data, 'claude-sonnet-5-5', 'high')['wins']), (1, 0))
        self.assertTrue(all(row['cells_remaining'] == 7 and row['rank'] is None for row in data['models']))

    def test_harder_starts_discovers_models_and_effort_without_duplicating_controls(self):
        skirmish = self.anti_rush_pair()
        for effort in ('low', 'high'):
            folder, score = self.game(f'new-campaign/anti-rush/fortress-{effort}',
                                      model='MiniMax-M4', effort=effort)
            score['run'].update(map=skirmish, minutes=45, mod='vanilla',
                                fog=False, build_sha='another-platform-build')
            (folder / 'score.json').write_text(json.dumps(score))
        data = self.snapshot()['harder_starts']
        self.assertEqual({row['name'] for row in data['models']},
                         {'Claude Sonnet 5.5 (low)', 'MiniMax M4 (low)', 'MiniMax M4 (high)'})
        self.assertEqual(data['yardstick']['games'], 1)
        self.assertEqual(len(data['pairs']), 3)
        self.assertTrue(all(row['games'] == 1 and row['cells_remaining'] == 7 for row in data['models']))

    def test_empty_reply_resolves_the_cell_and_discards_a_later_win(self):
        folder, _ = self.game('minimax/ladder-z-empty', model='MiniMax-M3.1-Flash',
                              execution_status='failed', outcome='ended')
        (folder / 'failure.json').write_text(json.dumps(dict(
            type='RuntimeError', message='MiniMax returned no completion text',
            attempts=[dict(error='MiniMax returned no completion text')])))
        self.game('minimax/ladder-a-winning-replay', model='MiniMax-M3.1-Flash')
        row = self.row(self.snapshot(), 'MiniMax-M3.1-Flash')
        self.assertEqual((row['games'], row['wins'], row['reply_failures'], row['resolved_cells']), (0, 0, 1, 1))
        self.assertEqual((row['hard']['wins'], row['hard']['resolved_cells']), (0, 1))

    def test_reply_failure_after_a_completed_win_cannot_replace_it(self):
        self.game('claude-ladders/ladder-z-first')
        folder, _ = self.game('claude-ladders/ladder-a-later-failure',
                              execution_status='failed', outcome='ended')
        (folder / 'failure.json').write_text(json.dumps(dict(type='DecisionFormatError',
            attempts=[dict(error='wrong id'), dict(error='invalid plan')])))
        data = self.snapshot()
        row = self.row(data, 'claude-sonnet-5-5')
        self.assertEqual((row['wins'], row['reply_failures'], row['resolved_cells']), (1, 0, 1))
        self.assertEqual(len(data['replays']), 1)

    def test_infrastructure_interruptions_allow_a_later_completed_attempt(self):
        for index, (kind, message) in enumerate([
                ('ValueError', 'standing plan permits at most ten next items per producer'),
                ('RuntimeError', 'MiniMax HTTP 529: overloaded_error (0)'),
                ('BudgetStopped', 'MiniMax shared USD limit exceeded')]):
            model = f'test-model-{index}'
            folder, _ = self.game(f'new-campaign/ladder-z-{index}', model=model,
                                  execution_status='failed', outcome='ended', seconds=0)
            (folder / 'failure.json').write_text(json.dumps(dict(type=kind, message=message, attempts=[])))
            self.game(f'new-campaign/ladder-a-{index}', model=model)
        data = self.snapshot()
        self.assertEqual(len(data['replays']), 0)
        for model in (f'test-model-{index}' for index in range(3)):
            row = self.row(data, model)
            self.assertEqual((row['games'], row['wins'], row['reply_failures']), (1, 1, 0))
            self.assertEqual(row['excluded']['interrupted'], 1)

    def test_preserve_standard_keeps_its_records_and_evidence_unchanged(self):
        self.game('claude-ladders/ladder-first')
        original = self.snapshot()
        self.game('new-campaign/ladder-opus', model='claude-opus-5-5')
        updated = json.loads(bench.build(self.root, standard_snapshot=original))
        for key in ('models', 'yardstick', 'games', 'unscored_attempts', 'replays', 'excluded'):
            self.assertEqual(updated[key], original[key])
        self.assertEqual(updated['standard_generated_at'], original['generated_at'])

    def test_harder_starts_never_pools_old_and_cadence_v2_attempts(self):
        config = self.anti_rush_pair()
        for revision, name, outcome in [
                ('legacy', 'expanded-ladders/MiniMax-M4/anti-rush/old', 'won'),
                ('cadence-v2', 'throughput-v2/mini/m4-new', 'lost')]:
            folder, score = self.game(name, model='MiniMax-M4', outcome=outcome)
            score['run'].update(map=config, minutes=45, mod='vanilla', fog=False,
                                harness_revision=revision)
            (folder / 'score.json').write_text(json.dumps(score))
            if revision == 'cadence-v2':
                case = dict(model='MiniMax-M4', effort='low', house='harkonnen', seed=42,
                            swap=False, difficulty='hard',
                            setup=dict(id='fortress-army0', skirmish=config, minutes=45))
                (folder / 'harness-revision.json').write_text(json.dumps(dict(revision=revision, case=case)))
        rows = self.snapshot()['harder_starts']['models']
        model = next(row for row in rows if row['model'] == 'MiniMax-M4')
        self.assertEqual((model['wins'], model['games'], model['harness_revision']), (0, 1, 'cadence-v2'))
        self.assertEqual(model['matched_yardstick']['games'], 1)
        self.assertIsNone(model['rank'])

    def test_authored_map_fixed_house_cells_match_controls_without_leaking_paths(self):
        setup = dict(id='Authored test', custom_map='/private/native/Authored test.ini',
                     minutes=30, named=True)
        manifest = self.root / 'map-sweep/manifest.json'
        manifest.parent.mkdir()
        manifest.write_text(json.dumps([setup]))
        for name, preset in [('throughput-v2/mini/map-game', 'builder'),
                             ('map-sweep/controls/fixed-house', 'none')]:
            folder, score = self.game(name, house=1, seed=42)
            score['run'].update(map='Authored test.ini', minutes=30, preset=preset,
                                mod='vanilla', fog=False)
            (folder / 'score.json').write_text(json.dumps(score))
            if preset == 'builder':
                case = dict(model='claude-sonnet-5-5', effort='low', house='atreides',
                            seed=42, swap=False, difficulty='hard', setup=setup)
                (folder / 'harness-revision.json').write_text(json.dumps(dict(revision='cadence-v2', case=case)))
        text = bench.build(self.root)
        result = json.loads(text)['other_maps']['models'][0]
        self.assertEqual((result['wins'], result['resolved_cells'], result['planned_cells']), (1, 1, 4))
        self.assertEqual(result['cells']['Authored test']['matched_yardstick']['games'], 1)
        self.assertNotIn('/private/native', text)
        self.assertIsNone(result['rank'])

    def test_add_new_standard_rows_keeps_existing_evidence_and_recomputes_ranks(self):
        for difficulty in ('hard', 'brutal'):
            for house, seed in ((0, 42), (1, 43)):
                for swapped in (False, True):
                    self.game(f'claude-ladders/ladder-old-{difficulty}-{house}-{swapped}',
                              difficulty=difficulty, house=house, seed=seed, swapped=swapped, seconds=900)
        original = self.snapshot()
        for difficulty in ('hard', 'brutal'):
            for house, seed in ((0, 42), (1, 43)):
                for swapped in (False, True):
                    self.game(f'new-campaign/ladder-new-{difficulty}-{house}-{swapped}',
                              model='claude-opus-5-5', difficulty=difficulty, house=house,
                              seed=seed, swapped=swapped, seconds=300)
        updated = json.loads(bench.build(self.root, existing_snapshot=original))
        old = self.row(updated, 'claude-sonnet-5-5')
        self.assertEqual(old['rank'], 2)
        self.assertEqual({key: value for key, value in old.items() if key != 'rank'},
                         {key: value for key, value in original['models'][0].items() if key != 'rank'})
        self.assertEqual(updated['games'][:8], original['games'])
        self.assertEqual(self.row(updated, 'claude-opus-5-5')['rank'], 1)

    def test_withdrawn_setup_is_invalid_provenance_not_a_loss_or_denominator(self):
        setups = [dict(id='valid', skirmish=bench.MAP.replace('7301', '7302'), minutes=30),
                  dict(id='invalid-three-sided', skirmish=bench.MAP.replace('7301', '7303'), minutes=30, named=True)]
        directory = self.root / 'map-sweep'
        directory.mkdir()
        (directory / 'manifest.json').write_text(json.dumps(setups))
        (self.root / 'withdrawn-setups.json').write_text(json.dumps(
            dict(setup_ids=['invalid-three-sided'], reason='Two allied opponents')))
        attempts = []
        for index, setup in enumerate(setups):
            for preset in ('builder', 'none'):
                folder, score = self.game(f'map-sweep/controls/{index}' if preset == 'none' else f'cases/{index}',
                                          outcome='won' if index == 0 else 'lost')
                score['run'].update(map=setup['skirmish'], preset=preset, minutes=30, mod='vanilla', fog=False)
                (folder / 'score.json').write_text(json.dumps(score))
                if preset == 'builder':
                    attempts.append((folder, score, score['run']))
        result = bench.other_maps(self.root, attempts, {})
        row = result['models'][0]
        self.assertEqual((row['wins'], row['losses'], row['resolved_cells'], row['planned_cells']), (1, 0, 1, 8))
        invalid = result['invalid_setups'][0]
        self.assertEqual({game['status'] for game in invalid['games']}, {'INVALID_SETUP'})
        self.assertEqual({game['model'] for game in invalid['games']}, {'claude-sonnet-5-5', 'quantbot'})
        self.assertNotIn('invalid-three-sided', row['cells'])

    def test_targeted_harder_refresh_keeps_the_other_harness_cohort(self):
        config = self.anti_rush_pair()
        previous = self.snapshot()['harder_starts']
        for model, name in [('claude-sonnet-5-5', 'new-sonnet'),
                            ('openai-codex/gpt-6.1-sol', 'new-sol')]:
            folder, score = self.game(f'expanded-ladders/anti-rush/{name}', model=model)
            score['run'].update(map=config, minutes=45, mod='vanilla', fog=False,
                                harness_revision='cadence-v2')
            (folder / 'score.json').write_text(json.dumps(score))
        current = self.snapshot()['harder_starts']
        merged = bench.refresh_harder_models(previous, current, ['openai-codex/gpt-6.1-sol'])
        old_sonnet = previous['models'][0]
        sonnet = next(row for row in merged['models'] if row['model'] == 'claude-sonnet-5-5')
        self.assertEqual(sonnet, old_sonnet)
        sol = next(row for row in merged['models'] if row['model'] == 'openai-codex/gpt-6.1-sol')
        self.assertEqual((sol['wins'], sol['games'], sol['harness_revision']), (1, 1, 'cadence-v2'))
        self.assertFalse(any(game['game_id'].endswith('new-sonnet') for game in merged['games']))

    def test_targeted_core_refresh_resolves_failures_without_changing_other_rows(self):
        held = []
        target = []
        for difficulty in ('hard', 'brutal'):
            for house, seed in ((0, 42), (1, 43)):
                for swapped in (False, True):
                    suffix = f'{difficulty}-{house}-{swapped}'
                    held.append(self.game(f'claude-ladders/ladder-held-{suffix}', seconds=900,
                                          difficulty=difficulty, house=house, seed=seed, swapped=swapped))
                    first = not target
                    target.append(self.game(f'minimax/ladder-target-{suffix}', model='MiniMax-M3',
                                            difficulty=difficulty, house=house, seed=seed, swapped=swapped,
                                            done=first, execution_status='completed' if first else 'running',
                                            outcome='won' if first else 'ended'))
        original = self.snapshot()
        for folder, score in held:
            score['seconds'] = 100
            (folder / 'score.json').write_text(json.dumps(score))
        for index, (folder, score) in enumerate(target[1:], 1):
            won = index == 1
            score.update(done=won, execution_status='completed' if won else 'failed',
                         outcome='won' if won else 'ended')
            (folder / 'score.json').write_text(json.dumps(score))
            if not won:
                (folder / 'failure.json').write_text(json.dumps(dict(
                    type='DecisionFormatError', attempts=[dict(error='bad'), dict(error='still bad')])))
        updated = json.loads(bench.build(self.root, existing_snapshot=original,
                                        refresh_rows=[('MiniMax-M3', 'low')]))
        row = self.row(updated, 'MiniMax-M3')
        self.assertEqual((row['rank'], row['wins'], row['games'], row['reply_failures'],
                          row['resolved_cells'], row['cells_remaining']), (2, 2, 2, 6, 8, 0))
        self.assertEqual(updated['excluded']['unfinished'], 0)
        self.assertEqual(updated['excluded']['reply_failures'], 6)
        self.assertEqual(self.row(updated, 'claude-sonnet-5-5'), self.row(original, 'claude-sonnet-5-5'))
        self.assertEqual(len([game for game in updated['games'] if game['model'] == 'MiniMax-M3']), 2)

    def test_analyst_brief_treatment_cannot_fill_a_ranked_ladder(self):
        for difficulty in ('hard', 'brutal'):
            for house, seed in ((0, 42), (1, 43)):
                for swapped in (False, True):
                    folder, _ = self.game(f'throughput-v2/mini/study-{difficulty}-{house}-{swapped}',
                                          difficulty=difficulty, house=house, seed=seed, swapped=swapped,
                                          effort='high')
                    case = dict(model='claude-sonnet-5-5', effort='high', family='analyst-brief',
                                setup=dict(id='primary7301', skirmish=bench.MAP, minutes=30),
                                difficulty=difficulty, house=house, seed=seed, swap=swapped)
                    (folder / 'harness-revision.json').write_text(json.dumps(
                        dict(revision='old5311', case=case)))
        self.assertEqual(self.snapshot()['models'], [])


if __name__ == '__main__':
    unittest.main()
