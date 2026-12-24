"""metaserver/popular_maps.py and popular-maps.php against synthetic SQLite databases."""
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
popular = load_module('popular_maps', ROOT / 'metaserver/popular_maps.py')


def record_game(connection, database, match_id, map_name, *, game_type='single_custom',
                mod_name='vanilla', humans=(('Alice', 'inst-a'),), width=128, height=128,
                started_at=None):
    players = []
    for idx, (pname, install_id) in enumerate(humans):
        entry = {
            'slot': idx, 'player_name': pname, 'house_slot': idx, 'house_name': 'Atreides',
            'team': idx + 1, 'controller': 'human', 'player_class': 'HumanPlayer', 'result': 'winner',
        }
        if install_id:
            entry['install_id'] = install_id
        players.append(entry)
    players.append({
        'slot': len(humans), 'player_name': 'Harkonnen', 'house_slot': len(humans),
        'house_name': 'Harkonnen', 'team': 9, 'controller': 'qbot',
        'player_class': 'qBotHard', 'ai_type': 'qbot', 'ai_difficulty': 'hard', 'result': 'defeated',
    })
    payload = {
        'schema_version': 3, 'client_runtime': 'native', 'game_type': game_type,
        'game_version': '1.0.892',
        'map': {'name': map_name, 'width': width, 'height': height},
        'mod': {'name': mod_name}, 'outcome': 'finished', 'duration_seconds': 600,
        'players': players,
    }
    store.record(connection, {'phase': 'start', 'match_id': match_id, 'database': database, 'payload': payload})
    if started_at is not None:
        connection.execute('UPDATE analytics_matches SET started_at = ? WHERE match_id = ?', (started_at, match_id))
        connection.commit()


class PopularMapsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp.name) / 'games.sqlite')
        self.connection = store.open_database(self.database)

    def tearDown(self):
        self.connection.close()
        self.temp.cleanup()

    def test_counts_plays_players_and_filters_generated_maps(self):
        now = 1_800_000_000
        # 3 plays of Habbanya-Penny (2 distinct humans: Alice + Bob; Player default excluded from players)
        record_game(self.connection, self.database, 'm1', '2P - 128x128 - 1v1 - Habbanya-Penny',
                    game_type='multiplayer', mod_name='Tornie',
                    humans=(('Alice', 'inst-a'), ('Bob', 'inst-b')), started_at=now - 3600)
        record_game(self.connection, self.database, 'm2', '2P - 128x128 - 1v1 - Habbanya-Penny',
                    game_type='single_custom', mod_name='Tornie',
                    humans=(('Alice', None),), started_at=now - 7200)  # aliases to inst-a
        record_game(self.connection, self.database, 'm3', '2P - 128x128 - 1v1 - Habbanya-Penny',
                    game_type='single_custom', mod_name='vanilla',
                    humans=(('Player', None),), started_at=now - 10 * 86400)

        # Older play (120 days ago): in all-time only, not in 90d or 30d
        record_game(self.connection, self.database, 'm4', '6P - 256x256 - Alkozeltser 4',
                    game_type='single_custom', mod_name='vanilla', width=256, height=256,
                    humans=(('Carol', 'inst-c'),), started_at=now - 120 * 86400)

        # Excluded: campaign, skirmish, Random skirmish, Civilization Wars, DuneCity mission
        record_game(self.connection, self.database, 'x1', 'SCENA001', game_type='campaign', started_at=now - 100)
        record_game(self.connection, self.database, 'x2', 'DCITY_D01.INI', game_type='single_custom', started_at=now - 100)
        record_game(self.connection, self.database, 'x3', '2P - 128x128 - Random 1v1 Vanilla T9 123456',
                    game_type='single_custom', started_at=now - 100)
        record_game(self.connection, self.database, 'x4', 'Civilization Wars 1v1 - 129x96 - 1',
                    game_type='multiplayer', started_at=now - 100)
        record_game(self.connection, self.database, 'x5', '4P - 128x128 - Deserted',
                    game_type='skirmish', started_at=now - 100)

        report = popular.build_report(self.database, now=now)
        self.assertEqual(report['schema'], 1)
        self.assertTrue(report['available'])
        self.assertEqual(len(report['entries']), 2)

        top = report['entries'][0]
        self.assertEqual(top['map'], '2P - 128x128 - 1v1 - Habbanya-Penny')
        self.assertEqual(top['plays'], 3)
        self.assertEqual(top['players'], 2)
        self.assertEqual(top['multiplayer_plays'], 1)
        self.assertEqual(top['multiplayer_players'], 2)
        self.assertEqual(top['single_plays'], 2)
        self.assertEqual(top['single_players'], 1)
        self.assertEqual(top['unidentified_plays'], 1)
        self.assertEqual(top['top_mod'], 'Tornie')
        self.assertEqual((top['width'], top['height']), (128, 128))

        self.assertEqual(report['periods']['all']['total_plays'], 4)
        self.assertEqual(report['periods']['all']['total_players'], 3)
        self.assertEqual(report['periods']['all']['excluded_generated_plays'], 3)
        self.assertEqual(len(report['periods']['90d']['entries']), 1)
        self.assertEqual(len(report['periods']['30d']['entries']), 1)

    @unittest.skipUnless(shutil.which('php') and Path('/usr/bin/python3').exists(), 'needs php and /usr/bin/python3')
    def test_endpoint_builds_and_serves_the_cache(self):
        record_game(self.connection, self.database, 'p1', '4P - 128x128 - Deserted',
                    game_type='multiplayer', humans=(('Alice', 'inst-a'), ('Bob', 'inst-b')))
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            port = probe.getsockname()[1]
        server = subprocess.Popen(
            ['php', '-S', f'127.0.0.1:{port}', '-t', str(ROOT / 'metaserver')],
            env={**os.environ, 'DATA_DIR': self.temp.name},
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        try:
            for _ in range(100):
                try:
                    socket.create_connection(('127.0.0.1', port), timeout=0.1).close()
                    break
                except OSError:
                    time.sleep(0.05)
            with urllib.request.urlopen(f'http://127.0.0.1:{port}/popular-maps.php', timeout=30) as response:
                data = json.load(response)
        finally:
            server.terminate()
            server.wait(timeout=10)
        self.assertEqual([(e['map'], e['plays'], e['players']) for e in data['entries']],
                         [('4P - 128x128 - Deserted', 1, 2)])
        self.assertTrue((Path(self.temp.name) / 'popular-maps-v1.json.gz').is_file())


if __name__ == '__main__':
    unittest.main()
