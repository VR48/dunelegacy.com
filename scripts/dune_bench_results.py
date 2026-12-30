"""Pinned public suite imports and independently checked result envelopes."""
from decimal import Decimal
from math import fsum
import hashlib
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
import subprocess
from statistics import mean, median
from urllib.parse import urlparse

from jsonschema import Draft202012Validator

REPOSITORY = 'https://github.com/dunecity-project/dunecity'
RAW = 'https://raw.githubusercontent.com/dunecity-project/dunecity'
RESULTS_ORIGIN = 'https://dunelegacy.com'
RESULTS_INVENTORY = Path('bench-results/inventory-final.json')
PLAYER_SUITES = 'metaserver/dune-bench-suites.json'
PRIVATE = re.compile(r'/Users/|/home/|/private/|/tmp/|\b[A-Za-z]:[\\/]|\bsk-[A-Za-z0-9]|"(?:api_key|authorization|password|access_token|refresh_token|session_id)"\s*:', re.I)


def parse_json(content):
    def non_json(value):
        raise ValueError(f'Non-JSON number: {value}')
    return json.loads(content, parse_constant=non_json)


def load(path):
    return parse_json(path.read_bytes())


def digest(content):
    return hashlib.sha256(content).hexdigest()


def money(values):
    return float(sum((Decimal(str(value)) for value in values), Decimal(0)))


def write_changed(path, content):
    if not path.exists() or path.read_bytes() != content:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def result_evidence(result):
    yield from result.get('integrity', {}).get('evidence', [])
    for collection in (result['cells'], result['pending_attempts']):
        for cell in collection:
            yield from cell.get('evidence', ())
            if 'control' in cell:
                yield from cell['control']['evidence']
            if 'reflection' in cell:
                yield from cell['reflection']['evidence']
            for attempt in cell['attempts']:
                yield from attempt['evidence']


def url_evidence(value):
    if isinstance(value, dict):
        if 'url' in value and 'sha256' in value and 'path' not in value:
            yield value
        for child in value.values():
            yield from url_evidence(child)
    elif isinstance(value, list):
        for child in value:
            yield from url_evidence(child)


def result_url_path(url):
    parsed = urlparse(url)
    if parsed.scheme != 'https' or parsed.netloc != 'dunelegacy.com' or parsed.query or parsed.fragment:
        raise ValueError('Result reference is outside the website results home')
    path = PurePosixPath(parsed.path.lstrip('/'))
    if '..' in path.parts or not path.parts or path.parts[0] != 'bench-results':
        raise ValueError('Result reference escapes the website results home')
    return path.as_posix()


def read_results_home(base, inventory_path, expected_sha256):
    inventory_bytes = inventory_path.read_bytes()
    if digest(inventory_bytes) != expected_sha256:
        raise ValueError('Results inventory differs from its approved SHA-256')
    inventory = parse_json(inventory_bytes)
    if inventory['schema_version'] != 1:
        raise ValueError('Unsupported results inventory schema')
    contents, entries = {}, {}
    public_references = []
    base = base.resolve()
    for entry in inventory['files']:
        relative = PurePosixPath(entry['path'])
        if (relative.is_absolute() or '..' in relative.parts or '\\' in entry['path'] or len(relative.parts) < 3
                or relative.parts[:2] not in (('bench-results', 'history'), ('bench-results', 'controls'),
                                              ('bench-results', 'archives'))
                or relative.suffix != '.json' or relative.as_posix() != entry['path']):
            raise ValueError('Unsafe results inventory path')
        expected_url = f"{RESULTS_ORIGIN}/{relative}"
        if entry['path'] in entries or entry.get('url', expected_url) != expected_url:
            raise ValueError('Duplicate result path or inconsistent public URL')
        path = base / relative
        path.resolve().relative_to(base)
        if path.is_symlink():
            raise ValueError('Results must be regular JSON files, not symlinks')
        content = path.read_bytes()
        if len(content) != entry['bytes'] or digest(content) != entry['sha256']:
            raise ValueError(f"Result bytes differ from the inventory: {relative}")
        document = parse_json(content)
        public_references.extend(url_evidence(document))
        if PRIVATE.search(content.decode()):
            raise ValueError(f'Private data in results payload: {relative}')
        if isinstance(document, dict):
            suite = document.get('suite')
            if document.get('mode') == 'versus' or isinstance(suite, dict) and suite.get('id') == 'dune-bench-versus':
                raise ValueError('Held versus records are not part of this results payload')
        entries[entry['path']], contents[entry['path']] = entry, content
    actual = {path.relative_to(base).as_posix()
              for folder in ('history', 'controls', 'archives')
              for path in (base / 'bench-results' / folder).rglob('*') if path.is_file()}
    if actual != set(entries):
        raise ValueError('Results inventory has missing or undeclared payload files')
    history = [path for path in entries if path.startswith('bench-results/history/')]
    envelopes = [path for path in history if path.endswith('/result.json')]
    counts = inventory['counts']
    if (len(entries), len(history), len(envelopes)) != (counts['files'], counts['history_files'], counts['history_envelopes']):
        raise ValueError('Results inventory counts disagree with its files')
    index_path = f"bench-results/controls/{inventory['suite_id']}/{inventory['suite_version']}/index.json"
    if digest(contents[index_path]) != inventory['compact_index_sha256']:
        raise ValueError('Compact control index differs from the inventory')
    controls = parse_json(contents[index_path])['controls']
    if len(controls) != counts['control_records'] or len({control['cell_id'] for control in controls}) != len(controls):
        raise ValueError('Compact control index has missing or duplicate cells')
    for control in controls:
        target = result_url_path(control['url'])
        if target not in entries or entries[target]['sha256'] != control['sha256']:
            raise ValueError('Compact control reference does not match a full website record')
    references = 0
    for item in public_references:
        target = result_url_path(item['url'])
        if target not in entries or entries[target]['sha256'] != item['sha256']:
            raise ValueError(f'Public URL evidence does not match its website record: {target}')
        references += 1
    for envelope in envelopes:
        result = parse_json(contents[envelope])
        for item in result_evidence(result):
            target = posixpath.normpath(str(PurePosixPath(envelope).parent / item['path']))
            if target not in entries or entries[target]['sha256'] != item['sha256']:
                raise ValueError(f'Historical evidence does not match its website record: {target}')
            if item.get('url') and result_url_path(item['url']) != target:
                raise ValueError('Historical evidence URL and path disagree')
            references += 1
    if references != inventory['regeneration']['typed_evidence_references_verified']:
        raise ValueError('Typed transported evidence count differs from the inventory')
    return inventory, contents, inventory_bytes


