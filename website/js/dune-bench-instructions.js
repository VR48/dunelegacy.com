(() => {
    'use strict';
    const tag = 'dune-bench-1.0.0';
    const docs = `https://github.com/dunecity-project/dunecity/blob/${tag}/docs/dune-bench/`;
    const setup = `git clone --branch dune-bench-1.0.0 --single-branch \\
  https://github.com/dunecity-project/dunecity.git dune-bench-source
cd dune-bench-source
git rev-parse HEAD
python3 tools/dune-bench/prepare.py \\
  --root "$PWD" --build-dir "$PWD/../dune-bench-build" \\
  --runtime-dir "$PWD/../dune-bench-runtime" --jobs 4 \\
  > ../dune-bench-prepared.json
python3 tools/dune-bench/run.py --suite dune-bench --tier smoke \\
  --engine claude --model claude-haiku-5-5 --effort low --billing subscription \\
  --runtime "$PWD/../dune-bench-runtime" --results "$PWD/../dune-bench-smoke"
python3 tools/dune-bench/run.py \\
  --validate-result "$PWD/../dune-bench-smoke/result.json"`;
    const linux = `sudo apt-get update
sudo apt-get install -y git python3 cmake ninja-build ccache g++ pkg-config \\
  curl ca-certificates xz-utils libsdl2-dev libsdl2-mixer-dev libsdl2-ttf-dev \\
  libcurl4-openssl-dev zlib1g-dev libminiupnpc-dev`;
    const example = `import json
import sys

state = json.load(sys.stdin)
choice = next(
    ((builder, option) for builder in state['builders'] if builder['idle']
     for option in builder['options']
     if option['name'].lower().replace(' ', '') == 'windtrap'
     and option.get('sites') and not option['at_unit_cap']
     and option['cost'] <= state['economy']['credits']),
    None,
)
orders = []
if choice is not None:
    builder, option = choice
    orders.append({'op': 'plan', 'builder': builder['id'],
                   'item': option['item'], 'at': option['sites'][0]})
json.dump({'game_id': state['game_id'], 'turn_id': state['turn_id'],
           'orders': orders}, sys.stdout)`;
    const metadata = '{"name":"windtrap-example","version":"1.0.0","repository":"https://dunelegacy.com/dune-bench.html#harness-example","description":"Scripted Windtrap policy; no language model, external tools, persistent memory, playbook, cross-game learning or human assistance.","learns_across_games":false,"human_in_the_loop":false}';
    const custom = `python3 tools/dune-bench/run.py --tier smoke --engine command \\
  --model scripted-no-llm --effort auto --billing unreported \\
  --command 'python3 ../my-harness.py' --harness-file ../harness.json \\
  --runtime "$PWD/../dune-bench-runtime" --results "$PWD/../dune-bench-custom-smoke"`;

    function node(tagName, text, className) {
        const element = document.createElement(tagName);
        if (text) element.textContent = text;
        if (className) element.className = className;
        return element;
    }
    function code(text) { return node('pre', text, 'bench-code'); }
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
        const prerequisites = node('p', 'Python 3.9+, Node 20+ with npm, Git and a C++17 compiler. Game data is included.', 'bench-fine');
        const dependencies = node('p', null, 'bench-fine');
        dependencies.append('Install and authenticate Claude Code first, or use another documented adapter. Linux needs a current Node: ', link('checksum-pinned installation', docs + 'AGENTS.md'), '.');
        const afterSmoke = node('p', 'After smoke, use tier standard and a new results directory. Core and full are separate tiers. Repeat the same command and directory to resume; resolved cells are never replayed.', 'bench-fine');
        const yardstick = node('p', null, 'bench-fine');
        yardstick.append('The reference column uses ', link('fresh observer QuantBot controls', reference.index_url), '. The published 5/8 historical row is separate. The runner also records controls on your exact build.');
        root.append(details('Linux / macOS: build, run smoke and validate', [
            prerequisites,
            node('h4', 'macOS, Apple silicon'),
            code('brew install cmake ninja ccache node sdl2_mixer sdl2_ttf miniupnpc'),
            node('h4', 'Debian / Ubuntu'), code(linux),
            dependencies, code(setup), afterSmoke, yardstick
        ], open));

        const boundary = table(['Input on stdin', 'Output on stdout'], [[
            'Visible-state JSON: economy, owned producers, legal options and sites, enemies, receipts and decision_context.',
            'One JSON decision: copy game_id and integer turn_id; return orders. Diagnostics go to stderr.'
        ]], 'Build your own harness · QuantBot still commands armies and harvesters; the runner owns the clock.');
        const sample = details('Bring your own harness: working Windtrap example', [
            boundary,
            node('p', 'This is a scripted building policy, not a language model or a competitive player. Save my-harness.py outside the game checkout; it plans one affordable, offered Windtrap at an actual legal site.', 'bench-fine'),
            code(example),
            node('p', 'Save this harness.json beside it. Use your real repository, version and model identity for your own harness.', 'bench-fine'),
            code(metadata), code(custom),
            link('Full state, order and error protocol', docs + 'PROTOCOL.md')
        ], open);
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
    }
    function revealExample() {
        if (location.hash !== '#harness-example') return;
        const panel = document.getElementById('harness-example');
        panel.open = true;
        panel.scrollIntoView({block: 'start'});
    }
    async function initialise() {
        const response = await fetch('dune-bench/source.json', {cache: 'no-store'});
        if (!response.ok) throw new Error('Release pin unavailable');
        const pin = await response.json();
        for (const root of document.querySelectorAll('[data-bench-instructions]')) render(root, pin);
        window.addEventListener('hashchange', revealExample);
        revealExample();
    }
    initialise().catch(error => {
        for (const root of document.querySelectorAll('[data-bench-instructions]')) {
            const message = node('p', 'The running guide could not be loaded. ', 'bench-fine');
            message.append(link('Read the tagged guide', docs + 'AGENTS.md'));
            root.append(message);
        }
        console.error(error);
    });
})();
