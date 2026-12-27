'use strict';

// The Dune City and Razor Missions campaign boards. #dc-content names the report in data-source.
// Razor campaigns also list boards per house; their files have no mission titles.
const LOCALE = document.documentElement.lang === 'ru' ? 'ru' : 'en-GB';

const RUNTIME_LABELS = { browser: 'Browser', native: 'Desktop', android: 'Android', ios: 'iOS' };
const DIFFICULTY_ORDER = ['brutal', 'hard', 'medium', 'normal', 'easy', 'easiest', 'defend', 'mixed', 'unknown'];

function compareDifficulties(a, b) {
    const ia = DIFFICULTY_ORDER.indexOf(a);
    const ib = DIFFICULTY_ORDER.indexOf(b);
    const ra = ia === -1 ? DIFFICULTY_ORDER.length : ia;
    const rb = ib === -1 ? DIFFICULTY_ORDER.length : ib;
    return ra !== rb ? ra - rb : a.localeCompare(b);
}

function difficultyLabel(value) {
    if (!value) return 'Unknown';
    return value[0].toUpperCase() + value.slice(1);
}

function formatTime(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    const total = Math.max(0, Math.round(Number(seconds)));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = v => String(v).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

function formatUtcTimestamp(iso) {
    const d = new Date(iso || '');
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(LOCALE, { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';
}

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

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== null && text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

let leaderboard = null;
const state = {
    campaignId: null,
    boardId: 'all',
    difficulty: 'all',
    assist: 'all',
    ai: 'all',
    version: 'all',
};

function readParamsFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const campaign = params.get('campaign');
    if (campaign) state.campaignId = campaign;
    const house = params.get('house');
    if (house) state.boardId = house.toLowerCase();
    const difficulty = (params.get('difficulty') || 'all').toLowerCase();
    if (difficulty) state.difficulty = difficulty;
    const assist = (params.get('assist') || 'all').toLowerCase();
    if (assist === 'all' || assist === 'solo' || assist === 'ai') state.assist = assist;
    const ai = params.get('ai');
    if (ai) state.ai = ai;
    const version = params.get('version');
    if (version) state.version = version;
}

function syncUrl() {
    if (!leaderboard) return;
    const params = new URLSearchParams();
    if (state.campaignId && state.campaignId !== leaderboard.campaigns[0]?.id) {
        params.set('campaign', state.campaignId);
    }
    if (currentCampaign()?.boards && state.boardId !== 'all') {
        params.set('house', state.boardId);
    }
    if (state.difficulty !== 'all') params.set('difficulty', state.difficulty);
    if (state.assist !== 'all') params.set('assist', state.assist);
    if (state.ai !== 'all' && state.assist !== 'solo') params.set('ai', state.ai);
    if (state.version !== 'all') params.set('version', state.version);
    const qs = params.toString();
    const target = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    window.history.replaceState(null, '', target);
}

function currentCampaign() {
    return leaderboard.campaigns.find(campaign => campaign.id === state.campaignId);
}

function houseLabel(name) {
    const label = el('span', null, 'l9-house');
    label.append(el('span', null, `l9-house-dot l9-house-${name.toLowerCase()}`), el('span', name));
    return label;
}

function renderButtons(host, choices, selected, choose) {
    host.querySelectorAll('button').forEach(button => button.remove());
    choices.forEach(choice => {
        const button = el('button');
        button.append(choice.label);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(choice.id === selected));
        button.addEventListener('click', () => {
            choose(choice.id);
            host.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
            syncUrl();
            render();
        });
        host.append(button);
    });
}

function renderCampaigns() {
    renderButtons(document.getElementById('dc-campaigns'),
        leaderboard.campaigns.map(campaign => ({ id: campaign.id, label: campaign.name })), state.campaignId, id => {
            state.campaignId = id;
            if (!currentCampaign().boards?.some(board => board.id === state.boardId)) state.boardId = 'all';
            renderHouses();
        });
}

function renderHouses() {
    const { boards } = currentCampaign();
    if (!boards) return;
    renderButtons(document.getElementById('dc-houses'),
        boards.map(board => ({ id: board.id, label: board.house ? houseLabel(board.house) : 'All houses' })),
        state.boardId, id => { state.boardId = id; });
}

function buildDifficultyButtons(difficulties, entries) {
    const host = document.getElementById('dc-difficulty');
    if (!host) return;
    const list = Array.isArray(difficulties) && difficulties.length
        ? difficulties
        : [...new Set((entries || []).map(entry => (entry.difficulty || 'unknown').toLowerCase()))].sort(compareDifficulties);
    if (state.difficulty !== 'all' && !list.includes(state.difficulty)) {
        state.difficulty = 'all';
    }
    host.hidden = !list.length;
    host.querySelectorAll('button').forEach(button => button.remove());
    ['all', ...list].forEach(diff => {
        const button = el('button', diff === 'all' ? 'All' : difficultyLabel(diff));
        button.type = 'button';
        button.dataset.difficulty = diff;
        button.setAttribute('aria-pressed', String(diff === state.difficulty));
        button.addEventListener('click', () => {
            state.difficulty = diff;
            syncUrl();
            render();
        });
        host.append(button);
    });
}

function buildAiSelect(aiTypes) {
    const wrap = document.getElementById('dc-ai-wrap');
    const select = document.getElementById('dc-ai');
    if (!wrap || !select) return;
    const list = Array.isArray(aiTypes) ? aiTypes : [];
    select.replaceChildren();
    select.append(new Option('All assistant AIs', 'all'));
    list.forEach(aiName => select.append(new Option(aiName, aiName)));
    if (state.ai !== 'all' && !list.includes(state.ai)) {
        state.ai = 'all';
    }
    select.value = state.ai;
    wrap.hidden = !list.length || state.assist === 'solo';
}

function buildVersionSelect(versions, entries) {
    const wrap = document.getElementById('dc-version-wrap');
    const select = document.getElementById('dc-version');
    if (!wrap || !select) return;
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

function isFiltered() {
    return state.difficulty !== 'all' || state.assist !== 'all' || state.ai !== 'all' || state.version !== 'all';
}

function filteredBoardData(campaign, board) {
    const hasRecords = Array.isArray(leaderboard.records);
    const source = hasRecords ? leaderboard.records : leaderboard.entries;
    const matching = source.filter(entry => {
        if (entry.campaign !== state.campaignId) return false;
        if (campaign.boards && entry.board !== state.boardId) return false;
        if (state.difficulty !== 'all' && (entry.difficulty || 'unknown').toLowerCase() !== state.difficulty) return false;
        if (state.assist === 'solo' && entry.ai_assisted) return false;
        if (state.assist === 'ai' && !entry.ai_assisted) return false;
        if (state.assist !== 'solo' && state.ai !== 'all') {
            if (!Array.isArray(entry.ai_assist) || !entry.ai_assist.includes(state.ai)) return false;
        }
        if (state.version !== 'all' && entry.version !== state.version) return false;
        return true;
    });
    const limit = leaderboard.limit || 50;
    if (!hasRecords) {
        return {
            entries: matching.slice(0, limit),
            totalPlayers: isFiltered() ? matching.length : board.players,
        };
    }
    const byPlayer = new Map();
    for (const rec of matching) {
        let slot = byPlayer.get(rec.pid);
        if (!slot) {
            slot = { entry: rec, missions: new Set() };
            byPlayer.set(rec.pid, slot);
        }
        if (Array.isArray(rec.missions)) {
            for (const m of rec.missions) slot.missions.add(m);
        }
    }
    const entries = [];
    for (const { entry, missions } of byPlayer.values()) {
        if (entries.length >= limit) break;
        entries.push({ ...entry, missions_won: missions.size || entry.missions_won || 1 });
    }
    return { entries, totalPlayers: byPlayer.size };
}

function updateFilterUi() {
    document.querySelectorAll('#dc-difficulty [data-difficulty]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.difficulty === state.difficulty));
    });
    document.querySelectorAll('#dc-assist [data-assist]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.assist === state.assist));
    });
    const aiWrap = document.getElementById('dc-ai-wrap');
    const aiSelect = document.getElementById('dc-ai');
    if (aiWrap && aiSelect && leaderboard) {
        const aiTypes = Array.isArray(leaderboard.ai_types) ? leaderboard.ai_types : [];
        aiWrap.hidden = !aiTypes.length || state.assist === 'solo';
        aiSelect.value = state.ai;
    }
    const versionSelect = document.getElementById('dc-version');
    if (versionSelect) versionSelect.value = state.version;
    const reset = document.getElementById('dc-reset');
    if (reset) {
        const hasHouseFilter = Boolean(currentCampaign()?.boards && state.boardId !== 'all');
        reset.hidden = !(isFiltered() || hasHouseFilter);
    }
}

