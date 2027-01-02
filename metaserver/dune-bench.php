<?php
/**
 * Dune Bench games that players send from Dune City. GET lists the finished games of the current suite by player,
 * with ?version= those of an older one, and with ?version=all what was played of the current suite's games in any
 * version; POST {"name", "result"} adds the finished games of one result. The game sends
 * its result again after every game, so a game that is already listed only takes the newest name. The scores are
 * self-reported: this checks that they belong to the games of a version with a list here (dune-bench-suite.json and
 * dune-bench-older-suites.json) and keeps nothing but the fields in benchGames. Live games, which do not wait for the
 * AI, are listed apart from the others.
 * To take a game down, delete it from results.json in the data folder.
 *
 * A result may bring "feedback": what the AI said about the game's interface in these games. It is kept apart in
 * feedback.json and never published. Only GET ?feedback=1 with the key of scripts/dune-bench-feedback.ts reads it.
 */
declare(strict_types=1);

const BENCH_MAX_BYTES = 1048576;
const BENCH_POSTS_PER_HOUR = 60;     // per address; one full test sends a result after each of its games
const BENCH_POSTS_PER_DAY = 1000;    // everybody together
const BENCH_MAX_GAMES = 20000;
const BENCH_FASTEST_WIN = 120;       // seconds; no real win comes near it, and the fastest win sets everybody's points
const BENCH_MAX_FEEDBACK = 5000;     // games; the oldest go first
const BENCH_FEEDBACK_KEY = 'b73bc5240960cc8f2b00e29ff40576bb82993618b098addb2e9e593cde4e0afa'; // SHA-256 of the key
const BENCH_HARNESSES = ['agent-seat-informed', 'agent-seat-reference']; // The game's own. Any other name is a player's program.

final class BenchRefusal extends RuntimeException {}

/** The suites whose results are shown, the current one first. */
function benchSuites(): array {
    return [benchRead(__DIR__ . '/dune-bench-suite.json', []), ...benchRead(__DIR__ . '/dune-bench-older-suites.json', [])];
}

function benchSuite(array $suites, string $version): ?array {
    return array_column($suites, null, 'version')[$version] ?? null;
}

function benchText($value, string $pattern, string $what): string {
    if (!is_string($value) || !preg_match($pattern, $value)) throw new BenchRefusal("The result has no valid $what.", 422);
    return $value;
}

/** A number from the result, or null when it has none. */
function benchNumber($value, float $highest): ?float {
    return (is_int($value) || is_float($value)) && $value >= 0 && $value <= $highest ? (float)$value : null;
}

/** The finished games of a submission, or a BenchRefusal that tells the player why not. */
function benchGames($sent, array $suites): array {
    $result = is_array($sent) ? ($sent['result'] ?? null) : null;
    if (!is_array($result) || ($result['schema_version'] ?? null) !== 1) throw new BenchRefusal('This is not a Dune Bench result.', 400);
    $version = benchText($result['suite']['version'] ?? null, '/^\d{1,4}\.\d{1,4}\.\d{1,4}$/D', 'Dune Bench version');
    $suite = benchSuite($suites, $version);
    if (!$suite && version_compare($version, $suites[0]['version'], '<')) {
        throw new BenchRefusal('Dune Bench has new games. Update Dune City and run the test again.', 422);
    }
    if (!$suite || ($result['suite']['manifest_sha256'] ?? null) !== $suite['sha256']) {
        throw new BenchRefusal('The website does not know this Dune Bench version yet. Your result is saved; try again later.', 422);
    }
    $name = $sent['name'] ?? '';
    if (!is_string($name) || !preg_match('/^[^\p{C}<>]{0,64}$/u', $name)) throw new BenchRefusal('Please choose another name.', 422);
    preg_match('/^.{0,32}/us', trim((string)preg_replace('/\s+/u', ' ', $name)), $short);
    $player = [
        'suite' => $version,
        'name' => trim($short[0]) ?: 'Player',
        'model' => benchText($result['harness']['model_id'] ?? null, '~^[A-Za-z0-9][\w.:/@+ ()-]{0,99}$~D', 'model name'),
        'effort' => benchText($result['harness']['thinking_effort'] ?? null, '/^[a-z]{1,16}$/D', 'thinking effort'),
        'program' => !in_array($result['harness']['name'] ?? null, BENCH_HARNESSES, true),
        'live' => ($result['live'] ?? false) === true,
        'version' => benchText($result['game']['version'] ?? null, '/^[A-Za-z0-9][\w.+-]{0,31}$/D', 'game version'),
    ];
    $limits = array_column($suite['games'], 'limit', 'id');
    $games = [];
    foreach (is_array($result['cells'] ?? null) ? $result['cells'] : [] as $cell) {
        $id = is_array($cell) ? ($cell['cell_id'] ?? null) : null;
        if (!is_string($id) || !isset($limits[$id])) throw new BenchRefusal('This test is not on the leaderboard.', 422);
        $outcome = $cell['outcome'] ?? null;
        if (!in_array($outcome, ['won', 'lost', 'time_limit', 'reply_failure'], true)) {
            throw new BenchRefusal('A game in the result has no valid outcome.', 422);
        }
        $seconds = benchNumber($cell['simulated_seconds'] ?? null, 1e6);
        if ($seconds === null || ($outcome === 'won' && $seconds < BENCH_FASTEST_WIN)) {
            throw new BenchRefusal('A game in the result has no valid time.', 422);
        }
        $counted = array_filter(is_array($cell['attempts'] ?? null) ? $cell['attempts'] : [],
            fn($attempt) => is_array($attempt) && ($attempt['classification'] ?? null) === 'resolved');
        $place = $outcome === 'time_limit' ? benchNumber($cell['draw']['place'] ?? null, 8) : null;
        $houses = $place ? benchNumber($cell['draw']['houses'] ?? null, 8) : null;
        $calls = benchNumber($cell['model_calls'] ?? null, 1e6);
        $games[] = $player + [
            'game' => $id,
            'outcome' => $outcome,
            'seconds' => round(min($seconds, $limits[$id]), 1),
            'place' => $houses ? (int)$place : null,
            'houses' => $houses ? (int)$houses : null,
            'calls' => $calls === null ? null : (int)$calls,
            'cost_usd' => benchNumber($cell['cost_usd'] ?? null, 1e5),
            'started_at' => benchText(end($counted)['started_at'] ?? null, '/^\d{4}-\d\d-\d\dT[\d:.]{8,16}Z$/D', 'start time'),
            'sent_at' => gmdate('Y-m-d\TH:i:s\Z'),
        ];
    }
    if (!$games) throw new BenchRefusal('No game of this test is finished yet.', 422);
    if (!array_diff(array_column($games, 'outcome'), ['reply_failure'])) {
        throw new BenchRefusal('Every game ended in a reply failure: the AI did not answer with valid orders, so nothing was published.', 422);
    }
    return $games;
}

