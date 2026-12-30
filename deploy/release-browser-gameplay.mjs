// Real UI input and pass-through wire observation; never inject settings or game state.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function installObserver() {
  const bridge = globalThis.DuneDirectBridge;
  if (!bridge || typeof bridge.sendValue !== 'function' || typeof bridge.pollValue !== 'function')
    throw new Error('The official direct bridge is not loaded');
  const peers = [], handles = new Map();
  globalThis.RTCPeerConnection = new Proxy(globalThis.RTCPeerConnection, {
    construct(target, args, newTarget) {
      const connection = Reflect.construct(target, args, newTarget);
      peers.push(connection);
      return connection;
    },
  });
  function observe(handle, text, accepted = true) {
    if (!handles.has(handle)) handles.set(handle, { handle, refused: 0, sentDigests: [] });
    const item = handles.get(handle);
    if (!accepted) { item.refused++; return; }
    let envelope;
    try { envelope = JSON.parse(text); } catch { return; }
    if (typeof envelope !== 'string') return;
    const match = /^d:1:([a-fA-F0-9]{56})$/.exec(envelope);
    if (!match) return;
    const hex = match[1].toLowerCase();
    const bytes = Uint8Array.from(hex.match(/../g), byte => parseInt(byte, 16));
    const cycle = new DataView(bytes.buffer).getUint32(0, true);
    if (!item.sentDigests.some(value => value.cycle === cycle && value.hex === hex)) item.sentDigests.push({ cycle, hex });
  }
  const send = bridge.sendValue;
  bridge.sendValue = function(handle, text) {
    const accepted = Reflect.apply(send, this, arguments);
    observe(handle, text, accepted);
    return accepted;
  };
  globalThis.__releaseObserver = {
    async snapshot() {
      const connections = [];
      for (const connection of peers) {
        const report = await connection.getStats();
        const selected = new Set([...report.values()].filter(value => value.type === 'transport')
          .map(value => value.selectedCandidatePairId).filter(Boolean));
        const pairs = [...report.values()].filter(value => value.type === 'candidate-pair' &&
          (selected.has(value.id) || (!selected.size && value.nominated && value.state === 'succeeded')));
        connections.push({
          state: connection.connectionState,
          configuredTurn: (connection.getConfiguration().iceServers || []).some(server =>
            [].concat(server.urls || []).some(url => /^turns?:/i.test(url))),
          selectedPairs: pairs.map(pair => ({ localType: report.get(pair.localCandidateId)?.candidateType,
            remoteType: report.get(pair.remoteCandidateId)?.candidateType, bytesSent: pair.bytesSent,
            bytesReceived: pair.bytesReceived })),
        });
      }
      return { connections, handles: [...handles.values()] };
    },
  };
}

export function compareGameplay(clients) {
  assert.equal(clients.length, 2, 'Two independent game clients are required');
  const sent = clients.map(client => client.handles.flatMap(handle => handle.sentDigests));
  const other = new Map(sent[1].map(digest => [digest.cycle, digest.hex]));
  const own = new Map(sent[0].map(digest => [digest.cycle, digest.hex]));
  const common = [...own].filter(([cycle]) => other.has(cycle));
  assert.ok(common.length >= 2, 'Both games must exchange periodic state digests');
  assert.ok(common.every(([cycle, hex]) => other.get(cycle) === hex), 'Lockstep game states diverged');
  for (const client of clients) {
    assert.ok(client.connections.some(connection => connection.state === 'connected'), 'The game link disconnected');
    assert.ok(client.handles.every(handle => handle.refused === 0), 'The transport refused game data');
    const pairs = client.connections.flatMap(connection => connection.selectedPairs);
    assert.ok(pairs.length > 0, 'Selected ICE evidence is missing');
    assert.ok(pairs.every(pair => ['host', 'srflx', 'prflx'].includes(pair.localType) &&
      ['host', 'srflx', 'prflx'].includes(pair.remoteType) && pair.bytesSent > 0 && pair.bytesReceived > 0),
    'A relay or empty ICE path cannot qualify gameplay');
    assert.ok(client.connections.every(connection => !connection.configuredTurn), 'TURN cannot qualify direct play');
  }
  return common.length;
}

