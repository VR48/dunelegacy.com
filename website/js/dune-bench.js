(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const capital = word => word[0].toUpperCase() + word.slice(1);
    const sum = values => values.reduce((total, value) => total + value, 0);
    const average = values => sum(values) / values.length;
    const won = ({outcome}) => outcome === 'won';
    /** The share of these tries that was won, and a sum of such shares as text. */
    const winRate = tries => average(tries.map(game => won(game) ? 1 : 0));
    const counted = wins => wins.toLocaleString('en-GB', {maximumFractionDigits: 1});
    /** How often a game counts in the score. */
    const COUNTS = {1: 'Counts once', 2: 'Counts double', 3: 'Counts triple'};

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
     * The points of one try, from 0 to 100. A win gives 50, and up to 50 more for speed: 25 when it was as fast as QuantBot's in
     * the same place, 50 when it took half as long. A draw gives 25, and a loss a share of that, by how long the AI held out.
     * No other AI's games change them. QuantBot did not win three games of older versions: there, half the time limit stands in
     * for its time.
     */
    function points({limit, quantbot}, {outcome, seconds}) {
        if (outcome === 'won') return 50 + Math.min(50, 25 * (won(quantbot) ? quantbot.seconds : limit / 2) / seconds);
        return outcome === 'time_limit' ? 25 : 25 * Math.min(1, seconds / limit);
    }

    /**
     * Gives an AI its points in every game it has played, the average of its tries, and a score once it has played them all: the
     * average of those points, in which hard games count double or triple.
     */
    function rate(ai, games) {
        const played = games.filter(({id}) => ai.games[id]);
        ai.points = Object.fromEntries(played.map(game => [game.id, average(ai.games[game.id].map(one => points(game, one)))]));
        ai.played = played.length;
        ai.wins = sum(played.map(({id}) => winRate(ai.games[id])));
        ai.score = played.length < games.length ? null
            : sum(games.map(({id, weight}) => weight * ai.points[id])) / sum(games.map(({weight}) => weight));
    }

    /**
     * All tries of one AI at one game: their average points, how it went and after how long, and the version where the row has a
     * newer one. The best result of all at this game stands out.
     */
    function addTries(row, tries, score, newest, best) {
        if (!tries) return add(row, 'td', '–');
        const older = tries[0].suite !== newest && `version ${tries[0].suite}`;
        const wins = tries.filter(won);
        const show = (kind, ...details) => add(row, 'td', String(Math.round(score)), [...details, older], `bench-${kind}${best ? ' bench-best' : ''}`);
        if (tries.length > 1) {
            const times = (wins.length ? wins : tries).map(game => game.seconds);
            return show(wins.length ? 'won' : 'lost', `${wins.length} of ${tries.length} won`,
                wins.length ? `fastest ${clock(Math.min(...times))}` : `longest ${clock(Math.max(...times))}`);
        }
        const [{outcome, seconds, place, houses}] = tries;
        const [word, kind, note] = outcome === 'won' ? ['Win', 'won'] : outcome === 'time_limit' ? ['Draw', 'draw', place && `place ${place} of ${houses}`]
            : ['Loss', 'lost', outcome !== 'lost' && 'no valid orders'];
        return show(kind, `${word} ${clock(seconds)}`, note);
    }

    /** Fills one leaderboard with the AIs of these players and QuantBot, the best score first. Returns how many games it shows. */
    function fill(table, suite, players, versions) {
        const games = [...suite.games].sort((a, b) => a.weight - b.weight);
        const rows = byAI(players, versions);
        const quantbot = {model: 'QuantBot', games: Object.fromEntries(games.map(game => [game.id, [{...game.quantbot}]]))};
        for (const ai of [...rows, quantbot]) rate(ai, games);

        const fastest = (ai, id) => Math.min(...ai.games[id].filter(won).map(game => game.seconds));
        /** How far an AI is ahead of another at a game: by points, and by the fastest win where both have as many. */
        const lead = (ai, other, id) => ai.points[id] - other.points[id] || fastest(other, id) - fastest(ai, id) || 0;
        /** Whether this is the best result of all AIs at a game. QuantBot stands out only where it beats that. */
        function best(ai, id) {
            const others = rows.filter(other => other !== ai && other.games[id]);
            if (ai === quantbot) return others.length > 0 && others.every(other => lead(ai, other, id) > 0);
            return others.every(other => lead(ai, other, id) >= 0);
        }

        const [groups, maps] = table.tHead.rows;
        const [body] = table.tBodies;
        const width = 3 + games.length;
        groups.replaceChildren();
        maps.replaceChildren();
        for (const [text, detail] of [['Rank'], ['Model'], ['Score', 'out of 100']]) add(groups, 'th', text, detail).rowSpan = 2;
        for (const weight of new Set(games.map(game => game.weight))) {
            const group = add(groups, 'th', COUNTS[weight], [], 'bench-group');
            group.colSpan = games.filter(game => game.weight === weight).length;
            group.scope = 'colgroup';
        }
        for (const game of games) {
            const played = rows.filter(ai => ai.games[game.id]);
            add(maps, 'th', game.map, [`${game.enemies} × ${capital(game.level)}${game.ai_player ? ' AI Player' : ''}${game.allied ? ', allied' : ''}`,
                played.length && `${counted(sum(played.map(ai => winRate(ai.games[game.id]))))} of ${played.length} AIs won`]);
        }

        function addRow(ai, rank) {
            const row = document.createElement('tr');
            if (ai === quantbot) row.className = 'bench-quantbot';
            add(row, 'td', rank);
            const model = add(row, 'th', name(modelName(thinking(ai).plain)), ai === quantbot ? 'For comparison: the game’s own AI in the same place'
                : ai.program ? 'Own program' : `${capital(thinking(ai).level)} thinking`);
            model.title = ai.model;
            const tries = Object.values(ai.games).flat();
            const names = [...new Set(tries.map(game => game.player))];
            if (names[0]) add(model, 'small', name(names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '')));
            const from = versions.filter(version => tries.some(({suite}) => suite === version));
            if (from.length) add(model, 'small', `Version ${from.join(', ')}`);
            add(row, 'td', ai.score === null ? '–' : String(Math.round(ai.score)),
                [`${counted(ai.wins)} of ${ai.played} won`, ai.score === null && `${games.length - ai.played} to play`], 'bench-score');
            for (const {id} of games) addTries(row, ai.games[id], ai.points[id], from[0], ai.games[id] && best(ai, id));
            return row;
        }
        const byModel = (a, b) => a.model.localeCompare(b.model);
        const ranked = rows.filter(ai => ai.score !== null);
        const unranked = rows.filter(ai => ai.score === null).sort((a, b) => b.played - a.played || b.wins - a.wins || byModel(a, b));
        /** AIs that show the same score share a rank. */
        const rank = ai => 1 + ranked.filter(other => Math.round(other.score) > Math.round(ai.score)).length;
        body.replaceChildren(...[...ranked, quantbot].sort((a, b) => b.score - a.score || byModel(a, b))
            .map(ai => addRow(ai, ai === quantbot ? '' : String(rank(ai)))));
        if (unranked.length) add(body.insertRow(), 'td', `No rank until all ${games.length} games are played`, [], 'bench-unranked').colSpan = width;
        body.append(...unranked.map(ai => addRow(ai, '')));
        if (!rows.length) add(body.insertRow(), 'td', 'No results yet.').colSpan = width;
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
