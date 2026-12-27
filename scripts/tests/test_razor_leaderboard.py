"""metaserver/razor_leaderboard.py against a synthetic SQLite database."""
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'metaserver'))

import analytics_store as store  # noqa: E402
import razor_leaderboard as board  # noqa: E402


class RazorLeaderboardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp.name) / 'games.sqlite')
        self.connection = store.open_database(self.database)

    def tearDown(self):
        self.connection.close()
        self.temp.cleanup()

    def win(self, name, mission_map, seconds, version='1.0.899', game_type='campaign', result='winner', extra_players=()):
        self.count = getattr(self, 'count', 0) + 1
        players = [
            {'slot': 0, 'player_name': name, 'house_slot': 0, 'house_id': 0, 'house_name': 'Atreides', 'team': 1,
             'controller': 'human', 'player_class': 'HumanPlayer', 'result': result},
            *extra_players,
            {'slot': 1 + len(extra_players), 'player_name': 'Ordos', 'house_slot': 1, 'house_id': 1,
             'house_name': 'Ordos', 'team': 2, 'controller': 'ai', 'player_class': 'razorNormal',
             'ai_type': 'razor', 'ai_difficulty': 'normal', 'result': 'defeated'},
        ]
        payload = {
            'schema_version': 3, 'client_runtime': 'native', 'game_type': game_type, 'game_version': version,
            'map': {'name': mission_map}, 'mod': {'name': 'Razor'}, 'outcome': 'finished', 'duration_seconds': seconds,
            'players': players}
        for phase in ('start', 'end'):
            store.record(self.connection, {'phase': phase, 'match_id': f'm{self.count}', 'database': self.database,
                                           'payload': payload})

    def rows(self, campaign, house='all'):
        report = board.build_leaderboard(self.database, now=0)
        return [(e['player'], e['house'], e['mission'], e['duration_seconds'], e['missions_won'])
                for e in report['entries'] if (e['campaign'], e['board']) == (campaign, house)]

    def test_highest_mission_then_time_overall_and_per_house(self):
        self.win('Alice', 'RAZOR_A03', 900)
        self.win('Alice', 'RAZOR_H03', 700)
        self.win('Bob', 'RAZOR_H03', 800, version='1.0.895')
        self.win('Bob', 'RAZOR_H01.INI', 100)
        self.win('Carol', 'RAZOR_S09', 50, result='defeated')
        self.assertEqual(self.rows('razor'), [('Alice', 'Harkonnen', 3, 700, 2), ('Bob', 'Harkonnen', 3, 800, 2)])
        self.assertEqual(self.rows('razor', 'atreides'), [('Alice', 'Atreides', 3, 900, 1)])

    def test_only_the_hacks_own_missions_in_campaign_games_count(self):
        self.win('Old', 'RAZOR_M09', 10, version='1.0.893')     # another map that had this kind of name
        self.win('Early', 'RAZOR_A09', 10, version='1.0.893')
        self.win('Skirmish', 'RAZOR_A09', 10, game_type='single_custom')
        self.win('NoSuchCampaign', 'RAZOR2_F01', 10)            # Missions 2 has no Fremen campaign
        self.win('Dee', 'RAZORR_F02', 60)
        report = board.build_leaderboard(self.database, now=0)
        self.assertEqual({e['player'] for e in report['entries']}, {'Dee'})
        self.assertEqual(report['entries'][0]['difficulty'], 'normal')
        self.assertEqual(sum(b['missions'] for c in report['campaigns'] for b in c['boards'][:1]), 153)

    def test_solo_vs_ai_support_and_versions(self):
        support = {'slot': 1, 'player_name': 'Atreides', 'house_slot': 0, 'house_id': 0, 'house_name': 'Atreides',
                   'team': 1, 'controller': 'qbot', 'player_class': 'qBotSupportMedium', 'ai_type': 'qbot',
                   'ai_difficulty': 'medium', 'ai_support': True, 'result': 'winner'}
        self.win('Alice', 'RAZOR_A05', 800, version='1.0.899', extra_players=(support,))
        self.win('Alice', 'RAZOR_A02', 300, version='1.0.895')
        report = board.build_leaderboard(self.database, now=0)
        self.assertEqual(report['versions'], ['1.0.899', '1.0.895'])
        self.assertEqual(report['ai_types'], ['QuantBot Support Medium'])
        all_records = [r for r in report['records'] if (r['campaign'], r['board']) == ('razor', 'all')]
        self.assertEqual(
            [(r['version'], r['ai_assisted'], r['ai_assist'], r['mission'], r['missions']) for r in all_records],
            [('1.0.899', True, ['QuantBot Support Medium'], 5, ['A:5']),
             ('1.0.895', False, [], 2, ['A:2'])],
        )


if __name__ == '__main__':
    unittest.main()
