(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const record = value => `${value.wins}/${value.games}`;
    const time = seconds => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
    const date = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
    const stamp = value => new Date(value).toLocaleString('en-GB', {timeZone: 'Australia/Melbourne', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false});
    async function render() {
        try {
            const response = await fetch('data/dune-bench.json', {cache: 'no-store'});
            if (!response.ok) throw new Error('Results unavailable');
            const data = await response.json();
            const ranked = data.models.filter(model => model.rank !== null);
            byId('bench-asof').textContent = `Results as of ${stamp(data.generated_at)} AEDT. More games running.`;
            byId('bench-standard-asof').textContent = `Historical core snapshot: ${stamp(data.standard_generated_at || data.generated_at)} AEDT. Other sections may have newer results.`;
            byId('bench-status').textContent = `${ranked.length} models have all balanced cells resolved. ${data.models.reduce((sum, model) => sum + model.games, 0)} counted completed model games, plus ${data.yardstick.games} QuantBot yardstick games. Results are provisional.`;
            byId('bench-thinking').textContent = 'Thinking levels stay in separate rows. Different efforts and harness revisions are not pooled.';
            const excluded = document.createElement('p');
            excluded.textContent = `${data.excluded.reply_failures} model reply failures cost their first-resolved matchup cell. ${data.excluded.interrupted} interrupted attempts (rate limits, budget, provider overload or harness faults) and ${data.excluded.unfinished} unfinished attempts do not resolve a cell. ${data.replays.length} later core-ladder replays are kept in the data as provenance only, not counted again. Short checks and games outside these sets are not included.`;
            byId('bench-exclusions').append(excluded);
            for (const model of [...data.models, data.yardstick]) {
                const item = document.createElement('li');
                item.textContent = `${model.name}: counted completed games, Harkonnen ${record(model.houses.harkonnen)}, Atreides ${record(model.houses.atreides)} wins. Starts: ${model.starts.normal} normal, ${model.starts.swapped} reversed. ${model.resolved_cells}/${model.planned_cells} cells resolved; ${model.cells_remaining} remaining. Reply failures: ${model.reply_failures}.${model.excluded ? ` Interrupted: ${model.excluded.interrupted}; unfinished: ${model.excluded.unfinished}.` : ''}`;
                byId('bench-coverage').append(item);
            }
            byId('bench-date-range').textContent = `Ranked games completed ${date(data.date_start)}${data.date_start === data.date_end ? '' : ` to ${date(data.date_end)}`} (AEDT). All figures come from the downloadable snapshot.`;
            if (data.harder_starts) {
                const harder = data.harder_starts;
                byId('bench-harder-status').textContent = `${harder.models.filter(model => model.cells_remaining).length} incomplete model sets. Each has ${harder.planned_cells} planned cells across ${harder.setups.length} starts, with a ${harder.limit_minutes}-minute game limit. Different harness revisions are not ranked against each other.`;
            }
            if (data.other_maps) byId('bench-maps-status').textContent = data.other_maps.models.map(model => `${model.name}, ${model.harness_revision}: ${model.wins}/${model.resolved_cells} wins / resolved cells, ${model.losses} battle losses, ${model.reply_failures} reply failures and ${model.cells_remaining}/${model.planned_cells} cells remaining.`).join(' ');
            if (data.replications.length) {
                const section = byId('bench-replications');
                const heading = document.createElement('h3');
                heading.textContent = 'Independent repeat checks';
                const intro = document.createElement('p');
                intro.textContent = 'Repeated matchups run separately on Linux. Shown here, not added to the ladder: repeated cells would upset its house balance.';
                section.append(heading, intro);
                for (const game of data.replications) {
                    const paragraph = document.createElement('p');
                    const model = data.models.find(model => model.model === game.model && model.effort === game.effort);
                    paragraph.textContent = `${model.name}, ${game.difficulty}, ${game.house}: ${game.outcome} at ${time(game.seconds)}; ${game.calls === null ? 'calls not recorded' : `${game.calls} calls`}${game.cost_usd === null ? '' : `; $${game.cost_usd.toFixed(3)}`}. n = 1 game.`;
                    section.append(paragraph);
                }
                section.hidden = false;
            }
            if (data.example) {
                const example = data.example;
                byId('bench-example-label').textContent = `${example.model}, ${example.difficulty}, ${time(example.seconds)} elapsed, ${time(example.time_left_seconds)} left. n = 1 turn.`;
                byId('bench-report').textContent = example.report;
                byId('bench-reply').textContent = example.reply;
                byId('bench-example-note').textContent = example.omitted;
                byId('bench-example').hidden = false;
            }
        } catch (error) {
            byId('bench-status').textContent = 'Result details could not be loaded. Use the JSON download.';
        }
    }
    render();
})();