function benchRead(string $path, array $default): array {
    if (!is_file($path)) return $default;
    $data = json_decode((string)file_get_contents($path), true);
    if (!is_array($data)) throw new RuntimeException("Unreadable $path"); // Never overwrite the games with an empty list.
    return $data;
}

function benchWrite(string $path, array $data): void {
    $content = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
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
    if (count($mine) >= BENCH_POSTS_PER_HOUR || count($attempts) >= BENCH_POSTS_PER_DAY) {
        throw new BenchRefusal('Too many results were sent. Yours is saved; try again in an hour.', 429);
    }
    $attempts[] = [$who, $now];
    benchWrite("$directory/limits.json", ['salt' => $limits['salt'], 'attempts' => $attempts]);
}

/** One played game, however often and under whichever name it is sent. */
function benchKey(array $game): string {
    return implode("\0", [$game['suite'], $game['game'], $game['model'], $game['effort'], $game['started_at']]);
}

/** What the AI said about the interface in these games, by game. Anything that is not as the game sends it is left out. */
function benchFeedback($sent, array $games): array {
    $known = [];
    foreach ($games as $game) $known[$game['game'] . ' ' . $game['started_at']] = $game;
    $text = fn($value, int $length) => is_string($value) && preg_match("/^.{1,$length}/us", trim((string)preg_replace('/[\p{C}\s]+/u', ' ', $value)), $short) ? $short[0] : null;
    $found = [];
    foreach (is_array($sent) && is_array($sent['feedback'] ?? null) ? $sent['feedback'] : [] as $report) {
        $game = is_array($report) && is_string($report['cell'] ?? null) && is_string($report['started_at'] ?? null)
            ? $known[$report['cell'] . ' ' . $report['started_at']] ?? null : null;
        if (!$game) continue;
        $rows = [];
        foreach (array_slice(is_array($report['feedback'] ?? null) ? array_values($report['feedback']) : [], 0, 8) as $row) {
            if (!is_array($row) || !($obstacle = $text($row['obstacle'] ?? null, 600))) continue;
            $rows[] = ['category' => $text($row['category'] ?? null, 20), 'severity' => $text($row['severity'] ?? null, 20),
                'intent' => $text($row['intent'] ?? null, 600), 'obstacle' => $obstacle, 'suggestion' => $text($row['suggestion'] ?? null, 600),
                'seconds' => benchNumber($row['seconds'] ?? null, 1e6), 'after_game' => ($row['after_game'] ?? false) === true];
        }
        if ($rows) $found[benchKey($game)] = array_diff_key($game, ['name' => 1]) + ['feedback' => $rows];
    }
    return $found;
}

