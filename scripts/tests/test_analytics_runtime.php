<?php
// Run against an isolated database: php scripts/tests/test_analytics_runtime.php /tmp/test/games.sqlite
if (PHP_SAPI !== 'cli' || $argc !== 2) exit(2);
define('ANALYTICS_DB_FILE', $argv[1]);
require __DIR__ . '/../../metaserver/analytics.php';
foreach ([null, 'unknown', 'bad', 1, ['browser']] as $invalid) {
    if (analyticsClientRuntime($invalid) !== null) throw new RuntimeException('Invalid runtime accepted');
}
foreach (['browser', 'native', 'android', 'ios'] as $runtime) {
    if (analyticsClientRuntime($runtime) !== $runtime) throw new RuntimeException('Valid runtime lost');
}
foreach ([null, '', 'USA', '12', 'U1', ['AU']] as $invalidCountry) {
    if (analyticsCountry($invalidCountry) !== null) throw new RuntimeException('Invalid country accepted');
}
if (analyticsCountry('au') !== 'AU' || analyticsCountry(' US ') !== 'US') {
    throw new RuntimeException('Valid country not normalized');
}
foreach ([['start', 'php-browser-test', 'browser', 'AU'], ['end', 'php-browser-test', null, 'DE'],
          ['end', 'php-native-test', 'native', 'us'], ['start', 'php-ios-test', 'ios', 'bad'],
          ['start', 'php-legacy-test', null, null]] as [$phase, $match, $runtime, $country]) {
    $payload = ['schema_version' => 3, 'game_type' => 'skirmish', 'country' => 'ZZ', 'players' => []];
    if ($runtime !== null) $payload['client_runtime'] = $runtime;
    if (!analyticsRecordMatch($phase, $match, $payload, 'v1', $country)) throw new RuntimeException('Match write failed');
}
// Reads through PDO, or through Python's sqlite3 when PHP runs without it (php -n fallback).
function testRows($sql) {
    $database = analyticsDatabase();
    if ($database !== null) return $database->query($sql)->fetchAll(PDO::FETCH_NUM);
    $process = proc_open(['/usr/bin/python3', '-c',
        'import json, sqlite3, sys; print(json.dumps(sqlite3.connect(sys.argv[1]).execute(sys.argv[2]).fetchall()))',
        ANALYTICS_DB_FILE, $sql], [1 => ['pipe', 'w']], $pipes);
    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    if (proc_close($process) !== 0) throw new RuntimeException('Test query failed');
    return json_decode($output, true);
}
// An install id is stored only as a keyed hash, on the human row that carried it.
$raw = '0123456789abcdef0123456789abcdef';
$payload = ['schema_version' => 3, 'game_type' => 'multiplayer', 'install_id' => $raw, 'players' => [
    ['slot' => 0, 'player_name' => 'Host', 'controller' => 'human', 'install_id' => $raw],
    ['slot' => 1, 'player_name' => 'Bot', 'controller' => 'qbot', 'install_id' => str_repeat('f', 32)],
    ['slot' => 2, 'player_name' => 'Guest', 'controller' => 'human', 'install_id' => 'NOT-HEX'],
]];
foreach (['start', 'end'] as $phase) {
    if (!analyticsRecordMatch($phase, 'php-install-test', $payload)) throw new RuntimeException('Install id write failed');
}
$secret = trim((string)file_get_contents(dirname(ANALYTICS_DB_FILE) . '/analytics-install-key'));
$expected = substr(hash_hmac('sha256', $raw, hex2bin($secret)), 0, 32);
$keys = testRows("SELECT slot, install_key FROM analytics_players WHERE match_id = 'php-install-test' ORDER BY slot");
if ($keys !== [[0, $expected], [1, null], [2, null]]) throw new RuntimeException('Install key not stored as a keyed hash');
$stored = json_encode(testRows("SELECT start_json, end_json FROM analytics_matches"));
foreach ([$raw, str_repeat('f', 32), 'NOT-HEX', 'install_id'] as $private) {
    if (strpos($stored, $private) !== false) throw new RuntimeException('Raw install id stored');
}
$countries = testRows("SELECT match_id, country FROM analytics_matches WHERE match_id IN ('php-browser-test','php-native-test','php-ios-test','php-legacy-test') ORDER BY match_id");
if ($countries !== [['php-browser-test', 'AU'], ['php-ios-test', null], ['php-legacy-test', null], ['php-native-test', 'US']]) {
    throw new RuntimeException('Unexpected country rows: ' . json_encode($countries));
}
$summary = analyticsSummary();
if (!$summary['available'] || $summary['started'] < 3) throw new RuntimeException('Summary failed');
echo "PHP runtime validation and database writes passed\n";
