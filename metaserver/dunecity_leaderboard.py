#!/usr/bin/env python3
"""Build the Dune City campaign leaderboards from games.sqlite (read-only).

Each campaign has its own board, because mission numbers only compare within one campaign.
One row per player and campaign: the highest mission they have won and their fastest win of it.
Players are ranked by that mission (highest first), then by in-game time (fastest first), so a board
means something before anyone has won the last mission. The top 50 of each are published.

Without --write-cache, prints the JSON report to stdout.
With --write-cache PATH, atomically writes PATH and PATH.gz (mode 0660) under a lock file,
shared with dunecity-leaderboard.php.
"""
from __future__ import annotations
import time
from typing import Any

from campaign_leaderboard import LIMIT, Board, campaign_wins, collect_filters, run
from dunecity_campaigns import CAMPAIGNS, current_mission, mission_name
from level9_leaderboard import iso

SCHEMA_VERSION = 1


def build_leaderboard(database: str, now: float | None = None) -> dict[str, Any]:
    wins = campaign_wins(database, '%DCITY_%', current_mission)
    boards = {letter: Board() for letter in CAMPAIGNS}
    for win in wins or ():
        letter, number = win.mission
        boards[letter].add(win, number, {'campaign': CAMPAIGNS[letter].id, 'mission': number,
                                         'mission_name': mission_name(win.reported_name, number), **win.row})
    versions, ai_types, difficulties = collect_filters(boards.values())
    return {'schema': SCHEMA_VERSION, 'generated': iso(time.time() if now is None else now),
            'available': wins is not None, 'limit': LIMIT,
            'difficulties': difficulties, 'versions': versions, 'ai_types': ai_types,
            'campaigns': [{'id': c.id, 'name': c.name, 'missions': c.missions, 'players': len(boards[letter].best)}
                          for letter, c in CAMPAIGNS.items()],
            'entries': [row for board in boards.values() for row in board.rows()],
            'records': [record for board in boards.values() for record in board.records()]}


if __name__ == '__main__':
    raise SystemExit(run(__doc__, build_leaderboard, 'dunecity-leaderboard.lock'))
