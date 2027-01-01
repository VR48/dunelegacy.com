(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const capital = word => word[0].toUpperCase() + word.slice(1);
    const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
    const won = ({outcome}) => outcome === 'won';
    /** How often a game counts in the score of a test. */
    const weight = ({map}) => map === 'All against Atreides' ? 2 : 1;

    /** "Claude Sonnet 5.6" for claude-sonnet-5-6. A name that is not a plain model ID stays as it is. */
    function modelName(id) {
        const plain = id.replace(/^[a-z0-9-]+\//, '');
        if (!/^(claude|gpt|gemini)-[a-z0-9.-]+$/.test(plain)) return id;
        const words = plain.replace(/-(\d{1,2})-(\d{1,2})(?=-|$)/, '-$1.$2').split('-');
        return words.map(word => word === 'gpt' ? 'GPT' : capital(word)).join(' ').replace(/^GPT /, 'GPT-');
    }

    /** Model and thinking level of a player. Google's IDs end in the level, whose own setting then says "auto". */
    function thinking({model, effort}) {
        const [, plain, level] = effort === 'auto' && /^(.+)-(low|medium|high)$/.exec(model) || [, model, effort];
        return {plain, level};
    }

    /** Adds an element with this text and a small line under it for each detail. */
    function add(parent, tag, text, details, className) {
        const node = document.createElement(tag);
        if (tag === 'th') node.scope = parent.parentElement?.tagName === 'THEAD' ? 'col' : 'row';
        if (className) node.className = className;
        node.append(text);
        for (const detail of [details].flat()) if (detail) add(node, 'small', detail);
        parent.append(node);
        return node;
    }

    /** The name of a model or player, which no edition of the site translates. */
    function name(text) {
        const node = document.createElement('span');
        node.translate = false;
        node.textContent = text;
        return node;
    }

    /**
     * One row per AI: the games of everybody who played with the same model and thinking level. A player's own program keeps
     * its own row. Tries from several versions of the test name theirs: a game then keeps those of the newest one.
     */
    function byAI(players, versions) {
        const rows = new Map();
        for (const player of players) {
            const {plain, level} = thinking(player);
            const key = player.program ? player : `${modelName(plain)} ${level}`;
            if (!rows.has(key)) rows.set(key, {...player, games: {}});
            const {games} = rows.get(key);
            for (const [id, tries] of Object.entries(player.games)) (games[id] ??= []).push(...tries.map(game => ({...game, player: player.name})));
        }
        for (const {games} of rows.values()) {
            for (const [id, tries] of Object.entries(games)) {
                const newest = versions.find(version => tries.some(({suite}) => suite === version));
                games[id] = tries.filter(({suite}) => suite === newest);
            }
        }
        return [...rows.values()];
    }

    /**
     * Gives every try its points, out of 100. The fastest win at a game, by an AI or by QuantBot, gets 100 and a win that took
     * twice as long 50. A draw gets those of a win at the time limit, and a loss a share of them: half after half that time.
     * Where nobody has won yet, half the time limit stands in for the fastest win.
     */
    function addPoints(games, rows) {
        for (const {id, limit} of games) {
            const tries = rows.flatMap(row => row.games[id] ?? []);
            const wins = tries.filter(won).map(game => game.seconds);
            const fastest = wins.length ? Math.min(...wins) : limit / 2;
            for (const game of tries) game.points = 100 * fastest / (won(game) ? game.seconds : limit ** 2 / game.seconds);
        }
    }

    /** All tries of one AI at one game: how it went, after how long, the average points, and the version where the row has a newer one. */
    function addTries(row, tries, newest) {
        if (!tries) return add(row, 'td', '–');
        const older = tries[0].suite !== newest && `version ${tries[0].suite}`;
        const wins = tries.filter(won);
        const score = Math.round(average(tries.map(game => game.points)));
        const scored = `${score} ${score === 1 ? 'point' : 'points'}`;
        if (tries.length > 1) {
            const times = (wins.length ? wins : tries).map(game => game.seconds);
            return add(row, 'td', `${wins.length} of ${tries.length} won`,
                [wins.length ? `fastest ${clock(Math.min(...times))}` : `longest ${clock(Math.max(...times))}`, scored, older], wins.length ? 'bench-won' : 'bench-lost');
        }
        const [{outcome, seconds, place, houses}] = tries;
        const [word, kind, note] = outcome === 'won' ? ['Win', 'won'] : outcome === 'time_limit' ? ['Draw', 'draw', place && `place ${place} of ${houses}`]
            : ['Loss', 'lost', outcome !== 'lost' && 'no valid orders'];
        return add(row, 'td', `${word} ${clock(seconds)}`, [scored, note, older], `bench-${kind}`);
    }

    /** Fills one leaderboard with the AIs of these players and QuantBot, ranked by the largest test. Returns how many games it shows. */
    function fill(table, suite, players, versions) {
        const rows = byAI(players, versions);
        const reference = {model: 'QuantBot', games: Object.fromEntries(suite.games.map(game => [game.id, [{...game.quantbot}]]))};
        addPoints(suite.games, [...rows, reference]);
        const sets = Object.entries(suite.tests).sort((a, b) => b[1].length - a[1].length);
        const [head] = table.tHead.rows;
        const [body] = table.tBodies;
        const weights = Object.fromEntries(suite.games.map(game => [game.id, weight(game)]));
        /** The weighted average points over a test's games, one that was not played counting as 0. Several tries at a game count as their average. */
        function standing(ai, games) {
            const played = games.filter(id => ai.games[id]);
            const mean = (id, value) => average(ai.games[id].map(value));
            const sum = (ids, value) => ids.reduce((total, id) => total + value(id), 0);
            return {
                played: played.length,
                wins: sum(played, id => mean(id, game => won(game) ? 1 : 0)),
                score: sum(played, id => weights[id] * mean(id, game => game.points)) / sum(games, id => weights[id]),
            };
        }
        function addRow(ai, rank, details) {
            const row = document.createElement('tr');
            add(row, 'td', rank);
            const model = add(row, 'th', name(modelName(thinking(ai).plain)), details);
            model.title = ai.model;
            const tries = Object.values(ai.games).flat();
            const names = [...new Set(tries.map(game => game.player))];
            if (names[0]) add(model, 'small', name(names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '')));
            const played = versions.filter(version => tries.some(({suite}) => suite === version));
            if (played.length) add(model, 'small', `Version ${played.join(', ')}`);
            for (const [, games] of sets) {
                const {played, wins, score} = standing(ai, games);
                add(row, 'td', score.toFixed(1), [`${wins.toLocaleString('en-GB', {maximumFractionDigits: 1})} of ${games.length} won`,
                    played < games.length && `${played} played`], 'bench-score');
            }
            for (const game of suite.games) addTries(row, ai.games[game.id], played[0]);
            return row;
        }
        function rankBy(chosen) {
            const [, games] = sets[chosen];
            const order = rows.map(ai => ({ai, ...standing(ai, games)}))
                .sort((a, b) => b.score - a.score || a.ai.model.localeCompare(b.ai.model));
            body.replaceChildren(...order.map(({ai}, index) => addRow(ai, String(index + 1),
                ai.program ? 'Own program' : `${capital(thinking(ai).level)} thinking`)));
            if (!rows.length) add(body.insertRow(), 'td', 'No results yet.').colSpan = head.children.length;
            head.querySelectorAll('button').forEach((button, index) => {
                if (index === chosen) button.parentElement.setAttribute('aria-sort', 'descending');
                else button.parentElement.removeAttribute('aria-sort');
            });
        }
        head.replaceChildren();
        add(head, 'th', 'Rank');
        add(head, 'th', 'Model');
        sets.forEach(([test, games], index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = capital(test);
            button.translate = false;
            button.addEventListener('click', () => rankBy(index));
            add(head, 'th', button, `${games.length} games`);
        });
        for (const game of suite.games) add(head, 'th', game.map, [`${game.enemies} × ${capital(game.level)}${game.ai_player ? ' AI Player' : ''}${game.allied ? ', allied' : ''}`,
            weight(game) > 1 && 'counts double']);
        // The largest test that somebody has played completely: in a larger one, fewer games played would look like losses.
        const complete = sets.findIndex(([, games]) => rows.some(ai => games.every(id => ai.games[id])));
        rankBy(complete < 0 ? sets.length - 1 : complete);
        table.tFoot.replaceChildren(addRow(reference, '', 'For comparison: the game’s own AI in the same place'));
        return rows.flatMap(ai => Object.values(ai.games)).flat().length;
    }

    const endpoint = version => `/metaserver/dune-bench.php?version=${encodeURIComponent(version)}`;

    function show({versions, suite, players}, blended) {
        const choice = byId('bench-version');
        choice.replaceChildren(...versions.map((version, index) =>
            new Option(index ? version : `${version} (latest)`, version, false, version === suite.version)));
        byId('bench-all').setAttribute('aria-pressed', blended);
        byId('bench-one').setAttribute('aria-pressed', !blended);
        byId('bench-tabs').hidden = false;
        byId('bench-blended').hidden = !blended;
        byId('bench-versions').hidden = blended;
        byId('bench-older').hidden = blended || suite.version === versions[0];
        byId('bench-json').href = endpoint(blended ? 'all' : suite.version);
        let total = 0;
        for (const table of document.querySelectorAll('.bench-leaderboard')) {
            total += fill(table, suite, players.filter(player => player.live === (table.id === 'bench-live')), versions);
        }
        byId('bench-status').textContent = blended ? `All versions · ${total} games shown` : `Dune Bench ${suite.version} · ${total} games played`;
    }

    /** Shows the results of one version of the test; for "all" the newest ones of each AI in every game. */
    function load(version) {
        const controls = document.querySelectorAll('#bench-tabs button, #bench-version');
        for (const control of controls) control.disabled = true;
        fetch(endpoint(version), {cache: 'no-store'})
            .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
            .then(answer => show(answer, version === 'all'))
            .catch(error => {
                byId('bench-status').textContent = 'The leaderboard could not be loaded. Please try again later.';
                console.error(error);
            })
            .finally(() => { for (const control of controls) control.disabled = false; });
    }

    /** Loads a choice of the visitor and keeps it in the address. */
    function choose(version) {
        history.replaceState(null, '', location.pathname + (version === 'all' ? '' : `?version=${version}`) + location.hash);
        load(version);
    }
    byId('bench-all').addEventListener('click', () => choose('all'));
    byId('bench-one').addEventListener('click', () => choose(byId('bench-version').value));
    byId('bench-version').addEventListener('change', ({target}) => choose(target.value));
    load(new URLSearchParams(location.search).get('version') || 'all');
})();
