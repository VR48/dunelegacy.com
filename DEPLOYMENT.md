# Dune Legacy Website & Metaserver - Complete Guide

Everything you need to deploy and maintain the website and metaserver.

---

## 🚀 Quick Deploy (10 Minutes)

```bash
# 1. Create metaserver droplet
cd deploy && ./create-droplet.sh

# 2. Enable auto-deploy
./setup-github-actions.sh

# 3. Update DNS in GoDaddy with the droplet IP
# (Wait 10-15 minutes for DNS)

# 4. Enable SSL (REQUIRED for game!)
./setup-ssl.sh
```

**Done!** Website and metaserver auto-deploy on `git push`.

---

## What This Repo Is

- **Website:** Static HTML at https://dunelegacy.com
- **Metaserver:** PHP API at https://dunelegacy.com/metaserver/metaserver.php
- **Hosting:** Single DigitalOcean Droplet serves both
- **Auto-deploy:** Deploys automatically on `git push origin main`

**Cost:** $6/month total

---

## Architecture

```
Single Droplet ($6/month)
Ubuntu 24.04 + Apache + PHP
Auto-deploys via GitHub Actions (~20 sec)
         ↓
    dunelegacy.com
         ├── / → Static website
         └── /metaserver/ → PHP API
```

**How auto-deploy works:**
1. You push to `main` branch
2. GitHub Actions validates the browser policy and artifact hashes
3. SSH authenticates the droplet against a pinned host key
4. A restricted account stages both `website/` and `metaserver/`
5. The staged release is synchronized into the web root

**Directory structure on droplet:**
- `/var/www/html/` → Published files only; never a Git checkout
- `/srv/dunelegacy-deploy/repo/` → Restricted deployment checkout
- `/var/www/html/metaserver/` → Metaserver PHP files
- `/var/www/data/` → Persistent game statistics (NOT in git)

---

In-game anonymous GitHub issue submission is documented in [game feedback](docs/game-feedback.md), including the repo-scoped token and deployment secret.

## One stable release, one website deployment

The game's browser publisher now owns the whole stable website update. The
desktop release job does not push a separate version bump. Release notes
committed with the exact game source supply the reviewed player-facing prose.

The publisher prepares and hashes both download pages and the changelog before
testing. It then commits an isolated `play-test-<version>-<source>` preview.
That push selects the `preview` deployment channel: only that preview and its
private signaling service change. Stable `/play`, production services, website
copy and `/play-staging` stay untouched.

Two fresh Chromium contexts run the official browser package through the real
UI. They create a private skirmish, join by invitation and exchange matching game
state digests over non-relay WebRTC. The guest's preview signaling is blocked
briefly; gameplay must continue, signaling must recover and both clients must
leave normally. This is browser/browser coverage, not stock-native coverage.
No person has to launch, observe or approve the game.

Only a passing receipt allows the single stable website commit. It includes the
prepared pages, exact browser runtime, matching signaling snapshot,
`deploy/stable-browser.json` and `deploy/stable-gameplay.json`. The receipt binds
the release source, archive hashes, original producing run and attempt, preview
commit and runtime hashes. A failed or mismatched gate leaves stable unchanged.
Racing website pushes are rejected, not rebased into the frozen deployment.
Normal later editorial changes remain possible without relabelling the receipt.

### Reuse the producer's Brotli files

New `DuneCity-browser.tar.gz` archives contain `browser-precompressed.json` and
six `.br` files: `dunecity.data`, `dunecity.wasm`, `dunecity.js`, `p2p-direct.js`,
`shell.js` and `shell.css`. The manifest uses schema 1, recipe
`brotli-q11-v1`, the full `sourceCommit` and a `files` map. Every entry has
`sourceSha256` and `encodedSha256`.