def import_results(repo, artifact, inventory_path, expected_sha256):
    inventory, contents, inventory_bytes = read_results_home(artifact, inventory_path, expected_sha256)
    website = (repo / 'website').resolve()
    for relative in contents:
        (website / relative).resolve().relative_to(website)
    for relative, content in contents.items():
        write_changed(website / relative, content)
    write_changed(repo / RESULTS_INVENTORY, inventory_bytes)
    return inventory


def reference_summary(manifest, index, url):
    outcomes = {control['cell_id']: control['outcome'] for control in index['controls']}
    tiers = {tier: dict(total=0, wins=0, losses=0, time_limits=0) for tier in manifest['tiers']}
    for cell in manifest['cells']:
        outcome = outcomes[cell['id']]
        for tier in cell['tiers']:
            stats = tiers[tier]
            stats['total'] += 1
            stats['wins'] += outcome == 'won'
            stats['losses'] += outcome == 'lost'
            stats['time_limits'] += outcome == 'time_limit'
    return dict(index_url=url, index_sha256=manifest['control_reference']['sha256'], tiers=tiers)


def version_key(version):
    return tuple(int(part) for part in version.split('.'))


def source_suite_versions(source, sha):
    """Suite manifests in the pinned source (benchmarks/dune-bench/X.Y.Z.json), oldest first."""
    names = subprocess.check_output(['git', '-C', str(source), 'ls-tree', '--name-only', sha, 'benchmarks/dune-bench/'],
                                    text=True).split()
    versions = [PurePosixPath(name).stem for name in names if re.fullmatch(r'\d+\.\d+\.\d+', PurePosixPath(name).stem)]
    if not versions:
        raise ValueError('The pinned source has no suite manifest')
    return sorted(versions, key=version_key)


def register_controls(repo, source, sha):
    """Add native-control records published for the source's newest suite to the results inventory.

    The game's publish-controls.py writes them under website/bench-results/controls/; this binds
    them, and the new compact index, into the inventory the pin hashes."""
    version = source_suite_versions(source, sha)[-1]
    manifest_bytes = subprocess.check_output(['git', '-C', str(source), 'show', f'{sha}:benchmarks/dune-bench/{version}.json'])
    manifest = parse_json(manifest_bytes)
    index_bytes = subprocess.check_output(['git', '-C', str(source), 'show', f"{sha}:{manifest['control_reference']['path']}"])
    index_target = repo / 'website' / result_url_path(manifest['control_reference']['url'])
    if not index_target.is_file() or index_target.read_bytes() != index_bytes:
        raise ValueError('The website control index is not byte-identical to the pinned game index')
    path = repo / RESULTS_INVENTORY
    inventory = load(path)
    known = {entry['path'] for entry in inventory['files']}
    added = []
    for control in parse_json(index_bytes)['controls']:
        relative = result_url_path(control['url'])
        content = (repo / 'website' / relative).read_bytes()
        if digest(content) != control['sha256']:
            raise ValueError(f'Published control record differs from the index: {relative}')
        if relative not in known:
            recording = parse_json(content).get('recording', {})
            inventory['files'].append(dict(bytes=len(content), kind='sanitized_native_observer_reference',
                                           path=relative, recording_source_sha=recording.get('source_sha'),
                                           sha256=digest(content)))
            known.add(relative)
            added.append(content)
    relative = result_url_path(manifest['control_reference']['url'])
    if relative not in known:
        inventory['files'].append(dict(bytes=len(index_bytes), kind='sanitized_native_observer_reference',
                                       path=relative, recording_source_sha=sha, sha256=digest(index_bytes)))
        added.append(index_bytes)
    # Every URL-plus-hash reference inside a payload file is verified on read; count the new ones.
    inventory['regeneration']['typed_evidence_references_verified'] += sum(
        len(list(url_evidence(parse_json(content)))) for content in added)
    inventory['files'].sort(key=lambda entry: entry['path'])
    inventory.update(suite_version=version, game_manifest_sha256=digest(manifest_bytes),
                     compact_index_sha256=digest(index_bytes))
    inventory['counts'].update(files=len(inventory['files']), control_records=len(parse_json(index_bytes)['controls']))
    write_changed(path, (json.dumps(inventory, indent=2, sort_keys=True) + '\n').encode())
    return inventory


def player_suites(repo, pin):
    """What metaserver/dune-bench.php needs to check a run sent from the game: each win-rate test's games
    and their time limits."""
    suites = {}
    for version, sha in pin['suites'].items():
        manifest = load(repo / f'bench-results/suites/{version}.json')
        tiers = {}
        for tier, settings in manifest['tiers'].items():
            if settings['ranked'] and settings.get('scoring', 'win_rate') == 'win_rate':
                cells = [cell for cell in manifest['cells'] if tier in cell['tiers']]
                tiers[tier] = dict(quantbot_wins=sum(cell['expected_control']['outcome'] == 'won' for cell in cells),
                                   cells={cell['id']: cell['time_limit_seconds'] for cell in cells})
        suites[version] = dict(sha256=sha, tiers=tiers)
    return (json.dumps(suites, separators=(',', ':')) + '\n').encode()


