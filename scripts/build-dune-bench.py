#!/usr/bin/env python3
"""Build the public Dune Bench snapshot from read-only agent-seat result folders.

Only the predeclared eight-cell, no-starting-army ladder is ranked. Other
settings, calibration runs and repeated AWS checks never change its denominator.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
from statistics import median
import warnings
from zoneinfo import ZoneInfo

SITE = Path(__file__).resolve().parents[1]
MAP = 'size=64,base=medium,army=0,city=0,seed=7301,tech=9,credits=3000,symmetric=1'
MODELS = {
    'claude-sonnet-5-5': ('Claude Sonnet 5.5', 'subscription'),
    'claude-haiku-5-5': ('Claude Haiku 5.5', 'subscription'),
    'openai-codex/gpt-6.1-sol': ('GPT-6.1 Sol', 'subscription'),
    'MiniMax-M4': ('MiniMax M4', 'pay_per_use'),
    'MiniMax-M3.1-Flash': ('MiniMax M3.1-Flash', 'pay_per_use'),
    'MiniMax-M3': ('MiniMax M3', 'pay_per_use'),
    'quantbot': ('QuantBot', 'built_in'),
}
GROUPS = ('ladder', 'ladder-remainder', 'ladder-balanced', 'claude-ladders',
          'minimax', 'haiku-format-fixed', 'controls', 'controls-balanced-extra', 'uncapped')
OUTCOMES = ('won', 'lost', 'draw', 'time_limit')
MELBOURNE = ZoneInfo('Australia/Melbourne')


def load(path):
    return json.loads(path.read_text()) if path.exists() else {}


def flags(command):
    result = {}
    for index, value in enumerate(command):
        if value.startswith('--'):
            key = value[2:].replace('-', '_')
            result[key] = command[index + 1] if index + 1 < len(command) and not command[index + 1].startswith('--') else True
    if 'skirmish' in result:
        result['map'] = result.pop('skirmish')
    return result


def started_runs(root):
    """Command receipts also identify unfinished games which have no score yet."""
    runs = {}
    uncapped = {folder.name: folder.resolve() for folder in (root / 'uncapped/mini').glob('uncapped-*') if folder.is_dir()}
    paths = [root / 'ladder-serial-events.jsonl']
    paths.extend(root / group / 'events.jsonl' for group in GROUPS)
    for path in paths:
        if not path.exists():
            continue
        for line in path.read_text().splitlines():
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                # A writer may not have finished its last event line yet.
                continue
            if event.get('kind') == 'UNCAPPED_STARTED' and event['job']['family'] == 'ladder':
                job = event['job']
                name = f"uncapped-{job['model']}-{job['setup']['id']}-{job['difficulty']}-{job['seed']}-{job['house']}"
                if job['swap']:
                    name += '-swapped'
                folder = uncapped.get(name)
                if folder:
                    runs[folder] = dict(model=job['model'], map=job['setup']['skirmish'],
                                        house=job['house'], seed=job['seed'],
                                        partner_difficulty=job['difficulty'],
                                        enemy_difficulty=job['difficulty'], swap_starts=job['swap'])
                continue
            command = event.get('command')
            if not command:
                continue
            run = flags(command)
            if 'results' in run:
                runs[Path(run['results']).resolve()] = run
    return runs


def cell(run, score):
    difficulty = run.get('partner_difficulty')
    if difficulty not in ('hard', 'brutal') or run.get('enemy_difficulty') != difficulty:
        return None
    house = score.get('house', run.get('house'))
    house = {0: 'harkonnen', 1: 'atreides'}.get(house, house)
    seed = int(run.get('seed', -1))
    if (house, seed) not in (('harkonnen', 42), ('atreides', 43)):
        return None
    if run.get('map') != MAP or run.get('learning', 'off') != 'off' or run.get('fog', False) not in (False, 'false', '0'):
        return None
    swapped = run.get('swap_starts', False) in (True, 'true', '1')
    return difficulty, house, seed, swapped


def exclusion(score, folder):
    failure = score.get('failure') or load(folder / 'failure.json') or load(folder / 'abort-summary.json')
    if failure:
        attempts = failure.get('attempts', [])
        if failure.get('type') == 'DecisionFormatError' and len(attempts) == 2 and all(attempt.get('error') for attempt in attempts):
            return 'format_failure'
        return 'interrupted'
    if not score:
        return 'unfinished'
    if score.get('execution_status') == 'failed':
        return 'interrupted'
    if score.get('execution_status') != 'completed' or not score.get('done') or score.get('outcome') not in OUTCOMES:
        return 'unfinished'
    return None


def public_game(folder, score, run, matchup, ledger):
    model = 'quantbot' if run.get('preset') == 'none' or run.get('engine') == 'control' else run.get('model')
    if model not in MODELS:
        raise ValueError(f'Unrecognised model in {folder}')
    reported = run.get('reported_model')
    if model != 'quantbot' and reported and reported not in (model, model.split('/')[-1]):
        raise ValueError(f'Model identity mismatch in {folder}')
    raw = (folder / 'score.json').read_bytes()
    account = ledger.get('games', {}).get(score['game_id'], {})
    cost = account.get('spent_nusd')
    if cost is not None and (account.get('in_flight', 0) or set(account.get('models', {})) != {model}):
        cost = None
    calls = score.get('scorecard', {}).get('agent_calls')
    if model == 'quantbot':
        calls = 0
    difficulty, house, seed, swapped = matchup
    return dict(model=model, game_id=score['game_id'], difficulty=difficulty,
                house=house, seed=seed, swapped=swapped, outcome=score['outcome'],
                seconds=score['seconds'], calls=calls,
                cost_usd=cost / 1_000_000_000 if cost is not None else None,
                completed_date=datetime.fromtimestamp((folder / 'score.json').stat().st_mtime, MELBOURNE).date().isoformat(),
                score_sha256=sha256(raw).hexdigest())


def record(games):
    outcomes = Counter(game['outcome'] for game in games)
    return dict(games=len(games), wins=outcomes['won'], losses=outcomes['lost'],
                draws=outcomes['draw'], time_limits=outcomes['time_limit'])


def sample(values):
    return dict(median=median(values) if values else None, n=len(values))


def summarise(model, games, failures=()):
    name, billing = MODELS[model]
    wins = [game['seconds'] for game in games if game['outcome'] == 'won']
    def identity(game):
        return game['difficulty'], game['house'], game['seed'], game['swapped']
    completed_cells = {identity(game) for game in games}
    format_cells = {identity(game) for game in failures if game['reason'] == 'format_failure'}
    resolved = len(completed_cells | format_cells)
    ladder_wins = sum(game['outcome'] == 'won' and identity(game) not in format_cells for game in games)
    return dict(model=model, name=name, billing=billing, **record(games),
                hard=record([game for game in games if game['difficulty'] == 'hard']),
                brutal=record([game for game in games if game['difficulty'] == 'brutal']),
                houses={house: record([game for game in games if game['house'] == house]) for house in ('harkonnen', 'atreides')},
                starts={start: sum(game['swapped'] == (start == 'swapped') for game in games) for start in ('normal', 'swapped')},
                win_rate=ladder_wins / 8 if resolved == 8 else None,
                win_seconds=sample(wins), calls=sample([game['calls'] for game in games if game['calls'] is not None]),
                cost_usd=sample([game['cost_usd'] for game in games if game['cost_usd'] is not None]),
                coverage=len({(game['difficulty'], game['house'], game['seed'], game['swapped']) for game in games}),
                planned_cells=8, resolved_cells=resolved, cells_remaining=8 - resolved,
                ladder_wins=ladder_wins, format_cells=len(format_cells),
                format_failures=0, reliability_attempts=len(games))


def example(root):
    folder = root / 'claude-ladders/claude-sonnet-5-5/ladder-hard-42-harkonnen'
    path = folder / 'model-turns.jsonl'
    if not path.exists():
        return None
    for line in path.read_text().splitlines():
        turn = json.loads(line)
        if turn['turn_id'] != 18:
            continue
        # Exact report lines and actual response fields, not a rewritten transcript.
        report = turn['management_report'].splitlines()
        prefixes = ('Economy:', 'Orders:', 'Quad kills', 'Value killed/lost')
        envelope = load(folder / 'turn-18.agent.json')
        reply = json.loads(envelope['result'])
        excerpt = {key: reply[key] for key in ('orders', 'notes')}
        return dict(model='Claude Sonnet 5.5', difficulty='Hard', seconds=turn['seconds'],
                    time_left_seconds=1800 - turn['seconds'],
                    report='\n'.join(line for line in report if line.startswith(prefixes)),
                    reply=json.dumps(excerpt, ensure_ascii=False),
                    omitted='Report lines and reply identifiers, standing plans and goals omitted. Item 36 is a Quad; item 41 is a Tank. Builder 5 is the Light Factory; builder 2 is the Heavy Factory.')
    return None


def beyond_standard(root):
    """Count only completed Sonnet games with an exact matched native control."""
    manifest = load(root / 'anti-rush/manifest.json')
    if not manifest:
        return None
    setups = {setup['skirmish']: setup['id'] for setup in manifest}

    def key(score):
        run = score['run']
        return (run['map'], run['partner_difficulty'], score['house'],
                run['seed'], run.get('swap_starts', False))

    controls = {}
    for path in sorted((root / 'anti-rush/controls').glob('*/score.json')):
        score = load(path)
        if not exclusion(score, path.parent):
            identity = key(score)
            if identity in controls:
                warnings.warn('Beyond-standard note omitted: duplicate control matchup')
                return None
            controls[identity] = (path, score)
    model_games, control_games, pairs = [], [], []
    for path in sorted((root / 'expanded-ladders/claude-sonnet-5-5/anti-rush').glob('*/score.json')):
        score = load(path)
        run = score.get('run', {})
        if run.get('model') != 'claude-sonnet-5-5' or run.get('map') not in setups or exclusion(score, path.parent):
            continue
        matched = controls.get(key(score))
        if matched is None:
            warnings.warn('Beyond-standard note omitted: missing matched control')
            return None
        control_path, control = matched
        control_run = control['run']
        fields = ('map', 'mod', 'fog', 'minutes', 'build_sha', 'partner_difficulty',
                  'enemy_difficulty', 'learning')
        if (any(run.get(field) != control_run.get(field) for field in fields)
                or run.get('minutes') != 45 or run.get('learning') != 'off'
                or run.get('partner_difficulty') not in ('hard', 'brutal')
                or run.get('partner_difficulty') != run.get('enemy_difficulty')
                or run.get('preset') != 'builder' or control_run.get('preset') != 'none'):
            warnings.warn('Beyond-standard note omitted: mismatched game settings')
            return None
        model_games.append(score)
        control_games.append(control)
        pairs.append(dict(setup=setups[run['map']], difficulty=run['partner_difficulty'],
                          house='harkonnen' if score['house'] == 0 else 'atreides',
                          seed=run['seed'], swapped=run.get('swap_starts', False),
                          model=dict(game_id=score['game_id'], outcome=score['outcome'],
                                     score_sha256=sha256(path.read_bytes()).hexdigest()),
                          yardstick=dict(game_id=control['game_id'], outcome=control['outcome'],
                                         score_sha256=sha256(control_path.read_bytes()).hexdigest())))
    if not pairs:
        return None
    return dict(model='Claude Sonnet 5.5', model_record=record(model_games),
                yardstick_record=record(control_games), limit_minutes=45,
                setups=sorted({pair['setup'] for pair in pairs}), pairs=pairs)


def build(root, aws_root=None):
    root = Path(root).resolve()
    if not root.is_dir():
        raise ValueError(f'Results folder does not exist: {root}')
    ledger = load(root / 'minimax/spend.json')
    if aws_root:
        aws_root = Path(aws_root).resolve()
        if not aws_root.is_dir():
            raise ValueError(f'AWS results folder does not exist: {aws_root}')
    commands = started_runs(root)
    candidates = set(commands)
    for group in GROUPS:
        for name in ('score.json', 'model-turns.jsonl', 'failure.json', 'command.json'):
            candidates.update(path.parent.resolve() for path in (root / group).rglob(name))
    if aws_root:
        candidates.update(folder for folder in aws_root.glob('uncapped-*') if folder.is_dir())
    games, exclusions, duplicates, unscored, seen_attempts = {}, Counter(), 0, [], set()
    for folder in sorted(candidates):
        if (not (folder.is_relative_to(root) or aws_root and folder.is_relative_to(aws_root))
                or not folder.name.startswith(('ladder-', 'uncapped-'))):
            continue
        score = load(folder / 'score.json')
        run = dict(commands.get(folder, {}))
        command = load(folder / 'command.json') or load(folder / 'aws-command.json')
        run.update(flags(command if isinstance(command, list) else command.get('command', [])))
        run.update(score.get('run', {}))
        matchup = cell(run, score)
        if matchup is None:
            continue
        model = 'quantbot' if run.get('preset') == 'none' or run.get('engine') == 'control' else run.get('model')
        if not score and model is None:
            exclusions[('unidentified', 'unfinished')] += 1
            continue
        if model not in MODELS:
            raise ValueError(f'Unrecognised model in {folder}')
        identity = score.get('game_id')
        if identity:
            if identity in seen_attempts:
                duplicates += 1
                continue
            seen_attempts.add(identity)
        reason = exclusion(score, folder)
        if reason:
            exclusions[(model, reason)] += 1
            if identity:
                difficulty, house, seed, swapped = matchup
                unscored.append(dict(model=model, game_id=identity, reason=reason,
                                     difficulty=difficulty, house=house, seed=seed,
                                     swapped=swapped, seconds=score['seconds'],
                                     score_sha256=sha256((folder / 'score.json').read_bytes()).hexdigest()))
            continue
        game = public_game(folder, score, run, matchup, ledger)
        key = (model, *matchup)
        if key in games:
            raise ValueError(f'Multiple completed games for the same ladder cell: {folder}')
        games[key] = game
    values = list(games.values())
    rows = [summarise(model, [game for game in values if game['model'] == model],
                      [game for game in unscored if game['model'] == model])
            for model in MODELS if model != 'quantbot']
    rows.sort(key=lambda row: (row['cells_remaining'] > 0, -(row['win_rate'] if row['win_rate'] is not None else -1),
                               row['win_seconds']['median'] if row['win_seconds']['median'] is not None else float('inf'), row['name']))
    rank = 0
    previous = None
    for index, row in enumerate(rows, 1):
        ordering = row['win_rate'], row['win_seconds']['median']
        if row['cells_remaining'] == 0:
            if ordering != previous:
                rank = index
            row['rank'] = rank
            previous = ordering
        else:
            row['rank'] = None
        row['excluded'] = {reason: exclusions[(row['model'], reason)] for reason in ('interrupted', 'unfinished')}
        row['format_failures'] = exclusions[(row['model'], 'format_failure')]
        row['reliability_attempts'] = row['games'] + row['format_failures'] + row['excluded']['interrupted']
    replications = []
    if aws_root:
        # These are repeat cells, not extra weight for one house in the ladder.
        for folder in sorted(aws_root.glob('m4-*')):
            score = load(folder / 'score.json')
            run = score.get('run', {})
            matchup = cell(run, score)
            if matchup and not exclusion(score, folder):
                replications.append(public_game(folder, score, run, matchup, ledger))
    dates = [game['completed_date'] for game in values]
    result = dict(schema=3, generated_at=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                  provisional=True, game_version='1.0.881', date_start=min(dates) if dates else None,
                  date_end=max(dates) if dates else None, date_timezone='Australia/Melbourne',
                  settings=dict(map=MAP, map_seed=7301, width=64, height=64, symmetric=True,
                                base='medium', starting_army=0, city=False, technology=9,
                                credits=3000, fog=False, limit_minutes=30,
                                game_seeds={'harkonnen': 42, 'atreides': 43}),
                  ranking='Rank only after all 8 balanced Hard + Brutal cells have a completed game or format failure. Score is wins / 8 planned cells; format failures resolve a cell without a win, even after a retry. Ties use median winning game time.',
                  models=rows, yardstick=summarise('quantbot', [game for game in values if game['model'] == 'quantbot']),
                  excluded=dict(interrupted=sum(n for (model, reason), n in exclusions.items() if reason == 'interrupted'),
                                unfinished=sum(n for (model, reason), n in exclusions.items() if reason == 'unfinished'),
                                format_failures=sum(n for (model, reason), n in exclusions.items() if reason == 'format_failure')),
                  duplicate_copies=duplicates, games=values, unscored_attempts=unscored,
                  replications=replications, beyond_standard=beyond_standard(root), example=example(root))
    # Never publish provider envelopes, prompts, commands, paths or failure text.
    text = json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    if re.search(r'/Users/|/home/|/private/|sk-[A-Za-z0-9]|session_id|api_key', text):
        raise ValueError('Private source data reached the public export')
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--results', type=Path, required=True, help='Skirmish result root (read only)')
    parser.add_argument('--aws-results', type=Path, help='Optional AWS primary attempts and independent repeat checks (read only)')
    parser.add_argument('--output', type=Path, default=SITE / 'website/data/dune-bench.json')
    args = parser.parse_args()
    text = build(args.results, args.aws_results)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix('.json.tmp')
    temporary.write_text(text)
    temporary.replace(args.output)
    data = json.loads(text)
    for row in data['models'] + [data['yardstick']]:
        print(f"{row['name']}: {row['wins']}/{row['games']} wins; Hard {row['hard']['wins']}/{row['hard']['games']}; Brutal {row['brutal']['wins']}/{row['brutal']['games']}; format failures {row['format_failures']}")
    print('Excluded:', data['excluded'])
    if data['beyond_standard']:
        summary = data['beyond_standard']
        print('Beyond standard:', summary['model_record'], 'matched yardstick:', summary['yardstick_record'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
