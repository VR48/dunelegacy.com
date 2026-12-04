(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const number = value => new Intl.NumberFormat('en-GB', {maximumFractionDigits: 1}).format(value);
    const time = seconds => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
    const record = value => `${value.wins}/${value.games}`;
    const modelName = model => {
        const suffix = ` (${model.effort})`;
        return model.name.endsWith(suffix) ? model.name.slice(0, -suffix.length) : model.name;
    };
    const cost = model => model.billing === 'subscription' ? 'Subscription' : model.billing === 'built_in' ? 'No fee' : model.cost_usd.n ? `$${model.cost_usd.median.toFixed(3)}` : 'Not recorded';
    function add(row, text, detail, heading = false) {
        const node = document.createElement(heading ? 'th' : 'td');
        if (heading) node.scope = 'row';
        node.textContent = text;
        if (detail) {
            const small = document.createElement('small');
            small.textContent = detail;
            node.append(small);
        }
        row.append(node);
        return node;
    }
    function harness(row, model) {
        const node = add(row, '');
        const link = document.createElement('a');
        link.href = `dune-bench-method.html${model.harness.url}`;
        link.textContent = `${model.harness.name} ${model.harness.version}`;
        node.append(link);
    }
    function leaderRow(model) {
        const row = document.createElement('tr');
        add(row, model.rank === null || model.rank === undefined ? '' : String(model.rank));
        add(row, modelName(model), null, true);
        add(row, `${model.ladder_wins}/${model.planned_cells} (${number(model.win_rate * 100)}%)`, `${model.games} games${model.reply_failures ? `; ${model.reply_failures} reply failures` : ''}`);
        add(row, model.effort);
        harness(row, model);
        for (const difficulty of ['hard', 'brutal']) {
            const result = model[difficulty];
            add(row, `${result.wins}/${result.resolved_cells}`, `${result.games} games${result.reply_failures ? `; ${result.reply_failures} reply failed` : ''}`);
        }
        add(row, model.win_seconds.n ? time(model.win_seconds.median) : 'No wins', `n = ${model.win_seconds.n}`);
        add(row, model.calls.n ? number(model.calls.median) : 'Not recorded', `n = ${model.calls.n}`);
        add(row, cost(model), `n = ${model.billing === 'subscription' || model.billing === 'built_in' ? model.games : model.cost_usd.n}`);
        return row;
    }
    function sorting(entries) {
        const getters = {
            rank: model => model.rank, model: model => modelName(model), effort: model => model.effort,
            harness: model => `${model.harness.name} ${model.harness.version}`, score: model => model.win_rate,
            hard: model => model.hard.wins / model.hard.resolved_cells,
            brutal: model => model.brutal.wins / model.brutal.resolved_cells,
            time: model => model.win_seconds.median, calls: model => model.calls.median,
            cost: model => model.cost_usd.median
        };
        let active = 'rank', ascending = true;
        for (const button of document.querySelectorAll('[data-sort]')) {
            button.addEventListener('click', () => {
                const key = button.dataset.sort;
                ascending = key === active ? !ascending : !['score', 'hard', 'brutal'].includes(key);
                active = key;
                entries.sort((a, b) => {
                    const left = getters[key](a.model), right = getters[key](b.model);
                    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
                    const order = typeof left === 'string' ? left.localeCompare(right) : left - right;
                    return (ascending ? order : -order) || a.model.rank - b.model.rank;
                });
                byId('bench-models').replaceChildren(...entries.map(entry => entry.node));
                for (const header of document.querySelectorAll('#bench-table thead th')) header.removeAttribute('aria-sort');
                button.parentElement.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
            });
        }
    }
    async function render() {
        try {
            const response = await fetch('data/dune-bench.json', {cache: 'no-store'});
            if (!response.ok) throw new Error('Results unavailable');
            const data = await response.json();
            const entries = data.models.filter(model => model.rank !== null).map(model => ({model, node: leaderRow(model)}));
            byId('bench-models').append(...entries.map(entry => entry.node));
            byId('bench-yardstick').append(leaderRow(data.yardstick));
            byId('bench-table').hidden = false;
            sorting(entries);
            const first = entries[0].model;
            const asof = new Date(data.standard_generated_at || data.generated_at).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false});
            byId('bench-status').textContent = `${first.suite.version}/${first.tier} · game ${data.game_version} (development builds) · ${asof} AEDT · pre-release runs · small samples.`;
            if (data.harder_starts) {
                const harder = data.harder_starts;
                for (const label of ['Model', ...harder.setups.map(setup => setup.label), 'Total']) {
                    const heading = document.createElement('th');
                    heading.scope = 'col';
                    heading.textContent = label;
                    byId('bench-harder-head').append(heading);
                }
                for (const model of harder.models) {
                    const row = document.createElement('tr');
                    add(row, modelName(model), `${model.effort}; ${model.harness_revision === 'cadence-v2' ? 'cadence-v2' : 'older harness'}`, true);
                    for (const setup of harder.setups) {
                        const result = model.cells[setup.id];
                        add(row, record(result), `QuantBot ${record(result.matched_yardstick)}; n = ${result.games}${result.reply_failures ? `; ${result.reply_failures} reply failures` : ''}`);
                    }
                    add(row, record(model), `QuantBot ${record(model.matched_yardstick)}; ${model.resolved_cells}/${model.planned_cells} resolved`);
                    byId('bench-harder-models').append(row);
                }
                byId('harder-starts').hidden = false;
            }
            if (data.other_maps) {
                for (const map of data.other_maps.maps) {
                    for (const model of data.other_maps.models) {
                        const result = model.cells[map.id];
                        const row = document.createElement('tr');
                        add(row, map.label, `${map.minutes} min; ${map.planned_cells} cells`, true);
                        add(row, modelName(model), `${model.effort}; ${model.harness_revision}`);
                        add(row, `${result.wins}/${result.resolved_cells}`, `${result.games} completed games`);
                        add(row, record(result.matched_yardstick), `n = ${result.matched_yardstick.games}`);
                        add(row, String(result.reply_failures));
                        add(row, String(result.cells_remaining));
                        byId('bench-maps-body').append(row);
                    }
                }
                for (const model of data.other_maps.models) {
                    const row = document.createElement('tr');
                    add(row, 'All valid maps', `${model.planned_cells} planned cells`, true);
                    add(row, modelName(model), `${model.effort}; ${model.harness_revision}`);
                    add(row, `${model.wins}/${model.resolved_cells}`, `${model.games} completed games`);
                    add(row, record(model.matched_yardstick), `n = ${model.matched_yardstick.games}`);
                    add(row, String(model.reply_failures));
                    add(row, String(model.cells_remaining));
                    byId('bench-maps-body').append(row);
                }
                byId('other-maps').hidden = false;
            }
            const variants = new Map();
            for (const model of data.models) {
                if (!variants.has(model.model)) variants.set(model.model, new Map());
                variants.get(model.model).set(model.effort, model);
            }
            for (const efforts of variants.values()) {
                if (!efforts.has('low') || !efforts.has('high')) continue;
                const row = document.createElement('tr');
                add(row, modelName(efforts.get('low')), null, true);
                for (const effort of ['low', 'high']) {
                    const model = efforts.get(effort);
                    add(row, `${model.ladder_wins}/${model.planned_cells}`, `${number(model.calls.median)} calls (n=${model.calls.n}); ${cost(model)} (n=${model.cost_usd.n})`);
                }
                byId('bench-thinking-body').append(row);
                byId('thinking-effort').hidden = false;
            }
            for (const model of data.models.filter(model => model.rank === null)) {
                const row = document.createElement('tr');
                add(row, modelName(model), `${model.games} completed games`, true);
                add(row, model.effort);
                harness(row, model);
                add(row, `${model.ladder_wins}/${model.planned_cells}`);
                add(row, `${model.resolved_cells}/${model.planned_cells}`);
                add(row, String(model.reply_failures));
                add(row, String(model.cells_remaining));
                byId('bench-progress-body').append(row);
                byId('in-progress').hidden = false;
            }
        } catch (error) {
            byId('bench-status').textContent = 'Results could not be loaded. Use the data link.';
        }
    }
    render();
})();