def import_suite(repo, source, sha):
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise ValueError('The suite source pin must be a full commit SHA')
    versions = source_suite_versions(source, sha)
    version = versions[-1]
    files = {f'benchmarks/dune-bench/{item}.json': f'bench-results/suites/{item}.json' for item in versions}
    files.update({
        'tools/dune-bench/suite.schema.json': 'bench-results/schemas/suite.schema.json',
        'tools/dune-bench/result.schema.json': 'bench-results/schemas/result.schema.json',
        'docs/dune-bench/AGENTS.md': 'website/dune-bench/AGENTS.md',
    })
    contents = {origin: subprocess.check_output(['git', '-C', str(source), 'show', f'{sha}:{origin}'])
                for origin in files}
    manifest = contents[f'benchmarks/dune-bench/{version}.json']
    definition = json.loads(manifest)
    Draft202012Validator(json.loads(contents['tools/dune-bench/suite.schema.json'])).validate(definition)
    if definition['seat_route'] != 'observer':
        raise ValueError('The public suite must use the observer seat route')
    if any(cell['expected_control']['outcome'] is None for cell in definition['cells']):
        raise ValueError('The release manifest still has unmeasured native controls')
    pin = dict(schema_version=1, repository=REPOSITORY, source_sha=sha,
               suite_id='dune-bench', suite_version=version, manifest_sha256=digest(manifest),
               suites={item: digest(contents[f'benchmarks/dune-bench/{item}.json']) for item in versions},
               manifest_url=f'{RAW}/{sha}/benchmarks/dune-bench/{version}.json',
               protocol_url=f'{RAW}/{sha}/docs/dune-bench/PROTOCOL.md',
               agents_url=f'{RAW}/{sha}/docs/dune-bench/AGENTS.md',
               agents_sha256=digest(contents['docs/dune-bench/AGENTS.md']),
               result_schema_url=f'{RAW}/{sha}/tools/dune-bench/result.schema.json',
               result_schema_sha256=digest(contents['tools/dune-bench/result.schema.json']),
               suite_schema_sha256=digest(contents['tools/dune-bench/suite.schema.json']),
               results_inventory_sha256=digest((repo / RESULTS_INVENTORY).read_bytes()),
               historical_results={})
    inventory, payload, _ = read_results_home(repo / 'website', repo / RESULTS_INVENTORY,
                                              pin['results_inventory_sha256'])
    pin['controls_source_sha'] = inventory['recording_source_sha']
    pin['tiers'] = definition['tiers']
    if inventory['game_manifest_sha256'] != pin['manifest_sha256']:
        raise ValueError('Results inventory belongs to a different suite manifest')
    reference = definition['control_reference']
    if digest(payload[result_url_path(reference['url'])]) != reference['sha256']:
        raise ValueError('Suite control reference differs from the website index')
    pin['quantbot'] = reference_summary(definition, json.loads(payload[result_url_path(reference['url'])]),
                                        f'{RAW}/{sha}/benchmarks/dune-bench/{version}-controls.json')
    pin['historical_results'] = {
        f'website/{relative}': digest(content) for relative, content in payload.items()
        if relative.startswith('bench-results/history/') and relative.endswith('/result.json')}
    for origin, target in files.items():
        write_changed(repo / target, contents[origin])
    write_changed(repo / 'website/dune-bench/source.json', (json.dumps(pin, indent=2) + '\n').encode())
    write_changed(repo / PLAYER_SUITES, player_suites(repo, pin))


def public_url(value):
    parsed = urlparse(value)
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError('Harness and evidence links must be public HTTP(S) URLs without credentials')
    return value


def survival_rank_key(outcome, round_num, simulated_seconds):
    """Order survival-series rounds: earlier win > faster win > draw > longer survival.

    A game that ended on unusable replies counts as a loss at the time it ended."""
    if outcome == 'won':
        return (3, -round_num, -float(simulated_seconds))
    if outcome == 'time_limit':
        return (2, 0, float(simulated_seconds))
    return (1, 0, float(simulated_seconds))


def survived_seconds(outcome, simulated_seconds, limit):
    """How long the model stayed in a game; a win counts as the whole time limit."""
    return limit if outcome == 'won' else min(simulated_seconds, limit)


def survival_summary(cells, tier_cells, skipped_after_win=()):
    resolved_map = {cell['cell_id']: cell for cell in cells}
    skipped_set = {row['cell_id'] for row in skipped_after_win}
    rounds = []
    best = None
    best_key = None
    won_round = None
    control_best = None
    control_best_key = None
    for idx, spec in enumerate(tier_cells):
        cid = spec['id']
        rnum = spec.get('round', idx + 1)
        if cid in resolved_map:
            row = resolved_map[cid]
            outcome = row['outcome']
            secs = row['simulated_seconds']
            rounds.append(dict(round=rnum, cell_id=cid, outcome=outcome, simulated_seconds=row['simulated_seconds']))
            key = survival_rank_key(outcome, rnum, secs)
            if best_key is None or key > best_key:
                best_key = key
                best = (outcome, rnum, secs)
            if outcome == 'won' and (won_round is None or rnum < won_round):
                won_round = rnum
            ctrl = row.get('control', {})
            if ctrl.get('outcome') is not None and ctrl.get('simulated_seconds') is not None:
                ckey = survival_rank_key(ctrl['outcome'], rnum, ctrl['simulated_seconds'])
                if control_best_key is None or ckey > control_best_key:
                    control_best_key = ckey
                    control_best = (ctrl['outcome'], rnum, ctrl['simulated_seconds'])
        elif cid in skipped_set:
            rounds.append(dict(round=rnum, cell_id=cid, outcome='skipped_after_win', simulated_seconds=None))
        else:
            rounds.append(dict(round=rnum, cell_id=cid, outcome='pending', simulated_seconds=None))
    r1 = rounds[0] if rounds and rounds[0]['outcome'] not in ('pending', 'skipped_after_win') else None
    deadline = tier_cells[0]['time_limit_seconds'] if tier_cells else 5400
    total_rounds = tier_cells[0].get('total_rounds', len(tier_cells)) if tier_cells else len(rounds)
    return dict(
        deadline_seconds=deadline,
        total_rounds=total_rounds,
        rounds_played=len(cells),
        best_outcome=best[0] if best else None,
        best_round=best[1] if best else None,
        best_simulated_seconds=best[2] if best else None,
        won_round=won_round,
        r1_outcome=r1['outcome'] if r1 else None,
        r1_simulated_seconds=r1['simulated_seconds'] if r1 else None,
        control_best_outcome=control_best[0] if control_best else None,
        control_best_round=control_best[1] if control_best else None,
        control_best_simulated_seconds=control_best[2] if control_best else None,
        rounds=rounds,
    )


