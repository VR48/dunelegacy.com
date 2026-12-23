"""The Dune City campaigns as the game reports them, shared by the leaderboard and the usage statistics.

Mission files are DCITY_<letter><number>. 1.0.890 shipped three nine-mission campaigns (D, U, S).
M is the sixteen-mission campaign of 1.0.889, which 1.0.890 still plays from older saves; before
1.0.889 the same M names were a different ten-mission set, so those games have no mission here.
Mission names come from each game's own report, so they stay right when a release changes the order.
"""
import re
from typing import NamedTuple


class Campaign(NamedTuple):
    id: str
    name: str
    missions: int
    since: tuple


CAMPAIGNS = {
    'D': Campaign('dunecity', 'DuneCity', 9, (1, 0, 889)),   # 1.0.889 test builds already had D, U and S
    'U': Campaign('urban-terror', 'Urban Terror', 9, (1, 0, 889)),
    'S': Campaign('city-sprawl', 'City Sprawl', 9, (1, 0, 889)),
    'M': Campaign('original', 'Original 16 missions (1.0.889)', 16, (1, 0, 889)),
}
MISSION_FILE = re.compile(r'(?:.*[/\\])?DCITY_([DUSM])(\d{2})(?:\.INI)?', re.I | re.S)


def version_tuple(value):
    match = re.fullmatch(r'(\d+)\.(\d+)\.(\d+)', (value or '').strip())
    return tuple(int(part) for part in match.groups()) if match else None


def campaign_mission(map_name):
    """(letter, number) of a campaign mission file from any release, else None."""
    match = MISSION_FILE.fullmatch(map_name or '')
    if not match:
        return None
    letter, number = match[1].upper(), int(match[2])
    return (letter, number) if 1 <= number <= CAMPAIGNS[letter].missions else None


def current_mission(map_name, version):
    """(letter, number) when the game's release had this mission set, else None."""
    mission = campaign_mission(map_name)
    if mission and (version_tuple(version) or (0,)) >= CAMPAIGNS[mission[0]].since:
        return mission
    return None


def mission_name(reported, number):
    """The mission name the game reported; it comes from the client, so it is bounded and cleaned."""
    text = reported if isinstance(reported, str) else ''
    return re.sub(r'[\x00-\x1f\x7f]', '', text).strip()[:60] or f'Mission {number}'
