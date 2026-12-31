<?php
/**
 * Dune Bench runs that players send from the game. GET lists them; POST {"name", "result"} adds one.
 * The scores are self-reported: this checks that a result is complete and belongs to a published suite
 * version, and counts the wins itself. To take a run down, delete it from runs.json in the data folder.
 */
declare(strict_types=1);

const BENCH_MAX_BYTES = 1048576;
const BENCH_RUNS_PER_HOUR = 12;      // per address
const BENCH_RUNS_PER_DAY = 300;      // everybody together
const BENCH_MAX_RUNS = 5000;
const BENCH_PRIVATE = '~/Users/|/home/|/private/|/tmp/|\b[A-Za-z]:[\\\\/]|\bsk-[A-Za-z0-9]|"(?:api_key|authorization|password|access_token|refresh_token|session_id)"\s*:~i';

final class BenchRefusal extends RuntimeException {}

function benchText($value, string $pattern, string $what): string {
    if (!is_string($value) || !preg_match($pattern, $value)) throw new BenchRefusal("The result has no valid $what.", 422);
    return $value;
}

/** The leaderboard row of a submission, or a BenchRefusal that tells the player why not. */
function benchRow(string $body, array $suites): array {
    $sent = json_decode($body, true, 64);
    $result = is_array($sent) ? ($sent['result'] ?? null) : null;
    if (!is_array($result) || ($result['schema_version'] ?? null) !== 1) throw new BenchRefusal('This is not a Dune Bench result.', 400);
    if (preg_match(BENCH_PRIVATE, (string)json_encode($sent, JSON_UNESCAPED_SLASHES))) {
        throw new BenchRefusal('The result contains a private path or key, so it was not published.', 422);
    }
    $version = $result['suite']['version'] ?? null;
    $suite = is_string($version) ? ($suites[$version] ?? null) : null;
    if ($suite === null || ($result['suite']['manifest_sha256'] ?? null) !== $suite['sha256']) {
        throw new BenchRefusal('The website does not know this Dune Bench version yet. Your result is saved; try again later.', 422);
    }
    $tier = $result['tier'] ?? null;
    if (!is_string($tier) || !isset($suite['tiers'][$tier])) throw new BenchRefusal('This test is not on the leaderboard.', 422);
    if (($result['status'] ?? null) !== 'completed' || !is_array($result['cells'] ?? null)) {
        throw new BenchRefusal('The benchmark has not finished yet.', 422);
    }
    $played = [];
    $survived = 0.0;
    $limits = $suite['tiers'][$tier]['cells'];
    $count = ['won' => 0, 'lost' => 0, 'time_limit' => 0, 'reply_failure' => 0];
    foreach ($result['cells'] as $cell) {
        $outcome = is_array($cell) ? ($cell['outcome'] ?? null) : null;
        if (!is_string($outcome) || !isset($count[$outcome]) || !is_string($cell['cell_id'] ?? null)) {
            throw new BenchRefusal('A game in the result has no valid outcome.', 422);
        }
        $seconds = $cell['simulated_seconds'] ?? null;
        if ((!is_int($seconds) && !is_float($seconds)) || $seconds < 0) throw new BenchRefusal('A game in the result has no valid time.', 422);
        $limit = $limits[$cell['cell_id']] ?? 0;
        $survived += $outcome === 'won' ? $limit : min($seconds, $limit); // A win counts as the whole time.
        $played[] = $cell['cell_id'];
        $count[$outcome]++;
    }
    $expected = array_keys($limits);
    sort($played);
    sort($expected);
    if ($played !== $expected) throw new BenchRefusal('The result does not have every game of this test.', 422);
    if ($count['reply_failure'] === count($played)) {
        throw new BenchRefusal('Every game ended in a reply failure — the AI did not return valid JSON orders, so this run was not published.', 422);
    }
    $name = $sent['name'] ?? '';
    if (!is_string($name) || !preg_match('/^[^\p{C}<>]{0,64}$/u', $name)) throw new BenchRefusal('Please choose another name.', 422);
    $name = trim((string)preg_replace('/\s+/u', ' ', $name));
    preg_match('/^.{0,32}/us', $name, $short);
    return [
        'run_id' => benchText($result['run_id'] ?? null, '/^[a-f0-9]{32}$/D', 'run number'),
        'name' => trim($short[0]) ?: 'Player',
        'model' => benchText($result['harness']['model_id'] ?? null, '~^[A-Za-z0-9][\w.:/@+ ()-]{0,99}$~D', 'model name'),
        'effort' => benchText($result['harness']['thinking_effort'] ?? null, '/^[a-z]{1,16}$/D', 'thinking effort'),
        'suite' => $version,
        'tier' => $tier,
        'game' => benchText($result['game']['version'] ?? null, '/^[A-Za-z0-9][\w.+-]{0,31}$/D', 'game version'),
        'games' => count($played),
        'wins' => $count['won'],
        'losses' => $count['lost'] + $count['reply_failure'],
        'draws' => $count['time_limit'],
        'reply_failures' => $count['reply_failure'],
        'survived_seconds' => round($survived / count($played), 1), // Average per game.
        'limit_seconds' => round(array_sum($limits) / count($limits), 1),
        'quantbot_wins' => $suite['tiers'][$tier]['quantbot_wins'],
        'submitted_at' => gmdate('Y-m-d\TH:i:s\Z'),
    ];
}