def summary(cells, pending, total, tier, gap_fill=False, *,
            tier_definition=None, tier_cells=None, skipped_after_win=()):
    outcomes = [cell['outcome'] for cell in cells]
    attempts = [attempt for cell in [*cells, *pending] for attempt in cell['attempts']]
    reflections = [cell['reflection'] for cell in cells if 'reflection' in cell]
    costs = [attempt['cost_usd'] for attempt in attempts] + [ref['cost_usd'] for ref in reflections]
    controls = [cell['control']['outcome'] for cell in cells if cell['control']['outcome'] is not None]
    completed_count = len(cells) + len(skipped_after_win)
    ranked = tier != 'smoke' and completed_count == total and not gap_fill
    result = dict(resolved=len(cells), total=total, wins=outcomes.count('won'), losses=outcomes.count('lost'),
                  time_limits=outcomes.count('time_limit'), reply_failures=outcomes.count('reply_failure'),
                  infrastructure_attempts=sum(attempt['classification'] == 'infrastructure_failure' for attempt in attempts),
                  model_calls=sum(attempt['model_calls'] for attempt in attempts) + sum(ref['model_calls'] for ref in reflections),
                  cost_usd=money(costs) if costs and all(cost is not None for cost in costs) else None,
                  win_rate=outcomes.count('won') / len(cells) if ranked and cells else None,
                  control_wins=controls.count('won'), control_total=len(controls),
                  control_win_rate=controls.count('won') / len(controls) if ranked and controls else None,
                  ranked=ranked)
    if tier_definition and tier_definition.get('scoring') == 'survival_series':
        result['survival'] = survival_summary(cells, tier_cells or [], skipped_after_win)
    return result


def validate_attempts(attempts):
    if [attempt['index'] for attempt in attempts] != list(range(1, len(attempts) + 1)):
        raise ValueError('Attempt indices must be contiguous and ordered')
    resolved = None
    for attempt in attempts:
        if resolved is not None:
            raise ValueError('A resolved cell was replayed')
        if attempt['classification'] == 'resolved':
            if attempt['outcome'] is None:
                raise ValueError('Resolved attempt has no outcome')
            resolved = attempt
        elif attempt['outcome'] is not None:
            raise ValueError('Infrastructure interruptions must not be scored')
    return resolved


def public_evidence(items):
    for item in items:
        if item.get('url'):
            public_url(item['url'])


def validate_result(result, manifest, manifest_hash, validator):
    validator.validate(result)
    integrity = result.get('integrity')  # Runs of an installed game have none.
    if integrity and result['harness']['seat_route'] != integrity['seat_route']:
        raise ValueError('Harness and integrity seat routes disagree')
    if result['harness']['seat_route'] != manifest['seat_route'] and not result['run_before_release']:
        raise ValueError('New suite runs must use the canonical observer route')
    if not result['run_before_release']:
        if integrity and not (integrity['verified'] and integrity['match']):
            raise ValueError('New runs require a recorded ordinary-native integrity match')
        if any(result['game'][key] is None for key in ('version', 'source_sha', 'binary_sha256', 'data_sha256')):
            raise ValueError('New runs require the actual game build identity')
    configuration = json.dumps(result['harness']['configuration'], sort_keys=True,
                               separators=(',', ':'), allow_nan=False).encode()
    if digest(configuration) != result['harness']['configuration_sha256']:
        raise ValueError('Harness configuration digest does not match its contents')
    tier = result['tier']
    tier_definition = manifest['tiers'].get(tier)
    if tier_definition is None:
        raise ValueError(f'Unknown tier {tier}')
    tier_cells = [cell for cell in manifest['cells'] if tier in cell['tiers']]
    filled = [row['cell_id'] for row in result.get('filled_elsewhere', [])]
    expected = [cell['id'] for cell in tier_cells]
    if len(filled) != len(set(filled)) or set(filled) - set(expected):
        raise ValueError('Gap-filled cells must be distinct cells of the tier')
    expected = [cell for cell in expected if cell not in filled]
    ids = [cell['cell_id'] for cell in result['cells']]
    if len(ids) != len(set(ids)) or set(ids) - set(expected):
        raise ValueError('Duplicate or foreign suite cells')
    skipped = result.get('skipped_after_win', [])
    skipped_ids = [row['cell_id'] for row in skipped]
    if skipped:
        if not tier_definition.get('stop_on_win'):
            raise ValueError('skipped_after_win is only valid for tiers with stop_on_win')
        if len(skipped_ids) != len(set(skipped_ids)) or set(skipped_ids) - set(expected) or set(skipped_ids) & set(ids):
            raise ValueError('skipped_after_win has duplicate, foreign or resolved cells')
        spec_by_id = {cell['id']: cell for cell in tier_cells}
        resolved_by_id = {cell['cell_id']: cell for cell in result['cells']}
        for row in skipped:
            spec = spec_by_id[row['cell_id']]
            won_spec = spec_by_id.get(row['won_cell_id'])
            won_row = resolved_by_id.get(row['won_cell_id'])
            if (spec.get('series_id') != row['series_id'] or spec.get('round') != row['round']
                    or won_spec is None or won_row is None or won_row['outcome'] != 'won'
                    or won_spec.get('series_id') != row['series_id'] or won_spec.get('round') != row['won_round']
                    or row['round'] <= row['won_round']):
                raise ValueError(f"Invalid skipped_after_win entry for {row['cell_id']}")
    if tier_definition.get('adaptive_rounds') and not result['harness']['learns_across_games']:
        raise ValueError('Adaptive multi-round tiers require learns_across_games=true')
    if result['suite'] != dict(id=manifest['suite_id'], version=manifest['suite_version'], manifest_sha256=manifest_hash):
        raise ValueError('Result suite/version/manifest hash does not match the pinned suite')
    if result['pending_cells'] != [cell for cell in expected if cell not in ids and cell not in skipped_ids]:
        raise ValueError('Pending cells do not match the unresolved suite cells')
    for cell in result['cells']:
        first = validate_attempts(cell['attempts'])
        if first is None or first['outcome'] != cell['outcome']:
            raise ValueError('Cell must score its first resolved attempt')
    pending_ids = [cell['cell_id'] for cell in result['pending_attempts']]
    if len(pending_ids) != len(set(pending_ids)) or set(pending_ids) - set(result['pending_cells']):
        raise ValueError('Censored attempts must belong to pending cells')
    for cell in result['pending_attempts']:
        if validate_attempts(cell['attempts']) is not None:
            raise ValueError('Pending cell already has a resolved attempt')
    if result['harness']['configuration'].get('billing', 'unreported') != 'pay_per_use':
        if (any(attempt['cost_usd'] is not None
                for group in (result['cells'], result['pending_attempts'])
                for cell in group for attempt in cell['attempts']) or
                any(cell['reflection']['cost_usd'] is not None for cell in result['cells'] if 'reflection' in cell)):
            raise ValueError('Subscription or unreported billing cannot claim a cash cost')
    if result['summary'] != summary(result['cells'], result['pending_attempts'], len(expected), tier, bool(filled),
                                    tier_definition=tier_definition,
                                    tier_cells=[c for c in tier_cells if c['id'] in expected],
                                    skipped_after_win=skipped):
        raise ValueError('Summary disagrees with the cells and attempts')
    if result['status'] == 'completed' and result['pending_cells']:
        raise ValueError('Completed run has unresolved cells')
    public_url(result['harness']['repository'])
    public_evidence(result_evidence(result))


