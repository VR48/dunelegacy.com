#!/usr/bin/env python3
"""Prepare once, qualify an isolated preview, then stage one frozen stable site commit."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
import time
import urllib.error
import urllib.request

from play_parts import artifact_sha256, join

ROOT = Path(__file__).resolve().parents[1]
GAME = 'dunecity-project/dunecity'
BROWSER = 'DuneCity-browser.tar.gz'
SERVICE = 'DuneCity-p2p-service.tar.gz'
PAGES = ('index.html', 'dune-city.html', 'changelog.html')
NAMES = ('dunecity.data', 'dunecity.wasm', 'dunecity.js', 'p2p-direct.js', 'shell.js', 'shell.css')


def run(*args):
    return subprocess.check_output([str(arg) for arg in args], text=True).strip()


def digest(path):
    checksum = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b''):
            checksum.update(chunk)
    return checksum.hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2) + '\n')


def guard_stable(prior, expected):
    if tuple(map(int, prior['version'].split('.'))) > tuple(map(int, expected['version'].split('.'))):
        raise ValueError('Website already has a newer stable browser version')
    if prior['version'] == expected['version'] and any(prior[key] != expected[key] for key in ('sourceCommit', 'sha256')):
        raise ValueError('Existing stable browser inputs differ; use a new release')


def publication(manifest, inputs):
    if (manifest['repository'] != GAME or manifest['releaseBuild'] != 'ON'
            or manifest['tag'] != 'v' + manifest['version']
            or not re.fullmatch(r'[0-9a-f]{40}', manifest['sourceCommit'])
            or any(type(manifest[key]) is not int or manifest[key] < 1 for key in ('runId', 'runAttempt'))):
        raise ValueError('Expected a frozen official publication and producer attempt')
    for name in (BROWSER, SERVICE):
        if digest(inputs / name) != manifest['sha256'][name]:
            raise ValueError('Frozen browser/service archive differs from publication')
    return dict(repository=GAME, sourceCommit=manifest['sourceCommit'], releaseTag=manifest['tag'],
                publicationManifestSha256=digest(inputs / 'publication-inputs.json'),
                browserArchiveSha256=manifest['sha256'][BROWSER], serviceArchiveSha256=manifest['sha256'][SERVICE],
                runId=manifest['runId'], runAttempt=manifest['runAttempt'])


def runtime_files(browser):
    build = json.loads((browser / 'build.json').read_text())
    if (build['channel'] != 'stable' or build['releaseBuild'] != 'ON'
            or set(build['artifacts']) != set(build['sha256'])
            or set(build['artifacts']) != set(NAMES) | {'index.html'}
            or len(build['artifacts']) != len(build['sha256'])):
        raise ValueError('Expected the complete official browser runtime')
    files = {'build.json', '.htaccess'}
    for name, checksum in build['sha256'].items():
        if not re.fullmatch(r'[A-Za-z0-9_.-]+', name) or artifact_sha256(browser, build, name) != checksum:
            raise ValueError('Frozen browser runtime hash mismatch: ' + name)
        files.update((build.get('split') or {}).get(name, [name]))
    return build, files


def copy_runtime(browser, target):
    build, files = runtime_files(browser)
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    for name in files:
        shutil.copyfile(browser / name, target / name)
    return build


def reviewed_news(html, notes, version, inline):
    # Use reviewed source text, not a later model-authored feature claim.
    bullets = []
    for line in notes.splitlines():
        if line.startswith('## Compatibility'):
            break
        if line.startswith('- '):
            lead = re.match(r'- \*\*(.+?)\*\*', line)
            bullets.append(lead[1] if lead else line[2:])
    if not bullets:
        raise ValueError('The exact release needs reviewed player-facing notes')
    prose = ('<p>New in ' + version + ': ' + inline(' '.join(bullets[:3])) +
             ' <a href="https://github.com/' + GAME + '/releases/tag/v' + version +
             '">Release notes and compatibility</a> · <a href="changelog.html">What\'s new in every release</a>')

    def replace(match):
        navigation = re.findall(r'<a\b[^>]*href="(?:tornie|coop)\.html"[^>]*>.*?</a>', match[0], re.S)
        return prose + ''.join(' · ' + link for link in navigation) + '</p>'

    result, count = re.subn(r'<p>New in [0-9]+\.[0-9]+\.[0-9]+[\s\S]*?</p>', replace, html)
    if count != 1:
        raise ValueError('Expected one reviewed current-release paragraph per download page')
    return result


def prepare_copy(repository, game, manifest, evidence):
    website = evidence / 'prepared-website'
    website.mkdir()
    for name in PAGES:
        shutil.copyfile(repository / 'website' / name, website / name)
    source, version = manifest['sourceCommit'], manifest['version']
    notes = run('git', '-C', game, 'show', source + ':releases/desktop/' + version + '.md')
    spec = importlib.util.spec_from_file_location('release_changelog', repository / 'scripts/build-changelog.py')
    changelog = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(changelog)
    run('python3', game / 'scripts/update-website-release.py', '--version', version, '--website', website)
    for name in PAGES[:2]:
        path = website / name
        path.write_text(reviewed_news(path.read_text(), notes, version, changelog.inline))
    releases = evidence / 'releases.jsonl'
    releases.write_text(run('gh', 'api', '--paginate', 'repos/' + GAME + '/releases?per_page=100', '--jq',
        '.[] | select(.draft == false and .prerelease == false) | {tag: .tag_name, published: .published_at}') + '\n')
    run('python3', repository / 'scripts/build-changelog.py', '--game-repo', game, '--releases', releases,
        '--page', website / 'changelog.html')
    return {name: digest(website / name) for name in PAGES}


def prepare_preview(repository, browser, service, record, protocol):
    version, source = record['releaseTag'][1:], record['sourceCommit']
    name = 'play-test-' + version.replace('.', '-') + '-' + source[:9]
    descriptor = dict(path=name, sourceCommit=source, version=version, gameProtocol=protocol, publication=record)
    play = repository / 'website' / name
    if play.exists():
        if (json.loads((play / 'preview-inputs.json').read_text()) != descriptor
                or json.loads((play / 'build.json').read_text()) != json.loads((browser / 'build.json').read_text())):
            raise ValueError('Refusing to overwrite an immutable producer-bound preview')
        runtime_files(play)
        return descriptor
    copy_runtime(browser, play)
    shutil.copytree(service, repository / 'p2p-preview', dirs_exist_ok=True)
    # Remove obsolete source files, never carry service code across releases.
    expected = {path.relative_to(service) for path in service.rglob('*') if path.is_file()}
    for path in (repository / 'p2p-preview').rglob('*'):
        if path.is_file() and path.relative_to(repository / 'p2p-preview') not in expected:
            path.unlink()
    routes = play / 'p2p'
    routes.mkdir()
    shutil.copyfile(service / 'public/.htaccess', routes / '.htaccess')
    shutil.copyfile(repository / 'deploy/p2p-preview-entry.php', routes / 'index.php')
    headers = play / '.htaccess'
    text, count = re.subn(r'connect-src [^;"<>]+;', 'connect-src https://dunelegacy.com/' + name +
                         '/ https://api.github.com https://raw.githubusercontent.com;', headers.read_text())
    if count != 1:
        raise ValueError('Expected one preview connection policy')
    headers.write_text(text)
    write_json(play / 'preview-inputs.json', descriptor)
    write_json(repository / 'deploy/release-preview.json', descriptor)
    return descriptor


def raw_request(url):
    return urllib.request.Request(url, headers={'Accept': '*/*', 'Cache-Control': 'no-cache'})


def get_json(url):
    with urllib.request.urlopen(raw_request(url), timeout=30) as response:
        return json.load(response)


def wait_preview(descriptor, build, timeout=900):
    base = 'https://dunelegacy.com/' + descriptor['path'] + '/'
    deadline = time.monotonic() + timeout
    while True:
        cb = f'?cb={time.time_ns()}'
        try:
            observed = get_json(base + 'preview-inputs.json' + cb)
            actual = get_json(base + 'build.json' + cb)
            if observed == descriptor and actual == build:
                # Independently read every advertised byte from the live isolated surface.
                # Accept: */* and ?cb= bypass Cloudflare's HTML beacon injection and edge cache.
                for name, expected in build['sha256'].items():
                    checksum = hashlib.sha256()
                    url = base + name + (cb if name == 'index.html' else '')
                    with urllib.request.urlopen(raw_request(url), timeout=180) as response:
                        for chunk in iter(lambda: response.read(1 << 20), b''):
                            checksum.update(chunk)
                    if checksum.hexdigest() != expected:
                        raise ValueError('Live preview artifact differs from producer: ' + name)
                return
        except (urllib.error.URLError, TimeoutError):
            pass
        if time.monotonic() >= deadline:
            raise TimeoutError('Frozen preview did not deploy; stable website remains unchanged')
        time.sleep(10)


def validate_gameplay(receipt, record, preview, runtime):
    if (preview.get('path') != 'play-test-' + record['releaseTag'][1:].replace('.', '-') + '-' + record['sourceCommit'][:9]
            or not re.fullmatch(r'[0-9a-f]{40}', preview.get('websiteCommit', ''))
            or not re.fullmatch(r'[0-9a-f]{64}', preview.get('inputsSha256', ''))
            or receipt.get('schema') != 1 or receipt.get('status') != 'passed' or receipt.get('scope') != 'browser-browser'
            or receipt.get('publication') != record or receipt.get('preview') != preview
            or receipt.get('runtimeSha256') != runtime or receipt.get('commonDigestCycles', 0) < 2
            or receipt.get('mismatches') != 0 or receipt.get('nonRelayIce') is not True
            or receipt.get('turnConfigured') is not False or receipt.get('advancedCyclesWhileBlocked', 0) < 400
            or receipt.get('recoveredHealthStatus') != 200 or receipt.get('pageErrors') != []
            or receipt.get('normalQuitBoth') is not True):
        raise ValueError('Missing/mismatched producer-bound automated gameplay PASS')


def verify_delivery(repository, frozen_copy=False):
    target = repository / 'deploy/stable-browser.json'
    if not target.exists():
        return None  # Legacy deployments predate the producer-bound delivery contract.
    delivery = json.loads(target.read_text())
    build, _ = runtime_files(repository / 'website/play')
    record = delivery['publication']
    if (delivery['schema'] != 1 or record['repository'] != GAME
            or record['sourceCommit'] != build['sourceCommit'] or record['releaseTag'] != 'v' + build['version']
            or not re.fullmatch(r'[0-9a-f]{40}', record['sourceCommit'])
            or any(not re.fullmatch(r'[0-9a-f]{64}', record[key]) for key in
                   ('publicationManifestSha256', 'browserArchiveSha256', 'serviceArchiveSha256'))
            or any(type(record[key]) is not int or record[key] < 1 for key in ('runId', 'runAttempt'))):
        raise ValueError('Stable website metadata differs from its exact published browser')
    receipt = repository / 'deploy/stable-gameplay.json'
    if digest(receipt) != delivery['gameplaySha256']:
        raise ValueError('Stable gameplay receipt hash mismatch')
    validate_gameplay(json.loads(receipt.read_text()), record, delivery['preview'], build['sha256'])
    # Later reviewed website-only edits may change copy. The release publisher
    # checks the frozen pages before its sole stable commit; runtime binding persists.
    for name, expected in delivery['pages'].items():
        if name not in PAGES or not re.fullmatch(r'[0-9a-f]{64}', expected):
            raise ValueError('Invalid prepared release copy hash')
        if frozen_copy and digest(repository / 'website' / name) != expected:
            raise ValueError('Prepared website copy changed after gameplay qualification')
    if set(delivery['pages']) != set(PAGES):
        raise ValueError('Prepared release copy is incomplete')
    return delivery


def fetch_precompressed(repository, destination):
    delivery = verify_delivery(repository)
    destination.mkdir(parents=True, exist_ok=True)
    if delivery is None:
        build = json.loads((repository / 'website/play/build.json').read_text())
        tag = 'v' + build['version']
        manifest = get_json('https://github.com/' + GAME + '/releases/download/' + tag + '/publication-inputs.json')
        if (manifest['repository'] != GAME or manifest['releaseBuild'] != 'ON'
                or manifest['tag'] != tag or manifest['sourceCommit'] != build['sourceCommit']):
            raise ValueError('Published browser inputs differ from the selected stable runtime')
        record = dict(releaseTag=tag, browserArchiveSha256=manifest['sha256'][BROWSER])
    else:
        record = delivery['publication']
    url = 'https://github.com/' + GAME + '/releases/download/' + record['releaseTag'] + '/' + BROWSER
    with tempfile.TemporaryDirectory(prefix='browser-transfer-') as directory:
        archive = Path(directory) / BROWSER
        with urllib.request.urlopen(url, timeout=180) as response, archive.open('wb') as output:
            shutil.copyfileobj(response, output, length=1 << 20)
        if digest(archive) != record['browserArchiveSha256']:
            raise ValueError('Published precompressed browser archive hash mismatch')
        allowed = {'browser-precompressed.json'} | {name + '.br' for name in NAMES}
        seen = set()
        with tarfile.open(archive) as source:
            for member in source:
                name = member.name.removeprefix('./')
                if name not in allowed:
                    continue
                if not member.isfile() or name in seen:
                    raise ValueError('Unsafe/duplicate precompressed archive member')
                seen.add(name)
                with source.extractfile(member) as stream, (destination / name).open('xb') as output:
                    shutil.copyfileobj(stream, output, length=1 << 20)
        if seen != allowed:
            raise ValueError('Incomplete published precompressed browser package')


def publish(args):
    repository, game, inputs = args.repository.resolve(), args.game_repository.resolve(), args.inputs
    evidence = args.evidence.resolve()
    evidence.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((inputs / 'publication-inputs.json').read_text())
    record = publication(manifest, inputs)
    build, _ = runtime_files(args.browser)
    if (build['sourceCommit'], build['version']) != (record['sourceCommit'], manifest['version']):
        raise ValueError('Browser identity differs from its frozen publication')
    if json.loads((args.service / 'SOURCE.json').read_text())['commit'] != record['sourceCommit']:
        raise ValueError('Signaling service source differs from browser producer')
    guard_stable(json.loads((repository / 'website/play/build.json').read_text()), build)
    if run('gh', 'release', 'view', '--repo', GAME, '--json', 'tagName', '--jq', '.tagName') != record['releaseTag']:
        raise ValueError('Refusing a stable browser other than the current desktop release')
    pages = prepare_copy(repository, game, manifest, evidence)
    join(args.browser, keep_parts=True)
    run('node', repository / 'deploy/prepare-play-transfer.mjs', args.browser, evidence / 'verified-transfer')
    protocol_source = run('git', '-C', game, 'show', record['sourceCommit'] + ':include/Network/NetworkPacketTypes.h')
    protocol = int(re.search(r'^#define NETWORK_PROTOCOL_VERSION\s+(\d+)', protocol_source, re.M)[1])
    descriptor = prepare_preview(repository, args.browser, args.service, record, protocol)
    run('python3', repository / 'deploy/install-release-preview.py', '--repository', repository,
        '--website', repository / 'website', '--validate-only')
    run('git', '-C', repository, 'config', 'user.name', 'github-actions[bot]')
    run('git', '-C', repository, 'config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com')
    run('git', '-C', repository, 'add', '--', 'deploy/release-preview.json', 'p2p-preview', 'website/' + descriptor['path'])
    if subprocess.run(['git', '-C', str(repository), 'diff', '--cached', '--quiet']).returncode:
        run('git', '-C', repository, 'commit', '-m', 'Qualify isolated browser preview ' + record['releaseTag'])
        run('git', '-C', repository, 'push', 'origin', 'HEAD:main')
    preview_commit = run('git', '-C', repository, 'log', '-1', '--format=%H', '--', 'website/' + descriptor['path'])
    preview = dict(path=descriptor['path'], websiteCommit=preview_commit,
                   inputsSha256=digest(repository / 'website' / descriptor['path'] / 'preview-inputs.json'))
    wait_preview(descriptor, build)
    config = dict(publication=record, preview=preview, version=build['version'], protocol=protocol,
                  runtimeSha256=build['sha256'], seed=20261205)
    write_json(evidence / 'gameplay-config.json', config)
    run('node', repository / 'deploy/release-browser-gameplay.mjs', evidence / 'gameplay-config.json', evidence)
    receipt = evidence / 'gameplay.json'
    validate_gameplay(json.loads(receipt.read_text()), record, preview, build['sha256'])
    # No stable mutation occurs until every gate above passes. Prepared pages never regenerate here.
    if run('gh', 'release', 'view', '--repo', GAME, '--json', 'tagName', '--jq', '.tagName') != record['releaseTag']:
        raise ValueError('A newer desktop release published while qualifying the preview')
    copy_runtime(args.browser, repository / 'website/play')
    shutil.rmtree(repository / 'p2p-service')
    shutil.copytree(args.service, repository / 'p2p-service')
    for name, checksum in pages.items():
        prepared = evidence / 'prepared-website' / name
        if digest(prepared) != checksum:
            raise ValueError('Frozen prepared copy changed while qualifying preview')
        shutil.copyfile(prepared, repository / 'website' / name)
    shutil.copyfile(receipt, repository / 'deploy/stable-gameplay.json')
    write_json(repository / 'deploy/stable-browser.json', dict(schema=1, publication=record, preview=preview,
               pages=pages, gameplaySha256=digest(receipt)))
    verify_delivery(repository, frozen_copy=True)
    run('python3', repository / 'deploy/check-web-security.py', '--play-root', repository / 'website/play')
    run('git', '-C', repository, 'add', '--', 'website/play', 'p2p-service', 'deploy/stable-browser.json',
        'deploy/stable-gameplay.json', *('website/' + name for name in PAGES))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository', type=Path, required=True)
    parser.add_argument('--game-repository', type=Path)
    parser.add_argument('--inputs', type=Path)
    parser.add_argument('--browser', type=Path)
    parser.add_argument('--service', type=Path)
    parser.add_argument('--evidence', type=Path)
    parser.add_argument('--fetch-precompressed', type=Path)
    parser.add_argument('--verify-delivery', action='store_true')
    args = parser.parse_args()
    if args.verify_delivery:
        verify_delivery(args.repository)
    elif args.fetch_precompressed:
        fetch_precompressed(args.repository, args.fetch_precompressed)
    else:
        if any(getattr(args, name) is None for name in ('game_repository', 'inputs', 'browser', 'service', 'evidence')):
            parser.error('publication needs game repository, frozen inputs, browser, service and evidence paths')
        publish(args)


if __name__ == '__main__':
    main()
