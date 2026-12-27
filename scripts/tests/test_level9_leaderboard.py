"""Unit tests for metaserver/level9_leaderboard.py against synthetic SQLite databases."""
import gzip
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


store = load_module('analytics_store', ROOT / 'metaserver/analytics_store.py')
board = load_module('level9_leaderboard', ROOT / 'metaserver/level9_leaderboard.py')


def record_match(connection, database, match_id, *, game_type='campaign', map_name='SCENA022',
                 mod_name='vanilla', version='1.0.888', runtime='native', outcome='finished',
                 duration_seconds=1200, players):
    payload = {
        'schema_version': 3,
        'client_runtime': runtime,
        'game_type': game_type,
        'game_version': version,
        'map': {'name': map_name, 'width': 64, 'height': 64, 'seed': 1},
        'mod': {'name': mod_name},
        'outcome': outcome,
        'duration_seconds': duration_seconds,
        'players': players,
    }
    store.record(connection, {'phase': 'start', 'match_id': match_id, 'database': database, 'payload': payload})
    store.record(connection, {'phase': 'end', 'match_id': match_id, 'database': database, 'payload': payload})


def human(name, house, *, slot=0, house_slot=0, result='winner', units_built=50, structures_built=25,
          units_destroyed=300, structures_destroyed=170, units_lost=20, structures_lost=2,
          spice_harvested=45000):
    return {
        'slot': slot, 'player_name': name, 'house_slot': house_slot, 'house_id': house_slot,
        'house_name': house, 'team': 1, 'controller': 'human', 'player_class': 'HumanPlayer',
        'result': result, 'units_built': units_built, 'structures_built': structures_built,
        'units_destroyed': units_destroyed, 'structures_destroyed': structures_destroyed,
        'units_lost': units_lost, 'structures_lost': structures_lost, 'spice_harvested': spice_harvested,
    }


def qbot(house, difficulty, *, slot, house_slot, team=2, player_class=None, result='defeated',
         ai_support=False, units_built=60, structures_built=20, spice_harvested=20000):
    cls = player_class or f'qBot{difficulty.capitalize()}'
    return {
        'slot': slot, 'player_name': house, 'house_slot': house_slot, 'house_id': house_slot,
        'house_name': house, 'team': team, 'controller': 'qbot', 'player_class': cls,
        'ai_type': 'qbot', 'ai_difficulty': difficulty, 'qbot_difficulty': difficulty,
        'ai_support': ai_support, 'result': result,
        'units_built': units_built, 'structures_built': structures_built,
        'units_destroyed': 10, 'structures_destroyed': 1,
        'units_lost': 60, 'structures_lost': 50, 'spice_harvested': spice_harvested,
    }