def sample(values):
    return dict(median=median(values) if values else None, n=len(values))


def result_row(result, manifest, name, evidence_url, *, first_party=False):
    definitions = {cell['id']: cell for cell in manifest['cells']}
    cells = result['cells']
    native = [cell for cell in cells if cell['outcome'] != 'reply_failure']
    expected = [cell for cell in manifest['cells'] if result['tier'] in cell['tiers']]
    harness = result['harness']
    self_reported = not first_party or result['run_before_release'] or result['self_reported']
    wall_seconds = [cell['wall_seconds'] for cell in cells if cell.get('wall_seconds') is not None]

    def record(selected, total):
        completed = [cell for cell in selected if cell['outcome'] != 'reply_failure']
        return dict(games=len(completed), wins=sum(cell['outcome'] == 'won' for cell in selected),
                    losses=sum(cell['outcome'] == 'lost' for cell in selected), draws=0,
                    time_limits=sum(cell['outcome'] == 'time_limit' for cell in selected),
                    resolved_cells=len(selected), planned_cells=total,
                    reply_failures=sum(cell['outcome'] == 'reply_failure' for cell in selected))

    row = dict(model=harness['model_id'], effort=harness['thinking_effort'],
               name=name(harness['model_id'], harness['thinking_effort']),
               games=len(native), wins=result['summary']['wins'], ladder_wins=result['summary']['wins'],
               losses=result['summary']['losses'], draws=0, time_limits=result['summary']['time_limits'],
               planned_cells=len(expected), resolved_cells=len(cells), cells_remaining=len(result['pending_cells']),
               reply_failures=result['summary']['reply_failures'], win_rate=result['summary']['win_rate'],
               reliability_attempts=len(cells),
               win_seconds=sample([cell['simulated_seconds'] for cell in native if cell['outcome'] == 'won']),
               calls=sample([cell['model_calls'] for cell in native]),
               cost_usd=sample([cell['cost_usd'] for cell in native if cell['cost_usd'] is not None]),
               billing=harness['configuration'].get('billing', 'unreported'),
               budget=dict(model_calls=result['summary']['model_calls'], cost_usd=result['summary']['cost_usd'],
                   wall_seconds=dict(n=len(wall_seconds),
                       minimum=min(wall_seconds) if wall_seconds else None,
                       maximum=max(wall_seconds) if wall_seconds else None,
                       total=fsum(wall_seconds) if wall_seconds and len(wall_seconds) == len(cells) else None)),
               suite=result['suite'], tier=result['tier'], game_version=result['game']['version'],
               harness=dict(harness, url=harness['repository']), self_reported=self_reported,
               verification='self_reported' if self_reported else 'run_by_us',
               run_before_release=result['run_before_release'], run_id=result['run_id'],
               created_at=result['created_at'],
               evidence_url=evidence_url, matched_yardstick=dict(wins=result['summary']['control_wins'],
                   games=result['summary']['control_total']), rank=None)
    for difficulty in ('medium', 'hard', 'brutal'):
        row[difficulty] = record([cell for cell in cells if definitions[cell['cell_id']]['difficulty'] == difficulty],
                                 sum(cell['difficulty'] == difficulty for cell in expected))
    return row


def yardstick_row(result, manifest, *, first_party):
    definitions = {cell['id']: cell for cell in manifest['cells']}
    controls = [(definitions[cell['cell_id']], cell['control']) for cell in result['cells']]
    count = len(controls)
    wins = sum(control['outcome'] == 'won' for _, control in controls)
    row = dict(model='quantbot', name='QuantBot', effort='none', games=count, wins=wins,
               losses=sum(control['outcome'] == 'lost' for _, control in controls), draws=0,
               time_limits=sum(control['outcome'] == 'time_limit' for _, control in controls),
               ladder_wins=wins, resolved_cells=count, planned_cells=count, cells_remaining=0,
               reply_failures=0, reliability_attempts=count, win_rate=wins / count,
               win_seconds=sample([control['simulated_seconds'] for _, control in controls
                                   if control['outcome'] == 'won' and control['simulated_seconds'] is not None]),
               calls=dict(median=0, n=count), cost_usd=dict(median=None, n=0), billing='built_in',
               suite=result['suite'], tier=result['tier'], game_version=result['game']['version'],
               harness=dict(name='Native QuantBot', version=result['game']['version'],
                            seat_route=result['harness']['seat_route'], url='dune-bench-method.html#how-it-works'),
               run_before_release=result['run_before_release'],
               self_reported=not first_party or result['run_before_release'] or result['self_reported'], rank=None)
    for difficulty in ('medium', 'hard', 'brutal'):
        selected = [control for definition, control in controls if definition['difficulty'] == difficulty]
        row[difficulty] = dict(games=len(selected), wins=sum(control['outcome'] == 'won' for control in selected),
                               losses=sum(control['outcome'] == 'lost' for control in selected), draws=0,
                               time_limits=sum(control['outcome'] == 'time_limit' for control in selected),
                               resolved_cells=len(selected), planned_cells=len(selected), reply_failures=0)
    return row