The deployment downloads the exact frozen release archive. Sites predating the
stable delivery receipt select it using their checked-in browser version and
the release's matching publication inputs. It checks the archive hash and matches
the producer's source hashes to `build.json` and encoded hashes to the `.br` bytes.
Restored transfer caches receive the same hash checks. There is no decompression
or local compression fallback: missing, partial, corrupt or foreign-source
encodings fail closed. Staging uses its verified archive and separate cache.

The browser runtime remains unchanged in Git; compressed files stay in release
archives and deployment caches. Existing no-downgrade guards, pinned recovery,
immutable previews and independent live manifest/hash checks still apply.

Install the website helpers and workflows before enabling the game's updated
browser publisher. The first real producer, preview, gameplay receipt and
stable deployment remain the rollout proof. Do not create or retag a release to
manufacture that proof.

## Immutable staging browser recovery

The game browser publisher writes only `deploy/staging-browser.json` to this
repository. Its push selects the isolated `staging` channel, freezes
`websiteCodeCommit`, and downloads the exact published browser and signaling
archives into temporary storage. It never replaces stable `/play` or commits
runtime archives into Git.

`publication-inputs.json` keeps the original package `runAttempt`, even when
publication alone is retried. `deploy/install-staging-artifact.py` requires all
seven package input jobs to succeed at that frozen attempt, independently of
the successful integration qualification. A failed `dev-release` may be recovered
only by a later completed successful attempt of the same producer run, source,
workflow, event and branch, with a successful `dev-release`. Absent input jobs on
that retry inherit the frozen successes; explicit failed/skipped retry inputs,
missing/duplicate frozen inputs, or changed producer identity are rejected.
Manifest/archive hashes, source identity and frozen website-code checks still
apply. Never rewrite a published manifest to name the retry attempt.

Preparation supports both the CI's separate output tree and the remote
`deploy-release.sh` layout: `--repository "$STAGING_ROOT" --website
"$STAGING_ROOT/website"`. In the latter, the frozen archive already supplies the
root `.htaccess`; preparation retains it without copying it onto itself.
Canonical website bases determine this in-place case, and direct policy-file
symlinks remain rejected.
The prepare CLI writes only its structured result to stdout (the CI saves this as
`staging-preparation.json`); security-validator diagnostics go to stderr.

Deploy a corrected website validator before requesting recovery, so the browser
request freezes the corrected website code. Then use the existing game workflow:

```sh
gh workflow run web.yml --repo dunecity-project/dunecity --ref main -f tag="$STAGING_TAG"
```

`STAGING_TAG` must name the already-published immutable snapshot. Follow both
the browser publisher and this repository's **Deploy to Droplet** staging run;
publication success alone does not prove deployment. The live
`/play-staging/build.json`, advertised hashes and actual browser menu must agree.
The game `latest-dev` known-good retention marker advances only after actual
qualification; a missing marker holds pruning, not browser delivery. Do not
replace its legacy assets or move stable tags as a recovery step.

Code-only recovery still needs a new metadata request after the corrected website
code is published: each request freezes `websiteCodeCommit`. For example, request
`e569f2bc956435185965a1a68e6dd6eec54c8c87` pins the failing
`5354f825d2bc61bf3a44f694385946edf940c6bc` helper; an unchanged deployment rerun
will execute that same code. Select the current qualified immutable staging tag
(never regress a newer delivered source), and let `web.yml` freeze a new request
using the same published archive bytes with corrected website code. Do not edit
the old request or replace its manifest/assets.


## Refresh Dune Bench

Players' runs need no refresh: the game posts them to `/metaserver/dune-bench.php`, which
checks and counts them and lists them under **Player runs** on `/dune-bench.html`. They are
kept in `dune-bench/` in the metaserver's data folder. To take one down, delete its entry
from `runs.json` there.

The other score tables at `/dune-bench.html` and the method at `/dune-bench-method.html` read
one checked-in snapshot: `website/data/dune-bench.json`. `/dune-bench-run.html`, the page for
players, is written by hand. Refreshing the snapshot never calls a model or runs a game.

