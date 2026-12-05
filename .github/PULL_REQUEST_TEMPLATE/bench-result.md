## Dune Bench result

- Suite version and tier:
- Game version and source SHA:
- Game binary/data hashes:
- Harness repository and version:
- Model ID and thinking effort:
- Result path under `website/bench-results/submissions/RUN_ID.json`:
- Public evidence URL (scores, all attempts, controls and integrity receipt):
- Prompt/tools/memory/playbook and configuration hash:
- Learning across games and game order:
- Any human assistance:

## Checklist

- [ ] Smoke passed and the submitted tier is identified correctly.
- [ ] The first resolved attempt counts; no losses, time limits or reply failures were discarded.
- [ ] Infrastructure retries preserve the original censored evidence.
- [ ] The game, data, suite, settings and native authority boundary are unchanged.
- [ ] No hidden state, process memory or private native evidence was exposed to the decision process.
- [ ] The envelope passes `python3 tools/dune-bench/run.py --validate-result RESULT.json` from the pinned game source.
- [ ] The website snapshot was refreshed with `python3 scripts/build-dune-bench.py --refresh-submissions`.
- [ ] Evidence is accessible and contains no credentials, personal data or machine-specific paths.
- [ ] I understand this submission is self-reported until independently re-run.
