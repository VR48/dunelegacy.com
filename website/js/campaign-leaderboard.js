'use strict';

// The Dune City and Razor Missions campaign boards. #dc-content names the report in data-source.
// Razor campaigns also list boards per house; their files have no mission titles.
const LOCALE = document.documentElement.lang === 'ru' ? 'ru' : 'en-GB';

const RUNTIME_LABELS = { browser: 'Browser', native: 'Desktop', android: 'Android', ios: 'iOS' };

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

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== null && text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

let leaderboard = null;
let campaignId = null;
let boardId = 'all';

function currentCampaign() {
    return leaderboard.campaigns.find(campaign => campaign.id === campaignId);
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
            renderTable();
        });
        host.append(button);
    });
}

function renderCampaigns() {
    renderButtons(document.getElementById('dc-campaigns'),
        leaderboard.campaigns.map(campaign => ({ id: campaign.id, label: campaign.name })), campaignId, id => {
            campaignId = id;
            if (!currentCampaign().boards?.some(board => board.id === boardId)) boardId = 'all';
            renderHouses();
        });
}

function renderHouses() {
    const { boards } = currentCampaign();
    if (!boards) return;
    renderButtons(document.getElementById('dc-houses'),
        boards.map(board => ({ id: board.id, label: board.house ? houseLabel(board.house) : 'All houses' })),
        boardId, id => { boardId = id; });
}

function renderTable() {
    const campaign = currentCampaign();
    const board = campaign.boards?.find(b => b.id === boardId) || campaign;
    const entries = leaderboard.entries.filter(entry => entry.campaign === campaignId
        && (!campaign.boards || entry.board === boardId));
    const allHouses = boardId === 'all' && Boolean(campaign.boards);
    const host = document.getElementById('dc-table-host');
    host.replaceChildren();
    const total = campaign.missions;
    document.getElementById('dc-count').textContent = board.players > entries.length
        ? `Top ${entries.length} of ${board.players.toLocaleString(LOCALE)} players with a mission win`
        : `${entries.length.toLocaleString(LOCALE)} ${entries.length === 1 ? 'player' : 'players'} with a mission win`;
    if (!entries.length) {
        host.append(el('p', board.house ? `Nobody has won a mission of ${campaign.name} as ${board.house} yet.`
            : `Nobody has won a mission of ${campaign.name} yet.`, 'l9-note'));
        return;
    }
    const table = el('table', null, 'l9-table');
    table.setAttribute('aria-label', `${campaign.name} leaderboard by highest mission won, then win time`);
    const headRow = el('tr');
    [['#', false], ['Player', true], ...(allHouses ? [['House', true]] : []), ['Highest mission', true], ['Win time', false],
     ['Missions won', false], ['Enemies', true], ['Date', false], ['Version', false]].forEach(([title, left]) => {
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

async function loadLeaderboard() {
    const status = document.getElementById('dc-status');
    try {
        const response = await fetch(document.getElementById('dc-content').dataset.source, { cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.entries) || !Array.isArray(data.campaigns)) throw new Error('invalid');
        leaderboard = data;
        campaignId = data.campaigns[0].id;
        renderCampaigns();
        renderHouses();
        renderTable();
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

loadLeaderboard();
