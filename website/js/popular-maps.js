'use strict';

const PERIOD_LABELS = {
    all: 'All time',
    '90d': 'Last 90 days',
    '30d': 'Last 30 days',
};

const MOD_LABELS = {
    vanilla: 'Vanilla',
    dunecity: 'Dune City',
    Tornie: 'Tornie',
    TornieLite: 'Tornie Lite',
    Dune2R: 'Dune2R',
    Jericho: 'Jericho',
    JerichoLite: 'Jericho Lite',
    ArcaKev: 'ArcaKev',
    ArcaKevLite: 'ArcaKev Lite',
};

function formatUtcTimestamp(iso) {
    const d = new Date(iso || '');
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';
}

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== null && text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function num(value) {
    return Number(value || 0).toLocaleString('en');
}

let report = null;
const state = { period: 'all', mode: 'all', sort: 'plays', query: '' };

function periodData() {
    if (!report) return null;
    if (state.period === 'all') {
        return { ...report.periods.all, entries: report.entries };
    }
    return report.periods[state.period] || { ...report.periods.all, entries: report.entries };
}

function modePlays(entry) {
    if (state.mode === 'multiplayer') return entry.multiplayer_plays;
    if (state.mode === 'single') return entry.single_plays;
    return entry.plays;
}

function modePlayers(entry) {
    if (state.mode === 'multiplayer') return entry.multiplayer_players;
    if (state.mode === 'single') return entry.single_players;
    return entry.players;
}

function filteredEntries(data) {
    const q = state.query.trim().toLowerCase();
    const list = data.entries.filter(entry => {
        if (modePlays(entry) <= 0) return false;
        if (q && !entry.map.toLowerCase().includes(q)) return false;
        return true;
    });
    list.sort((a, b) => {
        if (state.sort === 'players') {
            return (modePlayers(b) - modePlayers(a))
                || (modePlays(b) - modePlays(a))
                || a.map.localeCompare(b.map);
        }
        if (state.sort === 'multiplayer') {
            return (b.multiplayer_plays - a.multiplayer_plays)
                || (b.multiplayer_players - a.multiplayer_players)
                || (b.plays - a.plays)
                || a.map.localeCompare(b.map);
        }
        return (modePlays(b) - modePlays(a))
            || (modePlayers(b) - modePlayers(a))
            || a.map.localeCompare(b.map);
    });
    return list;
}

function updateResetButton() {
    const dirty = state.period !== 'all' || state.mode !== 'all' || state.sort !== 'plays' || state.query.trim() !== '';
    document.getElementById('pm-reset').hidden = !dirty;
}

function renderCards(data, rows) {
    const host = document.getElementById('pm-cards');
    host.replaceChildren();

    const totalPlays = state.mode === 'multiplayer' ? data.multiplayer_plays
        : state.mode === 'single' ? data.single_plays : data.total_plays;
    const totalPlayers = state.mode === 'multiplayer' ? data.multiplayer_players
        : state.mode === 'single' ? data.single_players : data.total_players;
    const periodLabel = PERIOD_LABELS[state.period] || 'All time';
    const top = rows[0];

    const cards = [
        {
            title: state.mode === 'multiplayer' ? 'Multiplayer plays'
                : state.mode === 'single' ? 'Single-player plays' : 'Total plays',
            value: num(totalPlays),
            note: state.mode === 'all'
                ? `${num(data.single_plays)} single-player · ${num(data.multiplayer_plays)} multiplayer`
                : periodLabel,
        },
        {
            title: 'Distinct players',
            value: num(totalPlayers),
            note: `Identified human players (${periodLabel.toLowerCase()})`,
        },
        {
            title: 'Custom maps played',
            value: num(state.mode === 'all' && !state.query.trim() ? data.total_maps : rows.length),
            note: data.total_maps > data.entries.length && state.mode === 'all' && !state.query.trim()
                ? `Top ${num(data.entries.length)} shown below`
                : 'Matching current filter',
        },
        {
            title: state.sort === 'players' ? 'Most players' : 'Most played map',
            value: top ? (state.sort === 'players' ? num(modePlayers(top)) : num(modePlays(top))) : '-',
            note: top ? top.map : 'No matching maps',
        },
    ];

    cards.forEach(item => {
        const card = el('article', null, 'l9-card');
        card.append(el('h3', item.title), el('strong', item.value), el('p', item.note));
        host.append(card);
    });
}

