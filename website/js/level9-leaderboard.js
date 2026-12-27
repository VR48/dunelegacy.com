'use strict';

let leaderboardData = null;
const state = {
    difficulty: 'all',
    house: 'all',
    assist: 'all',
    ai: 'all',
    version: 'all',
};

const DIFFICULTIES = ['brutal', 'hard', 'medium'];
const RUNTIME_LABELS = { browser: 'Web', ios: 'iOS', android: 'Android' };

function compareVersionsDesc(a, b) {
    const parse = value => {
        const match = /^(\d+)\.(\d+)\.(\d+)(.*)$/.exec(String(value || '').trim());
        return match ? [1, Number(match[1]), Number(match[2]), Number(match[3]), match[4]] : [0, String(value || '')];
    };
    const pa = parse(a);
    const pb = parse(b);
    if (pa[0] !== pb[0]) return pb[0] - pa[0];
    if (pa[0] === 1) {
        for (let i = 1; i <= 3; i++) {
            if (pa[i] !== pb[i]) return pb[i] - pa[i];
        }
        return pb[4].localeCompare(pa[4]);
    }
    return pb[1].localeCompare(pa[1]);
}

const count = n => Number(n || 0).toLocaleString();

function formatTime(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    const total = Math.max(0, Math.round(Number(seconds)));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = v => String(v).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toISOString().slice(0, 10);
}

function formatUtcTimestamp(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';
}

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (className) node.className = className;
    return node;
}

function readParamsFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const diff = (params.get('difficulty') || 'all').toLowerCase();
    if (diff === 'all' || DIFFICULTIES.includes(diff)) state.difficulty = diff;
    const house = params.get('house');
    if (house) state.house = house;
    const assist = (params.get('assist') || 'all').toLowerCase();
    if (assist === 'all' || assist === 'solo' || assist === 'ai') state.assist = assist;
    const ai = params.get('ai');
    if (ai) state.ai = ai;
    const version = params.get('version');
    if (version) state.version = version;
}

function syncUrl() {
    const params = new URLSearchParams();
    if (state.difficulty !== 'all') params.set('difficulty', state.difficulty);
    if (state.house !== 'all') params.set('house', state.house);
    if (state.assist !== 'all') params.set('assist', state.assist);
    if (state.ai !== 'all' && state.assist !== 'solo') params.set('ai', state.ai);
    if (state.version !== 'all') params.set('version', state.version);
    const qs = params.toString();
    const target = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    window.history.replaceState(null, '', target);
}

function buildHouseButtons(houses) {
    const host = document.getElementById('filter-house');
    host.replaceChildren(el('legend', 'House'));
    const allHouses = ['all', ...houses];
    if (state.house !== 'all' && !houses.includes(state.house)) {
        state.house = 'all';
    }
    allHouses.forEach(house => {
        const button = el('button', house === 'all' ? 'All houses' : house);
        button.type = 'button';
        button.dataset.house = house;
        button.setAttribute('aria-pressed', String(state.house === house));
        button.addEventListener('click', () => {
            state.house = house;
            syncUrl();
            render();
        });
        host.append(button);
    });
}

function buildAiSelect(aiTypes) {
    const wrap = document.getElementById('filter-ai-wrap');
    const select = document.getElementById('filter-ai');
    select.replaceChildren();
    select.append(new Option('All assistant AIs', 'all'));
    aiTypes.forEach(aiName => select.append(new Option(aiName, aiName)));
    if (state.ai !== 'all' && !aiTypes.includes(state.ai)) {
        state.ai = 'all';
    }
    select.value = state.ai;
    wrap.hidden = !aiTypes.length || state.assist === 'solo';
}

