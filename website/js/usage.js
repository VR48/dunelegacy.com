'use strict';
let usageReport;
let usagePeriod = 'day';
const count = n => Number(n || 0).toLocaleString();
const pct = (n, d) => d ? (100 * n / d).toFixed(1) + '%' : '—';
const names = {browser:'Browser', native:'Desktop', android:'Android', ios:'iPhone & iPad', unknown:'Unknown', campaign:'Campaign', dunecity_campaign:'DuneCity Campaign', load:'Loaded save', single_custom:'Custom single-player', skirmish:'Skirmish', multiplayer:'Network multiplayer', vanilla:'Vanilla', dunecity:'Dune City', same_house:'AI sharing the human’s house', ally:'AI ally in another house', opponent:'AI opponent'};
const label = value => names[value] || value;
// Reported client runtimes, in column order; native is the desktop game (usage_stats.RUNTIMES).
const PLATFORMS = ['browser','native','android','ios','unknown'];
const PLATFORM_COLORS = {browser:'#d4af37', native:'#79b5cc', android:'#8cc152', ios:'#c98bd8', unknown:'#8b8794'};
const SVG_NS = 'http://www.w3.org/2000/svg';
// Android app 0.2.32 (engine 1.0.855) predates the android runtime and reports as desktop.
const ANDROID_PENDING = 'Counted from the next Android release; 0.2.32 reports as Desktop';
const platformHeaders = PLATFORMS.map(label);
const platformCounts = r => PLATFORMS.map(rt => count(r[rt]));
function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
}
function duration(seconds) {
    if (seconds === null || seconds === undefined) return '—';
    const n = Math.round(seconds);
    return n >= 3600 ? Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m' : n >= 60 ? Math.floor(n/60)+'m '+n%60+'s' : n+'s';
}
function table(target, headers, rows, caption) {
    const host = typeof target === 'string' ? document.getElementById(target) : target;
    host.replaceChildren();
    if (!rows.length) { host.append(element('p', 'No sessions recorded in this period.', 'usage-note')); return; }
    const wrap = element('div', undefined, 'usage-table-wrap');
    const t = element('table', undefined, 'usage-table');
    if (caption) t.setAttribute('aria-label', caption);
    const head = element('thead'); const tr = element('tr');
    headers.forEach(h => { const cell=element('th',h); cell.scope='col'; tr.append(cell); }); head.append(tr); t.append(head);
    const body=element('tbody');
    rows.forEach(row=> { const r=element('tr'); row.forEach((value,i)=> { const c=element(i===0?'th':'td',value); if(i===0)c.scope='row'; r.append(c); }); body.append(r); });
    t.append(body);wrap.append(t);host.append(wrap);
}
function comparison(target, rows, title, transform=label, sort='total') {
    const total = r => r.total === undefined ? PLATFORMS.reduce((n,rt)=>n+(r[rt]||0),0) : r.total;
    const sorted = [...rows].sort((a,b)=>(sort==='total'?total(b)-total(a):(b[sort]||0)-(a[sort]||0)) || a.label.localeCompare(b.label,undefined,{numeric:true}));
    table(target,[title,...platformHeaders,'Total'],sorted.map(r=>[transform(r.label),...platformCounts(r),count(total(r))]),title+' by platform');
    const headers=document.getElementById(target).querySelectorAll('thead th');
    [...PLATFORMS,'total'].forEach((key,i)=>{
        if(!headers[i+1])return;
        const text=headers[i+1].textContent;
        const button=element('button',text+(sort===key?' ↓':''));button.type='button';
        button.setAttribute('aria-label','Rank '+title.toLowerCase()+' by '+text.toLowerCase()+' sessions');
        button.addEventListener('click',()=>comparison(target,rows,title,transform,key));
        headers[i+1].replaceChildren(button);
        headers[i+1].setAttribute('aria-sort',sort===key?'descending':'none');
    });
}
function svgEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    if (text !== undefined) el.textContent = text;
    return el;
}
function parseBucketDate(value, granularity) {
    if (granularity === 'hour') return new Date(value.replace(' ', 'T') + ':00Z');
    return new Date(value + (granularity === 'month' ? '-01' : '') + 'T00:00:00Z');
}
function niceScale(maxValue) {
    if (!maxValue || maxValue <= 0) return {max: 4, ticks: [0, 1, 2, 3, 4]};
    const raw = maxValue / 5;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    let step = (norm <= 1 ? 1 : norm <= 2 ? 2 : (norm <= 2.5 && mag >= 10) ? 2.5 : norm <= 5 ? 5 : 10) * mag;
    step = Math.max(1, Math.round(step));
    const top = Math.max(step, Math.ceil(maxValue / step) * step);
    const ticks = [];
    for (let v = 0; v <= top; v += step) ticks.push(v);
    return {max: top, ticks};
}
function formatTooltipDate(value, granularity) {
    const d = parseBucketDate(value, granularity);
    if (granularity === 'hour') {
        const end = new Date(d.getTime() + 3600 * 1000);
        const day = d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
        const pad = n => String(n).padStart(2, '0');
        return day + ', ' + pad(d.getUTCHours()) + ':00–' + pad(end.getUTCHours()) + ':00 UTC';
    }
    return d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'}) + ' (UTC)';
}
function pickAreaTicks(rows, granularity, plotW, padLeft) {
    const n = rows.length;
    if (n <= 1) return [0];
    const xAt = i => padLeft + (i / (n - 1)) * plotW;
    const labelW = granularity === 'hour' ? 46 : 52;
    const minSep = 12;
    const bounds = i => {
        const x = xAt(i);
        if (x < padLeft + 26) return [x, x + labelW];
        if (x > padLeft + plotW - 26) return [x - labelW, x];
        return [x - labelW / 2, x + labelW / 2];
    };
    const fitsBetween = (leftIdx, rightIdx) => bounds(leftIdx)[1] + minSep <= bounds(rightIdx)[0];
    const minGap = labelW + minSep + 8;
    const maxTicks = Math.max(2, Math.floor(plotW / minGap));
    let ticks = [];
    if (granularity === 'hour') {
        const steps = [1, 2, 3, 4, 6, 8, 12];
        const step = steps.find(s => Math.ceil(n / s) <= maxTicks) || 12;
        rows.forEach((r, i) => {
            if (parseBucketDate(r.label, 'hour').getUTCHours() % step === 0) ticks.push(i);
        });
        if (!ticks.length) ticks = [0, n - 1];
        if (ticks[0] !== 0 && fitsBetween(0, ticks[0])) ticks.unshift(0);
        if (ticks[ticks.length - 1] !== n - 1 && fitsBetween(ticks[ticks.length - 1], n - 1)) ticks.push(n - 1);
    } else {
        const steps = [1, 2, 3, 4, 5, 7, 10, 14, 21, 30, 60, 90];
        const step = steps.find(s => Math.ceil(n / s) <= maxTicks) || Math.max(1, Math.ceil(n / maxTicks));
        for (let i = 0; i < n; i += step) {
            if (!ticks.length || fitsBetween(ticks[ticks.length - 1], i)) ticks.push(i);
        }
        const last = ticks[ticks.length - 1];
        if (last !== n - 1) {
            if (fitsBetween(last, n - 1)) ticks.push(n - 1);
            else if (ticks.length > 1 && fitsBetween(ticks[ticks.length - 2], n - 1)) ticks[ticks.length - 1] = n - 1;
        }
    }
    return ticks;
}
function chartWidth(host) {
    const panel = host.closest('.usage-panel');
    const measured = host.clientWidth || (panel ? Math.max(0, panel.clientWidth - 44) : 0);
    return Math.max(300, Math.round(measured || 960));
}
// Continuous stacked area chart that fits the full series inside the panel without a scrollbar.
// players=true: someone playing on two platforms appears in both platform columns but once in the
// total, so stacked bands share out the platform sum up to r.total.
// The newest bucket is still filling up; the chart draws it at its projected full-bucket rate
// (count so far divided by the elapsed share of the bucket) so the line does not dive at the end.
function projectedLast(rows, granularity) {
    const n = rows.length;
    if (n < 2 || !usageReport?.generated) return null;
    const span = granularity === 'hour' ? 3600e3 : 86400e3;
    const start = parseBucketDate(rows[n - 1].label, granularity).getTime();
    const elapsed = (new Date(usageReport.generated).getTime() - start) / span;
    if (!(elapsed > 0) || elapsed >= 0.98) return null;
    const factor = 1 / Math.max(elapsed, 0.1);
    const r = rows[n - 1];
    const out = {total: Math.round(Number(r.total || 0) * factor), elapsed};
    PLATFORMS.forEach(rt => { out[rt] = Math.round(Number(r[rt] || 0) * factor); });
    return out;
}
function areaChart(target, rows, granularity, players) {
    const host = document.getElementById(target); host.replaceChildren();
    if (!rows.length) { host.append(element('p', 'No activity recorded.', 'usage-note')); return; }
    const unit = players ? 'players' : 'sessions';
    const projection = projectedLast(rows, granularity);
    const drawRows = projection ? [...rows.slice(0, -1), {...rows[rows.length - 1], ...projection}] : rows;
    const scale = niceScale(Math.max(0, ...drawRows.map(r => Number(r.total || 0))));
    const width = chartWidth(host);
    const height = granularity === 'hour' ? 236 : 226;
    const padTop = 14;
    const padRight = 14;
    const padBottom = granularity === 'hour' ? 38 : 28;
    const padLeft = Math.max(40, count(scale.max).length * 7.5 + 16);
    const plotW = Math.max(120, width - padLeft - padRight);
    const plotH = height - padTop - padBottom;
    const n = rows.length;
    const xAt = i => n === 1 ? padLeft + plotW / 2 : padLeft + (i / (n - 1)) * plotW;
    const yAt = v => padTop + plotH - (v / scale.max) * plotH;
    const stacks = drawRows.map(r => {
        const total = Number(r.total || 0);
        const parts = PLATFORMS.reduce((sum, rt) => sum + Number(r[rt] || 0), 0);
        let acc = 0;
        const bands = {};
        PLATFORMS.forEach((rt, idx) => {
            const share = parts > 0 ? total * (Number(r[rt] || 0) / parts) : 0;
            const top = idx === PLATFORMS.length - 1 ? total : Math.min(total, acc + share);
            bands[rt] = [acc, top];
            acc = top;
        });
        return {total, bands};
    });
    const wrap = element('div', undefined, 'usage-area-wrap');
    const svg = svgEl('svg', {
        class: 'usage-area-svg',
        viewBox: '0 0 ' + width + ' ' + height,
        width,
        height,
        role: 'img',
        'aria-label': (granularity === 'hour' ? 'Hourly ' : 'Daily ') + unit + ' over time',
    });
    // Horizontal gridlines and Y-axis labels.
    scale.ticks.forEach(tick => {
        const y = yAt(tick);
        svg.append(svgEl('line', {
            x1: padLeft, x2: padLeft + plotW, y1: y.toFixed(1), y2: y.toFixed(1),
            class: tick === 0 ? 'usage-axis-base' : 'usage-axis-grid',
        }));
        svg.append(svgEl('text', {
            x: (padLeft - 8).toFixed(1), y: (y + 4).toFixed(1),
            'text-anchor': 'end', class: 'usage-axis-label',
        }, count(tick)));
    });
    // Stacked areas (or centered column when there is only one data point).
    if (n === 1) {
        const barW = Math.min(48, plotW * 0.25);
        const x0 = xAt(0) - barW / 2;
        PLATFORMS.forEach(rt => {
            const [lo, hi] = stacks[0].bands[rt];
            if (hi <= lo) return;
            svg.append(svgEl('rect', {
                x: x0.toFixed(1), y: yAt(hi).toFixed(1), width: barW.toFixed(1),
                height: Math.max(0.5, yAt(lo) - yAt(hi)).toFixed(1),
                fill: PLATFORM_COLORS[rt], 'fill-opacity': '0.78',
            }));
        });
        svg.append(svgEl('line', {
            x1: x0.toFixed(1), x2: (x0 + barW).toFixed(1),
            y1: yAt(stacks[0].total).toFixed(1), y2: yAt(stacks[0].total).toFixed(1),
            class: 'usage-area-total',
        }));
    } else {
        const fmt = (x, y) => x.toFixed(1) + ' ' + y.toFixed(1);
        // Solid series up to the last complete bucket; the projected final segment is faded and dashed.
        const drawSpan = (i0, i1, faded) => {
            const idx = []; for (let i = i0; i <= i1; i++) idx.push(i);
            PLATFORMS.forEach(rt => {
                if (drawRows.every(r => !Number(r[rt] || 0))) return;
                const topPts = idx.map(i => fmt(xAt(i), yAt(stacks[i].bands[rt][1])));
                const botPts = [...idx].reverse().map(i => fmt(xAt(i), yAt(stacks[i].bands[rt][0])));
                svg.append(svgEl('path', {
                    d: 'M ' + topPts.join(' L ') + ' L ' + botPts.join(' L ') + ' Z',
                    fill: PLATFORM_COLORS[rt], 'fill-opacity': faded ? '0.3' : '0.72',
                }));
                svg.append(svgEl('path', {
                    d: 'M ' + topPts.join(' L '),
                    fill: 'none', stroke: PLATFORM_COLORS[rt], 'stroke-width': '1', 'stroke-opacity': faded ? '0.5' : '0.9',
                    ...(faded ? {'stroke-dasharray': '4 3'} : {}),
                }));
            });
            svg.append(svgEl('path', {
                d: 'M ' + idx.map(i => fmt(xAt(i), yAt(stacks[i].total))).join(' L '),
                class: faded ? 'usage-area-total usage-area-projected' : 'usage-area-total',
            }));
        };
        drawSpan(0, projection ? n - 2 : n - 1, false);
        if (projection) drawSpan(n - 2, n - 1, true);
    }
    // X-axis labels.
    const xTicks = pickAreaTicks(rows, granularity, plotW, padLeft);
    const multiYear = rows[0].label.slice(0, 4) !== rows[n - 1].label.slice(0, 4);
    let prevDay = null, prevYear = null;
    xTicks.forEach((idx, pos) => {
        const x = xAt(idx);
        const anchor = x < padLeft + 26 ? 'start' : x > padLeft + plotW - 26 ? 'end' : 'middle';
        svg.append(svgEl('line', {
            x1: x.toFixed(1), x2: x.toFixed(1),
            y1: (padTop + plotH).toFixed(1), y2: (padTop + plotH + 4).toFixed(1),
            class: 'usage-axis-tick',
        }));
        const d = parseBucketDate(rows[idx].label, granularity);
        if (granularity === 'hour') {
            const hh = String(d.getUTCHours()).padStart(2, '0') + ':00';
            svg.append(svgEl('text', {
                x: x.toFixed(1), y: (padTop + plotH + 17).toFixed(1),
                'text-anchor': anchor, class: 'usage-axis-label',
            }, hh));
            const dayKey = rows[idx].label.slice(0, 10);
            if (pos === 0 || dayKey !== prevDay) {
                svg.append(svgEl('text', {
                    x: x.toFixed(1), y: (padTop + plotH + 31).toFixed(1),
                    'text-anchor': anchor, class: 'usage-axis-sub',
                }, d.toLocaleDateString('en', {month: 'short', day: 'numeric', timeZone: 'UTC'})));
                prevDay = dayKey;
            }
        } else {
            const yr = rows[idx].label.slice(0, 4);
            const showYear = multiYear && (pos === 0 || yr !== prevYear);
            svg.append(svgEl('text', {
                x: x.toFixed(1), y: (padTop + plotH + 18).toFixed(1),
                'text-anchor': anchor, class: 'usage-axis-label',
            }, d.toLocaleDateString('en', {month: 'short', day: 'numeric', ...(showYear ? {year: '2-digit'} : {}), timeZone: 'UTC'})));
            prevYear = yr;
        }
    });
    // Interactive crosshair, highlight dot, and floating tooltip.
    const crosshair = svgEl('line', {
        x1: 0, x2: 0, y1: padTop, y2: padTop + plotH,
        class: 'usage-crosshair', visibility: 'hidden',
    });
    const dot = svgEl('circle', {cx: 0, cy: 0, r: '4', class: 'usage-hover-dot', visibility: 'hidden'});
    const hit = svgEl('rect', {
        x: padLeft, y: padTop, width: plotW, height: plotH,
        fill: 'transparent', class: 'usage-area-hit',
    });
    svg.append(crosshair, dot, hit);
    const tooltip = element('div', undefined, 'usage-tooltip');
    tooltip.hidden = true;
    let activeIndex = -1;
    function showPoint(index) {
        activeIndex = Math.max(0, Math.min(n - 1, index));
        const r = rows[activeIndex];
        const x = xAt(activeIndex);
        const y = yAt(stacks[activeIndex].total);
        crosshair.setAttribute('x1', x.toFixed(1));
        crosshair.setAttribute('x2', x.toFixed(1));
        crosshair.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', x.toFixed(1));
        dot.setAttribute('cy', y.toFixed(1));
        dot.setAttribute('visibility', 'visible');
        tooltip.replaceChildren();
        tooltip.append(element('div', formatTooltipDate(r.label, granularity), 'usage-tooltip-date'));
        tooltip.append(element('div', count(r.total) + ' ' + unit + (projection && activeIndex === n - 1 ? ' so far' : ''), 'usage-tooltip-total'));
        if (projection && activeIndex === n - 1) {
            tooltip.append(element('div', 'Projected ~' + count(projection.total) + ' for the full ' + (granularity === 'hour' ? 'hour' : 'day') + ' (' + Math.round(projection.elapsed * 100) + '% elapsed)', 'usage-tooltip-meta'));
        }
        const list = element('ul', undefined, 'usage-tooltip-list');
        PLATFORMS.forEach(rt => {
            if (!Number(r[rt] || 0)) return;
            const item = element('li');
            const swatch = element('span', undefined, 'usage-tooltip-dot bar-' + rt);
            item.append(swatch, element('span', label(rt), 'usage-tooltip-name'), element('span', count(r[rt]), 'usage-tooltip-val'));
            list.append(item);
        });
        if (list.childNodes.length) tooltip.append(list);
        if (players) {
            tooltip.append(element('div', count(r.unidentified_sessions) + ' of ' + count(r.sessions) + ' sessions unidentified', 'usage-tooltip-meta'));
        }
        tooltip.hidden = false;
        const rect = svg.getBoundingClientRect();
        const scaleX = rect.width ? rect.width / width : 1;
        const px = x * scaleX;
        const flipLeft = px > (rect.width || width) * 0.56;
        if (flipLeft) {
            tooltip.style.left = 'auto';
            tooltip.style.right = Math.max(8, Math.round((rect.width || width) - px + 12)) + 'px';
        } else {
            tooltip.style.right = 'auto';
            tooltip.style.left = Math.max(8, Math.round(px + 12)) + 'px';
        }
    }
    function hidePoint() {
        activeIndex = -1;
        crosshair.setAttribute('visibility', 'hidden');
        dot.setAttribute('visibility', 'hidden');
        tooltip.hidden = true;
    }
    function indexFromClientX(clientX) {
        if (n === 1) return 0;
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return 0;
        const svgX = ((clientX - rect.left) / rect.width) * width;
        return Math.round(((svgX - padLeft) / plotW) * (n - 1));
    }
    hit.addEventListener('pointermove', e => showPoint(indexFromClientX(e.clientX)));
    hit.addEventListener('pointerdown', e => showPoint(indexFromClientX(e.clientX)));
    wrap.addEventListener('pointerleave', hidePoint);
    wrap.tabIndex = 0;
    wrap.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') { e.preventDefault(); showPoint(activeIndex < 0 ? 0 : activeIndex + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); showPoint(activeIndex < 0 ? n - 1 : activeIndex - 1); }
        else if (e.key === 'Escape') hidePoint();
    });
    wrap.addEventListener('blur', hidePoint);
    wrap.append(svg, tooltip);
    host.append(wrap);
    const details = element('details');
    details.append(element('summary', 'View exact ' + (granularity === 'hour' ? 'hourly' : 'daily') + ' ' + unit));
    const tab = element('div');
    comparisonNode(tab, rows, granularity === 'hour' ? 'Hour (UTC)' : 'Day (UTC)', players);
    details.append(tab);
    host.append(details);
}
// players=true: distinct players. Someone playing on two platforms appears in both platform
// columns but once in the total, so bar segments share out the platform sum, not the total.
function chart(target, rows, month, players) {
    const host=document.getElementById(target); host.replaceChildren();
    if(!rows.length) {host.append(element('p','No activity recorded.','usage-note'));return;}
    const unit=players?'players':'sessions';
    const bars=element('div',undefined,'usage-bars'); bars.setAttribute('aria-hidden','true');
    const max=Math.max(1,...rows.map(r=>r.total));
    rows.forEach(r=>{
        const column=element('div',undefined,'usage-column'); column.append(element('span',count(r.total),'count'));
        const track=element('div',undefined,'usage-bar-track'); const stack=element('div',undefined,'usage-bar-stack');
        stack.style.height=(r.total/max*100)+'%';
        const parts=PLATFORMS.reduce((n,rt)=>n+(r[rt]||0),0);
        PLATFORMS.forEach(rt=>{const segment=element('span',undefined,'bar-'+rt);segment.style.height=(parts?(r[rt]||0)/parts*100:0)+'%';stack.append(segment);});
        track.append(stack);column.append(track);
        const date=new Date(r.label+(month?'-01':'')+'T00:00:00Z');
        column.append(element('span',date.toLocaleDateString('en',{month:'short',...(month?{year:'2-digit'}:{day:'numeric'}),timeZone:'UTC'}),'usage-bar-label'));
        column.title=r.label+': '+count(r.total)+' '+unit+'; '+PLATFORMS.map(rt=>label(rt).toLowerCase()+' '+count(r[rt])).join(', ')
            +(players?'; '+count(r.unidentified_sessions)+' of '+count(r.sessions)+' sessions without an identified player':'');
        bars.append(column);
    }); host.append(bars);
    const details=element('details');details.append(element('summary','View exact '+(month?'monthly':'daily')+' '+unit));
    const tab=element('div');comparisonNode(tab,rows,month?'Month (UTC)':'Day (UTC)',players);details.append(tab);host.append(details);
}
function comparisonNode(host,rows,title,players){
    if(!players){table(host,[title,...platformHeaders,'Total'],rows.map(r=>[r.label,...platformCounts(r),count(r.total)]));return;}
    table(host,[title,...platformHeaders,'Players','Sessions','Without an identified player'],
        rows.map(r=>[r.label,...platformCounts(r),count(r.total),count(r.sessions),count(r.unidentified_sessions)]));
}
function renderUsage() {
    if(!usageReport)return;
    const p=usageReport.periods[usagePeriod];
    const date=s=>new Date(s).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC';
    document.getElementById('period-range').textContent=date(p.since)+' → '+date(usageReport.generated);
    document.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===usagePeriod)));
    const runtimes=Object.fromEntries(p.runtime.map(r=>[r.label,r.total]));
    const cards=document.getElementById('usage-cards');cards.replaceChildren();
    const known=PLATFORMS.filter(rt=>rt!=='unknown').reduce((n,rt)=>n+(runtimes[rt]||0),0);
    const everyone=usageReport.periods.all.players;
    const playerCards=p.players?[[usagePeriod==='all'?'Players since tracking began':'Players',p.players.total,
        'Identified in '+pct(p.players.sessions-p.players.unidentified_sessions,p.players.sessions)+' of sessions · see note below']]:[];
    if(p.players&&everyone&&usagePeriod!=='all')playerCards.push(['Players since tracking began',everyone.total,'Distinct identified players, all time']);
    [...playerCards,
     ['Recorded sessions',p.total,'All platforms'],
     ...PLATFORMS.filter(rt=>rt!=='unknown').map(rt=>[label(rt),runtimes[rt],rt==='android'&&!runtimes[rt]?ANDROID_PENDING:pct(runtimes[rt]||0,known)+' of identified sessions']),
     ['Platform unknown',runtimes.unknown,'Excluded from platform shares']].forEach(([title,n,note])=>{
        const card=element('article',undefined,'usage-card');card.append(element('h3',title),element('strong',count(n)),element('p',note));cards.append(card);
    });
    document.getElementById('usage-content').hidden=false;
    lastChartWidth=document.getElementById('activity')?.clientWidth||0;
    const hourly=usagePeriod==='day'&&Array.isArray(p.hourly);
    document.getElementById('daily-heading').textContent=hourly?'Hourly sessions':'Daily sessions';
    document.getElementById('daily-note').textContent='Recorded sessions within this view, grouped by '+(hourly?'hour.':'day.');
    areaChart('daily-chart',hourly?p.hourly:p.daily,hourly?'hour':'day',false);
    chart('monthly-chart',p.monthly.slice(-12),true);
    document.getElementById('monthly-note').textContent='Recorded sessions within this view, grouped by month'+(p.monthly.length>12?' · latest 12 months shown.':'.');
    const players=document.getElementById('players-section');players.hidden=!p.daily_players;
    if(p.daily_players){
        const hourlyPlayers=hourly&&Array.isArray(p.hourly_players);
        document.getElementById('daily-players-heading').textContent=hourlyPlayers?'Hourly players':'Daily players';
        document.getElementById('daily-players-note').textContent='Distinct identified players within this view, grouped by '+(hourlyPlayers?'hour.':'day.');
        areaChart('daily-players-chart',hourlyPlayers?p.hourly_players:p.daily_players,hourlyPlayers?'hour':'day',true);
        chart('monthly-players-chart',p.monthly_players.slice(-12),true,true);
        document.getElementById('monthly-players-note').textContent='Distinct identified players within this view, grouped by month'+(p.monthly_players.length>12?' · latest 12 months shown.':'.');
        const byPlatform=PLATFORMS.filter(rt=>rt!=='unknown').map(rt=>[rt,p.players[rt]]);
        document.getElementById('players-coverage').textContent=count(p.players.unidentified_sessions)+' of '+count(p.players.sessions)+' sessions in this view have no identified player and are left out of player counts. Players by platform: '+byPlatform.map(([rt,n])=>label(rt)+' '+count(n)).join(' · ')+'.'
            +(p.players.install_ids?' '+count(p.players.install_ids)+' players counted by anonymous installation ID.':'');
    }
    renderCountries(p);
    comparison('modes-table',p.modes,'Mode');comparison('mods-table',p.mods,'Mod');
    const online=p.modes.find(r=>r.label==='multiplayer')?.total||0;
    const offline=p.modes.filter(r=>['campaign','dunecity_campaign','single_custom','skirmish'].includes(r.label)).reduce((n,r)=>n+r.total,0);
    document.getElementById('online-summary').textContent=count(offline)+' single-player sessions · '+count(online)+' network multiplayer sessions.';
    document.getElementById('platform-note').textContent=usageReport.platform_since?'Browser/desktop identification available from '+date(usageReport.platform_since)+'; Android and iPhone/iPad from engine 1.0.857. Android app 0.2.32 and earlier (engine 1.0.855) report as Desktop. Older or unmarked clients remain unknown.':'';
    renderPlayersByPlay(p);
    renderEngagement(p);
    renderWins(p);
    comparison('levels-table',p.levels,'Level',x=>'Level '+x);comparison('maps-table',p.maps.slice(0,15),'Map');
    renderDuneCityCampaign(p.dunecity_campaign);
    comparison('opponents-table',p.bots.ai.filter(r=>r.relation==='opponent'),'Opponent');
    comparison('assist-table',p.bots.assistance.filter(r=>r.relation!=='opponent'),'Assistance');
    comparison('difficulty-table',p.bots.difficulty,'Difficulty',x=>x[0].toUpperCase()+x.slice(1));
    comparison('teammates-table',p.bots.ai.filter(r=>r.relation!=='opponent').map(r=>({...r,label:r.label+' · '+label(r.relation)})),'Teammate');
    table('outcomes-table',['Platform','Starts','Finished','Human win','Human loss','Early exit','No end report'],p.outcomes.map(r=>[label(r.runtime),count(r.sessions),count(r.finished),count(r.human_wins),count(r.human_losses),count(r.exited),count(r.missing_end)]));
    table('lengths-table',['Platform / mode','Starts','Measured','Average','Median','Longest','Longest result'],p.lengths.filter(r=>r.sessions).map(r=>[label(r.runtime)+' · '+r.label,count(r.sessions),count(r.measured),duration(r.average_seconds),duration(r.median_seconds),duration(r.longest_seconds),r.longest_outcome||'—']));
    table('quick-table',['Platform','Level-1 starts','Measured','Exits ≤60s','Share of starts','No end report'],p.lengths.filter(r=>r.label==='Campaign level 1').map(r=>[label(r.runtime),count(r.sessions),count(r.measured),count(r.quick_exits),pct(r.quick_exits,r.sessions),count(r.missing_end)]));
    document.getElementById('coverage-note').textContent=usageReport.tracking_since?'Tracking began '+date(usageReport.tracking_since)+'. Statistics cover games reported to the metaserver. Multiplayer history below lists games with at least two recorded human players.':'';
}
// Players and games by country (usage_stats.country_stats).
let countrySort='games';
let countryShowAll=false;
const COUNTRY_PREVIEW_LIMIT=20;
const regionDisplay=(()=>{try{return new Intl.DisplayNames([document.documentElement.lang||'en'],{type:'region'});}catch(_e){return null;}})();
function countryName(code){
    if(!code)return 'Unknown';
    try{return regionDisplay?.of(code)||code;}catch(_e){return code;}
}
function renderCountries(p){
    const panel=document.getElementById('countries');
    if(!panel)return;
    const c=p.countries;
    panel.hidden=!c;
    if(!c)return;
    const rows=Array.isArray(c.rows)?c.rows:[];
    const body=document.getElementById('countries-body');
    const empty=document.getElementById('countries-empty');
    body.hidden=!rows.length;
    empty.hidden=!!rows.length;
    const date=s=>new Date(s).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC';
    const note=document.getElementById('countries-note');
    if(usageReport?.country_since){
        note.textContent='Country tracking began '+date(usageReport.country_since)+'. '
            +(c.unlocated_games?count(c.unlocated_games)+' earlier or unlocated games in this view have no recorded country.':'All games in this view have a recorded country.');
    }else{
        note.textContent='Country tracking has not recorded any games yet.';
    }
    if(!rows.length)return;
    const topGames=[...rows].sort((a,b)=>b.games-a.games||b.players-a.players||a.code.localeCompare(b.code))[0];
    const topPlayers=[...rows].sort((a,b)=>b.players-a.players||b.games-a.games||a.code.localeCompare(b.code))[0];
    const totalGames=c.games+c.unlocated_games;
    const cards=document.getElementById('countries-cards');cards.replaceChildren();
    [['Countries',count(rows.length),'Located in '+pct(c.games,totalGames)+' of games',false],
     ['Top country by games',countryName(topGames.code),count(topGames.games)+' games · '+pct(topGames.games,c.games)+' of located games',true],
     ['Top country by players',topPlayers.players?countryName(topPlayers.code):'—',topPlayers.players?count(topPlayers.players)+' players · '+count(topPlayers.games)+' games':'No identified players yet',true]]
    .forEach(([title,value,sub,isText])=>{
        const card=element('article',undefined,isText?'usage-card usage-card-text':'usage-card');
        card.append(element('h3',title),element('strong',value),element('p',sub));
        cards.append(card);
    });
    const sorted=[...rows].sort((a,b)=>{
        const primary=countrySort==='players'?(b.players-a.players||b.games-a.games)
            :countrySort==='games'?(b.games-a.games||b.players-a.players)
            :((b[countrySort]||0)-(a[countrySort]||0)||b.games-a.games);
        return primary||countryName(a.code).localeCompare(countryName(b.code));
    });
    const shown=countryShowAll?sorted:sorted.slice(0,COUNTRY_PREVIEW_LIMIT);
    const headers=['Country','Players','Games','Share of games',...platformHeaders];
    table('countries-table',headers,shown.map(r=>[
        countryName(r.code),count(r.players),count(r.games),pct(r.games,c.games),...platformCounts(r)
    ]),'Players and games by country');
    const ths=document.getElementById('countries-table').querySelectorAll('thead th');
    const sortCols=[[1,'players'],[2,'games'],...PLATFORMS.map((rt,i)=>[4+i,rt])];
    sortCols.forEach(([colIdx,key])=>{
        const th=ths[colIdx];if(!th)return;
        const text=th.textContent;
        const button=element('button',text+(countrySort===key?' ↓':''));button.type='button';
        button.setAttribute('aria-label','Sort countries by '+text.toLowerCase());
        button.addEventListener('click',()=>{countrySort=key;renderCountries(p);});
        th.replaceChildren(button);
        th.setAttribute('aria-sort',countrySort===key?'descending':'none');
    });
    const moreWrap=document.getElementById('countries-more-wrap');
    const toggle=document.getElementById('countries-toggle');
    if(sorted.length>COUNTRY_PREVIEW_LIMIT){
        moreWrap.hidden=false;
        toggle.textContent=countryShowAll?'Show top '+COUNTRY_PREVIEW_LIMIT+' countries':'Show all '+count(sorted.length)+' countries';
    }else{
        moreWrap.hidden=true;
    }
}
document.getElementById('countries-toggle')?.addEventListener('click',()=>{
    countryShowAll=!countryShowAll;if(usageReport)renderCountries(usageReport.periods[usagePeriod]);
});
// Distinct identified players per mode, mod and campaign level, and the combinations each player plays.
function playerRows(rows, transform=label) {
    return rows.map(r=>{const identified=r.sessions-r.unidentified_sessions;
        return [transform(r.label),...platformCounts(r),count(r.total),r.total?(identified/r.total).toFixed(1):'—'];});
}
function mixTable(target, mix, title) {
    const rows=mix.combinations.map(c=>[c.labels.map(label).join(' + '),count(c.players),pct(c.players,mix.players)]);
    if(mix.other_players)rows.push([count(mix.other_combinations)+' other combinations',count(mix.other_players),pct(mix.other_players,mix.players)]);
    table(target,[title,'Players','Share of players'],rows,'Players by '+title.toLowerCase());
}
function renderPlayersByPlay(p) {
    const panel=document.getElementById('players-by');panel.hidden=!p.players_by;
    if(!p.players_by)return;
    const headers=title=>[title,...platformHeaders,'Players','Games per player'];
    table('players-modes-table',headers('Mode'),playerRows(p.players_by.modes),'Players by mode');
    table('players-mods-table',headers('Mod'),playerRows(p.players_by.mods),'Players by mod');
    mixTable('mix-modes-table',p.player_mix.modes,'Modes played');
    mixTable('mix-mods-table',p.player_mix.mods,'Mods played');
    const levels=[...p.players_by.levels].sort((a,b)=>Number(a.label)-Number(b.label));
    table('players-levels-table',headers('Level'),playerRows(levels,x=>'Level '+x),'Players by campaign level');
    document.getElementById('players-by-note').textContent=count(p.player_mix.modes.players)+' identified players in this view. A player counts once in every mode and mod they played, so rows add up to more than the total. Games per player uses games with an identified player.';
}
// What players like and dislike: quits, quick quits, repeat and returning play, relative to the
// other rows of the same table (usage_stats.engagement).
let engagementGroup='modes';
const ENGAGEMENT_GROUPS={modes:'Mode',mods:'Mod',maps:'Map',levels:'Campaign level',dunecity_missions:'DuneCity mission'};
const REASONS={returning:'players come back on other days',repeat:'players play it 3+ times',fewer_quits:'fewer quits',
    continued:'more players go on to the next',quick_quits:'many quit within a minute',quits:'more quits',
    not_returning:'players rarely come back',stopped:'few players go on to the next'};
