"""metaserver/dunecity_leaderboard.py and dunecity-leaderboard.php against synthetic SQLite databases."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'metaserver'))


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


store = load_module('analytics_store', ROOT / 'metaserver/analytics_store.py')
board = load_module('dunecity_leaderboard', ROOT / 'metaserver/dunecity_leaderboard.py')


def record(connection, database, match_id, mission, name, *, result='winner', seconds=600,
           version='1.0.889', outcome='finished', install_id=None, game_type='campaign',
           campaign='M', mission_name=None):
    human = {'slot': 0, 'player_name': name, 'house_slot': 0, 'house_name': 'Atreides', 'team': 1,
             'controller': 'human', 'player_class': 'HumanPlayer', 'result': result}
    if install_id:
        human['install_id'] = install_id
    payload = {
        'schema_version': 3, 'client_runtime': 'native', 'game_type': game_type, 'game_version': version,
        'map': {'name': f'DCITY_{campaign}{mission:02d}.INI'}, 'campaign': {'mission_name': mission_name}, 'mod': {'name': 'dunecity'}, 'outcome': outcome,
        'duration_seconds': seconds,
        'players': [human, {'slot': 1, 'player_name': 'Harkonnen', 'house_slot': 1, 'house_name': 'Harkonnen',
                            'team': 2, 'controller': 'qbot', 'player_class': 'qBotHard', 'ai_type': 'qbot',
                            'ai_difficulty': 'hard', 'result': 'defeated' if result == 'winner' else 'winner'}],
    }
    for phase in ('start', 'end'):
        store.record(connection, {'phase': phase, 'match_id': match_id, 'database': database, 'payload': payload})


class DuneCityLeaderboardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp.name) / 'games.sqlite')
        self.connection = store.open_database(self.database)

    def tearDown(self):
        self.connection.close()
        self.temp.cleanup()

    def test_highest_mission_then_fastest_time_one_row_per_player(self):
        record(self.connection, self.database, 'a1', 1, 'Alice', seconds=300)
        record(self.connection, self.database, 'a3-slow', 3, 'Alice', seconds=2000)
        record(self.connection, self.database, 'a3-fast', 3, 'Alice', seconds=1500)
        record(self.connection, self.database, 'b3', 3, 'Bob', seconds=1000, mission_name='Three-Way Foothold')
        record(self.connection, self.database, 'c5-loss', 5, 'Carol', result='defeated', seconds=100)
        record(self.connection, self.database, 'c2', 2, 'Carol', seconds=50)
        # The pre-1.0.889 mission 9 was another map and never ranks.
        record(self.connection, self.database, 'd9-old', 9, 'Dave', seconds=100, version='1.0.888')
        record(self.connection, self.database, 'e-quit', 4, 'Erin', outcome='abandoned')
        record(self.connection, self.database, 'f-custom', 16, 'Fay', seconds=900, game_type='single_custom')
        report = board.build_leaderboard(self.database, now=0)
        self.assertEqual(
            [(e['player'], e['mission'], e['duration_seconds'], e['missions_won']) for e in report['entries']],
            [('Bob', 3, 1000, 1), ('Alice', 3, 1500, 2), ('Carol', 2, 50, 1)])
        self.assertEqual((report['entries'][0]['mission_name'], report['entries'][0]['difficulty'], report['campaigns'][3]['players']),
                         ('Three-Way Foothold', 'hard', 3))

    def test_each_campaign_has_its_own_board(self):
        for match_id, campaign, mission, seconds in (('d1', 'D', 1, 300), ('d2', 'D', 2, 900), ('u4', 'U', 4, 700), ('m9', 'M', 9, 50)):
            record(self.connection, self.database, match_id, mission, 'Alice', seconds=seconds, campaign=campaign,
                   version='1.0.890', mission_name=f'{campaign} map {mission}')
        record(self.connection, self.database, 'd10', 10, 'Alice', campaign='D', version='1.0.890')
        report = board.build_leaderboard(self.database, now=0)
        self.assertEqual([(e['campaign'], e['mission'], e['mission_name'], e['missions_won']) for e in report['entries']],
                         [('dunecity', 2, 'D map 2', 2), ('urban-terror', 4, 'U map 4', 1), ('original', 9, 'M map 9', 1)])
        self.assertEqual([(c['id'], c['missions'], c['players']) for c in report['campaigns']],
                         [('dunecity', 9, 1), ('urban-terror', 9, 1), ('city-sprawl', 9, 0), ('original', 16, 1)])

    def test_top_fifty_only(self):
        for i in range(55):
            record(self.connection, self.database, f'm{i}', 1, f'Player {i}', seconds=100 + i)
        report = board.build_leaderboard(self.database, now=0)
        self.assertEqual((len(report['entries']), report['campaigns'][3]['players'], report['entries'][-1]['duration_seconds']),
                         (50, 55, 149))

    @unittest.skipUnless(shutil.which('php') and Path('/usr/bin/python3').exists(), 'needs php and /usr/bin/python3')
    def test_endpoint_builds_and_serves_the_cache(self):
        record(self.connection, self.database, 'a1', 16, 'Alice', seconds=4000, mission_name='Siege of Arrakeen')
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            port = probe.getsockname()[1]
        server = subprocess.Popen(['php', '-S', f'127.0.0.1:{port}', '-t', str(ROOT / 'metaserver')],
                                  env={**os.environ, 'DATA_DIR': self.temp.name},
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(100):
                try:
                    socket.create_connection(('127.0.0.1', port), timeout=0.1).close()
                    break
                except OSError:
                    time.sleep(0.05)
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/dunecity-leaderboard.php', timeout=30) as response:
                data = json.load(response)
        finally:
            server.terminate()
            server.wait(timeout=10)
        self.assertEqual([(e['player'], e['mission_name']) for e in data['entries']], [('Alice', 'Siege of Arrakeen')])
        self.assertTrue((Path(self.temp.name) / 'dunecity-leaderboard-v1.json.gz').is_file())


if __name__ == '__main__':
    unittest.main()