const maxCycle = client => Math.max(0, ...client.handles.flatMap(handle => handle.sentDigests.map(digest => digest.cycle)));

export async function gameplay(config, output) {
  assert.match(config.preview.path, /^play-test-[a-z0-9-]+-[a-f0-9]{9}$/);
  assert.ok(config.preview.path.endsWith(config.publication.sourceCommit.slice(0, 9)));
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({ headless: true, args: [
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required',
  ] });
  const base = 'https://dunelegacy.com/' + config.preview.path + '/';
  const endpoint = base + 'p2p';
  const errors = [], log = [];
  const contexts = [], pages = [];
  const openedAtUtc = new Date().toISOString();
  const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  const snapshot = page => page.evaluate(async () => await __releaseObserver.snapshot());
  const click = async (page, x, y, delay = 350) => { await page.mouse.click(x, y, { delay: 60 }); await pause(delay); };
  const save = (name, value) => writeFileSync(join(output, name), JSON.stringify(value, null, 2) + '\n');
  async function until(observe, predicate, message, timeout = 120000) {
    const deadline = Date.now() + timeout;
    do {
      const value = await observe();
      if (predicate(value)) return value;
      await pause(500);
    } while (Date.now() < deadline);
    throw new Error(message);
  }
  try {
    for (const role of ['host', 'guest']) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
        permissions: ['clipboard-read', 'clipboard-write'] });
      contexts.push(context);
      const page = await context.newPage();
      page.on('pageerror', error => errors.push({ role, message: error.message }));
      pages.push(page);
    }
    const [host, guest] = pages;
    await Promise.all(pages.map(page => page.goto(base + '?relay=' + encodeURIComponent(endpoint),
      { waitUntil: 'domcontentloaded', timeout: 90000 })));
    for (const [index, page] of pages.entries()) {
      await page.waitForFunction(() => { const canvas = document.querySelector('canvas');
        return canvas && canvas.width === 1280 && canvas.height === 720 && typeof DuneDirectBridge !== 'undefined';
      }, null, { timeout: 180000 });
      await page.waitForFunction(version => document.title === 'DuneCity ' + version, config.version, { timeout: 30000 });
      const build = await page.evaluate(async () => await (await fetch('build.json', { cache: 'no-store' })).json());
      assert.equal(build.sourceCommit, config.publication.sourceCommit);
      assert.equal(build.version, config.version);
      assert.equal(build.releaseBuild, 'ON');
      assert.deepEqual(build.sha256, config.runtimeSha256);
      await page.evaluate(installObserver);
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 120000 });
      await page.screenshot({ path: join(output, index + '-main-menu.png') });
      const name = 'Gate' + (index ? 'Guest' : 'Host') + config.publication.runId.toString().slice(-6);
      await click(page, 640, 535); // first-launch notice
      await click(page, 805, 602); // Settings on the Modern title screen
      await click(page, 413, 139); // General
      await click(page, 730, 190);
      await page.keyboard.press('End');
      for (let n = 0; n < 32; ++n) await page.keyboard.press('Backspace');
      await page.keyboard.type(name, { delay: 20 });
      await click(page, 768, 739, 500); // Apply
      const actual = await page.evaluate(() => FS.readFile('/home/web_user/.config/DuneCity/Dune City.ini',
        { encoding: 'utf8' }).match(/^Player Name\s*=\s*(\S+)/m)?.[1]);
      assert.equal(actual, name, 'Real Settings input did not change the player name');
      const requests = ['/v1/admission/list', '/v1/lobby/enter'].map(path =>
        page.waitForResponse(response => response.url().split('?')[0] === endpoint + path, { timeout: 25000 }));
      await click(page, 475, 452); // Play Online on the Modern title screen
      for (const response of await Promise.all(requests)) {
        assert.equal(response.status(), 200);
        const body = new URLSearchParams(response.request().postData() || '');
        assert.equal(body.get('appVersion'), 'DuneCity' + config.version);
        assert.equal(body.get('gameProtocol'), String(config.protocol));
        assert.equal(body.get('runtime'), 'browser');
      }
    }
    await click(host, 696, 167); // Create game
    await click(host, 425, 351, 700); // Create Random Skirmish
    await click(host, 403, 143); // 64x64
    await click(host, 482, 319);
    await host.keyboard.press('End');
    for (let n = 0; n < 16; ++n) await host.keyboard.press('Backspace');
    await host.keyboard.type(String(config.seed), { delay: 20 });
    await host.keyboard.press('Enter');
    await click(host, 958, 759, 1500); // Next
    await click(host, 1201, 132); // Mod
    await click(host, 1109, 253, 1500); // Dune City (sixth entry below Vanilla, Razor, Full Version, Tournament Edition and Sega 1993)
    await click(host, 310, 167); // Visibility in game setup
    await click(host, 225, 192); // Private - invite code
    const hosting = host.waitForResponse(response => response.url().split('?')[0] === endpoint + '/v1/admission/host');
    await click(host, 1100, 748, 1000); // Create Lobby
    const room = await hosting;
    assert.equal(room.status(), 200);
    assert.equal(new URLSearchParams(room.request().postData()).get('visibility'), 'private');
    await host.waitForResponse(response => response.url().includes(endpoint + '/v1/p2p/poll') &&
      response.status() === 200, { timeout: 30000 });
    let invite = '';
    for (let attempt = 0; attempt < 4 && !/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(invite); ++attempt) {
      await click(host, 1191, 98, 700); // Copy Code through the real UI
      invite = await host.evaluate(async () => await navigator.clipboard.readText());
    }
    assert.match(invite, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    await click(guest, 425, 167); // Private invite
    await click(guest, 425, 256); // Invite code
    await guest.keyboard.type(invite, { delay: 30 });
    const admitted = guest.waitForResponse(response => response.url().split('?')[0] === endpoint + '/v1/admission/join');
    await click(guest, 425, 301); // Join by code
    assert.equal((await admitted).status(), 200);
    await until(() => Promise.all(pages.map(snapshot)), clients => clients.every(client =>
      client.connections.some(connection => connection.state === 'connected')), 'Direct peers did not connect', 60000);
    await pause(2500);
    // The host's Start is refused ("Waiting for ... to confirm its game content") until the guest's content
    // check has arrived, which can take longer than the link itself on a slow runner. A refused click changes
    // nothing and the host clicks again, as a player would. An accepted start moves the room into its match phase.
    for (let attempt = 1; ; ++attempt) {
      const matchPhase = host.waitForResponse(response => response.url().split('?')[0] === endpoint + '/v1/p2p/phase' &&
        new URLSearchParams(response.request().postData() || '').get('phase') === 'match', { timeout: 30000 })
        .catch(error => { if (error.name === 'TimeoutError') return null; throw error; });
      await click(host, 1100, 748); // Start Game
      const phase = await matchPhase;
      if (phase) { assert.equal(phase.status(), 200, 'The room did not enter its match phase'); break; }
      if (attempt === 4) throw new Error('The host could not start the match');
    }
    await until(() => Promise.all(pages.map(snapshot)), clients => clients.every(client => maxCycle(client) >= 400),
      'Both official clients did not enter actual lockstep gameplay');
    for (const [page, box, target] of [[host, [[415, 270], [615, 430]], [760, 240]],
      [guest, [[640, 585], [845, 745]], [560, 640]]]) {
      await page.mouse.move(...box[0]); await page.mouse.down();
      await page.mouse.move(...box[1], { steps: 8 }); await page.mouse.up();
      await pause(300);
      await page.mouse.click(...target, { button: 'right', delay: 80 });
    }
    await pause(12000);
    const before = maxCycle(await snapshot(guest));
    const session = await contexts[1].newCDPSession(guest);
    let during;
    await session.send('Network.enable');
    try {
      // Only this guest's isolated signaling requests fail; game WebRTC and the server stay untouched.
      await session.send('Network.setBlockedURLs', { urls: [endpoint + '/*'] });
      const blocked = await guest.evaluate(async url => {
        try { await fetch(url, { cache: 'no-store' }); return false; } catch { return true; }
      }, endpoint + '/v1/health');
      assert.equal(blocked, true, 'Isolated guest network fault was ineffective');
      await pause(10000);
      during = await until(() => snapshot(guest), client => maxCycle(client) >= before + 400,
        'Game stopped during the isolated signaling outage');
    } finally {
      await session.send('Network.setBlockedURLs', { urls: [] });
      await session.detach();
    }
    const recovered = await guest.evaluate(async url => { const response = await fetch(url, { cache: 'no-store' });
      return { status: response.status, body: await response.text() }; }, endpoint + '/v1/health');
    assert.equal(recovered.status, 200); assert.ok(recovered.body.includes('status=ok'));
    const restored = maxCycle(during);
    const clients = await until(() => Promise.all(pages.map(snapshot)), clients =>
      clients.every(client => maxCycle(client) > restored), 'Game did not continue after restoring signaling');
    const commonDigestCycles = compareGameplay(clients);
    for (const [index, page] of pages.entries()) await page.screenshot({ path: join(output, index + '-gameplay-recovery.png') });
    save('wire-observation.json', { clients, beforeCycle: before, duringCycle: restored, recovered });
    // A normal quit ends the match for both players: the roster is frozen, so the host's lockstep game
    // cannot continue without the guest (the game's DirectRoomTransport). The guest leaves through the
    // real Quit and the host as its match ends; each must release its own room, so both waits start first.
    await click(guest, 665, 80); // Options in the top bar
    await click(guest, 640, 568); // Quit
    const [left] = await Promise.all([
      Promise.all(pages.map(page => page.waitForResponse(response =>
        response.url().split('?')[0] === endpoint + '/v1/p2p/leave', { timeout: 30000 }))),
      click(guest, 596, 436), // Confirm
    ]);
    for (const response of left)
      assert.equal(response.status(), 200, 'Normal game exit did not release the owned room');
    for (const [index, page] of pages.entries()) await page.screenshot({ path: join(output, index + '-after-quit.png') });
    assert.deepEqual(errors, []);
    const receipt = { schema: 1, status: 'passed', scope: 'browser-browser', publication: config.publication,
      preview: config.preview, runtimeSha256: config.runtimeSha256, openedAtUtc, finishedAtUtc: new Date().toISOString(),
      commonDigestCycles, mismatches: 0, nonRelayIce: true, turnConfigured: false,
      advancedCyclesWhileBlocked: restored - before, recoveredHealthStatus: recovered.status,
      pageErrors: errors, normalQuitBoth: true };
    save('gameplay.json', receipt);
    return receipt;
  } catch (error) {
    for (const [index, page] of pages.entries())
      await page.screenshot({ path: join(output, index + '-failure.png') }).catch(() => {}); // keep the first error
    save('failure.json', { status: 'failed', message: error.message, publication: config.publication, errors, log });
    throw error;
  } finally {
    for (const context of contexts) await context.close();
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [config, output] = process.argv.slice(2);
  if (!config || !output) throw new Error('Usage: node release-browser-gameplay.mjs CONFIG OUTPUT');
  await gameplay(JSON.parse(readFileSync(config)), output);
}
