#!/usr/bin/env bash
set -euo pipefail

REPOSITORY_URL="https://github.com/VR48/dunelegacy.com.git"
REPOSITORY_ROOT="${REPOSITORY_ROOT:-/srv/dunelegacy-deploy/repo}"
WEB_ROOT="${WEB_ROOT:-/var/www/html}"
: "${DEPLOY_REVISION:?Set the exact full website source SHA; retries must reuse it}"
DEPLOY_CHANNEL="${DEPLOY_CHANNEL:-site}"
[[ "$DEPLOY_REVISION" =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected a full website SHA' >&2; exit 1; }
[[ "$DEPLOY_CHANNEL" = site || "$DEPLOY_CHANNEL" = staging || "$DEPLOY_CHANNEL" = preview ]] || { echo 'Expected site, staging or preview channel' >&2; exit 1; }
LAST_DEPLOYED="$HOME/dunelegacy-last-deployed-${DEPLOY_CHANNEL}"
STAGING_ROOT="$(mktemp -d)"
trap 'rm -rf "$STAGING_ROOT"' EXIT
# Serialize manual recovery with the workflow's deployment, not just GitHub runs.
exec 9> "$HOME/dunelegacy-deployment.lock"
flock -n 9 || { echo 'Another frozen website deployment owns the lane' >&2; exit 3; }
# Git runs without the lock. It may leave "git gc" in the background, also after archive and show, which fetch
# the files this partial clone lacks, and would hold the lock long after this deployment.
git() { command git "$@" 9>&-; }
if [[ ! -d "$REPOSITORY_ROOT/.git" ]]; then
    git clone --filter=blob:none "$REPOSITORY_URL" "$REPOSITORY_ROOT"
fi
git -C "$REPOSITORY_ROOT" remote set-url origin "$REPOSITORY_URL"
git -C "$REPOSITORY_ROOT" fetch --quiet --no-tags origin main "$DEPLOY_REVISION"
git -C "$REPOSITORY_ROOT" merge-base --is-ancestor "$DEPLOY_REVISION" origin/main || {
    echo 'Refusing website source outside trusted main history' >&2; exit 1;
}
if [[ -f "$LAST_DEPLOYED" ]]; then
    PREVIOUS="$(cat "$LAST_DEPLOYED")"
    if [[ "$PREVIOUS" != "$DEPLOY_REVISION" ]] && git -C "$REPOSITORY_ROOT" merge-base --is-ancestor "$DEPLOY_REVISION" "$PREVIOUS"; then
        echo "Refusing stale $DEPLOY_CHANNEL revision $DEPLOY_REVISION; $PREVIOUS is already deployed" >&2
        exit 1
    fi
fi
# The same immutable revision supplies source, validation, services and manifests.
# Never fetch origin/main again between compression, transfer and installation.
if [[ "$DEPLOY_CHANNEL" = staging ]]; then
    : "${STAGING_INPUT_ROOT:?Set the verified frozen staging artifact directory}"
    git -C "$REPOSITORY_ROOT" archive "$DEPLOY_REVISION" deploy website/.htaccess | tar -x -C "$STAGING_ROOT"
    mkdir -p "$STAGING_ROOT/website"
    python3 "$STAGING_ROOT/deploy/install-staging-artifact.py" prepare \
        --inputs "$STAGING_INPUT_ROOT" --repository "$STAGING_ROOT" \
        --website "$STAGING_ROOT/website" --website-revision "$DEPLOY_REVISION"
    python3 "$STAGING_ROOT/deploy/install-staging-artifact.py" install-service \
        --source "$STAGING_ROOT/p2p-staging" --repository "$STAGING_ROOT" --group www-data
    CHANNELS=(play-staging)
elif [[ "$DEPLOY_CHANNEL" = preview ]]; then
    PREVIEW_NAME="$(git -C "$REPOSITORY_ROOT" show "$DEPLOY_REVISION:deploy/release-preview.json" \
        | python3 -c 'import json,sys; print(json.load(sys.stdin)["path"])')"
    [[ "$PREVIEW_NAME" =~ ^play-test-[a-z0-9-]+$ ]] || { echo 'Invalid isolated preview path' >&2; exit 1; }
    git -C "$REPOSITORY_ROOT" archive "$DEPLOY_REVISION" deploy website/.htaccess \
        "website/$PREVIEW_NAME" p2p-preview | tar -x -C "$STAGING_ROOT"
    python3 "$STAGING_ROOT/deploy/install-release-preview.py" \
        --repository "$STAGING_ROOT" --website "$STAGING_ROOT/website" --validate-only
    python3 "$STAGING_ROOT/deploy/play_parts.py" "$STAGING_ROOT/website/$PREVIEW_NAME" --keep-parts
    if [[ -e "$WEB_ROOT/$PREVIEW_NAME" ]]; then
        diff -qr --exclude='*.part-*' "$STAGING_ROOT/website/$PREVIEW_NAME" "$WEB_ROOT/$PREVIEW_NAME" || {
            echo 'Refusing to overwrite an immutable browser preview' >&2; exit 1;
        }
    fi
    python3 "$STAGING_ROOT/deploy/install-release-preview.py" \
        --repository "$STAGING_ROOT" --website "$STAGING_ROOT/website" --group www-data
    CHANNELS=()
else
    git -C "$REPOSITORY_ROOT" archive "$DEPLOY_REVISION" website metaserver p2p-service deploy \
        | tar -x -C "$STAGING_ROOT"
    if [[ -f "$STAGING_ROOT/deploy/release-preview.json" ]]; then
        git -C "$REPOSITORY_ROOT" archive "$DEPLOY_REVISION" p2p-preview | tar -x -C "$STAGING_ROOT"
        python3 "$STAGING_ROOT/deploy/install-release-preview.py" \
            --repository "$STAGING_ROOT" --website "$STAGING_ROOT/website" --group www-data
    fi
    CHANNELS=(play)
fi
PUBLIC_ROOT="$STAGING_ROOT/website"
if [[ "$DEPLOY_CHANNEL" = site ]]; then
    python3 "$STAGING_ROOT/deploy/publish-browser.py" --repository "$STAGING_ROOT" --verify-delivery
    python3 - "$PUBLIC_ROOT/play/build.json" "$WEB_ROOT/play/build.json" <<'PY'
import json, pathlib, sys
desired = json.loads(pathlib.Path(sys.argv[1]).read_text())
live_path = pathlib.Path(sys.argv[2])
if live_path.exists():
    live = json.loads(live_path.read_text())
    if tuple(map(int, desired['version'].split('.'))) < tuple(map(int, live['version'].split('.'))):
        raise SystemExit('Frozen site recovery would downgrade the live stable browser')
    if desired['version'] == live['version'] and desired['sourceCommit'] != live['sourceCommit']:
        raise SystemExit('Stable browser source differs at the same published version; use a new release')
PY
fi
for CHANNEL in "${CHANNELS[@]}"; do
    if [[ "$CHANNEL" = play ]]; then
        python3 "$STAGING_ROOT/deploy/check-web-security.py" --play-root "$PUBLIC_ROOT/$CHANNEL"
    fi
    python3 "$STAGING_ROOT/deploy/play_parts.py" "$PUBLIC_ROOT/$CHANNEL"
    if [[ -n "${PLAY_TRANSFER_ROOT:-}" ]]; then
        TRANSFER_ARGS=()
        # Staging bytes are deliberately absent from Git; no raw-Git engine URL.
        if [[ "$CHANNEL" = play ]]; then TRANSFER_ARGS=(--revision "$DEPLOY_REVISION"); fi
        python3 "$STAGING_ROOT/deploy/install-play-transfer.py" \
            --source "$PLAY_TRANSFER_ROOT/$CHANNEL" --play "$PUBLIC_ROOT/$CHANNEL" "${TRANSFER_ARGS[@]}"
    fi
done
# Preserve independently published staging and every older immutable preview,
# including when a frozen site recovery predates their existence.
WEB_SYNC_ARGS=(-a --checksum --no-times --delete --exclude='.well-known/' --exclude='/play-staging/' --exclude='/play-test-*/')
if [[ "$DEPLOY_CHANNEL" = staging ]]; then
    install -d -m 0755 "$WEB_ROOT/play-staging"
    rsync "${WEB_SYNC_ARGS[@]}" "$PUBLIC_ROOT/play-staging/" "$WEB_ROOT/play-staging/"
    PERMISSION_ROOT="$WEB_ROOT/play-staging"
elif [[ "$DEPLOY_CHANNEL" = preview ]]; then
    # A preview must never synchronize the root, production services or /play-staging.
    if [[ ! -e "$WEB_ROOT/$PREVIEW_NAME" ]]; then
        install -d -m 0755 "$WEB_ROOT/$PREVIEW_NAME"
        rsync "${WEB_SYNC_ARGS[@]}" "$PUBLIC_ROOT/$PREVIEW_NAME/" "$WEB_ROOT/$PREVIEW_NAME/"
    fi
    PERMISSION_ROOT="$WEB_ROOT/$PREVIEW_NAME"
else
    python3 "$STAGING_ROOT/deploy/install-p2p-service.py" \
        --source "$STAGING_ROOT/p2p-service" --group www-data
    # Translated editions follow the English pages of this revision. A single failed edition must never
    # stop a release: without it, the pages from the last deploy stay up.
    for LANG_CODE in ru ko fr de es zh; do
        python3 "$STAGING_ROOT/deploy/build_languages.py" "$PUBLIC_ROOT" --lang "$LANG_CODE" || {
            echo "::warning::The $LANG_CODE pages were not rebuilt" >&2
            rm -rf "$PUBLIC_ROOT/$LANG_CODE"
            WEB_SYNC_ARGS+=(--exclude="/$LANG_CODE/")
        }
    done
    mv "$STAGING_ROOT/metaserver" "$PUBLIC_ROOT/metaserver"
    rsync "${WEB_SYNC_ARGS[@]}" "$PUBLIC_ROOT/" "$WEB_ROOT/"
    PERMISSION_ROOT="$WEB_ROOT"
    install -d -m 0755 "$HOME/bin"
    git -C "$REPOSITORY_ROOT" show "$DEPLOY_REVISION:deploy/query-analytics.py" > "$HOME/bin/metaserver-sqlite"
    if [[ -f "$STAGING_ROOT/deploy/release-preview.json" ]]; then
        PREVIEW_NAME="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["path"])' "$STAGING_ROOT/deploy/release-preview.json")"
        if [[ -e "$WEB_ROOT/$PREVIEW_NAME" ]]; then
            cmp "$PUBLIC_ROOT/$PREVIEW_NAME/build.json" "$WEB_ROOT/$PREVIEW_NAME/build.json" || {
                echo 'Refusing to overwrite an immutable browser preview' >&2; exit 1;
            }
        else
            install -d -m 0755 "$WEB_ROOT/$PREVIEW_NAME"
            rsync "${WEB_SYNC_ARGS[@]}" "$PUBLIC_ROOT/$PREVIEW_NAME/" "$WEB_ROOT/$PREVIEW_NAME/"
        fi
    fi
    chmod 0755 "$HOME/bin/metaserver-sqlite"
fi
find "$PERMISSION_ROOT" -type d -exec chmod 0755 {} +
find "$PERMISSION_ROOT" -type f -exec chmod 0644 {} +
if [[ "$DEPLOY_CHANNEL" = site ]]; then
    if command -v crontab >/dev/null 2>&1; then
        python3 - "$WEB_ROOT" <<'PY'
import subprocess, sys
web_root = sys.argv[1]
begin = "# BEGIN DUNECITY LEVEL9 LEADERBOARD"
end = "# END DUNECITY LEVEL9 LEADERBOARD"
job = (
    f"{begin}\n"
    f"15 0 * * * /usr/bin/python3 {web_root}/metaserver/level9_leaderboard.py "
    f"/var/www/data/games.sqlite --write-cache /var/www/data/level9-leaderboard-v1.json >/dev/null 2>&1\n"
    f"5 * * * * /usr/bin/python3 {web_root}/metaserver/dunecity_leaderboard.py "
    f"/var/www/data/games.sqlite --write-cache /var/www/data/dunecity-leaderboard-v1.json >/dev/null 2>&1\n"
    f"7 * * * * /usr/bin/python3 {web_root}/metaserver/razor_leaderboard.py "
    f"/var/www/data/games.sqlite --write-cache /var/www/data/razor-leaderboard-v1.json >/dev/null 2>&1\n"
    f"10 * * * * /usr/bin/python3 {web_root}/metaserver/popular_maps.py "
    f"/var/www/data/games.sqlite --write-cache /var/www/data/popular-maps-v1.json >/dev/null 2>&1\n"
    f"25 2 3 * * /usr/bin/python3 {web_root}/metaserver/update_geoip.py "
    f"/var/www/data/geoip-country.mmdb >/dev/null 2>&1\n"
    f"{end}\n"
)
current = subprocess.run(["crontab", "-l"], capture_output=True, text=True)
lines = current.stdout.splitlines() if current.returncode == 0 else []
kept, skip = [], False
for line in lines:
    if line.strip() == begin:
        skip = True
        continue
    if skip:
        if line.strip() == end:
            skip = False
        continue
    kept.append(line)
text = ("\n".join(kept).rstrip() + "\n\n" + job) if kept else job
subprocess.run(["crontab", "-"], input=text, text=True, check=True)
PY
    fi
    if [[ -f /var/www/data/games.sqlite ]]; then
        /usr/bin/python3 "$WEB_ROOT/metaserver/level9_leaderboard.py" \
            /var/www/data/games.sqlite --write-cache /var/www/data/level9-leaderboard-v1.json || true
        /usr/bin/python3 "$WEB_ROOT/metaserver/dunecity_leaderboard.py" \
            /var/www/data/games.sqlite --write-cache /var/www/data/dunecity-leaderboard-v1.json || true
        /usr/bin/python3 "$WEB_ROOT/metaserver/razor_leaderboard.py" \
            /var/www/data/games.sqlite --write-cache /var/www/data/razor-leaderboard-v1.json || true
        /usr/bin/python3 "$WEB_ROOT/metaserver/popular_maps.py" \
            /var/www/data/games.sqlite --write-cache /var/www/data/popular-maps-v1.json || true
    fi
    if [[ ! -f /var/www/data/geoip-country.mmdb ]]; then
        /usr/bin/python3 "$WEB_ROOT/metaserver/update_geoip.py" \
            /var/www/data/geoip-country.mmdb || true
    fi
fi
if [[ "$DEPLOY_CHANNEL" = staging ]]; then
    cp "$STAGING_INPUT_ROOT/staging-browser.json" "$HOME/dunelegacy-staging-publication.json"
fi
printf '%s\n' "$DEPLOY_REVISION" > "$LAST_DEPLOYED"
printf 'sourceCommit=%s\nchannel=%s\nrunId=%s\n' "$DEPLOY_REVISION" "$DEPLOY_CHANNEL" "${DEPLOY_RUN_ID:-manual}" \
    > "$HOME/dunelegacy-deployment-${DEPLOY_REVISION}.txt"
echo "Deployed frozen website $DEPLOY_REVISION ($DEPLOY_CHANNEL)"
