"""Materialise benchmark content from the checked-in snapshot for plain readers."""
from datetime import datetime
from html import escape
from html.parser import HTMLParser
from zoneinfo import ZoneInfo


VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}


class Elements(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.lines = [0]
        for index, char in enumerate(source):
            if char == '\n':
                self.lines.append(index + 1)
        self.stack = []
        self.elements = {}
        self.feed(source)

    def _position(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        key = attributes.get('id')
        if 'data-bench-instructions' in attributes:
            key = '@instructions'
        if 'data-bench-core-budgets' in attributes:
            key = '@budgets'
        start = self._position()
        if tag not in VOID:
            self.stack.append((tag, key, start, start + len(self.get_starttag_text()), attributes))

    def handle_endtag(self, tag):
        if not self.stack or self.stack[-1][0] != tag:
            raise ValueError(f'Unbalanced benchmark HTML near </{tag}>')
        _, key, start, inner, attributes = self.stack.pop()
        if key:
            if key in self.elements:
                raise ValueError(f'Duplicate benchmark element: {key}')
            self.elements[key] = (start, inner, self._position(), attributes)


def rewrite(source, values, visibility):
    elements = Elements(source).elements
    edits = []
    for key, value in values.items():
        start, inner, end, _ = elements[key]
        if source[inner:end] != value:
            edits.append((inner, end, value))
    for key, visible in visibility.items():
        start, inner, _, attributes = elements[key]
        opening = source[start:inner]
        if 'hidden' in attributes and visible:
            opening = opening.replace(' hidden', '', 1)
        elif 'hidden' not in attributes and not visible:
            opening = opening[:-1] + ' hidden>'
        if opening != source[start:inner]:
            edits.append((start, inner, opening))
    for start, end, value in sorted(edits, reverse=True):
        source = source[:start] + value + source[end:]
    return source


def text(value):
    return escape(str(value), quote=True)


def link(label, url):
    return f'<a href="{text(url)}">{text(label)}</a>'


def number(value):
    return f'{value:,.1f}'.rstrip('0').rstrip('.')


def clock(seconds):
    seconds = int(seconds + .5)
    return f'{seconds // 60}:{seconds % 60:02d}'


def duration(seconds):
    if seconds >= 3600:
        amount, unit = round(seconds / 3600, 1), 'hour'
    elif seconds >= 60:
        amount, unit = int(seconds / 60 + .5), 'minute'
    else:
        amount, unit = seconds, 'second'
    return f'{number(amount)} {unit}{"" if amount == 1 else "s"}'


def stamp(value):
    date = datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(ZoneInfo('Australia/Melbourne'))
    return f'{date.day} {date:%B %Y at %H:%M} {date.tzname()}'


def paragraph(value, css='bench-fine'):
    return f'<p class="{css}">{text(value)}</p>'


def cell(value, detail=None, *, heading=False, markup=False):
    tag = 'th' if heading else 'td'
    scope = ' scope="row"' if heading else ''
    small = f'<small>{text(detail)}</small>' if detail is not None else ''
    return f'<{tag}{scope}>{value if markup else text(value)}{small}</{tag}>'


def row(values):
    return '<tr>' + ''.join(values) + '</tr>'


def table(headers, rows, caption):
    return ('<div class="bench-table-wrap" tabindex="0" role="region" aria-label="' + text(caption) + '">'
            '<table class="bench-table"><caption>' + text(caption) + '</caption><thead><tr>'
            + ''.join(f'<th scope="col">{text(header)}</th>' for header in headers)
            + '</tr></thead><tbody>' + ''.join(row([cell(value, heading=index == 0) for index, value in enumerate(values)]) for values in rows)
            + '</tbody></table></div>')


def instructions(pin, mode):
    rows = []
    for tier, settings in pin['tiers'].items():
        reference = pin['quantbot']['tiers'][tier]
        score = f'{reference["wins"]}/{reference["total"]}'
        if reference['time_limits']:
            score += f'; {reference["time_limits"]} draws'
        minimum, maximum = settings['estimated_calls']
        costs = settings['estimated_m4_cost_usd']
        rows.append([tier, settings['cell_count'], score, f'{number(minimum)} to {number(maximum)}',
                     f'{duration(minimum * 5)} to {duration(maximum * 5)}', f'${costs[0]} to ${costs[1]}'])
    result = table(['Tier', 'Games', 'QuantBot reference', 'Decision calls, estimate', 'Model-wait time, estimate', 'M4 cost/tier, estimate (USD)'], rows,
                   f'Suite {pin["suite_version"]} · dune-bench-1.0.0 · standard is the default ranked tier; smoke is not ranked.')
    result += paragraph('Verified from clean clones: macOS build, 10 controls and model run; Linux build and 10 controls.')
    result += paragraph('Planning estimates use historical M4 ranges and assume five seconds per decision, not measured wall times, provider quotes or spending caps. Add simulation, startup and build time; larger models can cost more.')
    if mode == 'tiers':
        return result
    opened = ' open' if mode == 'full' else ''
    result += f'<details class="bench-details" id="harness-example"{opened}><summary>Set up your own harness</summary><p class="bench-fine">'
    result += link('Set up your own harness', 'dune-bench-harness.html') + '. Start with a working script, without an AI account or API key. Includes downloads, installation, the connection to the game and troubleshooting.</p></details>'
    rules = [
        ['Model identity', 'Name the model actually called. Do not label scripted policies as an AI model.'],
        ['Provider errors', 'Void infrastructure attempts, not losses. Keep evidence; stop on HTTP 402, restore balance and resume the same directory.'],
        ['Reply errors', 'Exactly one correction; a second reply failure costs the cell. First resolved attempt counts.'],
        ['Human help and learning', 'Declare assistance, prompts, tools, memory, playbooks, learning and game order. External submissions are self-reported.'],
        ['Game boundary', 'Do not change game/data/cells, native permissions or pause rules. Do not read hidden state, private logs or native pipes.'],
        ['Suite version', 'Major: protocol/scoring/authority. Minor: cells or settings. Patch: compatible fixes or clarification. Keep tier, build, route and harness labels separate.'],
    ]
    docs = 'https://github.com/dunecity-project/dunecity/blob/dune-bench-1.0.0/docs/dune-bench/'
    result += f'<details class="bench-details" id="submission-rules"{opened}><summary>Valid runs, submissions and versions</summary>'
    result += table(['Rule', 'Requirement'], rules, 'Suite 1.0.0 · vanilla, fog off, real observer route. Historical human-seat rows remain pre-release.')
    result += '<p class="bench-fine">Validate result.json, preserve its hashed evidence and ' + link('open a result PR', 'https://github.com/VR48/dunelegacy.com/compare?template=bench-result.md')
    result += ' adding website/bench-results/submissions/RUN_ID.json. Include model/effort, harness version/configuration, game source SHA and evidence URL. ' + link('Submission rules', docs + 'SUBMITTING.md') + '.</p>'
    return result + link('Suite settings, map caveats and version history', docs + 'SUITE.md') + '</details>'


def budgets(data):
    rows = []
    for model in sorted((model for model in data['models'] if model['model'] == 'MiniMax-M4'), key=lambda model: model['effort'] != 'low'):
        budget = model['budget']
        wall = budget['wall_seconds']
        timing = f'Not fully recorded (n={wall["n"]})' if wall['total'] is None else f'{duration(wall["total"])} summed; {int(wall["minimum"] / 60 + .5)} to {int(wall["maximum"] / 60 + .5)} min/cell (n={wall["n"]})'
        cost = 'Unknown' if budget['cost_usd'] is None else f'${budget["cost_usd"]:.2f}'
        rows.append([model['name'], model['effort'], f'{model["resolved_cells"]}/{model["planned_cells"]}', number(budget['model_calls']), cost, timing])
    return table(['Model', 'Thinking', 'Resolved cells', 'Total calls', 'Total cost (USD)', 'Recorded cell wall time'], rows,
                 'Observed pre-release core runs, not current price quotes: one complete eight-cell ladder per row.')


def model_name(model):
    return model['name'].removesuffix(f' ({model["effort"]})')


def cost(model):
    if model['billing'] in ('subscription', 'built_in'):
        return 'Subscription' if model['billing'] == 'subscription' else 'No fee'
    return f'${model["cost_usd"]["median"]:.3f}' if model['cost_usd']['n'] else 'Not recorded'


def cost_n(model):
    return model['games'] if model['billing'] in ('subscription', 'built_in') else model['cost_usd']['n']


def record(value):
    return f'{value["wins"]}/{value["games"]}'


def draws(value):
    # A game that reaches its time limit without an elimination is a draw.
    return value.get('draws', 0) + value.get('time_limits', 0)


def wld(value):
    return f'{value["wins"]} / {value["losses"]} / {draws(value)}'


MAP_HEADERS = ['Map', 'Games', 'Win / Loss / Draw', 'QuantBot W / L / D', 'Game']


def maps_row(model, columns):
    """Hidden per-map breakdown under a leaderboard row; the Maps button opens it."""
    if not model.get('maps'):
        return ''
    body = ''.join(row([cell(item['map'], heading=True), cell(item['cells']), cell(wld(item)),
                        cell(wld(item['native']) if item['native'] else '—'),
                        cell(', '.join(item['game_versions']) or '—')]) for item in model['maps'])
    return (f'<tr class="bench-maps" hidden><td colspan="{columns}"><table class="bench-table bench-maps-table"><thead><tr>'
            + ''.join(f'<th scope="col">{text(header)}</th>' for header in MAP_HEADERS)
            + '</tr></thead><tbody>' + body + '</tbody></table></td></tr>')


def harness_cell(model):
    harness = model['harness']
    url = harness['url']
    if url.startswith('#'):
        url = 'dune-bench-method.html' + url
    flags = [flag for cond, flag in ((harness.get('human_in_the_loop'), 'Human-assisted'),
                                     (harness.get('learns_across_games'), 'Learns between games')) if cond]
    markup = link(f'{harness["name"]} {harness["version"]}', url)
    if flags:
        markup += f'<small>{text("; ".join(flags))}</small>'
    return cell(markup, markup=True)


def survival_rounds_text(model):
    s = model['survival']
    parts = []
    for r in s['rounds']:
        if r['outcome'] == 'skipped_after_win':
            if model.get('model') == 'quantbot':
                continue
            parts.append(f"R{r['round']} skip")
        elif r['outcome'] == 'pending':
            parts.append(f"R{r['round']} …")
        elif r['outcome'] == 'won':
            parts.append(f"R{r['round']} Win {clock(r['simulated_seconds'])}")
        elif r['outcome'] == 'time_limit':
            parts.append(f"R{r['round']} Draw")
        elif r['outcome'] == 'reply_failure':
            parts.append(f"R{r['round']} fail")
        else:
            parts.append(f"R{r['round']} {clock(r['simulated_seconds'])}")
    return ' → '.join(parts) or '—'


def survival_score(model):
    s = model['survival']
    best = s['best_outcome']
    deadline = clock(s['deadline_seconds'])
    if best == 'won':
        main = f"Win R{s['won_round']} ({clock(s['best_simulated_seconds'])})"
    elif best == 'time_limit':
        main = f"Draw {deadline} (R{s['best_round']})"
    elif best == 'lost':
        main = f"Lost {clock(s['best_simulated_seconds'])} / {deadline}"
    elif best == 'reply_failure':
        main = 'Reply failed'
    else:
        main = 'Pending'
    detail = '1-shot benchmark' if model.get('model') == 'quantbot' else survival_rounds_text(model)
    return main, detail


def survival_row(model):
    s = model['survival']
    name = text(model_name(model))
    if model.get('evidence_url'):
        name += '<small>' + link('Self-reported' if model['self_reported'] else 'Run by us', model['evidence_url']) + '</small>'
    score_main, _ = survival_score(model)
    if model.get('model') == 'quantbot':
        score_detail = '1-shot benchmark'
    elif s.get('best_round'):
        score_detail = f'Best: Round {s["best_round"]} of {s["total_rounds"]}'
    else:
        score_detail = f'{s["rounds_played"]}/{s["total_rounds"]} rounds'
    harness = model['harness']
    url = harness['url']
    if url.startswith('#'):
        url = 'dune-bench-method.html' + url
    flags = [flag for cond, flag in ((harness.get('human_in_the_loop'), 'Human-assisted'),
                                     (harness.get('learns_across_games'), 'Learns between games')) if cond]
    harness_markup = link(f'{harness["name"]} {harness["version"]}', url)
    if flags:
        harness_markup += f'<small>{text("; ".join(flags))}</small>'
    return row([
        cell(model.get('rank') or ''),
        cell(name, heading=True, markup=True),
        cell(score_main, score_detail),
        cell(survival_rounds_text(model)),
        cell(model['effort']),
        cell(harness_markup, markup=True),
        cell(number(model['calls']['median']) if model['calls']['n'] else 'Not recorded', f'n = {model["calls"]["n"]}'),
        cell(cost(model), f'n = {cost_n(model)}'),
    ])


def leader_cells(model):
    name = text(model_name(model))
    if model.get('evidence_url'):
        name += '<small>' + link('Self-reported' if model['self_reported'] else 'Run by us', model['evidence_url']) + '</small>'
    if model.get('maps'):
        name += '<small><button type="button" class="bench-maps-toggle" aria-expanded="false">Maps</button></small>'
    if model.get('survival'):
        score_main, score_detail = survival_score(model)
        score_cell = cell(score_main, score_detail)
    else:
        score_cell = cell(f'{model["ladder_wins"]}/{model["planned_cells"]} ({number(model["win_rate"] * 100)}%)', f'{model["games"]} games' + (f'; {model["reply_failures"]} reply failures' if model['reply_failures'] else ''))
    cells = [cell(model.get('rank') or ''), cell(name, heading=True, markup=True),
             score_cell,
             cell(wld(model), f'{model["games"]} games'),
             cell(model['effort']), harness_cell(model)]
    for difficulty in ('hard', 'brutal'):
        result = model[difficulty]
        cells.append(cell(f'{result["wins"]}/{result["resolved_cells"]}', f'W/L/D {wld(result)}' + (f'; {result["reply_failures"]} reply failed' if result['reply_failures'] else '')))
    wins = model['win_seconds']
    cells += [cell(clock(wins['median']) if wins['n'] else 'Not recorded' if model['wins'] else 'No wins', f'n = {wins["n"]}'),
              cell(number(model['calls']['median']) if model['calls']['n'] else 'Not recorded', f'n = {model["calls"]["n"]}'),
              cell(cost(model), f'n = {cost_n(model)}')]
    return cells


def leader(model):
    cells = leader_cells(model)
    return row(cells) + maps_row(model, len(cells))


def empty_tier(columns):
    return f'<tr class="bench-empty"><td colspan="{columns}">No model has played this tier yet.</td></tr>'


def board(data):
    legacy = dict(suite=data['models'][0]['suite'], tier='core', game={'version': data['game_version']}, models=data['models'], yardstick=data['yardstick'], historical=True, seat_route='human')
    groups = [legacy] + [group for group in data['public_suite']['groups']
                         if not group['models'] or any(model['rank'] is not None for model in group['models'])]
    selected = next((index for index, group in enumerate(groups) if group['tier'] == 'standard' and group['seat_route'] == 'observer'), 0)
    group = groups[selected]
    options = []
    for index, item in enumerate(groups):
        label = f'Pre-release core / human seat / game {item["game"]["version"]}' if item.get('historical') else f'{item["tier"]} {item["suite"]["version"]} / {item["seat_route"]}' + (f' / game {item["game"]["version"]}' if item['game']['version'] else ' / no model runs yet') + (f' / {item["game"]["source_sha"][:8]}' if item['game'].get('source_sha') else '')
        options.append(f'<option value="{index}"' + (' selected' if index == selected else '') + '>' + text(label) + '</option>')
    values = {'bench-group': ''.join(options), 'bench-models': ''.join(leader(model) for model in group['models'] if model['rank'] is not None) or empty_tier(len(leader_cells(group['yardstick']))), 'bench-yardstick': leader(group['yardstick']),
              'bench-status': text(f'{"Pre-release core" if group.get("historical") else group["suite"]["version"] + "/" + group["tier"]} · {group["seat_route"]} route{" · game " + group["game"]["version"] if group["game"]["version"] else ""} · small samples. Snapshot: {stamp(data["generated_at"])}. ') + link('Raw scores', 'data/dune-bench.json')}
    visible = {'bench-table': True}
    aaa = next((item for item in data['public_suite']['groups'] if item.get('scoring') == 'survival_series'), None)
    if aaa:
        s = aaa['yardstick']['survival']
        game_note = f' · game {aaa["game"]["version"]}' if aaa['game']['version'] else ''
        values['bench-aaa-caption'] = (
            '<strong>All against Atreides</strong>'
            + text(f' · suite {aaa["suite"]["version"]} · 1v4 adaptive survival ({s["total_rounds"]} rounds, {clock(s["deadline_seconds"])} draw limit, no fog of war){game_note}; ranked by earliest win, then draw, then longest survival. ')
            + link('Method', 'dune-bench-method.html#scoring')
        )
        aaa_rows = ''.join(survival_row(model) for model in aaa['models'] if model['rank'] is not None)
        values['bench-aaa-models'] = aaa_rows or empty_tier(8)
        values['bench-aaa-yardstick'] = survival_row(aaa['yardstick'])
    visible['all-against-atreides'] = bool(aaa)
    harder = data['harder_starts']
    values['bench-harder-head'] = ''.join(f'<th scope="col">{text(label)}</th>' for label in ['Model', *(setup['label'] for setup in harder['setups']), 'Total'])
    rows = []
    for model in harder['models']:
        cells = [cell(model_name(model), f'{model["effort"]}; {model["harness_revision"]}', heading=True)]
        for setup in harder['setups']:
            result = model['cells'][setup['id']]
            cells.append(cell(record(result), f'QuantBot {record(result["matched_yardstick"])}; n = {result["games"]}' + (f'; {result["reply_failures"]} reply failures' if result['reply_failures'] else '')))
        cells.append(cell(record(model), f'QuantBot {record(model["matched_yardstick"])}; {model["resolved_cells"]}/{model["planned_cells"]} resolved'))
        rows.append(row(cells))
    values['bench-harder-models'] = ''.join(rows)
    visible['harder-starts'] = bool(rows)
    maps = data['other_maps']
    rows = []
    for map_ in [*maps['maps'], None]:
        for model in maps['models']:
            result = model['cells'][map_['id']] if map_ else model
            rows.append(row([cell(map_['label'] if map_ else 'All valid maps', f'{map_["minutes"]} min; {map_["planned_cells"]} cells' if map_ else f'{model["planned_cells"]} planned cells', heading=True),
                cell(model_name(model), f'{model["effort"]}; {model["harness_revision"]}'), cell(f'{result["wins"]}/{result["resolved_cells"]}', f'{result["games"]} completed games'),
                cell(record(result['matched_yardstick']), f'n = {result["matched_yardstick"]["games"]}'), cell(result['reply_failures']), cell(result['cells_remaining'])]))
    values['bench-maps-body'] = ''.join(rows)
    visible['other-maps'] = bool(rows)
    variants = {}
    for model in data['models']:
        variants.setdefault(model['model'], {})[model['effort']] = model
    rows = []
    for efforts in variants.values():
        if not {'low', 'high'} <= efforts.keys():
            continue
        cells = [cell(model_name(efforts['low']), heading=True)]
        for effort in ('low', 'high'):
            model = efforts[effort]
            cells.append(cell(f'{model["ladder_wins"]}/{model["planned_cells"]}', f'{number(model["calls"]["median"])} calls (n={model["calls"]["n"]}); {cost(model)} (n={cost_n(model)})'))
        rows.append(row(cells))
    values['bench-thinking-body'] = ''.join(rows)
    visible['thinking-effort'] = bool(rows)
    models = [*data['models'], *(model for group in data['public_suite']['groups'] for model in group['models'])]
    rows = []
    for model in models:
        if model['rank'] is not None or model['tier'] == 'smoke' or model['run_before_release']:
            continue
        rows.append(row([cell(model_name(model), f'{model["games"]} games; {model["tier"]} {model["suite"]["version"]}; game {model["game_version"]}; {model["harness"]["seat_route"]} route', heading=True),
                         cell(model['effort']), harness_cell(model), cell(f'{model["ladder_wins"]}/{model["planned_cells"]}'), cell(f'{model["resolved_cells"]}/{model["planned_cells"]}'), cell(model['reply_failures']), cell(model['cells_remaining'])]))
    values['bench-progress-body'] = ''.join(rows)
    visible['in-progress'] = bool(rows)
    return values, visible


def method(data):
    ranked = [model for model in data['models'] if model['rank'] is not None]
    excluded = data['excluded']
    values = {
        'bench-asof': text(f'Results as of {stamp(data["generated_at"])}. More games running.'),
        'bench-standard-asof': text(f'Historical core snapshot: {stamp(data.get("standard_generated_at", data["generated_at"]))}. Other sections may have newer results.'),
        'bench-status': text(f'{len(ranked)} models have all balanced cells resolved. {sum(model["games"] for model in data["models"])} counted completed model games, plus {data["yardstick"]["games"]} QuantBot yardstick games. Results are provisional.'),
        'bench-exclusions': paragraph(f'{excluded["reply_failures"]} model reply failures cost their first-resolved matchup cell. {excluded["interrupted"]} interrupted attempts (rate limits, budget, provider overload or harness faults) and {excluded["unfinished"]} unfinished attempts do not resolve a cell. {len(data["replays"])} later core-ladder replays are kept as provenance only, not counted again. Short checks and games outside these sets are not included.'),
        'bench-date-range': text(f'Ranked games completed {data["date_start"]} to {data["date_end"]} (AEDT). All figures come from the downloadable snapshot.'),
    }
    values['bench-coverage'] = ''.join('<li>' + text(f'{model["name"]}: counted completed games, Harkonnen {record(model["houses"]["harkonnen"])}, Atreides {record(model["houses"]["atreides"])} wins. Starts: {model["starts"]["normal"]} normal, {model["starts"]["swapped"]} reversed. {model["resolved_cells"]}/{model["planned_cells"]} cells resolved; {model["cells_remaining"]} remaining. Reply failures: {model["reply_failures"]}.') + '</li>' for model in [*data['models'], data['yardstick']])
    harder = data['harder_starts']
    values['bench-harder-status'] = text(f'{sum(bool(model["cells_remaining"]) for model in harder["models"])} incomplete model sets. Each has {harder["planned_cells"]} planned cells across {len(harder["setups"])} starts, with a {harder["limit_minutes"]}-minute game limit. Different harness revisions are not ranked against each other.')
    values['bench-maps-status'] = text(' '.join(f'{model["name"]}, {model["harness_revision"]}: {model["wins"]}/{model["resolved_cells"]} wins / resolved cells, {model["losses"]} battle losses, {model["reply_failures"]} reply failures and {model["cells_remaining"]}/{model["planned_cells"]} cells remaining.' for model in data['other_maps']['models']))
    replicas = data['replications']
    values['bench-replications'] = '<h3>Independent repeat checks</h3>' + paragraph('Repeated matchups run separately on Linux. Shown here, not added to the ladder: repeated cells would upset its house balance.') if replicas else ''
    for game in replicas:
        model = next(model for model in data['models'] if model['model'] == game['model'] and model['effort'] == game['effort'])
        values['bench-replications'] += paragraph(f'{model["name"]}, {game["difficulty"]}, {game["house"]}: {game["outcome"]} at {clock(game["seconds"])}; {game["calls"] if game["calls"] is not None else "unrecorded"} calls' + (f'; ${game["cost_usd"]:.3f}' if game['cost_usd'] is not None else '') + '. n = 1 game.')
    example = data['example']
    if example:
        values.update({'bench-example-label': text(f'{example["model"]}, {example["difficulty"]}, {clock(example["seconds"])} elapsed, {clock(example["time_left_seconds"])} left. n = 1 turn.'),
                       'bench-report': text(example['report']), 'bench-reply': text(example['reply']), 'bench-example-note': text(example['omitted'])})
    return values, {'bench-replications': bool(replicas), 'bench-example': bool(example)}


def render_pages(repo, data, *, check=False):
    from site_navigation import render_page
    website = repo / 'website'
    for filename in ('dune-bench.html', 'dune-bench-run.html', 'dune-bench-method.html', 'dune-bench-harness.html'):
        path = website / filename
        source = path.read_text()
        elements = Elements(source).elements
        mode = elements['@instructions'][3]['data-bench-instructions']
        values, visibility = {'@instructions': instructions(data['public_suite']['source'], mode)}, {}
        if filename == 'dune-bench.html':
            more, visibility = board(data)
            values.update(more)
        elif filename == 'dune-bench-method.html':
            more, visibility = method(data)
            values.update(more)
        elif filename == 'dune-bench-harness.html':
            values['@budgets'] = budgets(data)
        result = render_page(rewrite(source, values, visibility), filename)
        if result != source:
            if check:
                raise ValueError(f'{filename} has stale static content; run --refresh-metadata')
            path.write_text(result)
