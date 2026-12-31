(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const number = value => new Intl.NumberFormat('en-GB', {maximumFractionDigits: 1}).format(value);
    const time = seconds => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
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
    // A game that reaches its time limit without an elimination is a draw.
    const draws = value => (value.draws || 0) + (value.time_limits || 0);
    const wld = value => `${value.wins} / ${value.losses} / ${draws(value)}`;
    function mapsRow(model, columns) {
        if (!model.maps || !model.maps.length) return null;
        const row = document.createElement('tr');
        row.className = 'bench-maps';
        row.hidden = true;
        const holder = document.createElement('td');
        holder.colSpan = columns;
        const table = document.createElement('table');
        table.className = 'bench-table bench-maps-table';
        const head = table.createTHead().insertRow();
        for (const label of ['Map', 'Games', 'Win / Loss / Draw', 'QuantBot W / L / D', 'Game']) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = label;
            head.append(th);
        }
        const body = table.createTBody();
        for (const item of model.maps) {
            const line = body.insertRow();
            add(line, item.map, null, true);
            add(line, String(item.cells));
            add(line, wld(item));
            add(line, item.native ? wld(item.native) : '—');
            add(line, item.game_versions.join(', ') || '—');
        }
        holder.append(table);
        row.append(holder);
        return row;
    }
    function survivalRoundsText(model) {
        return model.survival.rounds.flatMap(r => {
            if (r.outcome === 'skipped_after_win') return model.model === 'quantbot' ? [] : [`R${r.round} skip`];
            if (r.outcome === 'pending') return [`R${r.round} …`];
            if (r.outcome === 'won') return [`R${r.round} Win ${time(r.simulated_seconds)}`];
            if (r.outcome === 'time_limit') return [`R${r.round} Draw`];
            if (r.outcome === 'reply_failure') return [`R${r.round} ${time(r.simulated_seconds)} (reply failed)`];
            return [`R${r.round} ${time(r.simulated_seconds)}`];
        }).join(' → ') || '—';
    }
    function survivalScore(model) {
        const s = model.survival;
        const deadline = time(s.deadline_seconds);
        let main = 'Pending';
        if (s.best_outcome === 'won') main = `Win R${s.won_round} (${time(s.best_simulated_seconds)})`;
        else if (s.best_outcome === 'time_limit') main = `Draw ${deadline} (R${s.best_round})`;
        else if (s.best_outcome === 'lost') main = `Lost ${time(s.best_simulated_seconds)} / ${deadline}`;
        else if (s.best_outcome === 'reply_failure') main = `Reply failed ${time(s.best_simulated_seconds)} / ${deadline}`;
        return [main, model.model === 'quantbot' ? '1-shot benchmark' : survivalRoundsText(model)];
    }
    function survivalRow(model) {
        const s = model.survival;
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
        const [main] = survivalScore(model);
        const detail = model.model === 'quantbot' ? '1-shot benchmark' : s.best_round ? `Best: Round ${s.best_round} of ${s.total_rounds}` : `${s.rounds_played}/${s.total_rounds} rounds`;
        add(row, main, detail);
        add(row, survivalRoundsText(model));
        add(row, model.effort);
        harness(row, model);
        if (model.harness.human_in_the_loop || model.harness.learns_across_games) {
            const note = document.createElement('small');
            note.textContent = [model.harness.human_in_the_loop ? 'Human-assisted' : '', model.harness.learns_across_games ? 'Learns between games' : ''].filter(Boolean).join('; ');
            row.lastElementChild.append(note);
        }
        add(row, model.calls.n ? number(model.calls.median) : 'Not recorded', `n = ${model.calls.n}`);
        add(row, cost(model), `n = ${model.billing === 'subscription' || model.billing === 'built_in' ? model.games : model.cost_usd.n}`);
        return row;
    }
    function survivalSortValue(model) {
        const s = model.survival;
        if (!s || !s.best_outcome) return null;
        if (s.best_outcome === 'won') return 3e9 - (s.won_round || 99) * 1e6 - (s.best_simulated_seconds || 0);
        if (s.best_outcome === 'time_limit') return 2e9 + (s.best_simulated_seconds || 0);
        return 1e9 + (s.best_simulated_seconds || 0);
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
        if (model.maps && model.maps.length) {
            const detail = document.createElement('small');
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'bench-maps-toggle';
            toggle.textContent = 'Maps';
            toggle.setAttribute('aria-expanded', 'false');
            toggle.addEventListener('click', () => {
                const maps = row.nextElementSibling;
                if (!maps || !maps.classList.contains('bench-maps')) return;
                maps.hidden = !maps.hidden;
                toggle.setAttribute('aria-expanded', String(!maps.hidden));
            });
            detail.append(toggle);
            name.append(detail);
        }
        if (model.survival) {
            const [main, detail] = survivalScore(model);
            add(row, main, detail);
        } else {
            add(row, `${model.ladder_wins}/${model.planned_cells} (${number(model.win_rate * 100)}%)`, `${model.games} games${model.reply_failures ? `; ${model.reply_failures} reply failures` : ''}${model.survived ? `; survived ${time(model.survived.seconds)} of ${time(model.survived.limit_seconds)}` : ''}`);
        }
        add(row, wld(model), `${model.games} games`);
        add(row, model.effort);
        harness(row, model);
        if (model.harness.human_in_the_loop || model.harness.learns_across_games) {
            const detail = document.createElement('small');
            detail.textContent = [model.harness.human_in_the_loop ? 'Human-assisted' : '', model.harness.learns_across_games ? 'Learns between games' : ''].filter(Boolean).join('; ');
            row.lastElementChild.append(detail);
        }
        for (const difficulty of ['hard', 'brutal']) {
            const result = model[difficulty];
            add(row, `${result.wins}/${result.resolved_cells}`, `W/L/D ${wld(result)}${result.reply_failures ? `; ${result.reply_failures} reply failed` : ''}`);
        }
        add(row, model.win_seconds.n ? time(model.win_seconds.median) : model.wins ? 'Not recorded' : 'No wins', `n = ${model.win_seconds.n}`);
        add(row, model.calls.n ? number(model.calls.median) : 'Not recorded', `n = ${model.calls.n}`);
        add(row, cost(model), `n = ${model.billing === 'subscription' || model.billing === 'built_in' ? model.games : model.cost_usd.n}`);
        return row;
    }
    function sorting(state) {
        const getters = {
            rank: model => model.rank, model: model => modelName(model), effort: model => model.effort,
            harness: model => `${model.harness.name} ${model.harness.version}`,
            score: model => model.survival ? survivalSortValue(model) : model.win_rate,
            draws: model => model.games ? draws(model) / model.games : null,
            hard: model => model.hard.wins / model.hard.resolved_cells,
            brutal: model => model.brutal.wins / model.brutal.resolved_cells,
            time: model => model.win_seconds.median, calls: model => model.calls.median,
            cost: model => model.cost_usd.median
        };
        for (const button of document.querySelectorAll('[data-sort]')) {
            button.addEventListener('click', () => {
                const key = button.dataset.sort;
                state.ascending = key === state.active ? !state.ascending : !['score', 'draws', 'hard', 'brutal'].includes(key);
                state.active = key;
                state.entries.sort((a, b) => {
                    const left = getters[key](a.model), right = getters[key](b.model);
                    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
                    const order = typeof left === 'string' ? left.localeCompare(right) : left - right;
                    return (state.ascending ? order : -order) || a.model.rank - b.model.rank;
                });
                byId('bench-models').replaceChildren(...state.entries.flatMap(entry => entry.maps ? [entry.node, entry.maps] : [entry.node]));
                for (const header of document.querySelectorAll('#bench-table thead th')) header.removeAttribute('aria-sort');
                button.parentElement.setAttribute('aria-sort', state.ascending ? 'ascending' : 'descending');
            });
        }
    }
    async function render() {
        try {
            const response = await fetch('/data/dune-bench.json', {cache: 'no-store'});
            if (!response.ok) throw new Error('Results unavailable');
            const data = await response.json();
            const legacy = {suite: data.models[0].suite, tier: 'core', game: {version: data.game_version},
                models: data.models, yardstick: data.yardstick, historical: true, seat_route: 'human'};
            const groups = [legacy, ...(data.public_suite?.groups || []).filter(group => !group.models.length || group.models.some(model => model.rank !== null))];
            const state = {entries: [], active: 'rank', ascending: true};
            const selector = byId('bench-group');
            selector.replaceChildren();
            for (const [index, group] of groups.entries()) {
                const option = document.createElement('option');
                option.value = String(index);
                option.textContent = group.historical ? `Pre-release core / human seat / game ${group.game.version}` : `${group.tier} ${group.suite.version} / ${group.seat_route}${group.game.version ? ` / game ${group.game.version}` : ' / no model runs yet'}${group.game.source_sha ? ` / ${group.game.source_sha.slice(0, 8)}` : ''}`;
                selector.append(option);
            }
            function showGroup(index) {
                const group = groups[index];
                const columns = document.querySelectorAll('#bench-table thead th').length;
                state.entries = group.models.filter(model => model.rank !== null).map(model => ({model, node: leaderRow(model), maps: mapsRow(model, columns)}));
                state.active = 'rank';
                state.ascending = true;
                byId('bench-models').replaceChildren(...state.entries.flatMap(entry => entry.maps ? [entry.node, entry.maps] : [entry.node]));
                if (!state.entries.length) {
                    const empty = document.createElement('tr');
                    const message = document.createElement('td');
                    empty.className = 'bench-empty';
                    message.colSpan = columns;
                    message.textContent = 'No model has played this tier yet.';
                    empty.append(message);
                    byId('bench-models').append(empty);
                }
                const yardstick = mapsRow(group.yardstick, columns);
                byId('bench-yardstick').replaceChildren(leaderRow(group.yardstick), ...(yardstick ? [yardstick] : []));
                for (const header of document.querySelectorAll('#bench-table thead th')) header.removeAttribute('aria-sort');
                document.querySelector('[data-sort="rank"]').parentElement.setAttribute('aria-sort', 'ascending');
                const timestamp = group.historical ? data.standard_generated_at || data.generated_at : group.models.reduce((latest, model) => model.created_at > latest ? model.created_at : latest, '') || data.generated_at;
                const asof = new Date(timestamp).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false});
                const medium = group.models.some(model => model.medium?.planned_cells);
                byId('bench-status').textContent = `${group.historical ? 'Pre-release core' : `${group.suite.version}/${group.tier}`} · ${group.seat_route} route${group.game.version ? ` · game ${group.game.version}` : ''}${group.game.version.endsWith('dev') ? ' (development builds)' : ''} · ${asof} AEDT${!group.historical && group.models.some(model => model.run_before_release) ? ' · pre-release runs' : ''}${group.historical ? ' · QuantBot: historical reference' : ''}${medium ? ' · Medium also in score' : ''} · small samples.`;
                const route = document.createElement('a');
                route.href = 'dune-bench-method.html#seat-routes';
                route.textContent = 'Seat routes';
                byId('bench-status').append(' · ', route);
            }
            const standard = groups.findIndex(group => group.tier === 'standard' && group.seat_route === 'observer');
            selector.value = String(standard < 0 ? 0 : standard);
            selector.addEventListener('change', () => showGroup(Number(selector.value)));
            showGroup(Number(selector.value));
            const aaaSection = byId('all-against-atreides');
            if (aaaSection) {
                const aaa = (data.public_suite?.groups || []).find(group => group.scoring === 'survival_series');
                aaaSection.hidden = !aaa;
                if (aaa) {
                    const s = aaa.yardstick.survival;
                    const caption = byId('bench-aaa-caption');
                    const title = document.createElement('strong');
                    title.textContent = 'All against Atreides';
                    const method = document.createElement('a');
                    method.href = 'dune-bench-method.html#scoring';
                    method.textContent = 'Method';
                    caption.replaceChildren(title, ` · suite ${aaa.suite.version} · 1v4 adaptive survival (${s.total_rounds} rounds, ${time(s.deadline_seconds)} draw limit, no fog of war)${aaa.game.version ? ` · game ${aaa.game.version}` : ''}; ranked by earliest win, then draw, then longest survival. `, method);
                    const ranked = aaa.models.filter(model => model.rank !== null).map(survivalRow);
                    if (!ranked.length) {
                        const empty = document.createElement('tr');
                        const msg = document.createElement('td');
                        empty.className = 'bench-empty';
                        msg.colSpan = 8;
                        msg.textContent = 'No model has played this tier yet.';
                        empty.append(msg);
                        ranked.push(empty);
                    }
                    byId('bench-aaa-models').replaceChildren(...ranked);
                    byId('bench-aaa-yardstick').replaceChildren(survivalRow(aaa.yardstick));
                }
            }
            sorting(state);
            byId('bench-table').hidden = false;
        } catch (error) {
            byId('bench-status').append(' Live updates unavailable; the static snapshot is shown. Use the data link for the full records.');
            console.error(error);
        }
    }
    async function playerRuns() {
        const response = await fetch('/metaserver/dune-bench.php', {cache: 'no-store'});
        if (!response.ok) throw new Error('Player runs unavailable');
        const {runs} = await response.json();
        if (!runs.length) return;
        // By test, newest version first, then most wins, then the longest survival, then the newest run.
        runs.sort((a, b) => a.tier.localeCompare(b.tier) || b.suite.localeCompare(a.suite, undefined, {numeric: true})
            || b.wins / b.games - a.wins / a.games || b.survived_seconds / b.limit_seconds - a.survived_seconds / a.limit_seconds
            || b.submitted_at.localeCompare(a.submitted_at));
        byId('bench-player-runs').replaceChildren(...runs.map(run => {
            const row = document.createElement('tr');
            add(row, run.model, null, true);
            add(row, run.name);
            add(row, run.tier, run.suite);
            add(row, `${run.wins}/${run.games} (${number(run.wins / run.games * 100)}%)`);
            add(row, wld(run), run.reply_failures ? `${run.reply_failures} reply failed` : null);
            add(row, time(run.survived_seconds), `of ${time(run.limit_seconds)}`);
            add(row, `${run.quantbot_wins}/${run.games}`);
            add(row, run.effort);
            add(row, run.game);
            add(row, new Date(run.submitted_at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}));
            return row;
        }));
    }
    render();
    playerRuns().catch(error => {
        byId('bench-player-runs').querySelector('td').textContent = 'Player runs could not be loaded.';
        console.error(error);
    });
})();
