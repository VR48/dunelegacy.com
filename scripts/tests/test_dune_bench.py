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

    def game(self, name, model='claude-sonnet-5-5', outcome='won', seconds=600,
             house=0, seed=42, difficulty='hard', swapped=False, **extra):
        folder = self.root / name
        folder.mkdir(parents=True)
        run = dict(model=model, engine='claude', preset='builder', map=bench.MAP,
                   partner_difficulty=difficulty, enemy_difficulty=difficulty,
                   seed=seed, house=house, swap_starts=swapped, learning='off')
        score = dict(game_id=name, run=run, house=house, done=True,
                     execution_status='completed', outcome=outcome, seconds=seconds,
                     scorecard=dict(agent_calls=12))
        score.update(extra)
        (folder / 'score.json').write_text(json.dumps(score))
        return folder, score

    def snapshot(self):
        return json.loads(bench.build(self.root))

    def row(self, data, model):
        return next(row for row in data['models'] if row['model'] == model)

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
        self.game('claude-ladders/ladder-sonnet-hard', seconds=500)
        self.game('claude-ladders/ladder-sonnet-brutal', outcome='lost', seconds=5, difficulty='brutal')
        self.game('ladder-balanced/ladder-sol-hard', model='openai-codex/gpt-6.1-sol', seconds=400)
        self.game('ladder-balanced/ladder-sol-brutal', model='openai-codex/gpt-6.1-sol', outcome='time_limit', difficulty='brutal')
        data = self.snapshot()
        self.assertEqual(data['models'][0]['name'], 'GPT-6.1 Sol')
        sonnet = self.row(data, 'claude-sonnet-5-5')
        self.assertEqual(sonnet['win_seconds'], dict(median=500, n=1))
        self.assertEqual(sonnet['win_rate'], .5)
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
        self.game('expanded-ladders/ladder-hard-42')
        data = self.snapshot()
        self.assertEqual(data['yardstick']['games'], 1)
        self.assertEqual(data['yardstick']['calls'], dict(median=0, n=1))
        self.assertEqual(self.row(data, 'claude-sonnet-5-5')['games'], 0)

    def test_api_charges_are_joined_by_game_not_subscription_list_prices(self):
        folder, score = self.game('minimax/ladder-hard-42', model='MiniMax-M4')
        account = dict(spent_nusd=123000000, models={'MiniMax-M4': 12})
        (self.root / 'minimax/spend.json').write_text(json.dumps(dict(games={score['game_id']: account})))
        self.game('claude-ladders/ladder-sonnet-hard')
        data = self.snapshot()
        self.assertEqual(self.row(data, 'MiniMax-M4')['cost_usd'], dict(median=.123, n=1))
        self.assertEqual(self.row(data, 'claude-sonnet-5-5')['billing'], 'subscription')
        self.assertEqual(self.row(data, 'claude-sonnet-5-5')['cost_usd']['n'], 0)

    def test_different_games_in_one_planned_cell_fail_instead_of_overweighting_it(self):
        self.game('claude-ladders/ladder-one')
        self.game('claude-ladders/ladder-two')
        with self.assertRaisesRegex(ValueError, 'Multiple completed games'):
            self.snapshot()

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
        self.assertEqual(json.loads(text)['models'][0]['games'], 1)


if __name__ == '__main__':
    unittest.main()
