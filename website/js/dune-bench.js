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
        link.href = model.harness.url.startsWith('#') ? `dune-bench-method.html${model.harness.url}` : model.harness.url;
        link.textContent = `${model.harness.name} ${model.harness.version}`;
        node.append(link);
    }
    function leaderRow(model) {
        const row = document.createElement('tr');
        add(row, model.rank === null || model.rank === undefined ? '' : String(model.rank));
        const name = add(row, modelName(model), null, true);
        if (model.evidence_url) {
            const detail = document.createElement('small');
            const link = document.createElement('a');
            link.href = model.evidence_url;
            link.textContent = model.self_reported ? 'Self-reported' : 'Run by us';
            detail.append(link);
            name.append(detail);
        }
        add(row, `${model.ladder_wins}/${model.planned_cells} (${number(model.win_rate * 100)}%)`, `${model.games} games${model.reply_failures ? `; ${model.reply_failures} reply failures` : ''}`);
        add(row, model.effort);
        harness(row, model);
        if (model.harness.human_in_the_loop || model.harness.learns_across_games) {
            const detail = document.createElement('small');
            detail.textContent = [model.harness.human_in_the_loop ? 'Human-assisted' : '', model.harness.learns_across_games ? 'Learns between games' : ''].filter(Boolean).join('; ');
            row.lastElementChild.append(detail);
        }
        for (const difficulty of ['hard', 'brutal']) {
            const result = model[difficulty];
            add(row, `${result.wins}/${result.resolved_cells}`, `${result.games} games${result.reply_failures ? `; ${result.reply_failures} reply failed` : ''}`);
        }
        add(row, model.win_seconds.n ? time(model.win_seconds.median) : model.wins ? 'Not recorded' : 'No wins', `n = ${model.win_seconds.n}`);
        add(row, model.calls.n ? number(model.calls.median) : 'Not recorded', `n = ${model.calls.n}`);
        add(row, cost(model), `n = ${model.billing === 'subscription' || model.billing === 'built_in' ? model.games : model.cost_usd.n}`);
        return row;
    }
    function sorting(state) {
        const getters = {
            rank: model => model.rank, model: model => modelName(model), effort: model => model.effort,
            harness: model => `${model.harness.name} ${model.harness.version}`, score: model => model.win_rate,
            hard: model => model.hard.wins / model.hard.resolved_cells,
            brutal: model => model.brutal.wins / model.brutal.resolved_cells,
            time: model => model.win_seconds.median, calls: model => model.calls.median,
            cost: model => model.cost_usd.median
        };
        for (const button of document.querySelectorAll('[data-sort]')) {
            button.addEventListener('click', () => {
                const key = button.dataset.sort;
                state.ascending = key === state.active ? !state.ascending : !['score', 'hard', 'brutal'].includes(key);
                state.active = key;
                state.entries.sort((a, b) => {
                    const left = getters[key](a.model), right = getters[key](b.model);
                    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
                    const order = typeof left === 'string' ? left.localeCompare(right) : left - right;
                    return (state.ascending ? order : -order) || a.model.rank - b.model.rank;
                });
                byId('bench-models').replaceChildren(...state.entries.map(entry => entry.node));
                for (const header of document.querySelectorAll('#bench-table thead th')) header.removeAttribute('aria-sort');
                button.parentElement.setAttribute('aria-sort', state.ascending ? 'ascending' : 'descending');
            });
        }
    }
    async function render() {
        try {
            const response = await fetch('data/dune-bench.json', {cache: 'no-store'});
            if (!response.ok) throw new Error('Results unavailable');
            const data = await response.json();
            const legacy = {suite: data.models[0].suite, tier: 'core', game: {version: data.game_version},
                models: data.models, yardstick: data.yardstick, historical: true, seat_route: 'human'};
            const groups = [legacy, ...(data.public_suite?.groups || []).filter(group => group.models.some(model => model.rank !== null))];
            const state = {entries: [], active: 'rank', ascending: true};
            const selector = byId('bench-group');
            for (const [index, group] of groups.entries()) {
                const option = document.createElement('option');
                option.value = String(index);
                option.textContent = group.historical ? `Pre-release core / human seat / game ${group.game.version}` : `${group.tier} ${group.suite.version} / ${group.seat_route} / game ${group.game.version} / ${group.game.source_sha ? group.game.source_sha.slice(0, 8) : 'unrecorded source'}`;
                selector.append(option);
            }
            function showGroup(index) {
                const group = groups[index];
                state.entries = group.models.filter(model => model.rank !== null).map(model => ({model, node: leaderRow(model)}));
                state.active = 'rank';
                state.ascending = true;
                byId('bench-models').replaceChildren(...state.entries.map(entry => entry.node));
                byId('bench-yardstick').replaceChildren(leaderRow(group.yardstick));
                for (const header of document.querySelectorAll('#bench-table thead th')) header.removeAttribute('aria-sort');
                document.querySelector('[data-sort="rank"]').parentElement.setAttribute('aria-sort', 'ascending');
                const timestamp = group.historical ? data.standard_generated_at || data.generated_at : group.models.reduce((latest, model) => model.created_at > latest ? model.created_at : latest, '');
                const asof = new Date(timestamp).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false});
                const medium = group.models.some(model => model.medium?.planned_cells);
                byId('bench-status').textContent = `${group.historical ? 'Pre-release core' : `${group.suite.version}/${group.tier}`} · ${group.seat_route} route · game ${group.game.version}${group.game.version.endsWith('dev') ? ' (development builds)' : ''} · ${asof} AEDT${!group.historical && group.models.some(model => model.run_before_release) ? ' · pre-release runs' : ''}${group.historical ? ' · QuantBot: historical reference' : ''}${medium ? ' · Medium also in score' : ''} · small samples.`;
                const route = document.createElement('a');
                route.href = 'dune-bench-method.html#seat-routes';
                route.textContent = 'Seat routes';
                byId('bench-status').append(' · ', route);
            }
            const standard = groups.findIndex(group => group.tier === 'standard' && group.seat_route === 'observer');
            selector.value = String(standard < 0 ? 0 : standard);
            selector.addEventListener('change', () => showGroup(Number(selector.value)));
            showGroup(Number(selector.value));
            sorting(state);
            byId('bench-table').hidden = false;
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
            const allModels = [...data.models, ...(data.public_suite?.groups || []).flatMap(group => group.models)];
            for (const model of allModels.filter(model => model.rank === null && model.tier !== 'smoke' && !model.run_before_release)) {
                const row = document.createElement('tr');
                add(row, modelName(model), `${model.games} games; ${model.tier} ${model.suite.version}; game ${model.game_version}; ${model.harness.seat_route} route; ${model.run_before_release ? 'pre-release' : 'current run'}; ${model.self_reported ? 'self-reported' : 'run by us'}`, true);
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
            console.error(error);
        }
    }
    render();
})();
