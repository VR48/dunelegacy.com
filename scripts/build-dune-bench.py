#!/usr/bin/env python3
"""Build the public Dune Bench snapshot from read-only agent-seat result folders.

The standard ladder and harder-start sets have separate fixed denominators.
Model and thinking-effort variants are discovered from the result receipts.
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
from zoneinfo import ZoneInfo

SITE = Path(__file__).resolve().parents[1]
MAP = 'size=64,base=medium,army=0,city=0,seed=7301,tech=9,credits=3000,symmetric=1'
LEGACY_GAME_VERSION = '1.0.881dev'
HARDER_LABELS = {
    'medium-army5000': 'Medium base + 5,000 army',
    'medium-army10000': 'Medium base + 10,000 army',
    'fortress-army0': 'Fortress, no army',
    'fortress-army10000': 'Fortress + 10,000 army',
}
OUTCOMES = ('won', 'lost', 'draw', 'time_limit')
MELBOURNE = ZoneInfo('Australia/Melbourne')


def load(path):
    return json.loads(path.read_text()) if path.exists() else {}

def model_identity(run):
    model = 'quantbot' if run.get('preset') == 'none' or run.get('engine') == 'control' else run.get('model')
    return model, 'none' if model == 'quantbot' else run.get('effort', 'low')


def model_name(model, effort):
    leaf = model.split('/')[-1]
    claude = re.fullmatch(r'claude-(.+?)-(\d+)[.-](\d+)', leaf)
    gpt = re.fullmatch(r'gpt-(\d+(?:\.\d+)?)(?:-(.+))?', leaf)
    gemini = re.fullmatch(r'gemini-(\d+(?:\.\d+)?)(?:-(.+))?', leaf)
    if model == 'quantbot':
        return 'QuantBot'
    if claude:
        name = f'Claude {claude[1].replace("-", " ").title()} {claude[2]}.{claude[3]}'
    elif gpt:
        name = f'GPT-{gpt[1]}' + (f' {gpt[2].replace("-", " ").title()}' if gpt[2] else '')
    elif gemini:
        name = f'Gemini {gemini[1]}' + (f' {gemini[2].replace("-", " ").title()}' if gemini[2] else '')
    elif leaf.startswith('MiniMax-'):
        name = leaf.replace('MiniMax-', 'MiniMax ', 1)
    else:
        name = leaf
    return f'{name} ({effort})'



def flags(command):
    result = {}
    for index, value in enumerate(command):
        if value.startswith('--'):
            key = value[2:].replace('-', '_')
            result[key] = command[index + 1] if index + 1 < len(command) and not command[index + 1].startswith('--') else True
    if 'skirmish' in result:
        result['map'] = result.pop('skirmish')
    return result


def started_runs(root, aws_root=None):
    """Command receipts also identify unfinished games which have no score yet."""
    runs = {}
    locations = {'mini': root / 'uncapped/mini'}
    if aws_root:
        locations['aws'] = aws_root
    uncapped = {(host, folder.name): folder.resolve()
                for host, parent in locations.items() for folder in parent.glob('uncapped-*') if folder.is_dir()}
    paths = [root / 'ladder-serial-events.jsonl', *sorted(root.rglob('events.jsonl'))]
    for path in paths:
        if not path.exists():
            continue
        for line in path.read_text().splitlines():
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                # A writer may not have finished its last event line yet.
                continue
            if event.get('kind') == 'UNCAPPED_STARTED':
                job = event['job']
                name = f"uncapped-{job['model']}-{job['setup']['id']}-{job['difficulty']}-{job['seed']}-{job['house']}"
                if job['swap']:
                    name += '-swapped'
                folder = uncapped.get((event.get('host', 'mini'), name))
                if folder:
                    runs[folder] = dict(model=job['model'], effort=job.get('effort', 'low'),
                                        map=job['setup']['skirmish'], house=job['house'], seed=job['seed'],
                                        partner_difficulty=job['difficulty'], minutes=job['setup'].get('minutes'),
                                        enemy_difficulty=job['difficulty'], swap_starts=job['swap'])
                    if 'time' in event:
                        runs[folder]['_started_at'] = event['time']
                continue
            command = event.get('command')
            if not command:
                continue
            run = flags(command)
            if 'results' in run:
                if 'time' in event:
                    run['_started_at'] = event['time']
                runs[Path(run['results']).resolve()] = run
    return runs


def cell(run, score, map_config=MAP, *, balanced=True):
    difficulty = run.get('partner_difficulty')
    if difficulty not in ('hard', 'brutal') or run.get('enemy_difficulty') != difficulty:
        return None
    house = score.get('house', run.get('house'))
    house = {0: 'harkonnen', 1: 'atreides'}.get(house, house)
    seed = int(run.get('seed', -1))
    if balanced and (house, seed) not in (('harkonnen', 42), ('atreides', 43)):
        return None
    if run.get('map') != map_config or run.get('learning', 'off') != 'off' or run.get('fog', False) not in (False, 'false', '0'):
        return None
    swapped = run.get('swap_starts', False) in (True, 'true', '1')
    return difficulty, house, seed, swapped


def exclusion(score, folder):
    failure = score.get('failure') or load(folder / 'failure.json') or load(folder / 'abort-summary.json')
    if failure:
        attempts = failure.get('attempts', [])
        if ((failure.get('type') == 'DecisionFormatError' and len(attempts) == 2 and all(attempt.get('error') for attempt in attempts))
                or 'returned no completion text' in failure.get('message', '')):
            return 'reply_failure'
        return 'interrupted'
    if not score:
        return 'unfinished'
    if score.get('execution_status') == 'failed':
        return 'interrupted'
    if score.get('execution_status') != 'completed' or not score.get('done') or score.get('outcome') not in OUTCOMES:
        return 'unfinished'
    return None


def attempt_order(folder, score, run):
    if '_started_at' in run:
        return run['_started_at']
    return (folder / 'score.json').stat().st_mtime if score else folder.stat().st_mtime


def first_resolved_attempts(attempts, maps, *, balanced=True):
    """Infrastructure does not resolve a cell; the first battle or reply failure does."""
    selected, replays, resolved, seen, duplicates = [], [], {}, set(), 0
    for folder, score, run in sorted(attempts, key=lambda entry: attempt_order(*entry)):
        config = run.get('map')
        if config not in maps:
            continue
        matchup = cell(run, score, config, balanced=balanced)
        if matchup is None:
            continue
        game_id = score.get('game_id')
        if game_id:
            if game_id in seen:
                duplicates += 1
                continue
            seen.add(game_id)
        reason = exclusion(score, folder)
        key = (*model_identity(run), run.get('harness_revision') or 'legacy', config, *matchup)
        if key in resolved:
            replays.append((folder, score, run, matchup, reason, resolved[key]))
            continue
        selected.append((folder, score, run))
        if reason in (None, 'reply_failure'):
            resolved[key] = game_id
    return selected, replays, duplicates


def public_failure(folder, score, run, matchup, reason):
    model, effort = model_identity(run)
    difficulty, house, seed, swapped = matchup
    return dict(model=model, effort=effort, game_id=score.get('game_id'), reason=reason,
                difficulty=difficulty, house=house, seed=seed, swapped=swapped,
                seconds=score.get('seconds'), attempt_order_time=attempt_order(folder, score, run),
                attempt_order_source='controller_start' if '_started_at' in run else 'score_receipt',
                score_sha256=sha256((folder / 'score.json').read_bytes()).hexdigest() if score else None)


def public_game(folder, score, run, matchup, ledger):
    model, effort = model_identity(run)
    if not model:
        raise ValueError(f'Missing model identity in {folder}')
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
    return dict(model=model, effort=effort, game_id=score['game_id'], difficulty=difficulty,
                house=house, seed=seed, swapped=swapped, outcome=score['outcome'],
                attempt_order_time=attempt_order(folder, score, run),
                attempt_order_source='controller_start' if '_started_at' in run else 'score_receipt',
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


def summarise(model, games, failures=(), *, effort='low', planned_cells=8):
    name = model_name(model, effort)
    leaf = model.split('/')[-1]
    billing = ('built_in' if model == 'quantbot' else 'pay_per_use'
               if leaf.startswith('MiniMax-') or any(game['cost_usd'] is not None for game in games)
               else 'subscription' if leaf.startswith(('claude-', 'gpt-')) else 'unknown')
    wins = [game['seconds'] for game in games if game['outcome'] == 'won']
    def identity(game):
        return game.get('setup'), game['difficulty'], game['house'], game['seed'], game['swapped']
    completed_cells = {identity(game) for game in games}
    reply_cells = {identity(game) for game in failures if game['reason'] == 'reply_failure'}
    resolved = len(completed_cells | reply_cells)
    ladder_wins = len(wins)

    def difficulty_record(difficulty):
        selected = [game for game in games if game['difficulty'] == difficulty]
        failed = [game for game in failures if game['difficulty'] == difficulty and game['reason'] == 'reply_failure']
        return dict(**record(selected), reply_failures=len(failed),
                    resolved_cells=len({identity(game) for game in selected + failed}),
                    planned_cells=planned_cells // 2)
    return dict(model=model, effort='none' if model == 'quantbot' else effort,
                name=name, billing=billing, **record(games),
                hard=difficulty_record('hard'), brutal=difficulty_record('brutal'),
                houses={house: record([game for game in games if game['house'] == house]) for house in ('harkonnen', 'atreides')},
                starts={start: sum(game['swapped'] == (start == 'swapped') for game in games) for start in ('normal', 'swapped')},
                win_rate=ladder_wins / planned_cells if resolved == planned_cells else None,
                win_seconds=sample(wins), calls=sample([game['calls'] for game in games if game['calls'] is not None]),
                cost_usd=sample([game['cost_usd'] for game in games if game['cost_usd'] is not None]),
                coverage=len(completed_cells),
                planned_cells=planned_cells, resolved_cells=resolved, cells_remaining=planned_cells - resolved,
                ladder_wins=ladder_wins, reply_failure_cells=len(reply_cells),
                reply_failures=len(reply_cells), reliability_attempts=len(games) + len(reply_cells))

def rank_rows(rows):
    rows.sort(key=lambda row: (row['cells_remaining'] > 0, -(row['win_rate'] if row['win_rate'] is not None else -1),
                               row['win_seconds']['median'] if row['win_rate'] is not None and row['win_seconds']['median'] is not None else float('inf'),
                               row['name']))
    rank, previous = 0, None
    for index, row in enumerate(rows, 1):
        ordering = row['win_rate'], row['win_seconds']['median']
        if row['cells_remaining'] == 0:
            if ordering != previous:
                rank = index
            row['rank'] = rank
            previous = ordering
        else:
            row['rank'] = None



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


def harder_starts(root, attempts, ledger):
    """Use each completed model cell and its matched native control once."""
    manifest = load(root / 'anti-rush/manifest.json')
    if not manifest:
        return None
    setups = {setup['skirmish']: setup['id'] for setup in manifest}
    descriptors = [dict(id=setup['id'], label=HARDER_LABELS[setup['id']],
                        map=setup['skirmish'], planned_cells=8) for setup in manifest]
    preferred = {}
    for _, _, run in attempts:
        if run.get('map') in setups and model_identity(run)[0] != 'quantbot':
            identity = model_identity(run)
            revision = run.get('harness_revision') or 'legacy'
            if revision == 'cadence-v2' or identity not in preferred:
                preferred[identity] = revision
    controls = {}
    for path in sorted((root / 'anti-rush/controls').glob('*/score.json')):
        score = load(path)
        run = score.get('run', {})
        matchup = cell(run, score, run.get('map'))
        if run.get('map') not in setups or matchup is None or exclusion(score, path.parent):
            continue
        key = (run['map'], *matchup)
        if key in controls:
            raise ValueError('Duplicate harder-start control matchup')
        controls[key] = (path.parent, score, run)
    games, matched_controls, failures, pairs, identities, seen = {}, {}, [], [], set(), set()
    for folder, score, run in attempts:
        config = run.get('map')
        if config not in setups or run.get('preset', 'builder') != 'builder':
            continue
        matchup = cell(run, score, config)
        model, effort = model_identity(run)
        if matchup is None or not model or model == 'quantbot':
            continue
        if (run.get('harness_revision') or 'legacy') != preferred[(model, effort)]:
            continue
        game_id = score.get('game_id')
        if game_id:
            if game_id in seen:
                continue
            seen.add(game_id)
        identities.add((model, effort))
        reason = exclusion(score, folder)
        if reason:
            if score.get('game_id'):
                failures.append(dict(public_failure(folder, score, run, matchup, reason),
                                     setup=setups[config]))
            continue
        if run.get('minutes') != 45:
            continue
        matched = controls.get((config, *matchup))
        if matched is None:
            raise ValueError('Harder starts: missing matched control')
        control_folder, control, control_run = matched
        fields = ('map', 'mod', 'fog', 'minutes', 'partner_difficulty', 'enemy_difficulty', 'learning')
        if (any(run.get(field) != control_run.get(field) for field in fields)
                or control_run.get('preset') != 'none'):
            raise ValueError('Harder starts: mismatched game settings')
        key = (model, effort, config, *matchup)
        if key in games:
            if games[key]['game_id'] == score['game_id']:
                continue
            raise ValueError('Multiple completed games for the same harder-start cell')
        game = public_game(folder, score, run, matchup, ledger)
        game['setup'] = setups[config]
        games[key] = game
        control_game = public_game(control_folder, control, control_run, matchup, ledger)
        control_game['setup'] = setups[config]
        matched_controls[control_game['game_id']] = control_game
        pairs.append(dict(model_game_id=game['game_id'], yardstick_game_id=control_game['game_id']))
    values = list(games.values())
    yardstick_games = list(matched_controls.values())
    planned = len(descriptors) * 8

    def row(model, effort, selected, failed):
        summary = summarise(model, selected, failed, effort=effort, planned_cells=planned)
        summary['reply_failures'] = sum(game['reason'] == 'reply_failure' for game in failed)
        summary['cells'] = {}
        for setup in descriptors:
            subset = [game for game in selected if game['setup'] == setup['id']]
            subfailures = [game for game in failed if game['setup'] == setup['id']]
            counts = summarise(model, subset, subfailures, effort=effort)
            summary['cells'][setup['id']] = {
                **record(subset), 'resolved_cells': counts['resolved_cells'],
                'cells_remaining': counts['cells_remaining'],
                'reply_failures': sum(game['reason'] == 'reply_failure' for game in subfailures)}
        return summary

    rows = []
    for model, effort in sorted(identities):
        selected = [game for game in values if (game['model'], game['effort']) == (model, effort)]
        failed = [game for game in failures if (game['model'], game['effort']) == (model, effort)]
        summary = row(model, effort, selected, failed)
        summary['harness_revision'] = preferred[(model, effort)]
        selected_ids = {game['game_id'] for game in selected}
        baseline_ids = {pair['yardstick_game_id'] for pair in pairs if pair['model_game_id'] in selected_ids}
        summary['matched_yardstick'] = record([game for game in yardstick_games if game['game_id'] in baseline_ids])
        for setup in descriptors:
            setup_ids = {game['game_id'] for game in selected if game['setup'] == setup['id']}
            control_ids = {pair['yardstick_game_id'] for pair in pairs if pair['model_game_id'] in setup_ids}
            summary['cells'][setup['id']]['matched_yardstick'] = record(
                [game for game in yardstick_games if game['game_id'] in control_ids])
        rows.append(summary)
    rows.sort(key=lambda row: row['name'])
    for summary in rows:
        summary['rank'] = None
    return dict(setups=descriptors, limit_minutes=45, planned_cells=planned, models=rows,
                yardstick=row('quantbot', 'none', yardstick_games, []),
                games=[*values, *yardstick_games], unscored_attempts=failures, pairs=pairs)


def extended_attempts(root, aws_root):
    """Read revision receipts without importing their private paths into the export."""
    parents = [root / 'throughput-v2/mini']
    if aws_root:
        parents.append(aws_root)
    attempts = []
    blocked = load(root / 'throughput-v2/ranking-eligibility.json').get('exclude_from_ranking', [])
    for parent in parents:
        for receipt in sorted(parent.glob('*/harness-revision.json')):
            metadata = load(receipt)
            if metadata.get('revision') not in ('cadence-v2', 'old5311') or 'case' not in metadata:
                continue
            folder = receipt.parent
            case = metadata['case']
            if case.get('family') not in (None, 'ladder', 'thinking-high', 'anti-rush', 'map-sweep'):
                continue
            setup = case['setup']
            run = dict(model=case['model'], effort=case.get('effort', 'low'),
                       map=setup.get('skirmish') or Path(setup['custom_map']).name,
                       house=case['house'], seed=case['seed'], swap_starts=case['swap'],
                       partner_difficulty=case['difficulty'], enemy_difficulty=case['difficulty'],
                       minutes=setup['minutes'], preset='builder', mod='vanilla', fog=False,
                       learning='off', harness_revision=metadata['revision'])
            score = load(folder / 'score.json')
            run.update(score.get('run', {}))
            run['_ranking_eligible'] = not any(
                all(case.get(key) == value for key, value in excluded.items()) for excluded in blocked)
            attempts.append((folder, score, run))
    return attempts


def other_maps(root, attempts, ledger):
    manifest = load(root / 'map-sweep/manifest.json')
    if not manifest:
        return None
    withdrawal = load(root / 'withdrawn-setups.json')
    withdrawn_ids = set(withdrawal.get('setup_ids', []))
    all_configurations = {(setup.get('skirmish') or Path(setup['custom_map']).name): setup for setup in manifest}
    invalid = {config: dict(id=setup['id'], status='INVALID_SETUP', reason=withdrawal['reason'], games=[])
               for config, setup in all_configurations.items() if setup['id'] in withdrawn_ids}
    configurations = {config: setup for config, setup in all_configurations.items() if setup['id'] not in withdrawn_ids}
    for folder, score, run in attempts:
        config = run.get('map')
        if config in invalid and score.get('game_id'):
            matchup = cell(run, score, config, balanced=False)
            game = public_failure(folder, score, run, matchup, 'invalid_setup')
            game['status'] = 'INVALID_SETUP'
            invalid[config]['games'].append(game)
    selected, _, _ = first_resolved_attempts(attempts, configurations, balanced=False)
    controls = {}
    for path in sorted((root / 'map-sweep/controls').glob('*/score.json')):
        score = load(path)
        run = score.get('run', {})
        config = run.get('map')
        matchup = cell(run, score, config, balanced=False)
        if config in invalid and score.get('game_id'):
            game = public_failure(path.parent, score, run, matchup, 'invalid_setup')
            game['status'] = 'INVALID_SETUP'
            invalid[config]['games'].append(game)
        if config in configurations and matchup and not exclusion(score, path.parent):
            controls[(config, *matchup)] = (path.parent, score, run)
    identities = sorted({(*model_identity(run), run.get('harness_revision') or 'legacy')
                         for _, _, run in selected if model_identity(run)[0] != 'quantbot'})
    descriptors = []
    for config, setup in configurations.items():
        label = setup['id']
        if 'skirmish' in setup:
            parameters = dict(item.split('=') for item in setup['skirmish'].split(','))
            label = f"Generated {parameters['size']} x {parameters['size']}, seed {parameters['seed']}"
            if parameters['symmetric'] == '0':
                label += ', asymmetric'
        descriptors.append(dict(id=setup['id'], label=label, minutes=setup['minutes'],
                                planned_cells=4 if setup.get('named') else 8))
    rows, games, failures, baseline_games, pairs = [], [], [], {}, []
    for model, effort, revision in identities:
        cells = {}
        for config, setup in configurations.items():
            completed, failed, matched_ids = [], [], set()
            for folder, score, run in selected:
                if ((*model_identity(run), run.get('harness_revision') or 'legacy') != (model, effort, revision)
                        or run.get('map') != config):
                    continue
                matchup = cell(run, score, config, balanced=False)
                reason = exclusion(score, folder)
                if reason not in (None, 'reply_failure'):
                    continue
                game = (public_game(folder, score, run, matchup, ledger) if reason is None
                        else public_failure(folder, score, run, matchup, reason))
                game.update(setup=setup['id'], harness_revision=revision)
                (completed if reason is None else failed).append(game)
                matched = controls.get((config, *matchup))
                if matched:
                    control_folder, control, control_run = matched
                    fields = ('map', 'mod', 'fog', 'minutes', 'partner_difficulty', 'enemy_difficulty', 'learning')
                    if any(run.get(field) != control_run.get(field) for field in fields):
                        raise ValueError('Other maps: mismatched control settings')
                    baseline = public_game(control_folder, control, control_run, matchup, ledger)
                    baseline['setup'] = setup['id']
                    baseline_games[baseline['game_id']] = baseline
                    matched_ids.add(baseline['game_id'])
                    pairs.append(dict(model_game_id=game['game_id'], yardstick_game_id=baseline['game_id']))
            resolved = len(completed) + len(failed)
            planned = 4 if setup.get('named') else 8
            cells[setup['id']] = dict(**record(completed), resolved_cells=resolved,
                                     planned_cells=planned, cells_remaining=planned - resolved,
                                     reply_failures=len(failed),
                                     matched_yardstick=record([baseline_games[key] for key in matched_ids]))
            games.extend(completed)
            failures.extend(failed)
        rows.append(dict(model=model, effort=effort, name=model_name(model, effort),
                         harness_revision=revision, rank=None, cells=cells,
                         wins=sum(value['wins'] for value in cells.values()),
                         losses=sum(value['losses'] for value in cells.values()),
                         resolved_cells=sum(value['resolved_cells'] for value in cells.values()),
                         planned_cells=sum(value['planned_cells'] for value in cells.values()),
                         cells_remaining=sum(value['cells_remaining'] for value in cells.values()),
                         games=sum(value['games'] for value in cells.values()),
                         matched_yardstick={key: sum(value['matched_yardstick'][key] for value in cells.values())
                                            for key in ('games', 'wins', 'losses', 'time_limits', 'draws')},
                         reply_failures=sum(value['reply_failures'] for value in cells.values())))
    return dict(maps=descriptors, models=rows, games=[*games, *baseline_games.values()],
                unscored_attempts=failures, pairs=pairs, invalid_setups=list(invalid.values()))


def refresh_harder_models(previous, current, models):
    selected = [row for row in current['models'] if row['model'] in models]
    if set(models) != {row['model'] for row in selected}:
        raise ValueError('Requested harder-start model has no eligible results')
    old_ids = {game['game_id'] for game in previous['games'] if game['model'] in models}
    new_ids = {game['game_id'] for game in current['games'] if game['model'] in models}
    games = {game['game_id']: game for game in previous['games'] if game['model'] not in models}
    games.update({game['game_id']: game for game in current['games']
                  if game['model'] in models or game['model'] == 'quantbot'})
    rows = [row for row in previous['models'] if row['model'] not in models] + selected
    return dict(previous, models=sorted(rows, key=lambda row: row['name']),
                games=list(games.values()), yardstick=current['yardstick'],
                unscored_attempts=[game for game in previous['unscored_attempts'] if game['model'] not in models]
                + [game for game in current['unscored_attempts'] if game['model'] in models],
                pairs=[pair for pair in previous['pairs'] if pair['model_game_id'] not in old_ids]
                + [pair for pair in current['pairs'] if pair['model_game_id'] in new_ids])


def label_reference_runs(data):
    data['game_version'] = LEGACY_GAME_VERSION
    data['yardstick']['name'] = 'QuantBot (historical reference)'
    for row in [*data['models'], data['yardstick']]:
        harness = row.setdefault('harness', {})
        harness.update(name='agent-seat-reference', version='5311', seat_route='human',
                       url='#harness-agent-seat-reference-5311')
        suite = row.setdefault('suite', {})
        suite.update(id='dune-bench', version='1.0.0')
        self_reported = row is not data['yardstick']
        row.update(suite=suite, tier='core',
                   game_version=data['game_version'], harness=harness,
                   run_before_release=True, self_reported=self_reported,
                   verification='self_reported' if self_reported else 'run_by_us')


def build(root, aws_root=None, *, standard_snapshot=None, existing_snapshot=None, harder_models=(), refresh_rows=()):
    root = Path(root).resolve()
    if not root.is_dir():
        raise ValueError(f'Results folder does not exist: {root}')
    ledger = load(root / 'minimax/spend.json')
    if aws_root:
        aws_root = Path(aws_root).resolve()
        if not aws_root.is_dir():
            raise ValueError(f'AWS results folder does not exist: {aws_root}')
        ledger = dict(games={**load(aws_root / 'spend-latest.json').get('games', {}),
                             **ledger.get('games', {})})
    existing_ids = {(row['model'], row['effort']) for row in existing_snapshot['models']} if existing_snapshot else set()
    refresh_ids = {tuple(identity) for identity in refresh_rows}
    if not refresh_ids <= existing_ids:
        raise ValueError('Requested refresh row is not in the existing snapshot')
    existing_ids -= refresh_ids
    commands = started_runs(root, aws_root)
    candidates = set(commands)
    receipts = {'score.json', 'model-turns.jsonl', 'failure.json', 'command.json'}
    for parent in (root, aws_root):
        if parent:
            candidates.update(path.parent.resolve() for path in parent.rglob('*') if path.name in receipts)
    attempts = []
    for folder in sorted(candidates):
        if (not (folder.is_relative_to(root) or aws_root and folder.is_relative_to(aws_root))
                or not (folder.name.startswith(('ladder-', 'uncapped-')) or 'anti-rush' in folder.parts)):
            continue
        score = load(folder / 'score.json')
        run = dict(commands.get(folder, {}))
        command = load(folder / 'command.json') or load(folder / 'aws-command.json')
        run.update(flags(command if isinstance(command, list) else command.get('command', [])))
        run.update(score.get('run', {}))
        attempts.append((folder, score, run))
    manifest = load(root / 'anti-rush/manifest.json')
    maps = {MAP, *(setup['skirmish'] for setup in manifest)}
    extended = extended_attempts(root, aws_root)
    nonranking = []
    for folder, score, run in extended:
        if not run['_ranking_eligible'] and score.get('game_id'):
            matchup = cell(run, score)
            game = public_game(folder, score, run, matchup, ledger)
            game['ranking_status'] = 'excluded_replica'
            nonranking.append(game)
    attempts.extend((folder, score, run) for folder, score, run in extended
                    if run['_ranking_eligible'] and run.get('map') == MAP and run['harness_revision'] == 'old5311')
    extra, _, _ = first_resolved_attempts(extended, maps - {MAP})
    attempts, replay_attempts, duplicates = first_resolved_attempts(attempts, maps)
    games, exclusions, unscored, identities, replays = {}, Counter(), [], set(), []
    for folder, score, run, matchup, reason, original in replay_attempts:
        if existing_snapshot and (model_identity(run) in existing_ids or model_identity(run)[0] == 'quantbot'):
            continue
        replay = (public_game(folder, score, run, matchup, ledger) if reason is None
                  else public_failure(folder, score, run, matchup, reason))
        replay.update(map=run['map'], first_resolved_game_id=original)
        replays.append(replay)
    for folder, score, run in attempts:
        if (standard_snapshot is not None or existing_snapshot and
                (model_identity(run) in existing_ids or model_identity(run)[0] == 'quantbot')) and run.get('map') == MAP:
            continue
        if run.get('map') == MAP and run.get('harness_revision') not in (None, 'legacy', '5311', 'old5311'):
            continue
        matchup = cell(run, score)
        if matchup is None:
            continue
        model, effort = model_identity(run)
        if not model:
            exclusions[('unidentified', 'low', 'unfinished')] += 1
            continue
        if model != 'quantbot':
            identities.add((model, effort))
        identity = score.get('game_id')
        # Duplicate copies and later resolved-cell attempts were removed above.
        reason = exclusion(score, folder)
        if reason:
            exclusions[(model, effort, reason)] += 1
            if identity:
                unscored.append(public_failure(folder, score, run, matchup, reason))
            continue
        game = public_game(folder, score, run, matchup, ledger)
        key = (model, effort, *matchup)
        games[key] = game
    values = list(games.values())
    rows = [summarise(model, [game for game in values if (game['model'], game['effort']) == (model, effort)],
                      [game for game in unscored if (game['model'], game['effort']) == (model, effort)], effort=effort)
            for model, effort in sorted(identities)]
    rank_rows(rows)
    for row in rows:
        row['excluded'] = {reason: exclusions[(row['model'], row['effort'], reason)] for reason in ('interrupted', 'unfinished')}
        row['reply_failures'] = exclusions[(row['model'], row['effort'], 'reply_failure')]
        row['reliability_attempts'] = row['games'] + row['reply_failures'] + row['excluded']['interrupted']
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
    result = dict(schema=6, generated_at=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                  provisional=True, game_version=LEGACY_GAME_VERSION, date_start=min(dates) if dates else None,
                  date_end=max(dates) if dates else None, date_timezone='Australia/Melbourne',
                  settings=dict(map=MAP, map_seed=7301, width=64, height=64, symmetric=True,
                                base='medium', starting_army=0, city=False, technology=9,
                                credits=3000, fog=False, limit_minutes=30,
                                game_seeds={'harkonnen': 42, 'atreides': 43}),
                  ranking='Rank only after all 8 balanced Hard + Brutal cells are resolved. The first completed battle or model reply failure in a cell counts; later replays are provenance only. Each turn allows exactly one correction for an empty completion or a malformed/invalid decision, against the unchanged paused game state. A second failure resolves the cell without a win. Infrastructure interruptions do not resolve it. Score is wins / 8 planned cells; ties use median winning game time.',
                  models=rows, yardstick=summarise('quantbot', [game for game in values if game['model'] == 'quantbot']),
                  excluded=dict(interrupted=sum(n for (model, effort, reason), n in exclusions.items() if reason == 'interrupted'),
                                unfinished=sum(n for (model, effort, reason), n in exclusions.items() if reason == 'unfinished'),
                                reply_failures=sum(n for (model, effort, reason), n in exclusions.items() if reason == 'reply_failure')),
                  duplicate_copies=duplicates, games=values, unscored_attempts=unscored, replays=replays,
                  replications=replications,
                  harder_starts=(existing_snapshot['harder_starts'] if existing_snapshot is not None
                                 else harder_starts(root, [*attempts, *extra], ledger)),
                  other_maps=other_maps(root, extended, ledger), example=example(root),
                  nonranking_attempts=nonranking)
    result['standard_generated_at'] = result['generated_at']
    if standard_snapshot is not None:
        for key in ('models', 'yardstick', 'date_start', 'date_end', 'date_timezone', 'settings',
                    'ranking', 'games', 'unscored_attempts', 'replays', 'replications', 'excluded',
                    'duplicate_copies', 'example'):
            result[key] = standard_snapshot[key]
        result['standard_generated_at'] = standard_snapshot.get('standard_generated_at', standard_snapshot['generated_at'])
    if existing_snapshot is not None:
        replaced = [row for row in existing_snapshot['models'] if (row['model'], row['effort']) in refresh_ids]
        if refresh_ids - {(row['model'], row['effort']) for row in result['models']}:
            raise ValueError('Requested refresh row has no eligible source results')
        result['models'] = [*[dict(row) for row in existing_snapshot['models']
                             if (row['model'], row['effort']) not in refresh_ids], *result['models']]
        rank_rows(result['models'])
        for key in ('games', 'unscored_attempts', 'replays'):
            result[key] = [*[game for game in existing_snapshot[key]
                             if (game['model'], game['effort']) not in refresh_ids], *result[key]]
        for key in ('yardstick', 'replications', 'example'):
            result[key] = existing_snapshot[key]
        result['excluded'] = {
            reason: existing_snapshot['excluded'][reason] + result['excluded'][reason]
            - sum(row['reply_failures'] if reason == 'reply_failures' else row['excluded'][reason]
                  for row in replaced)
            for reason in result['excluded']}
        dates = [game['completed_date'] for game in result['games']]
        result['date_start'], result['date_end'] = min(dates), max(dates)
    if harder_models:
        previous = standard_snapshot or existing_snapshot
        current = harder_starts(root, [*attempts, *extra], ledger)
        result['harder_starts'] = refresh_harder_models(previous['harder_starts'], current, harder_models)
        result['other_maps'] = previous['other_maps']
    label_reference_runs(result)
    # Never publish provider envelopes, prompts, commands, paths or failure text.
    text = json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    if re.search(r'/Users/|/home/|/private/|sk-[A-Za-z0-9]|session_id|api_key', text):
        raise ValueError('Private source data reached the public export')
    return text


def main():
    from dune_bench_html import render_pages
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--results', type=Path, help='Skirmish result root (read only)')
    parser.add_argument('--refresh-metadata', action='store_true', help='Refresh labels and static pages without rereading results or changing scores')
    parser.add_argument('--aws-results', type=Path, help='Optional AWS primary attempts and independent repeat checks (read only)')
    parser.add_argument('--output', type=Path, default=SITE / 'website/data/dune-bench.json')
    preservation = parser.add_mutually_exclusive_group()
    preservation.add_argument('--preserve-standard', action='store_true', help='Keep the entire existing standard snapshot unchanged')
    preservation.add_argument('--preserve-existing', action='store_true', help='Add new standard rows without changing existing rows or evidence')
    parser.add_argument('--harder-model', action='append', default=[], help='Refresh only this harder-start model while preserving the other snapshots')
    parser.add_argument('--refresh-row', nargs=2, action='append', default=[], metavar=('MODEL', 'EFFORT'),
                        help='Refresh this existing core row while preserving other rows; requires --preserve-existing')
    parser.add_argument('--validate-submissions', action='store_true', help='Validate the pinned suite, result envelopes and checked-in snapshot')
    parser.add_argument('--import-suite', type=Path, help='Copy the pinned suite and agent guide from this source Git repository')
    parser.add_argument('--suite-sha', help='Full immutable commit SHA for --import-suite')
    parser.add_argument('--register-controls', action='store_true',
                        help="With --import-suite: add the newest suite's published native-control records to the results inventory first")
    parser.add_argument('--import-results', type=Path, help='Import an approved results-home artifact beneath website/')
    parser.add_argument('--results-inventory', type=Path, help='Approved inventory outside the public payload')
    parser.add_argument('--results-inventory-sha256', help='Expected SHA-256 of --results-inventory')
    parser.add_argument('--refresh-submissions', action='store_true', help='Refresh public submissions without rereading local experiments')
    args = parser.parse_args()
    if args.refresh_metadata and (args.results or args.aws_results or args.preserve_standard or args.preserve_existing or args.harder_model or args.refresh_row or args.import_results or args.import_suite or args.validate_submissions or args.refresh_submissions):
        parser.error('--refresh-metadata cannot be combined with score refresh options')
    if args.harder_model and not (args.preserve_standard or args.preserve_existing):
        parser.error('--harder-model requires --preserve-standard or --preserve-existing')
    if args.refresh_row and not args.preserve_existing:
        parser.error('--refresh-row requires --preserve-existing')
    if args.refresh_metadata:
        data = load(args.output)
        label_reference_runs(data)
    else:
        from dune_bench_results import enrich, import_suite, import_results, load_suite, read_results_home, register_controls, RESULTS_INVENTORY
        if args.import_results:
            if not (args.results_inventory and args.results_inventory_sha256):
                parser.error('--import-results requires --results-inventory and --results-inventory-sha256')
            inventory = import_results(SITE, args.import_results, args.results_inventory, args.results_inventory_sha256)
            print('Imported approved results:', inventory['counts']['files'], 'JSON files')
            if not (args.import_suite or args.results or args.validate_submissions or args.refresh_submissions):
                return 0
        if args.import_suite:
            if not args.suite_sha:
                parser.error('--import-suite requires --suite-sha')
            if args.register_controls:
                register_controls(SITE, args.import_suite, args.suite_sha)
            import_suite(SITE, args.import_suite, args.suite_sha)
            load_suite(SITE)
            if not (args.results or args.validate_submissions or args.refresh_submissions):
                return 0
        if args.validate_submissions or args.refresh_submissions:
            pin = load(SITE / 'website/dune-bench/source.json')
            read_results_home(SITE / 'website', SITE / RESULTS_INVENTORY, pin['results_inventory_sha256'])
            data = load(args.output)
            if args.refresh_submissions:
                label_reference_runs(data)
            previous = data.get('public_suite')
            previous_models = [row.copy() for row in data['models']] if args.validate_submissions else None
            data = enrich(data, SITE, model_name)
            if args.validate_submissions:
                if previous != data['public_suite'] or previous_models != data['models']:
                    raise ValueError('Public result snapshot is stale; run --refresh-submissions')
                if args.output.resolve() == (SITE / 'website/data/dune-bench.json').resolve():
                    render_pages(SITE, data, check=True)
                print('Public suite, result envelopes and checked-in snapshot are valid.')
                return 0
            data['generated_at'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        elif not args.results:
            parser.error('--results is required unless importing, refreshing or validating public results')
        else:
            data = json.loads(build(args.results, args.aws_results,
                                   standard_snapshot=load(args.output) if args.preserve_standard else None,
                                   existing_snapshot=load(args.output) if args.preserve_existing else None,
                                   harder_models=args.harder_model, refresh_rows=args.refresh_row))
            data = enrich(data, SITE, model_name)
    text = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix('.json.tmp')
    temporary.write_text(text)
    temporary.replace(args.output)
    if args.output.resolve() == (SITE / 'website/data/dune-bench.json').resolve():
        render_pages(SITE, data)
    if data.get('public_suite'):
        print('Public suite:', data['public_suite']['source']['suite_version'],
              len(data['public_suite']['groups']), 'result groups')
    for row in data['models'] + [data['yardstick']]:
        print(f"{row['name']}: score {row['ladder_wins']}/{row['planned_cells']}; {row['games']} completed; Hard {row['hard']['wins']}/{row['hard']['resolved_cells']}; Brutal {row['brutal']['wins']}/{row['brutal']['resolved_cells']}; reply failures {row['reply_failures']}")
    print('Excluded:', data['excluded'])
    if data['harder_starts']:
        for row in data['harder_starts']['models'] + [data['harder_starts']['yardstick']]:
            print('Harder starts:', row['name'], f"{row['wins']}/{row['games']}",
                  {key: f"{value['wins']}/{value['games']}" for key, value in row['cells'].items()})
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