function renderTable() {
    const campaign = currentCampaign();
    const board = campaign.boards?.find(b => b.id === state.boardId) || campaign;
    const { entries, totalPlayers } = filteredBoardData(campaign, board);
    const allHouses = state.boardId === 'all' && Boolean(campaign.boards);
    const host = document.getElementById('dc-table-host');
    host.replaceChildren();
    const total = campaign.missions;
    document.getElementById('dc-count').textContent = totalPlayers > entries.length
        ? `Top ${entries.length} of ${totalPlayers.toLocaleString(LOCALE)} players with a mission win`
        : `${entries.length.toLocaleString(LOCALE)} ${entries.length === 1 ? 'player' : 'players'} with a mission win`;
    if (!entries.length) {
        const message = isFiltered()
            ? (board.house
                ? `No matching players for ${campaign.name} as ${board.house} with the selected filters yet.`
                : `No matching players for ${campaign.name} with the selected filters yet.`)
            : (board.house
                ? `Nobody has won a mission of ${campaign.name} as ${board.house} yet.`
                : `Nobody has won a mission of ${campaign.name} yet.`);
        host.append(el('p', message, 'l9-note'));
        return;
    }
    const table = el('table', null, 'l9-table');
    table.setAttribute('aria-label', `${campaign.name} leaderboard by highest mission won, then win time`);
    const headRow = el('tr');
    [['#', false], ['Player', true], ...(allHouses ? [['House', true]] : []), ['Highest mission', true], ['Win time', false],
     ['Missions won', false], ['Enemies', true], ['AI support', true], ['Date', false], ['Version', false]].forEach(([title, left]) => {
        const th = el('th', title, left ? 'l9-left' : '');
        th.scope = 'col';
        headRow.append(th);
    });
    const thead = el('thead');
    thead.append(headRow);
    const tbody = el('tbody');
    entries.forEach((entry, index) => {
        const rank = index + 1;
        const tr = el('tr');
        tr.append(el('td', String(rank), 'l9-rank' + (rank <= 3 ? ` l9-rank-${rank}` : '')));
        const player = el('th', null, 'l9-left');
        player.scope = 'row';
        player.append(el('span', entry.player, 'l9-player-name'));
        if (RUNTIME_LABELS[entry.runtime]) player.append(el('span', RUNTIME_LABELS[entry.runtime], 'l9-tag'));
        tr.append(player);
        if (allHouses) {
            const house = el('td', null, 'l9-left');
            house.append(houseLabel(entry.house));
            tr.append(house);
        }
        const mission = el('td', entry.mission_name ? `${entry.mission} · ${entry.mission_name}`
            : `Mission ${entry.mission}`, 'l9-left');
        if (entry.mission === total) mission.append(el('span', 'Final mission', 'l9-tag'));
        tr.append(mission);
        tr.append(el('td', formatTime(entry.duration_seconds), 'l9-time'));
        tr.append(el('td', `${entry.missions_won} / ${board.missions}`));
        const diff = entry.difficulty || 'unknown';
        tr.append(el('td', diff[0].toUpperCase() + diff.slice(1), 'l9-left'));
        const aiCell = el('td', null, 'l9-left');
        if (entry.ai_assisted && Array.isArray(entry.ai_assist) && entry.ai_assist.length) {
            const badge = el('span', entry.ai_assist.join(', '), 'l9-badge l9-assist-ai');
            badge.title = 'AI sharing control of the human player’s house';
            aiCell.append(badge);
        } else {
            aiCell.append(el('span', 'Solo', 'l9-badge l9-assist-solo'));
        }
        tr.append(aiCell);
        const date = el('td', (entry.date || '—').slice(0, 10), 'l9-date');
        date.title = formatUtcTimestamp(entry.date);
        tr.append(date);
        tr.append(el('td', entry.version || '—', 'l9-ver'));
        tbody.append(tr);
    });
    table.append(thead, tbody);
    const wrap = el('div', null, 'l9-table-wrap');
    wrap.append(table);
    host.append(wrap);
}