class Level9LeaderboardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db_path = str(Path(self.temp.name) / 'games.sqlite')
        self.conn = store.open_database(self.db_path)

    def tearDown(self):
        self.conn.close()
        self.temp.cleanup()

    def test_filters_vanilla_level9_difficulties_and_ranks_by_time(self):
        # 1. Fastest valid solo brutal win (vanilla, SCENS022)
        record_match(self.conn, self.db_path, 'm-brutal-fast', map_name='SCENS022',
                     duration_seconds=916, version='1.0.737', players=[
                         human('OMEN', 'Sardaukar', units_built=103, units_destroyed=550,
                               structures_destroyed=233, units_lost=14, structures_lost=0, spice_harvested=76291),
                         qbot('Harkonnen', 'brutal', slot=1, house_slot=1, spice_harvested=30000, units_built=80),
                         qbot('Atreides', 'brutal', slot=2, house_slot=2, spice_harvested=35780, units_built=90),
                     ])
        # 2. Valid reworked brutal win (vanilla, RWRK_SCENA022)
        record_match(self.conn, self.db_path, 'm-rwrk-brutal', map_name='RWRK_SCENA022',
                     duration_seconds=1025, version='1.0.874', players=[
                         human('Kevin', 'Atreides', units_built=47, units_destroyed=418,
                               structures_destroyed=178, units_lost=15, structures_lost=0, spice_harvested=12621),
                         qbot('Harkonnen', 'brutal', slot=1, house_slot=1, spice_harvested=40000),
                         qbot('Ordos', 'brutal', slot=2, house_slot=2, spice_harvested=34117),
                     ])
        # 3. Valid AI-assisted medium win (same house qBotFighterHard)
        record_match(self.conn, self.db_path, 'm-medium-ai', map_name='SCENH022',
                     duration_seconds=1500, version='1.0.867', players=[
                         human('HelperFan', 'Harkonnen', house_slot=0, units_built=98, units_destroyed=299,
                               structures_destroyed=174, spice_harvested=45440),
                         qbot('Harkonnen', 'hard', slot=1, house_slot=0, team=1,
                              player_class='qBotFighterHard', result='winner',
                              units_built=98, spice_harvested=45440),
                         qbot('Atreides', 'medium', slot=2, house_slot=1, spice_harvested=15000, units_built=40),
                         qbot('Ordos', 'medium', slot=3, house_slot=2, spice_harvested=18381, units_built=55),
                     ])
        # 4. Excluded: non-vanilla mod
        record_match(self.conn, self.db_path, 'm-tornie', mod_name='Tornie', duration_seconds=600, players=[
            human('ModPlayer', 'Atreides'),
            qbot('Harkonnen', 'brutal', slot=1, house_slot=1),
        ])
        # 5. Excluded: Easy difficulty
        record_match(self.conn, self.db_path, 'm-easy', duration_seconds=500, players=[
            human('EasyPlayer', 'Atreides'),
            qbot('Harkonnen', 'easy', slot=1, house_slot=1),
        ])
        # 6. Excluded: Level 8 (SCENA021)
        record_match(self.conn, self.db_path, 'm-lvl8', map_name='SCENA021', duration_seconds=400, players=[
            human('Lvl8Player', 'Atreides'),
            qbot('Harkonnen', 'brutal', slot=1, house_slot=1),
        ])
        # 7. Excluded: instant-win cheat (opponents still alive and low structures_destroyed)
        record_match(self.conn, self.db_path, 'm-cheat', map_name='SCENO022', duration_seconds=9, players=[
            human('Cheater', 'Ordos', units_built=0, units_destroyed=0, structures_destroyed=2),
            qbot('Harkonnen', 'brutal', slot=1, house_slot=1, result='alive'),
            qbot('Atreides', 'brutal', slot=2, house_slot=2, result='alive'),
        ])
        # 8. Included: building-wipe win with 1 stray alive opponent but >=100 structures destroyed
        record_match(self.conn, self.db_path, 'm-bldg-wipe', map_name='SCENA022', duration_seconds=1800, players=[
            human('Wiper', 'Atreides', structures_destroyed=173),
            qbot('Harkonnen', 'hard', slot=1, house_slot=1, result='defeated', spice_harvested=20000),
            qbot('Ordos', 'hard', slot=2, house_slot=2, result='alive', spice_harvested=25000),
        ])

        report = board.build_leaderboard(self.db_path, now=1797638400)
        self.assertEqual(report['schema'], 1)
        self.assertTrue(report['available'])
        self.assertEqual(report['mod'], 'vanilla')
        self.assertEqual([e['player'] for e in report['entries']], ['OMEN', 'Kevin', 'HelperFan', 'Wiper'])

        omen = report['entries'][0]
        self.assertEqual(omen['duration_seconds'], 916)
        self.assertEqual(omen['difficulty'], 'brutal')
        self.assertFalse(omen['ai_assisted'])
        self.assertEqual(omen['ai_assist'], [])
        self.assertEqual(omen['units_built'], 103)
        self.assertEqual(omen['units_destroyed'], 550)
        self.assertEqual(omen['spice_harvested'], 76291)
        self.assertEqual(omen['enemy_spice_harvested'], 65780)
        self.assertEqual(omen['enemy_units_built'], 170)
        self.assertEqual(omen['version'], '1.0.737')
        self.assertNotIn('match_id', omen)

        kevin = report['entries'][1]
        self.assertTrue(kevin['reworked'])
        self.assertEqual(kevin['house'], 'Atreides')

        helper = report['entries'][2]
        self.assertTrue(helper['ai_assisted'])
        self.assertEqual(helper['ai_assist'], ['QuantBot Fighter Hard'])
        self.assertEqual(helper['enemy_spice_harvested'], 33381)
        self.assertEqual(helper['enemy_units_built'], 95)
        self.assertEqual(report['ai_types'], ['QuantBot Fighter Hard'])
        self.assertEqual(report['houses'], ['Atreides', 'Harkonnen', 'Sardaukar'])
        self.assertEqual(report['versions'], ['1.0.888', '1.0.874', '1.0.867', '1.0.737'])

    def test_versions_sort_semantically_newest_first_and_spectators_ignored(self):
        record_match(self.conn, self.db_path, 'm-v1000', map_name='SCENA022',
                     duration_seconds=1000, version='1.0.1000', players=[
                         human('Future', 'Atreides', house_slot=0),
                         {'slot': 1, 'player_name': 'Watcher', 'house_slot': 0, 'house_id': 0, 'house_name': 'Atreides',
                          'team': 1, 'controller': 'spectator', 'player_class': 'SpectatorPlayer', 'result': 'alive'},
                         qbot('Harkonnen', 'brutal', slot=2, house_slot=1),
                     ])
        record_match(self.conn, self.db_path, 'm-v999', map_name='SCENA022',
                     duration_seconds=1100, version='1.0.999', players=[
                         human('Prev', 'Atreides', house_slot=0),
                         qbot('Harkonnen', 'brutal', slot=1, house_slot=1),
                     ])
        report = board.build_leaderboard(self.db_path, now=1797638400)
        self.assertEqual(report['versions'], ['1.0.1000', '1.0.999'])
        self.assertFalse(report['entries'][0]['ai_assisted'])
        self.assertEqual(report['entries'][0]['ai_assist'], [])

    def test_write_cache_atomic_writes_json_and_gzip(self):
        cache = Path(self.temp.name) / 'level9-leaderboard-v1.json'
        lock = Path(self.temp.name) / 'level9-leaderboard.lock'
        report = board.build_leaderboard(self.db_path, now=1797638400)
        board.write_cache_atomic(report, cache, lock)
        self.assertTrue(cache.is_file())
        gz = cache.with_name(cache.name + '.gz')
        self.assertTrue(gz.is_file())
        self.assertEqual(json.loads(cache.read_bytes()), report)
        self.assertEqual(gzip.decompress(gz.read_bytes()), cache.read_bytes())


if __name__ == '__main__':
    unittest.main()
