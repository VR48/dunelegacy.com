"""metaserver/dune-bench.php against PHP's built-in server and a temporary DATA_DIR; never production data."""
from collections import Counter
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
SUITE = json.loads((ROOT / 'metaserver/dune-bench-suite.json').read_text())
OLDER = json.loads((ROOT / 'metaserver/dune-bench-older-suites.json').read_text())
VERSIONS = [suite['version'] for suite in [SUITE, *OLDER]]
GAMES = [game['id'] for game in SUITE['games']]


class SuiteTests(unittest.TestCase):
    def test_the_reference_games_and_pages_are_of_this_suite(self):
        folder = ROOT / 'website/bench-results/controls/dune-bench' / SUITE['version']
        index = json.loads((folder / 'index.json').read_text())
        for control in index['controls']:
            record = (folder / 'records' / f"{control['cell_id']}.json").read_bytes()
            self.assertEqual(hashlib.sha256(record).hexdigest(), control['sha256'])
        self.assertTrue({game['id'] for game in SUITE['games']} <= {control['cell_id'] for control in index['controls']})
        method = (ROOT / 'website/dune-bench-method.html').read_text()
        self.assertEqual(method.count('<th scope="row">'), len(SUITE['games']))
        self.assertIn(f"/dune-bench/{SUITE['version']}/index.json", method)

    def test_a_win_gives_the_points_that_the_page_says(self):
        script = (ROOT / 'website/js/dune-bench.js').read_text()
        points = {int(weight): win for weight, win in re.findall(r'(\d): (\d+)', re.search(r'const WIN = {(.+?)}', script)[1])}
        weights = {}
        for game in [game for suite in [SUITE, *OLDER] for game in suite['games']]:
            self.assertIn(game['weight'], points, game['id'])
            self.assertEqual(weights.setdefault(game['id'], game['weight']), game['weight'], game['id'])
        method = (ROOT / 'website/dune-bench-method.html').read_text()
        rows = re.findall(r'<th scope="row">(.+?)</th><td>\d × (\w+).*?</td><td>(\d+)</td>', method)
        self.assertEqual(sorted(rows), sorted((game['map'], game['level'].capitalize(), points[game['weight']]) for game in SUITE['games']))

    def test_every_version_is_listed_once_newest_first(self):
        self.assertEqual(VERSIONS, sorted(set(VERSIONS), key=lambda text: [int(part) for part in text.split('.')], reverse=True))
        for game in SUITE['games']:  # A game that keeps its results is in every version it names.
            for version in game.get('also', []):
                self.assertIn(game['id'], [old['id'] for old in OLDER[VERSIONS.index(version) - 1]['games']])
        same = lambda game: {key: game.get(key) for key in ('map', 'enemies', 'level', 'ai_player', 'allied')}
        for game in SUITE['games']:  # The list of all versions puts games with the same ID together.
            for old in OLDER:
                for other in old['games']:
                    self.assertTrue(other['id'] != game['id'] or same(other) == same(game), (old['version'], game['id']))