function benchRead(string $path, array $default): array {
    if (!is_file($path)) return $default;
    $data = json_decode((string)file_get_contents($path), true);
    if (!is_array($data)) throw new RuntimeException("Unreadable $path"); // Never overwrite the runs with an empty list.
    return $data;
}

function benchWrite(string $path, string $content): void {
    $tmp = $path . '.tmp';
    if (file_put_contents($tmp, $content) !== strlen($content) || !rename($tmp, $path)) throw new RuntimeException("Cannot write $path");
}

/** Counts this address's attempts. Addresses are kept as salted hashes, for a day. */
function benchAllow(string $directory, string $address): void {
    $limits = benchRead("$directory/limits.json", ['salt' => bin2hex(random_bytes(16)), 'attempts' => []]);
    $now = time();
    $who = hash_hmac('sha256', $address, $limits['salt']);
    $attempts = array_values(array_filter($limits['attempts'], fn($attempt) => $attempt[1] > $now - 86400));
    $mine = array_filter($attempts, fn($attempt) => $attempt[0] === $who && $attempt[1] > $now - 3600);
    if (count($mine) >= BENCH_RUNS_PER_HOUR || count($attempts) >= BENCH_RUNS_PER_DAY) {
        throw new BenchRefusal('Too many results were sent. Yours is saved; try again in an hour.', 429);
    }
    $attempts[] = [$who, $now];
    benchWrite("$directory/limits.json", json_encode(['salt' => $limits['salt'], 'attempts' => $attempts], JSON_THROW_ON_ERROR));
}

function benchRunKey(array $run): string {
    $name = (string)($run['name'] ?? '');
    $lower = function_exists('mb_strtolower') ? mb_strtolower($name, 'UTF-8') : strtolower($name);
    return implode("\0", [$lower, $run['model'] ?? '', $run['effort'] ?? '', $run['suite'] ?? '', $run['tier'] ?? '']);
}

/** True when candidate ranks at least as high as existing (more wins, longer survival, else newer). */
function benchBetterOrEqual(array $candidate, array $existing): bool {
    $wins = ($candidate['wins'] * $existing['games']) <=> ($existing['wins'] * $candidate['games']);
    if ($wins !== 0) return $wins > 0;
    $survived = ($candidate['survived_seconds'] * $existing['limit_seconds']) <=> ($existing['survived_seconds'] * $candidate['limit_seconds']);
    return $survived >= 0;
}

function benchSubmit(string $directory, string $body, string $address): array {
    $lock = fopen("$directory/lock", 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) throw new RuntimeException('Cannot lock the runs');
    try {
        benchAllow($directory, $address);
        $row = benchRow($body, benchRead(__DIR__ . '/dune-bench-suites.json', []));
        $list = benchRead("$directory/runs.json", ['schema' => 1, 'runs' => []]);
        foreach ($list['runs'] as $run) if ($run['run_id'] === $row['run_id']) return $run; // Sent twice.
        $key = benchRunKey($row);
        $kept = [];
        $bestExisting = null;
        foreach ($list['runs'] as $run) {
            if (benchRunKey($run) === $key) {
                if ($bestExisting === null || benchBetterOrEqual($run, $bestExisting)) {
                    $bestExisting = $run;
                }
            } else {
                $kept[] = $run;
            }
        }
        if ($bestExisting === null && count($kept) >= BENCH_MAX_RUNS) throw new RuntimeException('The run list is full');
        benchWrite("$directory/{$row['run_id']}.json", $body);
        $kept[] = ($bestExisting === null || benchBetterOrEqual($row, $bestExisting)) ? $row : $bestExisting;
        $list['runs'] = $kept;
        benchWrite("$directory/runs.json", json_encode($list, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        return $row;
    } finally {
        fclose($lock);
    }
}

function benchAnswer(int $status, array $answer): void {
    http_response_code($status);
    echo json_encode($answer, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
try {
    $directory = (getenv('DATA_DIR') ?: '/var/www/data') . '/dune-bench';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET' || $method === 'HEAD') {
        benchAnswer(200, benchRead("$directory/runs.json", ['schema' => 1, 'runs' => []]));
    } elseif ($method !== 'POST') {
        header('Allow: GET, POST');
        benchAnswer(405, ['error' => 'Send the result with POST.']);
    } elseif (isset($_SERVER['HTTP_ORIGIN'])) { // The game sends no Origin; another website's page always does.
        benchAnswer(403, ['error' => 'Results are sent from the game.']);
    } else {
        $body = (string)file_get_contents('php://input', false, null, 0, BENCH_MAX_BYTES + 1);
        if (strlen($body) > BENCH_MAX_BYTES) throw new BenchRefusal('The result is too large.', 413);
        if (!is_dir($directory) && !@mkdir($directory, 0770, true) && !is_dir($directory)) throw new RuntimeException("Cannot create $directory");
        benchAnswer(200, ['ok' => true, 'run' => benchSubmit($directory, $body, $_SERVER['REMOTE_ADDR'] ?? '')]);
    }
} catch (BenchRefusal $refusal) {
    benchAnswer($refusal->getCode(), ['error' => $refusal->getMessage()]);
} catch (Throwable $error) {
    error_log('dune-bench: ' . $error->getMessage()); // The sender only learns that it did not work.
    benchAnswer(503, ['error' => 'The leaderboard is not available right now. Your result is saved; try again later.']);
}
