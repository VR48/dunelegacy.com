"""What the Dune City and Razor Missions campaign leaderboards share: reading campaign wins, telling
players apart and running as a cron job. Each board decides for itself which files are its missions."""
from __future__ import annotations
import argparse
import collections
import json
import os
from pathlib import Path
import sys
from typing import Any, Callable, Iterator, NamedTuple

from level9_leaderboard import (
    display_name,
    format_ai_label,
    iso,
    open_readonly,
    same_house,
    version_sort_key,
    write_cache_atomic,
)

LIMIT = 50
DIFFICULTIES = ('easiest', 'easy', 'normal', 'medium', 'hard', 'brutal', 'defend')
DIFFICULTY_ORDER = ('brutal', 'hard', 'medium', 'normal', 'easy', 'easiest', 'defend', 'mixed', 'unknown')
_DIFFICULTY_RANK = {name: i for i, name in enumerate(DIFFICULTY_ORDER)}


def difficulty_sort_key(value: str) -> tuple[int, str]:
    return (_DIFFICULTY_RANK.get(value, len(_DIFFICULTY_RANK)), value)


class Win(NamedTuple):
    match_id: str
    mission: Any            # what the board's own mission function returned
    reported_name: Any      # mission name sent by the client
    players: tuple          # one identity per winning person
    row: dict               # the columns every board publishes
    finished: float


def identity(person, keyed: bool, match_id: str) -> str:
    """The installation when the game reported one, else the display name (else the game)."""
    if keyed and person['install_key']:
        return 'install:' + person['install_key']
    name = display_name(person['player_name'], '').casefold()
    return 'name:' + name if name and name not in ('player', 'mobile') else 'match:' + match_id


def opponent_difficulty(people: list, humans: list) -> str | None:
    found = set()
    for bot in people:
        if bot['controller'] in ('human', 'spectator'):
            continue
        if any(bot['team'] is not None and bot['team'] == h['team'] for h in humans):
            continue
        value = (bot['ai_difficulty'] or bot['qbot_difficulty'] or '').strip().lower()
        found.add(value if value in DIFFICULTIES else 'unknown')
    return None if not found else next(iter(found)) if len(found) == 1 else 'mixed'


def campaign_wins(database: str, file_pattern: str, mission_of: Callable) -> Iterator[Win] | None:
    """Every finished campaign game won by a person on a mission file, or None without analytics.

    Only games the client reported as campaign games count: a Custom or Skirmish game on a mission map
    is not the campaign. mission_of(map_name, game_version) returns None for files that do not count.
    """
    if not os.path.isfile(database):
        return None
    connection = open_readonly(database)
    try:
        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        if 'analytics_matches' not in tables or 'analytics_players' not in tables:
            return None
        keyed = any(row[1] == 'install_key' for row in connection.execute('PRAGMA table_info(analytics_players)'))
        games = []
        for row in connection.execute(
                """SELECT match_id, started_at, ended_at, map_name, game_version, client_runtime,
                          duration_seconds,
                          json_extract(coalesce(end_json, start_json), '$.campaign.mission_name') AS mission_name
                   FROM analytics_matches
                   WHERE map_name LIKE ? AND game_type = 'campaign' AND outcome = 'finished'
                     AND duration_seconds IS NOT NULL AND duration_seconds > 0""", (file_pattern,)):
            mission = mission_of(row['map_name'], row['game_version'])
            if mission:
                games.append((row, mission))
        people: dict[str, list] = collections.defaultdict(list)
        ids = [row['match_id'] for row, _ in games]
        for start in range(0, len(ids), 400):
            batch = ids[start:start + 400]
            for person in connection.execute(
                    f"""SELECT match_id, player_name, house_slot, house_id, house_name, team,
                               controller, player_class, ai_type, ai_difficulty, ai_support,
                               qbot_difficulty, result{', install_key' if keyed else ''}
                        FROM analytics_players WHERE match_id IN ({','.join('?' * len(batch))})
                        ORDER BY match_id, slot""", batch):
                people[person['match_id']].append(person)
    finally:
        connection.close()
    return _wins(games, people, keyed)


