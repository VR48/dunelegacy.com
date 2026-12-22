#!/usr/bin/env python3
"""Build the DuneCity Campaign leaderboard from games.sqlite (read-only).

Only games the client reported as campaign games count: a Custom or Skirmish game on a mission map is
not the campaign. One row per player: the highest DuneCity mission they have won and their fastest win of it.
Players are ranked by that mission (highest first), then by in-game time (fastest first), so the
board means something before anyone has won the last mission. The top 50 are published.

Without --write-cache, prints the JSON report to stdout.
With --write-cache PATH, atomically writes PATH and PATH.gz (mode 0660) under a lock file,
shared with dunecity-leaderboard.php.
"""
from __future__ import annotations
import argparse
import collections
import json
import os
from pathlib import Path
import re
import sys
import time
from typing import Any

from level9_leaderboard import clean_map, display_name, iso, open_readonly, write_cache_atomic

SCHEMA_VERSION = 1
LIMIT = 50
# The sixteen-mission campaign shipped in 1.0.889; earlier DCITY_M games were a different
# ten-mission set, so a mission number from them is not the same map and never ranks.
MISSION_SET_VERSION = (1, 0, 889)
MISSIONS = ('Frontier Outpost', 'Alley Brawl', 'Three-Way Foothold', 'Three Districts',
            'Basin Expansion', 'Street Fight', 'Five Strongholds', 'Urban Encirclement',
            'Six-House Scramble', 'Metropolis Siege', 'Seven Houses', 'Megacity War',
            'Arrakis Ascendant', 'Imperial Street Fight', 'Last Stand of the Duke', 'Siege of Arrakeen')
MISSION_MAP = re.compile(r'DCITY_M(\d{2})(?:\.INI)?', re.I)
DIFFICULTIES = ('easiest', 'easy', 'medium', 'hard', 'brutal', 'defend')


def version_tuple(value: str | None) -> tuple[int, ...] | None:
    match = re.fullmatch(r'(\d+)\.(\d+)\.(\d+)', (value or '').strip())
    return tuple(int(part) for part in match.groups()) if match else None


def mission_number(map_name: str | None, version: str | None) -> int | None:
    match = MISSION_MAP.fullmatch(clean_map(map_name))
    if not match or (version_tuple(version) or (0,)) < MISSION_SET_VERSION:
        return None
    number = int(match[1])
    return number if 1 <= number <= len(MISSIONS) else None


def empty_report(generated: str, available: bool = True) -> dict[str, Any]:
    return {'schema': SCHEMA_VERSION, 'generated': generated, 'available': available,
            'missions': list(MISSIONS), 'since_version': '.'.join(map(str, MISSION_SET_VERSION)),
            'limit': LIMIT, 'players': 0, 'entries': []}


def identity(person, keyed: bool, match_id: str) -> str:
    """The installation when the game reported one, else the display name (else the game)."""
    if keyed and person['install_key']:
        return 'install:' + person['install_key']
    name = display_name(person['player_name'], '').casefold()
    return 'name:' + name if name and name not in ('player', 'mobile') else 'match:' + match_id


def opponent_difficulty(people: list, humans: list) -> str | None:
    found = set()
    for bot in people:
        if bot['controller'] == 'human':
            continue
        if any(bot['team'] is not None and bot['team'] == h['team'] for h in humans):
            continue
        value = (bot['ai_difficulty'] or bot['qbot_difficulty'] or '').strip().lower()
        found.add(value if value in DIFFICULTIES else 'unknown')
    return None if not found else next(iter(found)) if len(found) == 1 else 'mixed'


def build_leaderboard(database: str, now: float | None = None) -> dict[str, Any]:
    generated = iso(time.time() if now is None else now)
    if not os.path.isfile(database):
        return empty_report(generated, available=False)
    connection = open_readonly(database)
    try:
        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        if 'analytics_matches' not in tables or 'analytics_players' not in tables:
            return empty_report(generated, available=False)
        keyed = any(row[1] == 'install_key' for row in connection.execute('PRAGMA table_info(analytics_players)'))
        wins = []
        for row in connection.execute(
                """SELECT match_id, started_at, ended_at, map_name, game_version, client_runtime,
                          duration_seconds
                   FROM analytics_matches
                   WHERE map_name LIKE '%DCITY_M%' AND game_type = 'campaign' AND outcome = 'finished'
                     AND duration_seconds IS NOT NULL AND duration_seconds > 0"""):
            number = mission_number(row['map_name'], row['game_version'])
            if number:
                wins.append((row, number))
        people: dict[str, list] = collections.defaultdict(list)
        ids = [row['match_id'] for row, _ in wins]
        for start in range(0, len(ids), 400):
            batch = ids[start:start + 400]
            for person in connection.execute(
                    f"""SELECT match_id, player_name, house_name, team, controller, ai_difficulty,
                               qbot_difficulty, result{', install_key' if keyed else ''}
                        FROM analytics_players WHERE match_id IN ({','.join('?' * len(batch))})
                        ORDER BY match_id, slot""", batch):
                people[person['match_id']].append(person)
    finally:
        connection.close()

    best: dict[str, dict[str, Any]] = {}
    won: dict[str, set[int]] = collections.defaultdict(set)
    for row, number in wins:
        players = people.get(row['match_id'], [])
        humans = [p for p in players if p['controller'] == 'human']
        winners = [h for h in humans if h['result'] == 'winner']
        if not winners:
            continue
        finished = row['ended_at'] or row['started_at'] or 0
        entry = {'player': ' + '.join(dict.fromkeys(display_name(h['player_name']) for h in winners)),
                 'mission': number, 'mission_name': MISSIONS[number - 1],
                 'duration_seconds': int(row['duration_seconds']),
                 'difficulty': opponent_difficulty(players, humans),
                 'date': iso(finished) if finished else None,
                 'version': (row['game_version'] or '').strip() or None,
                 'runtime': (row['client_runtime'] or 'unknown').strip() or 'unknown',
                 '_sort': (-number, int(row['duration_seconds']), finished, row['match_id'])}
        for key in dict.fromkeys(identity(h, keyed, row['match_id']) for h in winners):
            won[key].add(number)
            if key not in best or entry['_sort'] < best[key]['_sort']:
                best[key] = entry

    ranked = sorted(best.items(), key=lambda item: item[1]['_sort'])
    entries = []
    for key, entry in ranked[:LIMIT]:
        entry = {k: v for k, v in entry.items() if k != '_sort'}
        entry['missions_won'] = len(won[key])
        entries.append(entry)
    report = empty_report(generated)
    report['players'] = len(ranked)
    report['entries'] = entries
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', nargs='?', default='/var/www/data/games.sqlite',
                        help='Path to games.sqlite (opened read-only)')
    parser.add_argument('--write-cache', type=Path, help='Atomically write JSON and .gz cache files at this path')
    parser.add_argument('--lock-file', type=Path, help='Optional lock file path when using --write-cache')
    args = parser.parse_args(argv)
    report = build_leaderboard(args.database)
    if args.write_cache:
        write_cache_atomic(report, args.write_cache,
                           args.lock_file or args.write_cache.with_name('dunecity-leaderboard.lock'))
    else:
        json.dump(report, sys.stdout, separators=(',', ':'), ensure_ascii=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