def load_suite(repo):
    pin = load(repo / 'website/dune-bench/source.json')
    if not re.fullmatch('[a-f0-9]{40}', pin['source_sha']):
        raise ValueError('Invalid public source pin')
    path = repo / f"bench-results/suites/{pin['suite_version']}.json"
    manifest_hash = digest(path.read_bytes())
    if manifest_hash != pin['manifest_sha256']:
        raise ValueError('Vendored manifest differs from the public source pin')
    if digest((repo / 'website/dune-bench/AGENTS.md').read_bytes()) != pin['agents_sha256']:
        raise ValueError('Agent guide differs from its pinned upstream copy')
    for schema in ('suite', 'result'):
        if digest((repo / f'bench-results/schemas/{schema}.schema.json').read_bytes()) != pin[f'{schema}_schema_sha256']:
            raise ValueError('Vendored schema differs from the pinned source')
    if digest((repo / RESULTS_INVENTORY).read_bytes()) != pin['results_inventory_sha256']:
        raise ValueError('Results inventory differs from the pinned source')
    manifest = load(path)
    Draft202012Validator(load(repo / 'bench-results/schemas/suite.schema.json')).validate(manifest)
    if (repo / PLAYER_SUITES).read_bytes() != player_suites(repo, pin):
        raise ValueError('The suites that player runs are checked against differ from the pinned manifests')
    if pin['tiers'] != manifest['tiers']:
        raise ValueError('Published planning estimates differ from the pinned manifest')
    ids = [cell['id'] for cell in manifest['cells']]
    if len(ids) != len(set(ids)):
        raise ValueError('Duplicate manifest cell IDs')
    if any(cell['expected_control']['outcome'] is None for cell in manifest['cells']):
        raise ValueError('The public suite contains an unmeasured native control')
    for tier, settings in manifest['tiers'].items():
        if settings['cell_count'] != sum(tier in cell['tiers'] for cell in manifest['cells']):
            raise ValueError('Manifest tier count disagrees with its cells')
    reference = manifest['control_reference']
    if digest((repo / 'website' / result_url_path(reference['url'])).read_bytes()) != reference['sha256']:
        raise ValueError('Website control index differs from the pinned manifest')
    index = load(repo / 'website' / result_url_path(reference['url']))
    controls = index['controls']
    if {control['cell_id'] for control in controls} != set(ids):
        raise ValueError('Reference controls do not cover the pinned suite cells')
    expected_reference = reference_summary(manifest, index, f"{RAW}/{pin['source_sha']}/benchmarks/dune-bench/{pin['suite_version']}-controls.json")
    if pin['quantbot'] != expected_reference:
        raise ValueError('Published QuantBot reference totals do not match the native index')
    return pin, manifest, manifest_hash


def suite_manifests(repo, pin, manifest, manifest_hash):
    """Every pinned suite version, so each result is checked against the manifest it ran."""
    manifests = {pin['suite_version']: (manifest, manifest_hash)}
    for version, expected in pin.get('suites', {}).items():
        path = repo / f'bench-results/suites/{version}.json'
        if digest(path.read_bytes()) != expected:
            raise ValueError(f'Vendored suite {version} differs from the pin')
        manifests.setdefault(version, (load(path), expected))
    return manifests


def enrich(data, repo, name):
    pin, manifest, manifest_hash = load_suite(repo)
    manifests = suite_manifests(repo, pin, manifest, manifest_hash)
    validator = Draft202012Validator(load(repo / 'bench-results/schemas/result.schema.json'))
    entries, runs = [], set()
    historical = sorted((repo / 'website/bench-results/history').rglob('result.json'))
    if {path.relative_to(repo).as_posix() for path in historical} != set(pin['historical_results']):
        raise ValueError('Approved historical exports are missing or unexpected exports were added')
    inputs = [(True, historical), (False, sorted((repo / 'website/bench-results/submissions').glob('*.json')))]
    for first_party, paths in inputs:
        for path in paths:
            result = load(path)
            if first_party and pin['historical_results'].get(path.relative_to(repo).as_posix()) != digest(path.read_bytes()):
                raise ValueError('Historical result is not an approved export from the results inventory')
            if PRIVATE.search(json.dumps(result)):
                raise ValueError(f'Private data in {path.relative_to(repo)}')
            if result['suite']['version'] not in manifests:
                raise ValueError(f"Result uses unpinned suite version {result['suite']['version']}")
            own_manifest, own_hash = manifests[result['suite']['version']]
            validate_result(result, own_manifest, own_hash, validator)
            if result['run_id'] in runs:
                raise ValueError('Duplicate result run_id')
            runs.add(result['run_id'])
            if not first_party and result['run_before_release'] and any(result['game'][key] is None for key in ('version', 'source_sha', 'binary_sha256', 'data_sha256')):
                raise ValueError('New submissions must identify their game version, source, binary and data')
            evidence = f"{RESULTS_ORIGIN}/{path.relative_to(repo / 'website').as_posix()}"
            row = result_row(result, own_manifest, name, evidence, first_party=first_party)
            if first_party and result['tier'] == 'core' and result['run_before_release'] and result['harness']['seat_route'] == 'human':
                existing = next((old for old in data['models']
                                 if (old['model'], old['effort'], old['harness']['name'], old['harness']['version'], old['harness']['seat_route'])
                                 == (row['model'], row['effort'], row['harness']['name'], row['harness']['version'], row['harness']['seat_route'])), None)
                if existing is None:
                    raise ValueError('Historical core export has no matching published row')
                if result['game']['version'] != existing['game_version']:
                    raise ValueError('Historical core export changed the game version')
                for key in ('games', 'wins', 'ladder_wins', 'resolved_cells', 'reply_failures', 'win_seconds', 'calls', 'cost_usd'):
                    if existing[key] != row[key]:
                        raise ValueError(f'Historical export disagrees with published {row["name"]}: {key}')
                for difficulty in ('hard', 'brutal'):
                    for key in ('wins', 'games', 'resolved_cells', 'reply_failures'):
                        if existing[difficulty][key] != row[difficulty][key]:
                            raise ValueError(f'Historical export disagrees with published {row["name"]}: {difficulty}/{key}')
                existing.update(suite=row['suite'], tier='core', game=result['game'],
                                integrity=result.get('integrity'), evidence_url=evidence,
                                self_reported=row['self_reported'], verification=row['verification'],
                                budget=row['budget'],
                                run_before_release=row['run_before_release'])
                existing['harness'] = dict(row['harness'], url=existing['harness']['url'])
                continue
            expected_controls = len(result['cells']) if own_manifest['tiers'][result['tier']].get('stop_on_win') else row['planned_cells']
            if row['win_rate'] is not None and result['summary']['control_total'] != expected_controls:
                raise ValueError('A ranked result must include a matched native control for every cell')
            entries.append(dict(result=result, manifest=own_manifest, evidence=evidence, self_reported=row['self_reported']))
    groups = ledger_groups(entries, manifest, pin, name)
    data['public_suite'] = dict(source=pin, manifest=manifest,
                              reference_controls=load(repo / 'website' / result_url_path(manifest['control_reference']['url']))['controls'],
                              groups=groups)
    return data


