#!/usr/bin/env python3
"""Build the vanilla Campaign Level 9 leaderboard from games.sqlite (read-only).

Without --write-cache, prints the JSON report to stdout.
With --write-cache PATH, atomically writes PATH and PATH.gz (mode 0660) under a lock file
so a daily cron job and level9.php can share the cache safely.
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import fcntl
import gzip
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import time
from typing import Any


SCHEMA_VERSION = 1
UTC = dt.timezone.utc
# Classic and Reworked campaign level 9 scenarios (mission 22, e.g. SCENA022, RWRK_SCENA022).
LEVEL9_MAP = re.compile(r'^(RWRK_)?SCEN([A-Z])022(?:\.INI)?$', re.I)
QUALIFYING_DIFFICULTIES = ('brutal', 'hard', 'medium')
DIFFICULTY_ORDER = {name: i for i, name in enumerate(QUALIFYING_DIFFICULTIES)}
QBOT_CLASS = re.compile(r'^qBot(Fighter|Support)?(Easiest|Easy|Medium|Hard|Brutal|Defend)$', re.I)
HOUSE_ORDER = ('Atreides', 'Harkonnen', 'Ordos', 'Fremen', 'Sardaukar', 'Mercenary', 'Rebels')
# Building-wipe wins in Dune II can finish with a stray enemy unit still alive; require either
# every opponent house defeated or at least this many enemy structures destroyed.
BUILDING_WIPE_MIN_STRUCTURES = 100
MOD_VALUES = ('vanilla', 'Vanilla', 'VANILLA')
GAME_TYPES = ('campaign', 'unknown')


def iso(timestamp: int | float) -> str:
    return dt.datetime.fromtimestamp(timestamp, UTC).isoformat()


def clean_map(value: str | None) -> str:
    return re.split(r'[/\\]', value or '')[-1].strip()[:120]


def display_name(value: str | None, default: str = 'Player') -> str:
    cleaned = ' '.join((value or '').replace('\x00', '').split())[:64]
    return cleaned or default


def format_ai_label(player_class: str | None, ai_type: str | None = None,
                    ai_difficulty: str | None = None, ai_support: Any = None) -> str:
    raw = (player_class or '').strip()
    match = QBOT_CLASS.fullmatch(raw)
    if match:
        role = match.group(1)
        diff = match.group(2).capitalize()
        if role:
            return f'QuantBot {role.capitalize()} {diff}'
        if ai_support:
            return f'QuantBot Support {diff}'
        return f'QuantBot {diff}'
    if raw.startswith('AIPlayer'):
        suffix = raw[len('AIPlayer'):].strip()
        return f'Classic AI {suffix}' if suffix else 'Classic AI'
    if raw == 'CampaignAIPlayer':
        return 'Campaign AI'
    if raw == 'SmartBot':
        return 'SmartBot'
    if raw:
        return raw[:48]
    kind = {'qbot': 'QuantBot', 'classic': 'Classic AI', 'campaign': 'Campaign AI',
            'smartbot': 'SmartBot', 'mentat': 'Mentat'}.get((ai_type or '').lower(), 'AI')
    diff = (ai_difficulty or '').strip().capitalize()
    return f'{kind} {diff}'.strip()


def open_readonly(database: str) -> sqlite3.Connection:
    uri = f'file:{Path(database).resolve()}?mode=ro'
    connection = sqlite3.connect(uri, uri=True, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute('PRAGMA query_only = ON')
    connection.execute('PRAGMA busy_timeout = 10000')
    return connection


def version_sort_key(value: str) -> tuple:
    match = re.fullmatch(r'(\d+)\.(\d+)\.(\d+)(.*)', value)
    if match:
        return (1, int(match.group(1)), int(match.group(2)), int(match.group(3)), match.group(4))
    return (0, value)


def empty_report(generated: str, available: bool = True) -> dict[str, Any]:
    return {
        'schema': SCHEMA_VERSION,
        'generated': generated,
        'available': available,
        'mod': 'vanilla',
        'difficulties': list(QUALIFYING_DIFFICULTIES),
        'houses': [],
        'ai_types': [],
        'versions': [],
        'entries': [],
    }


def same_house(bot: sqlite3.Row, humans: list[sqlite3.Row]) -> bool:
    for h in humans:
        if bot['house_slot'] is not None and h['house_slot'] is not None:
            if bot['house_slot'] == h['house_slot']:
                return True
        elif bot['house_id'] is not None and h['house_id'] is not None:
            if bot['house_id'] == h['house_id']:
                return True
    return False


_same_house = same_house


def _same_team(bot: sqlite3.Row, humans: list[sqlite3.Row]) -> bool:
    return any(
        bot['team'] is not None and h['team'] is not None
        and bot['team'] == h['team']
        for h in humans
    )


def build_leaderboard(database: str, now: float | None = None) -> dict[str, Any]:
    generated = iso(time.time() if now is None else now)
    if not os.path.isfile(database):
        return empty_report(generated, available=False)

    connection = open_readonly(database)
    try:
        tables = {row[0] for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table'")}
        if 'analytics_matches' not in tables or 'analytics_players' not in tables:
            return empty_report(generated, available=False)

        # Uses analytics_matches_mode_idx(game_type, mod_name) directly.
        match_rows = connection.execute(
            """
            SELECT m.match_id, m.started_at, m.ended_at, m.game_type, m.map_name,
                   m.mod_name, m.game_version, m.client_runtime,
                   m.duration_seconds, m.duration_cycles,
                   (m.start_json IS NOT NULL) AS has_start
            FROM analytics_matches AS m
            WHERE m.game_type IN ('campaign', 'unknown')
              AND m.mod_name IN ('vanilla', 'Vanilla', 'VANILLA')
              AND m.outcome = 'finished'
              AND m.duration_seconds IS NOT NULL
              AND m.duration_seconds > 0
            ORDER BY m.duration_seconds ASC, m.ended_at ASC, m.match_id ASC
            """
        ).fetchall()

        level9_matches = []
        for row in match_rows:
            name = clean_map(row['map_name'])
            map_match = LEVEL9_MAP.fullmatch(name)
            if map_match:
                level9_matches.append((row, name, bool(map_match.group(1))))

        if not level9_matches:
            return empty_report(generated, available=True)

        players_by_match: dict[str, list[sqlite3.Row]] = collections.defaultdict(list)
        ids = [row['match_id'] for row, _, _ in level9_matches]
        for start in range(0, len(ids), 400):
            batch = ids[start:start + 400]
            placeholders = ','.join('?' * len(batch))
            for prow in connection.execute(
                f"""
                SELECT match_id, slot, player_name, house_slot, house_id, house_name,
                       team, controller, player_class, ai_type, ai_difficulty,
                       ai_support, qbot_difficulty, result,
                       final_credits, spice_harvested, units_built, structures_built,
                       units_destroyed, structures_destroyed, units_lost, structures_lost,
                       military_value
                FROM analytics_players
                WHERE match_id IN ({placeholders})
                ORDER BY match_id, slot
                """,
                batch,
            ):
                players_by_match[prow['match_id']].append(prow)
    finally:
        connection.close()

    entries: list[dict[str, Any]] = []
    seen_houses: set[str] = set()
    seen_ais: set[str] = set()
    seen_versions: set[str] = set()

    for row, map_name, is_reworked in level9_matches:
        people = players_by_match.get(row['match_id'], [])
        humans = [p for p in people if p['controller'] == 'human']
        if not humans or not any(h['result'] == 'winner' for h in humans):
            continue

        bots = [p for p in people if p['controller'] not in ('human', 'spectator')]
        same_house_ai: list[sqlite3.Row] = []
        allied_ai: list[sqlite3.Row] = []
        opponents: list[sqlite3.Row] = []
        for bot in bots:
            if _same_house(bot, humans):
                same_house_ai.append(bot)
            elif _same_team(bot, humans):
                allied_ai.append(bot)
            else:
                opponents.append(bot)

        if not opponents:
            continue

        opp_diffs = {
            (o['ai_difficulty'] or o['qbot_difficulty'] or '').strip().lower()
            for o in opponents
        }
        if len(opp_diffs) != 1:
            continue
        difficulty = next(iter(opp_diffs))
        if difficulty not in DIFFICULTY_ORDER:
            continue

        # Take primary winning human's house stats once (co-op/same-house rows repeat house totals).
        winner_humans = [h for h in humans if h['result'] == 'winner']
        primary = winner_humans[0]
        structures_destroyed = int(primary['structures_destroyed'] or 0)
        alive_opponents = [o for o in opponents if o['result'] != 'defeated']
        if alive_opponents and structures_destroyed < BUILDING_WIPE_MIN_STRUCTURES:
            # Exclude instant-win/cheat or non-conquest endings where enemy bases were never cleared.
            continue

        # Deduplicate opponent houses before summing enemy totals.
        enemy_houses: dict[tuple[Any, Any], sqlite3.Row] = {}
        for index, opp in enumerate(opponents):
            key = (opp['house_slot'], opp['house_id']) if opp['house_slot'] is not None else ('idx', index)
            if key not in enemy_houses:
                enemy_houses[key] = opp

        enemy_spice = sum(int(o['spice_harvested'] or 0) for o in enemy_houses.values())
        enemy_units_built = sum(int(o['units_built'] or 0) for o in enemy_houses.values())
        enemy_structures_built = sum(int(o['structures_built'] or 0) for o in enemy_houses.values())
        enemy_units_lost = sum(int(o['units_lost'] or 0) for o in enemy_houses.values())
        enemy_structures_lost = sum(int(o['structures_lost'] or 0) for o in enemy_houses.values())

        ai_labels = sorted({
            format_ai_label(b['player_class'], b['ai_type'], b['ai_difficulty'], b['ai_support'])
            for b in same_house_ai
        })
        ai_assisted = bool(ai_labels)
        for ai_name in ai_labels:
            seen_ais.add(ai_name)

        house_name = display_name(primary['house_name'], 'Unknown')
        seen_houses.add(house_name)

        player_names = []
        for h in winner_humans:
            pname = display_name(h['player_name'])
            if pname not in player_names:
                player_names.append(pname)

        finished_ts = row['ended_at'] or row['started_at']
        wall_seconds = None
        if (row['has_start'] and row['started_at'] is not None
                and row['ended_at'] is not None and row['ended_at'] >= row['started_at']):
            wall_seconds = int(row['ended_at'] - row['started_at'])

        version = (row['game_version'] or '').strip() or None
        if version:
            seen_versions.add(version)

        entries.append({
            'player': ' + '.join(player_names),
            'house': house_name,
            'map': map_name,
            'reworked': is_reworked,
            'difficulty': difficulty,
            'opponents': len(enemy_houses),
            'ai_assisted': ai_assisted,
            'ai_assist': ai_labels,
            'duration_seconds': int(row['duration_seconds']),
            'wall_seconds': wall_seconds,
            'units_built': int(primary['units_built'] or 0),
            'structures_built': int(primary['structures_built'] or 0),
            'units_destroyed': int(primary['units_destroyed'] or 0),
            'structures_destroyed': structures_destroyed,
            'units_lost': int(primary['units_lost'] or 0),
            'structures_lost': int(primary['structures_lost'] or 0),
            'spice_harvested': int(primary['spice_harvested'] or 0),
            'enemy_spice_harvested': enemy_spice,
            'enemy_units_built': enemy_units_built,
            'enemy_structures_built': enemy_structures_built,
            'enemy_units_lost': enemy_units_lost,
            'enemy_structures_lost': enemy_structures_lost,
            'date': iso(finished_ts) if finished_ts is not None else None,
            'version': version,
            'runtime': (row['client_runtime'] or 'unknown').strip() or 'unknown',
            '_sort_ts': finished_ts or 0,
            '_sort_id': row['match_id'],
        })

    entries.sort(key=lambda e: (e['duration_seconds'], e['_sort_ts'], e['_sort_id']))
    for entry in entries:
        entry.pop('_sort_ts', None)
        entry.pop('_sort_id', None)

    house_rank = {h: i for i, h in enumerate(HOUSE_ORDER)}
    houses = sorted(seen_houses, key=lambda h: (house_rank.get(h, len(house_rank)), h))

    return {
        'schema': SCHEMA_VERSION,
        'generated': generated,
        'available': True,
        'mod': 'vanilla',
        'difficulties': list(QUALIFYING_DIFFICULTIES),
        'houses': houses,
        'ai_types': sorted(seen_ais),
        'versions': sorted(seen_versions, key=version_sort_key, reverse=True),
        'entries': entries,
    }


def write_cache_atomic(report: dict[str, Any], cache_path: Path, lock_path: Path) -> None:
    os.umask(0o007)
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(report, separators=(',', ':'), ensure_ascii=True).encode('utf-8')
    compressed = gzip.compress(body, compresslevel=6)
    pid = os.getpid()

    with lock_path.open('a+b') as lock_file:
        try:
            lock_path.chmod(0o660)
        except OSError:
            pass
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
        try:
            tmp_json = cache_path.with_name(f'{cache_path.name}.tmp.{pid}')
            tmp_gz = cache_path.with_name(f'{cache_path.name}.gz.tmp.{pid}')
            try:
                tmp_json.write_bytes(body)
                try:
                    tmp_json.chmod(0o660)
                except OSError:
                    pass
                os.replace(tmp_json, cache_path)

                tmp_gz.write_bytes(compressed)
                try:
                    tmp_gz.chmod(0o660)
                except OSError:
                    pass
                os.replace(tmp_gz, cache_path.with_name(f'{cache_path.name}.gz'))
            finally:
                for leftover in (tmp_json, tmp_gz):
                    try:
                        leftover.unlink(missing_ok=True)
                    except OSError:
                        pass
        finally:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', nargs='?', default='/var/www/data/games.sqlite',
                        help='Path to games.sqlite (opened read-only)')
    parser.add_argument('--write-cache', type=Path,
                        help='Atomically write JSON and .gz cache files at this path')
    parser.add_argument('--lock-file', type=Path,
                        help='Optional lock file path when using --write-cache')
    args = parser.parse_args(argv)

    report = build_leaderboard(args.database)
    if args.write_cache:
        lock_path = args.lock_file or args.write_cache.with_name('level9-leaderboard.lock')
        write_cache_atomic(report, args.write_cache, lock_path)
    else:
        json.dump(report, sys.stdout, separators=(',', ':'), ensure_ascii=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
