<?php
/** Shared read-only leaderboard endpoint: serves a cached JSON report, rebuilt by a Python helper when stale. */
declare(strict_types=1);

function serveLeaderboard(string $cache, bool $closeAfter = false): void {
    clearstatcache();
    $compressed = $cache.'.gz';
    $gzip = preg_match('/\bgzip\b/i', $_SERVER['HTTP_ACCEPT_ENCODING'] ?? '') === 1
        && is_file($compressed) && filemtime($compressed) >= filemtime($cache);
    $path = $gzip ? $compressed : $cache;
    if (function_exists('apache_setenv')) @apache_setenv('no-gzip', '1');
    header('Vary: Accept-Encoding');
    if ($gzip) header('Content-Encoding: gzip');
    header('Content-Length: '.filesize($path));
    if ($closeAfter) header('Connection: close');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') readfile($path);
}

function runLeaderboardHelper(string $script, array $arguments, int $limit): ?array {
    $process = @proc_open(array_merge(['/usr/bin/python3', $script], $arguments),
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'a']], $pipes);
    if (!is_resource($process)) return null;
    fclose($pipes[0]);
    stream_set_timeout($pipes[1], 60);
    $body = stream_get_contents($pipes[1], $limit);
    $timedOut = stream_get_meta_data($pipes[1])['timed_out'];
    fclose($pipes[1]);
    if ($timedOut) proc_terminate($process);
    $code = proc_close($process);
    if ($timedOut || $code !== 0 || !is_string($body)) return null;
    $data = json_decode($body, true);
    return is_array($data) ? ['body' => $body, 'data' => $data] : null;
}

function refreshLeaderboard(string $script, string $database, string $cache, string $lockPath, int $maxAge): void {
    $lock = @fopen($lockPath, 'c');
    if ($lock === false) return;
    @chmod($lockPath, 0660);
    if (flock($lock, LOCK_EX | LOCK_NB)) {
        try {
            clearstatcache();
            if (!is_file($cache) || time() - filemtime($cache) >= $maxAge) {
                $result = runLeaderboardHelper($script, [$database], 4000000);
                if ($result !== null && ($result['data']['schema'] ?? null) === 1
                    && is_array($result['data']['entries'] ?? null)) {
                    $pid = getmypid();
                    $tmp = $cache.'.tmp.'.$pid;
                    if (file_put_contents($tmp, $result['body']) !== false) {
                        @chmod($tmp, 0660);
                        if (rename($tmp, $cache)) {
                            $packed = gzencode($result['body'], 6);
                            $gzTmp = $cache.'.gz.tmp.'.$pid;
                            if ($packed !== false && file_put_contents($gzTmp, $packed) !== false) {
                                @chmod($gzTmp, 0660);
                                rename($gzTmp, $cache.'.gz');
                            }
                        } else {
                            @unlink($tmp);
                        }
                    }
                }
            }
        } finally {
            flock($lock, LOCK_UN);
        }
    }
    fclose($lock);
}

function unavailable(string $message, int $retryAfter): void {
    http_response_code(503);
    header('Retry-After: '.$retryAfter);
    header('Cache-Control: no-store');
    echo json_encode(['error' => $message]);
}

function leaderboardEndpoint(string $script, string $name, int $maxAge, string $unavailableMessage): void {
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: public, max-age=300');
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
        http_response_code(405);
        header('Allow: GET, HEAD');
        return;
    }
    $dataDir = getenv('DATA_DIR') ?: '/var/www/data';
    $database = $dataDir.'/games.sqlite';
    $cache = $dataDir.'/'.$name.'-v1.json';
    $lockPath = $dataDir.'/'.$name.'.lock';
    umask(0007);
    if (is_file($cache) && time() - filemtime($cache) < $maxAge) {
        serveLeaderboard($cache);
        return;
    }
    if (is_file($cache)) {
        ignore_user_abort(true);
        serveLeaderboard($cache, true);
        while (ob_get_level() > 0) ob_end_flush();
        flush();
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        refreshLeaderboard($script, $database, $cache, $lockPath, $maxAge);
        return;
    }
    refreshLeaderboard($script, $database, $cache, $lockPath, $maxAge);
    if (is_file($cache)) {
        serveLeaderboard($cache);
        return;
    }
    unavailable($unavailableMessage, 30);
}