def cell_definition(cell):
    """What a game plays: an unchanged definition is the same test in every suite version."""
    return {key: value for key, value in cell.items() if key not in ('tiers', 'expected_control')}


def outcome_counts(outcomes):
    outcomes = list(outcomes)
    return dict(wins=outcomes.count('won'), losses=outcomes.count('lost'), draws=0,
                time_limits=outcomes.count('time_limit'), reply_failures=outcomes.count('reply_failure'))


def map_breakdown(chosen, definitions):
    """Win / loss / draw per map for the board's drill-down; native = the matched QuantBot control."""
    maps = {}
    for item in chosen:
        name = definitions[item['cell']['cell_id']]['map']['name']
        maps.setdefault(name, []).append(item)
    rows = []
    for name, items in maps.items():
        native = [item['cell']['control']['outcome'] for item in items if item['cell'].get('control', {}).get('outcome')]
        rows.append(dict(map=name, cells=len(items), **outcome_counts(item['cell']['outcome'] for item in items),
                         native=outcome_counts(native) if native else None,
                         game_versions=sorted({item['game_version'] for item in items if item['game_version']})))
    return sorted(rows, key=lambda row: row['map'])


def aggregate_row(chosen, tier, tier_cells, definitions, *, tier_definition=None, skipped_after_win=()):
    """Board statistics over the chosen cell results of one tier."""
    cells = [item['cell'] for item in chosen]
    native = [cell for cell in cells if cell['outcome'] != 'reply_failure']
    planned = len(tier_cells)
    counts = outcome_counts(cell['outcome'] for cell in cells)
    controls = [cell['control']['outcome'] for cell in cells if cell.get('control', {}).get('outcome')]
    completed_count = len(cells) + len(skipped_after_win)

    def record(selected, total):
        return dict(games=sum(cell['outcome'] != 'reply_failure' for cell in selected),
                    resolved_cells=len(selected), planned_cells=total,
                    **outcome_counts(cell['outcome'] for cell in selected))

    row = dict(games=len(native), ladder_wins=counts['wins'], planned_cells=planned, resolved_cells=len(cells),
               cells_remaining=planned - completed_count, reliability_attempts=len(cells), **counts,
               win_rate=counts['wins'] / len(cells) if completed_count == planned and cells and tier != 'smoke' else None,
               win_seconds=sample([cell['simulated_seconds'] for cell in native if cell['outcome'] == 'won']),
               calls=sample([cell['model_calls'] + cell.get('reflection', {}).get('model_calls', 0) for cell in native]),
               cost_usd=sample([cell['cost_usd'] for cell in native if cell.get('cost_usd') is not None]),
               matched_yardstick=dict(wins=controls.count('won'), games=len(controls)),
               maps=map_breakdown(chosen, definitions), rank=None)
    if tier_definition and tier_definition.get('scoring') == 'survival_series':
        row['survival'] = survival_summary(cells, tier_cells, skipped_after_win)
    elif tier_definition and tier_definition.get('adaptive_rounds') and cells and all(cell['simulated_seconds'] is not None for cell in cells):
        limits = [definitions[cell['cell_id']]['time_limit_seconds'] for cell in cells]
        row['survived'] = dict(seconds=round(mean(survived_seconds(cell['outcome'], cell['simulated_seconds'], limit)
                                                             for cell, limit in zip(cells, limits)), 1),
                               limit_seconds=mean(limits))
    for difficulty in ('medium', 'hard', 'brutal'):
        row[difficulty] = record([cell for cell in cells if definitions[cell['cell_id']]['difficulty'] == difficulty],
                                 sum(cell['difficulty'] == difficulty for cell in tier_cells))
    return row