const VERDICTS={liked:'▲ Liked',disliked:'▼ Disliked',mixed:'◆ Mixed',average:'Average',too_few:'Too few games'};
const missionLabel=m=>m.campaign+' '+m.mission+' · '+m.name;
function engagementLabel(group,value,p){
    if(group==='levels')return 'Level '+value;
    if(group==='dunecity_missions'){const m=(p.dunecity_campaign?.missions||[]).find(x=>x.id===value);return m?missionLabel(m):value;}
    return label(value);
}
function verdictText(r){
    const reasons=[...r.good,...r.bad].map(x=>REASONS[x]).filter(Boolean);
    return VERDICTS[r.verdict]+(r.verdict!=='too_few'&&r.verdict!=='average'&&reasons.length?' · '+reasons.join(', '):'');
}
function renderEngagement(p){
    const panel=document.getElementById('likes');panel.hidden=!p.engagement;
    if(!p.engagement)return;
    const progression=engagementGroup==='levels'||engagementGroup==='dunecity_missions';
    document.querySelectorAll('[data-engagement]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.engagement===engagementGroup)));
    const data=p.engagement[engagementGroup];
    const title=ENGAGEMENT_GROUPS[engagementGroup];
    table('likes-table',[title,'Games','Players','Quit','Quit within 1 min',progression?'Went on to next':'Played 3+ times',...(progression?[]:['Came back another day']),'Typical finished game','Verdict'],
        data.rows.map(r=>[engagementLabel(engagementGroup,r.label,p),count(r.games),count(r.players),pct(r.quits,r.ended),pct(r.quick_quits,r.measured),
            progression?(r.continued_players===null?'—':pct(r.continued_players,r.players)):pct(r.repeat_players,r.players),
            ...(progression?[]:[pct(r.returning_players,r.players)]),duration(r.median_finished_seconds),verdictText(r)]),title+' engagement');
    document.querySelectorAll('#likes-table tbody tr').forEach((tr,i)=>tr.lastChild.className='verdict-'+data.rows[i].verdict);
    const b=data.baseline,share=v=>v===null||v===undefined?'—':(100*v).toFixed(1)+'%';
    document.getElementById('likes-baseline').textContent='Across this table: '+share(b.quit)+' of games with an end report were quit, '+share(b.quick_quit)+' within a minute; '
        +(progression?share(b.continued)+' of players went on to the next one.':share(b.repeat)+' of players played the same row 3+ times and '+share(b.returning)+' came back on another day.');
    // Highlights from every table, strongest evidence (most games) first.
    const picks=verdict=>Object.keys(ENGAGEMENT_GROUPS).flatMap(group=>p.engagement[group].rows.filter(r=>r.verdict===verdict)
        .map(r=>({r,text:engagementLabel(group,r.label,p)+' ('+ENGAGEMENT_GROUPS[group].toLowerCase()+'): '+[...r.good,...r.bad].filter(x=>verdict==='liked'?r.good.includes(x):r.bad.includes(x)).map(x=>REASONS[x]).join(', ')})))
        .sort((x,y)=>y.r.games-x.r.games).slice(0,6);
    [['likes-good','liked','Nothing stands out as liked in this period.'],['likes-bad','disliked','Nothing stands out as disliked in this period.']].forEach(([id,verdict,none])=>{
        const list=document.getElementById(id);list.replaceChildren();
        const items=picks(verdict);
        if(!items.length)list.append(element('li',none));
        items.forEach(x=>list.append(element('li',x.text)));
    });
    document.getElementById('likes-day-note').hidden=usagePeriod!=='day';
}
document.querySelectorAll('[data-engagement]').forEach(button=>button.addEventListener('click',()=>{
    engagementGroup=button.dataset.engagement;if(usageReport)renderEngagement(usageReport.periods[usagePeriod]);}));
// How often players win (usage_stats.wins): wins per try, by mode, difficulty, level, mission and mod.
let winsGroup='modes';
const WINS_GROUPS={modes:'Mode',difficulty:'Opponent difficulty',levels:'Campaign level',levels_easy:'Campaign level on Easy',dunecity_missions:'DuneCity mission',mods:'Mod'};
function winsLabel(group,value,p){
    if(group==='levels'||group==='levels_easy')return 'Level '+value;
    if(group==='dunecity_missions')return engagementLabel(group,value,p);
    if(group==='difficulty')return value[0].toUpperCase()+value.slice(1);
    return label(value);
}
function renderWins(p){
    const panel=document.getElementById('wins');panel.hidden=!p.wins;
    if(!p.wins)return;
    const w=p.wins,o=w.overall,minutes=Math.round(w.try_seconds/60);
    const cards=document.getElementById('wins-cards');cards.replaceChildren();
    [['Win rate',pct(o.won,o.tries),count(o.won)+' wins in '+count(o.tries)+' tries'],
     ['Lost',count(o.lost),'Games played to a defeat'],
     ['Quit after '+minutes+'+ minutes',count(o.quit),pct(o.quit,o.tries)+' of tries'],
     ['Players who won',pct(o.players_won,o.players),count(o.players_won)+' of '+count(o.players)+' identified players with a try']].forEach(([title,value,note])=>{
        const card=element('article',undefined,'usage-card');card.append(element('h3',title),element('strong',value),element('p',note));cards.append(card);
    });
    document.querySelectorAll('[data-wins]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.wins===winsGroup)));
    const title=WINS_GROUPS[winsGroup];
    table('wins-table',[title,'Tries','Won','Lost','Quit after '+minutes+'+ min','Win rate','Left in first '+minutes+' min','Players who won'],
        (w[winsGroup]||[]).map(r=>[winsLabel(winsGroup,r.label,p),count(r.tries),count(r.won),count(r.lost),count(r.quit),pct(r.won,r.tries),count(r.quit_early),
            r.players?count(r.players_won)+' of '+count(r.players):'—']),title+' wins');
    const since=w.since?new Date(w.since).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium'}):null;
    document.getElementById('wins-note').textContent=(since?count(w.games)+' games from version '+w.min_version+' onward in this view, the first on '+since+'. ':'No games from version '+w.min_version+' onward in this view. ')
        +count(w.older_games)+' games from earlier versions are left out. '+count(o.no_end)+' counted games have no end report and '+count(o.undecided)+' finished without a human result; neither is a try.';
}
document.querySelectorAll('[data-wins]').forEach(button=>button.addEventListener('click',()=>{
    winsGroup=button.dataset.wins;if(usageReport)renderWins(usageReport.periods[usagePeriod]);}));
// The Dune City campaigns (DCITY_D, U, S and the original M missions): games, players and results per mission within this view.
function renderDuneCityCampaign(c) {
    const panel=document.getElementById('dunecity-campaign');panel.hidden=!c;
    if(!c)return;
    const body=document.getElementById('dc-body');body.hidden=!c.games;
    document.getElementById('dc-empty').hidden=!!c.games;
    if(!c.games)return;
    const cards=document.getElementById('dc-cards');cards.replaceChildren();
    [['Games',c.games,'Mission starts in this view'],
     ['Players',c.players.total,count(c.players.unidentified_sessions)+' games without an identified player'],
     ['Missions won',c.won,count(c.lost)+' lost · '+pct(c.won,c.games)+' of games won']].forEach(([title,n,note])=>{
        const card=element('article',undefined,'usage-card');card.append(element('h3',title),element('strong',count(n)),element('p',note));cards.append(card);
    });
    const hourly=usagePeriod==='day'&&Array.isArray(c.hourly);
    document.getElementById('dc-daily-heading').textContent=hourly?'Games per hour':'Games per day';
    document.getElementById('dc-players-heading').textContent=hourly?'Players per hour':'Players per day';
    areaChart('dc-daily-chart',hourly?c.hourly:c.daily,hourly?'hour':'day',false);
    areaChart('dc-players-chart',hourly&&Array.isArray(c.hourly_players)?c.hourly_players:c.daily_players,hourly?'hour':'day',true);
    table('dc-missions-table',['Mission','Starts','Players','Won','Lost','Early exit','No end report'],
        c.missions.map(m=>[missionLabel(m),count(m.starts),count(m.players),count(m.won),count(m.lost),count(m.exited),count(m.missing_end)]),'DuneCity Campaign missions');
    document.getElementById('dc-since').textContent='First DuneCity Campaign game in this view: '+new Date(c.since).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC.';
}
// A stale first answer is served at once while the server rebuilds; fetch again shortly for fresh data.
let staleRetry=false;
async function refreshUsage() {
    const status=document.getElementById('usage-status');
    try {
        const response=await fetch('/metaserver/usage.php',{cache:'no-store'});
        if(!response.ok)throw new Error('unavailable');
        const report=await response.json(); if(report.schema!==1||!report.periods)throw new Error('invalid');
        usageReport=report;renderUsage();
        const age=Date.now()-new Date(report.generated).getTime();
        if(age<=5*60*1000)staleRetry=false;
        const retrying=age>5*60*1000&&!staleRetry;   // the server rebuilds reports older than five minutes
        if(retrying){staleRetry=true;setTimeout(refreshUsage,15000);}
        const stale=!retrying&&age>15*60*1000;
        status.classList.toggle('stale',stale);
        status.textContent=(retrying?'Updating · showing statistics from ':(stale?'Update delayed · ':'Refreshes every five minutes · ')+'last updated ')+new Date(report.generated).toLocaleTimeString();
    } catch(error) {
        status.classList.add('stale');status.textContent=usageReport?'Update delayed. Showing the last available statistics.':'Statistics are temporarily unavailable. Please try again shortly.';
    }
}
document.querySelectorAll('[data-period]').forEach(button=>button.addEventListener('click',()=>{usagePeriod=button.dataset.period;renderUsage();}));
let lastChartWidth=0,resizeTimer;
window.addEventListener('resize',()=>{
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>{
        const panel=document.getElementById('activity');
        const nextWidth=panel?panel.clientWidth:0;
        if(usageReport&&Math.abs(nextWidth-lastChartWidth)>=4){
            lastChartWidth=nextWidth;
            renderUsage();
        }
    },150);
});
let historyPage=1,historyBusy=false;
const utc=value=>new Date(value).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC';
function playerText(player) {
    const notes=[player.kind==='ai'?'AI':player.kind==='unknown'?'controller unknown':null,player.house||null].filter(Boolean);
    return player.name+(notes.length?' ('+notes.join(', ')+')':'');
}
function renderHistory(data) {
    const rows=data.games.map(game=>[utc(game.started),game.map,game.players.map(playerText).join(', ')||'—',label(game.mod),game.version||'—']);
    const host=document.getElementById('history-table');host.replaceChildren();
    if(!rows.length) host.append(element('p',data.total?'No games on this page.':'No multiplayer games with two or more human players have been recorded yet.','usage-note'));
    else table(host,['Started (UTC)','Map','Players','Mod','Game version'],rows,'Recorded multiplayer games');
    document.getElementById('history-page-label').textContent='Page '+count(data.page)+' of '+count(data.pages)+' · '+count(data.total)+(data.total===1?' game':' games');
    document.getElementById('history-newer').disabled=data.page<=1;
    document.getElementById('history-older').disabled=data.page>=data.pages;
    const status=document.getElementById('history-status');
    status.classList.remove('stale');
    status.textContent=data.available===false?'Game history is not available on this server yet.':'Newest first · last updated '+new Date(data.generated).toLocaleTimeString();
}
async function loadHistory(page,corrected) {
    if(historyBusy)return;
    historyBusy=true;
    const status=document.getElementById('history-status');
    try {
        const response=await fetch('/metaserver/usage.php?history_page='+encodeURIComponent(page),{cache:'no-store'});
        if(!response.ok)throw new Error('unavailable');
        const data=await response.json();
        if(data.schema!==1||!Array.isArray(data.games))throw new Error('invalid');
        historyPage=data.page;renderHistory(data);
        // A page can fall out of range while the list grows or shrinks; retry the last page once.
        if(!data.games.length&&data.total&&data.page>data.pages&&!corrected){historyBusy=false;await loadHistory(data.pages,true);return;}
    } catch(error) {
        status.classList.add('stale');
        status.textContent='Game history is temporarily unavailable. Please try again shortly.';
    } finally { historyBusy=false; }
}
document.getElementById('history-newer').addEventListener('click',()=>loadHistory(Math.max(1,historyPage-1)));
document.getElementById('history-older').addEventListener('click',()=>loadHistory(historyPage+1));
refreshUsage();setInterval(refreshUsage,5*60*1000);
loadHistory(1);setInterval(()=>loadHistory(historyPage),5*60*1000);