function buildVersionSelect(versions, entries) {
    const wrap = document.getElementById('filter-version-wrap');
    const select = document.getElementById('filter-version');
    const list = Array.isArray(versions) && versions.length
        ? versions
        : [...new Set((entries || []).map(entry => entry.version).filter(Boolean))].sort(compareVersionsDesc);
    select.replaceChildren();
    select.append(new Option('All versions', 'all'));
    list.forEach(ver => select.append(new Option(ver, ver)));
    if (state.version !== 'all' && !list.includes(state.version)) {
        state.version = 'all';
    }
    select.value = state.version;
    wrap.hidden = !list.length;
}

function filteredEntries() {
    if (!leaderboardData) return [];
    return leaderboardData.entries.filter(entry => {
        if (state.difficulty !== 'all' && entry.difficulty !== state.difficulty) return false;
        if (state.house !== 'all' && entry.house !== state.house) return false;
        if (state.assist === 'solo' && entry.ai_assisted) return false;
        if (state.assist === 'ai' && !entry.ai_assisted) return false;
        if (state.assist !== 'solo' && state.ai !== 'all') {
            if (!Array.isArray(entry.ai_assist) || !entry.ai_assist.includes(state.ai)) return false;
        }
        if (state.version !== 'all' && entry.version !== state.version) return false;
        return true;
    });
}

function renderSummary(rows) {
    const cards = document.getElementById('l9-cards');
    cards.replaceChildren();
    const uniquePlayers = new Set(rows.map(r => r.player.toLowerCase())).size;
    const soloCount = rows.filter(r => !r.ai_assisted).length;
    const aiCount = rows.length - soloCount;
    const fastest = rows[0] || null;
    const medianSec = rows.length
        ? (rows.length % 2 === 1
            ? rows[Math.floor(rows.length / 2)].duration_seconds
            : (rows[rows.length / 2 - 1].duration_seconds + rows[rows.length / 2].duration_seconds) / 2)
        : null;

    const items = [
        [
            'Qualifying wins',
            count(rows.length),
            uniquePlayers ? `${count(uniquePlayers)} distinct ${uniquePlayers === 1 ? 'player' : 'players'}` : 'No matching wins',
        ],
        [
            'Fastest win',
            fastest ? formatTime(fastest.duration_seconds) : '—',
            fastest
                ? `${fastest.player} · ${fastest.house} (${fastest.difficulty[0].toUpperCase()}${fastest.difficulty.slice(1)})`
                : 'Adjust filters to view entries',
        ],
        [
            'Median win time',
            formatTime(medianSec),
            rows.length ? 'In-game time (excludes pauses)' : '—',
        ],
        [
            'Solo vs AI support',
            `${count(soloCount)} / ${count(aiCount)}`,
            rows.length ? `${count(soloCount)} solo · ${count(aiCount)} with same-house AI` : '—',
        ],
    ];

    items.forEach(([title, value, note]) => {
        const card = el('article', null, 'l9-card');
        card.append(el('h3', title), el('strong', value), el('p', note));
        cards.append(card);
    });
}