def ledger_groups(entries, manifest, pin, name):
    """One board group per tier of the pinned suite, each model row combining that model's runs.

    A ledger is (harness name, harness version, model, effort, seat route). Each tier cell takes
    its first resolved game from the run covering most of the tier (earliest first among equals),
    then from the others, provided the run's suite defines the cell identically. Gap-fill runs
    therefore add new tests to a model without replaying old ones."""
    current = {cell['id']: cell for cell in manifest['cells']}
    ledgers = {}
    for entry in entries:
        harness = entry['result']['harness']
        # Pre-release and other-route runs stay their own rows; they never pool with release runs.
        key = (harness['name'], harness['version'], harness['model_id'], harness['thinking_effort'], harness['seat_route'],
               entry['result']['run_before_release'])
        ledgers.setdefault(key, []).append(entry)
    suite = dict(id=manifest['suite_id'], version=manifest['suite_version'], manifest_sha256=pin['manifest_sha256'])
    groups = []
    for tier in manifest['tiers']:
        tier_definition = manifest['tiers'][tier]
        is_survival = tier_definition.get('scoring') == 'survival_series'
        tier_cells = [cell for cell in manifest['cells'] if tier in cell['tiers']]
        wanted = {cell['id']: cell_definition(cell) for cell in tier_cells}
        rows = []
        for key, items in ledgers.items():
            candidates = []
            for entry in items:
                definitions = {cell['id']: cell_definition(cell) for cell in entry['manifest']['cells']}
                usable = [cell for cell in entry['result']['cells']
                          if cell['cell_id'] in wanted and definitions.get(cell['cell_id']) == wanted[cell['cell_id']]]
                if usable:
                    candidates.append((entry, usable))
            if not candidates:
                continue
            candidates.sort(key=lambda pair: (-len(pair[1]), pair[0]['result']['created_at']))
            chosen = {}
            skipped_after_win = []
            if is_survival or tier_definition.get('adaptive_rounds'):
                # Sequential adaptive/learning series are self-contained; use the earliest complete/best-covered run.
                primary_entry, usable = candidates[0]
                for cell in usable:
                    chosen[cell['cell_id']] = dict(cell=cell, entry=primary_entry,
                                                   game_version=primary_entry['result']['game']['version'])
                skipped_after_win = [row for row in primary_entry['result'].get('skipped_after_win', [])
                                     if row['cell_id'] in wanted]
            else:
                for entry, usable in candidates:
                    for cell in usable:
                        chosen.setdefault(cell['cell_id'], dict(cell=cell, entry=entry,
                                                                game_version=entry['result']['game']['version']))
            ordered = [chosen[cell['id']] for cell in tier_cells if cell['id'] in chosen]
            contributing = [entry for entry, _ in candidates if any(item['entry'] is entry for item in ordered)]
            latest = max(contributing, key=lambda entry: entry['result']['created_at'])
            harness = latest['result']['harness']
            row = aggregate_row(ordered, tier, tier_cells, current,
                                tier_definition=tier_definition, skipped_after_win=skipped_after_win)
            self_reported = any(entry['self_reported'] for entry in contributing)
            row.update(model=harness['model_id'], effort=harness['thinking_effort'],
                       name=name(harness['model_id'], harness['thinking_effort']),
                       billing=harness['configuration'].get('billing', 'unreported'),
                       suite=suite, tier=tier, game_version=', '.join(sorted({item['game_version'] for item in ordered if item['game_version']})),
                       harness=dict(harness, url=harness['repository']), self_reported=self_reported,
                       verification='self_reported' if self_reported else 'run_by_us', run_before_release=key[-1],
                       run_id='+'.join(entry['result']['run_id'] for entry in contributing),
                       created_at=latest['result']['created_at'], evidence_url=contributing[0]['evidence'],
                       runs=[dict(run_id=entry['result']['run_id'], evidence_url=entry['evidence'],
                                  suite_version=entry['result']['suite']['version'],
                                  game_version=entry['result']['game']['version'],
                                  cells=sum(item['entry'] is entry for item in ordered)) for entry in contributing])
            rows.append(row)
        if not rows and not tier_definition.get('ranked'):
            continue
        # A ranked tier no model has played yet stays on the board: its yardstick shows the gap to fill.
        for row in rows:
            if row['run_before_release'] or row['harness']['seat_route'] != manifest['seat_route']:
                row['win_rate'] = None
        if is_survival:
            def _surv_key(r):
                s = r['survival']
                return survival_rank_key(s['best_outcome'], s['best_round'] or 999, s['best_simulated_seconds'] or 0.0)
            ranked = sorted((row for row in rows if row['win_rate'] is not None),
                            key=lambda row: tuple(-v for v in _surv_key(row)) + (row['name'],))
            for index, row in enumerate(ranked, 1):
                previous = ranked[index - 2] if index > 1 else None
                row['rank'] = previous['rank'] if previous and _surv_key(row) == _surv_key(previous) else index
        else:
            def _win_key(row):
                # Equal wins: Lite ranks the longer survival first, the other tests the faster wins.
                if 'survived' in row:
                    return -row['win_rate'], -row['survived']['seconds']
                return -row['win_rate'], row['win_seconds']['median'] if row['win_seconds']['median'] is not None else float('inf')
            ranked = sorted((row for row in rows if row['win_rate'] is not None), key=lambda row: (*_win_key(row), row['name']))
            for index, row in enumerate(ranked, 1):
                previous = ranked[index - 2] if index > 1 else None
                row['rank'] = previous['rank'] if previous and _win_key(row) == _win_key(previous) else index
        reference = [dict(cell=dict(cell_id=cell['id'], outcome=cell['expected_control']['outcome'],
                                    simulated_seconds=cell['expected_control'].get('simulated_seconds'),
                                    model_calls=0, cost_usd=None), game_version=None) for cell in tier_cells]
        ref_skipped = []
        if is_survival and tier_definition.get('stop_on_win') and reference and reference[0]['cell']['outcome'] == 'won':
            won_cell = tier_cells[0]
            ref_skipped = [dict(cell_id=c['id'], series_id=c['series_id'], round=c['round'],
                                won_round=won_cell['round'], won_cell_id=won_cell['id'])
                           for c in tier_cells[1:]]
            reference = reference[:1]
        yardstick = aggregate_row(reference, tier, tier_cells, current,
                                  tier_definition=tier_definition, skipped_after_win=ref_skipped)
        yardstick.update(model='quantbot', name='QuantBot', effort='none', billing='built_in', suite=suite, tier=tier,
                         game_version='reference controls', calls=dict(median=0, n=len(reference)),
                         win_seconds=sample([item['cell']['simulated_seconds'] for item in reference
                                             if item['cell']['outcome'] == 'won' and item['cell']['simulated_seconds'] is not None]),
                         harness=dict(name='Native QuantBot', version=manifest['suite_version'], seat_route=manifest['seat_route'],
                                      url='dune-bench-method.html#how-it-works'),
                         run_before_release=False, self_reported=False, rank=None,
                         evidence_url=f"{RESULTS_ORIGIN}/{result_url_path(manifest['control_reference']['url'])}")
        versions = sorted({version for row in rows for version in row['game_version'].split(', ') if version})
        groups.append(dict(suite=suite, tier=tier, scoring=tier_definition.get('scoring', 'win_rate'),
                           seat_route=manifest['seat_route'],
                           game=dict(version=', '.join(versions), source_sha=None),
                           models=[*ranked, *(row for row in rows if row['rank'] is None)], yardstick=yardstick))
    order = {'standard': 0, 'lite': 1, 'all-against-atreides': 2, 'core': 3, 'full': 4}
    return sorted(groups, key=lambda group: (order.get(group['tier'], 99), group['tier']))