@unittest.skipUnless(shutil.which('php'), 'needs php')
class LeaderboardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = Path(self.temp.name) / 'dune-bench/results.json'
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            self.port = probe.getsockname()[1]
        self.server = subprocess.Popen(['php', '-S', f'127.0.0.1:{self.port}', '-t', str(ROOT / 'metaserver')],
                                       env={**os.environ, 'DATA_DIR': self.temp.name, 'BENCH_FEEDBACK_KEY': hashlib.sha256(b'key').hexdigest()},
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', self.port), timeout=0.1).close()
                break
            except OSError:
                time.sleep(0.05)
        outcomes = ['won', 'lost', 'time_limit', 'reply_failure', 'lost', 'won']
        self.result = dict(
            schema_version=1, run_id='a' * 32, status='completed', tier='medium', live=False,
            suite=dict(id='dune-bench', version=SUITE['version'], manifest_sha256=SUITE['sha256']),
            game=dict(version='1.0.909', platform='Windows-11-10.0.26100-SP0'),
            harness=dict(name='agent-seat-informed', model_id='openai/gpt-5', thinking_effort='low'),
            cells=[dict(cell_id=game, outcome=outcomes[index % len(outcomes)], simulated_seconds=900.04 + index, model_calls=60, cost_usd=0.5,
                        attempts=[dict(classification='infrastructure_failure', started_at='2027-01-01T00:00:00.000001Z',
                                       reason='OSError: /Users/paul/secret'),
                                  dict(classification='resolved', started_at=f'2027-01-01T01:0{index}:00.123456Z')])
                   for index, game in enumerate(GAMES)])
        self.result['cells'][2]['draw'] = dict(place=2, houses=4)

    def tearDown(self):
        self.server.terminate()
        self.server.wait(timeout=10)
        self.temp.cleanup()

    def request(self, body=None, query='', **headers):
        request = urllib.request.Request(f'http://127.0.0.1:{self.port}/dune-bench.php{query}', data=body, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as error:
            with error:
                return error.code, json.load(error)

    def send(self, result=None, name='Paul', **headers):
        return self.request(json.dumps(dict(name=name, result=result or self.result)).encode(), **headers)

    def players(self, query=''):
        return self.request(query=query)[1]['players']

    def changed(self, change):
        result = copy.deepcopy(self.result)
        change(result)
        return result

    def test_every_finished_game_is_listed_once(self):
        self.assertEqual(self.request(), (200, dict(versions=VERSIONS, suite=SUITE, players=[])))
        partial = self.changed(lambda r: (r.update(status='partial'), r['cells'].__delitem__(slice(1, None))))
        self.assertEqual(self.send(partial, name='  Paul \u00a0 Muad\u2019Dib '), (200, dict(ok=True, games=1)))
        self.assertEqual(self.send(name='Paul Muad\u2019Dib'), (200, dict(ok=True, games=len(GAMES))))
        self.assertEqual(self.send(name='Paul Muad\u2019Dib')[0], 200)
        [player] = self.players()
        self.assertEqual({key: player[key] for key in ('name', 'model', 'effort', 'program', 'live')},
                         dict(name='Paul Muad\u2019Dib', model='openai/gpt-5', effort='low', program=False, live=False))
        self.assertEqual({game: len(tries) for game, tries in player['games'].items()}, dict.fromkeys(GAMES, 1))
        self.assertEqual(player['games'][GAMES[0]], [dict(version='1.0.909', outcome='won', seconds=900, place=None, houses=None)])
        self.assertEqual(player['games'][GAMES[2]][0]['place'], 2)
        self.assertNotIn('secret', self.store.read_text())  # Only the listed fields are kept.

    def test_another_try_counts_too_and_another_name_takes_the_games_along(self):
        self.send()
        again = self.changed(lambda r: [cell['attempts'][1].update(started_at=f'2027-01-02T0{index}:00:00Z')
                                        for index, cell in enumerate(r['cells'])])
        self.send(again, name='PAUL')
        [player] = self.players()
        self.assertEqual({len(tries) for tries in player['games'].values()}, {2})
        self.send(name='Chani')
        self.assertEqual(sorted((player['name'], len(player['games'][GAMES[0]])) for player in self.players()), [('Chani', 1), ('PAUL', 1)])
        self.send(self.changed(lambda r: r['harness'].update(name='own-program')))
        self.assertIn(True, [player['program'] for player in self.players()])

    def test_live_games_are_listed_apart(self):
        self.send()
        self.send(self.changed(lambda r: (r.update(live=True), r['cells'].__delitem__(slice(1, None)),
                                          r['cells'][0]['attempts'][1].update(started_at='2027-01-02T00:00:00Z'))))
        self.assertEqual({player['live']: len(player['games']) for player in self.players()}, {False: len(GAMES), True: 1})

    def test_older_versions_keep_their_results(self):
        old = OLDER[0]
        kept = [game['id'] for game in SUITE['games'] if old['version'] in game.get('also', [])]
        self.send()
        result = self.changed(lambda r: (r['suite'].update(version=old['version'], manifest_sha256=old['sha256']), r.update(cells=[
            dict(r['cells'][0], cell_id=game['id'], attempts=[dict(classification='resolved', started_at=f'2026-12-31T0{index}:00:00Z')])
            for index, game in enumerate(old['games'])])))
        self.assertEqual(self.send(result), (200, dict(ok=True, games=len(old['games']))))  # A game that is not updated yet.
        answer = self.request(query=f"?version={old['version']}")[1]
        self.assertEqual((answer['versions'], answer['suite']), (VERSIONS, old))
        self.assertEqual({game: len(tries) for game, tries in answer['players'][0]['games'].items()},
                         dict.fromkeys((game['id'] for game in old['games']), 1))
        [player] = self.players()  # The latest version lists its own games, and those that did not change since.
        self.assertEqual({game: len(tries) for game, tries in player['games'].items()}, Counter([*GAMES, *kept]))
        self.assertEqual(self.request(query='?version=1.0.0')[0], 404)

    def test_all_versions_list_what_was_played_of_the_latest_games(self):
        old = OLDER[0]
        self.send()
        self.send(self.changed(lambda r: (r['suite'].update(version=old['version'], manifest_sha256=old['sha256']), r.update(cells=[
            dict(r['cells'][0], cell_id=game['id'], attempts=[dict(classification='resolved', started_at=f'2026-12-31T0{index}:00:00Z')])
            for index, game in enumerate(old['games'])]))))
        status, answer = self.request(query='?version=all')
        self.assertEqual((status, answer['versions'], answer['suite']), (200, VERSIONS, SUITE))
        [player] = answer['players']
        shown = {game: sorted(one['suite'] for one in tries) for game, tries in player['games'].items()}
        both = {game['id'] for game in SUITE['games']} & {game['id'] for game in old['games']}
        self.assertEqual(shown, {game['id']: sorted([SUITE['version']] * (game['id'] in GAMES) + [old['version']] * (game['id'] in both))
                                 for game in SUITE['games'] if game['id'] in GAMES or game['id'] in both})
        self.assertNotIn('suite', self.players()[0]['games'][GAMES[0]][0])

    def test_what_the_ais_say_is_kept_but_never_published(self):
        def said(index, obstacle='The  reports\n hide it', **changes):
            return dict(dict(cell=GAMES[index], started_at=f'2027-01-01T01:0{index}:00.123456Z', feedback=[dict(
                category='state', severity='minor', intent='See it', obstacle=obstacle, suggestion='Show it', seconds=60.5, after_game=True)]), **changes)
        feedback = [said(0), said(1, started_at='2027-01-01T05:00:00Z'), said(2, obstacle=7), dict(cell=[]), 'nonsense']
        body = dict(name='Paul', result=self.result, feedback=feedback)
        for _ in range(2):  # The game sends everything again after its next game.
            self.assertEqual(self.request(json.dumps(body).encode()), (200, dict(ok=True, games=len(GAMES), feedback=1)))
        self.assertEqual(self.request(json.dumps(dict(body, feedback={'0': 1})).encode()), (200, dict(ok=True, games=len(GAMES))))
        self.assertNotIn('hide it', json.dumps([self.request(), self.request(query='?version=all')]))
        for key in ({}, {'X-Bench-Key': 'guess'}):
            self.assertEqual(self.request(query='?feedback=1', **key)[0], 403)
        (game,) = self.request(query='?feedback=1', **{'X-Bench-Key': 'key'})[1]['games']
        self.assertEqual((game['game'], game['model'], game['outcome'], [row['obstacle'] for row in game['feedback']]),
                         (GAMES[0], 'openai/gpt-5', 'won', ['The reports hide it']))
        self.assertNotIn('name', game)

    def test_unusable_results_are_refused_with_a_reason(self):
        cases = {
            'finished yet': lambda r: r.update(cells=[]),
            'outcome': lambda r: r['cells'][0].update(outcome='victory'),
            'valid time': lambda r: r['cells'][1].update(simulated_seconds='long'),
            'no valid time': lambda r: r['cells'][0].update(simulated_seconds=60),  # A win: no real one is that fast.
            'start time': lambda r: r['cells'][0].update(attempts=[]),
            'Update Dune City': lambda r: r['suite'].update(version='1.11.0'),
            'does not know': lambda r: r['suite'].update(manifest_sha256='0' * 64),
            'not know': lambda r: r['suite'].update(version='99.0.0'),
            'not on the leaderboard': lambda r: r['cells'][0].update(cell_id='smoke-atreides'),
            'model name': lambda r: r['harness'].update(model_id='<script>'),
            'reply failure': lambda r: [cell.update(outcome='reply_failure') for cell in r['cells']],
        }
        for reason, change in cases.items():
            with self.subTest(reason):
                status, answer = self.send(self.changed(change))
                self.assertEqual(status, 422)
                self.assertIn(reason, answer['error'])
        self.assertEqual(self.request(b'nonsense')[0], 400)
        self.assertEqual(self.send(name='<b>x</b>')[0], 422)
        self.assertEqual(self.send(Origin='https://example.test')[0], 403)
        self.assertEqual(self.request(b'x' * 1048577)[0], 413)
        self.assertEqual(self.players(), [])

    def test_too_many_results_are_held_back(self):
        limits = self.store.with_name('limits.json')
        self.send()
        state = json.loads(limits.read_text())
        self.assertNotIn('127.0.0.1', limits.read_text())
        limits.write_text(json.dumps(dict(state, attempts=state['attempts'] * 60)))
        self.assertEqual(self.send()[0], 429)


if __name__ == '__main__':
    unittest.main()