The score and method pages contain their tables in the served HTML. `python3 scripts/build-dune-bench.py --refresh-metadata` regenerates
that content from the snapshot without running games. `--validate-submissions`
also rejects stale static pages. JavaScript only enhances leaderboard sorting
and the setup selector; it is not needed to read the benchmark.

To refresh version and reference labels without changing scores or rereading results:
`python3 scripts/build-dune-bench.py --refresh-metadata`.

```sh
python3 -m venv .venv-bench
. .venv-bench/bin/activate
python3 -m pip install -r requirements-bench.txt
python3 scripts/build-dune-bench.py --refresh-submissions
python3 scripts/build-dune-bench.py --validate-submissions
python3 -m unittest discover -s scripts/tests -p 'test_dune_bench*.py'
node --check website/js/dune-bench.js
python3 deploy/check-web-security.py
python3 deploy/test-web-sync.py
python3 -m http.server 8765 --directory website
```

Our own runs live at `website/bench-results/submissions/RUN_ID.json`. The vendored
Draft 2020-12 schema and semantic checks reject invalid envelopes, duplicate
cells, inconsistent summaries, resolved-cell replays and mismatched manifests.
Every external submission is labelled self-reported, regardless of its own
verification claims. Each run keeps its harness/version, model, effort and
configuration; runs are never pooled to fill gaps. Different tiers and game
source/binary/data identities stay separate. Complete standard runs are the
default ranking; the historical core remains available in the table selector.

The source pin is `/dune-bench/source.json`. To update it from a public source
commit, use the source repository, not a dirty working-tree copy:

```sh
python3 scripts/build-dune-bench.py \
  --import-suite "$DUNECITY_SOURCE" --suite-sha "$PUBLIC_SOURCE_SHA"
python3 scripts/build-dune-bench.py --refresh-submissions
python3 scripts/build-dune-bench.py --validate-submissions
```

Import a new suite version before the game release that ships it, or its players' runs are refused.

The suite importer reads immutable Git blobs for the manifest, schemas and
`docs/dune-bench/AGENTS.md`. The public agent guide stays byte-for-byte identical.
Full records live only in this website repository, under `website/bench-results/`.
Import a reviewed artifact with:

```sh
python3 scripts/build-dune-bench.py --import-results "$RESULTS_ARTIFACT" \
  --results-inventory "$RESULTS_INVENTORY" \
  --results-inventory-sha256 "$APPROVED_INVENTORY_SHA256"
```

Only the artifact's `bench-results/` subtree goes beneath `website/`; its inventory
stays outside the public payload at `bench-results/inventory-final.json`. The importer
checks every file hash, compact control link and typed historical evidence reference
before writing. This import is not publication. The source pin binds the imported
inventory and control index. Do not publish a pin until its full source SHA is publicly
downloadable and the suite admission checks have passed. Converted historical
core exports must agree with the existing published statistics; discrepancies
fail the build rather than silently changing a row.

Local experiment receipts can still refresh the research sections:

```sh
python3 scripts/build-dune-bench.py --preserve-standard \
  --results "$SKIRMISH_RESULTS" --aws-results "$AWS_RESULTS"
```

`SKIRMISH_RESULTS` contains `claude-ladders`, `minimax`, `ladder-balanced`,
`uncapped` and matched controls. Optional `AWS_RESULTS` adds primary attempts
and separate repeat checks. The historical core has eight balanced Hard/Brutal
cells. Each public tier uses its manifest's planned cell count. Only a complete
tier is ranked, by wins/all planned cells, then median winning game time.
Unfinished ladders appear separately. Calls/game and cost/game are medians of
counted completed battles; subscription fees are not imputed API charges.

Each turn allows exactly one correction for any reply failure, including an
empty completion or an invalid decision, against the unchanged paused state.
A second failure costs the cell without a native battle win. Infrastructure
cutoffs allow a later attempt. Receipt ordering uses controller start times,
then score-file timestamps. Later resolved-cell replays remain provenance only.

