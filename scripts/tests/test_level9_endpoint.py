"""level9.php against PHP's built-in server and a temporary DATA_DIR; never production data."""
import gzip
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('analytics_store', ROOT / 'metaserver/analytics_store.py')
store = importlib.util.module_from_spec(spec)
spec.loader.exec_module(store)


@unittest.skipUnless(shutil.which('php') and Path('/usr/bin/python3').exists(), 'needs php and /usr/bin/python3')
class Level9EndpointTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.data = Path(self.temp.name)
        self.cache = self.data / 'level9-leaderboard-v1.json'
        database = str(self.data / 'games.sqlite')
        connection = store.open_database(database)
        payload = {
            'schema_version': 3,
            'game_type': 'campaign',
            'client_runtime': 'native',
            'game_version': '1.0.888',
            'map': {'name': 'SCENA022'},
            'mod': {'name': 'vanilla'},
            'outcome': 'finished',
            'duration_seconds': 1111,
            'players': [
                {'slot': 0, 'player_name': 'Tester', 'house_slot': 0, 'house_id': 0, 'house_name': 'Atreides',
                 'team': 1, 'controller': 'human', 'player_class': 'HumanPlayer', 'result': 'winner',
                 'units_built': 42, 'units_destroyed': 300, 'structures_destroyed': 170, 'spice_harvested': 50000},
                {'slot': 1, 'player_name': 'Harkonnen', 'house_slot': 1, 'house_id': 1, 'house_name': 'Harkonnen',
                 'team': 2, 'controller': 'qbot', 'player_class': 'qBotBrutal', 'ai_type': 'qbot',
                 'ai_difficulty': 'brutal', 'qbot_difficulty': 'brutal', 'result': 'defeated',
                 'units_built': 80, 'spice_harvested': 60000},
            ],
        }
        store.record(connection, {'phase': 'start', 'match_id': 'lvl9-endpoint-0001', 'database': database, 'payload': payload})
        store.record(connection, {'phase': 'end', 'match_id': 'lvl9-endpoint-0001', 'database': database, 'payload': payload})
        connection.close()

        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            self.port = probe.getsockname()[1]
        self.server = subprocess.Popen(
            ['php', '-S', f'127.0.0.1:{self.port}', '-t', str(ROOT / 'metaserver')],
            env={**os.environ, 'DATA_DIR': str(self.data)},
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', self.port), timeout=0.1).close()
                break
            except OSError:
                time.sleep(0.05)

    def tearDown(self):
        self.server.terminate()
        self.server.wait(timeout=10)
        self.temp.cleanup()

    def get(self, gzip_ok=False):
        request = urllib.request.Request(
            f'http://127.0.0.1:{self.port}/level9.php',
            headers={'Accept-Encoding': 'gzip'} if gzip_ok else {},
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read()
            self.assertEqual(int(response.headers['Content-Length']), len(body))
            return response.headers, body

    def test_builds_cache_and_serves_gzip(self):
        headers, body = self.get()
        report = json.loads(body)
        self.assertEqual(report['schema'], 1)
        self.assertEqual(len(report['entries']), 1)
        self.assertEqual(report['entries'][0]['player'], 'Tester')
        self.assertEqual(report['entries'][0]['enemy_spice_harvested'], 60000)
        self.assertIsNone(headers['Content-Encoding'])

        headers, packed = self.get(gzip_ok=True)
        self.assertEqual(headers['Content-Encoding'], 'gzip')
        self.assertEqual(gzip.decompress(packed), self.cache.read_bytes())

    def test_stale_cache_over_24h_answers_at_once_and_rebuilds(self):
        old = b'{"schema":1,"generated":"stale","entries":[]}'
        self.cache.write_bytes(old)
        (self.data / 'level9-leaderboard-v1.json.gz').write_bytes(gzip.compress(old))
        stale = time.time() - 90000
        for path in (self.cache, self.data / 'level9-leaderboard-v1.json.gz'):
            os.utime(path, (stale, stale))
        headers, body = self.get(gzip_ok=True)
        self.assertEqual(gzip.decompress(body), old)
        for _ in range(200):
            if self.cache.read_bytes() != old:
                break
            time.sleep(0.05)
        rebuilt = json.loads(self.cache.read_bytes())
        self.assertNotEqual(rebuilt['generated'], 'stale')
        self.assertEqual(len(rebuilt['entries']), 1)


if __name__ == '__main__':
    unittest.main()
