"""metaserver/dune-bench.php against PHP's built-in server and a temporary DATA_DIR; never production data."""
import copy
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
SUITES = json.loads((ROOT / 'metaserver/dune-bench-suites.json').read_text())
VERSION = list(SUITES)[-1]


@unittest.skipUnless(shutil.which('php'), 'needs php')
class PlayerRunTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.data = Path(self.temp.name) / 'dune-bench'
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            self.port = probe.getsockname()[1]
        self.server = subprocess.Popen(['php', '-S', f'127.0.0.1:{self.port}', '-t', str(ROOT / 'metaserver')],
                                       env={**os.environ, 'DATA_DIR': self.temp.name},
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', self.port), timeout=0.1).close()
                break
            except OSError:
                time.sleep(0.05)
        cells = SUITES[VERSION]['tiers']['lite']['cells']
        outcomes = ['won', 'lost', 'time_limit', 'reply_failure']
        self.result = dict(
            schema_version=1, run_id='a' * 32, status='completed', tier='lite',
            suite=dict(id='dune-bench', version=VERSION, manifest_sha256=SUITES[VERSION]['sha256']),
            game=dict(version='1.0.908', platform='Windows-11-10.0.26100-SP0'),
            harness=dict(model_id='openai/gpt-5', thinking_effort='low', repository='https://github.com/x/y'),
            cells=[dict(cell_id=cell, outcome=outcomes[index % 4],
                        simulated_seconds=[900, 1200.5, 2700, 600][index % 4]) for index, cell in enumerate(cells)],
            summary=dict(wins=8))  # The server counts for itself.

    def tearDown(self):
        self.server.terminate()
        self.server.wait(timeout=10)
        self.temp.cleanup()

    def request(self, body=None, **headers):
        request = urllib.request.Request(f'http://127.0.0.1:{self.port}/dune-bench.php', data=body, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as error:
            with error:
                return error.code, json.load(error)

    def send(self, result=None, name='Paul', **headers):
        return self.request(json.dumps(dict(name=name, result=result or self.result)).encode(), **headers)

    def changed(self, change):
        result = copy.deepcopy(self.result)
        change(result)
        return result

    def test_a_run_is_counted_and_listed_once(self):
        self.assertEqual(self.request(), (200, dict(schema=1, runs=[])))
        status, answer = self.send(name='  Paul \u00a0 Muad\u2019Dib ')
        self.assertEqual((status, answer['ok']), (200, True))
        self.assertEqual(self.send()[0], 200)
        runs = self.request()[1]['runs']
        self.assertEqual(len(runs), 1)
        row = {key: runs[0][key] for key in ('name', 'model', 'wins', 'losses', 'draws', 'reply_failures', 'games',
                                              'quantbot_wins', 'survived_seconds', 'limit_seconds')}
        self.assertEqual(row, dict(name='Paul Muad\u2019Dib', model='openai/gpt-5', wins=2, losses=4, draws=2,
                                   reply_failures=2, games=8, survived_seconds=1800.1, limit_seconds=2700,
                                   quantbot_wins=SUITES[VERSION]['tiers']['lite']['quantbot_wins']))
        self.assertTrue((self.data / f"{'a' * 32}.json").is_file())

    def test_all_reply_failure_run_is_refused(self):
        broken = self.changed(lambda r: [c.update(outcome='reply_failure', simulated_seconds=60) for c in r['cells']])
        status, answer = self.send(broken)
        self.assertEqual(status, 422)
        self.assertIn('reply failure', answer['error'])
        self.assertEqual(self.request()[1]['runs'], [])

    def test_repeat_submissions_keep_single_best_row_per_player_and_model(self):
        # First run: 0 wins, 1000s survival
        r1 = self.changed(lambda r: (
            r.update(run_id='1' * 32),
            [c.update(outcome='lost', simulated_seconds=1000) for c in r['cells']],
        ))
        # Second run (same player, different casing): 0 wins, 1500s survival -> replaces r1
        r2 = self.changed(lambda r: (
            r.update(run_id='2' * 32),
            [c.update(outcome='lost', simulated_seconds=1500) for c in r['cells']],
        ))
        # Third run: worse survival (800s) -> keeps r2 on the leaderboard
        r3 = self.changed(lambda r: (
            r.update(run_id='3' * 32),
            [c.update(outcome='lost', simulated_seconds=800) for c in r['cells']],
        ))
        # Fourth run: 1 win -> replaces r2
        r4 = self.changed(lambda r: (
            r.update(run_id='4' * 32),
            [c.update(outcome='won' if i == 0 else 'lost', simulated_seconds=900) for i, c in enumerate(r['cells'])],
        ))
        # Different model by same player -> kept as a separate row
        r5 = self.changed(lambda r: (
            r.update(run_id='5' * 32),
            r['harness'].update(model_id='anthropic/claude-opus'),
        ))
        self.assertEqual(self.send(r1, name='Vyndejsi')[0], 200)
        self.assertEqual(self.send(r2, name='vyndejsi')[0], 200)
        runs = self.request()[1]['runs']
        self.assertEqual(len(runs), 1)
        self.assertEqual(runs[0]['run_id'], '2' * 32)
        self.assertEqual(runs[0]['survived_seconds'], 1500)

        self.assertEqual(self.send(r3, name='Vyndejsi')[0], 200)
        runs = self.request()[1]['runs']
        self.assertEqual(len(runs), 1)
        self.assertEqual(runs[0]['run_id'], '2' * 32)

        self.assertEqual(self.send(r4, name='Vyndejsi')[0], 200)
        runs = self.request()[1]['runs']
        self.assertEqual(len(runs), 1)
        self.assertEqual(runs[0]['run_id'], '4' * 32)
        self.assertEqual(runs[0]['wins'], 1)

        self.assertEqual(self.send(r5, name='Vyndejsi')[0], 200)
        runs = self.request()[1]['runs']
        self.assertEqual(len(runs), 2)

    def test_unusable_results_are_refused_with_a_reason(self):
        cases = {
            'finished': lambda r: r.update(status='partial'),
            'every game': lambda r: r['cells'].pop(),
            'outcome': lambda r: r['cells'][0].update(outcome='victory'),
            'valid time': lambda r: r['cells'][1].update(simulated_seconds='long'),
            'version': lambda r: r['suite'].update(version='9.9.9'),
            'does not know': lambda r: r['suite'].update(manifest_sha256='0' * 64),
            'leaderboard': lambda r: r.update(tier='smoke'),
            'run number': lambda r: r.update(run_id='../../evil'),
            'model name': lambda r: r['harness'].update(model_id='<script>'),
            'private path': lambda r: r.update(notes=['C:\\Users\\paul\\x']),
        }
        for number, (reason, change) in enumerate(cases.items()):
            with self.subTest(reason):
                status, answer = self.send(self.changed(change))
                self.assertEqual(status, 422)
                self.assertIn(reason, answer['error'])
        self.assertEqual(self.request(b'nonsense')[0], 400)
        self.assertEqual(self.request()[1]['runs'], [])

    def test_names_and_foreign_pages(self):
        self.assertEqual(self.send(name='<b>x</b>')[0], 422)
        self.assertEqual(self.send(Origin='https://example.test')[0], 403)
        self.assertEqual(self.send(name='')[1]['run']['name'], 'Player')

    def test_too_many_and_too_large(self):
        self.assertEqual(self.request(b'x' * 1048577)[0], 413)
        codes = [self.send(self.changed(lambda r: r.update(run_id=f'{n:032x}')))[0] for n in range(13)]
        self.assertEqual(codes, [200] * 12 + [429])
        self.assertNotIn('127.0.0.1', (self.data / 'limits.json').read_text())


if __name__ == '__main__':
    unittest.main()