function render() {
    if (!leaderboard) return;
    updateFilterUi();
    renderTable();
}

async function loadLeaderboard() {
    const status = document.getElementById('dc-status');
    try {
        const response = await fetch(document.getElementById('dc-content').dataset.source, { cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.entries) || !Array.isArray(data.campaigns)) throw new Error('invalid');
        leaderboard = data;
        if (!data.campaigns.some(c => c.id === state.campaignId)) {
            state.campaignId = data.campaigns[0].id;
        }
        if (!currentCampaign().boards?.some(board => board.id === state.boardId)) {
            state.boardId = 'all';
        }
        renderCampaigns();
        renderHouses();
        buildDifficultyButtons(data.difficulties, data.records || data.entries);
        buildAiSelect(data.ai_types || []);
        buildVersionSelect(data.versions, data.records || data.entries);
        syncUrl();
        render();
        document.getElementById('dc-content').hidden = false;
        const ageMs = Date.now() - new Date(data.generated).getTime();
        const stale = Number.isFinite(ageMs) && ageMs > 3 * 3600 * 1000;
        status.classList.toggle('stale', stale);
        status.textContent = (stale ? 'Hourly update delayed · ' : 'Refreshes hourly · ')
            + 'last updated ' + formatUtcTimestamp(data.generated);
    } catch (_error) {
        status.classList.add('stale');
        status.textContent = 'Leaderboard data is temporarily unavailable. Please try again shortly.';
    }
}

document.querySelectorAll('#dc-assist [data-assist]').forEach(button => {
    button.addEventListener('click', () => {
        state.assist = button.dataset.assist;
        if (state.assist === 'solo') state.ai = 'all';
        syncUrl();
        render();
    });
});

document.getElementById('dc-ai')?.addEventListener('change', event => {
    state.ai = event.target.value || 'all';
    if (state.ai !== 'all' && state.assist === 'all') {
        state.assist = 'ai';
    }
    syncUrl();
    render();
});

document.getElementById('dc-version')?.addEventListener('change', event => {
    state.version = event.target.value || 'all';
    syncUrl();
    render();
});

document.getElementById('dc-reset')?.addEventListener('click', () => {
    state.boardId = 'all';
    state.difficulty = 'all';
    state.assist = 'all';
    state.ai = 'all';
    state.version = 'all';
    renderHouses();
    syncUrl();
    render();
});

readParamsFromUrl();
loadLeaderboard();