The legacy flag `--preserve-standard` preserves historical core scores and
evidence while refreshing research sections. `--preserve-existing` adds model
rows without changing existing evidence or the harder-start snapshot, then
recomputes core ranks. Add `--harder-model MODEL_ID` to either flag for a
model-specific harder-start refresh that preserves the other cohorts and maps.
Accidental duplicates in `throughput-v2/ranking-eligibility.json` remain
non-ranking provenance.

Use `--preserve-existing --refresh-row MODEL EFFORT` to update an existing
core row without rereading other rows into its statistics. It can be repeated.
New model/effort rows are still discovered automatically. Analyst-brief
knowledge treatments are not eligible for these historical core rankings.

The harder-starts table uses four setups from `anti-rush/manifest.json`, with
eight balanced cells per setup and a 45-minute limit. Revision receipts under
`throughput-v2/mini` and the AWS root identify cadence-v2 attempts. Those replace,
not mix with, older attempts for the same model and effort. Sonnet's older
harness is labelled separately; different harness revisions are not ranked.
Every completed model game must match a control's map, house, seed, start,
difficulty, rules and time limit. Missing or conflicting controls stop the build.
Platform build hashes may differ.

The other-maps table uses `map-sweep/manifest.json` and its native controls.
Each model and harness revision stays separate. Records are wins/resolved cells,
with reply failures included and infrastructure cutoffs pending. Fixed-house
maps have four planned cells; the other maps have eight. All rows are unranked.
`withdrawn-setups.json` is authoritative for invalid setups. Withdrawn model
and control records remain under `invalid_setups`, marked `INVALID_SETUP`,
outside wins, losses, resolved counts and planned denominators.

Check `/dune-bench.html` at desktop and phone widths. Commit the refreshed JSON
and open a PR against `main`. Merging it triggers **Deploy to Droplet**, which
publishes through the restricted deployment account. Do not copy a checkout into
the live web root. For an authorised exact-SHA recovery:

```sh
gh workflow run deploy-metaserver-droplet.yml --repo VR48/dunelegacy.com \
  --ref main -f source_sha="$FULL_WEBSITE_SHA" -f channel=site
```

After deployment, check the live page and its data download. To undo, revert the
website change in a new PR and merge that revert. The same CI deployment
publishes the undo. There is no instant release-pointer rollback. Persistent
metaserver data and game binaries are not changed by Dune Bench.

## Prerequisites

```bash
brew install doctl gh
doctl auth init
gh auth login
```

---

## Detailed Setup

### Step 1: Create Droplet (3 min)

```bash
cd deploy
./create-droplet.sh
```

**What it does:**
- Creates Ubuntu 24.04 VM
- Installs Apache + PHP
- Clones repo directly to `/var/www/html` (as a git repo for auto-deploy)
- Creates persistent data directory

**Save the IP address it gives you!**

### Step 2: Enable Auto-Deploy (2 min)

```bash
./setup-github-actions.sh
```

**Prompts:**
- Droplet IP (from step 1)
- SSH key (press 1 for default)

**What it does:**
- Pins the confirmed SSH host key in GitHub
- Adds the deployment key and droplet address as repository secrets
- Enables the one-time root-to-restricted-account migration

### Step 3: Enable Auto-Deploy (2 min)

```bash
./setup-github-actions.sh
```

**It will ask for:**
- Droplet IP (from step 2)
- SSH key (press 1 for default)

**This sets up:** Automatic deployment on every `git push`

---

### Step 4: Configure DNS (5 min wait)

**GoDaddy:**
1. Go to https://dcc.godaddy.com/domains
2. `dunelegacy.com` → DNS
3. Update/Add A records:
   ```
   Type: A
   Name: @
   Value: <YOUR_DROPLET_IP>
   TTL: 600
   
   Type: A
   Name: www
   Value: <YOUR_DROPLET_IP>
   TTL: 600
   ```

