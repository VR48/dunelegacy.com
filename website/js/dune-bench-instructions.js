(() => {
    'use strict';
    const tag = 'dune-bench-1.0.0';
    const docs = `https://github.com/dunecity-project/dunecity/blob/${tag}/docs/dune-bench/`;

    function node(tagName, text, className) {
        const element = document.createElement(tagName);
        if (text) element.textContent = text;
        if (className) element.className = className;
        return element;
    }
    const numbers = new Intl.NumberFormat('en-GB', {maximumFractionDigits: 1});
    function duration(seconds) {
        let amount = seconds, unit = 'second';
        if (seconds >= 3600) {
            amount = Math.round(seconds / 360) / 10; unit = 'hour';
        } else if (seconds >= 60) {
            amount = Math.round(seconds / 60); unit = 'minute';
        }
        return `${numbers.format(amount)} ${unit}${amount === 1 ? '' : 's'}`;
    }
    function link(label, path) {
        const element = node('a', label);
        element.href = path;
        return element;
    }
    function table(headers, rows, caption) {
        const wrap = node('div', null, 'bench-table-wrap');
        wrap.tabIndex = 0;
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-label', caption);
        const element = node('table', null, 'bench-table');
        element.append(node('caption', caption, 'bench-sr'));
        const head = node('tr');
        for (const text of headers) {
            const cell = node('th', text);
            cell.scope = 'col';
            head.append(cell);
        }
        const thead = node('thead'); thead.append(head); element.append(thead);
        const body = node('tbody');
        for (const values of rows) {
            const row = node('tr');
            values.forEach((value, index) => {
                const cell = node(index ? 'td' : 'th', value);
                if (!index) cell.scope = 'row';
                row.append(cell);
            });
            body.append(row);
        }
        element.append(body); wrap.append(element);
        const group = node('div');
        group.append(node('p', caption, 'bench-fine'), wrap);
        return group;
    }
    function details(title, children, open) {
        const element = node('details', null, 'bench-details');
        element.open = open;
        element.append(node('summary', title), ...children);
        return element;
    }
    function render(root, pin) {
        const reference = pin.quantbot;
        const open = root.dataset.benchInstructions === 'full';
        const scores = tier => {
            const result = reference.tiers[tier];
            return `${result.wins}/${result.total}${result.time_limits ? `; ${result.time_limits} time limits` : ''}`;
        };
        const rows = Object.entries(pin.tiers).map(([tier, settings]) => {
            const [minimum, maximum] = settings.estimated_calls;
            const costs = settings.estimated_m4_cost_usd;
            return [tier, String(settings.cell_count), scores(tier),
                `${numbers.format(minimum)} to ${numbers.format(maximum)}`,
                `${duration(minimum * 5)} to ${duration(maximum * 5)}`,
                `$${costs[0]} to $${costs[1]}`];
        });
        root.append(table(['Tier', 'Games', 'QuantBot reference', 'Decision calls, estimate', 'Model-wait time, estimate', 'M4 cost/tier, estimate (USD)'], rows,
            `Suite ${pin.suite_version} · ${tag} · standard is the default ranked tier; smoke is not ranked.`));
        root.append(node('p', 'Verified from clean clones: macOS build, 10 controls and model run; Linux build and 10 controls.', 'bench-fine'));
        root.append(node('p', 'Planning estimates use historical M4 ranges and assume five seconds per decision, not measured wall times, provider quotes or spending caps. Add simulation, startup and build time; larger models can cost more.', 'bench-fine'));
        if (root.dataset.benchInstructions === 'tiers') return;
        const setupLink = node('p', null, 'bench-fine');
        setupLink.append(link('Set up your own harness', 'dune-bench-harness.html'),
            '. Start with a working script, without an AI account or API key. Includes downloads, installation, the connection to the game and troubleshooting.');
        const sample = details('Set up your own harness', [setupLink], open);
        sample.id = 'harness-example';
        root.append(sample);
        const submission = node('p', null, 'bench-fine');
        submission.append('Validate result.json, preserve its hashed evidence and ', link('open a result PR', 'https://github.com/VR48/dunelegacy.com/compare?template=bench-result.md'), ' adding website/bench-results/submissions/RUN_ID.json. Include model/effort, harness version/configuration, game source SHA and evidence URL. ', link('Submission rules', docs + 'SUBMITTING.md'), '.');
        root.append(details('Valid runs, submissions and versions', [table(['Rule', 'Requirement'], [
            ['Model identity', 'Name the model actually called. Do not label scripted policies as an AI model.'],
            ['Provider errors', 'Void infrastructure attempts, not losses. Keep evidence; stop on HTTP 402, restore balance and resume the same directory.'],
            ['Reply errors', 'Exactly one correction; a second reply failure costs the cell. First resolved attempt counts.'],
            ['Human help and learning', 'Declare assistance, prompts, tools, memory, playbooks, learning and game order. External submissions are self-reported.'],
            ['Game boundary', 'Do not change game/data/cells, native permissions or pause rules. Do not read hidden state, private logs or native pipes.'],
            ['Suite version', 'Major: protocol/scoring/authority. Minor: cells or settings. Patch: compatible fixes or clarification. Keep tier, build, route and harness labels separate.']
        ], 'Suite 1.0.0 · vanilla, fog off, real observer route. Historical human-seat rows remain pre-release.'), submission, link('Suite settings, map caveats and version history', docs + 'SUITE.md')], open));
        root.lastElementChild.id = 'submission-rules';
    }
    function revealExample() {
        if (location.hash !== '#harness-example') return;
        const panel = document.getElementById('harness-example');
        panel.open = true;
        panel.scrollIntoView({block: 'start'});
    }
    async function renderCoreBudgets() {
        const roots = document.querySelectorAll('[data-bench-core-budgets]');
        if (!roots.length) return;
        const response = await fetch('data/dune-bench.json', {cache: 'no-store'});
        if (!response.ok) throw new Error('Recorded run budgets unavailable');
        const data = await response.json();
        const examples = data.models
            .filter(row => row.tier === 'core' && row.model === 'MiniMax-M4' && row.run_before_release
                && row.resolved_cells === row.planned_cells)
            .sort((left, right) => (left.effort === 'low' ? -1 : 1) - (right.effort === 'low' ? -1 : 1));
        for (const root of roots) {
            const rows = examples.map(row => {
                const wall = row.budget.wall_seconds;
                const timing = wall.total === null ? `Not fully recorded (n=${wall.n})`
                    : `${duration(wall.total)} summed; ${Math.round(wall.minimum / 60)} to ${Math.round(wall.maximum / 60)} min/cell (n=${wall.n})`;
                return [row.name, row.effort, `${row.resolved_cells}/${row.planned_cells}`,
                    numbers.format(row.budget.model_calls),
                    row.budget.cost_usd === null ? 'Unknown' : `$${row.budget.cost_usd.toFixed(2)}`, timing];
            });
            root.append(table(['Model', 'Thinking', 'Resolved cells', 'Total calls', 'Total cost (USD)', 'Recorded cell wall time'], rows,
                'Observed pre-release core runs, not current price quotes: one complete eight-cell ladder per row.'));
        }
    }
    async function initialise() {
        const response = await fetch('dune-bench/source.json', {cache: 'no-store'});
        if (!response.ok) throw new Error('Release pin unavailable');
        const pin = await response.json();
        for (const root of document.querySelectorAll('[data-bench-instructions]')) render(root, pin);
        await renderCoreBudgets();
        window.addEventListener('hashchange', revealExample);
        revealExample();
    }
    initialise().catch(error => {
        for (const root of document.querySelectorAll('[data-bench-instructions], [data-bench-core-budgets]')) {
            const message = node('p', 'The running guide could not be loaded. ', 'bench-fine');
            message.append(link('Read the tagged guide', docs + 'AGENTS.md'));
            root.append(message);
        }
        console.error(error);
    });
})();