function renderTable(rows) {
    const host = document.getElementById('l9-table-host');
    host.replaceChildren();
    const countLabel = document.getElementById('l9-count');
    const total = leaderboardData ? leaderboardData.entries.length : 0;
    countLabel.textContent = rows.length === total
        ? `${count(rows.length)} recorded vanilla wins`
        : `Showing ${count(rows.length)} of ${count(total)} recorded vanilla wins`;

    if (!rows.length) {
        host.append(el('p', 'No vanilla Level 9 victories match the selected filters yet.', 'l9-note'));
        return;
    }

    const wrap = el('div', null, 'l9-table-wrap');
    const table = el('table', null, 'l9-table');
    table.setAttribute('aria-label', 'Vanilla Campaign Level 9 leaderboard ranked by win time');

    const headers = [
        ['#', false, 'Rank by win time'],
        ['Player', true, 'Player display name'],
        ['Win time', false, 'In-game time taken to win (excludes pauses)'],
        ['House', true, 'Player house and scenario'],
        ['Enemies', true, 'Enemy QuantBot difficulty and opponent count'],
        ['AI support', true, 'AI sharing control of the player’s house'],
        ['Units built', false, 'Units produced by player'],
        ['Units dest.', false, 'Enemy units destroyed by player'],
        ['Units lost', false, 'Player units lost'],
        ['Bldgs dest.', false, 'Enemy structures destroyed by player'],
        ['Bldgs lost', false, 'Player structures lost'],
        ['Spice', false, 'Spice harvested by player'],
        ['Enemy spice', false, 'Total spice harvested by all enemy houses'],
        ['Enemy units', false, 'Total units produced by all enemy houses'],
        ['Date', false, 'Match date (UTC)'],
        ['Version', false, 'Game version'],
    ];

    const thead = el('thead');
    const headRow = el('tr');
    headers.forEach(([title, left, tip]) => {
        const th = el('th', title, left ? 'l9-left' : '');
        th.scope = 'col';
        if (tip) th.title = tip;
        headRow.append(th);
    });
    thead.append(headRow);
    table.append(thead);

    const tbody = el('tbody');
    rows.forEach((entry, index) => {
        const rank = index + 1;
        const tr = el('tr');

        const rankCell = el('td', String(rank), 'l9-rank' + (rank <= 3 ? ` l9-rank-${rank}` : ''));
        tr.append(rankCell);

        const playerCell = el('th', null, 'l9-left');
        playerCell.scope = 'row';
        playerCell.append(el('span', entry.player, 'l9-player-name'));
        const rtLabel = RUNTIME_LABELS[entry.runtime];
        if (rtLabel) playerCell.append(el('span', rtLabel, 'l9-tag'));
        tr.append(playerCell);

        const timeCell = el('td', formatTime(entry.duration_seconds), 'l9-time');
        if (entry.wall_seconds !== null && entry.wall_seconds !== undefined) {
            timeCell.title = `Real elapsed time: ${formatTime(entry.wall_seconds)}`;
        }
        tr.append(timeCell);

        const houseCell = el('td', null, 'l9-left');
        const houseWrap = el('span', null, 'l9-house');
        const dot = el('span', null, `l9-house-dot l9-house-${entry.house.toLowerCase().replace(/[^a-z]/g, '')}`);
        dot.setAttribute('aria-hidden', 'true');
        houseWrap.append(dot, document.createTextNode(entry.house));
        houseCell.append(houseWrap);
        if (entry.reworked) {
            const tag = el('span', 'Reworked', 'l9-tag');
            tag.title = `Reworked campaign scenario (${entry.map})`;
            houseCell.append(tag);
        }
        houseCell.title = `Scenario: ${entry.map}`;
        tr.append(houseCell);

        const diffCell = el('td', null, 'l9-left');
        const diffLabel = entry.difficulty[0].toUpperCase() + entry.difficulty.slice(1);
        const diffBadge = el('span', `${diffLabel} (${entry.opponents})`, `l9-badge l9-diff-${entry.difficulty}`);
        diffBadge.title = `${entry.opponents} ${diffLabel} enemy houses defeated`;
        diffCell.append(diffBadge);
        tr.append(diffCell);

        const aiCell = el('td', null, 'l9-left');
        if (entry.ai_assisted && entry.ai_assist && entry.ai_assist.length) {
            const badge = el('span', entry.ai_assist.join(', '), 'l9-badge l9-assist-ai');
            badge.title = 'AI sharing control of the human player’s house';
            aiCell.append(badge);
        } else {
            aiCell.append(el('span', 'Solo', 'l9-badge l9-assist-solo'));
        }
        tr.append(aiCell);

        const unitsBuiltCell = el('td', count(entry.units_built));
        unitsBuiltCell.title = `Buildings built: ${count(entry.structures_built)}`;
        tr.append(unitsBuiltCell);

        tr.append(el('td', count(entry.units_destroyed)));
        tr.append(el('td', count(entry.units_lost)));
        tr.append(el('td', count(entry.structures_destroyed)));

        const bldgLostCell = el('td', count(entry.structures_lost), entry.structures_lost === 0 ? 'l9-zero' : '');
        tr.append(bldgLostCell);

        tr.append(el('td', count(entry.spice_harvested)));
        tr.append(el('td', count(entry.enemy_spice_harvested)));

        const enemyUnitsCell = el('td', count(entry.enemy_units_built));
        enemyUnitsCell.title = `Enemy buildings built: ${count(entry.enemy_structures_built)}`;
        tr.append(enemyUnitsCell);

        const dateCell = el('td', formatDate(entry.date), 'l9-date');
        const fullUtc = formatUtcTimestamp(entry.date);
        if (fullUtc) dateCell.title = fullUtc;
        tr.append(dateCell);

        tr.append(el('td', entry.version || '—', 'l9-ver'));

        tbody.append(tr);
    });

    table.append(tbody);
    wrap.append(table);
    host.append(wrap);
}

