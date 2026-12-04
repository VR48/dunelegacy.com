(() => {
    'use strict';

    const number = (value) => new Intl.NumberFormat('en-GB', {maximumFractionDigits: 1}).format(value);
    const time = (seconds) => {
        const rounded = Math.round(seconds);
        return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
    };
    const date = (value) => new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
    const small = (parent, text) => {
        const node = document.createElement('small');
        node.textContent = text;
        parent.append(node);
    };
    const cell = (row, label, text, detail) => {
        const node = document.createElement('td');
        node.dataset.label = label;
        node.textContent = text;
        if (detail) small(node, detail);
        row.append(node);
    };
    const record = (value) => `${value.wins}/${value.games}`;
    const resolvedRecord = (value) => `${value.wins}/${value.resolved_cells}`;

    function runLabels(parent, model) {
        const metadata = document.createElement('span');
        metadata.className = 'bench-run-meta';
        small(metadata, `Suite ${model.suite.version} / ${model.tier} cells; game ${model.game_version}`);
        const harness = document.createElement('small');
        const link = document.createElement('a');
        link.href = model.harness.url;
        link.textContent = `${model.harness.name} ${model.harness.version}`;
        harness.append('Harness: ', link);
        metadata.append(harness);
        small(metadata, 'Run by us; before the suite’s public release');
        parent.append(metadata);
    }

    function modelRow(model, yardstick = false) {
        const row = document.createElement('tr');
        const heading = document.createElement('th');
        heading.scope = 'row';
        const rank = document.createElement('span');
        rank.className = 'bench-rank';
        rank.textContent = model.rank ? `${model.rank}.` : '';
        heading.append(rank, document.createTextNode(model.name));
        small(heading, yardstick ? 'Yardstick: chooses its own builds' : `${model.resolved_cells}/8 balanced cells resolved`);
        runLabels(heading, model);
        row.append(heading);
        cell(row, 'Played', String(model.games), `n = ${model.games} games`);
        cell(row, 'Score', `${number(model.win_rate * 100)}%`, `${model.ladder_wins}/8 planned cells`);
        cell(row, 'Hard wins', resolvedRecord(model.hard), `n = ${model.hard.resolved_cells} resolved cells: ${model.hard.games} battles, ${model.hard.reply_failures} reply failures`);
        cell(row, 'Brutal wins', resolvedRecord(model.brutal), `n = ${model.brutal.resolved_cells} resolved cells: ${model.brutal.games} battles, ${model.brutal.reply_failures} reply failures`);
        cell(row, 'Reply failures', String(model.reply_failures), `n = ${model.reliability_attempts} counted ended attempts`);
        cell(row, 'Median win', model.win_seconds.n ? time(model.win_seconds.median) : 'No wins', `n = ${model.win_seconds.n} wins`);
        cell(row, 'Calls / game', model.calls.n ? number(model.calls.median) : 'Not available', `n = ${model.calls.n} games`);
        if (model.billing === 'subscription') {
            cell(row, 'USD / game', 'Subscription', `${model.games} completed games`);
        } else if (model.billing === 'built_in') {
            cell(row, 'USD / game', 'No model fee', `${model.games} completed games`);
        } else {
            cell(row, 'USD / game', model.cost_usd.n ? `$${model.cost_usd.median.toFixed(3)}` : 'Not available', `n = ${model.cost_usd.n} games`);
        }
        return row;
    }

    function harderRow(model, setups, yardstick = false) {
        const row = document.createElement('tr');
        const heading = document.createElement('th');
        heading.scope = 'row';
        heading.textContent = `${model.rank ? `${model.rank}. ` : ''}${model.name}`;
        small(heading, yardstick ? 'Yardstick: matched model cells' : model.cells_remaining ? `In progress: ${model.cells_remaining} cells remaining` : 'Balanced set complete');
        if (!yardstick) small(heading, model.harness_revision === 'cadence-v2' ? 'Cadence-v2 harness' : 'Older harness');
        row.append(heading);
        for (const setup of setups) {
            const result = model.cells[setup.id];
            cell(row, setup.label, record(result), `n = ${result.games} games; ${result.resolved_cells}/8 cells resolved${result.reply_failures ? `; ${result.reply_failures} reply failures` : ''}`);
            if (!yardstick && result.matched_yardstick) small(row.lastElementChild, `QuantBot: ${record(result.matched_yardstick)}, n = ${result.matched_yardstick.games}`);
        }
        cell(row, 'Total', record(model), `n = ${model.games} games; ${model.resolved_cells}/${model.planned_cells} cells resolved${model.reply_failures ? `; ${model.reply_failures} reply failures` : ''}`);
        if (!yardstick) small(row.lastElementChild, `Matched QuantBot: ${record(model.matched_yardstick)}, n = ${model.matched_yardstick.games}`);
        return row;
    }

    async function render() {
        const status = document.getElementById('bench-status');
        try {
            const response = await fetch('data/dune-bench.json', {cache: 'no-store'});
            if (!response.ok) throw new Error('Results unavailable');
            const data = await response.json();
            const models = document.getElementById('bench-models');
            const ranked = data.models.filter(model => model.rank !== null);
            const pending = data.models.filter(model => model.rank === null);
            for (const model of ranked) models.append(modelRow(model));
            if (pending.length) {
                const list = document.getElementById('bench-in-progress-list');
                for (const model of pending) {
                    const item = document.createElement('li');
                    item.textContent = `${model.name}: ${model.wins}/${model.games} counted completed games won. Hard ${resolvedRecord(model.hard)}, Brutal ${resolvedRecord(model.brutal)} wins / resolved cells. Reply failures: ${model.reply_failures}. Cells resolved: ${model.resolved_cells}/8; cells remaining: ${model.cells_remaining}.`;
                    runLabels(item, model);
                    list.append(item);
                }
                document.getElementById('bench-in-progress').hidden = false;
            }
            document.getElementById('bench-yardstick').append(modelRow(data.yardstick, true));
            document.getElementById('bench-table').hidden = false;
            const completed = data.models.reduce((sum, model) => sum + model.games, 0);
            const latest = new Date(data.generated_at).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false});
            document.getElementById('bench-asof').textContent = `Results as of ${latest} AEDT. More games running.`;
            const standardDate = new Date(data.standard_generated_at || data.generated_at).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false});
            document.getElementById('bench-standard-asof').textContent = `Historical core snapshot: ${standardDate} AEDT. Other sections may have newer results.`;
            status.textContent = `${ranked.length} models have all 8 balanced cells resolved. ${completed} counted completed model games, plus ${data.yardstick.games} QuantBot yardstick games. Results are provisional.`;
            const excluded = document.createElement('p');
            const interrupted = data.excluded.interrupted;
            const unfinished = data.excluded.unfinished;
            excluded.textContent = `${data.excluded.reply_failures} model reply failures cost their first-resolved matchup cell. ${interrupted} interrupted attempts (rate limits, budget, provider overload or harness faults) and ${unfinished} unfinished attempts do not resolve a cell. ${data.replays.length} later standard-ladder replays are kept in the data as provenance only, not counted again. Short checks and games outside these sets are not included.`;
            document.getElementById('bench-exclusions').append(excluded);
            const coverage = document.getElementById('bench-coverage');
            for (const model of [...data.models, data.yardstick]) {
                const item = document.createElement('li');
                item.textContent = `${model.name}: counted completed games, Harkonnen ${record(model.houses.harkonnen)}, Atreides ${record(model.houses.atreides)} wins. Starts: ${model.starts.normal} normal, ${model.starts.swapped} reversed. ${model.resolved_cells}/8 cells resolved; ${model.cells_remaining} remaining. Reply failures: ${model.reply_failures}.${model.excluded ? ` Interrupted: ${model.excluded.interrupted}; unfinished: ${model.excluded.unfinished}.` : ''}`;
                coverage.append(item);
            }
            document.getElementById('bench-date-range').textContent = `Ranked games completed ${date(data.date_start)}${data.date_start === data.date_end ? '' : ` to ${date(data.date_end)}`} (AEDT). All figures come from the downloadable snapshot.`;
            const harder = data.harder_starts;
            const allRanked = [...ranked, ...(harder ? harder.models.filter(model => model.rank !== null) : [])];
            document.getElementById('bench-thinking').textContent = allRanked.length && allRanked.every(model => model.effort === 'low')
                ? 'All currently ranked rows used the same low thinking setting. Thinking levels are shown in the row names; higher-effort runs stay separate.'
                : 'Thinking levels are shown in the row names. Different levels stay in separate rows, not pooled.';
            if (harder) {
                const heading = document.getElementById('bench-harder-head');
                for (const label of ['Model', ...harder.setups.map(setup => setup.label), 'Total']) {
                    const column = document.createElement('th');
                    column.scope = 'col';
                    column.textContent = label;
                    heading.append(column);
                }
                const body = document.getElementById('bench-harder-models');
                for (const model of harder.models) body.append(harderRow(model, harder.setups));
                document.getElementById('bench-harder-yardstick').append(harderRow(harder.yardstick, harder.setups, true));
                document.getElementById('bench-harder-status').textContent = `${harder.models.filter(model => model.cells_remaining).length} incomplete model sets. Each has ${harder.planned_cells} planned cells across these ${harder.setups.length} starts, with a ${harder.limit_minutes}-minute game limit. Different harness revisions are not ranked against each other.`;
                document.getElementById('bench-harder-table').hidden = false;
            }
            if (data.other_maps) {
                const sweep = data.other_maps;
                const body = document.getElementById('bench-maps-body');
                for (const map of sweep.maps) {
                    for (const model of sweep.models) {
                        const result = model.cells[map.id];
                        const row = document.createElement('tr');
                        const heading = document.createElement('th');
                        heading.scope = 'row';
                        heading.textContent = map.label;
                        small(heading, `${map.minutes}-minute limit; ${map.planned_cells} planned cells`);
                        row.append(heading);
                        cell(row, 'Model', model.name, model.harness_revision === 'cadence-v2' ? 'Cadence-v2 harness' : 'Older harness');
                        cell(row, 'Wins / resolved', resolvedRecord(result), `n = ${result.resolved_cells} resolved: ${result.games} battles, ${result.reply_failures} reply failures`);
                        cell(row, 'Matched QuantBot', result.matched_yardstick.games ? record(result.matched_yardstick) : 'Not available', `n = ${result.matched_yardstick.games} matched controls`);
                        cell(row, 'Cells remaining', String(result.cells_remaining), 'Unranked');
                        body.append(row);
                    }
                }
                document.getElementById('bench-maps-status').textContent = sweep.models.map(model => `${model.name}, ${model.harness_revision}: ${model.wins}/${model.resolved_cells} wins / resolved cells, ${model.losses} battle losses, ${model.reply_failures} reply failures and ${model.cells_remaining}/${model.planned_cells} cells remaining.`).join(' ');
                document.getElementById('bench-maps-table').hidden = false;
            }
            if (data.replications.length) {
                const section = document.getElementById('bench-replications');
                const heading = document.createElement('h3');
                heading.textContent = 'Independent repeat checks';
                const intro = document.createElement('p');
                intro.textContent = 'Repeated matchups run separately on Linux. Shown here, not added to the ladder: repeated cells would upset its house balance.';
                section.append(heading, intro);
                for (const game of data.replications) {
                    const paragraph = document.createElement('p');
                    const name = data.models.find((model) => model.model === game.model && model.effort === game.effort).name;
                    paragraph.textContent = `${name}, ${game.difficulty === 'hard' ? 'Hard' : 'Brutal'}, ${game.house === 'atreides' ? 'Atreides' : 'Harkonnen'}: ${game.outcome === 'won' ? 'win' : game.outcome} at ${time(game.seconds)}; ${game.calls === null ? 'calls not recorded' : `${game.calls} calls`}${game.cost_usd === null ? '' : `; $${game.cost_usd.toFixed(3)}`}. n = 1 game.`;
                    section.append(paragraph);
                }
                section.hidden = false;
            }
            if (data.example) {
                const example = data.example;
                document.getElementById('bench-example-label').textContent = `${example.model}, ${example.difficulty}, ${time(example.seconds)} elapsed, ${time(example.time_left_seconds)} left. n = 1 turn.`;
                document.getElementById('bench-report').textContent = example.report;
                document.getElementById('bench-reply').textContent = example.reply;
                document.getElementById('bench-example-note').textContent = example.omitted;
                document.getElementById('bench-example').hidden = false;
            }
        } catch (error) {
            status.textContent = 'The results could not be loaded. Use the data download above or try again.';
        }
    }

    render();
})();
