#!/usr/bin/env python3
"""Build the Razor Missions campaign leaderboards from games.sqlite (read-only).

Razor Missions has five sets of campaigns. In a set, each house has its own nine missions, in files
named <set>_<house letter><01-09>. Every set gets a board for all its houses and one per house. One row
per player and board: the highest mission they have won and their fastest win of it, then the number of
different missions won. The top 50 of each are published.

Without --write-cache, prints the JSON report to stdout.
With --write-cache PATH, atomically writes PATH and PATH.gz (mode 0660) under a lock file,
shared with razor-leaderboard.php.
"""
from __future__ import annotations
import re
import time
from typing import Any, NamedTuple

from campaign_leaderboard import LIMIT, Board, campaign_wins, collect_filters, run
from dunecity_campaigns import version_tuple
from level9_leaderboard import iso

SCHEMA_VERSION = 1
MISSIONS = 9
HOUSES = {'A': 'Atreides', 'O': 'Ordos', 'H': 'Harkonnen', 'F': 'Fremen', 'S': 'Sardaukar'}


class Set(NamedTuple):
    id: str
    name: str
    houses: str
    since: tuple


# The sets of the game's RazorMissionsCampaign::kSets. RAZOR_M01 to M10 of 1.0.893 and earlier were
# other maps, not missions of the hack; the pattern below leaves them out.
SETS = {
    'RAZOR': Set('razor', 'Razor Missions', 'AOHFS', (1, 0, 895)),
    'RAZOR2': Set('missions-2', 'Missions 2', 'AH', (1, 0, 899)),
    'RAZORO': Set('origins', 'Origins', 'AOH', (1, 0, 899)),
    'RAZORD': Set('dynasty', 'Dynasty', 'AOH', (1, 0, 899)),
    'RAZORR': Set('remix', 'Remix', 'AOHF', (1, 0, 899)),
}
MISSION_FILE = re.compile(r'(?:.*[/\\])?(RAZOR[2ODR]?)_([AOHFS])0([1-9])(?:\.INI)?', re.I | re.S)


def mission_of(map_name, version):
    """(set prefix, house letter, number) of a mission of the hack, else None."""
    match = MISSION_FILE.fullmatch(map_name or '')
    if not match:
        return None
    prefix, letter = match[1].upper(), match[2].upper()
    found = SETS[prefix]
    if letter not in found.houses or (version_tuple(version) or (0,)) < found.since:
        return None
    return prefix, letter, int(match[3])


def build_leaderboard(database: str, now: float | None = None) -> dict[str, Any]:
    wins = campaign_wins(database, '%RAZOR%', mission_of)
    boards = {(prefix, letter): Board() for prefix, found in SETS.items() for letter in ('', *found.houses)}
    for win in wins or ():
        prefix, letter, number = win.mission
        for board in ('', letter):
            boards[prefix, board].add(win, number, {
                'campaign': SETS[prefix].id, 'board': HOUSES[board].lower() if board else 'all',
                'house': HOUSES[letter], 'mission': number, **win.row}, (letter, number))
    versions, ai_types, difficulties = collect_filters(boards.values())
    return {'schema': SCHEMA_VERSION, 'generated': iso(time.time() if now is None else now),
            'available': wins is not None, 'limit': LIMIT,
            'difficulties': difficulties, 'versions': versions, 'ai_types': ai_types,
            'campaigns': [{'id': found.id, 'name': found.name, 'missions': MISSIONS,
                           'boards': [{'id': 'all', 'missions': MISSIONS * len(found.houses),
                                       'players': len(boards[prefix, ''].best)}] +
                                     [{'id': HOUSES[letter].lower(), 'house': HOUSES[letter], 'missions': MISSIONS,
                                       'players': len(boards[prefix, letter].best)} for letter in found.houses]}
                          for prefix, found in SETS.items()],
            'entries': [row for board in boards.values() for row in board.rows()],
            'records': [record for board in boards.values() for record in board.records()]}


if __name__ == '__main__':
    raise SystemExit(run(__doc__, build_leaderboard, 'razor-leaderboard.lock'))
