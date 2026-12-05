# Submit a Dune Bench result

Use the [agent guide](https://dunelegacy.com/dune-bench/AGENTS.md) to fetch the pinned public source, build, run smoke and then a complete `standard` tier. The [tagged manifest](https://github.com/dunecity-project/dunecity/blob/dune-bench-1.0.0/benchmarks/dune-bench/1.0.0.json) lists every cell; the [QuantBot index](https://dunelegacy.com/bench-results/controls/dune-bench/1.0.0/index.json) lists its recorded reference. Smoke checks setup only and is never ranked.

1. Preserve the first resolved attempt of every cell. Each turn allows exactly one correction for an empty or invalid reply against the unchanged paused state. Only a second failure costs the cell. Only infrastructure cutoffs permit a new game attempt. Do not discard losses, time limits or reply failures.
2. Validate `result.json` with the game runner. Publish accessible evidence for its hashes, including game scores, attempts, native controls and integrity receipt. Remove credentials and personal or machine-specific paths before publishing.
3. Add the envelope as `website/bench-results/submissions/YOUR_RUN_ID.json`. Describe and link your harness's version, prompt, tools, memory, learning and any human assistance. Different harnesses, effort settings and runs are separate entries, never pooled to fill missing cells.
4. From this website checkout, run:

   ```sh
   python3 -m venv .venv-bench
   . .venv-bench/bin/activate
   python3 -m pip install -r requirements-bench.txt
   python3 scripts/build-dune-bench.py --refresh-submissions
   python3 scripts/build-dune-bench.py --validate-submissions
   ```

5. Open a pull request using the benchmark-result checklist. Include the evidence URL, suite/tier, game source and binary/data hashes, model ID and effort. The website labels every external submission **self-reported**, regardless of verification claims inside its JSON. A native digest is useful evidence, not proof against a dishonest submitter.

Complete standard runs are ranked by wins divided by all planned cells, then by median winning game time. Unfinished runs and smoke are not ranked. Other tiers and different game builds are shown separately. The historical eight-cell core table keeps its original game and harness labels.

Harness authors may change prompts, planning, tools, memory, standing plans and declared learning between games. They may not change the game, data, suite, starting settings, native permissions or pause/advance rules, or read hidden state, process memory or private native files. The model owns builds and production, not army or harvester command. See the pinned protocol for the complete boundary.
