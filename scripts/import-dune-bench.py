#!/usr/bin/env python3
"""Bring the current Dune Bench games from a Dune City commit to the website.

    python3 scripts/import-dune-bench.py --game GAME_CHECKOUT --commit FULL_SHA

It writes what the leaderboard accepts and shows (metaserver/dune-bench-suite.json) and the guide for coding agents
(website/dune-bench/AGENTS.md). QuantBot's reference games come from the game's publish-controls.py; this checks that
they belong to the same suite. Merge the result before the game release that has the suite, or its results are refused.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DOCS = 'https://github.com/dunecity-project/dunecity/blob/main/docs/dune-bench/'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--game', required=True, type=Path, help='a checkout of the Dune City repository')
    parser.add_argument('--commit', required=True, help='the full commit the game release is built from')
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

    cells = {cell['id']: cell for cell in manifest['cells']}
    tests = {tier: [cell for cell in cells if tier in cells[cell]['tiers']] for tier in manifest['player_tests']}
    games = []
    for tier in manifest['player_tests']:
        if tier not in cells:
            continue
        cell = cells[tier]
        enemies = [side for side in cell['roster'] if side['controller'] != 'seat']
        games.append(dict(id=tier, map=cell['map']['name'].split(' - ')[-1], level=cell['difficulty'], enemies=len(enemies),
                          allied=len(enemies) > 1 and len({side['team'] for side in enemies}) == 1,
                          ai_player=enemies[0]['controller'] == 'ai-player',
                          limit=cell['time_limit_seconds'],
                          quantbot=dict(outcome=cell['expected_control']['outcome'],
                                        seconds=round(cell['expected_control']['simulated_seconds'], 1))))
    suite = dict(version=version, sha256=hashlib.sha256(manifest_bytes).hexdigest(), source=options.commit,
                 tests={tier: ids for tier, ids in tests.items() if tier not in cells}, games=games)
    (ROOT / 'metaserver/dune-bench-suite.json').write_text(json.dumps(suite, indent=1) + '\n')

    guide = git('show', f'{options.commit}:docs/dune-bench/AGENTS.md').decode()
    guide = re.sub(r'\]\((?!https?:|#)', '](' + DOCS, guide)   # its neighbours are only in the game repository
    (ROOT / 'website/dune-bench/AGENTS.md').write_text(guide)
    print(f'Dune Bench {version} from {options.commit[:9]}: {len(games)} games, '
          + ', '.join(f'{tier} {len(ids)}' for tier, ids in suite['tests'].items()))


if __name__ == '__main__':
    main()
