#!/usr/bin/env python3
"""Bring the current Dune Bench games from a Dune City commit to the website.

    python3 scripts/import-dune-bench.py --game GAME_CHECKOUT --commit FULL_SHA [--keep GAME ...]

It writes what the leaderboard accepts and shows (metaserver/dune-bench-suite.json) and the guide for coding agents
(website/dune-bench/AGENTS.md). The version shown until now joins metaserver/dune-bench-older-suites.json: its results
stay in the leaderboard's list of versions, and games still sent for it count there. QuantBot's reference games come
from the game's publish-controls.py; this checks that they belong to the same suite. Merge the result before the game
release that has the suite, or its results are refused.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DOCS = 'https://github.com/dunecity-project/dunecity/blob/main/docs/dune-bench/'
CURRENT, OLDER = ROOT / 'metaserver/dune-bench-suite.json', ROOT / 'metaserver/dune-bench-older-suites.json'
# How few AIs win a game, which decides the points for a win (WIN in website/js/dune-bench.js). On 2 January 2027 about three in
# four of the AIs on the leaderboard had won those with a 1, two in five those with a 2 and one in seven those with a 3. A game
# keeps its weight, or every score with it would move; a new game gets one here.
WEIGHTS = {
    'penny-easy': 1, 'penny-medium': 1, 'bottleneck-brutal': 1,
    'penny-hard': 2, 'penny-brutal': 2, 'ferryman-brutal': 2,
    'tuono-orac-brutal': 3, 'sardaukar-outpost-brutal': 3, 'all-against-atreides-hard': 3,
    # Only in older versions.
    'moshpit-easiest': 1, 'chvrches-easy': 1, 'alkozeltser-easy': 1, 'tuono-orac-medium': 1, 'ferryman-medium': 1,
    'tuono-orac-hard': 2, 'alkozeltser-medium': 3, 'alkozeltser-hard': 3, 'prometh-hard': 3,
}


def describe(manifest_bytes, source):
    """What the leaderboard has to know of one version: every game with QuantBot's own result."""
    manifest = json.loads(manifest_bytes)
    cells = {cell['id']: cell for cell in manifest['cells']}
    games = []
    for tier in manifest['player_tests']:
        if tier not in cells:
            continue
        if tier not in WEIGHTS:
            raise SystemExit(f'{tier} has no weight yet: add it to WEIGHTS')
        cell = cells[tier]
        enemies = [side for side in cell['roster'] if side['controller'] != 'seat']
        games.append(dict(id=tier, map=cell['map']['name'].split(' - ')[-1], level=cell['difficulty'], enemies=len(enemies),
                          allied=len(enemies) > 1 and len({side['team'] for side in enemies}) == 1,
                          ai_player=enemies[0]['controller'] == 'ai-player',
                          limit=cell['time_limit_seconds'], weight=WEIGHTS[tier],
                          quantbot=dict(outcome=cell['expected_control']['outcome'],
                                        seconds=round(cell['expected_control']['simulated_seconds'], 1))))
    return dict(version=manifest['suite_version'], sha256=hashlib.sha256(manifest_bytes).hexdigest(), source=source, games=games)


def settings(manifest_bytes, game):
    """Everything that decides how a game goes; not where its map file lies or how QuantBot did."""
    cell = next((cell for cell in json.loads(manifest_bytes)['cells'] if cell['id'] == game), None)
    return cell and {**{key: cell[key] for key in cell if key not in ('tiers', 'expected_control')},
                     'map': {key: cell['map'][key] for key in ('name', 'sha256')}}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--game', required=True, type=Path, help='a checkout of the Dune City repository')
    parser.add_argument('--commit', required=True, help='the full commit the game release is built from')
    parser.add_argument('--keep', action='append', default=[], metavar='GAME',
                        help='a game whose results of the version before still count: its settings are the same, and '
                             'nothing that plays in it changed since')
    options = parser.parse_args()
    if not re.fullmatch(r'[0-9a-f]{40}', options.commit):
        parser.error('--commit takes a full commit')

    def git(*arguments):
        return subprocess.run(['git', '-C', str(options.game), *arguments], check=True, capture_output=True).stdout

    folder = 'benchmarks/dune-bench/'
    versions = re.findall(r'^' + folder + r'(\d+\.\d+\.\d+)\.json$', git('ls-tree', '--name-only', options.commit, folder).decode(), re.M)
    version = max(versions, key=lambda text: tuple(map(int, text.split('.'))))
    manifest_bytes = git('show', f'{options.commit}:{folder}{version}.json')
    manifest = json.loads(manifest_bytes)
    records = ROOT / 'website/bench-results/controls/dune-bench' / version / 'index.json'
    if hashlib.sha256(records.read_bytes()).hexdigest() != manifest['control_reference']['sha256']:
        raise SystemExit(f'{records} is not the index of suite {version}; run publish-controls.py --site first')

    def older(suite):
        """An older suite with the fields this script writes today. A published manifest never changes."""
        fresh = describe(git('show', f"{options.commit}:{folder}{suite['version']}.json"), suite['source'])
        also = {game['id']: game['also'] for game in suite['games'] if 'also' in game}
        return {**fresh, 'games': [{**game, 'also': also[game['id']]} if game['id'] in also else game for game in fresh['games']]}

    suite = describe(manifest_bytes, options.commit)
    before = [older(known) for known in [json.loads(CURRENT.read_text()), *json.loads(OLDER.read_text())]
              if known['version'] != version]
    for kept in options.keep:
        last = git('show', f"{options.commit}:{folder}{before[0]['version']}.json")
        if settings(last, kept) is None or settings(last, kept) != settings(manifest_bytes, kept):
            raise SystemExit(f"{kept} is not the same game in {before[0]['version']} and {version}")
        game, was = ([game for game in known['games'] if game['id'] == kept][0] for known in (suite, before[0]))
        game['also'] = [before[0]['version'], *was.get('also', [])]
    CURRENT.write_text(json.dumps(suite, indent=1) + '\n')
    OLDER.write_text(json.dumps(before, indent=1) + '\n')

    guide = git('show', f'{options.commit}:docs/dune-bench/AGENTS.md').decode()
    guide = re.sub(r'\]\((?!https?:|#)', '](' + DOCS, guide)   # its neighbours are only in the game repository
    (ROOT / 'website/dune-bench/AGENTS.md').write_text(guide)
    print(f"Dune Bench {version} from {options.commit[:9]}: {len(suite['games'])} games; older versions: {', '.join(known['version'] for known in before)}")


if __name__ == '__main__':
    main()