/** Adds a submission; returns how many games it had, and how many of them with feedback. */
function benchSubmit(string $directory, array $suites, string $body, string $address): array {
    $lock = fopen("$directory/lock", 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) throw new RuntimeException('Cannot lock the results');
    try {
        benchAllow($directory, $address);
        $submission = json_decode($body, true, 64);
        $sent = benchGames($submission, $suites);
        $games = [];
        foreach (benchRead("$directory/results.json", ['games' => []])['games'] as $game) $games[benchKey($game)] = $game;
        foreach ($sent as $game) $games[benchKey($game)] = $game;
        if (count($games) > BENCH_MAX_GAMES) throw new RuntimeException('The list of results is full');
        benchWrite("$directory/results.json", ['games' => array_values($games)]);
        if ($feedback = benchFeedback($submission, $sent)) {
            $all = $feedback + benchRead("$directory/feedback.json", []);
            uasort($all, fn($a, $b) => strcmp($b['started_at'], $a['started_at']));
            benchWrite("$directory/feedback.json", array_slice($all, 0, BENCH_MAX_FEEDBACK, true));
        }
        return ['games' => count($sent)] + ($feedback ? ['feedback' => count($feedback)] : []);
    } finally {
        fclose($lock);
    }
}

/**
 * One suite, and per player, model, thinking effort and way of playing (live or not) every finished game of it. A game
 * that did not change since older versions also lists what was played in those ("also" in the suite). For all versions
 * every game lists what was ever played under its ID, and each try has the newest version whose own list shows it.
 */
function benchBoard(array $suites, array $suite, array $games, bool $all): array {
    $shown = []; // By game and the version it was sent for.
    foreach ($all ? $suites : [$suite] as $list) {
        foreach ($list['games'] as $game) {
            foreach ([$list['version'], ...($game['also'] ?? [])] as $version) $shown[$game['id']][$version] ??= $list['version'];
        }
    }
    $shown = array_intersect_key($shown, array_column($suite['games'], null, 'id'));
    $players = [];
    foreach ($games as $game) {
        $version = $shown[$game['game']][$game['suite']] ?? null;
        if ($version === null) continue;
        $lower = function_exists('mb_strtolower') ? mb_strtolower($game['name'], 'UTF-8') : strtolower($game['name']);
        $key = implode("\0", [$lower, $game['model'], $game['effort'], $game['program'] ? 1 : 0, $game['live'] ? 1 : 0]);
        $players[$key] ??= array_intersect_key($game, ['name' => 1, 'model' => 1, 'effort' => 1, 'program' => 1, 'live' => 1]) + ['games' => []];
        $players[$key]['games'][$game['game']][] =
            array_intersect_key($game, ['outcome' => 1, 'seconds' => 1, 'place' => 1, 'houses' => 1, 'version' => 1]) + ($all ? ['suite' => $version] : []);
    }
    return ['versions' => array_column($suites, 'version'), 'suite' => $suite, 'players' => array_values($players)];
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
    $suites = benchSuites();
    if ($method === 'GET' && isset($_GET['feedback'])) {
        $key = hash('sha256', (string)($_SERVER['HTTP_X_BENCH_KEY'] ?? ''));
        if (hash_equals(getenv('BENCH_FEEDBACK_KEY') ?: BENCH_FEEDBACK_KEY, $key)) benchAnswer(200, ['games' => array_values(benchRead("$directory/feedback.json", []))]);
        else benchAnswer(403, ['error' => 'This list is private.']);
    } elseif ($method === 'GET' || $method === 'HEAD') {
        $version = $_GET['version'] ?? $suites[0]['version'];
        $all = $version === 'all';
        $suite = $all ? $suites[0] : (is_string($version) ? benchSuite($suites, $version) : null);
        if ($suite) benchAnswer(200, benchBoard($suites, $suite, benchRead("$directory/results.json", ['games' => []])['games'], $all));
        else benchAnswer(404, ['error' => 'There are no results of this version.']);
    } elseif ($method !== 'POST') {
        header('Allow: GET, POST');
        benchAnswer(405, ['error' => 'Send the result with POST.']);
    } elseif (isset($_SERVER['HTTP_ORIGIN'])) { // The game sends no Origin; another website's page always does.
        benchAnswer(403, ['error' => 'Results are sent from the game.']);
    } else {
        $body = (string)file_get_contents('php://input', false, null, 0, BENCH_MAX_BYTES + 1);
        if (strlen($body) > BENCH_MAX_BYTES) throw new BenchRefusal('The result is too large.', 413);
        if (!is_dir($directory) && !@mkdir($directory, 0770, true) && !is_dir($directory)) throw new RuntimeException("Cannot create $directory");
        benchAnswer(200, ['ok' => true] + benchSubmit($directory, $suites, $body, $_SERVER['REMOTE_ADDR'] ?? ''));
    }
} catch (BenchRefusal $refusal) {
    benchAnswer($refusal->getCode(), ['error' => $refusal->getMessage()]);
} catch (Throwable $error) {
    error_log('dune-bench: ' . $error->getMessage()); // The sender only learns that it did not work.
    benchAnswer(503, ['error' => 'The leaderboard is not available right now. Your result is saved; try again later.']);
}
