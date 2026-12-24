#!/usr/bin/env python3
"""Build the Popular Custom Maps report from games.sqlite (read-only).

Counts custom single-player and network multiplayer sessions by map display name, along with
distinct identified human players (using the same installation-key and non-generic display-name
rules as usage_stats.py). Campaign scenarios and procedurally generated Random / Civilization Wars
map labels are excluded so real custom maps stand on their own.

Without --write-cache, prints the JSON report to stdout.
With --write-cache PATH, atomically writes PATH and PATH.gz (mode 0660) under a lock file,
shared with popular-maps.php.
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

from dunecity_campaigns import campaign_mission
from level9_leaderboard import iso, open_readonly, write_cache_atomic
from usage_stats import CONTENT_DIR, clean_map, mod_labeller, player_identities

SCHEMA_VERSION = 1
LIMIT = 200
CUSTOM_TYPES = ('single_custom', 'multiplayer')
GENERATED_RE = re.compile(
    r'(?:^|\s)(?:Random\s|Civilization Wars\s)'
    r'|^(?:SCEN|RWRK_|DCITY_|coop|campaign\d*$)'
    r'|^\d{4,}-\d{4,}$',
    re.I,
)
DIMS_IN_NAME_RE = re.compile(r'\b(\d{2,4})[xX](\d{2,4})\b')


def is_excluded_map(name: str) -> bool:
    if not name or name == 'Unknown map':
        return True
    if campaign_mission(name):
        return True
    return bool(GENERATED_RE.search(name))


def infer_dimensions(name: str, width: Any, height: Any) -> tuple[int | None, int | None]:
    try:
        w = int(width) if width is not None else 0
        h = int(height) if height is not None else 0
        if 8 <= w <= 2048 and 8 <= h <= 2048:
            return w, h
    except (TypeError, ValueError):
        pass
    match = DIMS_IN_NAME_RE.search(name)
    if match:
        w, h = int(match.group(1)), int(match.group(2))
        if 8 <= w <= 2048 and 8 <= h <= 2048:
            return w, h
    return None, None


def empty_period(since: str | None) -> dict[str, Any]:
    return {
        'since': since,
        'total_maps': 0,
        'total_plays': 0,
        'total_players': 0,
        'multiplayer_plays': 0,
        'multiplayer_players': 0,
        'single_plays': 0,
        'single_players': 0,
        'excluded_generated_plays': 0,
        'entries': [],
    }


def empty_report(generated: str, available: bool = True) -> dict[str, Any]:
    all_period = empty_period(None)
    return {
        'schema': SCHEMA_VERSION,
        'generated': generated,
        'available': available,
        'tracking_since': None,
        'limit': LIMIT,
        'periods': {
            'all': {k: v for k, v in all_period.items() if k != 'entries'},
            '90d': empty_period(None),
            '30d': empty_period(None),
        },
        'entries': [],
    }


def aggregate_period(
    rows: list[dict[str, Any]],
    identities: dict[str, frozenset[str]],
    since_ts: int | None,
) -> dict[str, Any]:
    by_map: dict[str, dict[str, Any]] = {}
    all_ids: set[str] = set()
    mp_ids: set[str] = set()
    sp_ids: set[str] = set()
    total_plays = mp_plays = sp_plays = excluded_plays = 0

    for row in rows:
        name = row['clean_name']
        if is_excluded_map(name):
            excluded_plays += 1
            continue
        found = identities.get(row['match_id'], frozenset())
        is_mp = row['game_type'] == 'multiplayer'
        total_plays += 1
        all_ids.update(found)
        if is_mp:
            mp_plays += 1
            mp_ids.update(found)
        else:
            sp_plays += 1
            sp_ids.update(found)

        entry = by_map.get(name)
        if entry is None:
            entry = {
                'map': name,
                'plays': 0,
                'multiplayer_plays': 0,
                'single_plays': 0,
                'unidentified_plays': 0,
                '_all_ids': set(),
                '_mp_ids': set(),
                '_sp_ids': set(),
                '_mods': collections.Counter(),
                'width': None,
                'height': None,
                '_last_ts': 0,
            }
            by_map[name] = entry

        entry['plays'] += 1
        if not found:
            entry['unidentified_plays'] += 1
        entry['_all_ids'].update(found)
        if is_mp:
            entry['multiplayer_plays'] += 1
            entry['_mp_ids'].update(found)
        else:
            entry['single_plays'] += 1
            entry['_sp_ids'].update(found)
        entry['_mods'][row['mod']] += 1
        ts = int(row['started_at'])
        if ts >= entry['_last_ts']:
            entry['_last_ts'] = ts
            if row['width'] is not None and row['height'] is not None:
                entry['width'] = row['width']
                entry['height'] = row['height']
        elif entry['width'] is None and row['width'] is not None:
            entry['width'] = row['width']
            entry['height'] = row['height']

    published: list[dict[str, Any]] = []
    for entry in by_map.values():
        top_mod = entry['_mods'].most_common(1)[0][0] if entry['_mods'] else 'vanilla'
        published.append({
            'map': entry['map'],
            'plays': entry['plays'],
            'players': len(entry['_all_ids']),
            'multiplayer_plays': entry['multiplayer_plays'],
            'multiplayer_players': len(entry['_mp_ids']),
            'single_plays': entry['single_plays'],
            'single_players': len(entry['_sp_ids']),
            'unidentified_plays': entry['unidentified_plays'],
            'width': entry['width'],
            'height': entry['height'],
            'top_mod': top_mod,
            'last_played': iso(entry['_last_ts']) if entry['_last_ts'] else None,
        })

    published.sort(key=lambda e: (-e['plays'], -e['players'], e['map'].casefold(), e['map']))
    return {
        'since': iso(since_ts) if since_ts is not None else None,
        'total_maps': len(published),
        'total_plays': total_plays,
        'total_players': len(all_ids),
        'multiplayer_plays': mp_plays,
        'multiplayer_players': len(mp_ids),
        'single_plays': sp_plays,
        'single_players': len(sp_ids),
        'excluded_generated_plays': excluded_plays,
        'entries': published[:LIMIT],
    }


def build_report(database: str, now: float | None = None, content_dir: str = CONTENT_DIR) -> dict[str, Any]:
    now_ts = int(time.time() if now is None else now)
    generated = iso(now_ts)
    if not os.path.isfile(database):
        return empty_report(generated, available=False)

    mod_label = mod_labeller(content_dir)
    connection = open_readonly(database)
    try:
        tables = {row[0] for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table'")}
        if 'analytics_matches' not in tables or 'analytics_players' not in tables:
            return empty_report(generated, available=False)

        player_columns = {row[1] for row in connection.execute('PRAGMA table_info(analytics_players)')}
        match_rows = [dict(r) for r in connection.execute(
            """
            SELECT match_id, started_at, game_type, map_name, mod_name,
                   json_extract(start_json, '$.map.width') AS width,
                   json_extract(start_json, '$.map.height') AS height
            FROM analytics_matches
            WHERE game_type IN ('single_custom', 'multiplayer')
              AND started_at IS NOT NULL
              AND started_at <= ?
              AND map_name IS NOT NULL
              AND TRIM(map_name) != ''
            """,
            (now_ts,),
        )]

        for row in match_rows:
            name = clean_map(row['map_name'])
            w, h = infer_dimensions(name, row['width'], row['height'])
            row['clean_name'] = name
            row['width'] = w
            row['height'] = h
            row['mod'] = mod_label(row['mod_name'])

        # Load human players for custom/multiplayer matches (plus all install-keyed human rows
        # across matches so name->install_key aliasing matches usage_stats.py).
        players: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
        if match_rows:
            match_ids = {r['match_id'] for r in match_rows}
            select_cols = (
                "match_id, controller, "
                + ("player_name" if 'player_name' in player_columns else "NULL AS player_name")
                + (", install_key" if 'install_key' in player_columns else "")
            )
            for prow in connection.execute(
                f"SELECT {select_cols} FROM analytics_players WHERE controller = 'human'"
            ):
                if prow['match_id'] in match_ids or ('install_key' in player_columns and prow['install_key']):
                    players[prow['match_id']].append(dict(prow))
    finally:
        connection.close()

    identities = player_identities(players, player_columns)
    first_ts = min((int(r['started_at']) for r in match_rows), default=None)

    all_agg = aggregate_period(match_rows, identities, first_ts)
    cutoff_90 = now_ts - 90 * 86400
    cutoff_30 = now_ts - 30 * 86400
    agg_90 = aggregate_period(
        [r for r in match_rows if int(r['started_at']) >= cutoff_90],
        identities,
        max(cutoff_90, first_ts) if first_ts is not None else None,
    )
    agg_30 = aggregate_period(
        [r for r in match_rows if int(r['started_at']) >= cutoff_30],
        identities,
        max(cutoff_30, first_ts) if first_ts is not None else None,
    )

    return {
        'schema': SCHEMA_VERSION,
        'generated': generated,
        'available': True,
        'tracking_since': iso(first_ts) if first_ts is not None else None,
        'limit': LIMIT,
        'periods': {
            'all': {k: v for k, v in all_agg.items() if k != 'entries'},
            '90d': agg_90,
            '30d': agg_30,
        },
        'entries': all_agg['entries'],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', nargs='?', default='/var/www/data/games.sqlite',
                        help='Path to games.sqlite (opened read-only)')
    parser.add_argument('--write-cache', type=Path,
                        help='Atomically write JSON and .gz cache files at this path')
    parser.add_argument('--lock-file', type=Path,
                        help='Optional lock file path when using --write-cache')
    args = parser.parse_args(argv)

    report = build_report(args.database)
    if args.write_cache:
        lock_path = args.lock_file or args.write_cache.with_name('popular-maps.lock')
        write_cache_atomic(report, args.write_cache, lock_path)
    else:
        json.dump(report, sys.stdout, separators=(',', ':'), ensure_ascii=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
