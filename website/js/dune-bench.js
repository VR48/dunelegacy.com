(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const capital = word => word[0].toUpperCase() + word.slice(1);
    const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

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

    /** Points of one game, out of 100: half a point for every minute held out, or a win worth 100 less half a point per minute. */
    const points = ({outcome, seconds}) => outcome === 'won' ? 100 - seconds / 120 : seconds / 120;

    /** One player's tries at one game: how it went, after how long, and the points for it. */
    function addTries(row, tries) {
        if (!tries) return add(row, 'td', '–');
        const won = tries.filter(game => game.outcome === 'won');
        const score = Math.round(average(tries.map(points)));
        const scored = `${score} ${score === 1 ? 'point' : 'points'}`;
        if (tries.length > 1) {
            const times = (won.length ? won : tries).map(game => game.seconds);
            return add(row, 'td', `${won.length} of ${tries.length} won`,
                [won.length ? `fastest ${clock(Math.min(...times))}` : `longest ${clock(Math.max(...times))}`, scored], won.length ? 'bench-won' : 'bench-lost');
        }
        const [{outcome, seconds, place, houses}] = tries;
        const [word, kind, note] = outcome === 'won' ? ['Win', 'won'] : outcome === 'time_limit' ? ['Draw', 'draw', place && `place ${place} of ${houses}`]
            : ['Loss', 'lost', outcome !== 'lost' && 'no valid orders'];
        return add(row, 'td', `${word} ${clock(seconds)}`, [scored, note], `bench-${kind}`);
    }

    /** Fills one leaderboard with these players and QuantBot, ranked by the largest test. */
    function fill(table, suite, players) {
        const sets = Object.entries(suite.tests).sort((a, b) => b[1].length - a[1].length);
        const [head] = table.tHead.rows;
        const [body] = table.tBodies;
        /** The average points over a test's games, one that was not played counting as 0. Several tries at a game count as their average. */
        function standing(player, games) {
            const played = games.filter(id => player.games[id]);
            const sum = value => played.reduce((total, id) => total + average(player.games[id].map(value)), 0);
            return {played: played.length, won: sum(game => game.outcome === 'won' ? 1 : 0), score: sum(points) / games.length};
        }
        function playerRow(player, rank, details) {
            const row = document.createElement('tr');
            add(row, 'td', rank);
            const model = add(row, 'th', name(modelName(thinking(player).plain)), details);
            if (player.model) model.title = player.model;
            if (player.name) add(model, 'small', name(player.name));
            for (const [, games] of sets) {
                const {played, won, score} = standing(player, games);
                add(row, 'td', score.toFixed(1), [`${won.toLocaleString('en-GB', {maximumFractionDigits: 1})} of ${games.length} won`,
                    played < games.length && `${played} played`], 'bench-score');
            }
            for (const game of suite.games) addTries(row, player.games[game.id]);
            return row;
        }
        function rankBy(chosen) {
            const [, games] = sets[chosen];
            const order = players.map(player => ({player, ...standing(player, games)}))
                .sort((a, b) => b.score - a.score || a.player.model.localeCompare(b.player.model));
            body.replaceChildren(...order.map(({player}, index) => playerRow(player, String(index + 1),
                player.program ? 'Own program' : `${capital(thinking(player).level)} thinking`)));
            if (!players.length) add(body.insertRow(), 'td', 'No results yet.').colSpan = head.children.length;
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
        for (const game of suite.games) add(head, 'th', game.map, `${game.enemies} × ${capital(game.level)}${game.ai_player ? ' AI Player' : ''}${game.allied ? ', allied' : ''}`);
        // The largest test that somebody has played completely: in a larger one, fewer games played would look like losses.
        const complete = sets.findIndex(([, games]) => players.some(player => games.every(id => player.games[id])));
        rankBy(complete < 0 ? sets.length - 1 : complete);
        const reference = {model: 'QuantBot', games: Object.fromEntries(suite.games.map(game => [game.id, [game.quantbot]]))};
        table.tFoot.replaceChildren(playerRow(reference, '', 'For comparison: the game’s own AI in the same place'));
    }

    const endpoint = version => `/metaserver/dune-bench.php${version ? `?version=${encodeURIComponent(version)}` : ''}`;

    function show({versions, suite, players}) {
        const choice = byId('bench-version');
        choice.replaceChildren(...versions.map((version, index) =>
            new Option(index ? version : `${version} (latest)`, version, false, version === suite.version)));
        byId('bench-versions').hidden = versions.length < 2;
        byId('bench-older').hidden = suite.version === versions[0];
        byId('bench-json').href = endpoint(suite.version === versions[0] ? '' : suite.version);
        for (const table of document.querySelectorAll('.bench-leaderboard')) {
            fill(table, suite, players.filter(player => player.live === (table.id === 'bench-live')));
        }
        const total = players.flatMap(player => Object.values(player.games)).flat().length;
        byId('bench-status').textContent = `Dune Bench ${suite.version} · ${total} games played`;
    }

    /** Shows the results of one version of the games; without a version those of the latest. */
    function load(version) {
        const choice = byId('bench-version');
        choice.disabled = true;
        fetch(endpoint(version), {cache: 'no-store'})
            .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
            .then(show)
            .catch(error => {
                byId('bench-status').textContent = 'The leaderboard could not be loaded. Please try again later.';
                console.error(error);
            })
            .finally(() => { choice.disabled = false; });
    }

    byId('bench-version').addEventListener('change', ({target}) => {
        const version = target.selectedIndex ? target.value : '';
        history.replaceState(null, '', location.pathname + (version && `?version=${version}`) + location.hash);
        load(version);
    });
    load(new URLSearchParams(location.search).get('version'));
})();
