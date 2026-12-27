<?php
/**
 * Compact, versioned match analytics for the metaserver.
 *
 * This deliberately stores match summaries, not client logs.  A request is
 * limited to 64 KiB and expanded into queryable SQLite rows.  The original
 * JSON is retained only as a small forward-compatible envelope so a newer
 * client can add fields without requiring an immediate server migration.
 */

if (!defined('ANALYTICS_DB_FILE')) {
    define('ANALYTICS_DB_FILE', DATA_DIR . '/games.sqlite');
}
if (!defined('ANALYTICS_MAX_PAYLOAD_BYTES')) {
    define('ANALYTICS_MAX_PAYLOAD_BYTES', 64 * 1024);
}
if (!defined('ANALYTICS_MAX_PLAYERS')) {
    define('ANALYTICS_MAX_PLAYERS', 12);
}
if (!defined('ANALYTICS_MAX_UNIT_ROWS_PER_PLAYER')) {
    define('ANALYTICS_MAX_UNIT_ROWS_PER_PLAYER', 48);
}
if (!defined('ANALYTICS_MAX_ITEM_ROWS_PER_PLAYER')) {
    define('ANALYTICS_MAX_ITEM_ROWS_PER_PLAYER', 96);
}
// A human player row may carry the reporting installation's random id (128 bits, lowercase
// hex). Only a keyed hash is stored (install_key); the id itself never reaches SQLite or the
// stored JSON. The key is a random server secret beside the database, created on first use and
// shared with analytics_store.py.
if (!defined('ANALYTICS_INSTALL_SECRET_FILE')) {
    define('ANALYTICS_INSTALL_SECRET_FILE', dirname(ANALYTICS_DB_FILE) . '/analytics-install-key');
}
// Optional offline MaxMind/DB-IP country database beside games.sqlite. Used only to map the
// connecting IP address to a two-letter country code on ingest; the IP address is never stored.
if (!defined('ANALYTICS_GEOIP_DB')) {
    define('ANALYTICS_GEOIP_DB', getenv('GEOIP_COUNTRY_DB') ?: (dirname(ANALYTICS_DB_FILE) . '/geoip-country.mmdb'));
}
require_once __DIR__ . '/geoip_country.php';

function analyticsAvailable() {
    return class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true);
}

function analyticsPrepareDatabasePermissions() {
    // The restricted deployment account is in www-data so administrators can
    // query SQLite directly over SSH, including while WAL mode is active.
    umask(0007);
    $directory = dirname(ANALYTICS_DB_FILE);
    if (is_dir($directory)) @chmod($directory, 02770);
    foreach ([ANALYTICS_DB_FILE, ANALYTICS_DB_FILE . '-wal', ANALYTICS_DB_FILE . '-shm'] as $path) {
        if (is_file($path)) @chmod($path, 0660);
    }
}

function analyticsPythonHelper() {
    $helper = __DIR__ . '/analytics_store.py';
    return is_file($helper) && is_readable($helper) && function_exists('proc_open') ? $helper : null;
}

function analyticsPythonRequest($action, array $request = []) {
    $helper = analyticsPythonHelper();
    if ($helper === null) return null;
    $request['action'] = $action;
    $request['database'] = ANALYTICS_DB_FILE;
    $encoded = json_encode($request, JSON_UNESCAPED_SLASHES);
    if ($encoded === false || strlen($encoded) > ANALYTICS_MAX_PAYLOAD_BYTES + 4096) return null;
    $pipes = [];
    $process = @proc_open(['/usr/bin/python3', $helper], [
        0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w'],
    ], $pipes);
    if (!is_resource($process)) return null;
    fwrite($pipes[0], $encoded);
    fclose($pipes[0]);
    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $error = stream_get_contents($pipes[2]);
    fclose($pipes[2]);
    $status = proc_close($process);
    if ($status !== 0) {
        error_log('Metaserver analytics helper unavailable: ' . trim($error));
        return null;
    }
    $response = json_decode($output, true);
    return is_array($response) && ($response['ok'] ?? false) ? $response : null;
}

function analyticsBackendAvailable() {
    return analyticsDatabase() !== null || analyticsPythonRequest('health') !== null;
}

