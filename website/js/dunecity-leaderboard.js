'use strict';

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
    return d.toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';
}

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== null && text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

let leaderboard = null;
let campaignId = null;

function renderCampaigns() {
    const host = document.getElementById('dc-campaigns');
    host.querySelectorAll('button').forEach(button => button.remove());
    leaderboard.campaigns.forEach(campaign => {
        const button = el('button', campaign.name);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(campaign.id === campaignId));
        button.addEventListener('click', () => {
            campaignId = campaign.id;
            host.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
            renderTable();
        });
        host.append(button);
    });
}

function renderTable() {
    const campaign = leaderboard.campaigns.find(c => c.id === campaignId);
    const entries = leaderboard.entries.filter(entry => entry.campaign === campaignId);
    const host = document.getElementById('dc-table-host');
    host.replaceChildren();
    const total = campaign.missions;
    document.getElementById('dc-count').textContent = campaign.players > entries.length
        ? `Top ${entries.length} of ${campaign.players.toLocaleString('en')} players with a mission win`
        : `${entries.length.toLocaleString('en')} ${entries.length === 1 ? 'player' : 'players'} with a mission win`;
    if (!entries.length) {
        host.append(el('p', `Nobody has won a mission of ${campaign.name} yet.`, 'l9-note'));
        return;
    }
    const table = el('table', null, 'l9-table');
    table.setAttribute('aria-label', `${campaign.name} leaderboard by highest mission won, then win time`);
    const headRow = el('tr');
    [['#', false], ['Player', true], ['Highest mission', true], ['Win time', false],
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
        const mission = el('td', `${entry.mission} · ${entry.mission_name}`, 'l9-left');
        if (entry.mission === total) mission.append(el('span', 'Campaign complete', 'l9-tag'));
        tr.append(mission);
        tr.append(el('td', formatTime(entry.duration_seconds), 'l9-time'));
        tr.append(el('td', `${entry.missions_won} / ${total}`));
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
        const response = await fetch('metaserver/dunecity-leaderboard.php', { cache: 'no-store' });
        if (!response.ok) throw new Error('unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.entries) || !Array.isArray(data.campaigns)) throw new Error('invalid');
        leaderboard = data;
        campaignId = data.campaigns[0].id;
        renderCampaigns();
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