**This points BOTH dunelegacy.com and www.dunelegacy.com to your droplet.**

Wait 5-15 minutes for DNS propagation.

---

## Daily Usage

**Update website or metaserver:**
```bash
# Edit files
vim metaserver/metaserver.php

# Deploy
git commit -am "Update"
git push origin main

# ✅ Auto-deploys!
```

**Monitor deployments:**
- Website: https://cloud.digitalocean.com/apps
- Metaserver: https://github.com/svan058/dunelegacy.com/actions

---

## Data Persistence

**IMPORTANT:** Droplet has persistent data!

```
/var/www/html/              ← Code (updated by git pull) ✅ Safe to update
  ├── index.html            ← Website
  ├── *.css, *.js           ← Website assets
  └── metaserver/           ← Metaserver PHP files
      ├── metaserver.php
      ├── index.php
      └── download.php

/var/www/data/              ← Data (NEVER touched) ⚠️ PERSISTENT
  ├── servers.dat           ← Active game servers
  └── stats.json            ← Game statistics
```

**Deployments only update code, data stays forever.**

---

## Donations and sponsored features

`website/support.html` (script `website/js/support.js`) talks to
`metaserver/donations.php`. Payments are verified automatically; nothing waits
for manual approval.

- **Tiers:** supporter Bronze/Silver/Gold $20/$50/$100 per year (alias listed for
  365 days), sponsored feature Small/Medium/Large $20/$50/$100. Amounts live in
  `DONATION_TIERS` in `metaserver/donations_service.php`.
- **Crypto:** the donor pastes a transaction hash. The server reads it from a public
  RPC (Ethereum: ETH/USDC/USDT, 6 confirmations; Base: ETH/USDC, 10 confirmations),
  sums transfers to `ggtothemax.eth` (`0x03b4…3114`), values ETH at that day's
  Coinbase price and accepts 97% of the tier. Transactions before 2026-11-13 and
  reused hashes are refused.
- **PayPal:** PayPal Payments Standard to the account holding
  `donations@dunelegacy.com` (Stefan's personal account; the address forwards via
  Forward Email DNS). `paypal-start` records the choice and returns a PayPal URL with
  the fixed amount and the donation id in `custom`. PayPal posts an IPN to
  `donations.php?action=paypal-ipn`; the server re-validates it with PayPal
  (`cmd=_notify-validate`), then requires `business`/`receiver_email` to be that
  address, USD, and at least the tier amount. Refunds and reversals take the entry
  off the wall. No API credentials are needed. Unpaid choices are deleted after two days.
- **Features:** each paid feature opens one issue in `dunecity-project/dunecity` with
  labels `enhancement`, `sponsored-feature`, `size: <tier>`, using the feedback token
  (`/var/www/data/feedback_github_token.txt`). If GitHub is down the payment is kept
  and the issue is created on a later page load.
- **Data:** `/var/www/data/donations.sqlite`. No payer email, name or wallet address
  is stored. To remove an alias from the public page without losing the record:

```bash
ssh dunelegacy-deploy@<droplet> python3 - <<'PY'
import sqlite3
db = sqlite3.connect('/var/www/data/donations.sqlite')
db.execute("UPDATE donations SET hidden=1 WHERE alias=?", ('Alias to hide',))
db.commit()
PY
```

---

## Troubleshooting

### Website or Metaserver not responding

```bash
# Test website
curl https://dunelegacy.com

# Test metaserver
curl https://dunelegacy.com/metaserver/metaserver.php?action=list

# Inspect the deployment checkout
ssh dunelegacy-deploy@<DROPLET_IP>
git -C /srv/dunelegacy-deploy/repo status

# Apache service and logs still require an administrator or provider console
systemctl status apache2
tail -f /var/log/apache2/dunelegacy-error.log
```

### Auto-deploy failing

```bash
# Check GitHub Actions
gh run list

# Re-run setup
cd deploy && ./setup-github-actions.sh
```

