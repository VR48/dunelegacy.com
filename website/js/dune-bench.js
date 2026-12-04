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

    function modelRow(model, yardstick = false) {
        const row = document.createElement('tr');
        const heading = document.createElement('th');
        heading.scope = 'row';
        const rank = document.createElement('span');
        rank.className = 'bench-rank';
        rank.textContent = model.rank ? `${model.rank}.` : '';
        heading.append(rank, document.createTextNode(model.name));
        small(heading, yardstick ? 'Yardstick: chooses its own builds' : model.games ? `${model.coverage}/8 matchup cells completed` : 'Not ranked: no completed games');
        row.append(heading);
        cell(row, 'Played', String(model.games), `n = ${model.games} games`);
        cell(row, 'Wins', model.games ? `${number(model.win_rate * 100)}%` : 'No result', `${model.wins}/${model.games} wins`);
        cell(row, 'Hard wins', record(model.hard), `n = ${model.hard.games} games`);
        cell(row, 'Brutal wins', record(model.brutal), `n = ${model.brutal.games} games`);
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

    async function render() {
        const status = document.getElementById('bench-status');
        try {
            const response = await fetch('data/dune-bench.json', {cache: 'no-store'});
            if (!response.ok) throw new Error('Results unavailable');
            const data = await response.json();
            const models = document.getElementById('bench-models');
            for (const model of data.models) models.append(modelRow(model));
            document.getElementById('bench-yardstick').append(modelRow(data.yardstick, true));
            document.getElementById('bench-table').hidden = false;
            const completed = data.models.reduce((sum, model) => sum + model.games, 0);
            const latest = new Date(data.generated_at).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false});
            document.getElementById('bench-asof').textContent = `Results as of ${latest} AEDT. More games running.`;
            status.textContent = `${completed} completed model games, plus ${data.yardstick.games} QuantBot yardstick games. Small samples. Results are provisional.`;
            const excluded = document.createElement('p');
            const interrupted = data.excluded.interrupted;
            const unfinished = data.excluded.unfinished;
            excluded.textContent = `Excluded from scoring: ${interrupted} interrupted attempts (rate limits, provider or harness faults). A further ${unfinished} unfinished attempts do not count. Short checks and games outside this ladder are not counted as exclusions. No interrupted game is a strategic defeat.`;
            document.getElementById('bench-exclusions').append(excluded);
            const coverage = document.getElementById('bench-coverage');
            for (const model of [...data.models, data.yardstick]) {
                const item = document.createElement('li');
                item.textContent = `${model.name}: Harkonnen ${record(model.houses.harkonnen)}, Atreides ${record(model.houses.atreides)} wins. Starts: ${model.starts.normal} normal, ${model.starts.swapped} reversed. ${model.coverage}/8 cells completed.${model.excluded ? ` Excluded: ${model.excluded.interrupted} interrupted, ${model.excluded.unfinished} unfinished.` : ''}`;
                coverage.append(item);
            }
            document.getElementById('bench-date-range').textContent = `Ranked games completed ${date(data.date_start)}${data.date_start === data.date_end ? '' : ` to ${date(data.date_end)}`} (AEDT). All figures come from the downloadable snapshot.`;
            if (data.replications.length) {
                const section = document.getElementById('bench-replications');
                const heading = document.createElement('h3');
                heading.textContent = 'Independent repeat checks';
                const intro = document.createElement('p');
                intro.textContent = 'Repeated matchups run separately on Linux. Shown here, not added to the ladder: repeated cells would upset its house balance.';
                section.append(heading, intro);
                for (const game of data.replications) {
                    const paragraph = document.createElement('p');
                    const name = data.models.find((model) => model.model === game.model).name;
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