function updateFilterUi() {
    document.querySelectorAll('[data-difficulty]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.difficulty === state.difficulty));
    });
    document.querySelectorAll('[data-house]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.house === state.house));
    });
    document.querySelectorAll('[data-assist]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.assist === state.assist));
    });
    if (leaderboardData) {
        const aiWrap = document.getElementById('filter-ai-wrap');
        const aiSelect = document.getElementById('filter-ai');
        aiWrap.hidden = !leaderboardData.ai_types.length || state.assist === 'solo';
        aiSelect.value = state.ai;
        const versionSelect = document.getElementById('filter-version');
        versionSelect.value = state.version;
    }
    const hasCustom = state.difficulty !== 'all' || state.house !== 'all' || state.assist !== 'all' || state.ai !== 'all' || state.version !== 'all';
    document.getElementById('l9-reset').hidden = !hasCustom;
}

function render() {
    if (!leaderboardData) return;
    updateFilterUi();
    const rows = filteredEntries();
    renderSummary(rows);
    renderTable(rows);
    document.getElementById('l9-content').hidden = false;
}

async function loadLeaderboard() {
    const status = document.getElementById('l9-status');
    try {
        const response = await fetch('/metaserver/level9.php', { cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.entries)) throw new Error('invalid');
        leaderboardData = data;
        buildHouseButtons(data.houses || []);
        buildAiSelect(data.ai_types || []);
        buildVersionSelect(data.versions, data.entries);
        render();

        const ageMs = Date.now() - new Date(data.generated).getTime();
        const stale = Number.isFinite(ageMs) && ageMs > 36 * 3600 * 1000;
        status.classList.toggle('stale', stale);
        status.textContent = (stale ? 'Daily update delayed · ' : 'Refreshes daily · ')
            + 'last updated ' + formatUtcTimestamp(data.generated);
    } catch (_error) {
        status.classList.add('stale');
        status.textContent = leaderboardData
            ? 'Update delayed. Showing the last available leaderboard.'
            : 'Leaderboard data is temporarily unavailable. Please try again shortly.';
    }
}

document.querySelectorAll('[data-difficulty]').forEach(button => {
    button.addEventListener('click', () => {
        state.difficulty = button.dataset.difficulty;
        syncUrl();
        render();
    });
});

document.querySelectorAll('[data-assist]').forEach(button => {
    button.addEventListener('click', () => {
        state.assist = button.dataset.assist;
        if (state.assist === 'solo') state.ai = 'all';
        syncUrl();
        render();
    });
});

document.getElementById('filter-ai').addEventListener('change', event => {
    state.ai = event.target.value || 'all';
    if (state.ai !== 'all' && state.assist === 'all') {
        state.assist = 'ai';
    }
    syncUrl();
    render();
});

document.getElementById('filter-version').addEventListener('change', event => {
    state.version = event.target.value || 'all';
    syncUrl();
    render();
});

document.getElementById('l9-reset').addEventListener('click', () => {
    state.difficulty = 'all';
    state.house = 'all';
    state.assist = 'all';
    state.ai = 'all';
    state.version = 'all';
    syncUrl();
    render();
});

readParamsFromUrl();
loadLeaderboard();