### Deployment checkout failing on droplet

The published web root intentionally has no `.git` directory. Inspect the
restricted deployment checkout instead:

```bash
ssh dunelegacy-deploy@<DROPLET_IP>
git -C /srv/dunelegacy-deploy/repo status
git -C /srv/dunelegacy-deploy/repo fetch origin main
```

### DNS not resolving

```bash
dig metaserver.dunelegacy.com
# Wait 15 minutes for propagation
```

### Data not persisting

```bash
ssh root@<DROPLET_IP>
ls -la /var/www/data/
chown -R www-data:www-data /var/www/data
```

---

## File Structure

```
dunelegacy.com/
├── website/          # Static site files
├── metaserver/       # PHP metaserver
│   ├── metaserver.php   # Main API
│   ├── index.php        # Status page
│   └── download.php     # Downloads
├── deploy/           # Deployment scripts
│   ├── create-droplet.sh
│   └── setup-github-actions.sh
└── .github/workflows/   # Auto-deploy configs
```

---

## Advanced

### Finish Apache version suppression

The restricted deployment account cannot edit global Apache configuration.
After migrating an existing server, run this once from the DigitalOcean root
console, then confirm that `curl -I` reports `Server: Apache` without a version:

```bash
sed -i 's/^ServerTokens .*/ServerTokens Prod/' /etc/apache2/conf-available/security.conf
sed -i 's/^ServerSignature .*/ServerSignature Off/' /etc/apache2/conf-available/security.conf
apache2ctl configtest && systemctl reload apache2
curl -I https://dunelegacy.com/play/
```

### SSL Certificate Renewal

SSL certificates auto-renew via certbot. Check status:

```bash
ssh root@<DROPLET_IP>
systemctl status certbot.timer
certbot certificates
```

### Enable Backups

```bash
doctl compute droplet-action enable-backups <DROPLET_ID>
# +$1.20/month for weekly snapshots
```

### Manual Deploy

```bash
# Both website and metaserver
ssh dunelegacy-deploy@<DROPLET_IP> "bash /home/dunelegacy-deploy/deploy-release.sh"
```

---

## Safety Rules

✅ **Safe:** Update code via git push (data preserved)  
✅ **Safe:** Restart Apache (data preserved)  
✅ **Safe:** Reboot droplet (data preserved)  
❌ **NEVER:** Delete `/var/www/data/` (loses all game statistics!)  
❌ **NEVER:** Delete the droplet (loses everything!)  
❌ **NEVER:** Run `create-droplet.sh` twice (creates duplicate)

---

## Disaster Recovery

### Droplet failure

```bash
# Create new droplet
cd deploy && ./create-droplet.sh

# Update DNS to new IP
# Update GitHub secret
gh secret set METASERVER_DROPLET_IP --body "<NEW_IP>"

# Data lost unless you had backups enabled
```

**Recommendation:** Enable backups for $1.20/month

---

## Cost Breakdown

- Droplet (website + metaserver): $6/month
- Backups (optional): $1.20/month
- **Total: $6-7/month**

**Savings:** No App Platform cost! ✅

---

## Support

**Quick checks:**
```bash
curl -I https://dunelegacy.com
curl "https://dunelegacy.com/metaserver/metaserver.php?action=list"
gh run list
doctl compute droplet list
```

**View logs and stats:**
```bash
# SSH into droplet
ssh root@192.81.217.88

# View error logs
tail -50 /var/log/apache2/dunelegacy-error.log

# View access logs
tail -50 /var/log/apache2/dunelegacy-access.log

# View game statistics
cat /var/www/data/stats.json

# View active servers
ls -la /var/www/data/
```

**From your Mac (remote):**
```bash
ssh root@192.81.217.88 "cat /var/www/data/stats.json"
ssh root@192.81.217.88 "tail -20 /var/log/apache2/dunelegacy-error.log"
```

---

**Last Updated:** 2025-11-22

