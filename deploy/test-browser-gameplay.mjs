import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareGameplay } from './release-browser-gameplay.mjs';

function clients() {
  return [0, 1].map(() => ({
    connections: [{ state: 'connected', configuredTurn: false,
      selectedPairs: [{ localType: 'srflx', remoteType: 'host', bytesSent: 1000, bytesReceived: 1000 }] }],
    handles: [{ refused: 0, sentDigests: [{ cycle: 200, hex: 'first game state' }, { cycle: 400, hex: 'second game state' }] }],
  }));
}

test('actual exchanged game state qualifies only when both peers agree', () => {
  assert.equal(compareGameplay(clients()), 2);
  const diverged = clients(); diverged[1].handles[0].sentDigests[1].hex = 'diverged';
  assert.throws(() => compareGameplay(diverged), /diverged/);
  const missing = clients(); missing[1].handles[0].sentDigests.pop();
  assert.throws(() => compareGameplay(missing), /digests/);
});

for (const [reason, mutate] of [
  ['TURN', client => { client.connections[0].configuredTurn = true; }],
  ['relay', client => { client.connections[0].selectedPairs[0].remoteType = 'relay'; }],
  ['missing ICE', client => { client.connections[0].selectedPairs = []; }],
  ['disconnected', client => { client.connections[0].state = 'disconnected'; }],
  ['no traffic', client => { client.connections[0].selectedPairs[0].bytesReceived = 0; }],
  ['refused game data', client => { client.handles[0].refused = 1; }],
]) {
  test('a ' + reason + ' result cannot pass automated publication', () => {
    const result = clients(); mutate(result[1]);
    assert.throws(() => compareGameplay(result));
  });
}

test('duplicate observations of one tick cannot qualify gameplay progress', () => {
  const result = clients();
  for (const client of result) client.handles[0].sentDigests = [client.handles[0].sentDigests[0], client.handles[0].sentDigests[0]];
  assert.throws(() => compareGameplay(result), /digests/);
});