function renderTable(data, rows) {
    const host = document.getElementById('pm-table-host');
    host.replaceChildren();

    const modeNote = state.mode === 'multiplayer' ? 'multiplayer ' : state.mode === 'single' ? 'single-player ' : '';
    document.getElementById('pm-count').textContent = state.query.trim()
        ? `${num(rows.length)} matching ${modeNote}maps`
        : data.total_maps > rows.length && state.mode === 'all'
            ? `Top ${num(rows.length)} of ${num(data.total_maps)} custom maps`
            : `${num(rows.length)} ${modeNote}custom ${rows.length === 1 ? 'map' : 'maps'}`;

    if (!rows.length) {
        host.append(el('p', 'No custom maps match the selected filters.', 'l9-note'));
        return;
    }

    const table = el('table', null, 'l9-table');
    table.setAttribute('aria-label', 'Popular custom maps ranked by plays and players');

    const headRow = el('tr');
    const cols = [
        ['#', false],
        ['Map', true],
        ['Total plays', false],
        ['Players', false],
        ['Multiplayer', false],
        ['Single-player', false],
        ['Top mod', true],
        ['Last played', false],
    ];
    cols.forEach(([title, left]) => {
        const th = el('th', title, left ? 'l9-left' : '');
        th.scope = 'col';
        headRow.append(th);
    });
    const thead = el('thead');
    thead.append(headRow);

    const tbody = el('tbody');
    rows.forEach((entry, index) => {
        const rank = index + 1;
        const tr = el('tr');
        tr.append(el('td', String(rank), 'l9-rank' + (rank <= 3 ? ` l9-rank-${rank}` : '')));

        const mapCell = el('th', null, 'l9-left');
        mapCell.scope = 'row';
        mapCell.append(el('span', entry.map, 'l9-player-name'));
        if (entry.width && entry.height) {
            mapCell.append(el('span', `${entry.width}x${entry.height}`, 'l9-tag'));
        }
        tr.append(mapCell);

        const plays = state.mode === 'all' ? entry.plays : modePlays(entry);
        const players = state.mode === 'all' ? entry.players : modePlayers(entry);
        tr.append(el('td', num(plays), 'l9-time'));
        tr.append(el('td', num(players)));
        tr.append(el('td', num(entry.multiplayer_plays)));
        tr.append(el('td', num(entry.single_plays)));
        tr.append(el('td', MOD_LABELS[entry.top_mod] || entry.top_mod || '-', 'l9-left'));

        const date = el('td', entry.last_played ? entry.last_played.slice(0, 10) : '-', 'l9-date');
        if (entry.last_played) date.title = formatUtcTimestamp(entry.last_played);
        tr.append(date);

        tbody.append(tr);
    });

    table.append(thead, tbody);
    const wrap = el('div', null, 'l9-table-wrap');
    wrap.append(table);
    host.append(wrap);
}

function render() {
    if (!report) return;
    const data = periodData();
    const rows = filteredEntries(data);
    renderCards(data, rows);
    renderTable(data, rows);
    updateResetButton();
}

function bindButtonGroup(containerId, attr, key) {
    const host = document.getElementById(containerId);
    host.querySelectorAll('button').forEach(button => {
        button.addEventListener('click', () => {
            state[key] = button.getAttribute(attr);
            host.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
            render();
        });
    });
}

function syncButtonGroups() {
    [['pm-period', 'data-period', 'period'],
     ['pm-mode', 'data-mode', 'mode'],
     ['pm-sort', 'data-sort', 'sort']].forEach(([id, attr, key]) => {
        document.getElementById(id).querySelectorAll('button').forEach(b => {
            b.setAttribute('aria-pressed', String(b.getAttribute(attr) === state[key]));
        });
    });
    document.getElementById('pm-search').value = state.query;
}

function setupControls() {
    bindButtonGroup('pm-period', 'data-period', 'period');
    bindButtonGroup('pm-mode', 'data-mode', 'mode');
    bindButtonGroup('pm-sort', 'data-sort', 'sort');

    document.getElementById('pm-search').addEventListener('input', event => {
        state.query = event.target.value;
        render();
    });

    document.getElementById('pm-reset').addEventListener('click', () => {
        state.period = 'all';
        state.mode = 'all';
        state.sort = 'plays';
        state.query = '';
        syncButtonGroups();
        render();
    });
}

async function loadPopularMaps() {
    const status = document.getElementById('pm-status');
    try {
        const response = await fetch('/metaserver/popular-maps.php', { cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.entries) || !data.periods) throw new Error('invalid');
        report = data;
        setupControls();
        render();
        document.getElementById('pm-content').hidden = false;
        const ageMs = Date.now() - new Date(data.generated).getTime();
        const stale = Number.isFinite(ageMs) && ageMs > 3 * 3600 * 1000;
        status.classList.toggle('stale', stale);
        const since = data.tracking_since ? ` · tracking since ${data.tracking_since.slice(0, 10)}` : '';
        status.textContent = (stale ? 'Hourly update delayed · ' : 'Refreshes hourly · ')
            + 'last updated ' + formatUtcTimestamp(data.generated) + since;
    } catch (_error) {
        status.classList.add('stale');
        status.textContent = 'Custom map stats are temporarily unavailable. Please try again shortly.';
    }
}

loadPopularMaps();