function analyticsDatabase() {
    static $database = null;
    if ($database !== null) {
        return $database;
    }
    analyticsPrepareDatabasePermissions();
    if (!analyticsAvailable()) {
        return null;
    }

    try {
        $database = new PDO('sqlite:' . ANALYTICS_DB_FILE, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $database->exec('PRAGMA journal_mode=WAL');
        $database->exec('PRAGMA synchronous=NORMAL');
        $database->exec('PRAGMA foreign_keys=ON');
        $database->exec('PRAGMA busy_timeout=3000');
        analyticsMigrate($database);
        analyticsPrepareDatabasePermissions();
        return $database;
    } catch (Throwable $error) {
        error_log('Metaserver analytics unavailable: ' . $error->getMessage());
        return null;
    }
}

function analyticsMigrate(PDO $database) {
    $database->exec('CREATE TABLE IF NOT EXISTS analytics_matches (
        match_id TEXT PRIMARY KEY,
        schema_version INTEGER NOT NULL DEFAULT 0,
        source TEXT NOT NULL,
        started_at INTEGER,
        ended_at INTEGER,
        updated_at INTEGER NOT NULL,
        outcome TEXT NOT NULL DEFAULT "started",
        game_type TEXT,
        map_name TEXT,
        map_width INTEGER,
        map_height INTEGER,
        map_seed INTEGER,
        mod_name TEXT,
        mod_version TEXT,
        game_version TEXT,
        client_runtime TEXT NOT NULL DEFAULT "unknown",
        country TEXT,
        player_count INTEGER,
        human_count INTEGER,
        qbot_count INTEGER,
        duration_cycles INTEGER,
        duration_seconds INTEGER,
        winning_house INTEGER,
        total_spice_harvested INTEGER,
        total_units_destroyed INTEGER,
        total_structures_destroyed INTEGER,
        start_json TEXT,
        end_json TEXT
    )');
    $database->exec('CREATE TABLE IF NOT EXISTS analytics_players (
        match_id TEXT NOT NULL,
        slot INTEGER NOT NULL,
        player_id INTEGER,
        player_name TEXT,
        house_slot INTEGER,
        house_id INTEGER,
        house_name TEXT,
        team INTEGER,
        controller TEXT,
        player_class TEXT,
        ai_type TEXT,
        ai_difficulty TEXT,
        ai_support INTEGER,
        qbot_difficulty TEXT,
        result TEXT,
        final_credits INTEGER,
        spice_harvested INTEGER,
        units_built INTEGER,
        structures_built INTEGER,
        units_destroyed INTEGER,
        structures_destroyed INTEGER,
        units_lost INTEGER,
        structures_lost INTEGER,
        military_value INTEGER,
        city_population INTEGER,
        city_value INTEGER,
        PRIMARY KEY (match_id, slot),
        FOREIGN KEY (match_id) REFERENCES analytics_matches(match_id) ON DELETE CASCADE
    )');
    $database->exec('CREATE TABLE IF NOT EXISTS analytics_qbot_units (
        match_id TEXT NOT NULL,
        slot INTEGER NOT NULL,
        item_id INTEGER NOT NULL,
        item_name TEXT,
        target_weight_bps INTEGER,
        built INTEGER,
        lost INTEGER,
        destroyed INTEGER,
        reward_milli INTEGER,
        lost_value INTEGER,
        damage_value_milli INTEGER,
        kill_bonus_milli INTEGER,
        PRIMARY KEY (match_id, slot, item_id),
        FOREIGN KEY (match_id, slot) REFERENCES analytics_players(match_id, slot) ON DELETE CASCADE
    )');
    $database->exec('CREATE TABLE IF NOT EXISTS analytics_player_items (
        match_id TEXT NOT NULL,
        slot INTEGER NOT NULL,
        item_id INTEGER NOT NULL,
        item_name TEXT,
        item_kind TEXT,
        produced INTEGER,
        killed INTEGER,
        lost INTEGER,
        PRIMARY KEY (match_id, slot, item_id),
        FOREIGN KEY (match_id, slot) REFERENCES analytics_players(match_id, slot) ON DELETE CASCADE
    )');
    // Missing runtime remains unknown: older clients and historical records
    // cannot be reliably classified as native or browser.
    analyticsEnsureColumn($database, 'analytics_matches', 'client_runtime', "TEXT NOT NULL DEFAULT 'unknown'");
    analyticsEnsureColumn($database, 'analytics_matches', 'country', 'TEXT');
    // CREATE TABLE IF NOT EXISTS does not add columns to existing deployments.
    analyticsEnsureColumn($database, 'analytics_players', 'player_id', 'INTEGER');
    analyticsEnsureColumn($database, 'analytics_players', 'player_name', 'TEXT');
    analyticsEnsureColumn($database, 'analytics_players', 'house_slot', 'INTEGER');
    analyticsEnsureColumn($database, 'analytics_players', 'player_class', 'TEXT');
    analyticsEnsureColumn($database, 'analytics_players', 'ai_type', 'TEXT');
    analyticsEnsureColumn($database, 'analytics_players', 'ai_difficulty', 'TEXT');
    analyticsEnsureColumn($database, 'analytics_players', 'ai_support', 'INTEGER');
    analyticsEnsureColumn($database, 'analytics_players', 'install_key', 'TEXT');
    $database->exec('CREATE INDEX IF NOT EXISTS analytics_matches_started_idx ON analytics_matches(started_at)');
    $database->exec('CREATE INDEX IF NOT EXISTS analytics_matches_mode_idx ON analytics_matches(game_type, mod_name)');
    $database->exec('CREATE INDEX IF NOT EXISTS analytics_qbot_units_item_idx ON analytics_qbot_units(item_id)');
    $database->exec('CREATE INDEX IF NOT EXISTS analytics_player_items_item_idx ON analytics_player_items(item_id)');
}

function analyticsEnsureColumn(PDO $database, $table, $column, $definition) {
    $columns = $database->query('PRAGMA table_info(' . $table . ')')->fetchAll();
    foreach ($columns as $existing) {
        if (($existing['name'] ?? null) === $column) return;
    }
    $database->exec('ALTER TABLE ' . $table . ' ADD COLUMN ' . $column . ' ' . $definition);
}

function analyticsString($value, $max = 128) {
    if (!is_string($value) && !is_numeric($value)) return null;
    $value = trim((string)$value);
    return substr(strip_tags($value), 0, $max);
}

function analyticsInt($value, $min = -2147483648, $max = 2147483647) {
    if (!is_int($value) && !is_float($value) && !is_numeric($value)) return null;
    $value = (int)$value;
    return max($min, min($max, $value));
}

function analyticsPayload($raw) {
    if (!is_string($raw) || strlen($raw) > ANALYTICS_MAX_PAYLOAD_BYTES) return null;
    $payload = json_decode($raw, true);
    return is_array($payload) ? $payload : null;
}

function analyticsGameType($value) {
    $value = analyticsString($value, 32);
    return in_array($value, ['campaign', 'skirmish', 'single_custom', 'multiplayer', 'load'], true) ? $value : 'unknown';
}

function analyticsOutcome($value) {
    $value = analyticsString($value, 16);
    return in_array($value, ['finished', 'abandoned'], true) ? $value : 'finished';
}

function analyticsMatchId($value) {
    $value = analyticsString($value, 96);
    return ($value !== null && preg_match('/^[A-Za-z0-9._-]{12,96}$/', $value)) ? $value : null;
}

function analyticsClientRuntime($value) {
    // native is desktop; android and ios come from the phone builds (1.0.857+).
    return in_array($value, ['browser', 'native', 'android', 'ios'], true) ? $value : null;
}

function analyticsCountry($value) {
    if (!is_string($value)) return null;
    $value = strtoupper(trim($value));
    return preg_match('/^[A-Z]{2}$/D', $value) ? $value : null;
}

/**
 * Derive a two-letter ISO country code from the direct TCP peer address using the local MMDB
 * database. Untrusted proxy headers are ignored because dunelegacy.com serves clients directly.
 */
function analyticsRequestCountry() {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    return is_string($ip) && $ip !== '' ? geoipCountryCode($ip, ANALYTICS_GEOIP_DB) : null;
}

function analyticsMatchFields(array $payload) {
    $summary = is_array($payload['summary'] ?? null) ? $payload['summary'] : [];
    $players = is_array($payload['players'] ?? null) ? array_slice($payload['players'], 0, ANALYTICS_MAX_PLAYERS) : [];
    $humanCount = 0;
    $qbotCount = 0;
    foreach ($players as $player) {
        if (!is_array($player)) continue;
        if (($player['controller'] ?? null) === 'human') ++$humanCount;
        if (($player['controller'] ?? null) === 'qbot' || ($player['ai_type'] ?? null) === 'qbot') ++$qbotCount;
    }
    return [
        'schema_version' => analyticsInt($payload['schema_version'] ?? 0, 0, 1000) ?? 0,
        'game_type' => analyticsGameType($payload['game_type'] ?? null),
        'map_name' => analyticsString($payload['map']['name'] ?? ($payload['map_name'] ?? null)),
        'map_width' => analyticsInt($payload['map']['width'] ?? null, 0, 2048),
        'map_height' => analyticsInt($payload['map']['height'] ?? null, 0, 2048),
        'map_seed' => analyticsInt($payload['map']['seed'] ?? null),
        'mod_name' => analyticsString($payload['mod']['name'] ?? ($payload['mod_name'] ?? 'vanilla')),
        'mod_version' => analyticsString($payload['mod']['version'] ?? null),
        'game_version' => analyticsString($payload['game_version'] ?? null),
        'client_runtime' => analyticsClientRuntime($payload['client_runtime'] ?? null),
        'player_count' => analyticsInt($summary['player_count'] ?? count($players), 0, ANALYTICS_MAX_PLAYERS),
        'human_count' => analyticsInt($summary['human_count'] ?? $humanCount, 0, ANALYTICS_MAX_PLAYERS),
        'qbot_count' => analyticsInt($summary['qbot_count'] ?? $qbotCount, 0, ANALYTICS_MAX_PLAYERS),
        'outcome' => analyticsOutcome($payload['outcome'] ?? ($summary['outcome'] ?? null)),
        'duration_cycles' => analyticsInt($payload['duration_cycles'] ?? ($summary['duration_cycles'] ?? null), 0),
        'duration_seconds' => analyticsInt($payload['duration_seconds'] ?? ($summary['duration_seconds'] ?? null), 0),
        'winning_house' => analyticsInt($payload['winning_house'] ?? ($summary['winning_house'] ?? null), -1, 255),
        'total_spice_harvested' => analyticsInt($payload['total_spice_harvested'] ?? ($summary['total_spice_harvested'] ?? null), 0),
        'total_units_destroyed' => analyticsInt($payload['total_units_destroyed'] ?? ($summary['total_units_destroyed'] ?? null), 0),
        'total_structures_destroyed' => analyticsInt($payload['total_structures_destroyed'] ?? ($summary['total_structures_destroyed'] ?? null), 0),
    ];
}

function analyticsInstallSecret() {
    $path = ANALYTICS_INSTALL_SECRET_FILE;
    if (!is_file($path)) {
        $temporary = dirname($path) . '/.analytics-install-key.' . getmypid() . '.' . bin2hex(random_bytes(8));
        $stream = @fopen($temporary, 'x');
        if ($stream !== false) {
            @chmod($temporary, 0640);
            $written = fwrite($stream, bin2hex(random_bytes(32)) . "\n");
            fclose($stream);
            if ($written === 65) @link($temporary, $path);   // atomic; a concurrent creator's key wins
            @unlink($temporary);
        }
    }
    $value = @file_get_contents($path, false, null, 0, 129);
    $value = is_string($value) ? trim($value) : '';
    return preg_match('/^[0-9a-f]{64}$/D', $value) ? hex2bin($value) : null;
}

function analyticsInstallKey($value) {
    if (!is_string($value) || !preg_match('/^[0-9a-f]{32}$/D', $value)) return null;
    $secret = analyticsInstallSecret();
    return $secret === null ? null : substr(hash_hmac('sha256', $value, $secret), 0, 32);
}

/** The payload to store, with every install_id removed, and the keyed hash per human row. */
function analyticsWithoutInstallIds(array $payload) {
    unset($payload['install_id']);
    $keys = [];
    if (is_array($payload['players'] ?? null)) {
        foreach ($payload['players'] as $index => $player) {
            if (!is_array($player) || !array_key_exists('install_id', $player)) continue;
            if (($player['controller'] ?? null) === 'human') {
                $key = analyticsInstallKey($player['install_id']);
                if ($key !== null) $keys[$index] = $key;
            }
            unset($payload['players'][$index]['install_id']);
        }
    }
    return [$payload, $keys];
}

function analyticsStorePlayers(PDO $database, $matchId, array $players, $replace, array $installKeys = []) {
    if ($replace) {
        $delete = $database->prepare('DELETE FROM analytics_players WHERE match_id = ?');
        $delete->execute([$matchId]);
    }
    $insert = $database->prepare('INSERT OR REPLACE INTO analytics_players
        (match_id, slot, player_id, player_name, house_slot, house_id, house_name, team, controller,
         player_class, ai_type, ai_difficulty, ai_support, qbot_difficulty, result,
         final_credits, spice_harvested, units_built, structures_built, units_destroyed,
         structures_destroyed, units_lost, structures_lost, military_value, city_population, city_value,
         install_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $itemInsert = $database->prepare('INSERT OR REPLACE INTO analytics_player_items
        (match_id, slot, item_id, item_name, item_kind, produced, killed, lost)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $unitInsert = $database->prepare('INSERT OR REPLACE INTO analytics_qbot_units
        (match_id, slot, item_id, item_name, target_weight_bps, built, lost, destroyed,
         reward_milli, lost_value, damage_value_milli, kill_bonus_milli)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');

    foreach (array_slice($players, 0, ANALYTICS_MAX_PLAYERS) as $slot => $player) {
        if (!is_array($player)) continue;
        $installKey = $installKeys[$slot] ?? null;
        $slot = analyticsInt($player['slot'] ?? $slot, 0, ANALYTICS_MAX_PLAYERS - 1);
        $controller = analyticsString($player['controller'] ?? 'unknown', 32);
        $aiType = analyticsString($player['ai_type'] ?? null, 32);
        if ($aiType === null && $controller === 'qbot') $aiType = 'qbot';
        $aiDifficulty = analyticsString($player['ai_difficulty'] ?? ($player['qbot_difficulty'] ?? null), 32);
        $insert->execute([
            $matchId, $slot, analyticsInt($player['player_id'] ?? null, 0, 255),
            analyticsString($player['player_name'] ?? null), analyticsInt($player['house_slot'] ?? null, 0, 255),
            analyticsInt($player['house_id'] ?? null, 0, 255),
            analyticsString($player['house_name'] ?? null), analyticsInt($player['team'] ?? null, -1, 255),
            $controller, analyticsString($player['player_class'] ?? null, 64), $aiType, $aiDifficulty,
            ($player['ai_support'] ?? false) === true ? 1 : 0,
            analyticsString($player['qbot_difficulty'] ?? ($aiType === 'qbot' ? $aiDifficulty : null), 32),
            analyticsString($player['result'] ?? null, 16), analyticsInt($player['final_credits'] ?? null),
            analyticsInt($player['spice_harvested'] ?? null, 0), analyticsInt($player['units_built'] ?? null, 0),
            analyticsInt($player['structures_built'] ?? null, 0), analyticsInt($player['units_destroyed'] ?? null, 0),
            analyticsInt($player['structures_destroyed'] ?? null, 0), analyticsInt($player['units_lost'] ?? null, 0),
            analyticsInt($player['structures_lost'] ?? null, 0), analyticsInt($player['military_value'] ?? null, 0),
            analyticsInt($player['city_population'] ?? null, 0), analyticsInt($player['city_value'] ?? null, 0),
            $installKey,
        ]);

        if (is_array($player['item_stats'] ?? null)) {
            foreach (array_slice($player['item_stats'], 0, ANALYTICS_MAX_ITEM_ROWS_PER_PLAYER) as $item) {
                if (!is_array($item)) continue;
                $itemId = analyticsInt($item[0] ?? ($item['item_id'] ?? null), 0, 10000);
                if ($itemId === null) continue;
                $itemInsert->execute([
                    $matchId, $slot, $itemId, analyticsString($item[1] ?? ($item['item_name'] ?? null)),
                    analyticsString($item[2] ?? ($item['item_kind'] ?? null), 16),
                    analyticsInt($item[3] ?? ($item['produced'] ?? null), 0),
                    analyticsInt($item[4] ?? ($item['killed'] ?? null), 0),
                    analyticsInt($item[5] ?? ($item['lost'] ?? null), 0),
                ]);
            }
        }

        if ($controller !== 'qbot' || !is_array($player['qbot_units'] ?? null)) continue;
        foreach (array_slice($player['qbot_units'], 0, ANALYTICS_MAX_UNIT_ROWS_PER_PLAYER) as $unit) {
            if (!is_array($unit)) continue;
            $itemId = analyticsInt($unit['item_id'] ?? null, 0, 10000);
            if ($itemId === null) continue;
            $unitInsert->execute([
                $matchId, $slot, $itemId, analyticsString($unit['item_name'] ?? null),
                analyticsInt($unit['target_weight_bps'] ?? null, 0, 100000), analyticsInt($unit['built'] ?? null, 0),
                analyticsInt($unit['lost'] ?? null, 0), analyticsInt($unit['destroyed'] ?? null, 0),
                analyticsInt($unit['reward_milli'] ?? null, 0), analyticsInt($unit['lost_value'] ?? null, 0),
                analyticsInt($unit['damage_value_milli'] ?? null, 0), analyticsInt($unit['kill_bonus_milli'] ?? null, 0),
            ]);
        }
    }
}

function analyticsRecordMatch($phase, $matchId, array $payload, $source = 'v1', $country = null) {
    $countryCode = analyticsCountry($country);
    $database = analyticsDatabase();
    if ($database === null) {
        return analyticsPythonRequest('record', [
            'phase' => $phase, 'match_id' => $matchId, 'payload' => $payload, 'source' => $source,
            'country' => $countryCode,
        ]) !== null;
    }
    [$payload, $installKeys] = analyticsWithoutInstallIds($payload);
    $fields = analyticsMatchFields($payload);
    $now = time();
    $json = json_encode($payload, JSON_UNESCAPED_SLASHES);
    if ($json === false || strlen($json) > ANALYTICS_MAX_PAYLOAD_BYTES) return false;
    try {
        $database->beginTransaction();
        if ($phase === 'start') {
            $statement = $database->prepare('INSERT INTO analytics_matches
                (match_id, schema_version, source, started_at, updated_at, outcome, game_type, map_name,
                 map_width, map_height, map_seed, mod_name, mod_version, game_version, player_count,
                 human_count, qbot_count, start_json)
                VALUES (?, ?, ?, ?, ?, "started", ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(match_id) DO UPDATE SET schema_version=excluded.schema_version,
                 source=excluded.source, updated_at=excluded.updated_at, game_type=excluded.game_type,
                 map_name=excluded.map_name, map_width=excluded.map_width, map_height=excluded.map_height,
                 map_seed=excluded.map_seed, mod_name=excluded.mod_name, mod_version=excluded.mod_version,
                 game_version=excluded.game_version, player_count=excluded.player_count,
                 human_count=excluded.human_count, qbot_count=excluded.qbot_count, start_json=excluded.start_json');
            $statement->execute([$matchId, $fields['schema_version'], $source, $now, $now, $fields['game_type'],
                $fields['map_name'], $fields['map_width'], $fields['map_height'], $fields['map_seed'],
                $fields['mod_name'], $fields['mod_version'], $fields['game_version'], $fields['player_count'],
                $fields['human_count'], $fields['qbot_count'], $json]);
            analyticsStorePlayers($database, $matchId, is_array($payload['players'] ?? null) ? $payload['players'] : [], true, $installKeys);
        } else {
            $statement = $database->prepare('INSERT INTO analytics_matches
                (match_id, schema_version, source, started_at, ended_at, updated_at, outcome, game_type, map_name,
                 map_width, map_height, map_seed, mod_name, mod_version, game_version, player_count, human_count,
                 qbot_count, duration_cycles, duration_seconds, winning_house, total_spice_harvested,
                 total_units_destroyed, total_structures_destroyed, end_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(match_id) DO UPDATE SET ended_at=excluded.ended_at, updated_at=excluded.updated_at,
                 outcome=excluded.outcome, duration_cycles=excluded.duration_cycles,
                 duration_seconds=excluded.duration_seconds, winning_house=excluded.winning_house,
                 total_spice_harvested=excluded.total_spice_harvested,
                 total_units_destroyed=excluded.total_units_destroyed,
                 total_structures_destroyed=excluded.total_structures_destroyed, end_json=excluded.end_json');
            $statement->execute([$matchId, $fields['schema_version'], $source, $now, $now, $now, $fields['outcome'], $fields['game_type'],
                $fields['map_name'], $fields['map_width'], $fields['map_height'], $fields['map_seed'],
                $fields['mod_name'], $fields['mod_version'], $fields['game_version'], $fields['player_count'],
                $fields['human_count'], $fields['qbot_count'], $fields['duration_cycles'], $fields['duration_seconds'],
                $fields['winning_house'], $fields['total_spice_harvested'], $fields['total_units_destroyed'],
                $fields['total_structures_destroyed'], $json]);
            analyticsStorePlayers($database, $matchId, is_array($payload['players'] ?? null) ? $payload['players'] : [], true, $installKeys);
        }
        // Preserve a known runtime if an older/retried event omits the field.
        $runtime = $database->prepare('UPDATE analytics_matches SET client_runtime = COALESCE(?, client_runtime) WHERE match_id = ?');
        $runtime->execute([$fields['client_runtime'], $matchId]);
        // Keep the first recorded country for a match, or fill it in if an earlier event had none.
        if ($countryCode !== null) {
            $countryStmt = $database->prepare('UPDATE analytics_matches SET country = COALESCE(country, ?) WHERE match_id = ?');
            $countryStmt->execute([$countryCode, $matchId]);
        }
        $database->commit();
        return true;
    } catch (Throwable $error) {
        if ($database->inTransaction()) $database->rollBack();
        error_log('Metaserver analytics write failed: ' . $error->getMessage());
        return false;
    }
}

function analyticsRecordLegacyStart($secret, $map, $modName, $version, $players, $country = null) {
    $matchId = 'legacy-' . substr(hash('sha256', 'dunelegacy:' . $secret), 0, 48);
    $playerRows = [];
    foreach (explode(',', $players) as $houseEntry) {
        $parts = explode(':', trim($houseEntry), 2);
        if (count($parts) !== 2) continue;
        $houseName = trim($parts[0]);
        foreach (explode('+', $parts[1]) as $playerName) {
            $playerName = trim($playerName);
            if ($playerName === '' || count($playerRows) >= ANALYTICS_MAX_PLAYERS) continue;
            $playerRows[] = [
                'slot' => count($playerRows), 'player_name' => $playerName,
                'house_name' => $houseName, 'controller' => 'unknown',
            ];
        }
    }
    return analyticsRecordMatch('start', $matchId, [
        'schema_version' => 0, 'game_type' => 'multiplayer', 'map' => ['name' => $map],
        'mod' => ['name' => $modName], 'game_version' => $version,
        'players' => $playerRows,
    ], 'legacy_gamestart', $country);
}

function analyticsSummary() {
    $database = analyticsDatabase();
    if ($database === null) {
        $summary = analyticsPythonRequest('summary');
        if ($summary === null) return ['available' => false];
        return ['available' => true, 'started' => (int)$summary['started'],
            'finished' => (int)$summary['finished'], 'last_30_days' => (int)$summary['last_30_days']];
    }
    try {
        $row = $database->query('SELECT COUNT(*) AS started, SUM(CASE WHEN ended_at IS NOT NULL THEN 1 ELSE 0 END) AS finished,
            SUM(CASE WHEN started_at >= strftime("%s", "now", "-30 days") THEN 1 ELSE 0 END) AS last_30_days
            FROM analytics_matches')->fetch();
        return ['available' => true, 'started' => (int)$row['started'], 'finished' => (int)$row['finished'],
            'last_30_days' => (int)$row['last_30_days']];
    } catch (Throwable $error) {
        error_log('Metaserver analytics summary failed: ' . $error->getMessage());
        return ['available' => false];
    }
}

function handleGameStats() {
    // Clients use POST to avoid request-line limits. Keep GET compatible with
    // older clients and manual probes.
    $request = $_SERVER['REQUEST_METHOD'] === 'POST' ? $_POST : $_GET;
    $phase = $request['phase'] ?? '';
    if ($phase === 'health') {
        if (!analyticsBackendAvailable()) {
            http_response_code(503);
            echo "ERROR: Analytics storage unavailable\n";
            return;
        }
        echo "OK\n";
        return;
    }
    $matchId = analyticsMatchId($request['match_id'] ?? null);
    $payload = analyticsPayload($request['stats'] ?? null);
    if (!in_array($phase, ['start', 'end'], true) || $matchId === null || $payload === null) {
        http_response_code(400);
        echo "ERROR: Invalid game stats payload\n";
        return;
    }
    if (!analyticsBackendAvailable()) {
        http_response_code(503);
        echo "ERROR: Analytics storage unavailable\n";
        return;
    }
    if (!analyticsRecordMatch($phase, $matchId, $payload, 'v1', analyticsRequestCountry())) {
        http_response_code(500);
        echo "ERROR: Unable to save game stats\n";
        return;
    }
    echo "OK\n";
}