def _wins(games, people, keyed) -> Iterator[Win]:
    for row, mission in games:
        players = people.get(row['match_id'], [])
        humans = [p for p in players if p['controller'] == 'human']
        winners = [h for h in humans if h['result'] == 'winner']
        if not winners:
            continue
        bots = [p for p in players if p['controller'] not in ('human', 'spectator')]
        same_house_ai = [b for b in bots if same_house(b, humans)]
        ai_labels = sorted({
            format_ai_label(b['player_class'], b['ai_type'], b['ai_difficulty'], b['ai_support'])
            for b in same_house_ai
        })
        finished = row['ended_at'] or row['started_at'] or 0
        yield Win(row['match_id'], mission, row['mission_name'],
                  tuple(dict.fromkeys(identity(h, keyed, row['match_id']) for h in winners)),
                  {'player': ' + '.join(dict.fromkeys(display_name(h['player_name']) for h in winners)),
                   'duration_seconds': int(row['duration_seconds']),
                   'difficulty': opponent_difficulty(players, humans),
                   'ai_assisted': bool(ai_labels),
                   'ai_assist': ai_labels,
                   'date': iso(finished) if finished else None,
                   'version': (row['game_version'] or '').strip() or None,
                   'runtime': (row['client_runtime'] or 'unknown').strip() or 'unknown'}, finished)


def _mission_id(number: int, mission: Any) -> str:
    if mission is None:
        return str(number)
    if isinstance(mission, tuple):
        return ':'.join(str(part) for part in mission)
    return str(mission)


class Board:
    """One table: a row per player with the highest mission they won and their fastest win of it.

    Also tracks per-(player, ai_assisted, ai_assist, version, difficulty) buckets so client-side
    enemy difficulty, Solo vs AI support, and game-version filters re-rank players accurately
    without losing a player's best run in another difficulty, mode, or version.
    """

    def __init__(self):
        self.best: dict[str, tuple] = {}
        self.won: dict[str, set] = collections.defaultdict(set)
        self.pids: dict[str, int] = {}
        self.bucket_best: dict[tuple, tuple] = {}
        self.bucket_won: dict[tuple, set[str]] = collections.defaultdict(set)

    def add(self, win: Win, number: int, entry: dict, mission: Any = None) -> None:
        """mission tells apart missions with the same number (the same mission of two houses)."""
        order = (-number, win.row['duration_seconds'], win.finished, win.match_id)
        mission_key = number if mission is None else mission
        mission_tag = _mission_id(number, mission)
        filter_key = (
            bool(win.row.get('ai_assisted')),
            tuple(win.row.get('ai_assist') or ()),
            win.row.get('version'),
            win.row.get('difficulty') or 'unknown',
        )
        for key in win.players:
            if key not in self.pids:
                self.pids[key] = len(self.pids)
            self.won[key].add(mission_key)
            if key not in self.best or order < self.best[key][0]:
                self.best[key] = (order, entry)
            bucket = (key, *filter_key)
            self.bucket_won[bucket].add(mission_tag)
            if bucket not in self.bucket_best or order < self.bucket_best[bucket][0]:
                self.bucket_best[bucket] = (order, entry)

    def rows(self) -> list[dict]:
        ranked = sorted(self.best.items(), key=lambda item: item[1][0])[:LIMIT]
        return [{**entry, 'missions_won': len(self.won[key])} for key, (_, entry) in ranked]

    def records(self) -> list[dict]:
        ranked = sorted(self.bucket_best.items(), key=lambda item: item[1][0])
        return [{**entry, 'pid': self.pids[bucket[0]], 'missions': sorted(self.bucket_won[bucket])}
                for bucket, (_, entry) in ranked]


def collect_filters(boards) -> tuple[list[str], list[str], list[str]]:
    versions: set[str] = set()
    ais: set[str] = set()
    difficulties: set[str] = set()
    for board in boards:
        for _, entry in board.bucket_best.values():
            if entry.get('version'):
                versions.add(entry['version'])
            for ai_name in entry.get('ai_assist') or ():
                ais.add(ai_name)
            difficulties.add(entry.get('difficulty') or 'unknown')
    return (
        sorted(versions, key=version_sort_key, reverse=True),
        sorted(ais),
        sorted(difficulties, key=difficulty_sort_key),
    )


def run(description: str, build: Callable[[str], dict], lock_name: str, argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument('database', nargs='?', default='/var/www/data/games.sqlite',
                        help='Path to games.sqlite (opened read-only)')
    parser.add_argument('--write-cache', type=Path, help='Atomically write JSON and .gz cache files at this path')
    parser.add_argument('--lock-file', type=Path, help='Optional lock file path when using --write-cache')
    args = parser.parse_args(argv)
    report = build(args.database)
    if args.write_cache:
        write_cache_atomic(report, args.write_cache, args.lock_file or args.write_cache.with_name(lock_name))
    else:
        json.dump(report, sys.stdout, separators=(',', ':'), ensure_ascii=True)
    return 0
